import { describe, expect, it } from "vitest";
import { buildScenario, freeAircraft, makeSortie, resolveTurn, Rng, stepFlights, type AirOpsState, type Flight, type HqCommand, type LoadedScenario } from "../src/index.js";
import { loadPacks, loadScenarioJson } from "./helpers.js";

const packs = loadPacks();

/** 左右対称の試験シナリオに、両陣営の航空司令部(戦闘機8・戦闘爆撃機16・爆撃機12)を足す */
function load(): LoadedScenario {
  const file = structuredClone(loadScenarioJson("test-symmetric")) as { packs: { weapons: string | string[]; toe: string | string[] }; sides: { id: string }[]; rules: Record<string, unknown> };
  const arr = (x: string | string[]) => (Array.isArray(x) ? x : [x]);
  file.packs.weapons = [...arr(file.packs.weapons), "air-generic"];
  file.packs.toe = [...arr(file.packs.toe), "air-generic"];
  file.rules.airForces = file.sides.map((s) => ({
    id: `${s.id}-af`,
    side: s.id,
    name: `${s.id} の航空軍団`,
    bases: [{ id: "b1", name: "基地", distanceM: 60000 }],
    squadrons: [
      { id: "fg", name: "戦闘機隊", toe: "gen_air_fighter", base: "b1", aircraft: 8 },
      { id: "fb", name: "戦闘爆撃機隊", toe: "gen_air_fighter_bomber", base: "b1", aircraft: 16 },
      { id: "bb", name: "爆撃機隊", toe: "gen_air_bomber", base: "b1", aircraft: 12 },
    ],
  }));
  const r = buildScenario(file as unknown as Record<string, unknown>, packs);
  if (!r.ok) throw new Error(r.errors.join("\n"));
  return r.value;
}

