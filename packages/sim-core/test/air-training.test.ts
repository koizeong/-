import { describe, expect, it } from "vitest";
import { buildScenario, Rng, type Unit } from "../src/index.js";
import { computeAirCombat } from "../src/air-groups.js";
import { loadPacks, loadScenarioJson } from "./helpers.js";

const packs = loadPacks();

/** 試験の海戦の両軍の戦闘機隊を同じ所で飛ばし、1ステップの空戦で西の隊が東の隊へ与える損害を見る */
function dogfight(training: string | undefined): number {
  const sc = buildScenario(loadScenarioJson("test-naval"), packs);
  if (!sc.ok) throw new Error(sc.errors.join("\n"));
  const s = sc.value.start(1);
  const units: Unit[] = s.units.filter((u) => u.id === "w-vf" || u.id === "e-vf");
  for (const g of units) {
    g.pos = { x: 50000, y: 50000 };
    g.air = { ...g.air!, status: "cap" } as NonNullable<Unit["air"]>;
  }
  if (training) units.find((u) => u.id === "w-vf")!.training = training;
  const res = computeAirCombat(units, sc.value.ctx, Rng.fromSeed(1));
  return res.filter((r) => r.attackerId === "w-vf").reduce((a, r) => a + r.damage, 0);
}

describe("盤上の航空隊の空戦に操縦者の練度(ユーザー判断 2026-12)", () => {
  it("期待挙動:精鋭の戦闘機隊は標準より、標準は未熟より多く落とす", () => {
    const regular = dogfight(undefined);
    expect(regular).toBeGreaterThan(0);
    expect(dogfight("elite")).toBeGreaterThan(regular * 1.2);
    expect(dogfight("green")).toBeLessThan(regular * 0.8);
  });
});
