/**
 * 音(ユーザー判断 2026-12):効果音と BGM の音量の系統。ルールには関わらない。
 * 効果音は素材のファイルなしでブラウザの中で合成する(Web Audio)。素材を足すときは public/audio/sfx/<種類>.ogg|mp3 を置き、
 * public/audio/sfx/manifest.json の { "files": { "<種類>": "<ファイル名>" } } に書けば、合成の代わりにそれを鳴らす。
 * BGM は bgm.ts(public/audio/bgm/manifest.json)。
 * ブラウザは人が画面を触るまで音を出させないので、最初のクリック・キーで音の文脈を始める(initAudio)。
 */

export type Sfx =
  | "rifle"
  | "mg"
  | "cannon"
  | "artillery"
  | "explosion"
  | "bigExplosion"
  | "naval"
  | "splash"
  | "shellHit"
  | "torpedo"
  | "plane"
  | "flak"
  | "volley"
  | "musket"
  | "click"
  | "order"
  | "turnEnd"
  | "alert"
  | "victory"
  | "defeat";

export const SFX_KINDS: readonly Sfx[] = [
  "rifle", "mg", "cannon", "artillery", "explosion", "bigExplosion", "naval", "splash", "shellHit", "torpedo",
  "plane", "flak", "volley", "musket", "click", "order", "turnEnd", "alert", "victory", "defeat",
];

export interface AudioSettings {
  /** 全体・BGM・効果音の音量(0〜1) */
  master: number;
  bgm: number;
  sfx: number;
  muted: boolean;
  /** ボタンを押したときの音 */
  uiSounds: boolean;
}

const KEY = "brigade.audio.v1";
export const DEFAULT_AUDIO: AudioSettings = { master: 0.8, bgm: 0.3, sfx: 0.7, muted: false, uiSounds: true };

function clamp01(x: unknown, d: number): number {
  return typeof x === "number" && Number.isFinite(x) ? Math.max(0, Math.min(1, x)) : d;
}

export function loadAudioSettings(): AudioSettings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<AudioSettings> | null;
    if (!raw || typeof raw !== "object") return { ...DEFAULT_AUDIO };
    return {
      master: clamp01(raw.master, DEFAULT_AUDIO.master),
      bgm: clamp01(raw.bgm, DEFAULT_AUDIO.bgm),
      sfx: clamp01(raw.sfx, DEFAULT_AUDIO.sfx),
      muted: typeof raw.muted === "boolean" ? raw.muted : DEFAULT_AUDIO.muted,
      uiSounds: typeof raw.uiSounds === "boolean" ? raw.uiSounds : DEFAULT_AUDIO.uiSounds,
    };
  } catch {
    return { ...DEFAULT_AUDIO };
  }
}

let settings: AudioSettings = typeof localStorage === "undefined" ? { ...DEFAULT_AUDIO } : loadAudioSettings();
const listeners = new Set<(s: AudioSettings) => void>();

export function audioSettings(): AudioSettings {
  return settings;
}

export function setAudioSettings(next: Partial<AudioSettings>): void {
  settings = { ...settings, ...next };
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    /* 保存できなくても今の間は効く */
  }
  applyGains();
  for (const f of listeners) f(settings);
}

export function onAudioSettings(f: (s: AudioSettings) => void): () => void {
  listeners.add(f);
  return () => listeners.delete(f);
}

// ---- 音の文脈と音量の系統 ----

interface Graph {
  ctx: AudioContext;
  master: GainNode;
  bgm: GainNode;
  sfx: GainNode;
  noise: AudioBuffer;
}
let graph: Graph | null = null;
const startHooks: (() => void)[] = [];

/** 音の文脈ができたら呼ぶ(BGM が待っている曲を始めるのに使う) */
export function onAudioStart(f: () => void): void {
  if (graph) f();
  else startHooks.push(f);
}

export function audioGraph(): Graph | null {
  return graph;
}

function applyGains(): void {
  if (!graph) return;
  const t = graph.ctx.currentTime;
  graph.master.gain.setTargetAtTime(settings.muted ? 0 : settings.master, t, 0.05);
  graph.bgm.gain.setTargetAtTime(settings.bgm, t, 0.05);
  graph.sfx.gain.setTargetAtTime(settings.sfx, t, 0.05);
}

