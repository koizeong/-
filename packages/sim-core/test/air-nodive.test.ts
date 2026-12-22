import { describe, expect, it } from "vitest";
import { bombHitMultiplier, buildScenario, diveCapable, hasDiveBrakes, packageMemberMission, validateAirOrder } from "../src/index.js";
import { loadPacks, loadScenarioJson } from "./helpers.js";

const packs = loadPacks();

describe("急降下爆撃の装備のない攻撃機は急降下爆撃に出せない(ユーザー判断 2026-12)", () => {
  const sc = buildScenario(loadScenarioJson("malaya-sea-1941-12-10"), packs);
  if (!sc.ok) throw new Error(sc.errors.join("\n"));
  const ctx = sc.value.ctx;
  const s = sc.value.start(1);
  const m = new Map(s.units.map((u) => [u.id, u]));

  it("陸攻・B-17・He 111 などは急降下爆撃のできない機種(兵装を積み替えた編制表も)", () => {
    expect(diveCapable("lb-g3m-bomb-9", ctx)).toBe(false);
    expect(diveCapable("lb-g4m-torp-26", ctx)).toBe(false);
    for (const id of Object.keys(ctx.toes.toes).filter((k) => k.startsWith("lb-g3m-torp-17@"))) expect(diveCapable(id, ctx)).toBe(false);
    expect(diveCapable("lb-sbd-12", ctx)).toBe(true);
    // 装備のない攻撃機(ハドソン)は出せない。戦闘機は書かなくても出せる
    expect(diveCapable("lb-hudson-9", ctx)).toBe(false);
    expect(Object.entries(ctx.toes.toes).some(([id, t]) => t.air?.role === "fighter" && t.air.diveCapable === undefined && diveCapable(id, ctx))).toBe(true);
  });

  it("確かめ:急降下爆撃の任務は弾き、水平爆撃・任務なしは通る。攻撃隊の役割にも急降下爆撃を付けない", () => {
    const g = m.get("jp-genzan-b")!;
    const ship = s.units.find((u) => u.id === "uk-repulse")!;
    expect(validateAirOrder(g, { kind: "strike", target: "uk-repulse", mission: "dive" }, m, ctx, s.intel)).toMatch(/急降下爆撃ができません/);
    const why = (mission?: string) => validateAirOrder(g, { kind: "strike", target: "uk-repulse", ...(mission ? { mission } : {}) }, m, ctx, s.intel);
    expect(why("dive")).not.toBeNull();
    // 水平爆撃・任務なしは急降下の理由では弾かない(目標の見え方など別の理由はありうる)
    expect(why("level") ?? "").not.toMatch(/急降下/);
    expect(why() ?? "").not.toMatch(/急降下/);
    expect(packageMemberMission(g, ship, { targets: "primary", fighters: "escort", abort: "none" }, ctx)).toBeUndefined();
  });

  it("期待挙動:ダイブブレーキのない戦闘機も急降下爆撃に出せるが、急降下爆撃機より当たりにくい", () => {
    const fighter = Object.entries(ctx.toes.toes).find(([, t]) => t.air?.role === "fighter" && t.air.diveCapable === undefined)![0];
    expect(diveCapable(fighter, ctx)).toBe(true);
    expect(hasDiveBrakes(fighter, ctx)).toBe(false);
    const ship = s.units.find((u) => u.id === "uk-repulse")!;
    const g = (toe: string, dive: boolean) => ({ ...m.get("jp-genzan-b")!, toe, air: { ...m.get("jp-genzan-b")!.air!, ...(dive ? { dive: true } : {}) } });
    const sbd = bombHitMultiplier(g("lb-sbd-12", true), ship, ctx);
    const fb = bombHitMultiplier(g(fighter, true), ship, ctx);
    expect(fb).toBeCloseTo(sbd * ctx.rules.airGroups!.ordnance!.diveWithoutBrakesMultiplier!, 6);
    expect(fb).toBeLessThan(sbd);
    // 急降下爆撃の任務でなければ倍率はかからない
    expect(bombHitMultiplier(g(fighter, false), ship, ctx)).toBeCloseTo(sbd, 6);
  });
});
