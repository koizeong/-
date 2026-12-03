import { describe, expect, it } from "vitest";
import { resolveTurn, toeHitPoints, viewForSide, type GameState, type HqCommand } from "../src/index.js";
import { ger, inf, noObservation, state, toes, unitOf, wideCtx as baseCtx } from "./helpers.js";

// 弾着観測(地図射撃の散布)は observation.test.ts で確かめる。ここでは散らない砲撃で、ほかの決まりを確かめる
const wideCtx = noObservation(baseCtx);

const art = (extra = {}) => inf("art", 1000, 1000, { branch: "artillery", formation: "deployed", ...extra });
const mission = (target = { x: 6000, y: 6500 }, over: Partial<Extract<HqCommand, { type: "fireMission" }>> = {}): HqCommand => ({
  side: "us",
  type: "fireMission",
  unitId: "art",
  target,
  ...over,
});
const loss = (s: GameState, id: string) => 1 - unitOf(s, id).strength;

describe("司令部コマンド:砲撃", () => {
  it("期待挙動:砲撃は要請した次のターンに着弾し、要請したターンには効果がない", () => {
    const s0 = state(art(), ger("g", 6000, 6500, { formation: "deployed" }));
    const r1 = resolveTurn(s0, [], wideCtx, [mission()]);
    expect(r1.rejectedHqCommands).toEqual([]);
    expect(loss(r1.state, "g")).toBe(0);
    expect(r1.events.some((e) => e.unitId === "art" && e.type === "fired")).toBe(false);
    expect(r1.state.fireMissions).toHaveLength(1);

    const r2 = resolveTurn(r1.state, [], wideCtx);
    expect(loss(r2.state, "g")).toBeGreaterThan(0);
    // 戦闘フェイズ全体に均等に着弾する(毎ステップ撃つ)
    const shots = r2.events.filter((e) => e.unitId === "art" && e.type === "fired");
    expect(shots).toHaveLength(wideCtx.turnSeconds / wideCtx.stepSeconds);
    // 着弾したミッションは消える
    expect(r2.state.fireMissions).toEqual([]);
  });

  it("期待挙動:陣地にこもった部隊も砲撃で制圧される(正面からの直接射撃より制圧が大きい)", () => {
    // 森林の陣地Lv2
    const dug = () => inf("d", 5500, 5500, { side: "de", formation: "deployed", entrenchment: 2, facing: 90 });
    const shelled = resolveTurn(resolveTurn(state(dug(), art()), [], wideCtx, [mission({ x: 5500, y: 5500 })]).state, [], wideCtx).state;
    const assaulted = resolveTurn(state(dug(), inf("a", 6000, 5500, { formation: "deployed", facing: 270 })), [], wideCtx).state;
    expect(unitOf(shelled, "d").suppression).toBeGreaterThan(0);
    expect(unitOf(shelled, "d").suppression).toBeGreaterThan(unitOf(assaulted, "d").suppression);
  });

  it("誤射あり:着弾範囲内の味方も損害を受け、範囲外は無傷", () => {
    // 敵はいない。直接射撃が混ざらないよう、味方だけで確かめる
    const r1 = resolveTurn(state(art(), inf("friend", 6200, 6500), inf("away", 6000, 7500)), [], wideCtx, [mission()]);
    const s = resolveTurn(r1.state, [], wideCtx).state;
    expect(loss(s, "friend")).toBeGreaterThan(0);
    expect(loss(s, "away")).toBe(0);
  });

  it("装甲化率の高い目標には効きにくい", () => {
    const shell = (branch: string) =>
      resolveTurn(resolveTurn(state(art(), ger("g", 6000, 6500, { branch, formation: "deployed" })), [], wideCtx, [mission()]).state, [], wideCtx).state;
    // 耐久が違うので、耐久をかけ戻した損害ポイントで比べる
    const points = (branch: string, toe: string) => loss(shell(branch), "g") * toeHitPoints(toes.toes[toe]!);
    expect(points("tank_destroyer", "tank_destroyer_battalion")).toBeLessThan(points("infantry", "infantry_regiment") * 0.5);
  });

  it("期待挙動:撃ち始めの効き(openingFire)があると、同じ弾数の砲撃でも損害が大きい(相手がまだ伏せていない)", () => {
    const shellWith = (openingFire?: { minutes: number; multiplier: number }) => {
      const { openingFire: _drop, ...combat } = wideCtx.rules.combat;
      const ctx = { ...wideCtx, rules: { ...wideCtx.rules, combat: { ...combat, ...(openingFire ? { openingFire } : {}) } } };
      const r1 = resolveTurn(state(art(), ger("g", 6000, 6500, { formation: "deployed" })), [], ctx, [mission()]);
      const r2 = resolveTurn(r1.state, [], ctx);
      return { loss: loss(r2.state, "g"), shells: unitOf(r2.state, "art").indirectAmmo };
    };
    const plain = shellWith();
    const opening = shellWith({ minutes: 10, multiplier: 4 });
    expect(opening.loss).toBeGreaterThan(plain.loss * 1.3);
    expect(opening.shells).toBeCloseTo(plain.shells, 5);
  });

  it("着弾のターンに砲兵が動いていたら撃たない", () => {
    const r1 = resolveTurn(state(art(), ger("g", 6000, 6500)), [], wideCtx, [mission()]);
    // ターンの最後まで動き続ける距離(戦闘移動 75m/分 × 30分 より遠く)
    const r2 = resolveTurn(r1.state, [{ unitId: "art", waypoints: [{ x: 1000, y: 5000 }], moveMode: "combat" }], wideCtx);
    expect(loss(r2.state, "g")).toBe(0);
  });

  it("撃つと砲弾を消費し、直接射撃の弾薬は減らない(ユーザー判断 2026-12:砲弾を分ける。基数100発・毎分1発・撃つ速さ0.5で、30分のターンに15%)", () => {
    const r1 = resolveTurn(state(art(), ger("g", 6000, 6500)), [], wideCtx, [mission()]);
    const r2 = resolveTurn(r1.state, [], wideCtx);
    const a = unitOf(r2.state, "art");
    // 基数100発・毎分1発・撃つ速さ0.5で30分 → 15%減る(補給のない所。集積所がない)
    expect(a.indirectAmmo).toBeCloseTo(0.85, 2);
    expect(a.ammo).toBe(1);
  });

  it("期待挙動:砲弾が尽きた砲兵は砲撃を要請できない", () => {
    const s0 = state(art({ indirectAmmo: 0 }), ger("g", 6000, 6500));
    const r = resolveTurn(s0, [], wideCtx, [mission()]);
    expect(r.rejectedHqCommands.map((x) => x.reason)).toEqual(["砲弾がありません(補給を待ってください)"]);
  });

  it("期待挙動:砲弾を撃ち尽くしたら、残りの時間は撃たない(連続の砲撃は基数で縛られる)", () => {
    // 続けて撃つと7ターン目の途中で砲弾が尽き、その後は要請も弾かれる
    let s = state(art(), ger("g", 6000, 6500));
    const rejected: string[] = [];
    for (let i = 0; i < 9; i++) {
      const r = resolveTurn(s, [], wideCtx, [mission()]);
      rejected.push(...r.rejectedHqCommands.map((x) => x.reason));
      s = r.state;
    }
    expect(unitOf(s, "art").indirectAmmo).toBe(0);
    expect(rejected).toContain("砲弾がありません(補給を待ってください)");
  });

  it("不正な要請は理由をつけて弾く", () => {
    const s0 = state(art(), inf("rifles", 2000, 1000), ger("g", 6000, 6500));
    const r = resolveTurn(s0, [], wideCtx, [
      mission({ x: 9900, y: 9900 }, { unitId: "ghost" }),
      mission({ x: 6000, y: 6500 }, { unitId: "rifles" }),
      mission({ x: 6000, y: 6500 }, { unitId: "g" }),
      mission({ x: 1000, y: 1000 + 12000 }),
      mission(),
      mission(),
    ]);
    expect(r.rejectedHqCommands.map((x) => x.reason)).toEqual([
      "存在しない部隊です",
      "間接射撃できる部隊ではありません",
      "自陣営の部隊ではありません",
      "着弾地点が射程外です",
      "同じ部隊への砲撃要請が重複しています",
    ]);
    expect(r.state.fireMissions).toHaveLength(1);
  });

  it("霧:予約した砲撃は自陣営にだけ見える", () => {
    const r = resolveTurn(state(art(), ger("g", 6000, 6500)), [], wideCtx, [mission()]);
    expect(viewForSide(r.state, "us").fireMissions).toHaveLength(1);
    expect(viewForSide(r.state, "de").fireMissions).toEqual([]);
  });
});

