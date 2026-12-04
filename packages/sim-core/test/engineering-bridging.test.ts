import { describe, expect, it } from "vitest";
import {
  createUnit,
  emptyScenario,
  engineerCapacityT,
  findBridges,
  parseRoadNetwork,
  parseTerrainMap,
  planRoute,
  resolveTurn,
  RoadNetwork,
  startScenario,
  stateContext,
  TerrainMap,
  viewForSide,
  type GameState,
  type HqCommand,
  type NewUnit,
  type SimContext,
  type Toe,
} from "../src/index.js";
import { ger, inf, unitOf, unwrap, wideCtx, withoutFatigue } from "./helpers.js";

/** 試験用の工兵大隊(3個中隊・1中隊200人) */
const ENGINEER_BN: Toe = {
  name: "工兵大隊(試験)",
  branch: "engineer",
  armorRatio: 0,
  supply: { ammoCapacityT: 20, fuelCapacityT: 0, fuelPerKmT: 0 },
  elements: [{ name: "工兵中隊", count: 3, hitPoints: 80, personnel: 200, weapons: [{ weapon: "small_arms", count: 2 }] }],
  frontageM: 0,
  amphibious: false,
};

/**
 * 10km四方の平地に、x=5000〜5250 の南北の大河。橋はない。西岸の道路 w1〜wm〜w2(x=4500)と、
 * 東岸の道路 e1〜em〜e2(x=5750)。北に橋 b1〜b2(y=9125)がある版も作れる(爆破・修理の試験用)
 */
function riverCtx(opts: { bridge?: boolean; bridges?: Partial<SimContext["rules"]["bridges"]> } = {}): SimContext {
  const base = withoutFatigue(wideCtx);
  const rows = Array.from({ length: 40 }, () => Array.from({ length: 40 }, (_, c) => (c === 20 ? "~" : ".")).join(""));
  const nodes: Record<string, { x: number; y: number }> = {
    w1: { x: 4500, y: 8000 },
    wm: { x: 4500, y: 5000 },
    w2: { x: 4500, y: 2000 },
    e1: { x: 5750, y: 8000 },
    em: { x: 5750, y: 5000 },
    e2: { x: 5750, y: 2000 },
  };
  const edges = [
    { from: "w1", to: "wm", capacityTPerHour: 100 },
    { from: "wm", to: "w2", capacityTPerHour: 100 },
    { from: "e1", to: "em", capacityTPerHour: 100 },
    { from: "em", to: "e2", capacityTPerHour: 100 },
  ];
  if (opts.bridge) {
    nodes.b1 = { x: 4500, y: 9125 };
    nodes.b2 = { x: 5750, y: 9125 };
    edges.push({ from: "b1", to: "b2", capacityTPerHour: 100 });
  }
  return {
    ...base,
    rules: { ...base.rules, bridges: { ...base.rules.bridges, ...opts.bridges } },
    toes: { ...base.toes, toes: { ...base.toes.toes, test_engineer_bn: ENGINEER_BN } },
    terrain: new TerrainMap(unwrap(parseTerrainMap({ cellSizeM: 250, legend: { ".": "plain", "~": "large_river" }, rows }))),
    roads: new RoadNetwork(unwrap(parseRoadNetwork({ nodes, edges }))),
    scenario: { ...emptyScenario(), victory: { us: [], de: [] } as never },
  };
}
const eng = (id: string, x: number, y: number, extra: Partial<NewUnit> = {}): NewUnit => inf(id, x, y, { branch: "engineer", toe: "test_engineer_bn", ...extra });
const start = (ctx: SimContext, ...units: NewUnit[]) => startScenario(units.map(createUnit), 1, ctx);
/** 西岸 x=4950 から東岸 x=5300 へ、y=5000 の 350m の浮橋 */
const bridgeRiver = (unitId = "e", extra: Partial<Extract<HqCommand, { type: "bridgeRiver" }>> = {}): HqCommand => ({
  side: "us",
  type: "bridgeRiver",
  unitId,
  from: { x: 4950, y: 5000 },
  to: { x: 5300, y: 5000 },
  ...extra,
});
const crossing = (s: GameState, ctx: SimContext) => planRoute({ x: 4000, y: 5000 }, [{ x: 6500, y: 5000 }], "march", stateContext(ctx, s), "vehicle");

