import { describe, expect, it } from "vitest";
import {
  createUnit,
  distributeSupply,
  emptyScenario,
  engineerCapacityT,
  engineerManpower,
  resolveTurn,
  startScenario,
  viewForSide,
  type GameState,
  type HqCommand,
  type NewUnit,
  type ScenarioObstacle,
  type SimContext,
  type Toe,
} from "../src/index.js";
import { ger, inf, unitOf, wideCtx, withoutFatigue } from "./helpers.js";

/** 試験用の工兵大隊(3個中隊・1中隊200人。人時と資材を数えやすい形) */
const ENGINEER_BN: Toe = {
  name: "工兵大隊(試験)",
  branch: "engineer",
  armorRatio: 0,
  supply: { ammoCapacityT: 20, fuelCapacityT: 0, fuelPerKmT: 0 },
  elements: [{ name: "工兵中隊", count: 3, hitPoints: 80, personnel: 200, weapons: [{ weapon: "small_arms", count: 2 }] }],
  frontageM: 0,
  amphibious: false,
};

function engCtx(obstacles: ScenarioObstacle[] = []): SimContext {
  const base = withoutFatigue(wideCtx);
  return {
    ...base,
    toes: { ...base.toes, toes: { ...base.toes.toes, test_engineer_bn: ENGINEER_BN } },
    scenario: { ...emptyScenario(), victory: { us: [], de: [] } as never, obstacles },
  };
}
const eng = (id: string, x: number, y: number, extra: Partial<NewUnit> = {}): NewUnit => inf(id, x, y, { branch: "engineer", toe: "test_engineer_bn", ...extra });
const start = (ctx: SimContext, ...units: NewUnit[]) => startScenario(units.map(createUnit), 1, ctx);
const lay = (unitId: string, extra: Partial<Extract<HqCommand, { type: "layMines" }>> = {}): HqCommand => ({
  side: "us",
  type: "layMines",
  unitId,
  from: { x: 2500, y: 5500 },
  to: { x: 3500, y: 5500 },
  mines: "mixed",
  ...extra,
});
/** y=6000 に東西 2km の、独軍の地雷原 */
const fieldDe = (mines: "at" | "ap" | "mixed" = "mixed", extra: Partial<ScenarioObstacle> = {}): ScenarioObstacle => ({
  id: "mf1",
  side: "de",
  kind: "minefield",
  mines,
  density: "standard",
  from: { x: 2000, y: 6000 },
  to: { x: 4000, y: 6000 },
  known: false,
  ...extra,
});
const north = (unitId: string) => ({ unitId, waypoints: [{ x: 3000, y: 7000 }], moveMode: "march" as const });

describe("工兵の作業の人手と資材", () => {
  it("工兵の兵科の編制表は人員がそのまま作業の人手、資材の携行は 人員 × storesPerEngineerT", () => {
    const ctx = engCtx();
    const s = start(ctx, eng("e", 3000, 5000));
    expect(engineerManpower(unitOf(s, "e"), ctx)).toBe(600);
    expect(engineerCapacityT(unitOf(s, "e"), ctx)).toBeCloseTo(600 * ctx.rules.engineering!.storesPerEngineerT);
  });
  it("工兵の要素のない歩兵連隊は作業の人手が0で、地雷原を命じても弾かれる", () => {
    const ctx = engCtx();
    const r = resolveTurn(start(ctx, inf("a", 3000, 5000)), [], ctx, [lay("a")]);
    expect(r.rejectedHqCommands.map((x) => x.reason)).toEqual(["工兵のいない部隊です"]);
    expect(r.state.obstacles ?? []).toEqual([]);
  });
});

