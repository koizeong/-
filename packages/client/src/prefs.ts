import { desktop } from "./desktop.js";
import { useEffect, useState } from "react";

/**
 * 画面の好み(ブラウザに覚える。ルールには関わらない)。設定の画面と、戦闘中の地図などで同じ値を使い、
 * どちらで変えてもすぐ効くように変わったことを知らせる。
 * 保存の鍵は前からのもの(brigade.flavor・brigade.opPhoto)をそのまま使う。
 */
export interface Prefs {
  /** 演出(航空機・煙・天候・夜の暗さ・残骸の炎) */
  flavor: boolean;
  /** 画面の大きさ(文字と部品。1 = 標準) */
  uiScale: number;
  /** ターン終了の前に、命令を出していない部隊の数を確かめる */
  confirmEndTurn: boolean;
  /** AI の難易度(新しく始める戦闘に効く。続きからは記録の難易度) */
  aiLevel: "easy" | "normal" | "hard";
  /** 連絡の決まり(試し)を入れて始める(第二次大戦の作戦。新しく始める戦闘に効く) */
  commsTrial: boolean;
  /** 地図の地形を絵で描く(試作。切ると前の単色のセル) */
  terrainArt: boolean;
}

export const AI_LEVEL_NAMES: Record<Prefs["aiLevel"], { name: string; note: string }> = {
  easy: { name: "易しい", note: "判断のぶれが大きく、押している相手に詰めず、砲撃・空襲などの支援を半分しか使わない" },
  normal: { name: "標準", note: "ふつうの AI" },
  hard: { name: "難しい", note: "判断のぶれがほとんどなく、やや攻め気。兵力や視界の上乗せはしない" },
};

export const UI_SCALES = [0.9, 1, 1.1, 1.25] as const;

const KEYS: { [K in keyof Prefs]: string } = { flavor: "brigade.flavor", uiScale: "brigade.uiScale", confirmEndTurn: "brigade.confirmEndTurn", aiLevel: "brigade.aiLevel", commsTrial: "brigade.commsTrial", terrainArt: "brigade.terrainArt" };
const DEFAULTS: Prefs = { flavor: true, uiScale: 1, confirmEndTurn: false, aiLevel: "normal", commsTrial: false, terrainArt: true };

function read<K extends keyof Prefs>(k: K): Prefs[K] {
  try {
    const raw = localStorage.getItem(KEYS[k]);
    if (raw === null) return DEFAULTS[k];
    if (k === "flavor" || k === "terrainArt") return (raw !== "off") as Prefs[K];
    if (k === "confirmEndTurn" || k === "commsTrial") return (raw === "on") as Prefs[K];
    if (k === "aiLevel") return (raw === "easy" || raw === "hard" ? raw : "normal") as Prefs[K];
    const v = Number(raw);
    return ((UI_SCALES as readonly number[]).includes(v) ? v : DEFAULTS.uiScale) as Prefs[K];
  } catch {
    return DEFAULTS[k];
  }
}

const listeners = new Set<() => void>();

export function getPref<K extends keyof Prefs>(k: K): Prefs[K] {
  return read(k);
}

export function setPref<K extends keyof Prefs>(k: K, v: Prefs[K]): void {
  try {
    localStorage.setItem(KEYS[k], typeof v === "boolean" ? (v ? "on" : "off") : String(v));
  } catch {
    /* 保存できなくても今の間は効く */
    memory[k] = v;
  }
  if (k === "uiScale") applyUiScale();
  for (const f of listeners) f();
}
const memory: Partial<Prefs> = {};

export function usePref<K extends keyof Prefs>(k: K): [Prefs[K], (v: Prefs[K]) => void] {
  const [v, setV] = useState<Prefs[K]>(() => memory[k] ?? read(k));
  useEffect(() => {
    const f = () => setV(memory[k] ?? read(k));
    listeners.add(f);
    return () => void listeners.delete(f);
  }, [k]);
  return [v, (x) => setPref(k, x)];
}

/**
 * 画面の大きさ:デスクトップ版はウィンドウの拡大(Electron の setZoomFactor。地図の座標もずれない)。
 * ブラウザではページから拡大を変えられないので、ブラウザの拡大縮小(Ctrl + / Ctrl −)を使ってもらう
 */
export function applyUiScale(): void {
  const s = memory.uiScale ?? read("uiScale");
  void desktop?.setZoom?.(s);
}

/** 画面の大きさを変えられるか(デスクトップ版だけ) */
export function canScaleUi(): boolean {
  return !!desktop?.setZoom;
}
