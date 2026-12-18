import { commanderEffect } from "./commanders.js";
import { crowdingSeverity } from "./crowding.js";
import type { SimContext } from "./context.js";
import { closestSegmentPoints, distanceToFront, frontEnds, frontOf, nearestOnFront, unitDistance } from "./frontage.js";
import { distance, type Vec2 } from "./geometry.js";
import type { IntelState } from "./intel.js";
import { planRoute } from "./pathfinding.js";
import { isOutOfStock, mobilityOf } from "./supply.js";
import { stanceOf } from "./stance.js";
import type { Unit } from "./unit.js";

/** 損耗と潰走の回数による士気の上限(1 − lossCeilingFactor × 失った戦力 − routCeilingLoss × 潰走の回数) */
export function moraleCeiling(u: Unit, ctx: SimContext): number {
  const m = ctx.rules.morale;
  return Math.max(0, Math.min(1, 1 - m.lossCeilingFactor * (1 - u.strength) - m.routCeilingLoss * (u.routs ?? 0)));
}

export type MoraleEvent = { unitId: string; type: "routed" | "rallied" | "overrun" };

/**
 * 1小ステップ分の士気の結果(units を書き換える)。射撃の適用後に呼ぶ。
 * - 潰走:士気が routBelow 未満になったら、命令を捨てて敵から離れる方向へ行軍で下がる
 * - 立ち直り:潰走中に士気が rallyAbove 以上に戻ったら止まり、命令を受け付ける
 * - 回復:このステップに撃たれておらず携行備蓄があれば回復。陣地と縦深で速くなり、陣営の「死守の重み」で遅くなる
 * - 潰走しない姿勢(死守)なら、士気が routBelow を下回っても踏みとどまる
 * @param recoveryMultiplier 陣営ごとの回復の倍率(死守の重み)
 */