function makeGraph(): Graph | null {
  const AC = (globalThis as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }).AudioContext ??
    (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  const ctx = new AC();
  const master = ctx.createGain();
  // 大きな音が重なっても割れないように、最後に軽く押さえる
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.ratio.value = 6;
  master.connect(comp).connect(ctx.destination);
  const bgm = ctx.createGain();
  const sfx = ctx.createGain();
  bgm.connect(master);
  sfx.connect(master);
  // 2秒のホワイトノイズ(擦れる音・爆発の元)。決まった種で作る
  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const ch = noise.getChannelData(0);
  let seed = 12345;
  for (let i = 0; i < ch.length; i++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    ch[i] = (seed / 0x7fffffff) * 2 - 1;
  }
  return { ctx, master, bgm, sfx, noise };
}

/** 最初の操作で音の文脈を始める。ボタンを押したときの音もここで鳴らす */
export function initAudio(): void {
  if (typeof window === "undefined") return;
  const start = () => {
    if (!graph) {
      graph = makeGraph();
      if (!graph) return;
      applyGains();
      void loadSampleManifest();
      for (const f of startHooks.splice(0)) f();
    }
    if (graph.ctx.state === "suspended") void graph.ctx.resume();
  };
  window.addEventListener("pointerdown", start, true);
  window.addEventListener("keydown", start, true);
  window.addEventListener(
    "click",
    (e) => {
      const el = e.target instanceof Element ? e.target.closest("button, summary, [role=tab], select, input[type=checkbox], input[type=radio]") : null;
      if (el && !(el as HTMLButtonElement).disabled && settings.uiSounds) playSfx("click");
    },
    true,
  );
}

// ---- 素材のファイル(あれば合成の代わりに鳴らす) ----

/** 種類ごとの素材(いくつかあれば毎回選び直す)と、素材の音量の物差し */
const samples = new Map<Sfx, AudioBuffer[]>();
const sampleGain = new Map<Sfx, number>();
const lastPick = new Map<Sfx, number>();

/**
 * 素材の一覧 public/audio/sfx/manifest.json:
 *   { "files": { "<種類>": "<ファイル>" | ["<ファイル>", ...] }, "gain": { "<種類>": 倍率 }, "credits": [...] }
 * 同じ種類に何通りか置けば、鳴らすたびに前と違うものを選ぶ(同じ音の繰り返しを避ける)
 */
async function loadSampleManifest(): Promise<void> {
  try {
    const res = await fetch("/audio/sfx/manifest.json");
    if (!res.ok) return;
    const m = (await res.json()) as { files?: Record<string, string | string[]>; gain?: Record<string, number> };
    for (const [kind, files] of Object.entries(m.files ?? {})) {
      if (!(SFX_KINDS as readonly string[]).includes(kind) || !graph) continue;
      const bufs: AudioBuffer[] = [];
      for (const file of Array.isArray(files) ? files : [files]) {
        try {
          const r = await fetch(`/audio/sfx/${file}`);
          if (r.ok) bufs.push(await graph.ctx.decodeAudioData(await r.arrayBuffer()));
        } catch {
          /* 読めない素材は飛ばす */
        }
      }
      if (bufs.length) samples.set(kind as Sfx, bufs);
      const g = m.gain?.[kind];
      if (typeof g === "number" && g > 0) sampleGain.set(kind as Sfx, g);
    }
  } catch {
    /* 素材がなければ合成で鳴らす */
  }
}

/** 何通りかの素材から、前と違うものを選ぶ */
function pickSample(kind: Sfx): AudioBuffer | undefined {
  const bufs = samples.get(kind);
  if (!bufs?.length) return undefined;
  let i = Math.floor(Math.random() * bufs.length);
  if (bufs.length > 1 && i === lastPick.get(kind)) i = (i + 1) % bufs.length;
  lastPick.set(kind, i);
  return bufs[i];
}

/** 画面の音(ボタン・合図)は揺らさない。戦場の音は高さと大きさを少し揺らして、同じ素材でも毎回少し違って聞こえるように */
const STEADY: ReadonlySet<Sfx> = new Set<Sfx>(["click", "order", "turnEnd", "alert", "victory", "defeat"]);

// ---- 鳴らす ----

export interface PlayOptions {
  /** 左右(-1〜1) */
  pan?: number;
  /** 音量の倍率(遠い・小さい出来事は小さく) */
  gain?: number;
  /** 何秒後に鳴らすか */
  delay?: number;
}

/** 同じ種類の音を続けて鳴らす間隔の下限(秒)。たくさんの撃ち合いが重なっても音が団子にならないように */
const MIN_GAP: Partial<Record<Sfx, number>> = {
  rifle: 0.05, mg: 0.12, cannon: 0.09, artillery: 0.12, explosion: 0.1, naval: 0.12, splash: 0.06, shellHit: 0.08, flak: 0.15,
  volley: 0.15, musket: 0.08, click: 0.03, plane: 0.6,
};
/** 同時に鳴っている効果音の上限 */
const MAX_VOICES = 28;
const lastAt = new Map<Sfx, number>();
let voices = 0;