describe("地雷原を敷く", () => {
  it("人手 × 時間の分だけ出来、工兵資材を使う。指揮ポイントは使わない", () => {
    const ctx = engCtx();
    const s0 = start(ctx, eng("e", 3000, 5000));
    const r = resolveTurn(s0, [], ctx, [lay("e")]);
    expect(r.rejectedHqCommands).toEqual([]);
    const o = r.state.obstacles![0]!;
    const rules = ctx.rules.engineering!;
    // 600人 × 0.5時間 ÷ 混ぜた地雷原の人時(100m あたり)
    const expectM = ((600 * (ctx.turnSeconds / 3600)) / rules.build["minefield:mixed"]!.manHoursPer100m) * 100;
    expect(o.builtM).toBeCloseTo(expectM, 3);
    const usedT = (expectM / 100) * rules.build["minefield:mixed"]!.storesPer100mT;
    expect(unitOf(r.state, "e").engineerStores).toBeCloseTo(1 - usedT / engineerCapacityT(unitOf(r.state, "e"), ctx), 6);
    expect(r.state.engineerWorks?.map((w) => w.unitId)).toEqual(["e"]);
    expect(r.hqEvents.some((e) => e.type === "engineerProgress")).toBe(true);
  });
  it("工兵資材がなければ敷けない", () => {
    const ctx = engCtx();
    const s = start(ctx, eng("e", 3000, 5000));
    unitOf(s, "e").engineerStores = 0;
    const r = resolveTurn(s, [], ctx, [lay("e")]);
    expect(r.rejectedHqCommands.map((x) => x.reason)).toEqual(["工兵資材がありません"]);
  });
  it("線から遠い部隊・長すぎる線は弾く", () => {
    const ctx = engCtx();
    const far = resolveTurn(start(ctx, eng("e", 3000, 2000)), [], ctx, [lay("e")]);
    expect(far.rejectedHqCommands[0]?.reason).toMatch(/以内の部隊/);
    const long = resolveTurn(start(ctx, eng("e", 3000, 5000)), [], ctx, [lay("e", { from: { x: 0, y: 5500 }, to: { x: 6000, y: 5500 } })]);
    expect(long.rejectedHqCommands[0]?.reason).toMatch(/まで/);
  });
  it("作業を命じた部隊は経路をやめてその場で作業し、次のターンに動けば作業が止まる(出来た分は残る)", () => {
    const ctx = engCtx();
    let s: GameState = start(ctx, eng("e", 3000, 5000));
    s = resolveTurn(s, [], ctx, [lay("e")]).state;
    const built = s.obstacles![0]!.builtM;
    const r = resolveTurn(s, [{ unitId: "e", waypoints: [{ x: 3000, y: 3000 }], moveMode: "march" }], ctx);
    expect(r.state.engineerWorks ?? []).toEqual([]);
    expect(r.hqEvents.find((e) => e.type === "engineerStopped")).toMatchObject({ reason: "作業する部隊が動いた" });
    expect(r.state.obstacles![0]!.builtM).toBeCloseTo(built);
  });
  it("作りかけの地雷原は、続けて命じれば作業が続く", () => {
    const ctx = engCtx();
    let s: GameState = start(ctx, eng("e", 3000, 5000));
    s = resolveTurn(s, [], ctx, [lay("e")]).state;
    s = resolveTurn(s, [{ unitId: "e", waypoints: [{ x: 3000, y: 4900 }], moveMode: "march" }], ctx).state;
    const before = s.obstacles![0]!.builtM;
    const r = resolveTurn(s, [], ctx, [{ side: "us", type: "continueObstacle", unitId: "e", obstacleId: s.obstacles![0]!.id }]);
    expect(r.rejectedHqCommands).toEqual([]);
    expect(r.state.obstacles![0]!.builtM).toBeGreaterThan(before);
  });
});