export function updateMorale(
  units: Unit[],
  hit: ReadonlySet<string>,
  intel: IntelState,
  ctx: SimContext,
  recoveryMultiplier: (side: string) => number = () => 1,
): MoraleEvent[] {
  const m = ctx.rules.morale;
  const minutes = ctx.stepSeconds / 60;
  const events: MoraleEvent[] = [];
  // 蹂躙の判定は、このステップの始めに潰走していなかった敵で行う(同じステップに両方が崩れたとき、処理の順番で結果が変わらないように)
  const routedAtStart = new Set(units.filter((x) => x.routed).map((x) => x.id));
  /** このステップに潰走した部隊(潰走の波及に使う) */
  const routedNow: Unit[] = [];

  for (const u of units) {
    if (u.strength <= 0) continue;

    // 撃たれている・包囲されている間は、士気が回復しない。備蓄が尽きた部隊は outOfStockRecoveryMultiplier 倍でしか回復しない
    // (省略は0=回復しない。潰走したまま補給が切れると二度と立ち直れず固まってしまうので、ゆっくりでも戻す)
    const stock = isOutOfStock(u, ctx) ? (m.outOfStockRecoveryMultiplier ?? 0) : 1;
    if (!hit.has(u.id) && stock > 0 && u.encircledTurns === 0) {
      const depth = units.some(
        (f) =>
          f !== u &&
          f.side === u.side &&
          f.strength > 0 &&
          !f.routed &&
          f.inContactWith.length === 0 &&
          distance(f.pos, u.pos) <= m.depthRangeM,
      );
      const bonus = 1 + u.entrenchment * m.entrenchmentRecoveryBonusPerLevel + (depth ? m.depthRecoveryBonus : 0);
      // 密集して混乱している部隊は立ち直りにくい(combat.crowding)
      const stanceRecovery = stanceOf(u, ctx.rules).moraleRecoveryMultiplier;
      // 損耗による上限:失った戦力の分だけ、戻れる士気が下がる(上限より高ければ下げはしない)
      const ceiling = Math.max(u.morale, moraleCeiling(u, ctx));
      u.morale = Math.min(ceiling, u.morale + m.recoveryPerMin * minutes * bonus * stock * recoveryMultiplier(u.side) * stanceRecovery * commanderEffect(u, "moraleRecovery", ctx) * (1 - crowdingSeverity(u, ctx)));
    }

    // 航空隊は潰走しない(士気が落ちても、攻撃を切り上げて帰るのは往復の決まりで扱う)
    // 艦も潰走しない(naval.crew.routs。退くのは指揮の判断)。動かない施設(fixedSite=飛行場・電探の局)も潰走しない
    const shipHolds = !!ctx.toes.toes[u.toe]?.naval && !!ctx.rules.naval && !ctx.rules.naval.crew.routs;
    if (!u.routed && u.morale < m.routBelow && !stanceOf(u, ctx.rules).neverRouts && !ctx.toes.toes[u.toe]?.air && !ctx.toes.toes[u.toe]?.fixedSite && !shipHolds) {
      u.routed = true;
      u.routs = (u.routs ?? 0) + 1;
      // 潰走の代償:重火器を捨て、落伍・捕虜が出る
      if (m.routStrengthLoss > 0) u.strength = Math.max(0, u.strength - m.routStrengthLoss);
      // 蹂躙:持ち場を守っている(動いていない)部隊が、敵に取りつかれたまま崩れると、逃げ遅れ・捕虜で戦力を失う
      if (m.overrunStrengthLoss > 0 && u.route.length === 0 && units.some((e) => e.side !== u.side && e.strength > 0 && !routedAtStart.has(e.id) && !ctx.toes.toes[e.toe]?.air && unitDistance(e, u, ctx) <= m.overrunRangeM)) {
        u.strength = Math.max(0, u.strength - m.overrunStrengthLoss);
        events.push({ unitId: u.id, type: "overrun" });
      }
      u.conditional = null;
      // 潰走すると姿勢は崩れて標準に戻る(切替中の姿勢も取り消す)。
      // 伏撃・死守などの動かない姿勢が残ると、退却できずにその場で撃たれ続けてしまう
      u.stance = ctx.rules.defaultStance;
      u.pendingStance = null;
      u.stanceTurns = 0;
      u.deployAfterStop = false;
      u.moveMode = "march";
      u.facingOnArrival = null;
      delete u.pursuing;
      const to = retreatPoint(u, units, intel, ctx);
      u.route = (to && planRoute(u.pos, [to], "march", ctx, mobilityOf(u, ctx), u.side)) || [];
      events.push({ unitId: u.id, type: "routed" });
      routedNow.push(u);
    } else if (u.routed && u.morale >= m.rallyAbove) {
      u.routed = false;
      u.route = [];
      events.push({ unitId: u.id, type: "rallied" });
    } else if (u.routed && u.route.length === 0 && enemySeenWithin(u, units, intel, ctx.rules.contactRangeM, ctx)) {
      // 退却し終えても、見えている敵が迫ってきたら、さらに下がる(追撃されても止まって撃たれ続けない)
      const to = retreatPoint(u, units, intel, ctx);
      u.route = (to && planRoute(u.pos, [to], "march", ctx, mobilityOf(u, ctx), u.side)) || [];
    }
  }
  // 潰走の波及:逃げる味方を見た近くの部隊は士気を失う(次のステップの士気の結果で崩れることもある)
  const rc = m.routContagion;
  if (rc) {
    for (const r of routedNow) {
      for (const f of units) {
        if (f === r || f.side !== r.side || f.strength <= 0 || f.routed || ctx.toes.toes[f.toe]?.air || ctx.toes.toes[f.toe]?.naval) continue;
        if (distance(f.pos, r.pos) <= rc.radiusM) f.morale = Math.max(0, f.morale - rc.moraleLoss * stanceOf(f, ctx.rules).moraleDamageTakenMultiplier);
      }
    }
  }
  return events;
}