export function playSfx(kind: Sfx, opt: PlayOptions = {}): void {
  const g = graph;
  if (!g || settings.muted || settings.master <= 0 || settings.sfx <= 0) return;
  if (g.ctx.state !== "running") return;
  const at = g.ctx.currentTime + Math.max(0, opt.delay ?? 0);
  const gap = MIN_GAP[kind] ?? 0;
  const prev = lastAt.get(kind);
  if (prev !== undefined && Math.abs(at - prev) < gap) return;
  if (voices >= MAX_VOICES) return;
  lastAt.set(kind, at);
  const sample = pickSample(kind);
  const steady = STEADY.has(kind);
  const jitter = steady ? 1 : 0.85 + Math.random() * 0.3;
  const out = g.ctx.createGain();
  out.gain.value = Math.max(0, Math.min(2, (opt.gain ?? 1) * jitter * (sample ? (sampleGain.get(kind) ?? 1) : 1)));
  let tail: AudioNode = out;
  // 遠い・小さい出来事(音量の倍率が小さい)は高い音を削って、くぐもって聞こえるように
  const far = steady ? 0 : Math.max(0, Math.min(1, (0.7 - (opt.gain ?? 1)) / 0.6));
  if (far > 0) {
    const lp = g.ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 9000 * Math.pow(0.12, far);
    tail.connect(lp);
    tail = lp;
  }
  if (opt.pan && g.ctx.createStereoPanner) {
    const p = g.ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, opt.pan));
    tail.connect(p);
    tail = p;
  }
  tail.connect(g.sfx);
  voices++;
  const rate = steady ? 1 : 0.94 + Math.random() * 0.12;
  const dur = sample ? playSample(g, sample, out, at, rate) : SYNTH[kind](g, out, at);
  setTimeout(() => {
    voices--;
    out.disconnect();
    tail.disconnect();
  }, (at - g.ctx.currentTime + dur + 0.2) * 1000);
}

function playSample(g: Graph, buf: AudioBuffer, out: AudioNode, at: number, rate = 1): number {
  const src = g.ctx.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = rate;
  src.connect(out);
  src.start(at);
  return buf.duration / rate;
}

// ---- 合成の部品 ----

/** ノイズの一吹き:filter の種類・周波数(終わりの周波数へ動かせる)、立ち上がりと減衰 */
function noise(
  g: Graph,
  out: AudioNode,
  at: number,
  o: { type: BiquadFilterType; freq: number; freqEnd?: number; q?: number; gain: number; attack?: number; decay: number; offset?: number },
): number {
  const src = g.ctx.createBufferSource();
  src.buffer = g.noise;
  const f = g.ctx.createBiquadFilter();
  f.type = o.type;
  f.frequency.setValueAtTime(o.freq, at);
  if (o.freqEnd) f.frequency.exponentialRampToValueAtTime(o.freqEnd, at + o.decay);
  f.Q.value = o.q ?? 0.7;
  const env = g.ctx.createGain();
  const a = o.attack ?? 0.003;
  env.gain.setValueAtTime(0.0001, at);
  env.gain.exponentialRampToValueAtTime(o.gain, at + a);
  env.gain.exponentialRampToValueAtTime(0.0001, at + a + o.decay);
  src.connect(f).connect(env).connect(out);
  src.start(at, o.offset ?? (at * 7.3) % 1.5);
  src.stop(at + a + o.decay + 0.05);
  return a + o.decay;
}

/** 音程のある音:波形・周波数(終わりの周波数へ動かせる)・立ち上がりと減衰 */
function tone(
  g: Graph,
  out: AudioNode,
  at: number,
  o: { type: OscillatorType; freq: number; freqEnd?: number; gain: number; attack?: number; hold?: number; decay: number },
): number {
  const osc = g.ctx.createOscillator();
  osc.type = o.type;
  osc.frequency.setValueAtTime(o.freq, at);
  const a = o.attack ?? 0.005;
  const h = o.hold ?? 0;
  if (o.freqEnd) osc.frequency.exponentialRampToValueAtTime(o.freqEnd, at + a + h + o.decay);
  const env = g.ctx.createGain();
  env.gain.setValueAtTime(0.0001, at);
  env.gain.exponentialRampToValueAtTime(o.gain, at + a);
  env.gain.setValueAtTime(o.gain, at + a + h);
  env.gain.exponentialRampToValueAtTime(0.0001, at + a + h + o.decay);
  osc.connect(env).connect(out);
  osc.start(at);
  osc.stop(at + a + h + o.decay + 0.05);
  return a + h + o.decay;
}