describe("地雷原を越える", () => {
  it("敵の地雷原を突っ切ると、戦力を失い、制圧され、その場で止まる(地雷原のない時より進めない)", () => {
    const ctx = engCtx([fieldDe()]);
    const free = engCtx();
    const r = resolveTurn(start(ctx, inf("a", 3000, 5800)), [north("a")], ctx);
    const control = resolveTurn(start(free, inf("a", 3000, 5800)), [north("a")], free);
    const a = unitOf(r.state, "a");
    expect(r.events.some((e) => e.type === "obstacleStruck" && e.unitId === "a")).toBe(true);
    expect(a.strength).toBeLessThan(unitOf(control.state, "a").strength);
    expect(a.pos.y).toBeLessThan(unitOf(control.state, "a").pos.y);
    // 踏んだ陣営は地雷原を知る
    expect(r.state.obstacles![0]!.knownBy).toContain("us");
  });
  it("対戦車地雷原は機甲を削り、徒歩の歩兵はほとんど削らない", () => {
    const ctx = engCtx([fieldDe("at")]);
    const tank = resolveTurn(start(ctx, inf("t", 3000, 5800, { branch: "armor" })), [north("t")], ctx);
    const foot = resolveTurn(start(ctx, inf("a", 3000, 5800)), [north("a")], ctx);
    const lossOf = (r: typeof tank, id: string) => (r.events.find((e) => e.type === "obstacleStruck" && e.unitId === id) as { strength: number }).strength;
    expect(lossOf(tank, "t")).toBeGreaterThan(0.01);
    expect(lossOf(foot, "a")).toBeLessThan(0.001);
  });
  it("自陣営の地雷原では損害を受けない(通り道を知っている)", () => {
    const ctx = engCtx([fieldDe("mixed", { side: "us" })]);
    const r = resolveTurn(start(ctx, inf("a", 3000, 5800)), [north("a")], ctx);
    expect(r.events.some((e) => e.type === "obstacleStruck")).toBe(false);
  });
  it("工兵が通路を開けると、通路を通る部隊は損害を受けない", () => {
    const ctx = engCtx([fieldDe("mixed", { known: true })]);
    let s: GameState = start(ctx, eng("e", 3000, 5800), inf("a", 3000, 5500));
    const breach: HqCommand = { side: "us", type: "breachObstacle", unitId: "e", obstacleId: "mf1", at: { x: 3000, y: 6000 } };
    let r = resolveTurn(s, [], ctx, [breach]);
    expect(r.rejectedHqCommands).toEqual([]);
    for (let i = 0; i < 4 && !r.state.obstacles![0]!.lanes.length; i++) r = resolveTurn(r.state, [], ctx);
    expect(r.state.obstacles![0]!.lanes).toHaveLength(1);
    s = r.state;
    const through = resolveTurn(s, [north("a")], ctx);
    expect(through.events.some((e) => e.type === "obstacleStruck")).toBe(false);
    expect(unitOf(through.state, "a").pos.y).toBeGreaterThan(6000);
  });
  it("知らない地雷原には通路を開けられない", () => {
    const ctx = engCtx([fieldDe()]);
    const r = resolveTurn(start(ctx, eng("e", 3000, 5800)), [], ctx, [{ side: "us", type: "breachObstacle", unitId: "e", obstacleId: "mf1", at: { x: 3000, y: 6000 } }]);
    expect(r.rejectedHqCommands[0]?.reason).toBe("知らない障害物です");
  });
  it("鉄条網は徒歩の部隊を止めるが、損害はない", () => {
    const ctx = engCtx([{ ...fieldDe(), kind: "wire", mines: undefined }]);
    const r = resolveTurn(start(ctx, inf("a", 3000, 5800)), [north("a")], ctx);
    const hit = r.events.find((e) => e.type === "obstacleStruck") as { strength: number } | undefined;
    expect(hit?.strength).toBe(0);
    expect(unitOf(r.state, "a").strength).toBe(1);
  });
});

describe("障害物の霧", () => {
  it("敵の地雷原は、気づくまで霧の情報に出ない。近くにいれば気づく", () => {
    const ctx = engCtx([fieldDe()]);
    const s = start(ctx, inf("a", 3000, 3000), ger("g", 3000, 8000));
    expect(viewForSide(s, "us", ctx).obstacles).toBeUndefined();
    expect(viewForSide(s, "de", ctx).obstacles?.map((o) => o.id)).toEqual(["mf1"]);
    const near = start(ctx, inf("a", 3000, 5800), ger("g", 3000, 8000));
    const r = resolveTurn(near, [], ctx);
    expect(r.hqEvents.some((e) => e.type === "obstacleFound" && e.side === "us")).toBe(true);
    expect(viewForSide(r.state, "us", ctx).obstacles?.map((o) => o.id)).toEqual(["mf1"]);
  });
  it("作業の進み具合は自陣営にだけ見せる", () => {
    const ctx = engCtx();
    const r = resolveTurn(start(ctx, eng("e", 3000, 5000), ger("g", 3000, 9000)), [], ctx, [lay("e")]);
    expect(viewForSide(r.state, "us", ctx).engineerWorks).toHaveLength(1);
    expect(viewForSide(r.state, "de", ctx).engineerWorks).toBeUndefined();
    expect(viewForSide(r.state, "de", ctx).obstacles).toBeUndefined();
  });
});

describe("工兵資材の補給", () => {
  it("集積所の工兵資材から、補給路で工兵の部隊へ届く", () => {
    const ctx = engCtx();
    const u = createUnit(eng("e", 3000, 5000));
    u.engineerStores = 0;
    const depots = [{ id: "d", side: "us", nodeId: "n2", ammoT: 100, fuelT: 100, engineerT: 50 }];
    distributeSupply([u], depots, ctx);
    expect(u.engineerStores).toBeGreaterThan(0);
    expect(depots[0]!.engineerT).toBeLessThan(50);
  });
});
