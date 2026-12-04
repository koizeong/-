import { buildScenario, hullOf, isGameOver, resolveTurn, viewForSide } from "@brigade/sim-core";
import { describe, expect, it } from "vitest";
import { decide, DEFAULT_AI } from "../src/index.js";
import { loadPacks, loadScenarioJson, unwrap } from "../../sim-core/test/helpers.js";

/** ミッドウェーの後日:伊168(docs/research/submarines.md)を AI 同士で1戦回し、出来事を数える */
function play(seed: number) {
  const sc = unwrap(buildScenario(loadScenarioJson("midway-i168-1942-06-06"), loadPacks()));
  let s = sc.start(seed);
  const count: Record<string, number> = {};
  const first = s;
  while (!isGameOver(s, sc.ctx)) {
    const ds = ["jp", "us"].map((side) => decide(viewForSide(s, side), sc.ctx, DEFAULT_AI, seed));
    const r = resolveTurn(s, ds.flatMap((d) => d.orders), sc.ctx, ds.flatMap((d) => d.hqCommands), ds.flatMap((d) => d.seaOrders ?? []));
    expect(r.rejectedSeaOrders ?? []).toEqual([]);
    for (const e of r.events) count[e.type] = (count[e.type] ?? 0) + 1;
    s = r.state;
  }
  return { sc, first, s, count };
}

describe("潜水艦のシナリオ(ミッドウェーの伊168)", () => {
  it("期待挙動:伊168 は警戒の駆逐艦の輪をくぐって雷撃し、撃つと深深度に潜る。駆逐艦は探信儀で探して爆雷で攻める", () => {
    const { count } = play(1);
    expect(count["torpedoLaunched"] ?? 0).toBeGreaterThan(0);
    expect(count["subDepth"] ?? 0).toBeGreaterThan(0);
    expect(count["sonarContact"] ?? 0).toBeGreaterThan(0);
    expect(count["depthChargeAttack"] ?? 0).toBeGreaterThan(0);
  }, 60000);

  it("期待挙動:曳航中のヨークタウン(3 ノットまで)は戦隊から落伍せず、警戒の駆逐艦は哨戒の輪を回って離れない", () => {
    const { first, s } = play(2);
    const yt0 = first.units.find((u) => u.id === "us-yorktown")!;
    const yt = s.units.find((u) => u.id === "us-yorktown");
    if (yt) {
      // 4時間で 3 ノット = 約 22km より遠くへは行かない
      expect(Math.hypot(yt.pos.x - yt0.pos.x, yt.pos.y - yt0.pos.y)).toBeLessThan(23000);
      expect(s.squadrons?.["us-salvage"]?.retiring).toBeFalsy();
    }
    const gwin = s.units.find((u) => u.id === "us-gwin");
    if (gwin) expect(Math.hypot(gwin.pos.x - yt0.pos.x, gwin.pos.y - yt0.pos.y)).toBeLessThan(25000);
  }, 60000);

  it("始めから傷ついていた艦は、初めて当たっても治らない(損害の内訳は失った戦力から始める)", () => {
    const sc = unwrap(buildScenario(loadScenarioJson("midway-i168-1942-06-06"), loadPacks()));
    const yt = sc.start(1).units.find((u) => u.id === "us-yorktown")!;
    expect(yt.strength).toBeCloseTo(0.55);
    expect(hullOf(yt).structure).toBeCloseTo(0.45);
  });
});
