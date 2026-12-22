import { describe, expect, it } from "vitest";
import { buildScenario, resolveTurn, type GameState, type SeaOrder } from "../src/index.js";
import { aircraftNow, applyAirOrder, stepAirAsw, validateAirOrder } from "../src/air-groups.js";
import { initialSubState } from "../src/sea/submarine.js";
import { Rng } from "../src/rng.js";
import { loadPacks, loadScenarioJson } from "./helpers.js";

const packs = loadPacks();

function scenario() {
  const sc = buildScenario(loadScenarioJson("test-naval"), packs);
  if (!sc.ok) throw new Error(sc.errors.join("\n"));
  return sc.value;
}
const stop: SeaOrder[] = ["w-cvg", "w-crudiv", "e-cvg", "e-crudiv"].map((q) => ({ squadron: q, speed: "stop" }));

/** 敵の重巡を西の空母の近くへ寄せ、1ターン回して見つけさせる */
function withContact(): { sc: ReturnType<typeof scenario>; s: GameState; contact: string } {
  const sc = scenario();
  let s = sc.start(1);
  const ca = s.units.find((u) => u.id === "e-ca1")!;
  ca.pos = { x: 40000, y: 50500 };
  s = resolveTurn(s, [], sc.ctx, [], stop).state;
  const contact = s.intel.w!.entries["e-ca1"]!.contactId;
  return { sc, s, contact };
}

