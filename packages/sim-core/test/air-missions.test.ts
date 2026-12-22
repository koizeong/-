import { describe, expect, it } from "vitest";
import { buildScenario, resolveTurn, type GameState, type SeaOrder, type Unit } from "../src/index.js";
import { aircraftNow, altitudeBand, altitudeOf, applyAirOrder, bombAltitudeMultiplier, validateAirOrder } from "../src/air-groups.js";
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

describe("航空隊の任務プリセット(docs/air-missions.md。ユーザー判断 2026-12)", () => {
  it("区域の哨戒は3分の1ずつ交代で上がり、元の隊は待機のまま持ち場の任務を持つ。帰投の命令でやめる", () => {
    const sc = scenario();
    let s = sc.start(1);
    const total = aircraftNow(s.units.find((u) => u.id === "w-vf")!, sc.ctx);
    const order = { kind: "patrol" as const, area: { x: 40000, y: 50500 }, radiusM: 15000, mission: "patrol" };
    let r = resolveTurn(s, [{ unitId: "w-vf", air: order }], sc.ctx, [], stop);
    expect(r.rejectedOrders).toEqual([]);
    s = r.state;
    const vf = () => s.units.find((u) => u.id === "w-vf")!;
    expect(vf().air!.standing?.aircraft).toBe(Math.ceil(total * 0.34));
    expect(vf().air!.status).toBe("ready");
    const reliefs = () => s.units.filter((u) => u.air?.detachOf === "w-vf" && u.air.relief && u.strength > 0);
    expect(reliefs().length).toBe(1);
    expect(reliefs()[0]!.air!.area?.radiusM).toBe(15000);
    // 何ターンか回すと、交代の分遣が続けて上がる
    const seen = new Set(reliefs().map((u) => u.id));
    for (let k = 0; k < 6; k++) {
      s = resolveTurn(s, [], sc.ctx, [], stop).state;
      for (const u of reliefs()) seen.add(u.id);
    }
    expect(seen.size).toBeGreaterThan(1);
    expect(vf().air!.standing).toBeDefined();
    // 帰投の命令で持ち場の任務をやめる
    r = resolveTurn(s, [{ unitId: "w-vf", air: { kind: "return" } }], sc.ctx, [], stop);
    expect(r.rejectedOrders).toEqual([]);
    expect(r.state.units.find((u) => u.id === "w-vf")!.air!.standing).toBeUndefined();
  });

  it("区域の哨戒は戦闘機・早期警戒機だけ。攻撃機は弾く", () => {
    const sc = scenario();
    const s = sc.start(1);
    const byId = new Map(s.units.map((u) => [u.id, u]));
    const o = { kind: "patrol" as const, area: { x: 40000, y: 50500 }, radiusM: 15000, mission: "patrol" };
    expect(validateAirOrder(byId.get("w-vb")!, o, byId, sc.ctx, s.intel)).not.toBeNull();
  });

  it("期待挙動:兵装の合わない任務は、積み替えられる隊なら積み替えてから出る。積めない隊は弾く", () => {
    const { sc, s: s0, contact } = withContact();
    let s = s0;
    const byId = new Map(s.units.map((u) => [u.id, u]));
    // 急降下爆撃の隊は魚雷を積めない
    expect(validateAirOrder(byId.get("w-vb")!, { kind: "strike", target: contact, mission: "torpedo" }, byId, sc.ctx, s.intel)).toContain("魚雷を積めません");
    // 雷撃の隊は爆撃の任務で、爆弾に積み替えてから出る
    let r = resolveTurn(s, [{ unitId: "w-vt", air: { kind: "strike", target: contact, mission: "level" } }], sc.ctx, [], stop);
    expect(r.rejectedOrders).toEqual([]);
    s = r.state;
    const vt = () => s.units.find((u) => u.id === "w-vt")!;
    expect(vt().air!.status).toBe("rearming");
    expect(vt().air!.queued?.kind).toBe("strike");
    let launched = false;
    for (let k = 0; k < 4 && !launched; k++) {
      r = resolveTurn(s, [], sc.ctx, [], stop);
      s = r.state;
      launched = r.events.some((e) => e.type === "airLaunched" && e.unitId === "w-vt");
    }
    expect(launched).toBe(true);
    expect(vt().toe).toBe("air_torpedo_group@bomb");
  });

  it("魚雷は低空でしか落とせない(「詳しく」で高空にした雷撃は弾く)", () => {
    const { sc, s, contact } = withContact();
    const byId = new Map(s.units.map((u) => [u.id, u]));
    const vt = byId.get("w-vt")!;
    expect(validateAirOrder(vt, { kind: "strike", target: contact, mission: "torpedo" }, byId, sc.ctx, s.intel)).toBeNull();
    expect(validateAirOrder(vt, { kind: "strike", target: contact, mission: "torpedo", altitude: "high" }, byId, sc.ctx, s.intel)).toContain("低空");
    // 雷撃の目標は艦だけ(知らない任務も弾く)
    expect(validateAirOrder(vt, { kind: "strike", target: contact, mission: "nothing" }, byId, sc.ctx, s.intel)).not.toBeNull();
  });

  it("扇の索敵は開きを線の数で割り、1本ずつ別の向きへ出す", () => {
    const sc = scenario();
    const s = sc.start(1);
    const byId = new Map(s.units.map((u) => [u.id, u]));
    const vs = byId.get("w-vs")!;
    const n = aircraftNow(vs, sc.ctx);
    const o = { kind: "search" as const, point: { x: 70500, y: 50500 }, sector: { arcDeg: 90, lines: 3 }, mission: "sector" };
    expect(validateAirOrder(vs, o, byId, sc.ctx, s.intel)).toBeNull();
    applyAirOrder(vs, o, s.intel, byId, sc.ctx);
    const lines = [...byId.values()].filter((u) => (u.id === "w-vs" || u.air?.detachOf === "w-vs") && u.air?.pending?.kind === "search");
    expect(lines.length).toBe(Math.min(3, n));
    const ys = lines.map((u) => (u.air!.pending as { point: { y: number } }).point.y).sort((a, b) => a - b);
    // 東へ向けた90度の扇:南北に広がる(真ん中の線はまっすぐ東)
    expect(ys[0]!).toBeLessThan(50500 - 20000);
    expect(ys[ys.length - 1]!).toBeGreaterThan(50500 + 20000);
  });

  it("期待挙動:高空の水平爆撃は動く艦に当たりにくく、高さを決めない前の命令は前のまま(倍率1)", () => {
    const sc = scenario();
    const s = sc.start(1);
    const vb = structuredClone(s.units.find((u) => u.id === "w-vb")!) as Unit;
    const ship = structuredClone(s.units.find((u) => u.id === "e-ca1")!) as Unit;
    expect(altitudeOf(vb, sc.ctx)).toBe("medium");
    expect(bombAltitudeMultiplier(vb, ship, sc.ctx)).toBe(1);
    expect(altitudeBand(vb, "antiAirTakenMultiplier", sc.ctx)).toBe(1);
    vb.air!.altitude = "high";
    const stopped = bombAltitudeMultiplier(vb, ship, sc.ctx);
    ship.speedMps = 15;
    const moving = bombAltitudeMultiplier(vb, ship, sc.ctx);
    expect(moving).toBeLessThan(stopped);
    expect(altitudeBand(vb, "antiAirTakenMultiplier", sc.ctx)).toBeLessThan(1);
    vb.air!.altitude = "low";
    expect(altitudeBand(vb, "airCombatTakenMultiplier", sc.ctx)).toBeGreaterThan(1);
    expect(altitudeBand(vb, "radarMultiplier", sc.ctx)).toBeLessThan(1);
  });
});
