import { describe, expect, it } from "vitest";
import { createUnit, newGameState, patrolFailChance, patrolRangeOf, resolveTurn, viewForSide, type HqCommand, type NewUnit, type SimContext } from "../src/index.js";
import { ger, inf, rules, unitOf, wideCtx } from "./helpers.js";

const PR = rules.patrol;
const patrol = (unitId: string, target: { x: number; y: number }): HqCommand => ({ side: "us", type: "patrol", unitId, target });
const game = (seed: number, ...units: NewUnit[]) => newGameState(units.map(createUnit), seed);
/** 偵察の兵科(無線で報告するので、そのターンのうちに結果が出る) */
const scout = (id: string, x: number, y: number) => inf(id, x, y, { branch: "recon", formation: "deployed" });
const withPatrol = (p: Partial<typeof PR>): SimContext => ({ ...wideCtx, rules: { ...wideCtx.rules, patrol: { ...wideCtx.rules.patrol, ...p } } });
const noMisreport = withPatrol({ misreport: undefined });

describe("斥候", () => {
  it("進出距離は出す部隊で変わる:戦う部隊(車両でも斥候は徒歩)は近く、車両の偵察部隊は遠く", () => {
    // 試験の歩兵の編制表は車両を持つ(燃料を使う)
    const s = game(1, inf("a", 1000, 1000), scout("r", 1000, 2000));
    expect(PR.rangeM).toBeDefined();
    expect(patrolRangeOf(unitOf(s, "a"), wideCtx)).toBe(PR.rangeM!.foot);
    expect(patrolRangeOf(unitOf(s, "r"), wideCtx)).toBe(PR.rangeM!.vehicle);
    expect(PR.rangeM!.vehicle).toBeGreaterThan(PR.rangeM!.recon);
    expect(PR.rangeM!.recon).toBeGreaterThan(PR.rangeM!.foot);
  });

  it("偵察の部隊の斥候は、行って見た時刻に無線で報告する(探る範囲の敵を兵種まで見つけ、写真として残る)", () => {
    // 森(5000〜6000m 四方)の中の敵は、地上からは近くまで行かないと見えない
    let found = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const s = game(seed, scout("a", 3500, 5500), ger("g", 5500, 5500, { formation: "deployed" }));
      const r = resolveTurn(s, [], noMisreport, [patrol("a", { x: 5500, y: 5500 })]);
      const ev = r.hqEvents.find((e) => e.type === "patrol")!;
      expect(ev).toBeDefined();
      // 2km × 1kmあたりの分(車両) + 見て回る時間
      expect(ev.t - s.time).toBeGreaterThanOrEqual(2 * PR.vehicleMinutesPerKm! * 60 + (PR.lookMinutes ?? 0) * 60 - wideCtx.stepSeconds);
      if (viewForSide(r.state, "us").contacts.some((c) => c.branch === "infantry")) found++;
    }
    expect(found).toBeGreaterThan(5);
  });

  it("期待挙動:無線のない徒歩の斥候は帰ってくるまで報告が届かず、そのターンに戻らなければ次のターンに届く", () => {
    let delivered = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const s = game(seed, inf("a", 3500, 5500, { formation: "deployed" }), ger("g", 5300, 5500, { formation: "deployed" }));
      const r1 = resolveTurn(s, [], noMisreport, [patrol("a", { x: 5500, y: 5500 })]);
      // 行き 30分 + 見る 10分 + 帰り 30分 = 70分。1ターン30分なので3ターン目に届く
      expect(r1.hqEvents.some((e) => e.type === "patrol")).toBe(false);
      expect(r1.state.patrols).toHaveLength(1);
      expect(viewForSide(r1.state, "us", noMisreport).patrolsOut).toHaveLength(1);
      let st = r1.state;
      let ev: ReturnType<typeof resolveTurn>["hqEvents"][number] | undefined;
      for (let k = 0; k < 2 && !ev; k++) {
        const r = resolveTurn(st, [], noMisreport, []);
        ev = r.hqEvents.find((e) => e.type === "patrol");
        st = r.state;
        if (k === 0) expect(ev).toBeUndefined();
      }
      expect(ev).toBeDefined();
      if (ev?.type === "patrol") {
        expect(ev.observedAt).toBeLessThan(ev.t);
        if (ev.found > 0) delivered++;
      }
      const r2 = { state: st };
      expect(r2.state.patrols ?? []).toHaveLength(0);
    }
    expect(delivered).toBeGreaterThan(2);
  });

  it("偵察部隊から出すと見つけやすい", () => {
    const count = (branch: string) => {
      let n = 0;
      for (let seed = 1; seed <= 40; seed++) {
        const s = game(seed, inf("a", 3500, 5500, { branch, formation: "deployed" }), ger("g", 5300, 5500, { formation: "deployed" }));
        let st = s;
        for (let k = 0; k < 3; k++) {
          const r = resolveTurn(st, [], noMisreport, k === 0 ? [patrol("a", { x: 5500, y: 5500 })] : []);
          for (const e of r.hqEvents) if (e.type === "patrol") n += e.found;
          st = r.state;
        }
      }
      return n;
    };
    expect(count("recon")).toBeGreaterThan(count("infantry"));
  });

  it("範囲に敵がいると斥候が見つかることがあり、出した部隊が小さな損害を受け、敵に位置を知られる", () => {
    let caught = 0;
    for (let seed = 1; seed <= 30; seed++) {
      // 敵 g は森の奥にいて、地上からは a が見えない(森の木にさえぎられる)
      const s = game(seed, scout("a", 3500, 5500), ger("g", 5500, 5500, { formation: "deployed" }));
      const r = resolveTurn(s, [], noMisreport, [patrol("a", { x: 5500, y: 5500 })]);
      const ev = r.hqEvents.find((e) => e.type === "patrol")!;
      if (!ev.caught) {
        expect(viewForSide(r.state, "de").contacts).toEqual([]);
        continue;
      }
      caught++;
      expect(unitOf(r.state, "a").strength).toBeCloseTo(1 - PR.caughtStrengthLoss);
      expect(viewForSide(r.state, "de").contacts.length).toBeGreaterThan(0);
    }
    expect(caught).toBeGreaterThan(3);
    expect(caught).toBeLessThan(30);
  });

  it("要請できない:部隊と同じ地点(方向が決まらない)・同じ部隊から2回・潰走中の部隊", () => {
    const s = game(1, inf("a", 1000, 1000), inf("b", 2000, 1000));
    expect(resolveTurn(s, [], wideCtx, [patrol("a", { x: 1000, y: 1000 })]).rejectedHqCommands[0]?.reason).toContain("方向");
    expect(resolveTurn(s, [], wideCtx, [patrol("a", { x: 2000, y: 2000 }), patrol("a", { x: 2500, y: 2000 })]).rejectedHqCommands).toHaveLength(1);
    s.units.find((u) => u.id === "b")!.routed = true;
    expect(resolveTurn(s, [], wideCtx, [patrol("b", { x: 2500, y: 2000 })]).rejectedHqCommands[0]?.reason).toContain("潰走中");
  });

  it("陣営ごとに1日の回数が決まっていて、使うと減る(使い切ると要請できない)", () => {
    const units = Array.from({ length: PR.perDay + 1 }, (_, i) => inf(`u${i}`, 1000 + i * 100, 1000));
    const s = game(1, ...units);
    const r = resolveTurn(s, [], wideCtx, units.map((u) => patrol(u.id, { x: u.pos.x, y: 2000 })));
    expect(r.rejectedHqCommands).toHaveLength(1);
    expect(r.rejectedHqCommands[0]!.reason).toContain("使い切って");
    expect(r.state.patrolsLeft.us).toBe(0);
    expect(viewForSide(r.state, "us").patrolsLeft).toBe(0);
  });

  it("期待挙動:探る範囲は、出した部隊を要に選んだ地点の方向へ、選んだ地点まで(進出距離まで)の扇形", () => {
    const run = (target: { x: number; y: number }, enemyAt: { x: number; y: number }) => {
      let n = 0;
      for (let seed = 1; seed <= 20; seed++) {
        const s = game(seed, scout("a", 1000, 2000), ger("g", enemyAt.x, enemyAt.y, { formation: "deployed" }));
        n += resolveTurn(s, [], noMisreport, [patrol("a", target)]).hqEvents.find((e) => e.type === "patrol")?.found ?? 0;
      }
      return n;
    };
    // 東 3.5km まで出した斥候は、東 3km の敵を見つける(地上からは見えない距離)
    expect(run({ x: 4500, y: 2000 }, { x: 4000, y: 2000 })).toBeGreaterThan(5);
    // 扇形の外(北)・選んだ地点より遠い敵・進出距離より遠い敵は見つけない
    expect(run({ x: 4500, y: 2000 }, { x: 1000, y: 5000 })).toBe(0);
    expect(run({ x: 2500, y: 2000 }, { x: 4000, y: 2000 })).toBe(0);
    expect(run({ x: 9000, y: 2000 }, { x: 1000 + PR.rangeM!.recon + 500, y: 2000 })).toBe(0);
  });

  it("期待挙動:敵の警戒の幕に当たった斥候は、その手前で引き返し、幕の向こうの敵は見つけない", () => {
    let screened = 0;
    let farFound = 0;
    for (let seed = 1; seed <= 20; seed++) {
      // 幕 g1 は行く道筋の上の 1.5km、本隊 g2 はその奥の 4km
      const s = game(seed, scout("a", 1000, 2000), ger("g1", 2500, 2000, { formation: "deployed" }), ger("g2", 5000, 2000, { formation: "deployed" }));
      const r = resolveTurn(s, [], noMisreport, [patrol("a", { x: 5500, y: 2000 })]);
      const ev = r.hqEvents.find((e) => e.type === "patrol");
      if (ev?.type === "patrol" && ev.screened) screened++;
      if (ev?.type === "patrol" && ev.found > 1) farFound++;
      if (ev?.type === "patrol") expect(ev.depthM).toBeLessThan(2500);
    }
    expect(screened).toBe(20);
    expect(farFound).toBe(0);
  });

  it("期待挙動:遠いほど・夜ほど・隠れやすい地形ほど、何もつかめずに戻りやすい", () => {
    const pp = (reachM: number, x = 1000) => ({ side: "us", unitId: "a", from: { x, y: 2000 }, target: { x: x + reachM, y: 2000 }, bearing: 90, reachM, observeAt: 0, reportAt: 0 });
    expect(patrolFailChance(pp(4000), false, wideCtx)).toBeGreaterThan(patrolFailChance(pp(1000), false, wideCtx));
    expect(patrolFailChance(pp(2000), true, wideCtx)).toBeGreaterThan(patrolFailChance(pp(2000), false, wideCtx));
    // 森(5000〜6000m)の中を探る斥候は、平地を探るより失敗しやすい
    expect(patrolFailChance({ ...pp(1500, 4000), from: { x: 4000, y: 5500 }, target: { x: 5500, y: 5500 } }, false, wideCtx)).toBeGreaterThan(patrolFailChance(pp(1500), false, wideCtx));
    let failed = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const s = game(seed, scout("a", 1000, 2000), ger("g", 4000, 2000, { formation: "deployed" }));
      const ev = resolveTurn(s, [], noMisreport, [patrol("a", { x: 4000, y: 2000 })]).hqEvents.find((e) => e.type === "patrol")!;
      if (ev.type === "patrol" && ev.failed) {
        failed++;
        expect(ev.found).toBe(0);
      }
    }
    expect(failed).toBeGreaterThan(1);
    expect(failed).toBeLessThan(30);
  });

  it("期待挙動:報告には、いない部隊・位置のずれが混じることがあり、いない部隊の報告は時間が経つと消える", () => {
    const mis = { ...PR.misreport!, falseReportChance: 1, positionErrorM: 300, phantomMinutes: 60 };
    const ctx = withPatrol({ misreport: mis });
    const s = game(3, scout("a", 1000, 2000), ger("g", 4000, 2000, { formation: "deployed" }));
    const r = resolveTurn(s, [], ctx, [patrol("a", { x: 4500, y: 2000 })]);
    const phantoms = (st: typeof r.state) => Object.keys(st.intel.us?.entries ?? {}).filter((id) => id.startsWith("phantom:p:"));
    expect(phantoms(r.state)).toHaveLength(1);
    let st = r.state;
    for (let k = 0; k < 2; k++) st = resolveTurn(st, [], ctx, []).state;
    expect(phantoms(st)).toHaveLength(0);
  });
});
