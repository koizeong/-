import { describe, expect, it } from "vitest";
import { buildScenario, resolveTurn, type SeaOrder, type Unit } from "../src/index.js";
import { aircraftNow, coverageThickness, stepAirGroups } from "../src/air-groups.js";
import { loadPacks, loadScenarioJson } from "./helpers.js";

const packs = loadPacks();

function scenario() {
  const sc = buildScenario(loadScenarioJson("test-naval"), packs);
  if (!sc.ok) throw new Error(sc.errors.join("\n"));
  return sc.value;
}
const stop: SeaOrder[] = ["w-cvg", "w-crudiv", "e-cvg", "e-crudiv"].map((q) => ({ squadron: q, speed: "stop" }));
const center = { x: 60000, y: 50500 };

/** 西の戦闘機の隊を半径 radiusM の円の上に置き、敵の攻撃隊を真ん中の 3km 横に置いて、向かい始めるまでの分を数える */
function minutesToChase(radiusM: number): number | undefined {
  const sc = scenario();
  const s = sc.start(1);
  const units = s.units;
  const vf = units.find((u) => u.id === "w-vf")! as Unit;
  vf.air!.status = "cap";
  vf.air!.area = { center: { ...center }, radiusM };
  vf.pos = { ...center };
  const evb = units.find((u) => u.id === "e-vb")!;
  evb.air!.status = "outbound";
  evb.air!.targetId = "w-cv";
  evb.air!.point = { x: 10500, y: 50500 };
  for (let m = 1; m <= 30; m++) {
    // 敵の攻撃隊は円の内の同じ所にいさせる(抜けられる前に気づくかだけを見る)
    evb.pos = { x: center.x, y: center.y + 3000 };
    stepAirGroups(units, s.time + m * 60, 60, sc.ctx, s.intel, () => {});
    if (vf.air!.chaseId === "e-vb") return m;
  }
  return undefined;
}

describe("制空の厚さ CAP1(docs/air-missions.md の17。ユーザー判断 2026-12)", () => {
  it("厚さは 機数 ÷ 基準の機数 × (基準の半径 ÷ 半径)²", () => {
    const sc = scenario();
    const s = sc.start(1);
    const vf = s.units.find((u) => u.id === "w-vf")!;
    vf.air!.status = "cap";
    vf.air!.area = { center: { ...center }, radiusM: 20000 };
    const n = aircraftNow(vf, sc.ctx);
    const cv = sc.ctx.rules.airGroups!.coverage!;
    expect(coverageThickness(vf, 20000, s.units, sc.ctx)).toBeCloseTo((n / cv.refAircraft) * (cv.refRadiusM / 20000) ** 2);
    // 半径を倍にすると4分の1
    expect(coverageThickness(vf, 40000, s.units, sc.ctx)).toBeCloseTo(coverageThickness(vf, 20000, s.units, sc.ctx) / 4);
  });

  it("期待挙動:狭い円(厚い)は円に入った敵の攻撃隊へすぐ向かい、広い円(薄い)は遅れる", () => {
    const narrow = minutesToChase(10000)!;
    const wide = minutesToChase(60000)!;
    expect(narrow).toBeDefined();
    expect(wide).toBeDefined();
    expect(narrow).toBeLessThan(wide);
    expect(narrow).toBeLessThanOrEqual(1);
  });

  it("期待挙動:制空(交代)は3分の1ずつ上げ、制空(全力)は全機を上げる", () => {
    const sc = scenario();
    const run = (mission: string) => {
      let s = sc.start(1);
      const r = resolveTurn(s, [{ unitId: "w-vf", air: { kind: "patrol", area: { ...center }, radiusM: 20000, mission } }], sc.ctx, [], stop);
      expect(r.rejectedOrders).toEqual([]);
      s = r.state;
      return s.units.filter((u) => (u.id === "w-vf" || u.air?.detachOf === "w-vf") && u.air?.status !== "ready" && u.air?.status !== "rearming").reduce((t, u) => t + aircraftNow(u, sc.ctx), 0);
    };
    const all = aircraftNow(sc.start(1).units.find((u) => u.id === "w-vf")!, sc.ctx);
    const relief = run("patrol");
    expect(relief).toBeGreaterThan(0);
    expect(relief).toBeLessThan(all);
    expect(run("sweep")).toBe(all);
  });

  it("区域の上で待つ戦闘機は真ん中ではなく、半径の半分の輪を回る", () => {
    const sc = scenario();
    const s = sc.start(1);
    const vf = s.units.find((u) => u.id === "w-vf")!;
    vf.air!.status = "cap";
    vf.air!.area = { center: { ...center }, radiusM: 30000 };
    vf.pos = { x: center.x + 15000, y: center.y };
    for (let m = 1; m <= 20; m++) stepAirGroups(s.units, s.time + m * 60, 60, sc.ctx, s.intel, () => {});
    const d = Math.hypot(vf.pos.x - center.x, vf.pos.y - center.y);
    expect(d).toBeGreaterThan(10000);
    expect(d).toBeLessThan(20000);
  });
});
