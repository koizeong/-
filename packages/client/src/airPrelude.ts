/**
 * 前段の航空戦(BVR4。docs/research/bvr.md の4.3)の画面の覚え書き。タブの間だけ覚える(sessionStorage)。
 * 作戦命令で「前段を先に遊ぶ」→ 航空戦の作戦 → 結果の画面の「この結果で〇〇の作戦命令へ」→ 作戦命令で「遊んだ結果を使う」
 */
import type { GameRecord } from "@brigade/protocol";

const PENDING = "brigade.airPrelude.pending";
const RECORD = "brigade.airPrelude.record.";
const OPEN = "brigade.openBriefing";

/** 遊んでいる前段:どの作戦(陣営・編成の選択)の前段か */
export interface PreludePending {
  land: string;
  landName: string;
  landSide: string;
  air: string;
  preset?: string;
}

function read<T>(key: string): T | null {
  try {
    const s = sessionStorage.getItem(key);
    return s ? (JSON.parse(s) as T) : null;
  } catch {
    return null;
  }
}
function write(key: string, v: unknown): void {
  try {
    if (v === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* 覚えられなくても遊べる */
  }
}

export const preludePending = (): PreludePending | null => read<PreludePending>(PENDING);
export const setPreludePending = (p: PreludePending | null): void => write(PENDING, p);
/** 遊び終えた前段の記録(作戦ごと) */
export const preludeRecordFor = (land: string): GameRecord | null => read<GameRecord>(RECORD + land);
export const savePreludeRecord = (land: string, r: GameRecord | null): void => write(RECORD + land, r);
/** 次に作戦の選択を開いたら、すぐこの作戦・陣営の作戦命令を開く */
export const setOpenBriefing = (v: { scenario: string; side: string; preset?: string } | null): void => write(OPEN, v);
export function takeOpenBriefing(): { scenario: string; side: string; preset?: string } | null {
  const v = read<{ scenario: string; side: string; preset?: string }>(OPEN);
  write(OPEN, null);
  return v;
}
