/**
 * 前段の航空戦(BVR4。ユーザー判断 2026-12、docs/research/bvr.md の4.3)。
 *
 * 航空戦だけの作戦(盤上の航空隊・飛行場・地対空誘導弾)を先に戦い、その結果で次の陸の作戦の航空司令部の飛行隊の機数を変える。
 * - 戦闘機の飛行隊:航空戦の同じ陣営の戦闘機の生き残りの割合(機数で数える)
 * - 攻撃機・偵察機など:航空戦の攻撃機の生き残りの割合 × 飛行場の残りの割合(閉じられた飛行場からは出られない)。
 *   航空戦に攻撃機を出さなかった陣営は飛行場の残りだけ(偵察機・早期警戒機の生き残りは数えない)
 * - 低く飛ぶ機(ヘリコプター):変えない(前線の着陸場から飛び、航空撃滅戦の外)
 * 割合は1を超えない。機数は四捨五入し、0になった飛行隊は外す。
 */
import type { GameState } from "./turn.js";
import type { SimContext } from "./context.js";
import type { ScenarioFile } from "./scenarioFile.js";
import { aircraftOf } from "./air-groups.js";

/** 航空戦の陣営ごとの生き残りの割合 */
export interface AirPreludeSide {
  /** 戦闘機の機数の生き残りの割合 */
  fighters: number;
  /** 攻撃機の機数の生き残りの割合(攻撃機がいなければ1) */
  strike: number;
  /** 飛行場の戦力の残りの割合(始めの戦力に対して) */
  bases: number;
}

/** 航空戦の始めと終わりの状態から、陣営ごとの生き残りの割合を出す */
export function airPreludeSides(start: GameState, final: GameState, ctx: SimContext): Record<string, AirPreludeSide> {
  const after = new Map([...final.units, ...(final.escaped ?? [])].map((u) => [u.id, u]));
  const sum: Record<string, { f0: number; f1: number; s0: number; s1: number; b0: number; b1: number }> = {};
  for (const u of start.units) {
    const toe = ctx.toes.toes[u.toe];
    if (!toe) continue;
    const t = (sum[u.side] ??= { f0: 0, f1: 0, s0: 0, s1: 0, b0: 0, b1: 0 });
    const end = after.get(u.id)?.strength ?? 0;
    if (toe.airbase) {
      t.b0 += u.strength;
      t.b1 += Math.min(end, u.strength);
      continue;
    }
    if (!toe.air) continue;
    const n = aircraftOf(toe);
    if (toe.air.role === "fighter") {
      t.f0 += n * u.strength;
      t.f1 += n * Math.min(end, u.strength);
    } else if (toe.air.role === "strike") {
      t.s0 += n * u.strength;
      t.s1 += n * Math.min(end, u.strength);
    }
  }
  const share = (a: number, b: number) => (b > 0 ? Math.min(1, a / b) : 1);
  return Object.fromEntries(Object.entries(sum).map(([s, t]) => [s, { fighters: share(t.f1, t.f0), strike: share(t.s1, t.s0), bases: share(t.b1, t.b0) }]));
}

/**
 * 陸の作戦のシナリオに前段の結果を掛ける。airSides は航空戦の陣営ごとの割合、mapping は陸の陣営 → 航空戦の陣営。
 * toeRole は編制表の ID から航空の役割と高さを返す(読み込んだパックから)
 */
export function applyAirPrelude(
  def: ScenarioFile,
  airSides: Record<string, AirPreludeSide>,
  mapping: Record<string, string>,
  toeRole: (toe: string) => { role: string; low: boolean } | undefined,
): ScenarioFile {
  const airForces = (def.rules.airForces ?? []).map((f) => {
    const a = airSides[mapping[f.side] ?? ""];
    if (!a) return f;
    const squadrons = f.squadrons
      .map((q) => {
        const r = toeRole(q.toe);
        if (!r || r.low) return q;
        const k = r.role === "fighter" ? a.fighters : a.strike * a.bases;
        return { ...q, aircraft: Math.round(q.aircraft * Math.min(1, Math.max(0, k))) };
      })
      .filter((q) => q.aircraft > 0);
    return { ...f, squadrons };
  });
  return { ...def, rules: { ...def.rules, airForces } };
}
