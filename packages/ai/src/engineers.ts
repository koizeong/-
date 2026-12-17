import {
  builtEnd,
  distance,
  engineerCapacityT,
  engineerManpower,
  engineerStoresOf,
  nearestOnSegment,
  obstacleLength,
  planRoute,
  withBridges,
  withPontoons,
  workSpec,
  type BridgeStates,
  type HqCommand,
  type SideView,
  type SimContext,
  type UnitOrder,
  type Vec2,
} from "@brigade/sim-core";
import { clampToMap, type Assessment } from "./assess.js";
import { defensiveSide } from "./holdfast.js";

/**
 * 工兵の AI(docs/research/engineers.md の3.5)。工兵の兵科の部隊だけを使う(工兵の要素を持つ歩兵の部隊は、作業で止めると戦えないので使わない)。
 * 1部隊につき、上から順に1つ:
 * 1. 作業中なら、そのまま(動かさない)
 * 2. 知っている敵の障害物が近ければ、啓開(遠ければ手前まで寄る)
 * 3. 取りに行く目標が川の向こうで道がなければ、目標へのまっすぐの線が川を渡る所に架橋(遠ければ手前の岸へ寄る)
 * 4. 自陣営の作りかけの障害物・浮橋がそばにあれば、続ける
 * 5. 守る陣営なら、自陣営の目標の前(敵の来る向き)に地雷原を敷く(遠ければ寄る)
 * 工兵の司令部コマンドは支援ポイントを使わない。寄る移動だけが命令になる
 */
export interface EngineerPlan {
  hq: HqCommand[];
  orders: UnitOrder[];
  /** ほかの判断に回さない部隊(作業中・作業を命じた・作業の場所へ寄る) */
  busy: Set<string>;
}

/** 啓開を考える、敵の障害物からの距離(m) */
const BREACH_SEEK_M = 3000;
/** 地雷原を敷く、目標から敵の来る向きへの距離(m)と線の長さの上限(m) */
const MINE_AHEAD_M = 700;
const MINE_LENGTH_M = 800;
/** すでに自陣営の障害物があれば、そこには敷かない(m) */
const MINE_SPACING_M = 500;
/** 作業の場所へ寄るとき、作業の届く距離からさらに詰める分(m) */
const APPROACH_MARGIN_M = 150;
/** 工兵の兵科でない部隊が足を止めて啓開する、すぐ前の障害物までの距離(m) */
const HELPER_BREACH_M = 500;
/** 道があっても、まっすぐの何倍より遠回りなら架橋する */
const DETOUR_RATIO = 2.5;