/** ドンという低い胴鳴り(爆発・砲の発射の芯) */
function thump(g: Graph, out: AudioNode, at: number, freq: number, gain: number, decay: number): number {
  return tone(g, out, at, { type: "sine", freq, freqEnd: freq * 0.45, gain, decay });
}

function boom(g: Graph, out: AudioNode, at: number, size: number): number {
  const d1 = noise(g, out, at, { type: "lowpass", freq: 1400 * size, freqEnd: 120, gain: 0.9, decay: 0.5 + size * 0.7 });
  const d2 = thump(g, out, at, 70 / Math.sqrt(size), 0.9, 0.35 + size * 0.5);
  // 遅れて来る低い響き
  const d3 = noise(g, out, at + 0.08, { type: "lowpass", freq: 260, gain: 0.5, attack: 0.08, decay: 0.8 + size });
  return Math.max(d1, d2, d3 + 0.08);
}

/** 楽器の音(勝敗・ターン終了の合図) */
function note(g: Graph, out: AudioNode, at: number, freq: number, len: number, gain = 0.22): number {
  tone(g, out, at, { type: "triangle", freq, gain, attack: 0.02, hold: len * 0.6, decay: len * 0.6 });
  return tone(g, out, at, { type: "sine", freq: freq * 2, gain: gain * 0.25, attack: 0.02, hold: len * 0.4, decay: len * 0.5 });
}

