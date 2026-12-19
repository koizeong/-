import { describe, expect, it } from "vitest";
import { buildScenario, type Unit } from "../src/index.js";
import { applyAirOrder, effectiveRadiusM, stepAirGroups, updateJamming, validateAirOrder } from "../src/air-groups.js";
import { aamPk, launchAams, onboardRadarM, seadResponse } from "../src/air-missiles.js";
import { Rng } from "../src/rng.js";
import { loadPacks, loadScenarioJson } from "./helpers.js";

const packs = loadPacks();

function scenario() {
  const sc = buildScenario(loadScenarioJson("central-europe-air-1980-08-04"), packs);
  if (!sc.ok) throw new Error(sc.errors.join("\n"));
  return sc.value;
}

/** 盤の航空隊を写して、機種を替えた隊を作る */
function as(base: Unit, id: string, toe: string): Unit {
  return { ...structuredClone(base), id, toe };
}

describe("航空隊の任務プリセット AIR3b(docs/air-missions.md の12。ユーザー判断 2026-12)", () => {
  it("期待挙動:SEAD の隊の近くで撃った地対空の陣地は、撃ち返されて電探を止め、しばらく撃てない", () => {
    const sc = scenario();
    const s = sc.start(1);
    const site = s.units.find((u) => u.id === "wp-sa6-2")!;
    const f4 = s.units.find((u) => u.id === "nato-f4d-1")!;
    const weasel = as(f4, "nato-f4g", "cwa-us-f4g-8");
    const units = [...s.units, weasel];
    const byId = new Map(units.map((u) => [u.id, u]));
    // SEAD は対電波放射源の誘導弾を積んだ隊だけ
    const o = { kind: "patrol" as const, area: { x: 250000, y: 130000 }, radiusM: 30000, mission: "sead" };
    expect(validateAirOrder(f4, o, byId, sc.ctx, s.intel)).toBe("この隊は対電波放射源の誘導弾を積んでいません");
    expect(validateAirOrder(weasel, o, byId, sc.ctx, s.intel)).toBeNull();
    applyAirOrder(weasel, o, s.intel, byId, sc.ctx);
    weasel.air!.status = "cap";
    weasel.air!.area = { center: o.area, radiusM: o.radiusM };
    weasel.pos = { x: 255000, y: 130000 };
    expect(weasel.air!.sead).toBe(true);
    const salvo = { id: "x", side: "wp", launchedBy: site.id, targetId: weasel.id, weapon: "cwa-sa6", guidance: "semiActive" as const, count: 2, pk: 0.5, from: site.pos, arriveAt: 100 };
    const out = seadResponse([salvo], units, 60, sc.ctx, Rng.fromSeed(1));
    expect(out).toHaveLength(1);
    expect(site.sam!.suppressedUntil).toBe(60 + 20 * 60);
    // 電探を止めている間は撃たない
    const shots = launchAams(units, [], 120, sc.ctx).salvos.filter((x) => x.launchedBy === site.id);
    expect(shots).toEqual([]);
  });

  it("期待挙動:電子妨害の機の近くの味方は、敵の電探に捉えられにくく、電波誘導の誘導弾に当たりにくい", () => {
    const sc = scenario();
    const s = sc.start(1);
    const mig = s.units.find((u) => u.id === "wp-mig23-1")!;
    const su = s.units.find((u) => u.id === "wp-su17-1")!;
    const f15 = s.units.find((u) => u.id === "nato-f15-1")!;
    const jammer = as(su, "wp-jam", "cwa-su-yak28pp-4");
    for (const g of [mig, su, f15, jammer]) {
      g.air!.status = "cap";
      g.air!.area = { center: { x: 300000, y: 150000 }, radiusM: 10000 };
    }
    su.pos = { x: 300000, y: 150000 };
    jammer.pos = { x: 305000, y: 150000 };
    f15.pos = { x: 250000, y: 150000 };
    const units = [...s.units, jammer];
    const before = onboardRadarM(f15, su, sc.ctx);
    const pkBefore = aamPk(f15, su, sc.ctx.weapons.weapons["cwa-aim7f"]!.aam!, 40000, sc.ctx);
    updateJamming(units, sc.ctx);
    expect(su.air!.jam).toBe(0.6);
    expect(f15.air!.jam).toBeUndefined();
    expect(onboardRadarM(f15, su, sc.ctx)).toBeCloseTo(before * 0.6);
    expect(aamPk(f15, su, sc.ctx.weapons.weapons["cwa-aim7f"]!.aam!, 40000, sc.ctx)).toBeCloseTo(pkBefore * 0.6);
    // 赤外線の誘導弾は妨害が効かない
    expect(aamPk(f15, su, sc.ctx.weapons.weapons["cwa-aim9l"]!.aam!, 5000, sc.ctx)).toBe(aamPk(f15, { ...su, air: { ...su.air!, jam: 1 } }, sc.ctx.weapons.weapons["cwa-aim9l"]!.aam!, 5000, sc.ctx));
  });

  it("期待挙動:給油機が周回していれば行動半径が延び、近くの直衛は1度だけ長く上にいられる", () => {
    const sc = scenario();
    const s = sc.start(1);
    const f15 = s.units.find((u) => u.id === "nato-f15-1")!;
    const e3 = s.units.find((u) => u.id === "nato-e3a")!;
    const tanker = as(e3, "nato-kc135", "cwa-us-kc135-2");
    const units = [...s.units, tanker];
    const r0 = effectiveRadiusM(f15, units, sc.ctx);
    tanker.air!.status = "cap";
    tanker.air!.area = { center: { x: 100000, y: 180000 }, radiusM: 20000 };
    tanker.pos = { x: 100000, y: 180000 };
    expect(effectiveRadiusM(f15, units, sc.ctx)).toBeCloseTo(r0 * 1.5);
    // 給油機の近くで周回中、刻限の5分前の直衛
    f15.air!.status = "cap";
    f15.air!.area = { center: { x: 100000, y: 180000 }, radiusM: 20000 };
    f15.pos = { x: 100000, y: 180000 };
    f15.air!.untilSec = 3600 + 300;
    const events: { type: string }[] = [];
    stepAirGroups(units, 3600, 60, sc.ctx, s.intel, (e) => events.push(e));
    expect(f15.air!.refueled).toBe(true);
    expect(f15.air!.untilSec).toBe(3600 + 300 + 60 * 60);
    expect(events.some((e) => e.type === "airRefueled")).toBe(true);
    stepAirGroups(units, 3660, 60, sc.ctx, s.intel, () => {});
    expect(f15.air!.untilSec).toBe(3600 + 300 + 60 * 60);
  });
});
