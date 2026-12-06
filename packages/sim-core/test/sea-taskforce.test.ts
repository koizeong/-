import { describe, expect, it } from "vitest";
import { applyTaskOrganization, buildScenario, distance, resolveTurn, type GameState, type LoadedScenario, type SeaOrder, type SimContext, type TurnResult } from "../src/index.js";
import { loadPacks, loadScenarioJson } from "./helpers.js";

const packs = loadPacks();
type Formation = { name?: string; side: string; parent?: string; units: string[] };
type File = { units: { id: string; x: number; y: number; facing: number }[]; formations: Record<string, Formation>; rules: Record<string, unknown> };
function load(edit: (f: File) => void = () => {}): LoadedScenario {
  const file = structuredClone(loadScenarioJson("test-naval")) as File;
  file.rules.knownAtStart = [];
  edit(file);
  const r = buildScenario(file as unknown as Record<string, unknown>, packs);
  if (!r.ok) throw new Error(r.errors.join("\n"));
  return r.value;
}
const fixed = (ctx: SimContext, turnSeconds?: number): SimContext => ({ ...ctx, ...(turnSeconds ? { turnSeconds } : {}), rules: { ...ctx.rules, naval: { ...ctx.rules.naval!, turn: undefined } } });
const unit = (s: GameState, id: string) => s.units.find((u) => u.id === id)!;
/** 東の艦隊は止めておく(撃たない) */
const holdEast: SeaOrder[] = [
  { squadron: "e-cvg", speed: "stop", fire: "hold" },
  { squadron: "e-crudiv", speed: "stop", fire: "hold" },
];
function run(s: GameState, ctx: SimContext, orders: SeaOrder[], turns = 1): { state: GameState; results: TurnResult[] } {
  const results: TurnResult[] = [];
  let st = s;
  for (let i = 0; i < turns; i++) {
    const r = resolveTurn(st, [], ctx, [], i === 0 ? [...holdEast, ...orders] : holdEast);
    results.push(r);
    st = r.state;
  }
  return { state: st, results };
}