describe("観測射撃", () => {
  const D = wideCtx.rules.combat.observedFireDelayMinutes!;
  it("今見えている敵の近くへの砲撃は、要請したターンのうちに数分後から着弾する", () => {
    // 前のターンに見つけておく(観測役の歩兵を敵の近くに置く)
    const s0 = state(art(), inf("obs", 3000, 2300, { formation: "deployed" }), ger("g", 3000, 3000, { formation: "deployed" }));
    const s1 = resolveTurn(s0, [], wideCtx).state;
    expect(viewForSide(s1, "us").contacts.some((c) => c.currentLevel > 0)).toBe(true);
    const r = resolveTurn(s1, [], wideCtx, [mission({ x: 3000, y: 3000 })]);
    const shots = r.events.filter((e) => e.unitId === "art" && e.type === "fired");
    expect(shots.length).toBe(wideCtx.turnSeconds / wideCtx.stepSeconds - D / (wideCtx.stepSeconds / 60));
    expect(Math.min(...shots.map((e) => e.t)) - s1.time).toBeGreaterThan(D * 60);
    expect(r.state.fireMissions).toEqual([]);
  });

  it("見えていない地点への砲撃は、今どおり次のターンに着弾する", () => {
    const s0 = state(art(), ger("g", 6000, 6500, { formation: "deployed" }));
    const r = resolveTurn(s0, [], wideCtx, [mission()]);
    expect(r.events.some((e) => e.unitId === "art" && e.type === "fired")).toBe(false);
    expect(r.state.fireMissions).toHaveLength(1);
  });
});
