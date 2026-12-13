import { describe, expect, it } from "vitest";
import { airCoverMultiplier, antiAirAt, antiAirGroundFireMultiplier, createUnit, factorProduct, firepowerFactors, updateAntiAirRoles, type SimContext } from "../src/index.js";
import { ger, inf, rules, wideCtx } from "./helpers.js";

const A = rules.antiAir!;
/** 相手(独)に飛べる航空戦力がある文脈(航空司令部を1つ持つことにする) */
const withEnemyAir: SimContext = { ...wideCtx, scenario: { ...wideCtx.scenario, airForces: [{ side: "de" } as never] } };
const aa = (id: string, x: number, y: number) => inf(id, x, y, { branch: "anti_aircraft", toe: "aa_battalion" });

describe("防空の半径・庇護と高射砲の対地戦闘(ユーザー判断 2026-12。ルールパックの antiAir)", () => {
  it("武器の対空の届く半径は1門の力で段が決まる:機関砲(0.5)は 2km まで、機関銃(0.03)は 800m まで", () => {
    const u = createUnit(aa("aa", 5000, 5000));
    const near = antiAirAt(u, { x: 5500, y: 5000 }, wideCtx, 2500);
    const mid = antiAirAt(u, { x: 6500, y: 5000 }, wideCtx, 2500);
    const far = antiAirAt(u, { x: 7500, y: 5000 }, wideCtx, 2500);
    expect(near).toBeGreaterThan(mid);
    expect(mid).toBeGreaterThan(0);
    expect(far).toBe(0);
    expect(A.radiusClasses.find((c) => 0.5 >= c.minPerGun)!.radiusM).toBe(2000);
  });

  it("期待挙動:相手に空があり近くに敵の陸の部隊がいない高射砲は、地上を控えめに撃つ(防空が主)", () => {
    const u = createUnit(aa("aa", 5000, 5000));
    const e = createUnit(ger("e", 5000, 9000));
    updateAntiAirRoles([u, e], withEnemyAir);
    expect(u.aaRole).toBe("air");
    expect(antiAirGroundFireMultiplier(u, withEnemyAir)).toBeCloseTo(A.groundFire!.multiplier);
    expect(factorProduct(firepowerFactors(u, withEnemyAir))).toBeLessThan(factorProduct(firepowerFactors(createUnit(aa("x", 0, 0)), withEnemyAir)) + 1e-9);
  });

  it("期待挙動:敵の陸の部隊が迫れば満の火力で地上を撃ち、その間の対空は落ちる", () => {
    const u = createUnit(aa("aa", 5000, 5000));
    const before = antiAirAt(u, { x: 5000, y: 5500 }, withEnemyAir, 2500);
    const e = createUnit(ger("e", 5000, 5000 + A.groundFire!.fullWithinM - 100));
    updateAntiAirRoles([u, e], withEnemyAir);
    expect(u.aaRole).toBe("ground");
    expect(antiAirGroundFireMultiplier(u, withEnemyAir)).toBe(1);
    expect(antiAirAt(u, { x: 5000, y: 5500 }, withEnemyAir, 2500)).toBeCloseTo(before * A.groundFire!.engagedAntiAirMultiplier);
  });

  it("期待挙動:相手に飛べる航空戦力がなければ、高射砲は地上を満の火力で撃つ", () => {
    const u = createUnit(aa("aa", 5000, 5000));
    const e = createUnit(ger("e", 5000, 9000));
    updateAntiAirRoles([u, e], wideCtx);
    expect(u.aaRole).toBe("free");
    expect(antiAirGroundFireMultiplier(u, wideCtx)).toBe(1);
  });

  it("期待挙動:味方の高射砲の半径の内の部隊は、空からの攻撃で受ける損害が減る(外では変わらない)", () => {
    const gun = createUnit(aa("aa", 5000, 5000));
    const covered = createUnit(inf("in", 5500, 5000));
    const bare = createUnit(inf("out", 9000, 5000));
    const units = [gun, covered, bare];
    const m = airCoverMultiplier(covered, units, wideCtx, 2500);
    expect(m).toBeLessThan(1);
    expect(m).toBeGreaterThanOrEqual(1 - A.cover!.maxReduction);
    // 外の部隊も自分の機関銃の分だけわずかに守られる
    expect(airCoverMultiplier(bare, units, wideCtx, 2500)).toBeGreaterThan(m);
  });
});
