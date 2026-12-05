import { describe, expect, it } from "vitest";
import { createUnit, distributeSupply, type Depot, type SimContext } from "../src/index.js";
import { inf, wideCtx } from "./helpers.js";

// 補給の流れ(ユーザー判断 2026-12。docs/research/supply-redesign.md):段列の速さ・砲弾・集積所に入ってくる量
const depot = (over: Partial<Depot> = {}): Depot => ({ id: "us-dump", side: "us", nodeId: "n0", ammoT: 5000, fuelT: 5000, ...over });
const hoursCtx = (hours: number): SimContext => ({ ...wideCtx, turnSeconds: hours * 3600 });
const art = (extra = {}) => createUnit(inf("art", 9500, 5200, { branch: "artillery", toe: "artillery_battalion", formation: "deployed", ...extra }));

describe("段列の速さ(1ターンに戻る量の上限)", () => {
  it("期待挙動:空の砲兵は1時間では満タンにならない。砲弾は弾薬より戻りが遅い", () => {
    const rs = wideCtx.rules.supply.resupply!;
    const u = art({ ammo: 0, indirectAmmo: 0 });
    distributeSupply([u], [depot()], hoursCtx(1));
    expect(u.ammo).toBeCloseTo(1 / rs.ammoHoursToFull, 5);
    expect(u.indirectAmmo).toBeCloseTo(1 / rs.indirectHoursToFull, 5);
    expect(u.indirectAmmo).toBeLessThan(u.ammo);
  });

  it("期待挙動:夜の長いターン(12時間)にはまとめて届き、弾薬と燃料は満タンに戻る。砲弾は時間の割合だけ", () => {
    const rs = wideCtx.rules.supply.resupply!;
    const u = art({ ammo: 0, indirectAmmo: 0, fuel: 0 });
    distributeSupply([u], [depot()], hoursCtx(12));
    expect(u.ammo).toBe(1);
    expect(u.fuel).toBe(1);
    expect(u.indirectAmmo).toBeCloseTo(Math.min(1, 12 / rs.indirectHoursToFull), 5);
  });

  it("期待挙動:続けて撃てる砲弾は1門1日に史実の補給の良い戦場の目安(約30〜65発。米の105mm の推奨の割り当て60〜65発)に近い", () => {
    // docs/research/artillery-supply-history.md
    const { resupply, shells } = wideCtx.rules.supply;
    const roundsPerDay = (24 / resupply!.indirectHoursToFull) * shells!.basicLoadRounds;
    expect(roundsPerDay).toBeGreaterThanOrEqual(30);
    expect(roundsPerDay).toBeLessThanOrEqual(80);
    // 1回(1時間)の砲撃は、その1日分を超えない
    const perMission = 60 * shells!.roundsPerMinute * (shells!.fireRateMultiplier ?? 1);
    expect(perMission).toBeLessThan(roundsPerDay);
  });

  it("砲弾も集積所の弾薬の在庫から出す(在庫が足りなければ弾薬と砲弾に割合で分ける)", () => {
    const u = art({ ammo: 0, indirectAmmo: 0 });
    const d = depot({ ammoT: 3 });
    distributeSupply([u], [d], hoursCtx(12));
    expect(d.ammoT).toBeCloseTo(0, 5);
    expect(u.ammo).toBeGreaterThan(0);
    expect(u.indirectAmmo).toBeGreaterThan(0);
    expect(u.ammo).toBeLessThan(1);
  });
});

describe("集積所に入ってくる量", () => {
  it("期待挙動:1日の量は時間の割合だけ在庫に入る。書かなければ入らない(孤立した守備隊)", () => {
    const fed = depot({ ammoT: 0, fuelT: 0, ammoPerDayT: 240, fuelPerDayT: 48 });
    const cut = depot({ id: "cut", ammoT: 0, fuelT: 0 });
    distributeSupply([], [fed, cut], hoursCtx(6));
    expect(fed.ammoT).toBeCloseTo(60, 5);
    expect(fed.fuelT).toBeCloseTo(12, 5);
    expect(cut.ammoT).toBe(0);
  });
});

describe("集積所の在庫の丸めの誤差", () => {
  it("弾薬の在庫がわずかに負(丸めの誤差)でも、満タンの部隊の弾薬・砲弾は NaN にならない", () => {
    // 戦役の沖縄で、燃料の残る集積所の弾薬が -1e-12 ほどになり、満タンの戦車大隊の弾薬が NaN になって戦場が作れなかった
    const u = art({ fuel: 0.5 });
    distributeSupply([u], [depot({ ammoT: -1e-12, fuelT: 100 })], hoursCtx(1));
    expect(u.ammo).toBe(1);
    expect(u.indirectAmmo).toBe(1);
    expect(u.fuel).toBeGreaterThan(0.5);
  });
});