export function engineerPlan(view: SideView, a: Assessment, ctx: SimContext): EngineerPlan {
  const plan: EngineerPlan = { hq: [], orders: [], busy: new Set() };
  const rules = ctx.rules.engineering;
  if (!rules) return plan;
  const engineers = view.own
    .filter((u) => u.strength > 0 && !u.routed && !u.ambushTeam && u.branch === "engineer" && engineerManpower(u as never, ctx) > 0)
    .sort((p, q) => (p.id < q.id ? -1 : 1));
  // 工兵の兵科でない部隊(常設の工兵小隊・配属した工兵中隊のある歩兵・機甲)は、すぐ前の知っている敵の障害物の啓開だけ
  const helpers = view.own
    .filter((u) => u.strength > 0 && !u.routed && !u.ambushTeam && u.branch !== "engineer" && engineerManpower(u as never, ctx, "breach") > 0)
    .sort((p, q) => (p.id < q.id ? -1 : 1));
  if (engineers.length === 0 && helpers.length === 0) return plan;
  const working = new Set((view.engineerWorks ?? []).map((w) => w.unitId));
  const known = (view.obstacles ?? []).filter((o) => o.side !== view.side && o.builtM > 0);
  const ownObstacles = (view.obstacles ?? []).filter((o) => o.side === view.side);
  const pontoons = view.pontoons ?? [];
  // 道を探すのは、知っている橋の状態と浮橋を入れた道路網で
  const routeCtx = withBridges(withPontoons(ctx, pontoons), view.bridges as unknown as BridgeStates);
  const targets = ctx.scenario.objectives.filter((o) => view.objectives[o.id] !== view.side);
  const defending = defensiveSide(ctx, view.side);
  const claimed: Vec2[] = [];
  const near = (p: Vec2) => a.threats.some((c) => c.currentLevel > 0 && !c.routed && distance(c.pos, p) <= 3000);
  const approach = (unitId: string, from: Vec2, to: Vec2) => {
    const d = distance(from, to);
    const k = Math.max(0, (d - (rules.workRangeM - APPROACH_MARGIN_M)) / Math.max(d, 1));
    const p = clampToMap({ x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k }, ctx);
    plan.orders.push({ unitId, waypoints: [p], moveMode: near(p) ? "combat" : "march" });
    plan.busy.add(unitId);
  };
  const order = (unitId: string, c: HqCommand) => {
    plan.hq.push(c);
    plan.busy.add(unitId);
  };

  for (const u of engineers) {
    // 1. 作業中
    if (working.has(u.id)) {
      plan.busy.add(u.id);
      continue;
    }
    // 2. 啓開:近い順に、まだ通路のない所
    const breach = known
      .map((o) => ({ o, hit: nearestOnSegment(u.pos, o.a, builtEnd(o)) }))
      .filter(({ o, hit }) => hit.dist <= BREACH_SEEK_M && !o.lanes.some((l) => distance(l, hit.point) <= rules.breach.laneRadiusM * 2) && !claimed.some((c) => distance(c, hit.point) <= rules.breach.laneRadiusM * 2))
      .sort((p, q) => p.hit.dist - q.hit.dist)[0];
    if (breach) {
      claimed.push(breach.hit.point);
      if (breach.hit.dist <= rules.workRangeM - 50) order(u.id, { side: view.side, type: "breachObstacle", unitId: u.id, obstacleId: breach.o.id, at: breach.hit.point });
      else approach(u.id, u.pos, breach.hit.point);
      continue;
    }
    // 3. 架橋:いちばん近い取りに行く目標へ、道がない(か大回り)なら
    const goal = [...targets].sort((p, q) => distance(u.pos, p) - distance(u.pos, q))[0];
    const crossing = goal && rules.bridging && hasStores(u, rules.bridging.storesPer100mT, ctx) ? bridgeSite(u.pos, goal, routeCtx) : null;
    if (crossing && !pontoons.some((p) => p.side === view.side && distance(p.a, crossing.from) <= 1000) && !claimed.some((c) => distance(c, crossing.from) <= 1000)) {
      const route = planRoute(u.pos, [goal!], "march", routeCtx, "vehicle");
      const len = route ? pathLength(u.pos, route) : Infinity;
      if (len > distance(u.pos, goal!) * DETOUR_RATIO) {
        claimed.push(crossing.from);
        if (distance(u.pos, crossing.from) <= rules.workRangeM - 50) order(u.id, { side: view.side, type: "bridgeRiver", unitId: u.id, from: crossing.from, to: crossing.to });
        else approach(u.id, u.pos, crossing.from);
        continue;
      }
    }
    // 4. 作りかけを続ける
    const unfinished =
      ownObstacles.find((o) => o.builtM < obstacleLength(o) - 1 && nearestOnSegment(u.pos, o.a, o.b).dist <= rules.workRangeM && hasStores(u, workSpec(o.kind, o.mines, rules)?.storesPer100mT ?? 0, ctx)) ??
      pontoons.find((p) => p.side === view.side && !p.done && distance(u.pos, p.a) <= rules.workRangeM);
    if (unfinished) {
      order(u.id, { side: view.side, type: "continueObstacle", unitId: u.id, obstacleId: unfinished.id });
      continue;
    }
    // 5. 守る陣営は、自陣営の目標の前に地雷原
    const spec = workSpec("minefield", "mixed", rules);
    if (!defending || !spec || !hasStores(u, spec.storesPer100mT, ctx) || a.threats.length === 0) continue;
    const line = ctx.scenario.objectives
      .filter((o) => view.objectives[o.id] === view.side)
      .map((o) => mineLine(o, a.enemyCentroid, Math.min(MINE_LENGTH_M, rules.maxLengthM), ctx))
      .filter((l): l is { from: Vec2; to: Vec2; mid: Vec2 } => !!l)
      .filter((l) => !ownObstacles.some((o) => nearestOnSegment(l.mid, o.a, o.b).dist <= MINE_SPACING_M) && !claimed.some((c) => distance(c, l.mid) <= MINE_SPACING_M))
      .sort((p, q) => distance(u.pos, p.mid) - distance(u.pos, q.mid))[0];
    if (!line) continue;
    claimed.push(line.mid);
    if (nearestOnSegment(u.pos, line.from, line.to).dist <= rules.workRangeM - 50) order(u.id, { side: view.side, type: "layMines", unitId: u.id, from: line.from, to: line.to, mines: "mixed" });
    else approach(u.id, u.pos, line.mid);
  }
  for (const u of helpers) {
    if (working.has(u.id)) {
      plan.busy.add(u.id);
      continue;
    }
    const breach = known
      .map((o) => ({ o, hit: nearestOnSegment(u.pos, o.a, builtEnd(o)) }))
      .filter(({ o, hit }) => hit.dist <= Math.min(rules.workRangeM - 50, HELPER_BREACH_M) && !o.lanes.some((l) => distance(l, hit.point) <= rules.breach.laneRadiusM * 2) && !claimed.some((c) => distance(c, hit.point) <= rules.breach.laneRadiusM * 2))
      .sort((p, q) => p.hit.dist - q.hit.dist)[0];
    if (!breach) continue;
    claimed.push(breach.hit.point);
    order(u.id, { side: view.side, type: "breachObstacle", unitId: u.id, obstacleId: breach.o.id, at: breach.hit.point });
  }
  return plan;
}

