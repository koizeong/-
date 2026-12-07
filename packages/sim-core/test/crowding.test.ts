import { describe, expect, it } from "vitest";
import {
  createUnit,
  crowdingFirepower,
  crowdingIndirectDamageTaken,
  crowdingSeverity,
  crowdingSpeed,
  damageTakenFactors,
  factorProduct,
  firepowerFactors,
  overlapOf,
  resolveTurn,
  updateCrowding,
  type NewUnit,
  type Unit,
} from "../src/index.js";
import { frontCtx as ctx, inf, rules, state, unitOf } from "./helpers.js";

const C = rules.combat.crowding!;

/** 展開した歩兵連隊(正面幅 2000m)。北を向く */
const reg = (id: string, x: number, y: number, extra: Partial<NewUnit> = {}) => inf(id, x, y, { formation: "deployed", facing: 0, ...extra });

/** units を dt 秒ずつ n 回、重なりを測る(動かさない) */
function soak(units: Unit[], n: number, dt = 60): void {
  for (let i = 0; i < n; i++) updateCrowding(units, dt, ctx);
}

describe("密集(ユーザー判断 2026-12。combat.crowding)", () => {
  it("同じ所に重なった2つの連隊は、かぶる割合が1", () => {
    const a = createUnit(reg("a", 5000, 5000));
    const b = createUnit(reg("b", 5000, 5000));
    expect(overlapOf(a, [a, b], ctx)).toBeCloseTo(1);
  });

  it("横に並んだ連隊(帯が隣り合う)は数えない", () => {
    const a = createUnit(reg("a", 5000, 5000));
    const b = createUnit(reg("b", 7000, 5000));
    expect(overlapOf(a, [a, b], ctx)).toBe(0);
    soak([a, b], 60);
    expect(a.crowding).toBeUndefined();
  });

  it("縦深に置いた第2梯団(depthM より後ろ)は数えない", () => {
    const a = createUnit(reg("a", 5000, 5000));
    const b = createUnit(reg("b", 5000, 5000 - C.depthM - 200));
    expect(overlapOf(a, [a, b], ctx)).toBe(0);
  });

  it("敵の部隊は数えない", () => {
    const a = createUnit(reg("a", 5000, 5000));
    const b = createUnit(reg("b", 5000, 5000, { side: "de", facing: 180 }));
    expect(overlapOf(a, [a, b], ctx)).toBe(0);
  });

  it("期待挙動:猶予(15分)のうちに抜ける入れ替えは、何も効かない", () => {
    const a = createUnit(reg("a", 5000, 5000));
    const b = createUnit(reg("b", 5000, 5000));
    soak([a, b], C.graceMinutes - 1);
    for (const u of [a, b]) {
      expect(crowdingSeverity(u, ctx)).toBe(0);
      expect(u.morale).toBe(1);
    }
    // 抜けた後は蓄えが減り、やがて消える
    b.pos = { x: 7000, y: 5000 };
    soak([a, b], C.graceMinutes);
    expect(a.crowding).toBeUndefined();
  });

  it("期待挙動:重なったまま居座ると、砲撃・空襲の損害が増え、射撃と移動が落ち、士気が下がる", () => {
    const a = createUnit(reg("a", 5000, 5000));
    const b = createUnit(reg("b", 5000, 5000));
    const c = createUnit(reg("c", 5000, 5000));
    const lone = createUnit(reg("lone", 9000, 9000));
    soak([a, b, c, lone], C.graceMinutes + C.rampMinutes + 5);
    // 3つ重なればかぶる割合2(飽和)で、効きは最大
    expect(crowdingSeverity(a, ctx)).toBeCloseTo(1);
    expect(crowdingIndirectDamageTaken(a, ctx)).toBeCloseTo(C.indirectDamageTaken);
    expect(crowdingFirepower(a, ctx)).toBeCloseTo(C.firepower);
    expect(crowdingSpeed(a, ctx)).toBeCloseTo(C.speed);
    expect(a.morale).toBeLessThan(lone.morale);
    // 損害の倍率は砲撃・空襲(間接)にだけかかる。射撃の倍率は内訳に出る
    expect(factorProduct(damageTakenFactors(a, ctx), { indirect: true })).toBeCloseTo(factorProduct(damageTakenFactors(lone, ctx), { indirect: true }) * C.indirectDamageTaken);
    expect(factorProduct(damageTakenFactors(a, ctx))).toBeCloseTo(factorProduct(damageTakenFactors(lone, ctx)));
    expect(firepowerFactors(a, ctx).some((f) => f.id === "crowding")).toBe(true);
    expect(lone.crowding).toBeUndefined();
  });

  it("2つだけの重なりは、3つの重なりより効きが弱い", () => {
    const two = [createUnit(reg("a", 5000, 5000)), createUnit(reg("b", 5000, 5000))];
    soak(two, C.graceMinutes + C.rampMinutes + 5);
    const k = crowdingSeverity(two[0]!, ctx);
    expect(k).toBeGreaterThan(0);
    expect(k).toBeCloseTo(Math.min(1, 1 / C.saturateOverlap));
  });

  it("期待挙動(1ターン):同じ所に居座った2つの連隊は、離れて置いた連隊より士気が下がる", () => {
    const s = state(reg("a", 5000, 5000), reg("b", 5000, 5000), reg("x", 2000, 2000), reg("y", 8000, 2000));
    const r = resolveTurn(s, [], ctx);
    expect(unitOf(r.state, "a").crowding).toBeDefined();
    expect(unitOf(r.state, "a").morale).toBeLessThan(unitOf(r.state, "x").morale);
    expect(unitOf(r.state, "x").crowding).toBeUndefined();
  });

  it("期待挙動(1ターン):前衛を抜いて前に出る後衛は、重なるのが一瞬なので何も効かない", () => {
    // 前衛 a は止まっている。後衛 b は 600m 後ろの縦隊から、a を抜けて 2km 先へ行軍する
    const s = state(reg("a", 5000, 5000), inf("b", 5000, 4400, { formation: "column", facing: 0 }));
    const r = resolveTurn(s, [{ unitId: "b", waypoints: [{ x: 5000, y: 7000 }], moveMode: "march" }], ctx);
    expect(unitOf(r.state, "b").pos.y).toBeGreaterThan(5000 + C.depthM);
    for (const id of ["a", "b"]) {
      expect(crowdingSeverity(unitOf(r.state, id), ctx)).toBe(0);
      expect(unitOf(r.state, id).morale).toBe(1);
    }
  });
});

describe("密集:大きさの違う部隊", () => {
  it("連隊の帯の中にいる大隊(配属の戦車・砲兵の陣地)は、閾値に届かない", () => {
    const a = createUnit(reg("a", 5000, 5000));
    const b = createUnit(inf("b", 5000, 4800, { branch: "artillery", formation: "deployed", facing: 0 }));
    expect(overlapOf(b, [a, b], ctx)).toBeLessThan(C.overlapThreshold);
    expect(overlapOf(a, [a, b], ctx)).toBeLessThan(C.overlapThreshold);
  });
});
