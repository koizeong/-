import { audioGraph, onAudioStart } from "./audio.js";

/**
 * BGM(ユーザー判断 2026-12。曲はユーザーが作る)。
 * 曲は public/audio/bgm/ に置き、public/audio/bgm/manifest.json に場面ごとに書く:
 *   { "tracks": [ { "file": "title.ogg", "title": "表紙", "scenes": ["title"] }, ... ] }
 * 場面:title(表紙と各メニュー)・briefing(作戦命令)・battle(陸の戦闘)・naval(海戦)・campaign(戦役地図)・war(戦争地図)・
 * victory・defeat(結果)。1つの場面に曲が2つ以上あれば順に回す。曲のない場面は title の曲、それもなければ鳴らさない。
 * 場面が変わると2秒かけて入れ替える。音量は audio.ts の BGM の系統。
 */

export type BgmScene = "title" | "briefing" | "battle" | "naval" | "campaign" | "war" | "victory" | "defeat";

interface Track {
  file: string;
  title?: string;
  scenes: BgmScene[];
  /** 繰り返さない(勝敗の短い曲など) */
  once?: boolean;
}

let manifest: Promise<Track[]> | null = null;
function tracks(): Promise<Track[]> {
  manifest ??= fetch("/audio/bgm/manifest.json")
    .then((r) => (r.ok ? r.json() : { tracks: [] }))
    .then((m: { tracks?: Track[] }) => (Array.isArray(m.tracks) ? m.tracks.filter((t) => typeof t.file === "string" && Array.isArray(t.scenes)) : []))
    .catch(() => []);
  return manifest;
}

/** 場面に合う曲(n 回目に選ぶもの)。曲のない場面は title の曲 */
export function pickTrack(list: readonly Track[], scene: BgmScene, n: number): Track | null {
  let c = list.filter((t) => t.scenes.includes(scene));
  if (!c.length && scene !== "victory" && scene !== "defeat") c = list.filter((t) => t.scenes.includes("title"));
  return c.length ? c[n % c.length]! : null;
}

const FADE = 2;
let wanted: BgmScene | null = null;
let current: { scene: BgmScene; el: HTMLAudioElement; gain: GainNode } | null = null;
const plays = new Map<BgmScene, number>();

/** 今の場面の曲にする(同じ場面なら何もしない) */
export function setBgmScene(scene: BgmScene | null): void {
  if (scene === wanted) return;
  wanted = scene;
  onAudioStart(() => void switchTo(scene));
}

async function switchTo(scene: BgmScene | null): Promise<void> {
  const g = audioGraph();
  if (!g || scene !== wanted) return;
  const list = await tracks();
  if (scene !== wanted) return;
  fadeOut();
  if (!scene) return;
  const n = plays.get(scene) ?? 0;
  const track = pickTrack(list, scene, n);
  if (!track) return;
  plays.set(scene, n + 1);
  const el = new Audio(`/audio/bgm/${track.file}`);
  el.loop = !track.once;
  el.crossOrigin = "anonymous";
  const src = g.ctx.createMediaElementSource(el);
  const gain = g.ctx.createGain();
  gain.gain.setValueAtTime(0.0001, g.ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(1, g.ctx.currentTime + FADE);
  src.connect(gain).connect(g.bgm);
  current = { scene, el, gain };
  // 1つの場面に曲が2つ以上あれば、終わったら次の曲へ
  if (!el.loop || list.filter((t) => t.scenes.includes(scene)).length > 1) {
    el.loop = false;
    el.addEventListener("ended", () => {
      if (current?.el === el && !track.once) {
        wanted = null;
        setBgmScene(scene);
      }
    });
  }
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
