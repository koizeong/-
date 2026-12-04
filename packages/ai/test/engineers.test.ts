import {
  buildScenario,
  createUnit,
  emptyScenario,
  parseRoadNetwork,
  parseTerrainMap,
  resolveTurn,
  RoadNetwork,
  startScenario,
  TerrainMap,
  viewForSide,
  type GameState,
  type NewUnit,
  type ScenarioObstacle,
  type SimContext,
  type Toe,
  SideVictorySchema,
} from "@brigade/sim-core";
import { describe, expect, it } from "vitest";
import { decide } from "../src/index.js";
import { assess } from "../src/assess.js";
import { bridgeSite, engineerPlan } from "../src/engineers.js";
import { ger, inf, loadPacks, loadScenarioJson, unwrap, wideCtx, withoutFatigue } from "../../sim-core/test/helpers.js";

const ENGINEER_BN: Toe = {
  name: "工兵大隊(試験)",
  branch: "engineer",
  armorRatio: 0,
  supply: { ammoCapacityT: 20, fuelCapacityT: 0, fuelPerKmT: 0 },
  elements: [{ name: "工兵中隊", count: 3, hitPoints: 80, personnel: 200, weapons: [{ weapon: "small_arms", count: 2 }] }],
  frontageM: 0,
  amphibious: false,
};
const ai = { caution: 0.5, noise: 0 };
const eng = (id: string, x: number, y: number, extra: Partial<NewUnit> = {}): NewUnit => inf(id, x, y, { branch: "engineer", toe: "test_engineer_bn", ...extra });
type Objective = SimContext["scenario"]["objectives"][number];

/** 10km四方。river なら x=5000〜5250 の南北の大河(橋なし) */
function testCtx(opts: { river?: boolean; objectives?: Objective[]; victory?: Record<string, unknown>; obstacles?: ScenarioObstacle[] } = {}): SimContext {
  const base = withoutFatigue(wideCtx);
  const rows = Array.from({ length: 40 }, () => Array.from({ length: 40 }, (_, c) => (opts.river && c === 20 ? "~" : ".")).join(""));
  return {
    ...base,
    toes: { ...base.toes, toes: { ...base.toes.toes, test_engineer_bn: ENGINEER_BN } },
    terrain: new TerrainMap(unwrap(parseTerrainMap({ cellSizeM: 250, legend: { ".": "plain", "~": "large_river" }, rows }))),
    roads: new RoadNetwork(unwrap(parseRoadNetwork({ nodes: { w1: { x: 4500, y: 1000 }, w2: { x: 4500, y: 9000 } }, edges: [{ from: "w1", to: "w2", capacityTPerHour: 100 }] }))),
    scenario: { ...emptyScenario(), objectives: opts.objectives ?? [], victory: Object.fromEntries(Object.entries(opts.victory ?? { us: {}, de: {} }).map(([k, v]) => [k, SideVictorySchema.parse({ decisive: {}, limited: {}, ...(v as object) })])), obstacles: opts.obstacles ?? [] },
  };
}
const start = (ctx: SimContext, ...units: NewUnit[]): GameState => startScenario(units.map(createUnit), 1, ctx);
const planFor = (s: GameState, ctx: SimContext, side = "us") => {
  const view = viewForSide(s, side, ctx);
  return engineerPlan(view, assess(view, ctx), ctx);
};