/** 自陣営が今見ている敵が、この距離以内にいるか */
function enemySeenWithin(u: Unit, units: readonly Unit[], intel: IntelState, d: number, ctx: SimContext): boolean {
  const seen = intel[u.side]?.entries ?? {};
  return units.some((e) => e.side !== u.side && e.strength > 0 && (seen[e.id]?.currentLevel ?? 0) > 0 && unitDistance(e, u, ctx) <= d);
}

/**
 * 潰走した部隊の下がる先。ルールパックの morale.routToFriends があれば、行ける最寄りの味方の後ろ(friendRetreatPoint)、
 * なければ(または行ける味方がいなければ)見えている最寄りの敵から routRetreatDistanceM 離れる地点(マップ内に収める)。
 * 見えている敵がいなければ、味方のもとへ寄るか null
 */
function retreatPoint(u: Unit, units: readonly Unit[], intel: IntelState, ctx: SimContext): Vec2 | null {
  // 動かない施設(編制表の fixedSite)は潰走しても下がらない
  if (ctx.toes.toes[u.toe]?.fixedSite) return null;
  const seen = intel[u.side]?.entries ?? {};
  const enemies = units.filter((e) => e.side !== u.side && e.strength > 0 && (seen[e.id]?.currentLevel ?? 0) > 0);
  // 敵との距離・方向は、敵の帯の上でいちばん近い点から測る(正面幅)
  const fronts = new Map(enemies.map((e) => [e.id, frontOf(e, ctx)]));
  const toFront = (p: Vec2, e: Unit) => distanceToFront(fronts.get(e.id)!, p);
  const zone = ctx.rules.breakthrough.zoneRadiusM;
  // 線分 from → to と敵の帯との最短距離
  const passesFrom = (from: Vec2, to: Vec2, e: Unit) => {
    const [b0, b1] = frontEnds(fronts.get(e.id)!);
    const [p, q] = closestSegmentPoints(from, to, b0, b1);
    return distance(p, q);
  };
  const friend = friendRetreatPoint(u, units, enemies, toFront, (to, e) => passesFrom(u.pos, to, e), ctx);
  if (friend) return friend;
  if (enemies.length === 0) return null;
  const nearest = enemies.reduce((m, e) => (toFront(u.pos, e) < toFront(u.pos, m) ? e : m));
  const np = nearestOnFront(fronts.get(nearest.id)!, u.pos);
  const dx = u.pos.x - np.x;
  const dy = u.pos.y - np.y;
  const len = Math.hypot(dx, dy);
  // 敵とほぼ同じ地点(1m未満)にいるときは、方向が丸め誤差で決まってしまうので、自分の正面の反対へ下がる
  const back = ((u.facing + 180) * Math.PI) / 180;
  const [ux, uy] = len >= 1 ? [dx / len, dy / len] : [Math.sin(back), Math.cos(back)];
  const d = ctx.rules.morale.routRetreatDistanceM;
  const clamp = (p: Vec2) => ({ x: Math.min(ctx.terrain.widthM, Math.max(0, p.x)), y: Math.min(ctx.terrain.heightM, Math.max(0, p.y)) });
  // 退路の候補:いちばん近い敵の反対方向を基準に、16方向。見えている敵の阻止圏をかすめずに抜けられ、
  // 下がった先が敵からいちばん遠いものを選ぶ(囲まれかけているときに、別の敵の阻止圏へ突っ込まない)。
  // 同じ点なら基準の方向に近いもの(左右を入れ替えても同じ選び方になる)
  const passes = (to: Vec2, e: Unit) => passesFrom(u.pos, to, e);
  let best: { p: Vec2; score: number; dev: number } | null = null;
  const base = Math.atan2(ux, uy);
  for (let i = 0; i < 16; i++) {
    const k = i === 0 ? 0 : (i % 2 === 1 ? 1 : -1) * Math.ceil(i / 2);
    const ang = base + (k * Math.PI) / 8;
    const p = clamp({ x: u.pos.x + Math.sin(ang) * d, y: u.pos.y + Math.cos(ang) * d });
    const blocked = enemies.some((e) => e.formation === "deployed" && !e.routed && toFront(u.pos, e) >= zone && passes(p, e) < zone);
    const away = Math.min(...enemies.map((e) => toFront(p, e)));
    const score = (blocked ? 0 : 1e6) + away;
    const dev = Math.abs(k);
    if (!best || score > best.score + 1e-6 || (Math.abs(score - best.score) <= 1e-6 && dev < best.dev)) best = { p, score, dev };
  }
  return best!.p;
}

