import {
  ambushStanceId,
  ambushTeamError,
  ambushTeamId,
  attackAspect,
  bearing,
  distance,
  stanceRequirementError,
  type HqCommand,
  type SideView,
  type SimContext,
  type Unit,
  type UnitOrder,
  type Vec2,
} from "@brigade/sim-core";
import { isArtilleryUnit } from "./assault.js";
import { defensiveSide } from "./holdfast.js";
import type { Assessment } from "./assess.js";

/**
 * 伏撃班(ユーザー判断 2026-12、docs/research/ambush.md の7)。伏撃の姿勢を取れない大きな部隊(連隊・旅団)が、その場で守っている間に、
 * 敵の来る向きの森・町へ伏撃班を出す。小さな部隊はこれまでどおり姿勢の伏撃で待つ(decide.ts の wantsAmbush)
 */

/** 敵の重心(見えた敵・敵の目標から見積もる)がこの距離の内で正面にあれば出す(decide.ts の AMBUSH_EXPECT_M と同じ) */
const TEAM_EXPECT_M = 6000;
/** 見えている敵がこの距離より部隊に近ければ出さない(撃ち合いの最中に歩いて出ると捕まる) */
const TEAM_TOO_CLOSE_M = 1500;
/** 伏撃班の地点から、見えている敵がこの距離の内なら選ばない */
const TEAM_POINT_CLEAR_M = 800;
/** 地点の候補:部隊から敵の向きへの距離(深い順)と、横のずれ(m) */
const TEAM_DEPTHS_M = [1800, 1500, 1200, 900, 600];
const TEAM_LATERALS_M = [0, -300, 300, -600, 600];
/** 道路からこの距離の内の地点を先に選ぶ(縦隊は道を来る。殺傷地帯 250m に道が入る所) */
const TEAM_ROAD_M = 250;
/** 1ターンに出す伏撃班の数の上限(支援ポイントを砲撃・航空に残す) */
const TEAMS_PER_TURN = 2;
/** 戦力がこれより少ない部隊は出さない */
const TEAM_MIN_STRENGTH = 0.5;

export function ambushTeamCommands(view: SideView, a: Assessment, ctx: SimContext, planned: readonly { order: UnitOrder }[]): HqCommand[] {
  const rule = ctx.rules.combat.ambush?.team;
  const stanceId = ambushStanceId(ctx.rules);
  if (!rule || !stanceId || a.threats.length + ctx.scenario.objectives.length === 0) return [];
  // 守る陣営だけが出す(攻める側は止まって待つ間に出しては戻すだけになる。ユーザー判断 2026-12、docs/research/ambush.md の7.1)
  if (!defensiveSide(ctx, view.side)) return [];
  const moving = new Set(planned.filter((p) => (p.order.waypoints?.length ?? 0) > 0 || p.order.pursue != null).map((p) => p.order.unitId));
  const units = new Map(view.own.map((u) => [u.id, u as unknown as Unit]));
  const out: HqCommand[] = [];
  for (const u of [...view.own].sort((x, y) => (x.id < y.id ? -1 : 1))) {
    if (out.length >= TEAMS_PER_TURN) break;
    if (u.ambushTeam || u.strength < TEAM_MIN_STRENGTH || u.routed || u.formation !== "deployed" || u.route.length > 0 || moving.has(u.id)) continue;
    if (isArtilleryUnit(u, ctx) || !stanceRequirementError(u, stanceId, ctx)) continue;
    if (view.own.some((x) => x.id === ambushTeamId(u.id) && x.strength > 0)) continue;
    if (distance(a.enemyCentroid, u.pos) > TEAM_EXPECT_M || attackAspect(u.pos, u.facing, a.enemyCentroid, ctx.rules.facing) !== "front") continue;
    if (a.threats.some((c) => !c.destroyed && distance(c.pos, u.pos) < TEAM_TOO_CLOSE_M)) continue;
    const at = pickPoint(u.pos, a, ctx, (p) => !ambushTeamError(view.side, u.id, p, units, ctx));
    if (at) out.push({ side: view.side, type: "ambushTeam", unitId: u.id, target: at });
  }
  return out;
}

/** 敵の向きの、隠れられる地点(道路の近くを先に、深い所を先に) */
function pickPoint(from: Vec2, a: Assessment, ctx: SimContext, ok: (p: Vec2) => boolean): Vec2 | null {
  const dir = (bearing(from, a.enemyCentroid) * Math.PI) / 180;
  const fwd = { x: Math.sin(dir), y: Math.cos(dir) };
  const side = { x: fwd.y, y: -fwd.x };
  let best: { p: Vec2; road: boolean; depth: number } | null = null;
  for (const depth of TEAM_DEPTHS_M) {
    for (const lat of TEAM_LATERALS_M) {
      const p = { x: Math.round(from.x + fwd.x * depth + side.x * lat), y: Math.round(from.y + fwd.y * depth + side.y * lat) };
      if (a.threats.some((c) => !c.destroyed && distance(c.pos, p) < TEAM_POINT_CLEAR_M) || !ok(p)) continue;
      const road = ctx.roads.distanceToRoad(p) <= TEAM_ROAD_M;
      if (!best || (road && !best.road)) best = { p, road, depth };
      if (best.road) return best.p;
    }
  }
  return best?.p ?? null;
}

/** 元の部隊の戦力がこれより落ちたら、伏撃班を戻して厚みを取り戻す */
const RECALL_PARENT_STRENGTH = 0.35;

/**
 * 伏撃班の回収(司令部コマンドの recallAmbushTeam。支援ポイントは使わない。ユーザー判断 2026-12)。
 * 撃ち始めた班は 15 分で自動で戻るので回収しない。まだ撃っていない班を、次のときに戻す:
 * - 元の部隊がこのターンに動く(置いていかれると 3km の綱で勝手に戻るが、それまで遊ぶ)
 * - 元の部隊が弱った・潰走した(厚みを取り戻す)
 * - 敵の重心が元の部隊の正面から外れた(班の待つ道に敵が来ない)
 */
export function ambushRecallCommands(view: SideView, a: Assessment, ctx: SimContext, planned: readonly { order: UnitOrder }[]): HqCommand[] {
  if (!ctx.rules.combat.ambush?.team) return [];
  const moving = new Set(planned.filter((p) => (p.order.waypoints?.length ?? 0) > 0 || p.order.pursue != null).map((p) => p.order.unitId));
  const out: HqCommand[] = [];
  for (const team of [...view.own].sort((x, y) => (x.id < y.id ? -1 : 1))) {
    const at = team.ambushTeam;
    if (!at || at.merged || at.recalled || at.firedSec !== undefined || team.strength <= 0) continue;
    const parent = view.own.find((u) => u.id === at.of);
    if (!parent || parent.strength <= 0) continue;
    const away =
      moving.has(parent.id) ||
      parent.routed ||
      parent.strength < RECALL_PARENT_STRENGTH ||
      (a.threats.some((c) => !c.destroyed) && attackAspect(parent.pos, parent.facing, a.enemyCentroid, ctx.rules.facing) !== "front");
    if (away) out.push({ side: view.side, type: "recallAmbushTeam", unitId: parent.id });
  }
  return out;
}