describe("戦闘機の使い方(ユーザー判断 2026-12。airOps.fighterUse)", () => {
  const sc = load();
  const [a, b] = sc.def.sides.map((x) => x.id) as [string, string];
  const use = (u: string, squadron = "fg", side = a): HqCommand => ({ side, type: "airFighterUse", force: `${side}-af`, squadron, use: u }) as HqCommand;
  const noRecon = { ...sc.ctx, rules: { ...sc.ctx.rules, airOps: { ...sc.ctx.rules.airOps!, armedRecon: undefined } } };

  it("命令:戦闘機の飛行隊だけ使い方を変えられる。ほかの陣営・戦闘機でない飛行隊は弾く", () => {
    const s = sc.start(1);
    const r = resolveTurn(s, [], sc.ctx, [use("patrol"), use("strafe", "fb"), use("escort", "fg", b), { ...use("escort"), side: b } as HqCommand]);
    expect(r.state.airOps![`${a}-af`]!.squadrons.fg!.use).toBe("patrol");
    expect(r.state.airOps![`${b}-af`]!.squadrons.fg!.use).toBe("escort");
    const reasons = r.rejectedHqCommands.map((x) => x.reason);
    expect(reasons).toContain("戦闘機の飛行隊ではありません");
    expect(reasons).toContain("自陣営の航空司令部ではありません");
  });

  it("期待挙動:護衛を厚くすると、大きな攻撃の編隊に機数に合わせた護衛が付く(標準は1編隊)", () => {
    const escortFor = (thick: boolean) => {
      const s = sc.start(1);
      const st = structuredClone(s.airOps![`${a}-af`]!);
      if (thick) st.squadrons.fg!.use = "escort";
      const force = sc.ctx.scenario.airForces.find((f) => f.id === `${a}-af`)!;
      makeSortie(force, st, "support", "bb", 12, s.time + 1800, "req", sc.ctx, { target: { x: 1000, y: 1000 } });
      return st.sorties.filter((x) => x.mission === "escort" && x.escortOf === "req").reduce((n, x) => n + x.aircraft, 0);
    };
    expect(escortFor(false)).toBe(4);
    expect(escortFor(true)).toBe(8);
  });

  it("期待挙動:厚い護衛ほど、迎え撃つ敵の戦闘機の力が攻撃の編隊に向かわず、攻撃の編隊が爆弾を捨てて帰ることが減る", () => {
    const aborts = (escort: number) => {
      let n = 0;
      for (let seed = 1; seed <= 800; seed++) {
        const s = sc.start(1);
        const ops: AirOpsState = structuredClone(s.airOps!);
        const p = { x: sc.ctx.terrain.widthM / 2, y: sc.ctx.terrain.heightM / 2 };
        const base = { pos: { ...p }, entry: { x: 0, y: p.y }, station: { x: p.x + 20000, y: p.y }, phase: "inbound" as const, onStationSec: s.time, offStationSec: s.time + 3600 };
        ops[`${a}-af`]!.flights = [
          { ...base, id: "strike", force: `${a}-af`, side: a, squadron: "bb", toe: "gen_air_bomber", mission: "support", aircraft: 12 },
          ...(escort > 0 ? [{ ...base, id: "esc", force: `${a}-af`, side: a, squadron: "fg", toe: "gen_air_fighter", mission: "escort" as const, aircraft: escort, escortOf: "strike" }] : []),
        ] as Flight[];
        ops[`${b}-af`]!.flights = [{ ...base, station: { ...p }, phase: "station", id: "int", force: `${b}-af`, side: b, squadron: "fg", toe: "gen_air_fighter", mission: "intercept", aircraft: 8 }];
        stepFlights(ops, [], structuredClone(s.intel), s.time, 60, true, noRecon, Rng.fromSeed(seed));
        if (ops[`${a}-af`]!.flights!.find((f) => f.id === "strike")?.aborted) n++;
      }
      return n;
    };
    const none = aborts(0);
    const standard = aborts(4);
    const thick = aborts(12);
    expect(standard).toBeLessThan(none);
    expect(thick).toBeLessThan(standard);
  });

  it("期待挙動:機の質(機種の世代)が高い迎撃の戦闘機ほど、攻撃の編隊に爆弾を捨てさせ、多く落とす", () => {
    const withQuality = (q: number) => ({
      ...noRecon,
      scenario: { ...noRecon.scenario, airForces: noRecon.scenario.airForces.map((f) => (f.side === b ? { ...f, squadrons: f.squadrons.map((x) => (x.id === "fg" ? { ...x, quality: q } : x)) } : f)) },
    });
    const run = (q: number) => {
      const ctx = withQuality(q);
      let aborts = 0;
      let lost = 0;
      for (let seed = 1; seed <= 400; seed++) {
        const s = sc.start(1);
        const ops: AirOpsState = structuredClone(s.airOps!);
        const p = { x: sc.ctx.terrain.widthM / 2, y: sc.ctx.terrain.heightM / 2 };
        const base = { pos: { ...p }, entry: { x: 0, y: p.y }, station: { x: p.x + 20000, y: p.y }, phase: "inbound" as const, onStationSec: s.time, offStationSec: s.time + 3600 };
        ops[`${a}-af`]!.flights = [{ ...base, id: "strike", force: `${a}-af`, side: a, squadron: "bb", toe: "gen_air_bomber", mission: "support", aircraft: 12 }] as Flight[];
        ops[`${b}-af`]!.flights = [{ ...base, station: { ...p }, phase: "station", id: "int", force: `${b}-af`, side: b, squadron: "fg", toe: "gen_air_fighter", mission: "intercept", aircraft: 8 }];
        stepFlights(ops, [], structuredClone(s.intel), s.time, 60, true, ctx, Rng.fromSeed(seed));
        const st = ops[`${a}-af`]!.flights!.find((f) => f.id === "strike");
        if (st?.aborted) aborts++;
        lost += 12 - (st?.aircraft ?? 0);
      }
      return { aborts, lost };
    };
    const plain = run(1);
    const better = run(1.5);
    expect(better.aborts).toBeGreaterThan(plain.aborts);
    expect(better.lost).toBeGreaterThan(plain.lost);
  });

  it("期待挙動:上空を張る飛行隊は、迎撃の分を残して交代で戦場の上に編隊を出し続ける", () => {
    const s = sc.start(1);
    const ops: AirOpsState = structuredClone(s.airOps!);
    ops[`${a}-af`]!.squadrons.fg!.use = "patrol";
    const intel = structuredClone(s.intel);
    let t = s.time;
    const covered: boolean[] = [];
    for (let k = 0; k < 120; k++, t += 60) {
      stepFlights(ops, s.units, intel, t, 60, true, noRecon, Rng.fromSeed(k + 1));
      const st = ops[`${a}-af`]!;
      covered.push((st.flights ?? []).some((f) => f.mission === "patrol" && f.phase === "station"));
      expect(freeAircraft(st, "fg", t) + (st.flights ?? []).filter((f) => f.squadron === "fg").reduce((n, f) => n + f.aircraft, 0)).toBeGreaterThanOrEqual(Math.ceil(8 * sc.ctx.rules.airOps!.fighterUse.patrolReserveShare));
    }
    // 行き(片道)の後は、ほとんどの時間に張っている編隊がいる
    const after = covered.slice(40);
    // (8機のうち迎撃に2機を残すので、交代の切れ目はある)
    expect(after.filter(Boolean).length / after.length).toBeGreaterThan(0.6);
    // 標準の戦闘機は張らない
    const plain: AirOpsState = structuredClone(s.airOps!);
    stepFlights(plain, s.units, structuredClone(s.intel), s.time, 60, true, noRecon, Rng.fromSeed(1));
    expect(plain[`${a}-af`]!.sorties.some((x) => x.mission === "patrol")).toBe(false);
  });

  it("期待挙動:上空を張る編隊は、見えた敵の編隊へ向かう", () => {
    const s = sc.start(1);
    const ops: AirOpsState = structuredClone(s.airOps!);
    const p = { x: sc.ctx.terrain.widthM / 2, y: sc.ctx.terrain.heightM / 2 };
    ops[`${a}-af`]!.flights = [{ id: "pt", force: `${a}-af`, side: a, squadron: "fg", toe: "gen_air_fighter", mission: "patrol", aircraft: 4, pos: { ...p }, entry: { x: 0, y: p.y }, station: { ...p }, phase: "station", onStationSec: s.time, offStationSec: s.time + 3600 }];
    const prey = { x: p.x + 12000, y: p.y };
    ops[`${b}-af`]!.flights = [{ id: "raid", force: `${b}-af`, side: b, squadron: "fb", toe: "gen_air_fighter_bomber", mission: "support", aircraft: 4, pos: { ...prey }, entry: { x: sc.ctx.terrain.widthM, y: p.y }, station: { ...prey }, phase: "station", onStationSec: s.time, offStationSec: s.time + 3600 }];
    stepFlights(ops, [], structuredClone(s.intel), s.time, 60, true, noRecon, Rng.fromSeed(1));
    const pt = ops[`${a}-af`]!.flights!.find((f) => f.id === "pt")!;
    expect(pt.pos.x).toBeGreaterThan(p.x + 1000);
  });

  it("期待挙動:機銃掃射の飛行隊は、半分を迎撃に残して武装偵察に出る(護衛は付かない)。標準の戦闘機は地上を撃たない", () => {
    const s = sc.start(1);
    const ops: AirOpsState = structuredClone(s.airOps!);
    ops[`${a}-af`]!.squadrons.fg!.use = "strafe";
    stepFlights(ops, s.units, structuredClone(s.intel), s.time, 60, true, sc.ctx, Rng.fromSeed(1));
    const st = ops[`${a}-af`]!;
    const strafe = st.sorties.filter((x) => x.mission === "armedRecon" && x.squadron === "fg");
    expect(strafe.length).toBeGreaterThan(0);
    expect(st.sorties.some((x) => x.mission === "escort" && strafe.some((r) => r.id === x.escortOf))).toBe(false);
    expect(freeAircraft(st, "fg", s.time)).toBeGreaterThanOrEqual(Math.ceil(8 * sc.ctx.rules.airOps!.fighterUse.strafeReserveShare));
    const other = ops[`${b}-af`]!;
    expect(other.sorties.some((x) => x.mission === "armedRecon" && x.squadron === "fg")).toBe(false);
  });
});
