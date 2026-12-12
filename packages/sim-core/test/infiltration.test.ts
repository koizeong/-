import { describe, expect, it } from "vitest";
import { applyOrders, checkZones, createUnit, equipmentPerHundred, holdingZones, stanceRequirementError, type SimContext, type Toe } from "../src/index.js";
import { ger, inf, wideCtx } from "./helpers.js";

/**
 * 浸透の姿勢(ユーザー判断 2026-12):練度(古参・精鋭)と突撃に向く装備品(人員100人あたり)を満たす歩兵だけが取れ、
 * 自分を見つけていない敵の阻止圏では止まらない
 */
const base = wideCtx.toes.toes["infantry_regiment"]!;
const withKit = (lmgPer1000: number): Toe => ({
  ...base,
  elements: [{ ...base.elements[0]!, count: 1, personnel: 1000, categories: { lmg: lmgPer1000, rifle: 900 } }, ...base.elements.slice(1)],
});
const ctx: SimContext = { ...wideCtx, toes: { ...wideCtx.toes, toes: { ...wideCtx.toes.toes, stoss: withKit(50), plain: withKit(20) } } };

describe("浸透の姿勢", () => {
  it("練度と装備品の条件", () => {
    expect(equipmentPerHundred(ctx.toes.toes["stoss"]!, ["lmg", "smg"])).toBeCloseTo(5);
    expect(stanceRequirementError({ toe: "stoss", training: "veteran" }, "infiltrate", ctx)).toBeNull();
    expect(stanceRequirementError({ toe: "stoss", training: "elite" }, "infiltrate", ctx)).toBeNull();
    expect(stanceRequirementError({ toe: "stoss", training: "regular" }, "infiltrate", ctx)).toMatch(/練度/);
    expect(stanceRequirementError({ toe: "plain", training: "veteran" }, "infiltrate", ctx)).toMatch(/装備品/);
    // 人員で書いていない汎用の編制表は取れない
    expect(stanceRequirementError({ toe: "infantry_regiment", training: "elite" }, "infiltrate", ctx)).not.toBeNull();
    // 条件のない姿勢はいつでも
    expect(stanceRequirementError({ toe: "plain" }, "attack", ctx)).toBeNull();
  });

  it("条件を満たさない部隊への浸透の命令は弾く", () => {
    const units = new Map([createUnit(inf("a", 1000, 1000, { toe: "stoss", training: "veteran" })), createUnit(inf("b", 2000, 1000, { toe: "plain", training: "veteran" }))].map((u) => [u.id, u]));
    const rejected = applyOrders(units, [{ unitId: "a", stance: "infiltrate" }, { unitId: "b", stance: "infiltrate" }], ctx);
    expect(rejected.map((r) => r.unitId)).toEqual(["b"]);
    expect(rejected[0]?.reason).toMatch(/装備品/);
    expect(units.get("a")!.pendingStance).toBe("infiltrate");
  });

  it("見つかっていなければ阻止圏で止まらない。見つかっていれば止まる", () => {
    // 守り手:陣地3の歩兵連隊。攻め手:3割に減った連隊(突破の力では抜けない)
    const holder = createUnit(ger("d", 5000, 5000, { formation: "deployed", facing: 180, entrenchment: 3 }));
    const mover = (stance: string) => {
      const u = createUnit(inf("a", 5000, 4700, { toe: "stoss", training: "veteran", formation: "deployed", stance }));
      u.strength = 0.3;
      u.route = [{ x: 5000, y: 6000 }];
      return u;
    };
    const from = { x: 5000, y: 4700 };
    const to = { x: 5000, y: 4750 };
    const dark: SimContext = { ...ctx, visibilityMultiplier: 0.001 };
    const zonesDark = holdingZones([holder], dark);
    expect(checkZones(mover("standard"), from, to, zonesDark, dark).blockedBy?.id).toBe("d");
    expect(checkZones(mover("infiltrate"), from, to, zonesDark, dark).blockedBy).toBeNull();
    // 見えていれば浸透でも止まる
    const zonesLit = holdingZones([holder], ctx);
    expect(checkZones(mover("infiltrate"), from, to, zonesLit, ctx).blockedBy?.id).toBe("d");
  });
});