/**
 * 味方のもとへの退き先(ルールパックの morale.routToFriends)。searchM の内の潰走していない陸の味方のうち、
 * 見えている敵があれば自分より behindM 以上敵から遠い部隊だけ(敵の側へ逃げ込まない)、
 * 見えている敵の阻止圏をかすめずに行ける最寄りの部隊を選び、その standoffM 後ろ(敵から離れる側。敵がいなければ自分の側)を返す。
 * 選べる味方がいない・もう味方のそばにいる(見えている敵がいない)ときは null
 */
function friendRetreatPoint(
  u: Unit,
  units: readonly Unit[],
  enemies: readonly Unit[],
  toFront: (p: Vec2, e: Unit) => number,
  passes: (to: Vec2, e: Unit) => number,
  ctx: SimContext,
): Vec2 | null {
  const rf = ctx.rules.morale.routToFriends;
  if (!rf) return null;
  const zone = ctx.rules.breakthrough.zoneRadiusM;
  const enemyDist = (p: Vec2) => (enemies.length ? Math.min(...enemies.map((e) => toFront(p, e))) : Infinity);
  const mine = enemyDist(u.pos);
  const clamp = (p: Vec2) => ({ x: Math.min(ctx.terrain.widthM, Math.max(0, p.x)), y: Math.min(ctx.terrain.heightM, Math.max(0, p.y)) });
  let best: { p: Vec2; d: number; id: string } | null = null;
  for (const f of units) {
    if (f === u || f.side !== u.side || f.strength <= 0 || f.routed) continue;
    const toe = ctx.toes.toes[f.toe];
    if (toe?.air || toe?.naval || toe?.ship) continue;
    const d = distance(u.pos, f.pos);
    if (d > rf.searchM) continue;
    if (enemies.length && enemyDist(f.pos) < mine + rf.behindM) continue;
    // 敵から離れる側(敵が見えていなければ、味方から自分の側)へ standoffM 下がった点
    let away: Vec2;
    if (enemies.length) {
      const nearest = enemies.reduce((m, e) => (toFront(f.pos, e) < toFront(f.pos, m) ? e : m));
      const np = nearestOnFront(frontOf(nearest, ctx), f.pos);
      const len = Math.hypot(f.pos.x - np.x, f.pos.y - np.y);
      away = len >= 1 ? { x: (f.pos.x - np.x) / len, y: (f.pos.y - np.y) / len } : { x: 0, y: 0 };
    } else {
      if (d <= rf.standoffM) continue;
      away = { x: (u.pos.x - f.pos.x) / d, y: (u.pos.y - f.pos.y) / d };
    }
    const p = clamp({ x: f.pos.x + away.x * rf.standoffM, y: f.pos.y + away.y * rf.standoffM });
    // 見えている敵の阻止圏をかすめる道は選ばない(すでに阻止圏の内にいる敵は、離れる動きなので数えない)
    if (enemies.some((e) => e.formation === "deployed" && !e.routed && toFront(u.pos, e) >= zone && passes(p, e) < zone)) continue;
    // 同じ距離なら ID の小さいほう(処理順で結果が変わらないように)
    if (!best || d < best.d - 1e-6 || (Math.abs(d - best.d) <= 1e-6 && f.id < best.id)) best = { p, d, id: f.id };
  }
  return best?.p ?? null;
}