const SYNTH: Record<Sfx, (g: Graph, out: AudioNode, at: number) => number> = {
  rifle: (g, out, at) => {
    noise(g, out, at, { type: "bandpass", freq: 2200, q: 0.9, gain: 0.45, decay: 0.06 });
    return noise(g, out, at + 0.01, { type: "lowpass", freq: 700, gain: 0.25, decay: 0.18 });
  },
  mg: (g, out, at) => {
    let d = 0;
    for (let i = 0; i < 7; i++) d = 0.075 * i + noise(g, out, at + 0.075 * i, { type: "bandpass", freq: 1500 + (i % 3) * 200, q: 0.8, gain: 0.35, decay: 0.05 });
    noise(g, out, at, { type: "lowpass", freq: 500, gain: 0.15, attack: 0.05, decay: 0.55 });
    return d;
  },
  cannon: (g, out, at) => {
    noise(g, out, at, { type: "bandpass", freq: 1200, q: 0.6, gain: 0.6, decay: 0.08 });
    thump(g, out, at, 110, 0.8, 0.3);
    return noise(g, out, at, { type: "lowpass", freq: 900, freqEnd: 150, gain: 0.6, decay: 0.7 });
  },
  artillery: (g, out, at) => {
    // 遠くの砲の連なり:3つのくぐもった砲声
    let d = 0;
    for (let i = 0; i < 3; i++) {
      const t = at + i * 0.22 + (i === 2 ? 0.07 : 0);
      thump(g, out, t, 60, 0.7, 0.6);
      d = i * 0.29 + noise(g, out, t, { type: "lowpass", freq: 380, freqEnd: 90, gain: 0.7, decay: 1.0 });
    }
    return d;
  },
  explosion: (g, out, at) => boom(g, out, at, 0.8),
  bigExplosion: (g, out, at) => {
    const d = boom(g, out, at, 1.6);
    noise(g, out, at + 0.3, { type: "bandpass", freq: 600, q: 0.5, gain: 0.35, attack: 0.1, decay: 1.6 });
    return Math.max(d, 2);
  },
  naval: (g, out, at) => {
    thump(g, out, at, 45, 1, 1.2);
    noise(g, out, at, { type: "lowpass", freq: 700, freqEnd: 60, gain: 0.9, decay: 1.6 });
    return noise(g, out, at + 0.05, { type: "bandpass", freq: 250, q: 0.4, gain: 0.4, attack: 0.1, decay: 2.2 });
  },
  splash: (g, out, at) => {
    noise(g, out, at, { type: "lowpass", freq: 300, gain: 0.35, decay: 0.3 });
    return noise(g, out, at + 0.03, { type: "bandpass", freq: 1600, freqEnd: 500, q: 0.6, gain: 0.35, attack: 0.08, decay: 0.9 });
  },
  shellHit: (g, out, at) => {
    noise(g, out, at, { type: "bandpass", freq: 2600, q: 1.2, gain: 0.5, decay: 0.12 });
    return boom(g, out, at, 0.6);
  },
  torpedo: (g, out, at) => {
    thump(g, out, at, 38, 1, 1.4);
    noise(g, out, at, { type: "lowpass", freq: 220, gain: 0.9, decay: 1.2 });
    return 0.25 + noise(g, out, at + 0.25, { type: "bandpass", freq: 1100, freqEnd: 300, q: 0.5, gain: 0.45, attack: 0.25, decay: 2.2 });
  },
  plane: (g, out, at) => {
    // 近づいて通り過ぎるエンジンの唸り(音程が少し下がる)
    const len = 3.2;
    for (const [f, k] of [[92, 1], [94.5, 0.7], [186, 0.25]] as const) {
      const osc = g.ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(f * 1.08, at);
      osc.frequency.linearRampToValueAtTime(f * 0.9, at + len);
      const lp = g.ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 700;
      const env = g.ctx.createGain();
      env.gain.setValueAtTime(0.0001, at);
      env.gain.exponentialRampToValueAtTime(0.12 * k, at + len * 0.45);
      env.gain.exponentialRampToValueAtTime(0.0001, at + len);
      osc.connect(lp).connect(env).connect(out);
      osc.start(at);
      osc.stop(at + len + 0.05);
    }
    noise(g, out, at, { type: "bandpass", freq: 900, q: 0.4, gain: 0.12, attack: len * 0.45, decay: len * 0.55 });
    return len;
  },
  flak: (g, out, at) => {
    let d = 0;
    const offs = [0, 0.18, 0.31, 0.55, 0.7];
    offs.forEach((o, i) => {
      noise(g, out, at + o, { type: "bandpass", freq: 900 + i * 90, q: 0.7, gain: 0.4, decay: 0.15 });
      d = o + thump(g, out, at + o, 140, 0.35, 0.18);
    });
    return d;
  },
  volley: (g, out, at) => {
    // 隊列のそろった斉射:わずかにずれた多数のパン
    let d = 0;
    for (let i = 0; i < 14; i++) d = Math.max(d, (i % 7) * 0.025 + noise(g, out, at + (i % 7) * 0.025 + (i > 6 ? 0.01 : 0), { type: "bandpass", freq: 900 + (i % 5) * 150, q: 0.6, gain: 0.22, decay: 0.12 }));
    return Math.max(d, noise(g, out, at, { type: "lowpass", freq: 600, freqEnd: 120, gain: 0.5, decay: 1.0 }));
  },
  musket: (g, out, at) => {
    noise(g, out, at, { type: "bandpass", freq: 1000, q: 0.7, gain: 0.35, decay: 0.1 });
    return noise(g, out, at, { type: "lowpass", freq: 500, gain: 0.25, decay: 0.35 });
  },
  click: (g, out, at) => tone(g, out, at, { type: "sine", freq: 1400, freqEnd: 900, gain: 0.08, decay: 0.03 }),
  order: (g, out, at) => {
    tone(g, out, at, { type: "triangle", freq: 660, gain: 0.12, decay: 0.07 });
    return 0.06 + tone(g, out, at + 0.06, { type: "triangle", freq: 880, gain: 0.12, decay: 0.09 });
  },
  turnEnd: (g, out, at) => {
    // 重く控えめに(ユーザー判断 2026-12):机に判を押すような鈍い胴鳴りと、低い5度の和音がゆっくり消える。高い音は入れない
    thump(g, out, at, 95, 0.28, 0.55);
    noise(g, out, at, { type: "lowpass", freq: 320, freqEnd: 90, gain: 0.16, attack: 0.008, decay: 0.4 });
    tone(g, out, at + 0.03, { type: "triangle", freq: 73.4, gain: 0.08, attack: 0.09, hold: 0.25, decay: 1.1 });
    return 0.03 + tone(g, out, at + 0.03, { type: "sine", freq: 110, gain: 0.05, attack: 0.12, hold: 0.2, decay: 1.0 });
  },
  alert: (g, out, at) => {
    note(g, out, at, 784, 0.12, 0.14);
    return 0.15 + note(g, out, at + 0.15, 784, 0.12, 0.14);
  },
  victory: (g, out, at) => {
    const seq = [523, 659, 784, 1047];
    seq.forEach((f, i) => note(g, out, at + i * 0.16, f, i === 3 ? 0.9 : 0.16));
    return 0.48 + 0.9;
  },
  defeat: (g, out, at) => {
    const seq = [392, 349, 311, 262];
    seq.forEach((f, i) => note(g, out, at + i * 0.28, f, i === 3 ? 1.1 : 0.26, 0.18));
    return 0.84 + 1.1;
  },
};
