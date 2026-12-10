import { describe, expect, it } from "vitest";
import { applyBomb, applyTorpedo, buildScenario, deckClosed, Rng, stepHull, type SimContext } from "../src/index.js";
import { torpedoExposureMultiplier, torpedoSpeedMultiplier } from "../src/air-groups.js";
import { loadPacks, loadScenarioJson, unwrap } from "./helpers.js";

/** 空母の飛行甲板の穴と航空ガソリンの気化(naval.damage.flightDeck・avgas。ユーザー判断 2026-12-10) */
describe("空母の損害", () => {
  const sc = unwrap(buildScenario(loadScenarioJson("coral-sea-1942-05-08"), loadPacks()));
  const carrier = () => structuredClone(sc.start(1).units.find((u) => u.id === "us-lexington")!);
  const cruiser = () => structuredClone(sc.start(1).units.find((u) => u.id === "us-minneapolis")!);

  it("期待挙動:爆弾が飛行甲板に穴を開けると発着艦できず、応急でふさぐと戻る。巡洋艦には穴を開けない", () => {
    const u = carrier();
    const rng = Rng.fromSeed(1);
    // 甲板・艦首・艦尾に当たるまで落とす(上部構造・砲に当たった弾は穴を開けない)
    for (let i = 0; i < 20 && !u.hull?.flightDeck; i++) applyBomb(u, 250, 50, 0, sc.ctx, rng);
    expect(u.hull?.flightDeck).toBeGreaterThan(0);
    expect(deckClosed(u, sc.ctx)).toBe(true);
    let minutes = 0;
    while (deckClosed(u, sc.ctx) && minutes < 600) {
      stepHull(u, 1, sc.ctx);
      minutes++;
    }
    expect(minutes).toBeGreaterThan(5);
    expect(deckClosed(u, sc.ctx)).toBe(false);
    const c = cruiser();
    for (let i = 0; i < 10; i++) applyBomb(c, 250, 50, 0, sc.ctx, rng);
    expect(c.hull?.flightDeck ?? 0).toBe(0);
  });

  it("期待挙動:爆弾を多く受けた空母ほど長く発着艦できない", () => {
    const closedMinutes = (bombs: number) => {
      let total = 0;
      for (let k = 0; k < 40; k++) {
        const u = carrier();
        const rng = Rng.fromSeed(100 + k);
        for (let i = 0; i < bombs; i++) applyBomb(u, 250, 50, 0, sc.ctx, rng);
        for (let m = 0; m < 400 && u.strength > 0; m++) {
          if (deckClosed(u, sc.ctx)) total++;
          stepHull(u, 1, sc.ctx);
        }
      }
      return total;
    };
    expect(closedMinutes(3)).toBeGreaterThan(closedMinutes(1) * 2);
  });

  it("期待挙動:魚雷で航空ガソリンが気化した空母は、しばらく後に爆発して大きな火災になる", () => {
    const air = sc.ctx.rules.naval!.damage!;
    const ctx: SimContext = { ...sc.ctx, rules: { ...sc.ctx.rules, naval: { ...sc.ctx.rules.naval!, damage: { ...air, avgas: { ...air.avgas!, torpedoChance: 1 } } } } };
    const u = carrier();
    const rng = Rng.fromSeed(3);
    applyTorpedo(u, 205, 1, true, 0, ctx, rng);
    expect(u.hull?.vaporSec).toBeGreaterThan(0);
    const fireBefore = u.hull!.fire;
    let exploded = false;
    for (let m = 0; m < air.avgas!.maxMinutes + 1 && !exploded; m++) exploded = stepHull(u, 1, ctx).events.some((e) => e.kind === "avgasExplosion");
    expect(exploded).toBe(true);
    expect(u.hull!.fire).toBeGreaterThan(fireBefore + 0.5);
    expect(deckClosed(u, ctx)).toBe(true);
  });
});

/** 飛行甲板の当たり所と、航空魚雷の雷速・投下の速さ(ユーザー判断 2026-12-10) */
describe("当たり所と航空魚雷", () => {
  const sc = unwrap(buildScenario(loadScenarioJson("coral-sea-1942-05-08"), loadPacks()));
  const carrier = () => structuredClone(sc.start(1).units.find((u) => u.id === "us-lexington")!);
  const closedAfterOneBomb = (kg: number, ctx: SimContext, seeds = 300) => {
    let total = 0;
    for (let k = 0; k < seeds; k++) {
      const u = carrier();
      const rng = Rng.fromSeed(500 + k);
      // 甲板に当たるまで(上部構造・砲に当たった弾は数えない)
      for (let i = 0; i < 30 && !u.hull?.flightDeck; i++) applyBomb(u, kg, 100, 0, ctx, rng);
      for (let m = 0; m < 400 && deckClosed(u, ctx); m++) {
        total++;
        stepHull(u, 1, ctx);
      }
    }
    return total / seeds;
  };
  const onlyZone = (name: string): SimContext => {
    const d = sc.ctx.rules.naval!.damage!;
    const fd = d.flightDeck!;
    return { ...sc.ctx, rules: { ...sc.ctx.rules, naval: { ...sc.ctx.rules.naval!, damage: { ...d, flightDeck: { ...fd, zones: fd.zones!.map((z) => ({ ...z, share: z.name === name ? 1 : 0 })), endsMultiplier: fd.zones!.find((z) => z.name === name)!.multiplier } } } } };
  };

  it("期待挙動:発着艦できなくなる時間は、爆弾の重さより当たった場所で大きく変わる", () => {
    const light = closedAfterOneBomb(250, sc.ctx);
    const heavy = closedAfterOneBomb(454, sc.ctx);
    // 重さ(1.8倍)の差は小さい
    expect(heavy).toBeLessThan(light * 1.4);
    // 昇降機と甲板の端の差は大きい
    const elevator = closedAfterOneBomb(250, onlyZone("elevator"), 60);
    const ends = closedAfterOneBomb(250, onlyZone("ends"), 60);
    expect(elevator).toBeGreaterThan(60);
    // 甲板の端の1発では穴で止まらない(火災で止まることはまれにある)
    expect(ends).toBeLessThan(5);
  });

  it("期待挙動:遅い Mk 13 は九一式より当たりにくく、投下の遅い分だけ長く対空砲火に撃たれる", () => {
    const w = sc.ctx.weapons.weapons;
    const t91 = w["b5n_torpedo"]!.airOrdnance!;
    const mk13 = w["us_torpedo"]!.airOrdnance!;
    expect(torpedoSpeedMultiplier(mk13, sc.ctx)).toBeLessThan(torpedoSpeedMultiplier(t91, sc.ctx) * 0.75);
    const units = sc.start(1).units;
    const vt = units.find((u) => u.id === "us-lexington-vt2")!;
    const jvt = units.find((u) => u.id === "jp-shokaku-vt")!;
    expect(torpedoExposureMultiplier(vt, sc.ctx)).toBeGreaterThan(torpedoExposureMultiplier(jvt, sc.ctx) * 1.3);
  });
});
