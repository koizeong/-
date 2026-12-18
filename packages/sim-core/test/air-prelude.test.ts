import { describe, expect, it } from "vitest";
import { airPreludeSides, applyAirPrelude, buildScenario } from "../src/index.js";
import { ScenarioFileSchema } from "../src/scenarioFile.js";
import { loadPacks, loadScenarioJson, unwrap } from "./helpers.js";

describe("前段の航空戦の割合(BVR4)", () => {
  const packs = loadPacks();
  const air = unwrap(buildScenario(loadScenarioJson("central-europe-air-1980-08-04"), packs));

  it("戦闘機・攻撃機を機数で数え、飛行場は戦力で数える。攻撃機のいない陣営の攻撃機の割合は1", () => {
    const start = air.start(1);
    const final = structuredClone(start);
    for (const u of final.units) {
      const t = air.ctx.toes.toes[u.toe]!;
      if (u.side === "wp" && t.air?.role === "fighter") u.strength = 0.5;
      if (u.side === "wp" && t.air?.role === "strike") u.strength = 0.25;
      if (u.side === "nato" && t.airbase) u.strength *= 0.5;
    }
    const s = airPreludeSides(start, final, air.ctx);
    expect(s.wp!.fighters).toBeCloseTo(0.5);
    expect(s.wp!.strike).toBeCloseTo(0.25);
    expect(s.wp!.bases).toBeCloseTo(1);
    expect(s.nato!.fighters).toBeCloseTo(1);
    // NATO は攻撃機を出さない(偵察機・早期警戒機は数えない)
    expect(s.nato!.strike).toBe(1);
    expect(s.nato!.bases).toBeCloseTo(0.5);
  });

  it("戦闘機は戦闘機の割合、攻撃機は攻撃機 × 飛行場、低く飛ぶ機は変えない。0機の飛行隊は外す", () => {
    const def = ScenarioFileSchema.parse(loadScenarioJson("fulda-1980-08-04"));
    const toes = unwrap(buildScenario(def, packs)).ctx.toes.toes;
    const out = applyAirPrelude(def, { nato: { fighters: 0.5, strike: 1, bases: 0.5 }, wp: { fighters: 1, strike: 0, bases: 1 } }, { us: "nato", su: "wp" }, (id) => {
      const a = toes[id]?.air;
      return a ? { role: a.role, low: a.altitude === "low" } : undefined;
    });
    const q = (side: string) => Object.fromEntries(out.rules.airForces!.find((f) => f.side === side)!.squadrons.map((x) => [x.id, x.aircraft]));
    expect(q("us")).toMatchObject({ f15: 6, a10: 9, f4: 9, ah1: 12 });
    expect(q("su").su17).toBeUndefined();
    expect(q("su")).toMatchObject({ mig23: 18, mi24: 16 });
  });
});
