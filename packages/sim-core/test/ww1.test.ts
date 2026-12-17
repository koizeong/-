import { describe, expect, it } from "vitest";
import { buildScenario, createUnit, parseRulePack, parseTerrainMap, resolveTurn, startScenario, TerrainMap, type SimContext, type ToePack } from "../src/index.js";
import { ctx as baseCtx, inf, loadPacks, loadScenarioJson, rules as ww1korea, unitOf, unwrap } from "./helpers.js";
import { readFileSync } from "node:fs";

/**
 * 第一次大戦を第二次と分ける(ユーザー判断 2026-12、docs/research/ww1-tanks-trenches.md):
 * 戦車は遅く、動けば故障・擱座で減り、乗員はすぐ疲れる。塹壕陣地は砲撃に強い
 */
const ww1 = unwrap(parseRulePack(JSON.parse(readFileSync(new URL("../../../data/rulepacks/ww1.json", import.meta.url), "utf8"))));

const map = (ch: string, name: string) =>
  new TerrainMap(unwrap(parseTerrainMap({ cellSizeM: 1000, legend: { [ch]: name }, rows: Array.from({ length: 10 }, () => ch.repeat(30)) })));

/** 汎用の機甲を、第一次大戦の戦車(遅い・故障する・乗員が疲れる)にした写しを足す */
function withWw1Tank(c: SimContext): SimContext {
  const base = c.toes.toes["armor_combat_command"]!;
  const toes: ToePack = {
    ...c.toes,
    toes: { ...c.toes.toes, ww1_tank: { ...base, speedMpm: 89, breakdown: { perKm: 0.025, ditchPerKm: 0.015 }, crewFatigueMultiplier: 1.5 } },
  };
  return { ...c, rules: ww1, toes };
}

const drive = (c: SimContext, toe: string, mode: "march" | "combat" = "march") => {
  const r = resolveTurn(
    startScenario([createUnit(inf("t", 1000, 5000, { branch: "armor", toe, moveMode: mode, formation: mode === "march" ? "column" : "deployed" }))], 1, c),
    [{ unitId: "t", waypoints: [{ x: 29000, y: 5000 }], moveMode: mode }],
    c,
  );
  return { u: unitOf(r.state, "t"), events: r.events };
};

describe("第一次大戦の戦車", () => {
  const plainCtx = withWw1Tank({ ...baseCtx, terrain: map(".", "plain") });

  it("編制表の速さで動き、第二次大戦の機甲よりずっと遅い", () => {
    const ww2 = drive(plainCtx, "armor_combat_command").u.pos.x - 1000;
    const ww1t = drive(plainCtx, "ww1_tank").u.pos.x - 1000;
    expect(ww1t).toBeLessThan(ww2 * 0.5);
    // 縦隊の野外の行軍で 1時間に約5km(最高速度 8km/h の 2/3)。試験のターンは30分
    expect(ww1t).toBeGreaterThan(2300);
    expect(ww1t).toBeLessThan(2800);
  });

  it("動いたぶんだけ故障で戦力を失い、出来事に出る。第二次大戦の機甲は減らない", () => {
    const t = drive(plainCtx, "ww1_tank");
    // 平地で 1km あたり 故障 2.5% + 擱座 1.5% × 0.3
    const km = (t.u.pos.x - 1000) / 1000;
    expect((1 - t.u.strength) / km).toBeCloseTo(0.0295, 2);
    expect(t.events.some((e) => e.unitId === "t" && e.type === "brokeDown")).toBe(true);
    expect(drive(plainCtx, "armor_combat_command").u.strength).toBe(1);
  });

  it("砲弾穴の地帯では遅く、平地より多く擱座する(1km あたり)", () => {
    const crater = withWw1Tank({ ...baseCtx, terrain: map("C", "cratered") });
    const p = drive(plainCtx, "ww1_tank", "combat");
    const c = drive(crater, "ww1_tank", "combat");
    const perKm = (r: typeof p) => (1 - r.u.strength) / ((r.u.pos.x - 1000) / 1000);
    expect(c.u.pos.x).toBeLessThan(p.u.pos.x);
    expect(perKm(c)).toBeGreaterThan(perKm(p) * 1.3);
  });

  it("乗員は第二次大戦の機甲より早く疲れる", () => {
    const a = drive(plainCtx, "armor_combat_command", "combat").u.fatigue;
    const b = drive(plainCtx, "ww1_tank", "combat").u.fatigue;
    expect(b).toBeGreaterThan(a * 1.4);
  });
});