describe("工兵の AI", () => {
  it("川の向こうの目標へ道がなければ、まっすぐの線が川を渡る所に浮橋を架ける", () => {
    const ctx = testCtx({ river: true, objectives: [{ id: "t", name: "町", x: 8000, y: 5000, radiusM: 500, weight: 1, initialHolder: "de" }] });
    const site = bridgeSite({ x: 4800, y: 5000 }, { x: 8000, y: 5000 }, ctx)!;
    expect(site.from.x).toBeLessThan(5000);
    expect(site.to.x).toBeGreaterThan(5250);
    const p = planFor(start(ctx, eng("e", 4800, 5000)), ctx);
    expect(p.hq).toEqual([{ side: "us", type: "bridgeRiver", unitId: "e", from: site.from, to: site.to }]);
    expect(p.busy.has("e")).toBe(true);
    // 実際に命じると弾かれない
    const r = resolveTurn(start(ctx, eng("e", 4800, 5000)), [], ctx, p.hq);
    expect(r.rejectedHqCommands).toEqual([]);
  });

  it("岸から遠ければ、まず手前の岸へ寄る", () => {
    const ctx = testCtx({ river: true, objectives: [{ id: "t", name: "町", x: 8000, y: 5000, radiusM: 500, weight: 1, initialHolder: "de" }] });
    const p = planFor(start(ctx, eng("e", 2000, 5000)), ctx);
    expect(p.hq).toEqual([]);
    expect(p.orders).toHaveLength(1);
    expect(p.orders[0]!.waypoints![0]!.x).toBeGreaterThan(3500);
  });

  it("知っている敵の地雷原が近ければ、通路を開ける(知らない地雷原には何もしない)", () => {
    const field = (known: boolean): ScenarioObstacle => ({ id: "mf", side: "de", kind: "minefield", mines: "mixed", density: "standard", from: { x: 2000, y: 6000 }, to: { x: 4000, y: 6000 }, known });
    const knownCtx = testCtx({ obstacles: [field(true)] });
    const p = planFor(start(knownCtx, eng("e", 3000, 5500)), knownCtx);
    expect(p.hq).toEqual([{ side: "us", type: "breachObstacle", unitId: "e", obstacleId: "mf", at: { x: 3000, y: 6000 } }]);
    const unknownCtx = testCtx({ obstacles: [field(false)] });
    expect(planFor(start(unknownCtx, eng("e", 3000, 5500)), unknownCtx).hq).toEqual([]);
  });

  it("守る陣営は、敵が見えたら自陣営の目標の前(敵の来る向き)に地雷原を敷く", () => {
    const ctx = testCtx({
      objectives: [{ id: "t", name: "町", x: 3000, y: 5000, radiusM: 500, weight: 1, initialHolder: "us" }],
      victory: {
        us: { conditions: [{ id: "h", type: "hold", objective: "t", points: 1 }], decisive: { minPoints: 1 }, limited: { minPoints: 1 } },
        de: { conditions: [{ id: "h", type: "hold", objective: "t", points: 1 }], decisive: { minPoints: 1 }, limited: { minPoints: 1 } },
      },
    });
    let s = start(ctx, eng("e", 3000, 5200), inf("a", 3000, 5000, { formation: "deployed" }), ger("g", 6000, 5000));
    s = resolveTurn(s, [], ctx).state;
    const p = planFor(s, ctx);
    const lay = p.hq.find((c) => c.type === "layMines");
    expect(lay).toBeDefined();
    if (lay?.type !== "layMines") return;
    // 目標の東(敵の側)に、南北の線
    expect((lay.from.x + lay.to.x) / 2).toBeGreaterThan(3000);
    expect(Math.abs(lay.from.x - lay.to.x)).toBeLessThan(50);
    expect(resolveTurn(s, [], ctx, p.hq).rejectedHqCommands).toEqual([]);
  });

  it("作業中の工兵には移動の命令を出さない(作業が止まらないように)", () => {
    const ctx = testCtx({ river: true, objectives: [{ id: "t", name: "町", x: 8000, y: 5000, radiusM: 500, weight: 1, initialHolder: "de" }] });
    const s0 = start(ctx, eng("e", 4800, 5000), inf("a", 3000, 5000));
    const first = decide(viewForSide(s0, "us", ctx), ctx, ai);
    expect(first.hqCommands.some((c) => c.type === "bridgeRiver")).toBe(true);
    const s1 = resolveTurn(s0, first.orders, ctx, first.hqCommands).state;
    expect(s1.engineerWorks?.some((w) => w.unitId === "e")).toBe(true);
    const next = decide(viewForSide(s1, "us", ctx), ctx, ai);
    expect(next.orders.some((o) => o.unitId === "e")).toBe(false);
  });

  it("工兵の試験シナリオ(test-engineers)を AI 同士で数ターン:工兵の司令部コマンドは弾かれない", () => {
    const sc = unwrap(buildScenario(loadScenarioJson("test-engineers"), loadPacks()));
    expect(sc.ctx.scenario.obstacles.map((o) => o.id)).toEqual(["de-mf1", "de-wire1"]);
    let s = sc.start(1);
    const engineerTypes = new Set(["layMines", "buildObstacle", "continueObstacle", "breachObstacle", "bridgeRiver"]);
    for (let t = 0; t < 6; t++) {
      const out = sc.def.sides.map((x) => decide(viewForSide(s, x.id, sc.ctx), sc.ctx, ai));
      const r = resolveTurn(s, out.flatMap((d) => d.orders), sc.ctx, out.flatMap((d) => d.hqCommands));
      expect(r.rejectedHqCommands.filter((x) => engineerTypes.has(x.command.type))).toEqual([]);
      s = r.state;
    }
  });
});
