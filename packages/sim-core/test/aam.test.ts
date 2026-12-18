import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  aamDamage,
  aamPk,
  createUnit,
  detectionRange,
  launchAams,
  parseRulePack,
  parseTerrainMap,
  parseToePack,
  parseWeaponPack,
  resolveAams,
  Rng,
  TerrainMap,
  updateAirIdentification,
  type AamSalvo,
  type SimContext,
  type Unit,
} from "../src/index.js";
import { ctx as baseCtx, unwrap, withoutFatigue } from "./helpers.js";

/** 空対空の誘導弾(BVR2。air-missiles.ts、docs/research/bvr.md) */
const load = (rel: string) => JSON.parse(readFileSync(new URL(`../../../data/${rel}`, import.meta.url), "utf-8"));
const coldWar = unwrap(parseRulePack(load("rulepacks/cold-war.json")));
const navalToes = unwrap(parseToePack(load("toe/naval-generic.json")));
const navalWeapons = unwrap(parseWeaponPack(load("weapons/naval-generic.json")));
const dd = navalToes.toes["gen_dd"]!;
const fighterBase = navalToes.toes["air_fighter_group"]!;
const bomberBase = navalToes.toes["air_dive_bomber_group"]!;

const base = { bands: [{ maxRangeM: 1, power: 0 }], effectiveness: { soft: 0, armored: 0 }, indirect: false, ammoPerMin: 0, suppression: 0, antiAir: 0 };
const sparrow = { ...base, name: "試験のセミアクティブ", aam: { rangeM: 50000, minRangeM: 1000, speedMps: 800, guidance: "semiActive", pk: 0.6, reliability: 1 } };
const phoenix = { ...base, name: "試験のアクティブ", aam: { rangeM: 150000, minRangeM: 5000, speedMps: 1000, guidance: "active", pk: 0.6, reliability: 1 } };
const winder = { ...base, name: "試験の赤外線", aam: { rangeM: 15000, minRangeM: 500, speedMps: 700, guidance: "ir", pk: 0.7, reliability: 1 } };

const fighter = (w: string, radar?: { lookUpM: number; lookDownM: number }) => ({
  ...fighterBase,
  name: `試験の戦闘機(${w})`,
  elements: [{ ...fighterBase.elements[0]!, count: 4, weapons: [{ weapon: w, count: 2 }] }],
  air: { ...fighterBase.air!, ...(radar ? { radar } : {}) },
});
const bomber = { ...bomberBase, name: "試験の爆撃機隊(10機)", elements: [{ ...bomberBase.elements[0]!, count: 10 }] };
const lowBomber = { ...bomber, name: "試験の低く飛ぶ爆撃機隊", air: { ...bomber.air!, altitude: "low" } };
const aewShip = { ...dd, name: "試験の対空捜索電探の艦", airSearchRadarM: 300000 };

const aamRules = { launchRangeShare: 0.8, salvoPerAircraft: 1, rangeFalloff: 0.5, evade: {}, training: {}, vidRangeM: 10000, identifyChancePerMin: 1, relaunchMinutes: 2, samSalvo: 2, inFlightPerAircraft: 2 };
const terrain = new TerrainMap(unwrap(parseTerrainMap({ cellSizeM: 2000, legend: { "~": "sea" }, rows: Array.from({ length: 150 }, () => "~".repeat(150)) })));
const makeCtx = (roe: Record<string, "vid" | "bvr" | "free">, aam: object = aamRules): SimContext =>
  withoutFatigue({
    ...baseCtx,
    rules: { ...baseCtx.rules, airGroups: { ...coldWar.airGroups!, aam: aam as never } },
    scenario: { ...baseCtx.scenario, airRoe: roe },
    terrain,
    weapons: { ...baseCtx.weapons, weapons: { ...baseCtx.weapons.weapons, ...navalWeapons.weapons, t_sparrow: sparrow as never, t_phoenix: phoenix as never, t_winder: winder as never } },
    toes: {
      ...baseCtx.toes,
      toes: {
        ...baseCtx.toes.toes,
        ...navalToes.toes,
        t_f_sarh: fighter("t_sparrow", { lookUpM: 80000, lookDownM: 20000 }) as never,
        t_f_arh: fighter("t_phoenix", { lookUpM: 180000, lookDownM: 120000 }) as never,
        t_f_ir: fighter("t_winder") as never,
        t_bomber: bomber as never,
        t_low: lowBomber as never,
        t_aew: aewShip as never,
      },
    },
  });