describe("第一次大戦のルールパック", () => {
  it("塹壕陣地・坑道陣地は WWI〜朝鮮より砲撃に強く、前進しながらの射撃は弱い", () => {
    const k = (r: typeof ww1) => r.combat.indirectEntrenchmentDamageTaken!;
    expect(k(ww1)[4]!).toBeLessThan(k(ww1korea)[4]!);
    expect(k(ww1)[5]!).toBeLessThan(k(ww1korea)[5]!);
    expect(ww1.combat.combatMoveFirepowerMultiplier).toBeLessThan(ww1korea.combat.combatMoveFirepowerMultiplier);
    expect(ww1.terrain["cratered"]).toBeDefined();
  });

  it("カンティニーは第一次大戦のルールで読み込み、1ターン解ける", () => {
    const sc = buildScenario(loadScenarioJson("cantigny-1918-05-28"), loadPacks());
    if (!sc.ok) throw new Error(sc.errors.join("\n"));
    expect(sc.value.ctx.rules.id).toBe("ww1");
    expect(sc.value.ctx.toes.toes["fr-ca1-grp-1918"]!.breakdown).toBeDefined();
    const s = sc.value.start(1);
    const r = resolveTurn(s, [], sc.value.ctx);
    expect(r.state.turn).toBe(2);
  });
  it("ベローの森は第一次大戦のルールで読み込み、1ターン解ける", () => {
    const sc = buildScenario(loadScenarioJson("belleau-wood-1918-06-06"), loadPacks());
    if (!sc.ok) throw new Error(sc.errors.join("\n"));
    expect(sc.value.ctx.rules.id).toBe("ww1");
    const r = resolveTurn(sc.value.start(1), [], sc.value.ctx);
    expect(r.state.turn).toBe(2);
  });
  it("ミヒャエル作戦の初日は第一次大戦のルールで読み込み、独軍は試射なしの標定した地点を持つ", () => {
    const sc = buildScenario(loadScenarioJson("michael-1918-03-21"), loadPacks());
    if (!sc.ok) throw new Error(sc.errors.join("\n"));
    expect(sc.value.ctx.rules.id).toBe("ww1");
    expect(sc.value.ctx.scenario.preRegistered?.["de"]?.length ?? 0).toBeGreaterThan(0);
    expect(sc.value.ctx.rules.supply.shells?.basicLoadRounds).toBe(300);
    const r = resolveTurn(sc.value.start(1), [], sc.value.ctx);
    expect(r.state.turn).toBe(2);
  });

  it("アミアンの初日は第一次大戦のルールで読み込み、英の戦車は遅く故障する(ホイペットは Mark V より速い)", () => {
    const sc = buildScenario(loadScenarioJson("amiens-1918-08-08"), loadPacks());
    if (!sc.ok) throw new Error(sc.errors.join("\n"));
    const toes = sc.value.ctx.toes.toes;
    const mk5 = toes["uk-tank-bn-mk5-1918"]!;
    const whippet = toes["uk-tank-bn-whippet-1918"]!;
    expect(mk5.breakdown?.perKm).toBeGreaterThan(0);
    expect(whippet.speedMpm!).toBeGreaterThan(mk5.speedMpm!);
    expect(sc.value.ctx.scenario.preRegistered?.["au"]?.length ?? 0).toBeGreaterThan(0);
    const r = resolveTurn(sc.value.start(1), [], sc.value.ctx);
    expect(r.state.turn).toBe(2);
  });
});

describe("立って前進する歩兵(第一次大戦)", () => {
  // 1918年の独の歩兵連隊(陣地4)が、英の旅団を撃つ。英は 1500m から歩いて渡るか、600m で止まったまま
  const sc = unwrap(buildScenario(loadScenarioJson("somme-1916-07-01"), loadPacks()));
  const plain = new TerrainMap(unwrap(parseTerrainMap({ cellSizeM: 250, legend: { ".": "plain" }, rows: Array.from({ length: 40 }, () => ".".repeat(60)) })));
  const duel = (c: SimContext, advance: boolean, stance = "attack") => {
    const de = createUnit({ id: "de", side: "de", branch: "infantry", toe: "de-ir-1918", pos: { x: 10000, y: 5000 }, facing: 270, stance: "standard", formation: "deployed", entrenchment: 4, strength: 0.6 });
    const br = createUnit({ id: "br", side: "br", branch: "infantry", toe: "uk-inf-bde-1918", pos: { x: advance ? 8500 : 9400, y: 5000 }, facing: 90, stance, formation: "deployed" });
    de.deployProgressSec = br.deployProgressSec = 9999;
    const orders = advance ? [{ unitId: "br", waypoints: [{ x: 10000, y: 5000 }], moveMode: "combat" as const }] : [];
    const r = resolveTurn(startScenario([de, br], 1, c), orders, c);
    const e = r.engagements.find((x) => x.targetId === "br")!;
    return { strength: e.strength, morale: e.morale, advancing: e.situational.find((f) => f.id === "advancing")?.value ?? 1 };
  };
  const ww1Ctx: SimContext = { ...sc.ctx, terrain: plain };
  const ww2Ctx: SimContext = { ...ww1Ctx, rules: ww1korea };

  it("歩いて渡る歩兵は、WWI〜朝鮮のルールより戦力の損害がずっと大きい", () => {
    const a = duel(ww1Ctx, true);
    expect(a.advancing).toBe(16);
    expect(a.strength).toBeGreaterThan(duel(ww2Ctx, true).strength * 3);
  });

  it("士気への打撃は倍率をかけない(倒れる兵が増えても歩き続けた)", () => {
    const a = duel(ww1Ctx, true);
    expect(a.morale / a.strength).toBeLessThan(duel(ww2Ctx, true).morale / duel(ww2Ctx, true).strength / 4);
  });

  it("止まっている部隊と浸透の姿勢には、大きな倍率をかけない", () => {
    expect(duel(ww1Ctx, false).advancing).toBe(1);
    expect(duel(ww1Ctx, true, "infiltrate").advancing).toBe(4);
  });
});
