import { describe, expect, it } from "vitest";
import { createUnit, newGameState, resolveTurn, type GameState, type HqCommand, type SimContext } from "../src/index.js";
import { inf, ger, unitOf, wideCtx, type NewUnit } from "./helpers.js";

// 弾着観測(docs/research/observed-fire.md、ルールパックの combat.observation)
const art = (extra = {}) => inf("art", 1000, 1000, { branch: "artillery", formation: "deployed", ...extra });
const target = { x: 6000, y: 6500 };
const mission: HqCommand = { side: "us", type: "fireMission", unitId: "art", target };
const loss = (s: GameState, id: string) => 1 - unitOf(s, id).strength;
const st = (seed: number, ...units: NewUnit[]) => newGameState(units.map(createUnit), seed);
/** 要請して撃つ(弾着観測のあるルールパックでは要請したターンのうちに着弾する)。着弾の中心と、2ターン後の目標の損害・砲弾を返す */
function shoot(s0: GameState, ctx: SimContext = wideCtx) {
  const r1 = resolveTurn(s0, [], ctx, [mission]);
  const r2 = resolveTurn(r1.state, [], ctx);
  const imp = [...r1.impacts, ...r2.impacts].filter((i) => i.kind === "artillery" && i.side === "us");
  return { state: r2.state, impact: imp[0], loss: loss(r2.state, "g"), shells: unitOf(r2.state, "art").indirectAmmo };
}
const enemy = () => ger("g", 6000, 6500, { formation: "deployed" });
// 敵を見ている味方の観測者(森を避けて東から、直接射撃の届きにくい距離で見る偵察)
const observer = () => inf("obs", 7500, 6500, { branch: "recon", formation: "deployed", facing: 270 });

describe("弾着観測", () => {
  it("ルールパックに弾着観測がある", () => {
    expect(wideCtx.rules.combat.observation).toBeDefined();
  });

  it("期待挙動:観測のない砲撃(地図射撃)は着弾の中心が目標から散り、観測した砲撃は目標に落ちる", () => {
    const blind = shoot(st(1, art(), enemy()));
    const seen = shoot(st(1, art(), enemy(), observer()));
    expect(blind.impact).toBeDefined();
    expect(Math.hypot(blind.impact!.x - target.x, blind.impact!.y - target.y)).toBeGreaterThan(1);
    expect(seen.impact!.x).toBeCloseTo(target.x, 5);
    expect(seen.impact!.y).toBeCloseTo(target.y, 5);
  });

  it("期待挙動:いくつかの種で平均すると、観測のない砲撃は観測した砲撃より損害が小さい", () => {
    let blind = 0;
    let seen = 0;
    for (let seed = 1; seed <= 6; seed++) {
      blind += shoot(st(seed, art(), enemy())).loss;
      // 観測した地点は標定済みとして(試射なしで)比べる
      const s = st(seed, art(), enemy(), observer());
      seen += shoot({ ...s, registrations: { us: [{ ...target }] } }).loss;
    }
    expect(blind).toBeLessThan(seen * 0.85);
  });

  it("期待挙動:観測して撃った地点は標定した地点になり、試射のいらない次の砲撃は効き目が大きい(砲弾も試射の分だけ多く撃つ)", () => {
    const first = shoot(st(3, art(), enemy(), observer()));
    expect(first.state.registrations?.us?.length).toBe(1);
    const registered = shoot({ ...st(3, art(), enemy(), observer()), registrations: { us: [{ ...target }] } });
    expect(registered.loss).toBeGreaterThan(first.loss);
    expect(registered.shells).toBeLessThan(first.shells);
  });

  it("期待挙動:地図射撃(観測なし)も、観測射撃と同じく要請したターンのうちに着弾する", () => {
    const blind = resolveTurn(st(1, art(), enemy()), [], wideCtx, [mission]);
    expect(blind.impacts.some((i) => i.kind === "artillery" && i.side === "us")).toBe(true);
    const seen = resolveTurn(st(1, art(), enemy(), observer()), [], wideCtx, [mission]);
    expect(seen.impacts.some((i) => i.kind === "artillery" && i.side === "us")).toBe(true);
    expect(loss(seen.state, "g")).toBeGreaterThan(0);
  });

  it("期待挙動:観測のない砲撃は標定した地点にならない", () => {
    const blind = shoot(st(2, art(), enemy()));
    expect(blind.state.registrations?.us ?? []).toEqual([]);
  });

  it("期待挙動:観測機のある陣営は、見えていない敵の上でも昼なら観測射撃になる", () => {
    const withAir: SimContext = { ...wideCtx, scenario: { ...wideCtx.scenario, airObservers: ["us"] } };
    const r = shoot(st(1, art(), enemy()), withAir);
    expect(r.impact!.x).toBeCloseTo(target.x, 5);
    expect(r.state.registrations?.us?.length).toBe(1);
  });

  it("期待挙動:偵察の観測者は、歩兵の観測者より試射が早く済む(同じ地点で損害が大きい)", () => {
    const withInf = shoot(st(4, art(), enemy(), inf("obs", 7500, 6500, { formation: "deployed", facing: 270 }))).loss;
    const withRecon = shoot(st(4, art(), enemy(), observer())).loss;
    expect(withRecon).toBeGreaterThan(withInf);
  });
});
