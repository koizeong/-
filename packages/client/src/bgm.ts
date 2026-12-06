import { audioGraph, onAudioStart } from "./audio.js";

/**
 * BGM(ユーザー判断 2026-12。曲はユーザーの作曲)。
 * 曲は public/audio/bgm/ に置き、public/audio/bgm/manifest.json に場面ごとに書く:
 *   { "tracks": [ { "file": "main-theme.m4a", "title": "Main Theme", "scenes": ["title", "winning"] }, ... ] }
 * 場面:title(表紙・作戦の選択などのメニュー)・strategy(作戦命令・オンライン対戦・設定・戦役と戦争の地図)・
 * report(結果の画面・図鑑)・battle(戦闘の通常時)・naval(海戦の通常時。なければ battle)・winning(戦闘で優勢)・losing(劣勢)。
 * 1つの場面に曲が2つ以上あれば、前と違う曲をでたらめに選ぶ。曲のない場面は battle の系統なら battle、ほかは title の曲。
 * 曲の切れ目は溶暗・溶明(FADE 秒)。繰り返す曲も終わりの前に溶暗して頭から溶明する。
 * 戦闘の中の場面の入れ替え(通常・優勢・劣勢)は、今の曲を BATTLE_MIN_PLAY 秒より長く流してから(短ければ待つ)。
 * 戦況の判定の縛り(何ターン続けば変えるか)は battleMood.ts。音量は audio.ts の BGM の系統。
 */

export type BgmScene = "title" | "strategy" | "report" | "battle" | "naval" | "winning" | "losing";

export interface BgmTrack {
  file: string;
  title?: string;
  scenes: BgmScene[];
  /** 繰り返さない(短い曲など) */
  once?: boolean;
}

const BATTLE_FAMILY: readonly BgmScene[] = ["battle", "naval", "winning", "losing"];
const isBattle = (s: BgmScene | null): boolean => !!s && BATTLE_FAMILY.includes(s);

let manifest: Promise<BgmTrack[]> | null = null;
function tracks(): Promise<BgmTrack[]> {
  manifest ??= fetch("/audio/bgm/manifest.json")
    .then((r) => (r.ok ? r.json() : { tracks: [] }))
    .then((m: { tracks?: BgmTrack[] }) => (Array.isArray(m.tracks) ? m.tracks.filter((t) => typeof t.file === "string" && Array.isArray(t.scenes)) : []))
    .catch(() => []);
  return manifest;
}

/** 場面に合う曲の候補。曲のない場面は、戦闘の系統なら battle、ほかは title の曲 */
export function candidates(list: readonly BgmTrack[], scene: BgmScene): BgmTrack[] {
  let c = list.filter((t) => t.scenes.includes(scene));
  if (!c.length && isBattle(scene) && scene !== "battle") c = list.filter((t) => t.scenes.includes("battle"));
  if (!c.length) c = list.filter((t) => t.scenes.includes("title"));
  return c;
}

/** 場面に合う曲を選ぶ。2つ以上あれば前の曲 last を避けてでたらめに(r は 0〜1) */
export function pickTrack(list: readonly BgmTrack[], scene: BgmScene, r: number, last?: string): BgmTrack | null {
  const c = candidates(list, scene);
  if (!c.length) return null;
  const pool = c.length > 1 && last ? c.filter((t) => t.file !== last) : c;
  return pool[Math.min(pool.length - 1, Math.floor(r * pool.length))]!;
}

/** 曲の切れ目の溶暗・溶明(秒) */
export const FADE = 4;
/** 戦闘の中で場面を入れ替える前に、今の曲を流す最短の時間(秒) */
export const BATTLE_MIN_PLAY = 90;

let wanted: BgmScene | null = null;
let current: { scene: BgmScene; file: string; el: HTMLAudioElement; gain: GainNode; started: number } | null = null;
let pending: ReturnType<typeof setTimeout> | null = null;
let lastFile: string | undefined;
/** メニューの場面(作戦命令などを閉じたときに戻る先) */
let menuScene: BgmScene = "title";

/** 今の場面の曲にする(同じ場面なら何もしない) */
export function setBgmScene(scene: BgmScene | null): void {
  if (scene === wanted) return;
  wanted = scene;
  onAudioStart(() => schedule());
}

/** メニューの画面の場面(Menu が決める)。作戦命令などを閉じたら restoreMenuBgm で戻る */
export function setMenuBgm(scene: BgmScene): void {
  menuScene = scene;
  setBgmScene(scene);
}
export function restoreMenuBgm(): void {
  setBgmScene(menuScene);
}

/** 戦闘の中の入れ替えは、今の曲が短ければ流し終えるまで待つ */
function schedule(): void {
  if (pending) clearTimeout(pending);
  pending = null;
  const g = audioGraph();
  const c = current;
  if (g && c && isBattle(c.scene) && isBattle(wanted)) {
    const played = g.ctx.currentTime - c.started;
    if (played < BATTLE_MIN_PLAY) {
      pending = setTimeout(() => schedule(), (BATTLE_MIN_PLAY - played) * 1000);
      return;
    }
  }
  void switchTo(wanted);
}

async function switchTo(scene: BgmScene | null, next = false): Promise<void> {
  const g = audioGraph();
  if (!g || scene !== wanted) return;
  const list = await tracks();
  if (scene !== wanted) return;
  if (!next && current && scene && current.scene !== scene && candidates(list, scene).some((t) => t.file === current!.file)) {
    // 新しい場面にも今の曲が合えば、切らずにそのまま流す
    current.scene = scene;
    return;
  }
  fadeOut();
  if (!scene) return;
  const track = pickTrack(list, scene, Math.random(), lastFile);
  if (!track) return;
  lastFile = track.file;
  const el = new Audio(`/audio/bgm/${track.file}`);
  el.loop = false;
  el.crossOrigin = "anonymous";
  const src = g.ctx.createMediaElementSource(el);
  const gain = g.ctx.createGain();
  gain.gain.setValueAtTime(0.0001, g.ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(1, g.ctx.currentTime + FADE);
  src.connect(gain).connect(g.bgm);
  const me = { scene, file: track.file, el, gain, started: g.ctx.currentTime };
  current = me;
  // 終わりの前に溶暗して次の曲(同じ場面の、前と違う曲。1曲だけなら同じ曲を頭から)
  const onTime = () => {
    if (current !== me || !Number.isFinite(el.duration)) return;
    if (el.duration - el.currentTime <= FADE) {
      el.removeEventListener("timeupdate", onTime);
      if (pending) clearTimeout(pending);
      pending = null;
      if (track.once && wanted === me.scene) fadeOut();
      else void switchTo(wanted, true);
    }
  };
  el.addEventListener("timeupdate", onTime);
  try {
    await el.play();
  } catch {
    /* 読めない曲は鳴らさない */
  }
}

function fadeOut(): void {
  const g = audioGraph();
  const c = current;
  current = null;
  if (!g || !c) return;
  const t = g.ctx.currentTime;
  c.gain.gain.cancelScheduledValues(t);
  c.gain.gain.setValueAtTime(Math.max(0.0001, c.gain.gain.value), t);
  c.gain.gain.exponentialRampToValueAtTime(0.0001, t + FADE);
  setTimeout(() => {
    c.el.pause();
    c.gain.disconnect();
  }, FADE * 1000 + 100);
}
