import { describe, expect, it } from "vitest";
import { buildScenario, resolveTurn, type GameState, type SeaOrder, type TurnResult } from "../src/index.js";
import { validateAirOrder, type AirOrder } from "../src/air-groups.js";
import { distance, type Vec2 } from "../src/geometry.js";
import { loadPacks, loadScenarioJson } from "./helpers.js";

const packs = loadPacks();

function scenario() {
  const sc = buildScenario(loadScenarioJson("test-naval"), packs);
  if (!sc.ok) throw new Error(sc.errors.join("\n"));
  return sc.value;
}
const stop: SeaOrder[] = ["w-cvg", "w-crudiv", "e-cvg", "e-crudiv"].map((q) => ({ squadron: q, speed: "stop" }));

/** 敵の重巡を西の空母の近くへ寄せて見つけさせ、それから at へ動かして、その位置を知らせる。near はそばに置く艦(見つけさせてから同じように動かす) */
function withContact(at: Vec2 = { x: 100000, y: 50500 }, near: string[] = []): { sc: ReturnType<typeof scenario>; s: GameState; contact: string } {
  const sc = scenario();
  let s = sc.start(1);
  const ca = s.units.find((u) => u.id === "e-ca1")!;
  ca.pos = { x: 40000, y: 50500 };
  for (const id of near) s.units.find((u) => u.id === id)!.pos = { x: 42000, y: 52000 };
  s = resolveTurn(s, [], sc.ctx, [], stop).state;
  const contact = s.intel.w!.entries["e-ca1"]!.contactId;
  s.units.find((u) => u.id === "e-ca1")!.pos = { ...at };
  // 偵察の報告で、動かした位置を知ったことにする
  s.intel.w!.entries["e-ca1"]!.lastSeenPos = { ...at };
  for (const id of near) s.units.find((u) => u.id === id)!.pos = { x: at.x + 3000, y: at.y + 2000 };
  return { sc, s, contact };
}

const pkg = (contact: string, extra: Partial<Extract<AirOrder, { kind: "package" }>> = {}): AirOrder => ({
  kind: "package",
  target: contact,
  members: [{ id: "w-vt" }, { id: "w-vb" }, { id: "w-vf" }],
  ...extra,
});

/** ターンを回し、隊ごとの位置(刻みごと)を集める */
function run(sc: ReturnType<typeof scenario>, s0: GameState, first: TurnResult, turns: number) {
  let r = first;
  let s = s0;
  const events: TurnResult["events"] = [...r.events];
  const snaps: GameState[] = [r.state];
  for (let k = 1; k < turns; k++) {
    s = r.state;
    r = resolveTurn(s, [], sc.ctx, [], stop);
    events.push(...r.events);
    snaps.push(r.state);
  }
  return { events, snaps, last: r.state };
}