/** 浮橋が出来るまでターンを進める(上限 maxTurns) */
function buildUntilDone(ctx: SimContext, s: GameState, maxTurns = 30): { s: GameState; turns: number } {
  let r = resolveTurn(s, [], ctx, [bridgeRiver()]);
  let turns = 1;
  while (!r.state.pontoons?.[0]?.done && turns < maxTurns) {
    r = resolveTurn(r.state, [], ctx, []);
    turns++;
  }
  return { s: r.state, turns };
}

describe("架橋(浮橋)", () => {
  it("工兵が浮橋を架け始めると、出来上がるまでは大河を渡れない。指揮ポイントは使わない", () => {
    // 指揮ポイントが0でも頼める
    const base = riverCtx();
    const ctx: SimContext = { ...base, scenario: { ...base.scenario, commandPoints: { us: 0, de: 0 } } };
    const s0 = start(ctx, eng("e", 4800, 5000));
    expect(crossing(s0, ctx)).toBeNull();
    const r = resolveTurn(s0, [], ctx, [bridgeRiver()]);
    expect(r.rejectedHqCommands).toEqual([]);
    const p = r.state.pontoons![0]!;
    expect(p.done).toBe(false);
    // 600人 × 0.5時間
    expect(p.doneManHours).toBeCloseTo(600 * (ctx.turnSeconds / 3600), 6);
    expect(crossing(r.state, ctx)).toBeNull();
  });

  it("期待挙動:出来上がった浮橋は道路として渡れ、橋の一覧にも入る(爆破できる)", () => {
    const ctx = riverCtx();
    const { s, turns } = buildUntilDone(ctx, start(ctx, eng("e", 4800, 5000)));
    // 350m × 1,200人時/100m ÷ 600人 = 7時間 = 14ターン
    const need = (350 / 100) * ctx.rules.engineering!.bridging!.manHoursPer100m;
    expect(turns).toBe(Math.ceil(need / (600 * (ctx.turnSeconds / 3600))));
    expect(s.pontoons![0]!.done).toBe(true);
    const route = crossing(s, ctx);
    expect(route).not.toBeNull();
    // 浮橋の上は道路として通る
    expect(route!.some((p) => p.onRoad && Math.abs(p.y - 5000) < 1 && p.x > 5250)).toBe(true);
    const sctx = stateContext(ctx, s);
    const id = findBridges(sctx).find((b) => b.id.startsWith(s.pontoons![0]!.id))!.id;
    expect(id).toBeDefined();
    // 両岸の道路(wm・em)とつながるので、道路だけで東岸へ行ける
    expect(sctx.roads.shortestPath(["w1"], "e1", () => true)).not.toBeNull();
    // 浮橋も落とせる
    const r = resolveTurn(s, [], ctx, [{ side: "us", type: "demolishBridge", bridgeId: id }]);
    expect(r.rejectedHqCommands).toEqual([]);
  });

  it("作業の間に部隊が動くと止まり、出来かけの浮橋は渡れない。続ければまた進む", () => {
    const ctx = riverCtx();
    let s = resolveTurn(start(ctx, eng("e", 4800, 5000)), [], ctx, [bridgeRiver()]).state;
    s = resolveTurn(s, [{ unitId: "e", waypoints: [{ x: 4800, y: 4000 }], moveMode: "march" }], ctx, []).state;
    expect(s.engineerWorks ?? []).toEqual([]);
    const p = s.pontoons![0]!;
    expect(p.done).toBe(false);
    const before = p.doneManHours;
    expect(crossing(s, ctx)).toBeNull();
    const r = resolveTurn(s, [{ unitId: "e", waypoints: [{ x: 4800, y: 5000 }], moveMode: "march" }], ctx, []);
    const r2 = resolveTurn(r.state, [], ctx, [{ side: "us", type: "continueObstacle", unitId: "e", obstacleId: p.id }]);
    expect(r2.rejectedHqCommands).toEqual([]);
    expect(r2.state.pontoons![0]!.doneManHours).toBeGreaterThan(before);
  });

  it("浮橋は進んだ人時の割合で工兵資材を使い、資材がなければ架けられない", () => {
    const ctx = riverCtx();
    const spec = ctx.rules.engineering!.bridging!;
    expect(spec.storesPer100mT).toBeGreaterThan(0);
    const s0 = start(ctx, eng("e", 4800, 5000));
    const r = resolveTurn(s0, [], ctx, [bridgeRiver()]);
    const p = r.state.pontoons![0]!;
    const need = (spec.manHoursPer100m * 350) / 100;
    const usedT = ((spec.storesPer100mT * 350) / 100) * (p.doneManHours / need);
    const cap = engineerCapacityT(unitOf(r.state, "e"), ctx);
    expect(unitOf(r.state, "e").engineerStores).toBeCloseTo(1 - usedT / cap, 6);
    // 資材のない工兵は弾く
    const s1 = start(ctx, eng("e", 4800, 5000));
    unitOf(s1, "e").engineerStores = 0;
    expect(resolveTurn(s1, [], ctx, [bridgeRiver()]).rejectedHqCommands.map((x) => x.reason)).toEqual(["工兵資材がありません"]);
  });
  it("橋の両端は岸で、間に水があり、長さは上限まで。工兵のいない部隊・遠い部隊は弾く", () => {
    const ctx = riverCtx();
    const s = start(ctx, eng("e", 4800, 5000), inf("a", 4800, 4500), eng("far", 3000, 5000));
    const reasons = (c: HqCommand) => resolveTurn(s, [], ctx, [c]).rejectedHqCommands.map((x) => x.reason);
    expect(reasons(bridgeRiver("e", { to: { x: 5100, y: 5000 } }))).toEqual(["橋の両端は岸(水でない所)に選んでください"]);
    expect(reasons(bridgeRiver("e", { from: { x: 4500, y: 5000 }, to: { x: 4900, y: 5000 } }))).toEqual(["間に川がありません"]);
    expect(reasons(bridgeRiver("e", { from: { x: 4800, y: 5000 }, to: { x: 5400, y: 5000 } }))).toEqual([`1回に架けられるのは ${ctx.rules.engineering!.bridging!.maxLengthM}m までです`]);
    expect(reasons(bridgeRiver("a"))).toEqual(["工兵のいない部隊です"]);
    expect(reasons(bridgeRiver("far"))).toEqual([`橋の手前の端から${ctx.rules.engineering!.workRangeM}m以内の部隊に命じてください`]);
  });

  it("出来上がった浮橋は両陣営の霧の情報に出て、作りかけは架けている陣営にだけ見える", () => {
    const ctx = riverCtx();
    const s1 = resolveTurn(start(ctx, eng("e", 4800, 5000), ger("g", 8000, 5000)), [], ctx, [bridgeRiver()]).state;
    expect(viewForSide(s1, "us", ctx).pontoons?.length).toBe(1);
    expect(viewForSide(s1, "de", ctx).pontoons).toBeUndefined();
    const done: GameState = { ...s1, pontoons: s1.pontoons!.map((p) => ({ ...p, done: true })) };
    expect(viewForSide(done, "de", ctx).pontoons?.length).toBe(1);
  });
});

