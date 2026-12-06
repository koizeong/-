/**
 * 戦闘の BGM の戦況(通常・優勢・劣勢。ユーザー判断 2026-12)。ルールには関わらない。
 * 霧の内側から分かることだけで測る:自軍の損耗(正確)と敵の損耗の見積もり、始めからの目標の持ち主の変わり方。
 * 頻繁に曲が変わらないように縛る:
 *  - 戦況はターンごとに1回だけ測る(再生中は測らない)。MOOD_FROM_TURN ターン目より前は通常のまま
 *  - 入る閾値 ENTER と、とどまる閾値 STAY を分ける(行き来しない)
 *  - 同じ判定が MOOD_STREAK ターン続いてから変える
 *  - 曲の入れ替えはさらに、今の曲を一定の時間流してから(bgm.ts の BATTLE_MIN_PLAY)
 */

export type BattleMood = "normal" | "winning" | "losing";

export interface MoodInput {
  turn: number;
  ownLoss: number;
  enemyLoss: number;
  /** 目標の持ち主(陣営の ID か null) */
  objectives: Record<string, string | null>;
  mySide: string;
}

export interface MoodState {
  mood: BattleMood;
  /** 今の判定と違う判定が続いた数と、その判定 */
  streak: number;
  candidate: BattleMood;
  lastTurn: number;
  /** 始めに見た目標の持ち主 */
  start: Record<string, string | null> | null;
}

export const MOOD_FROM_TURN = 3;
export const MOOD_STREAK = 2;
const ENTER = 0.1;
const STAY = 0.04;
/** 目標をすべて奪った・奪われたときの重み(損耗の差に足す) */
const OBJECTIVE_WEIGHT = 0.3;

export const initialMood = (): MoodState => ({ mood: "normal", streak: 0, candidate: "normal", lastTurn: -1, start: null });

/** 優勢なら正・劣勢なら負の点(損耗の差と、始めからの目標の得失) */
export function moodScore(inp: MoodInput, start: Record<string, string | null>): number {
  const ids = Object.keys(inp.objectives);
  let objective = 0;
  for (const id of ids) {
    const was = start[id] ?? null;
    const now = inp.objectives[id] ?? null;
    if (was === now) continue;
    if (now === inp.mySide) objective += 1;
    else if (was === inp.mySide) objective -= 1;
    else if (now !== null && was === null) objective -= 0.5; // 誰のものでもなかった目標を敵が取った
    else if (now === null && was !== null) objective += 0.5; // 敵の目標を空けさせた
  }
  return inp.enemyLoss - inp.ownLoss + (ids.length ? (OBJECTIVE_WEIGHT * objective) / ids.length : 0);
}

/** そのターンの判定(閾値は今の戦況で変わる) */
function judge(score: number, mood: BattleMood): BattleMood {
  if (mood === "winning" ? score >= STAY : score >= ENTER) return "winning";
  if (mood === "losing" ? score <= -STAY : score <= -ENTER) return "losing";
  return "normal";
}

/** ターンが進んだら測り直す。同じターンなら何も変えない */
export function updateMood(st: MoodState, inp: MoodInput): MoodState {
  if (inp.turn === st.lastTurn) return st;
  const start = st.start ?? { ...inp.objectives };
  if (inp.turn < MOOD_FROM_TURN) return { ...st, start, lastTurn: inp.turn };
  const j = judge(moodScore(inp, start), st.mood);
  if (j === st.mood) return { ...st, start, lastTurn: inp.turn, streak: 0, candidate: j };
  const streak = j === st.candidate ? st.streak + 1 : 1;
  if (streak >= MOOD_STREAK) return { mood: j, streak: 0, candidate: j, lastTurn: inp.turn, start };
  return { ...st, start, lastTurn: inp.turn, streak, candidate: j };
}