describe("攻撃隊 PKG1(docs/air-missions.md の15。ユーザー判断 2026-12)", () => {
  it("攻撃隊の命令を受け、隊ごとに役割の任務がつく(雷撃・急降下爆撃・護衛)", () => {
    const { sc, s, contact } = withContact();
    const r = resolveTurn(s, [{ unitId: "w-vt", air: pkg(contact) }], sc.ctx, [], stop);
    expect(r.rejectedOrders).toEqual([]);
    const u = (id: string) => r.state.units.find((x) => x.id === id)!;
    const ids = new Set(["w-vt", "w-vb", "w-vf"].map((id) => u(id).air!.pkg?.id));
    expect(ids.size).toBe(1);
    expect([...ids][0]).toBeDefined();
    expect(u("w-vt").air!.mission).toBe("torpedo");
    expect(u("w-vb").air!.mission).toBe("dive");
    expect(u("w-vf").air!.mission).toBe("escort");
  });

  it("確かめ:命令を受けた隊を入れない・索敵機・経由点の多すぎは弾く", () => {
    const { sc, s, contact } = withContact();
    const m = new Map(s.units.map((x) => [x.id, x]));
    const vt = m.get("w-vt")!;
    expect(validateAirOrder(vt, { kind: "package", target: contact, members: [{ id: "w-vb" }] }, m, sc.ctx, s.intel)).toMatch(/入れて/);
    expect(validateAirOrder(vt, { kind: "package", target: contact, members: [{ id: "w-vt" }, { id: "w-vs" }] }, m, sc.ctx, s.intel)).toMatch(/攻撃機と戦闘機/);
    const many = Array.from({ length: 11 }, (_, i) => ({ x: 20000 + i * 1000, y: 50000 }));
    expect(validateAirOrder(vt, pkg(contact, { route: many }), m, sc.ctx, s.intel)).toMatch(/経由点/);
    expect(validateAirOrder(vt, pkg(contact), m, sc.ctx, s.intel)).toBeNull();
  });

  it("期待挙動:攻撃隊は母艦の上でそろってから1つの編隊で進み、そろって攻撃に入る", () => {
    const { sc, s, contact } = withContact({ x: 100000, y: 50500 });
    const first = resolveTurn(s, [{ unitId: "w-vt", air: pkg(contact) }], sc.ctx, [], stop);
    const { events, snaps } = run(sc, s, first, 6);
    const dep = events.find((e) => e.type === "airPackageDeparted");
    expect(dep).toBeDefined();
    expect(dep && "groups" in dep ? dep.groups : 0).toBe(3);
    // 出てから分かれるまで、隊どうしは近くにいる
    let spread = 0;
    for (const st of snaps) {
      const g = st.units.filter((x) => ["w-vt", "w-vb", "w-vf"].includes(x.id) && x.air?.status === "outbound" && x.air.pkg?.departed && !x.air.pkg.split);
      for (const p of g) for (const q of g) spread = Math.max(spread, distance(p.pos, q.pos));
    }
    expect(spread).toBeLessThan(3000);
  });

  it("期待挙動:経由点を指せば、編隊はそこを通ってから目標へ向かう", () => {
    const via = { x: 50000, y: 90000 };
    const closest = (route?: Vec2[]) => {
      const { sc, s, contact } = withContact({ x: 100000, y: 50500 });
      const first = resolveTurn(s, [{ unitId: "w-vt", air: pkg(contact, route ? { route } : {}) }], sc.ctx, [], stop);
      let best = Infinity;
      let r = first;
      for (let k = 0; k < 6; k++) {
        const vt = r.state.units.find((x) => x.id === "w-vt")!;
        best = Math.min(best, distance(vt.pos, via));
        // 経由点を通ったか(札の leg)
        if ((vt.air?.pkg?.leg ?? 0) >= 1) best = 0;
        r = resolveTurn(r.state, [], sc.ctx, [], stop);
      }
      return best;
    };
    expect(closest([via])).toBe(0);
    expect(closest()).toBeGreaterThan(20000);
  });

  it("期待挙動:積み替え中で集合に間に合わない隊は置いていき、後から1隊で追う", () => {
    const { sc, s: s0, contact } = withContact({ x: 100000, y: 50500 });
    const s = structuredClone(s0);
    // 雷撃の隊は爆装に積み替え中(急降下爆撃に出す=積み替えてから出る)
    const first = resolveTurn(s, [{ unitId: "w-vt", air: pkg(contact, { members: [{ id: "w-vt", mission: "level" }, { id: "w-vb" }, { id: "w-vf" }] }) }], sc.ctx, [], stop);
    expect(first.rejectedOrders).toEqual([]);
    const { events, last } = run(sc, s, first, 9);
    const dep = events.find((e) => e.type === "airPackageDeparted");
    expect(dep && "groups" in dep ? dep.groups : 0).toBe(2);
    const late = events.some((e) => e.type === "airLaunched" && e.unitId === "w-vt");
    expect(late).toBe(true);
    void last;
  });

  it("期待挙動:交戦規定「いちばん大きな艦」は、分かれるときに見えている大きな艦へ選び直す", () => {
    const target = (targets: "primary" | "largest") => {
      const { sc, s, contact } = withContact({ x: 60000, y: 50500 }, ["e-cv"]);
      // 小さな駆逐艦を主目標に:駆逐艦も見つけさせる
      const dd = s.intel.w!.entries["e-cv"];
      expect(dd).toBeDefined();
      const first = resolveTurn(s, [{ unitId: "w-vb", air: { kind: "package", target: contact, members: [{ id: "w-vb" }], roe: { targets } } }], sc.ctx, [], stop);
      expect(first.rejectedOrders).toEqual([]);
      const { events } = run(sc, s, first, 6);
      const began = events.find((e) => e.type === "airStrikeBegan" && e.unitId === "w-vb");
      return began && "targetId" in began ? began.targetId : undefined;
    };
    expect(target("primary")).toBe("e-ca1");
    expect(target("largest")).toBe("e-cv");
  });

  it("期待挙動:交戦規定「半数を失ったら引き返す」の攻撃隊は、進撃中に大きく減ると引き返す", () => {
    const { sc, s, contact } = withContact({ x: 120000, y: 50500 });
    let r = resolveTurn(s, [{ unitId: "w-vt", air: pkg(contact, { roe: { abort: "half" } }) }], sc.ctx, [], stop);
    for (let k = 0; k < 4 && !r.state.units.some((x) => x.air?.pkg?.departed); k++) r = resolveTurn(r.state, [], sc.ctx, [], stop);
    const st = structuredClone(r.state);
    for (const x of st.units) if (x.id === "w-vt" || x.id === "w-vb" || x.id === "w-vf") x.strength = 0.3;
    const r2 = resolveTurn(st, [], sc.ctx, [], stop);
    expect(r2.events.some((e) => e.type === "airPackageAborted")).toBe(true);
    expect(["returning", "rearming"]).toContain(r2.state.units.find((x) => x.id === "w-vf")!.air!.status);
    expect(r2.events.some((e) => e.type === "airStrikeBegan")).toBe(false);
  });
  it("期待挙動:前方掃討の戦闘機は、編隊より前に出る(sweepLeadM まで)", () => {
    const lead = (fighters: "escort" | "sweep") => {
      const { sc, s, contact } = withContact({ x: 150000, y: 50500 });
      const first = resolveTurn(s, [{ unitId: "w-vt", air: pkg(contact, { roe: { fighters } }) }], sc.ctx, [], stop);
      const { snaps } = run(sc, s, first, 4);
      let best = -Infinity;
      for (const st of snaps) {
        const vf = st.units.find((x) => x.id === "w-vf")!;
        const vt = st.units.find((x) => x.id === "w-vt")!;
        if (vf.air?.pkg?.departed && !vf.air.pkg.split && vt.air?.pkg?.departed && !vt.air.pkg.split) best = Math.max(best, vf.pos.x - vt.pos.x);
      }
      return best;
    };
    expect(lead("escort")).toBeLessThan(1000);
    const sw = lead("sweep");
    expect(sw).toBeGreaterThan(5000);
    expect(sw).toBeLessThanOrEqual(20000 + 500);
  });

  it("期待挙動:離れた基地の隊も攻撃隊に入れられ、集合せずに目標の手前で本隊を待って一緒に分かれる(協同攻撃を攻撃隊へ。ユーザー判断 2026-12)", () => {
    const { sc, s, contact } = withContact({ x: 100000, y: 50500 });
    // 艦爆を、空母から 60km 離れた陸の飛行場の隊にする
    const vb = s.units.find((x) => x.id === "w-vb")!;
    const cv = s.units.find((x) => x.id === vb.air!.baseId)!;
    delete vb.air!.baseId;
    vb.air!.basePos = { x: cv.pos.x + 20000, y: cv.pos.y - 60000 };
    vb.pos = { ...vb.air!.basePos };
    const m = new Map(s.units.map((x) => [x.id, x]));
    expect(validateAirOrder(m.get("w-vt")!, pkg(contact), m, sc.ctx, s.intel)).toBeNull();
    const first = resolveTurn(s, [{ unitId: "w-vt", air: pkg(contact) }], sc.ctx, [], stop);
    expect(first.rejectedOrders).toEqual([]);
    expect(first.state.units.find((x) => x.id === "w-vb")!.air!.pkg?.remote).toBe(true);
    expect(first.state.units.find((x) => x.id === "w-vt")!.air!.pkg?.remote).toBeUndefined();
    const { events, snaps } = run(sc, s, first, 8);
    // 本隊の集合は艦爆を待たない(2隊で出る)
    const dep = events.find((e) => e.type === "airPackageDeparted");
    expect(dep && "groups" in dep ? dep.groups : 0).toBe(2);
    // 艦爆が分かれたのは、雷撃隊が分かれたのと同じか後(本隊を待った)
    const splitTurn = (id: string) => snaps.findIndex((st) => st.units.find((x) => x.id === id)?.air?.pkg?.split || st.units.find((x) => x.id === id)?.air?.status === "attacking");
    const tVb = splitTurn("w-vb");
    const tVt = splitTurn("w-vt");
    expect(tVt).toBeGreaterThanOrEqual(0);
    expect(tVb).toBeGreaterThanOrEqual(tVt);
  });
});
