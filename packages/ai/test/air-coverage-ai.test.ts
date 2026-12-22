import { aircraftOf, buildScenario, coverageThickness, resolveTurn, viewForSide } from "@brigade/sim-core";
import { describe, expect, it } from "vitest";
import { coverRadiusFor, decide, DEFAULT_AI } from "../src/index.js";
import { loadPacks, loadScenarioJson, unwrap } from "../../sim-core/test/helpers.js";

describe("AI の制空の円(CAP3。docs/air-missions.md の17)", () => {
  it("機数が多いほど広く、厚さが「普通」になる半径を選ぶ", () => {
    const sc = unwrap(buildScenario(loadScenarioJson("test-naval"), loadPacks()));
    const cv = sc.ctx.rules.airGroups!.coverage!;
    expect(coverRadiusFor(cv.refAircraft, sc.ctx)).toBe(cv.refRadiusM);
    expect(coverRadiusFor(cv.refAircraft * 4, sc.ctx)).toBe(cv.refRadiusM * 2);
    // 空戦の届く距離の2倍より狭くしない
    expect(coverRadiusFor(1, sc.ctx)).toBeGreaterThanOrEqual(2 * sc.ctx.rules.airGroups!.interceptRadiusM);
    expect(coverRadiusFor(0, sc.ctx)).toBeUndefined();
  });

  it("空母の上空直衛に守る範囲を付け、上がった直衛の厚さはおよそ普通になる", () => {
    const sc = unwrap(buildScenario(loadScenarioJson("test-naval"), loadPacks()));
    const s = sc.start(1);
    const d = decide(viewForSide(s, "w"), sc.ctx, { ...DEFAULT_AI, airPackages: false });
    const cap = d.orders.find((o) => o.unitId === "w-vf")!.air as { kind: string; pursuitM?: number };
    expect(cap).toMatchObject({ kind: "cap", mission: "cap" });
    const vf = s.units.find((u) => u.id === "w-vf")!;
    const n = Math.ceil(aircraftOf(sc.ctx.toes.toes[vf.toe]!) * vf.strength * 0.34);
    expect(cap.pursuitM).toBe(coverRadiusFor(n, sc.ctx));
    // 2ターン進めて上がった直衛の厚さ
    let st = resolveTurn(s, d.orders, sc.ctx).state;
    st = resolveTurn(st, [], sc.ctx).state;
    const up = st.units.filter((u) => u.side === "w" && u.air?.status === "cap" && u.air.pursuitM !== undefined);
    expect(up.length).toBeGreaterThan(0);
    const t = coverageThickness(up[0]!, up[0]!.air!.pursuitM!, st.units, sc.ctx);
    expect(t).toBeGreaterThan(0.5);
    expect(t).toBeLessThan(1.5);
    // 使わない設定なら守る範囲を付けない
    const off = decide(viewForSide(s, "w"), sc.ctx, { ...DEFAULT_AI, airMissions: false, airPackages: false });
    expect(off.orders.find((o) => o.unitId === "w-vf")?.air).not.toHaveProperty("pursuitM");
  });
});

describe("AI の空域の制圧(CAP3)", () => {
  it("同じ母艦から同じ目標へ護衛が2隊以上つけば、1隊を目標の上への制空(全力)に回す", () => {
    const sc = unwrap(buildScenario(loadScenarioJson("test-naval"), loadPacks()));
    let s = sc.start(1);
    for (const u of s.units) if (u.side === "e") u.pos = { x: u.pos.x - 122000, y: u.pos.y };
    const stop = ["w-cvg", "w-crudiv", "e-cvg", "e-crudiv"].map((q) => ({ squadron: q, speed: "stop" as const }));
    s = resolveTurn(s, [], sc.ctx, [], stop).state;
    const vf = s.units.find((u) => u.id === "w-vf")!;
    // 戦闘機の隊を4つに(直衛のほかに護衛が3隊)
    for (const id of ["w-vf2", "w-vf3", "w-vf4"]) s.units.push(structuredClone({ ...vf, id }));
    const d = decide(viewForSide(s, "w"), sc.ctx, { ...DEFAULT_AI, airPackages: false });
    const sweeps = d.orders.filter((o) => o.air?.kind === "patrol" && o.air.mission === "sweep");
    expect(sweeps).toHaveLength(1);
    const strike = d.orders.find((o) => o.unitId === "w-vt")!.air as { target: string };
    const at = viewForSide(s, "w").contacts.find((c) => c.contactId === strike.target)!.pos;
    const p = sweeps[0]!.air as { area: { x: number; y: number }; radiusM: number };
    expect(p.area).toEqual(at);
    expect(p.radiusM).toBe(coverRadiusFor(aircraftOf(sc.ctx.toes.toes[vf.toe]!), sc.ctx));
    // 残りは護衛のまま
    expect(d.orders.filter((o) => o.air?.kind === "strike" && o.air.mission === "escort")).toHaveLength(2);
    expect(resolveTurn(s, d.orders, sc.ctx, [], stop).rejectedOrders).toEqual([]);
  });
});
