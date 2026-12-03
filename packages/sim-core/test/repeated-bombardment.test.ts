import { describe, expect, it } from "vitest";
import { applyFire, createUnit, resolveTurn, type GameState, type HqCommand } from "../src/index.js";
import { ger, inf, rules, state, unitOf, wideCtx as baseWideCtx, noObservation } from "./helpers.js";

// 弾着観測(地図射撃の散布)は observation.test.ts で確かめる。ここでは散らない砲撃で確かめる
const wideCtx = noObservation(baseWideCtx);

const R = rules.combat.repeatedBombardment!;

/** 米の砲兵(西)が、独の歩兵連隊(東、見えていない)を毎ターン砲撃する */
const target = { x: 7000, y: 2000 };
const fire: HqCommand = { side: "us", type: "fireMission", unitId: "art", target };
const start = (): GameState => state(inf("art", 1000, 2000, { branch: "artillery", formation: "deployed" }), ger("t", target.x, target.y, { formation: "deployed", facing: 270 }));

describe("続けての砲撃(ユーザー判断)", () => {
  it("期待挙動:前のターンにも砲撃を受けた部隊は、戦力への損害だけが下がり、制圧・士気への打撃は変わらない", () => {
    const fresh = createUnit(ger("a", 0, 0, { formation: "deployed" }));
    const shelled = createUnit(ger("b", 0, 0, { formation: "deployed" }));
    shelled.shelledTurns = 1;
    const hit = (u: typeof fresh) => ({ attackerId: "art", targetId: u.id, aspect: "indirect" as const, damage: 0.05, ...(u.shelledTurns ? { strengthMultiplier: R.strengthMultiplier } : {}) });
    applyFire(new Map([["a", fresh], ["b", shelled]]), [hit(fresh), hit(shelled)], wideCtx);
    expect((1 - shelled.strength) / (1 - fresh.strength)).toBeCloseTo(R.strengthMultiplier);
    expect(shelled.suppression).toBeCloseTo(fresh.suppression);
    expect(shelled.morale).toBeCloseTo(fresh.morale);
  });

  it("期待挙動:同じ部隊を続けて砲撃すると、2ターン目からは失う戦力が下がる(砲撃は前のターンの要請が着く)", () => {
    // 1ターン目に要請 → 2ターン目に着弾(1回目)。2ターン目にも要請 → 3ターン目に着弾(続けての2回目)
    const r1 = resolveTurn(start(), [], wideCtx, [fire]);
    const s1 = unitOf(r1.state, "t").strength;
    const r2 = resolveTurn(r1.state, [], wideCtx, [fire]);
    const s2 = unitOf(r2.state, "t").strength;
    expect(unitOf(r2.state, "t").shelledTurns).toBe(1);
    const r3 = resolveTurn(r2.state, [], wideCtx);
    const s3 = unitOf(r3.state, "t").strength;
    const first = s1 - s2;
    const second = s2 - s3;
    expect(first).toBeGreaterThan(0);
    // 弱った分(戦力の比)・乱数のばらつきを除けば、ほぼ strengthMultiplier 倍
    expect(second / first).toBeGreaterThan(R.strengthMultiplier * 0.7);
    expect(second / first).toBeLessThan(R.strengthMultiplier * 1.3);
    expect(unitOf(r3.state, "t").shelledTurns).toBe(2);
  });

  it("1ターン砲撃を受けなければ元に戻る", () => {
    const r1 = resolveTurn(start(), [], wideCtx, [fire]);
    const r2 = resolveTurn(r1.state, [], wideCtx);
    expect(unitOf(r2.state, "t").shelledTurns).toBe(1);
    const r3 = resolveTurn(r2.state, [], wideCtx);
    expect(unitOf(r3.state, "t").shelledTurns).toBeUndefined();
  });
});
