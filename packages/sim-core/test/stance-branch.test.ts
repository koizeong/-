import { describe, expect, it } from "vitest";
import { applyOrders, canBreakThrough, computeFire, createUnit, frontageOf, holdingZones, resolveTurn, Rng, type NewUnit } from "../src/index.js";
import { ger, inf, rules, state, unitOf, wideCtx } from "./helpers.js";

/** 兵科専用の姿勢:機甲の突撃隊形(wedge)。歩兵の全周防御は、包囲されると輪になる死守(defense の whenEncircled)にまとめた */

const holder = (extra: Partial<NewUnit> = {}) => inf("d", 3000, 3000, { formation: "deployed", facing: 270, ...extra });
const panzer = (extra: Partial<NewUnit> = {}, x = 2000) => ger("pz", x, 3000, { branch: "armor", toe: "panzer_regiment", formation: "deployed", facing: 90, ...extra });

describe("突撃隊形(機甲)", () => {
  it("機甲だけが取れる。歩兵に命じても弾かれる", () => {
    const units = new Map([holder(), panzer()].map((u) => [u.id, createUnit(u)] as const));
    const rejected = applyOrders(units, [{ unitId: "d", stance: "wedge" }, { unitId: "pz", stance: "wedge" }], wideCtx);
    expect(rejected.map((r) => r.unitId)).toEqual(["d"]);
    expect(units.get("pz")!.pendingStance).toBe("wedge");
  });

  it("正面幅が狭くなる(密集した楔形)", () => {
    const std = createUnit(panzer());
    const wedge = createUnit(panzer({ stance: "wedge" }));
    expect(frontageOf(wedge, wideCtx)).toBeCloseTo(frontageOf(std, wideCtx) * rules.stances.wedge!.frontageMultiplier, 6);
  });

  it("期待挙動:標準では抜けない、少し削れた歩兵連隊の阻止圏を、突撃隊形なら正面から抜ける", () => {
    const d = createUnit(holder());
    d.suppression = 0.4;
    const z = holdingZones([d], wideCtx)[0]!;
    expect(canBreakThrough(createUnit(panzer()), z, wideCtx)).toBe(false);
    expect(canBreakThrough(createUnit(panzer({ stance: "wedge" })), z, wideCtx)).toBe(true);
  });

  it("期待挙動:形(楔形・三角形)のせいで正面への火力が下がることはない。正面の敵へは標準より強く撃つ", () => {
    const fire = (stance: string) =>
      computeFire([createUnit(panzer({ stance }, 2700)), createUnit(holder())], wideCtx, Rng.fromSeed(1), new Set()).find((r) => r.attackerId === "pz")!.damage;
    expect(fire("wedge")).toBeGreaterThan(fire("standard"));
  });

  it("その代わり、撃たれると損害が大きい", () => {
    const shot = (stance: string) => computeFire([createUnit(holder()), createUnit(panzer({ stance }, 2700))], wideCtx, Rng.fromSeed(1), new Set()).find((r) => r.targetId === "pz")!.damage;
    expect(shot("wedge")).toBeGreaterThan(shot("standard"));
  });
});

describe("輪になる死守(ユーザー判断:全周防御を死守にまとめ、包囲されると自動で輪になる)", () => {
  it("全周防御の姿勢はもうない(命じると弾かれる)", () => {
    const units = new Map([holder()].map((u) => [u.id, createUnit(u)] as const));
    expect(applyOrders(units, [{ unitId: "d", stance: "all_round" }], wideCtx).map((r) => r.unitId)).toEqual(["d"]);
  });

  it("包囲されていない死守は正面を向いたまま(側面から撃たれると損害が大きい)。包囲されると輪になり、側面も正面と同じ", () => {
    const hit = (encircled: boolean, from: { x: number; y: number }) => {
      const d = createUnit(holder({ stance: "defense" }));
      if (encircled) d.encircledTurns = 1;
      return computeFire([d, createUnit(ger("a", from.x, from.y, { formation: "deployed", facing: 0 }))], wideCtx, Rng.fromSeed(1), new Set()).find((r) => r.targetId === "d")!.damage;
    };
    const front = { x: 2500, y: 3000 }; // 西(正面)
    const flank = { x: 3000, y: 3500 }; // 北(側面)
    expect(hit(false, flank)).toBeGreaterThan(hit(false, front) * 1.2);
    expect(hit(true, flank)).toBeCloseTo(hit(true, front), 6);
  });

  it("輪になると正面幅が狭くなり(囲みを縮める)、輪の形で描く。標準の姿勢は包囲されても輪にならない", () => {
    const ringed = createUnit(holder({ stance: "defense" }));
    ringed.encircledTurns = 2;
    const open = createUnit(holder({ stance: "defense" }));
    expect(frontageOf(ringed, wideCtx)).toBeCloseTo(frontageOf(open, wideCtx) * rules.stances.defense!.whenEncircled!.frontageMultiplier!, 6);
    const std = createUnit(holder());
    std.encircledTurns = 2;
    expect(frontageOf(std, wideCtx)).toBeCloseTo(frontageOf(createUnit(holder()), wideCtx), 6);
  });

  it("期待挙動:包囲されても、死守の部隊は士気の減り方が小さい(輪になる)", () => {
    const C = { x: 5000, y: 2500 };
    const ring = [0, 45, 90, 135, 180, 225, 270, 315].map((deg, i) => {
      const r = (deg * Math.PI) / 180;
      return ger(`e${i}`, C.x + Math.sin(r) * 700, C.y + Math.cos(r) * 700, { formation: "deployed", facing: (deg + 180) % 360 });
    });
    const after = (stance: string) => {
      const s0 = state(inf("t", C.x, C.y, { formation: "deployed", branch: "infantry", stance }), ...ring);
      return unitOf(resolveTurn(s0, [], wideCtx).state, "t").morale;
    };
    expect(after("defense")).toBeGreaterThan(after("standard"));
  });
});
