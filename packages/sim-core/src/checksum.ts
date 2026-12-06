import { contentHash } from "./scenarioFile.js";
import type { GameState } from "./turn.js";

/**
 * 状態のチェックサム(ユーザー判断 2026-12)。解決した後の状態の中身(乱数の状態を含む)のハッシュで、
 * 同じシナリオ・シード・命令から同じ状態が出来たか(決定論が保たれたか)を照らし合わせる。
 * 記録に毎ターン残し、続きから・戦役の戦闘の結果・オンライン対戦の記録の再生で、どのターンから食い違ったかを見つける。
 * 改ざん防止ではない(作り直せる)。キーの順序には依存しない(contentHash)
 */
export function stateChecksum(state: GameState): string {
  return contentHash(state);
}

/**
 * 記録したチェックサムと、作り直した状態のチェックサムを照らし合わせる。
 * 食い違った最初のターン(1始まり。記録の turns の何番目か)を返し、どれも合えば null。記録にないターンは比べない
 */
export function firstMismatch(recorded: readonly string[] | undefined, replayed: readonly string[]): number | null {
  if (!recorded) return null;
  const n = Math.min(recorded.length, replayed.length);
  for (let i = 0; i < n; i++) if (recorded[i] !== replayed[i]) return i + 1;
  return null;
}
