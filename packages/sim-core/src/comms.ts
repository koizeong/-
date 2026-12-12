import { isAirGroup } from "./air-groups.js";
import { commanderEffect } from "./commanders.js";
import type { SimContext } from "./context.js";
import { distance, type Vec2 } from "./geometry.js";
import { isNaval } from "./naval.js";
import type { Unit } from "./unit.js";

/**
 * 連絡(仮実装。ユーザー判断 2026-12、ルールパックの comms・docs/research/command-comms.md)。
 * 無線のない部隊が電話線の先から離れると、観測射撃の修正が伝令の足の分だけ遅れる。
 * 命令(移動・姿勢・条件付き命令)は遅らせない:回り込み・別働隊の動きはそのまま効き、罰があるのは「その場で頼む砲撃」だけ。
 * 標定した地点(計画の射撃)と地図射撃も遅らせない。練度・指揮官(自律して戦える部隊)と、近くの味方の線への中継で縮む
 */

/** この試合で効いている連絡の決まり(なければ undefined)。試しの決まり(optIn)はシナリオの rules.comms が true のときだけ */
export function activeComms(ctx: Pick<SimContext, "rules" | "scenario">): SimContext["rules"]["comms"] {
  const c = ctx.rules.comms;
  if (!c || ctx.scenario.comms === false) return undefined;
  if (c.optIn && ctx.scenario.comms !== true) return undefined;
  return c;
}

/** 無線を持つ編制表か(書いていなければルールパックの defaultRadio) */
export function hasRadio(toeId: string, ctx: Pick<SimContext, "rules" | "toes">): boolean {
  return ctx.toes.toes[toeId]?.radio ?? ctx.rules.comms?.defaultRadio ?? false;
}

function linkable(u: Unit, ctx: SimContext): boolean {
  return u.strength > 0 && !isNaval(u, ctx) && !isAirGroup(u, ctx);
}

/** 電話線の先までの距離(m)。無線のある部隊は0 */
function wireGap(u: Unit, ctx: SimContext): number {
  if (hasRadio(u.toe, ctx)) return 0;
  return u.wireEnd ? distance(u.pos, u.wireEnd) : 0;
}

/**
 * 伝令が後ろの線へ届くまでの距離(m):自分の線の先か、近くの味方(relayM の内)へ走ってその味方の線を使うか、近いほう
 */
export function commsGapM(u: Unit, units: readonly Unit[], ctx: SimContext): number {
  const c = activeComms(ctx);
  if (!c) return 0;
  let best = wireGap(u, ctx);
  if (best <= c.freeM) return best;
  for (const f of units) {
    if (f.side !== u.side || f.id === u.id || !linkable(f, ctx)) continue;
    const d = distance(u.pos, f.pos);
    if (d > c.relayM || d >= best) continue;
    best = Math.min(best, d + wireGap(f, ctx));
  }
  return best;
}

/** 観測射撃の修正の遅れ(分)。連絡の決まりがなければ0 */
export function commsDelayMinutes(u: Unit, units: readonly Unit[], ctx: SimContext): number {
  const c = activeComms(ctx);
  if (!c || !linkable(u, ctx)) return 0;
  const over = commsGapM(u, units, ctx) - c.freeM;
  if (over <= 0) return 0;
  const level = u.training ?? ctx.rules.training.default;
  const k = (c.trainingMultiplier[level] ?? 1) * commanderEffect(u, "commsDelay", ctx);
  return Math.min(c.maxMinutes, (over / c.runnerMpm) * k);
}

/**
 * ターンの終わりに電話線を部隊へ寄せる。まだ線を引いていない部隊は、このターンの始めの位置から引き始める。
 * 動いたターンは wireLayMpm、動かなかったターンは wireCatchUpMpm で追う(夜は長いのでまとめて追いつく)
 */
export function advanceWires(units: Unit[], startPos: ReadonlyMap<string, Vec2>, turnSeconds: number, ctx: SimContext): void {
  const c = activeComms(ctx);
  if (!c) return;
  for (const u of units) {
    if (!linkable(u, ctx)) continue;
    const from = startPos.get(u.id) ?? u.pos;
    const wire = u.wireEnd ?? { ...from };
    const moved = distance(from, u.pos) > 50;
    const step = ((moved ? c.wireLayMpm : c.wireCatchUpMpm) * turnSeconds) / 60;
    const d = distance(wire, u.pos);
    u.wireEnd = d <= step ? { x: u.pos.x, y: u.pos.y } : { x: wire.x + ((u.pos.x - wire.x) * step) / d, y: wire.y + ((u.pos.y - wire.y) * step) / d };
  }
}