describe("任務部隊", () => {
  it("2つ以上の戦隊を隷下に持つ上級部隊が任務部隊になり、配備を命じるまで持ち場はない", () => {
    const sc = load();
    const s = sc.start(1);
    expect(Object.keys(s.taskForces ?? {})).toEqual(["e-tf", "w-tf"]);
    expect(s.taskForces!["w-tf"]!.members).toEqual({});
  });

  it("期待挙動:単縦の戦列を命じると、隷下の戦隊が基準の戦隊の後ろにつながる", () => {
    const sc = load();
    const ctx = fixed(sc.ctx);
    const { state } = run(sc.start(1), ctx, [{ squadron: "w-tf", disposition: "battle_line", guide: "w-crudiv", course: 0, speed: "slow" }], 4);
    expect(state.squadrons!["w-cvg"]!.follow).toBe("w-crudiv");
    // 空母の群の先頭は、巡洋艦の戦隊の最後の艦の後ろ数 km に追いついている(始めは 6km 以上離れていた)
    const tail = unit(state, "w-dd8");
    expect(distance(unit(state, "w-cv").pos, tail.pos)).toBeLessThan(4000);
  });

  it("期待挙動:警戒航行序列を命じると、隷下の戦隊が基準の戦隊からの持ち場(空母は後ろ 3km)につき、同じ針路で進む", () => {
    const sc = load();
    const ctx = fixed(sc.ctx);
    const { state } = run(sc.start(1), ctx, [{ squadron: "w-tf", disposition: "cruising", guide: "w-crudiv", course: 90, speed: "cruise" }], 4);
    const tf = state.taskForces!["w-tf"]!;
    expect(tf.members["w-cvg"]?.role).toBe("carrier");
    const ca = unit(state, "w-ca1");
    // 持ち場:針路 90° から見て真後ろ 3km
    const spot = { x: ca.pos.x - 3000, y: ca.pos.y };
    expect(distance(unit(state, "w-cv").pos, spot)).toBeLessThan(1500);
    expect(Math.abs(unit(state, "w-cv").facing - 90)).toBeLessThan(20);
  });

  it("期待挙動:配備の信号は旗旒なら3分かかり、届くまで隷下は前のまま。艦隊無線ならすぐ届く", () => {
    const flag = load();
    const ctx = fixed(flag.ctx, 120);
    const r1 = run(flag.start(1), ctx, [{ squadron: "w-tf", disposition: "cruising" }]).state;
    expect(r1.taskForces!["w-tf"]!.members).toEqual({});
    const r2 = run(r1, ctx, []).state;
    // 基準の戦隊を書かなければ、隷下の最初の戦隊(空母の群)が基準になる
    expect(Object.keys(r2.taskForces!["w-tf"]!.members)).toEqual(["w-crudiv"]);
    const radio = load((f) => {
      f.rules.navalSignals = { w: { radio: true } };
    });
    const r3 = run(radio.start(1), fixed(radio.ctx, 120), [{ squadron: "w-tf", disposition: "cruising" }]).state;
    expect(Object.keys(r3.taskForces!["w-tf"]!.members)).toEqual(["w-crudiv"]);
  });

  it("期待挙動:寄り合いの艦隊は夜の信号がいちばん遅い(旗旒3分 × 夜2 × 寄り合い3)", async () => {
    const { signalDelaySec } = await import("../src/index.js");
    const sc = load((f) => {
      f.rules.navalSignals = { w: { mixed: true }, e: { radio: true } };
    });
    expect(signalDelaySec("w", true, sc.ctx)).toBe(1080);
    expect(signalDelaySec("e", false, sc.ctx)).toBe(30);
  });

  it("期待挙動:持ち場の戦隊に個別に針路を命じると持ち場を外れ、join で戻る", () => {
    const sc = load((f) => {
      f.rules.navalSignals = { w: { radio: true } };
    });
    const ctx = fixed(sc.ctx);
    let { state } = run(sc.start(1), ctx, [{ squadron: "w-tf", disposition: "cruising", guide: "w-crudiv" }]);
    expect(state.squadrons!["w-cvg"]!.station).toBeDefined();
    state = run(state, ctx, [{ squadron: "w-cvg", course: 180 }]).state;
    expect(state.taskForces!["w-tf"]!.members["w-cvg"]).toBeUndefined();
    expect(state.squadrons!["w-cvg"]!.station).toBeUndefined();
    state = run(state, ctx, [{ squadron: "w-tf", join: ["w-cvg"] }]).state;
    expect(state.taskForces!["w-tf"]!.members["w-cvg"]).toBeDefined();
  });

  it("任務部隊への命令の誤りは弾く(隷下でない基準の戦隊・ない配備・ない役割)", () => {
    const sc = load();
    const ctx = fixed(sc.ctx);
    const r = resolveTurn(sc.start(1), [], ctx, [], [
      { squadron: "w-tf", guide: "e-crudiv" },
      { squadron: "w-tf", disposition: "nope" },
      { squadron: "w-tf", roles: { "w-cvg": "nope" } },
    ]);
    expect(r.rejectedSeaOrders?.length).toBe(3);
  });

  it("期待挙動:水雷戦隊の役割の戦隊は、敵の艦が見えると持ち場を離れて雷撃し、撃ち終えると持ち場へ戻る", () => {
    // 巡洋艦の戦隊の駆逐艦を水雷戦隊に分け、東の巡洋艦の戦隊を 25km 東に置く
    const sc = load((f) => {
      f.formations["w-crudiv"]!.units = ["w-ca1", "w-ca2"];
      f.formations["w-desron"] = { name: "水雷戦隊", side: "w", parent: "w-tf", units: ["w-dd5", "w-dd6", "w-dd7", "w-dd8"] };
      for (const u of f.units) if (/^e-(ca|dd[5-8])/.test(u.id)) u.x -= 94000;
      f.rules.navalSignals = { w: { radio: true } };
    });
    const ctx = fixed(sc.ctx);
    const { results } = run(sc.start(1), ctx, [{ squadron: "w-tf", disposition: "night_battle", guide: "w-crudiv", course: 90, speed: "battle", fire: "hold" }], 6);
    const events = results.flatMap((r) => r.events);
    const sortie = events.find((e) => e.type === "tfSortie");
    expect(sortie && "squadron" in sortie ? sortie.squadron : undefined).toBe("w-desron");
    // 突撃の後に、水雷戦隊の駆逐艦が魚雷を撃った
    const desron = new Set(["w-dd5", "w-dd6", "w-dd7", "w-dd8"]);
    expect(events.some((e) => e.type === "torpedoLaunched" && desron.has(e.unitId) && e.t >= sortie!.t)).toBe(true);
    expect(events.some((e) => e.type === "tfReturn")).toBe(true);
  });

  it("期待挙動:持ち場より大きく前に出た隷下の戦隊も、止まらずに持ち場へ寄る(前は速さ0で動けなくなった)", () => {
    const sc = load((f) => {
      f.rules.navalSignals = { w: { radio: true } };
      // 巡洋艦の戦隊を、北へ進む任務部隊の 30km 先に置く
      for (const u of f.units) if (/^w-(ca|dd[5-8])/.test(u.id)) u.y += 30000;
    });
    const ctx = fixed(sc.ctx);
    const s = sc.start(1);
    const p0 = unit(s, "w-ca1").pos;
    const { state } = run(s, ctx, [{ squadron: "w-tf", disposition: "cruising", guide: "w-cvg", course: 0, speed: "slow" }], 2);
    expect(state.taskForces!["w-tf"]!.members["w-crudiv"]).toBeDefined();
    expect(distance(unit(state, "w-ca1").pos, p0)).toBeGreaterThan(8000);
  });

  it("期待挙動:任務部隊の隷下から肉薄雷撃に出た戦隊は、撃って反転し、組み直したら持ち場に戻る", () => {
    const sc = load((f) => {
      f.rules.navalSignals = { w: { radio: true } };
      for (const u of f.units) if (/^e-(ca|dd[5-8])/.test(u.id)) u.x -= 105000;
      f.rules.knownAtStart = f.units.filter((u) => /^(w|e)-(ca|dd[5-8])/.test(u.id)).map((u) => ({ side: u.id.startsWith("w") ? "e" : "w", unitId: u.id }));
    });
    const base = fixed(sc.ctx);
    const ctx = { ...base, rules: { ...base.rules, naval: { ...base.rules.naval!, straggleSpeedRatio: 0 } } };
    const s = run(sc.start(1), ctx, [{ squadron: "w-tf", disposition: "cruising", guide: "w-cvg", course: 90, speed: "slow", fire: "hold" }]).state;
    expect(s.taskForces!["w-tf"]!.members["w-crudiv"]).toBeDefined();
    const target = s.intel["w"]!.entries["e-ca1"]!.contactId;
    const { state, results } = run(s, ctx, [{ squadron: "w-crudiv", torpedoes: "close", speed: "flank", engage: { target, band: "close" } }], 6);
    const events = results.flatMap((r) => r.events);
    expect(events.some((e) => e.type === "torpedoLaunched" && e.unitId.startsWith("w-"))).toBe(true);
    expect(events.some((e) => e.type === "tfReturn" && "squadron" in e && e.squadron === "w-crudiv")).toBe(true);
    expect(state.taskForces!["w-tf"]!.members["w-crudiv"]).toBeDefined();
  });

  describe("編成(出撃前)と、戦闘中の分離・合同", () => {
    /** 巡洋艦の戦隊・水雷戦隊・空母の群の3つの戦隊の任務部隊(艦隊無線) */
    function three(edit: (f: File) => void = () => {}) {
      return load((f) => {
        f.formations["w-crudiv"]!.units = ["w-ca1", "w-ca2"];
        f.formations["w-desron"] = { name: "水雷戦隊", side: "w", parent: "w-tf", units: ["w-dd5", "w-dd6", "w-dd7", "w-dd8"] };
        f.rules.navalSignals = { w: { radio: true } };
        edit(f);
      });
    }

    it("出撃前の編成:書いた顔ぶれで任務部隊を組み直し、書かなかった戦隊は独立。解いた任務部隊は次のターンに作り直されない", () => {
      const sc = three();
      const s0 = sc.start(1);
      const byId = new Map(s0.units.map((u) => [u.id, u] as const));
      const tfs = structuredClone(s0.taskForces!);
      expect(applyTaskOrganization(tfs, "w", { taskForces: [{ squadrons: ["w-crudiv", "w-desron"] }] }, s0.squadrons!, byId, sc.ctx)).toEqual([]);
      expect(Object.keys(tfs).filter((k) => tfs[k]!.side === "w")).toEqual(["w-tf~1"]);
      expect(tfs["w-tf~1"]!.squadrons).toEqual(["w-crudiv", "w-desron"]);
      const s1 = resolveTurn({ ...s0, taskForces: tfs }, [], fixed(sc.ctx), [], holdEast).state;
      expect(s1.taskForces!["w-tf"]).toBeUndefined();
      expect(s1.taskForces!["w-tf~1"]).toBeDefined();
      // 誤り:他陣営の戦隊・2つの任務部隊に入る戦隊
      expect(applyTaskOrganization(structuredClone(s0.taskForces!), "w", { taskForces: [{ squadrons: ["e-crudiv", "w-cvg"] }, { squadrons: ["w-cvg", "w-desron"] }] }, s0.squadrons!, byId, sc.ctx).length).toBe(2);
    });

    it("期待挙動:分離を命じると、信号の後に外した戦隊が新しい任務部隊になり、残りが1つになったもとの任務部隊は解ける", () => {
      const sc = three();
      const ctx = fixed(sc.ctx);
      const { state, results } = run(sc.start(1), ctx, [{ squadron: "w-tf", separate: ["w-crudiv", "w-desron"] }]);
      expect(state.taskForces!["w-tf"]).toBeUndefined();
      expect(state.taskForces!["w-tf~1"]?.squadrons).toEqual(["w-crudiv", "w-desron"]);
      expect(state.taskForces!["w-tf~1"]?.origin).toBe("w-tf");
      expect(results[0]!.events.some((e) => e.type === "tfSeparated")).toBe(true);
      // 全部の分離は弾く
      const r = resolveTurn(state, [], ctx, [], [{ squadron: "w-tf~1", separate: ["w-crudiv", "w-desron"] }]);
      expect(r.rejectedSeaOrders?.length).toBe(1);
    });

    it("期待挙動:合同は基準の戦隊どうしが近ければ加わり、遠ければ取りやめになる", () => {
      // 空母の群を巡洋艦の戦隊の 4km 後ろへ寄せる
      const near = three((f) => {
        for (const u of f.units) if (/^w-(cv|dd[1-4])$/.test(u.id)) u.x += 6000;
      });
      const ctx = fixed(near.ctx);
      let st = run(near.start(1), ctx, [{ squadron: "w-tf", separate: ["w-cvg"] }]).state;
      // 1つだけの分離は、任務部隊にならず独立の戦隊になる
      expect(Object.values(st.taskForces!).some((t) => t.squadrons.includes("w-cvg"))).toBe(false);
      const r = run(st, ctx, [{ squadron: "w-cvg", mergeInto: "w-tf" }]);
      st = r.state;
      expect(st.taskForces!["w-tf"]!.squadrons).toContain("w-cvg");
      expect(r.results[0]!.events.some((e) => e.type === "tfMerged")).toBe(true);
      // 遠い:空母の群を 40km 南へ
      const far = three((f) => {
        for (const u of f.units) if (/^w-(cv|dd[1-4])$/.test(u.id)) u.y -= 40000;
      });
      let sf = run(far.start(1), fixed(far.ctx), [{ squadron: "w-tf", separate: ["w-cvg"] }]).state;
      const rf = run(sf, fixed(far.ctx), [{ squadron: "w-cvg", mergeInto: "w-tf" }]);
      sf = rf.state;
      expect(sf.taskForces!["w-tf"]!.squadrons).not.toContain("w-cvg");
      expect(rf.results[0]!.events.some((e) => e.type === "tfMergeFailed")).toBe(true);
    });

    it("期待挙動:配備のない任務部隊に合同すると、加わった戦隊の前の命令は消えて陣形を組み直す", () => {
      const near = three((f) => {
        for (const u of f.units) if (/^w-(cv|dd[1-4])$/.test(u.id)) u.x += 6000;
      });
      const ctx = fixed(near.ctx);
      let st = run(near.start(1), ctx, [{ squadron: "w-tf", separate: ["w-cvg"] }]).state;
      // 独立した空母の群に向かう点を命じておく(前の命令)
      st = run(st, ctx, [{ squadron: "w-cvg", toward: { x: 40000, y: 46000 } }]).state;
      expect(st.squadrons!["w-cvg"]!.toward).toBeDefined();
      // 配備を解いてから合同する
      st = run(st, ctx, [{ squadron: "w-tf", disposition: null }]).state;
      expect(st.taskForces!["w-tf"]!.disposition).toBeFalsy();
      st = run(st, ctx, [{ squadron: "w-cvg", mergeInto: "w-tf" }]).state;
      const tf = st.taskForces!["w-tf"]!;
      expect(tf.squadrons).toContain("w-cvg");
      expect(tf.disposition).toBeTruthy();
      const cvg = st.squadrons!["w-cvg"]!;
      expect(cvg.toward).toBeUndefined();
      expect(cvg.route).toBeUndefined();
      expect(!!cvg.station || !!cvg.follow || tf.guide === "w-cvg").toBe(true);
    });
  });
});