function hasStores(u: SideView["own"][number], perHundredT: number, ctx: SimContext): boolean {
  if (perHundredT <= 0) return true;
  return engineerStoresOf(u as never) * engineerCapacityT(u as never, ctx) >= perHundredT * 0.5;
}

function pathLength(from: Vec2, route: readonly Vec2[]): number {
  let len = 0;
  let prev = from;
  for (const p of route) {
    len += distance(prev, p);
    prev = p;
  }
  return len;
}

/** 目標の前(敵の来る向きへ MINE_AHEAD_M)に、向きと直角に引く地雷原の線。水の上なら null */
function mineLine(obj: Vec2, enemy: Vec2, length: number, ctx: SimContext): { from: Vec2; to: Vec2; mid: Vec2 } | null {
  const d = distance(obj, enemy);
  if (d < 1) return null;
  const ux = (enemy.x - obj.x) / d;
  const uy = (enemy.y - obj.y) / d;
  const ahead = Math.min(MINE_AHEAD_M, d / 2);
  const mid = clampToMap({ x: obj.x + ux * ahead, y: obj.y + uy * ahead }, ctx);
  const from = clampToMap({ x: mid.x - (uy * length) / 2, y: mid.y + (ux * length) / 2 }, ctx);
  const to = clampToMap({ x: mid.x + (uy * length) / 2, y: mid.y - (ux * length) / 2 }, ctx);
  if (wet(mid, ctx)) return null;
  return { from, to, mid };
}

function wet(p: Vec2, ctx: SimContext): boolean {
  return !!ctx.rules.terrain[ctx.terrain.terrainAt(p)]?.water;
}

/**
 * from から to へのまっすぐの線が最初に水を渡る所の、手前の岸と向こう岸(浮橋の両端)。
 * 水がない・長すぎる(ルールパックの bridging.maxLengthM)なら null
 */
export function bridgeSite(from: Vec2, to: Vec2, ctx: SimContext): { from: Vec2; to: Vec2 } | null {
  const spec = ctx.rules.engineering?.bridging;
  if (!spec) return null;
  const d = distance(from, to);
  const step = ctx.terrain.cellSizeM / 4;
  const n = Math.ceil(d / step);
  const at = (i: number): Vec2 => ({ x: from.x + ((to.x - from.x) * i) / n, y: from.y + ((to.y - from.y) * i) / n });
  let first = -1;
  for (let i = 0; i <= n; i++) {
    if (wet(at(i), ctx)) {
      first = i;
      break;
    }
  }
  if (first <= 0) return null;
  let last = first;
  while (last < n && wet(at(last + 1), ctx)) last++;
  if (last >= n) return null;
  const a = at(first - 1);
  const b = at(last + 1);
  if (distance(a, b) > spec.maxLengthM) return null;
  return { from: a, to: b };
}
