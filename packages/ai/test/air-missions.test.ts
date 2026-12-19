import { buildScenario, resolveTurn, viewForSide } from "@brigade/sim-core";
import { describe, expect, it } from "vitest";
import { decide, DEFAULT_AI } from "../src/index.js";
import { loadPacks, loadScenarioJson, unwrap } from "../../sim-core/test/helpers.js";

describe("AI の航空隊の任務プリセット(docs/air-missions.md)", () => {
  it("空母の上空直衛は交代のプリセットで出し、敵の空母を見つければ雷撃の隊は雷撃・爆撃の隊は急降下爆撃の任務で出す", () => {
    const sc = unwrap(buildScenario(loadScenarioJson("test-naval"), loadPacks()));
    let s = sc.start(1);
    // 敵の空母の戦隊を近くへ寄せて、見つけさせる
    for (const u of s.units) if (u.side === "e" && !u.air) u.pos = { x: u.pos.x - 122000, y: u.pos.y };
    for (const u of s.units) if (u.side === "e" && u.air) u.pos = { x: u.pos.x - 122000, y: u.pos.y };
    const stop = ["w-cvg", "w-crudiv", "e-cvg", "e-crudiv"].map((q) => ({ squadron: q, speed: "stop" as const }));
    s = resolveTurn(s, [], sc.ctx, [], stop).state;
    const d = decide(viewForSide(s, "w"), sc.ctx);
    const air = Object.fromEntries(d.orders.filter((o) => o.air).map((o) => [o.unitId, o.air!]));
    expect(air["w-vf"]).toMatchObject({ kind: "cap", mission: "cap" });
    expect(air["w-vt"]).toMatchObject({ kind: "strike", mission: "torpedo" });
    expect(air["w-vb"]).toMatchObject({ kind: "strike", mission: "dive" });
    // 同じ空母へ2隊を出すので、そろえて入る(協同攻撃。AIR2)
    expect(air["w-vt"]).toMatchObject({ sync: true });
    expect(air["w-vb"]).toMatchObject({ sync: true });
    // 使わない設定なら前のまま
    const off = decide(viewForSide(s, "w"), sc.ctx, { ...DEFAULT_AI, airMissions: false });
    expect(off.orders.filter((o) => o.air && "mission" in o.air && o.air.mission !== undefined)).toEqual([]);
    // AI の命令は弾かれない
    const r = resolveTurn(s, d.orders, sc.ctx, [], stop);
    expect(r.rejectedOrders.filter((x) => ["w-vf", "w-vt", "w-vb"].includes(x.unitId))).toEqual([]);
  });

  it("母艦で命令のない戦闘機は即時待機に置く(AIR2)", () => {
    const sc = unwrap(buildScenario(loadScenarioJson("test-naval"), loadPacks()));
    let s = sc.start(1);
    // 空母の上空直衛はもう上がっているものとする(w-vf の残りが余る)
    const stop = ["w-cvg", "w-crudiv", "e-cvg", "e-crudiv"].map((q) => ({ squadron: q, speed: "stop" as const }));
    s = resolveTurn(s, [{ unitId: "w-vf", air: { kind: "cap", over: "w-cv", aircraft: 4 } }], sc.ctx, [], stop).state;
    const d = decide(viewForSide(s, "w"), sc.ctx);
    const vf = d.orders.find((o) => o.unitId === "w-vf")?.air;
    expect(vf).toMatchObject({ kind: "alert", over: "w-cv" });
    const r = resolveTurn(s, d.orders, sc.ctx, [], stop);
    expect(r.rejectedOrders.filter((x) => x.unitId === "w-vf")).toEqual([]);
    expect(r.state.units.find((u) => u.id === "w-vf")!.air!.alert).toBeDefined();
  });

  it("支援の機(AIR3):給油機は周回、SEAD の隊は知っている地対空の陣地の手前を回り、命令は弾かれない", () => {
    const sc = unwrap(buildScenario(loadScenarioJson("central-europe-air-1980-08-04"), loadPacks()));
    let s = sc.start(1);
    for (let i = 0; i < 2; i++) {
      const orders = [...decide(viewForSide(s, "nato"), sc.ctx).orders, ...decide(viewForSide(s, "wp"), sc.ctx).orders];
      const own = (id: string) => orders.find((o) => o.unitId === id)?.air;
      if (i === 0) {
        expect(own("nato-kc135")).toMatchObject({ kind: "patrol", mission: "tanker" });
        // 平時から知られている S-75・S-125 の陣地の手前
        expect(own("nato-f4g")).toMatchObject({ kind: "patrol", mission: "sead" });
        const yak = own("wp-yak28pp");
        if (yak) expect(yak).toMatchObject({ kind: "patrol", mission: "jam" });
      }
      const r = resolveTurn(s, orders, sc.ctx);
      expect(r.rejectedOrders.filter((x) => ["nato-kc135", "nato-f4g", "wp-yak28pp"].includes(x.unitId))).toEqual([]);
      s = r.state;
    }
    // 使わない設定なら支援の機は動かさない
    const off = decide(viewForSide(s, "nato"), sc.ctx, { ...DEFAULT_AI, airMissions: false });
    expect(off.orders.filter((o) => ["nato-kc135", "nato-f4g"].includes(o.unitId))).toEqual([]);
  });
});
