import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  applyOrders,
  createUnit,
  launchAams,
  parseRulePack,
  parseTerrainMap,
  parseToePack,
  parseWeaponPack,
  resolveAams,
  Rng,
  TerrainMap,
  validateAirOrder,
  type SimContext,
  type Unit,
} from "../src/index.js";
import { ctx as baseCtx, unwrap, withoutFatigue } from "./helpers.js";

/** 航空戦だけの作戦のための仕組み(BVR3。docs/research/bvr.md):動かない施設・地上の地対空誘導弾・早期警戒機の周回・機種ごとの滞空 */
const load = (rel: string) => JSON.parse(readFileSync(new URL(`../../../data/${rel}`, import.meta.url), "utf-8"));
const coldWar = unwrap(parseRulePack(load("rulepacks/cold-war.json")));
const navalToes = unwrap(parseToePack(load("toe/naval-generic.json")));
const navalWeapons = unwrap(parseWeaponPack(load("weapons/naval-generic.json")));
const fighterBase = navalToes.toes["air_fighter_group"]!;
const bomberBase = navalToes.toes["air_dive_bomber_group"]!;
const scoutBase = navalToes.toes["air_scout_group"] ?? fighterBase;
const infantry = baseCtx.toes.toes["infantry_battalion"]!;

const base = { bands: [{ maxRangeM: 1, power: 0 }], effectiveness: { soft: 0, armored: 0 }, indirect: false, ammoPerMin: 0, suppression: 0, antiAir: 0 };
const hawk = { ...base, name: "試験の地対空(セミアクティブ)", antiAirAltitude: "both", aam: { rangeM: 40000, minRangeM: 1000, speedMps: 800, guidance: "semiActive", pk: 0.5, reliability: 1 } };
const chap = { ...base, name: "試験の地対空(低い所だけ・赤外線)", antiAirAltitude: "low", aam: { rangeM: 6000, minRangeM: 500, speedMps: 600, guidance: "ir", pk: 0.5, reliability: 1 } };

const site = (w: string, radarM?: number, extra: object = {}) => ({
  ...infantry,
  name: `試験の陣地(${w})`,
  fixedSite: true,
  ...(radarM ? { airSearchRadarM: radarM } : {}),
  elements: [{ ...infantry.elements[0]!, count: 4, weapons: [{ weapon: w, count: 3 }] }],
  ...extra,
});
const bomber = { ...bomberBase, name: "試験の爆撃機隊(10機)", elements: [{ ...bomberBase.elements[0]!, count: 10 }] };
const high = { ...bomber, name: "試験の高く飛ぶ爆撃機隊", air: { ...bomber.air!, altitude: "high" } };
const low = { ...bomber, name: "試験の低く飛ぶ爆撃機隊", air: { ...bomber.air!, altitude: "low" } };
const jet = { ...fighterBase, name: "試験のジェット戦闘機", air: { ...fighterBase.air!, capMinutes: 40, turnaroundMinutes: 30 } };
const aew = { ...scoutBase, name: "試験の早期警戒機", airSearchRadarM: 300000, air: { ...scoutBase.air!, role: "scout" } };
const scout = { ...scoutBase, name: "試験の索敵機", air: { ...scoutBase.air!, role: "scout" } };

const aamRules = { launchRangeShare: 0.8, salvoPerAircraft: 1, rangeFalloff: 0.5, evade: {}, training: {}, vidRangeM: 10000, identifyChancePerMin: 1, relaunchMinutes: 2, samSalvo: 2, inFlightPerAircraft: 2 };
const terrain = new TerrainMap(unwrap(parseTerrainMap({ cellSizeM: 2000, legend: { ".": "plain" }, rows: Array.from({ length: 150 }, () => ".".repeat(150)) })));
const ctx: SimContext = withoutFatigue({
  ...baseCtx,
  rules: { ...baseCtx.rules, airGroups: { ...coldWar.airGroups!, aam: aamRules as never } },
  scenario: { ...baseCtx.scenario, airRoe: { us: "free", su: "free" } },
  terrain,
  weapons: { ...baseCtx.weapons, weapons: { ...baseCtx.weapons.weapons, ...navalWeapons.weapons, t_hawk: hawk as never, t_chap: chap as never } },
  toes: {
    ...baseCtx.toes,
    toes: {
      ...baseCtx.toes.toes,
      ...navalToes.toes,
      t_hawk_site: site("t_hawk", 60000) as never,
      t_hawk_lookdown: site("t_hawk", 60000, { airSearchLookDown: true }) as never,
      t_chap_site: site("t_chap") as never,
      t_high: high as never,
      t_low: low as never,
      t_jet: jet as never,
      t_aew: aew as never,
      t_scout: scout as never,
    },
  },
});

