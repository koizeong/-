import { describe, expect, it } from "vitest";
import { buildScenario, distance, resolveTurn, searchPlan, type SeaOrder, type Vec2 } from "../src/index.js";
import { airBasePos, aircraftNow, applyAirOrder, validateAirOrder } from "../src/air-groups.js";
import { loadPacks, loadScenarioJson } from "./helpers.js";

const packs = loadPacks();

function scenario() {
  const sc = buildScenario(loadScenarioJson("test-naval"), packs);
  if (!sc.ok) throw new Error(sc.errors.join("\n"));
  return sc.value;
}
const stop: SeaOrder[] = ["w-cvg", "w-crudiv", "e-cvg", "e-crudiv"].map((q) => ({ squadron: q, speed: "stop" }));

describe("経路の索敵・区域の索敵(ユーザー判断 2026-12。docs/air-missions.md の18)", () => {
  it("道筋:経由点だけで往復が届かなければ弾く。区域の円は届く所で打ち切り、円の内を掃く", () => {
    const from = { x: 0, y: 0 };
    expect(searchPlan(from, { x: 100, y: 0 }, [{ x: 0, y: 100 }], undefined, 1, 10, 1000).routeTooLong).toBe(false);
    expect(searchPlan(from, { x: 100, y: 0 }, [{ x: 0, y: 600 }], undefined, 1, 10, 1000).routeTooLong).toBe(true);
    const c = { x: 100_000, y: 0 };
    const wide = searchPlan(from, c, undefined, 40_000, 3, 10_000, 10_000_000);
    expect(wide.lanes.length).toBe(3);
    expect(wide.reachable).toBe(true);
    for (const lane of wide.lanes) for (const p of lane) expect(distance(p, c)).toBeLessThanOrEqual(40_000 + 1);
    // 道のりの限りで打ち切る:短い航続の道筋は長い航続の道筋より点が少なく、往復は限りの内
    const short = searchPlan(from, c, undefined, 40_000, 1, 10_000, 300_000);
    const long = searchPlan(from, c, undefined, 40_000, 1, 10_000, 10_000_000);
    expect(short.lanes[0]!.length).toBeLessThan(long.lanes[0]!.length);
    const len = (pts: Vec2[]) => pts.reduce((n, p, i) => n + distance(i === 0 ? from : pts[i - 1]!, p), 0) + distance(pts[pts.length - 1]!, from);
    expect(len(short.lanes[0]!)).toBeLessThanOrEqual(300_000);
    // 円まで届かない
    expect(searchPlan(from, { x: 1_000_000, y: 0 }, undefined, 10_000, 1, 10_000, 300_000).reachable).toBe(false);
  });

  it("経路の索敵:経由点を通ってから最後の点へ行き、帰る。遠すぎる経由点は弾く", () => {
    const sc = scenario();
    let s = sc.start(1);
    const byId = new Map(s.units.map((u) => [u.id, u]));
    const vs = byId.get("w-vs")!;
    const base = airBasePos(vs, s.units)!;
    const radius = sc.ctx.toes.toes[vs.toe]!.air!.radiusM;
    const wp = { x: base.x + 60_000, y: base.y + 60_000 };
    const end = { x: base.x + 60_000, y: base.y - 60_000 };
    const o = { kind: "search" as const, point: end, route: [wp] };
    expect(validateAirOrder(vs, o, byId, sc.ctx, s.intel)).toBeNull();
    const far = { kind: "search" as const, point: end, route: [{ x: base.x - radius * 1.2, y: base.y }] };
    expect(validateAirOrder(vs, far, byId, sc.ctx, s.intel)).toMatch(/経由点が遠すぎ/);
    let r = resolveTurn(s, [{ unitId: "w-vs", air: o }], sc.ctx, [], stop);
    expect(r.rejectedOrders).toEqual([]);
    s = r.state;
    // 飛び立つと、まず経由点へ向かい、残りの道筋に最後の点を持つ
    const vs1 = () => s.units.find((u) => u.id === "w-vs")!;
    let sawWp = false;
    let sawEnd = false;
    let back = false;
    for (let k = 0; k < 15 && !back; k++) {
      const a = vs1().air!;
      if (a.status === "searching" && a.point && distance(a.point, wp) < 1 && a.route?.length === 1 && distance(a.route[0]!, end) < 1) sawWp = true;
      if (a.status === "searching" && a.point && distance(a.point, end) < 1 && !a.route) sawEnd = true;
      if (sawEnd && (a.status === "returning" || a.status === "rearming" || a.status === "ready")) back = true;
      r = resolveTurn(s, [], sc.ctx, [], stop);
      s = r.state;
    }
    expect(sawWp).toBe(true);
    expect(sawEnd).toBe(true);
    expect(back).toBe(true);
  });

  it("区域の索敵:待機中の隊は線の数だけ分かれ、それぞれが円の切れ目の道筋を持つ", () => {
    const sc = scenario();
    const s = sc.start(1);
    const byId = new Map(s.units.map((u) => [u.id, u]));
    const vs = byId.get("w-vs")!;
    const n = aircraftNow(vs, sc.ctx);
    const base = airBasePos(vs, s.units)!;
    const c = { x: base.x + 80_000, y: base.y };
    const o = { kind: "search" as const, point: c, area: { radiusM: 40_000 } };
    expect(validateAirOrder(vs, o, byId, sc.ctx, s.intel)).toBeNull();
    applyAirOrder(vs, o, s.intel, byId, sc.ctx);
    const lanes = [...byId.values()].filter((u) => (u.id === "w-vs" || u.air?.detachOf === "w-vs") && u.air?.pending?.kind === "search");
    expect(lanes.length).toBe(Math.min(n, sc.ctx.rules.airGroups!.searchMaxLines));
    for (const u of lanes) {
      const p = u.air!.pending as { point: Vec2; route?: Vec2[] };
      expect(p.route?.length ?? 0).toBeGreaterThan(0);
      for (const q of [...(p.route ?? []), p.point]) expect(distance(q, c)).toBeLessThanOrEqual(40_001);
    }
    expect(lanes.reduce((m, u) => m + aircraftNow(u, sc.ctx), 0)).toBe(n);
  });
});
