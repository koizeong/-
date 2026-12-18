import { describe, expect, it } from "vitest";
import { buildScenario, distance, viewForSide } from "@brigade/sim-core";
import { DEFAULT_AI, decide } from "../src/index.js";
import { loadPacks, loadScenarioJson, unwrap } from "../../sim-core/test/helpers.js";

/** AI の空中機動(CW5。packages/ai/src/air-assault.ts)。フルダ峡谷 1980 のソ連軍の空中強襲大隊で確かめる */
describe("AI の空中機動", () => {
  const packs = loadPacks();
  const sc = () => unwrap(buildScenario(loadScenarioJson("fulda-1980-08-04"), packs));

  it("期待挙動:空中機動の部隊を、敵の見えていない・自陣営のものでない目標へ運ぶ", () => {
    const s = sc();
    const state = s.start(1);
    const d = decide(viewForSide(state, "su"), s.ctx, DEFAULT_AI, 1);
    const lifts = d.hqCommands.filter((c) => c.type === "airAssault");
    expect(lifts).toHaveLength(1);
    const c = lifts[0]! as Extract<(typeof lifts)[number], { type: "airAssault" }>;
    expect(c.unitId).toBe("su-dshb");
    const o = s.ctx.scenario.objectives.find((x) => distance(x, c.target) <= 1500);
    expect(o).toBeDefined();
    expect(state.objectives[o!.id]).not.toBe("su");
  });

  it("期待挙動:空中機動の部隊のない陣営・使わない設定・暗い時間には運ばない", () => {
    const s = sc();
    const state = s.start(1);
    expect(decide(viewForSide(state, "us"), s.ctx, DEFAULT_AI, 1).hqCommands.some((c) => c.type === "airAssault")).toBe(false);
    expect(decide(viewForSide(state, "su"), s.ctx, { ...DEFAULT_AI, airAssault: false }, 1).hqCommands.some((c) => c.type === "airAssault")).toBe(false);
    const dark = { ...state, turn: s.ctx.scenario.darkTurns![0]!.from };
    expect(decide(viewForSide(dark, "su"), s.ctx, DEFAULT_AI, 1).hqCommands.some((c) => c.type === "airAssault")).toBe(false);
  });
});