describe("橋の爆破・修理と工兵", () => {
  const demolish: HqCommand = { side: "us", type: "demolishBridge", bridgeId: "b1~b2" };
  it("期待挙動:橋のそばに工兵がいると爆破が確かになる", () => {
    const ctx = riverCtx({ bridge: true, bridges: { demolitionSuccess: 0, engineerDemolitionSuccess: 1 } });
    const withEng = resolveTurn(start(ctx, eng("e", 4600, 9125)), [], ctx, [demolish]);
    expect(withEng.state.bridges["b1~b2"]!.destroyed).toBe(true);
    const withInf = resolveTurn(start(ctx, inf("a", 4600, 9125)), [], ctx, [demolish]);
    expect(withInf.state.bridges["b1~b2"]!.destroyed).toBe(false);
  });

  it("期待挙動:橋のそばに工兵がいると修理が速い", () => {
    const ctx = riverCtx({ bridge: true, bridges: { engineerRepairMultiplier: 3 } });
    const progress = (unit: NewUnit) => {
      let s: GameState = { ...start(ctx, unit), bridges: { "b1~b2": { destroyed: true } } };
      s = resolveTurn(s, [], ctx, [{ side: "us", type: "repairBridge", bridgeId: "b1~b2" }]).state;
      s = resolveTurn(s, [], ctx, []).state;
      return s.bridges["b1~b2"]!.repair!.progressSec;
    };
    const plain = progress(inf("a", 4600, 9125));
    expect(plain).toBe(ctx.turnSeconds);
    expect(progress(eng("e", 4600, 9125))).toBe(3 * plain);
    expect(unitOf(start(ctx, eng("e", 4600, 9125)), "e").branch).toBe("engineer");
  });
});