function plane(id: string, side: string, toe: string, x: number, y: number, status = "outbound"): Unit {
  const u = createUnit({ id, side, branch: "air_group", toe, pos: { x, y }, facing: 0, stance: "standard", formation: "deployed" });
  u.air = { status, targetId: "x", point: { x, y } } as unknown as NonNullable<Unit["air"]>;
  return u;
}
function ground(id: string, side: string, toe: string, x: number, y: number): Unit {
  return createUnit({ id, side, branch: "infantry", toe, pos: { x, y }, facing: 0, stance: "standard", formation: "deployed" });
}

describe("航空戦だけの作戦の仕組み(BVR3)", () => {
  it("期待挙動:地上の地対空誘導弾の陣地は、自分の対空捜索電探で捉えた射程の内の機を撃つ(1度に samSalvo 発、通り過ぎる機も)", () => {
    const s = ground("s", "us", "t_hawk_site", 100000, 100000);
    const b = plane("b", "su", "t_high", 100000, 130000);
    const out = launchAams([s, b], [], 0, ctx);
    expect(out.salvos.length).toBe(1);
    expect(out.salvos[0]!.count).toBe(2);
    expect(s.sam!.aamFired!["t_hawk"]).toBe(2);
    // 射程の 0.8 の外は撃たない
    const s2 = ground("s2", "us", "t_hawk_site", 100000, 100000);
    expect(launchAams([s2, plane("b2", "su", "t_high", 100000, 135000)], [], 0, ctx).salvos.length).toBe(0);
  });

  it("期待挙動:低く飛ぶ機は地上の電探の水平線に隠れて遠くでは捉えられない(見下ろしの電探なら捉える)", () => {
    const s = ground("s", "us", "t_hawk_site", 100000, 100000);
    expect(launchAams([s, plane("b", "su", "t_low", 100000, 125000)], [], 0, ctx).salvos.length).toBe(0);
    const s2 = ground("s2", "us", "t_hawk_lookdown", 100000, 100000);
    expect(launchAams([s2, plane("b2", "su", "t_low", 100000, 125000)], [], 0, ctx).salvos.length).toBe(1);
  });

  it("期待挙動:低い所だけの武器は高く飛ぶ機を撃たない。電探のない赤外線の陣地は目の届く距離で撃つ", () => {
    const s = ground("s", "us", "t_chap_site", 100000, 100000);
    expect(launchAams([s, plane("b", "su", "t_high", 100000, 104000)], [], 0, ctx).salvos.length).toBe(0);
    expect(launchAams([s, plane("b2", "su", "t_low", 100000, 104000)], [], 0, ctx).salvos.length).toBe(1);
  });

  it("期待挙動:セミアクティブの陣地は、撃った陣地が潰れると誘導が切れて外れる", () => {
    const s = ground("s", "us", "t_hawk_site", 100000, 100000);
    const b = plane("b", "su", "t_high", 100000, 125000);
    const salvos = launchAams([s, b], [], 0, ctx).salvos;
    s.strength = 0;
    const o = resolveAams(salvos, [s, b], 600, ctx, Rng.fromSeed(1));
    expect(o.missed[0]!.reason).toBe("guidance");
  });

  it("期待挙動:動かない施設は動く命令を受けない(向きや姿勢は受ける)", () => {
    const s = ground("s", "us", "t_hawk_site", 100000, 100000);
    const units = new Map([[s.id, s]]);
    const rej = applyOrders(units, [{ unitId: "s", waypoints: [{ x: 110000, y: 100000 }] }], ctx);
    expect(rej.length).toBe(1);
    expect(rej[0]!.reason).toMatch(/動かない施設/);
    expect(applyOrders(units, [{ unitId: "s", facingOnArrival: 90, waypoints: [] }], ctx).length).toBe(0);
  });

  it("期待挙動:早期警戒機は守るものの上を周回できる。ただの索敵機はできない", () => {
    const s = ground("s", "us", "t_hawk_site", 100000, 100000);
    const e = plane("e", "us", "t_aew", 100000, 100000, "ready");
    (e.air as { basePos?: { x: number; y: number } }).basePos = { x: 100000, y: 100000 };
    const c = plane("c", "us", "t_scout", 100000, 100000, "ready");
    (c.air as { basePos?: { x: number; y: number } }).basePos = { x: 100000, y: 100000 };
    const units = new Map([s, e, c].map((u) => [u.id, u]));
    expect(validateAirOrder(e, { kind: "cap", over: "s" }, units, ctx, {})).toBeNull();
    expect(validateAirOrder(c, { kind: "cap", over: "s" }, units, ctx, {})).toMatch(/戦闘機だけ/);
  });
});
