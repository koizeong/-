import { buildScenario, resolveTurn, viewForSide } from "@brigade/sim-core";
import { describe, expect, it } from "vitest";
import { airThreat, decide, DEFAULT_AI } from "../src/index.js";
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
    // 攻撃隊にまとめない形(PKG3 の前)で、隊ごとの任務を確かめる
    const d = decide(viewForSide(s, "w"), sc.ctx, { ...DEFAULT_AI, airPackages: false });
    const air = Object.fromEntries(d.orders.filter((o) => o.air).map((o) => [o.unitId, o.air!]));
    expect(air["w-vf"]).toMatchObject({ kind: "cap", mission: "cap" });
    expect(air["w-vt"]).toMatchObject({ kind: "strike", mission: "torpedo" });
    expect(air["w-vb"]).toMatchObject({ kind: "strike", mission: "dive" });
    // 同じ空母へ2隊を出すので、そろえて入る(協同攻撃。AIR2)
    expect(air["w-vt"]).toMatchObject({ sync: true });
    expect(air["w-vb"]).toMatchObject({ sync: true });
    // 使わない設定なら前のまま
    const off = decide(viewForSide(s, "w"), sc.ctx, { ...DEFAULT_AI, airMissions: false, airPackages: false });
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

  it("誘導弾の時代は、敵機が見えている間は空母の直衛を交代で出さずまとめて上げる。それより前の時代は交代のまま(AIR4)", () => {
    const sc = unwrap(buildScenario(loadScenarioJson("east-med-1980-08-05"), loadPacks()));
    const s = sc.start(1);
    const v = viewForSide(s, "us");
    // 敵機をまだ見ていなければ交代
    expect(airThreat(v, sc.ctx)).toBe(false);
    const cv = v.own.find((u) => u.id === "us-cv-cvn")!;
    const seen = {
      ...v,
      contacts: [...v.contacts, { ...v.contacts[0]!, contactId: "us:x", branch: "air_group", destroyed: false, currentLevel: 2, lastSeenTime: v.time, pos: { x: cv.pos.x + 150000, y: cv.pos.y } }],
    } as typeof v;
    expect(airThreat(seen, sc.ctx)).toBe(true);
    const capOf = (view: typeof v) => decide(view, sc.ctx).orders.find((o) => o.air?.kind === "cap" && (o.air as { over: string }).over === "us-cv-cvn")?.air;
    expect(capOf(v)).toMatchObject({ mission: "cap" });
    expect(capOf(seen)).not.toHaveProperty("mission");
    // 第二次大戦(対艦誘導弾のないルールパック)は敵機が見えても交代のまま
    const ww2 = unwrap(buildScenario(loadScenarioJson("test-naval"), loadPacks()));
    const w = viewForSide(ww2.start(1), "w");
    const wcv = w.own.find((u) => u.id === "w-cv")!;
    const wseen = { ...w, contacts: [...w.contacts, { ...w.contacts[0]!, contactId: "w:x", branch: "air_group", destroyed: false, currentLevel: 2, lastSeenTime: w.time, pos: { x: wcv.pos.x + 50000, y: wcv.pos.y } }] } as typeof w;
    expect(airThreat(wseen, ww2.ctx)).toBe(false);
  });
});
