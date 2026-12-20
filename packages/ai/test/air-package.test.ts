import { buildScenario, resolveTurn, viewForSide } from "@brigade/sim-core";
import { describe, expect, it } from "vitest";
import { decide, DEFAULT_AI } from "../src/index.js";
import { loadPacks, loadScenarioJson, unwrap } from "../../sim-core/test/helpers.js";

describe("AI の攻撃隊(PKG3。docs/air-missions.md の15)", () => {
  it("同じ空母へ出す雷撃・爆撃の隊を1つの攻撃隊にまとめ、命令は弾かれず、攻撃隊が出る", () => {
    const sc = unwrap(buildScenario(loadScenarioJson("test-naval"), loadPacks()));
    let s = sc.start(1);
    // 敵の空母の戦隊を近くへ寄せて、見つけさせる
    for (const u of s.units) if (u.side === "e") u.pos = { x: u.pos.x - 122000, y: u.pos.y };
    const stop = ["w-cvg", "w-crudiv", "e-cvg", "e-crudiv"].map((q) => ({ squadron: q, speed: "stop" as const }));
    s = resolveTurn(s, [], sc.ctx, [], stop).state;
    const d = decide(viewForSide(s, "w"), sc.ctx);
    const pkg = d.orders.filter((o) => o.air?.kind === "package");
    expect(pkg).toHaveLength(1);
    const a = pkg[0]!.air as Extract<NonNullable<(typeof pkg)[number]["air"]>, { kind: "package" }>;
    expect(a.members.map((m) => m.id).sort()).toEqual(expect.arrayContaining(["w-vb", "w-vt"]));
    // 編入した隊には個別の攻撃の命令を出さない
    const ids = new Set(a.members.map((m) => m.id));
    expect(d.orders.filter((o) => o.air?.kind === "strike" && ids.has(o.unitId))).toEqual([]);
    let r = resolveTurn(s, d.orders, sc.ctx, [], stop);
    expect(r.rejectedOrders.filter((x) => ids.has(x.unitId))).toEqual([]);
    const departed = [...r.events];
    for (let i = 0; i < 2 && !departed.some((e) => e.type === "airPackageDeparted"); i++) {
      r = resolveTurn(r.state, [], sc.ctx, [], stop);
      departed.push(...r.events);
    }
    expect(departed.some((e) => e.type === "airPackageDeparted")).toBe(true);
    // 使わない設定なら、前のとおり隊ごとの攻撃
    const off = decide(viewForSide(s, "w"), sc.ctx, { ...DEFAULT_AI, airPackages: false });
    expect(off.orders.filter((o) => o.air?.kind === "package")).toEqual([]);
  });
});

describe("攻撃隊の速さの帯(PKG3)", () => {
  it("遅い攻撃機は別の攻撃隊にし、戦闘機はいちばん遅い帯の護衛に付ける", async () => {
    const { speedBands } = await import("../src/package.js");
    const xs = [
      { id: "sbd1", v: 240, s: true },
      { id: "tbd", v: 198, s: true },
      { id: "sbd2", v: 240, s: true },
      { id: "f4f", v: 270, s: false },
    ];
    const bands = speedBands(xs, (x) => x.v, (x) => x.s).map((b) => b.map((x) => x.id));
    expect(bands).toEqual([["sbd1", "sbd2"], ["tbd", "f4f"]]);
  });
});
