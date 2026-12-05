import { describe, expect, it } from "vitest";
import { createUnit, distributeSupply, newGameState, patrolRangeOf, planPatrol, toeHitPoints, type Depot, type SimContext, type Toe } from "../src/index.js";
import { inf, unitOf, wideCtx } from "./helpers.js";

// 連隊の中の偵察の要素と段列(ユーザー判断 2026-12、docs/research/organic-recon-trains.md)
const base = wideCtx.toes.toes.infantry_regiment!;
function ctxWith(over: Partial<Toe>, elementOver: Record<string, unknown> = {}): SimContext {
  const elements = Object.keys(elementOver).length ? [...base.elements, { ...base.elements[0]!, ...elementOver }] : base.elements;
  return { ...wideCtx, toes: { ...wideCtx.toes, toes: { ...wideCtx.toes.toes, infantry_regiment: { ...base, ...over, elements } } } };
}

describe("連隊の中の偵察の要素(斥候)", () => {
  it("期待挙動:乗馬小隊のある連隊の斥候は、ない連隊より遠くまで出せ、同じ距離なら早く報告する", () => {
    const horse = ctxWith({}, { name: "乗馬小隊", count: 1, recon: "horse" });
    const s = newGameState([createUnit(inf("a", 1000, 1000, { formation: "deployed" }))], 1);
    const u = unitOf(s, "a");
    const table = wideCtx.rules.patrol.organicRecon!;
    expect(patrolRangeOf(u, wideCtx)).toBe(wideCtx.rules.patrol.rangeM!.foot);
    expect(patrolRangeOf(u, horse)).toBe(table.horse!.rangeM);
    const target = { x: 2500, y: 1000 };
    const plain = planPatrol({ side: "us", unitId: "a", target }, u, 0, false, wideCtx);
    const mounted = planPatrol({ side: "us", unitId: "a", target }, u, 0, false, horse);
    expect(mounted.reportAt).toBeLessThan(plain.reportAt);
  });

  it("車両の偵察小隊は無線で報告する(往復しない)", () => {
    const motor = ctxWith({}, { name: "情報偵察小隊", count: 1, recon: "motor" });
    const s = newGameState([createUnit(inf("a", 1000, 1000, { formation: "deployed" }))], 1);
    const p = planPatrol({ side: "us", unitId: "a", target: { x: 4000, y: 1000 } }, unitOf(s, "a"), 0, false, motor);
    expect(p.reportAt).toBe(p.observeAt);
  });
});

describe("段列(輜重)", () => {
  const depot = (): Depot => ({ id: "us-dump", side: "us", nodeId: "n0", ammoT: 5000, fuelT: 5000 });
  const hours = (c: SimContext, h: number, mud = 0): SimContext => ({ ...c, turnSeconds: h * 3600, ground: { mud, snow: 0 } });
  const refill = (c: SimContext) => {
    const u = createUnit(inf("a", 9500, 5200, { formation: "deployed", ammo: 0 }));
    distributeSupply([u], [depot()], c);
    return u.ammo;
  };

  it("期待挙動:馬の段列は自動車の段列より携行備蓄の戻りが遅い", () => {
    expect(refill(hours(ctxWith({ trains: "horse" }), 1))).toBeLessThan(refill(hours(ctxWith({ trains: "motor" }), 1)));
  });

  it("期待挙動:ぬかるみでは、自動車の段列は馬の段列より大きく落ちる", () => {
    const drop = (kind: "motor" | "horse") => refill(hours(ctxWith({ trains: kind }), 1, 1)) / refill(hours(ctxWith({ trains: kind }), 1, 0));
    expect(drop("motor")).toBeLessThan(drop("horse"));
  });

  it("段列を書かない編制表は前の決まりのまま", () => {
    expect(refill(hours(wideCtx, 1))).toBeCloseTo(refill(hours(ctxWith({ trains: "motor" }), 1)), 9);
  });

  it("段列の種類は耐久(戦う力)を変えない", () => {
    const t = ctxWith({ trains: "porter" }).toes.toes.infantry_regiment!;
    expect(toeHitPoints(t)).toBe(toeHitPoints(base));
  });
});