function plane(id: string, side: string, toe: string, x: number, y: number, status = "cap"): Unit {
  const u = createUnit({ id, side, branch: "air_group", toe, pos: { x, y }, facing: 0, stance: "standard", formation: "deployed" });
  u.air = { status, overId: id, targetId: "x", point: { x, y } } as unknown as NonNullable<Unit["air"]>;
  return u;
}
function ship(id: string, side: string, toe: string, x: number, y: number): Unit {
  return createUnit({ id, side, branch: "naval", toe, pos: { x, y }, facing: 0, stance: "standard", formation: "deployed" });
}

describe("空対空の誘導弾(BVR2)", () => {
  it("期待挙動:交戦規則 free なら、自分の電探で捉えた射程の内の敵に撃つ。電探の外・射程の外には撃たない", () => {
    const ctx = makeCtx({ us: "free" });
    const f = plane("f", "us", "t_f_sarh", 100000, 50000);
    const near = plane("b", "su", "t_bomber", 100000, 50000 + 35000, "outbound");
    const out = launchAams([f, near], [], 0, ctx);
    expect(out.salvos.length).toBe(1);
    expect(out.salvos[0]!.targetId).toBe("b");
    expect(out.salvos[0]!.count).toBe(4);
    expect(f.air!.aamFired!["t_sparrow"]).toBe(4);
    // 射程の 0.8 の外(45 km)は撃たない
    const f2 = plane("f2", "us", "t_f_sarh", 100000, 50000);
    const far = plane("b2", "su", "t_bomber", 100000, 50000 + 45000, "outbound");
    expect(launchAams([f2, far], [], 0, ctx).salvos.length).toBe(0);
    // 電探のない戦闘機は、セミアクティブを撃てない(赤外線は目の届く距離まで)
    const fir = plane("fi", "us", "t_f_ir", 100000, 50000);
    expect(launchAams([fir, plane("b3", "su", "t_bomber", 100000, 62000, "outbound")], [], 0, ctx).salvos.length).toBe(0);
    expect(launchAams([fir, plane("b4", "su", "t_bomber", 100000, 58000, "outbound")], [], 0, ctx).salvos.length).toBe(1);
  });

  it("期待挙動:交戦規則 vid は目で確かめる距離の内でだけ撃つ。bvr は対空捜索電探の識別があれば視程外でも撃つ", () => {
    const vid = makeCtx({ us: "vid" });
    const f = plane("f", "us", "t_f_sarh", 100000, 50000);
    expect(launchAams([f, plane("b", "su", "t_bomber", 100000, 80000, "outbound")], [], 0, vid).salvos.length).toBe(0);
    expect(launchAams([f, plane("b", "su", "t_bomber", 100000, 58000, "outbound")], [], 0, vid).salvos.length).toBe(1);

    const bvr = makeCtx({ us: "bvr" });
    const g = plane("g", "us", "t_f_sarh", 100000, 50000);
    const tgt = plane("t", "su", "t_bomber", 100000, 80000, "outbound");
    // 識別していなければ撃たない
    expect(launchAams([g, tgt], [], 0, bvr).salvos.length).toBe(0);
    // 対空捜索電探の艦が捉えると識別し、撃てる
    const aew = ship("aew", "us", "t_aew", 100000, 20000);
    updateAirIdentification([g, tgt, aew], 60, bvr, Rng.fromSeed(1));
    expect(tgt.air!.idBy).toEqual(["us"]);
    expect(launchAams([g, tgt, aew], [], 0, bvr).salvos.length).toBe(1);
  });

  it("期待挙動:セミアクティブは撃った隊が電探で照らし続けなければ外れる。アクティブは撃ちっ放しで着く", () => {
    const ctx = makeCtx({ us: "free" });
    const f = plane("f", "us", "t_f_sarh", 100000, 50000);
    const b = plane("b", "su", "t_bomber", 100000, 85000, "outbound");
    const salvos: AamSalvo[] = launchAams([f, b], [], 0, ctx).salvos;
    // 撃った隊が背を向けて電探の外へ
    f.pos = { x: 100000, y: -50000 };
    const o = resolveAams(salvos, [f, b], 600, ctx, Rng.fromSeed(2));
    expect(o.hits.length).toBe(0);
    expect(o.missed[0]!.reason).toBe("guidance");
    expect(salvos.length).toBe(0);

    const a = plane("a", "us", "t_f_arh", 100000, 50000);
    const b2 = plane("b2", "su", "t_bomber", 100000, 150000, "outbound");
    const s2 = launchAams([a, b2], [], 0, ctx).salvos;
    expect(s2.length).toBe(1);
    a.pos = { x: 100000, y: -150000 };
    // 着く前は残る
    expect(resolveAams(s2, [a, b2], 10, ctx, Rng.fromSeed(3)).hits.length + s2.length).toBe(1);
    const o2 = resolveAams(s2, [a, b2], 600, ctx, Rng.fromSeed(3));
    expect(o2.missed.every((m) => m.reason !== "guidance")).toBe(true);
  });

  it("期待挙動:遠くから撃つほど当たる見込みは下がり、当たった数だけ機が落ちる", () => {
    const ctx = makeCtx({ us: "free" });
    const f = plane("f", "us", "t_f_arh", 0, 0);
    const b = plane("b", "su", "t_bomber", 0, 0, "outbound");
    const near = aamPk(f, b, phoenix.aam as never, 20000, ctx);
    const far = aamPk(f, b, phoenix.aam as never, 140000, ctx);
    expect(near).toBeGreaterThan(far);
    expect(far).toBeGreaterThan(0);
    // 多くの撃ち合いで、当たりは見込みに近い
    let hits = 0;
    let shots = 0;
    for (let k = 0; k < 200; k++) {
      const a = plane("a", "us", "t_f_arh", 100000, 50000);
      const t = plane("t", "su", "t_bomber", 100000, 110000, "outbound");
      const s = launchAams([a, t], [], 0, ctx).salvos;
      shots += s[0]!.count;
      const pk = s[0]!.pk;
      expect(pk).toBeCloseTo(aamPk(a, t, phoenix.aam as never, 60000, ctx), 6);
      hits += resolveAams(s, [a, t], 1000, ctx, Rng.fromSeed(100 + k)).hits.reduce((x, h) => x + h.hits, 0);
    }
    const expected = aamPk(plane("a", "us", "t_f_arh", 0, 0), plane("t", "su", "t_bomber", 0, 0), phoenix.aam as never, 60000, ctx);
    expect(hits / shots).toBeGreaterThan(expected - 0.07);
    expect(hits / shots).toBeLessThan(expected + 0.07);
    // 10機の隊に2機当たれば戦力2割
    const t = plane("t", "su", "t_bomber", 0, 0, "outbound");
    expect(aamDamage(t, 2, ctx) * ctx.rules.combat.gaugeWeights.strength).toBeCloseTo(0.2, 6);
  });

  it("期待挙動:低く飛ぶ機は機上の電探の見下ろしの距離までしか見つからない", () => {
    const ctx = makeCtx({ us: "free" });
    const f = plane("f", "us", "t_f_sarh", 100000, 50000);
    const high = plane("h", "su", "t_bomber", 100000, 110000, "outbound");
    const low = plane("l", "su", "t_low", 100000, 110000, "outbound");
    expect(detectionRange(f, high, ctx)).toBeGreaterThanOrEqual(80000);
    expect(detectionRange(f, low, ctx)).toBeLessThan(80000);
    expect(launchAams([f, low], [], 0, ctx).salvos.length).toBe(0);
  });

  it("期待挙動:撃った隊は次に撃てる時刻まで撃たず、撃ち尽くせば撃たない", () => {
    const ctx = makeCtx({ us: "free" });
    const f = plane("f", "us", "t_f_sarh", 100000, 50000);
    const b = plane("b", "su", "t_bomber", 100000, 80000, "outbound");
    expect(launchAams([f, b], [], 0, ctx).salvos.length).toBe(1);
    expect(launchAams([f, b], [], 60, ctx).salvos.length).toBe(0);
    expect(launchAams([f, b], [], 120, ctx).salvos.length).toBe(1);
    // 4機 × 2発 = 8発を撃ち尽くした
    expect(launchAams([f, b], [], 240, ctx).salvos.length).toBe(0);
  });
});