describe("航空隊の任務プリセット AIR2(docs/air-missions.md の9。ユーザー判断 2026-12)", () => {
  it("期待挙動:雷撃は目標の舷側へ回り込んでから攻撃に入る", () => {
    const { sc, s: s0, contact } = withContact();
    let s = s0;
    let r = resolveTurn(s, [{ unitId: "w-vt", air: { kind: "strike", target: contact, mission: "torpedo" } }], sc.ctx, [], stop);
    expect(r.rejectedOrders).toEqual([]);
    s = r.state;
    let began = false;
    let approached = false;
    for (let k = 0; k < 4 && !began; k++) {
      approached ||= s.units.some((u) => u.id.startsWith("w-vt") && u.air?.approached);
      began = r.events.some((e) => e.type === "airStrikeBegan" && e.unitId.startsWith("w-vt"));
      if (began) break;
      r = resolveTurn(s, [], sc.ctx, [], stop);
      s = r.state;
      approached ||= s.units.some((u) => u.id.startsWith("w-vt") && u.air?.approached);
      began = r.events.some((e) => e.type === "airStrikeBegan" && e.unitId.startsWith("w-vt"));
    }
    expect(began).toBe(true);
    expect(approached).toBe(true);
  });

  it("期待挙動:そろえて入る隊(攻撃隊の攻撃機。協同攻撃の札は攻撃隊へ組み込んだ)は、遅い隊を待ってそろって攻撃に入る", () => {
    const strikeTimes = (sync: boolean) => {
      const { sc, s: s0, contact } = withContact();
      let s = s0;
      const o = (id: string) => ({ unitId: id, air: { kind: "strike" as const, target: contact, ...(sync ? { sync: true } : {}) } });
      let r = resolveTurn(s, [o("w-vb"), o("w-vt")], sc.ctx, [], stop);
      expect(r.rejectedOrders).toEqual([]);
      const t: Record<string, number> = {};
      for (let k = 0; k < 4; k++) {
        for (const e of r.events) if (e.type === "airStrikeBegan") t[e.unitId] ??= e.t;
        if (t["w-vb"] !== undefined && t["w-vt"] !== undefined) break;
        s = r.state;
        r = resolveTurn(s, [], sc.ctx, [], stop);
      }
      return Math.abs(t["w-vb"]! - t["w-vt"]!);
    };
    const free = strikeTimes(false);
    const together = strikeTimes(true);
    expect(together).toBeLessThanOrEqual(120);
    expect(together).toBeLessThan(free);
  });

  it("期待挙動:即時待機の戦闘機は、敵の攻撃機が来たら上がって迎え撃ち、片づけば降りる", () => {
    const sc = scenario();
    let s = sc.start(1);
    let r = resolveTurn(s, [{ unitId: "w-vf", air: { kind: "alert", over: "w-cvg", radiusM: 60000, aircraft: 6, mission: "alert" } }], sc.ctx, [], stop);
    expect(r.rejectedOrders).toEqual([]);
    s = r.state;
    const vf = s.units.find((u) => u.id === "w-vf")!;
    expect(vf.air!.alert?.aircraft).toBe(6);
    expect(vf.air!.status).toBe("ready");
    // 敵の攻撃隊を西の空母の 30km 東に置く
    const evb = s.units.find((u) => u.id === "e-vb")!;
    evb.air!.status = "outbound";
    evb.air!.targetId = "w-cv";
    evb.air!.point = { x: 10500, y: 50500 };
    evb.pos = { x: 40000, y: 50500 };
    r = resolveTurn(s, [], sc.ctx, [], stop);
    s = r.state;
    const up = s.units.filter((u) => u.air?.detachOf === "w-vf" && u.air.scramble);
    expect(up.length).toBe(1);
    expect(aircraftNow(up[0]!, sc.ctx)).toBe(6);
    expect(s.units.find((u) => u.id === "w-vf")!.air!.alert).toBeDefined();
  });

  it("戦闘機の攻撃の命令は、一部の機を母艦の上空直衛に残せる", () => {
    const { sc, s, contact } = withContact();
    const byId = new Map(s.units.map((u) => [u.id, u]));
    const vf = byId.get("w-vf")!;
    const n = aircraftNow(vf, sc.ctx);
    const o = { kind: "strike" as const, target: contact, mission: "escort", capShare: 0.25 };
    expect(validateAirOrder(vf, o, byId, sc.ctx, s.intel)).toBeNull();
    // 攻撃機は直衛に残せない
    expect(validateAirOrder(byId.get("w-vb")!, { kind: "strike", target: contact, capShare: 0.25 }, byId, sc.ctx, s.intel)).not.toBeNull();
    // 護衛は戦闘機だけ
    expect(validateAirOrder(byId.get("w-vb")!, { kind: "strike", target: contact, mission: "escort" }, byId, sc.ctx, s.intel)).not.toBeNull();
    applyAirOrder(vf, o, s.intel, byId, sc.ctx);
    const caps = [...byId.values()].filter((u) => u.air?.detachOf === "w-vf" && (u.air.overId === "w-cv" || (u.air.pending?.kind === "cap" && u.air.pending.over === "w-cv")));
    expect(caps.length).toBe(1);
    expect(aircraftNow(caps[0]!, sc.ctx)).toBe(Math.ceil(n * 0.25));
    const strikers = [...byId.values()].filter((u) => u.id.startsWith("w-vf") && (u.air?.status === "spotting" || u.air?.status === "outbound") && u.air.pending?.kind !== "cap" && u.air.overId === undefined);
    expect(strikers.length).toBe(1);
    expect(strikers[0]!.air!.escort).toBe(true);
  });

  it("期待挙動:対潜哨戒の隊は区域の上で浮上した潜水艦を見つけて攻め、潜望鏡深度は見つけにくい", () => {
    const count = (depth: "surface" | "periscope") => {
      let found = 0;
      let attacked = 0;
      for (let seed = 1; seed <= 40; seed++) {
        const sc = scenario();
        const s = sc.start(1);
        const sub = s.units.find((u) => u.id === "e-ca1")!;
        sub.sub = initialSubState(depth);
        sub.pos = { x: 40000, y: 50500 };
        const vb = s.units.find((u) => u.id === "w-vb")!;
        vb.air!.status = "cap";
        vb.air!.asw = true;
        vb.air!.area = { center: { x: 40000, y: 50500 }, radiusM: 10000 };
        vb.pos = { x: 41000, y: 50500 };
        const rng = Rng.fromSeed(seed);
        for (let t = 60; t <= 600; t += 60) {
          for (const e of stepAirAsw(s.units, t, 60, sc.ctx, rng)) {
            if (e.type === "sonarContact") found++;
            if (e.type === "depthChargeAttack") attacked++;
          }
        }
      }
      return { found, attacked };
    };
    const surf = count("surface");
    const peri = count("periscope");
    expect(surf.found).toBeGreaterThan(30);
    // 1出撃に攻めるのは1度だけ(見つけた1隻を1度)
    expect(surf.attacked).toBe(surf.found);
    expect(peri.found).toBeLessThan(surf.found);
  });

  it("掃討の区域の哨戒は、区域に入った敵の戦闘機も追う", () => {
    const sc = scenario();
    let s = sc.start(1);
    let r = resolveTurn(s, [{ unitId: "w-vf", air: { kind: "patrol", area: { x: 40000, y: 50500 }, radiusM: 20000, mission: "sweep" } }], sc.ctx, [], stop);
    expect(r.rejectedOrders).toEqual([]);
    s = r.state;
    const vf = s.units.find((u) => u.id === "w-vf")!;
    expect(vf.air!.sweep).toBe(true);
    expect(vf.air!.status).not.toBe("ready");
  });
});
