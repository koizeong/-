import {
  airAssaultCapable,
  airAssaultError,
  distance,
  isDarkTurn,
  type HqCommand,
  type SideView,
  type SimContext,
  type Unit,
  type Vec2,
} from "@brigade/sim-core";
import type { Assessment } from "./assess.js";

/**
 * 空中機動(CW5。ルールパックの airAssault、docs/research/cold-war.md の9・10)。特技 airmobile の部隊を、
 * 敵が見えていない「自陣営のものでない目標」へヘリコプターで先に降ろす(目標の先取り・退路の遮断)。
 * 熱い降着地点(知っている敵の近く)・飛び立つ所の近くの敵は損害が大きいので避ける
 */

/** 降着地点(目標)から知っている敵がこの距離の内なら選ばない(ルールパックの enemyNearM より広く取る。見えていない対空もある) */
const LZ_CLEAR_FACTOR = 2;
/** 飛び立つ部隊からこの距離の内に知っている敵がいれば運ばない(拾い上げが熱い・撃ち合いの最中) */
const PICKUP_CLEAR_M = 2000;
/** 目標まで、この距離より近ければ運ばない(走って行ける) */
const MIN_LIFT_M = 6000;
/** 戦力がこれより少ない部隊は運ばない */
const MIN_STRENGTH = 0.5;
/** 降着地点の候補:目標から味方の後ろ(自陣営の重心)の向きへずらす距離(m)。目標の真上が降りられない地形のとき */
const LZ_BACKOFFS_M = [0, 500, 1000];

export function airAssaultCommands(view: SideView, a: Assessment, ctx: SimContext): HqCommand[] {
  const rule = ctx.rules.airAssault;
  if (!rule || view.phase === "night" || isDarkTurn(ctx.scenario, view.turn)) return [];
  const units = new Map(view.own.map((u) => [u.id, u as unknown as Unit]));
  const out: HqCommand[] = [];
  const taken = new Set<string>();
  const live = a.threats.filter((c) => !c.destroyed);
  const lzClear = rule.enemyNearM * LZ_CLEAR_FACTOR;
  for (const u of [...view.own].sort((x, y) => (x.id < y.id ? -1 : 1))) {
    if (!airAssaultCapable(u.toe, ctx) || u.ambushTeam || u.routed || u.strength < MIN_STRENGTH) continue;
    if (live.some((c) => distance(c.pos, u.pos) < PICKUP_CLEAR_M)) continue;
    // 自陣営がもう持つ目標の上にいる部隊は動かさない(先取りした目標を守る)
    if (ctx.scenario.objectives.some((o) => view.objectives[o.id] === view.side && distance(o, u.pos) <= o.radiusM)) continue;
    const target = ctx.scenario.objectives
      .filter((o) => view.objectives[o.id] !== view.side && !taken.has(o.id))
      .filter((o) => distance(o, u.pos) >= MIN_LIFT_M && distance(o, u.pos) <= rule.rangeM)
      .filter((o) => !live.some((c) => distance(c.pos, o) <= lzClear))
      .sort((p, q) => (a.objectiveValue.get(q.id) ?? 0) - (a.objectiveValue.get(p.id) ?? 0) || (p.id < q.id ? -1 : 1))[0];
    if (!target) continue;
    const at = landingPoint(target, a.rear, (p) => !airAssaultError(view.side, u.id, p, units, ctx));
    if (!at) continue;
    taken.add(target.id);
    out.push({ side: view.side, type: "airAssault", unitId: u.id, target: at });
  }
  return out;
}

function landingPoint(o: Vec2, rear: Vec2, ok: (p: Vec2) => boolean): Vec2 | null {
  const d = distance(o, rear) || 1;
  for (const back of LZ_BACKOFFS_M) {
    const p = { x: Math.round(o.x + ((rear.x - o.x) / d) * back), y: Math.round(o.y + ((rear.y - o.y) / d) * back) };
    if (ok(p)) return p;
  }
  return null;
}
