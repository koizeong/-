import { describe, expect, it } from "vitest";
import { buildScenario, viewForSide } from "@brigade/sim-core";
import { decide, DEFAULT_AI } from "../src/index.js";
import { loadPacks, loadScenarioJson, unwrap } from "../../sim-core/test/helpers.js";

// 準備砲撃(ユーザー判断 2026-12):始めの持ち点のある陣営は、敵が見えない始めのターンにも、標定した地点と敵の持つ目標を撃つ
describe("準備砲撃", () => {
  const packs = loadPacks();
  const firstTurnFire = (withStart: boolean) => {
    const raw = loadScenarioJson("michael-1918-03-21") as { rules: Record<string, unknown> };
    if (!withStart) delete raw.rules.supportPointsStart;
    const sc = unwrap(buildScenario(raw, packs));
    const view = viewForSide(sc.start(1), "de");
    expect(view.contacts.length).toBe(0);
    return decide(view, sc.ctx, DEFAULT_AI, 1).hqCommands.filter((c) => c.type === "fireMission");
  };

  it("始めの持ち点があれば、敵が見えなくても1ターン目から砲兵が撃つ", () => {
    const fire = firstTurnFire(true);
    expect(fire.length).toBeGreaterThanOrEqual(4);
    // 1つの地点に集めず、第1線へ割り振る
    expect(new Set(fire.map((c) => `${(c as { target: { x: number } }).target.x}`)).size).toBeGreaterThan(1);
  });

  it("始めの持ち点がなければ、見えない敵は撃たない(前のまま)", () => {
    expect(firstTurnFire(false).length).toBe(0);
  });
});
