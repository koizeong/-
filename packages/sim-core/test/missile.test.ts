import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  advanceMissiles,
  launchAirMissiles,
  airMissiles,
  stepAirGroups,
  createUnit,
  launchMissiles,
  detectionLevel,
  parseRulePack,
  parseTerrainMap,
  parseToePack,
  parseWeaponPack,
  Rng,
  TerrainMap,
  type MissileSalvo,
  type SimContext,
  type Unit,
} from "../src/index.js";
import { ctx as baseCtx, unwrap, withoutFatigue } from "./helpers.js";

/** 対艦誘導弾(CW6。sea/missile.ts)。冷戦のルールパックの naval.missiles と試験の艦で確かめる */
const load = (rel: string) => JSON.parse(readFileSync(new URL(`../../../data/${rel}`, import.meta.url), "utf-8"));
const coldWar = unwrap(parseRulePack(load("rulepacks/cold-war.json")));
const navalToes = unwrap(parseToePack(load("toe/naval-generic.json")));
const navalWeapons = unwrap(parseWeaponPack(load("weapons/naval-generic.json")));
const dd = navalToes.toes["gen_dd"]!;

const styx = { name: "試験の対艦誘導弾", bands: [{ maxRangeM: 1, power: 0 }], effectiveness: { soft: 0, armored: 0 }, indirect: false, ammoPerMin: 0, suppression: 0, antiAir: 0, missile: { rangeM: 80000, speedMps: 300, warheadKg: 450, penMm: 50, seekerRangeM: 15000, seaSkimming: false, reliability: 1 } };
const skimmer = { ...styx, name: "試験の海面すれすれの誘導弾", missile: { ...styx.missile, seaSkimming: true } };
const launcher = { ...dd, name: "試験の誘導弾艦", ship: { ...dd.ship!, batteries: [...dd.ship!.batteries, { weapon: "t_styx", guns: 4, bow: 4, beam: 4, stern: 4 }, { weapon: "t_skim", guns: 4, bow: 4, beam: 4, stern: 4 }] } };
const skimLauncher = { ...dd, name: "試験の誘導弾艦(海面すれすれ)", ship: { ...dd.ship!, batteries: [...dd.ship!.batteries, { weapon: "t_skim", guns: 8, bow: 8, beam: 8, stern: 8 }] } };
const styxLauncher = { ...dd, name: "試験の誘導弾艦(高く飛ぶ)", ship: { ...dd.ship!, batteries: [...dd.ship!.batteries, { weapon: "t_styx", guns: 8, bow: 8, beam: 8, stern: 8 }] } };
const defended = { ...dd, name: "試験の防空艦", ship: { ...dd.ship!, missileDefense: [{ name: "艦対空誘導弾", kind: "area" as const, rangeM: 40000, perMin: 2, pk: 0.6 }, { name: "機関砲", kind: "point" as const, rangeM: 2000, perMin: 2, pk: 0.5 }] } };
const chaffShip = { ...dd, name: "試験のチャフの艦", ship: { ...dd.ship!, chaff: true } };
const bomberBase = navalToes.toes["air_dive_bomber_group"]!;
const missileBomber = { ...bomberBase, name: "試験の誘導弾の爆撃機隊(10機)", elements: [{ ...bomberBase.elements[0]!, count: 10, weapons: [{ weapon: "t_styx", count: 1 }] }] };
const radarShip = { ...dd, name: "試験の対空捜索電探の艦", airSearchRadarM: 300000 };
const fighterBase = navalToes.toes["air_fighter_group"]!;
const big = { ...dd, name: "試験の大きな艦", ship: { ...dd.ship!, displacementT: 30000 } };

const terrain = new TerrainMap(unwrap(parseTerrainMap({ cellSizeM: 1000, legend: { "~": "sea" }, rows: Array.from({ length: 120 }, () => "~".repeat(120)) })));
const ctx: SimContext = withoutFatigue({
  ...baseCtx,
  rules: { ...baseCtx.rules, naval: { ...baseCtx.rules.naval!, missiles: coldWar.naval!.missiles! }, airGroups: coldWar.airGroups! },
  terrain,
  weapons: { ...baseCtx.weapons, weapons: { ...baseCtx.weapons.weapons, ...navalWeapons.weapons, t_styx: styx as never, t_skim: skimmer as never } },
  toes: {
    ...baseCtx.toes,
    toes: { ...baseCtx.toes.toes, ...navalToes.toes, t_launcher: launcher as never, t_skim_l: skimLauncher as never, t_styx_l: styxLauncher as never, t_def: defended as never, t_chaff: chaffShip as never, t_big: big as never, t_bomber: missileBomber as never, t_radar: radarShip as never, t_fighter: fighterBase as never },
  },
});

function ship(id: string, side: string, toe: string, x: number, y: number): Unit {
  return createUnit({ id, side, branch: "naval", toe, pos: { x, y }, facing: 0, stance: "standard", formation: "deployed" });
}

/** 誘導弾が着くか尽きるまで進めて、当たった数を返す */
function fly(salvos: MissileSalvo[], units: Unit[], rng: Rng) {
  let hits = 0;
  let intercepted = 0;
  let decoyed = 0;
  const locked: string[] = [];
  for (let i = 0; i < 30 && salvos.length; i++) {
    for (const s of salvos) if (s.target && !locked.includes(s.target)) locked.push(s.target);
    const o = advanceMissiles(salvos, units, ctx, rng);
    hits += o.hits.reduce((a, h) => a + h.hits, 0);
    intercepted += o.intercepted.reduce((a, h) => a + h.count, 0);
    decoyed += o.decoyed.reduce((a, h) => a + h.count, 0);
  }
  return { hits, intercepted, decoyed, locked };
}

/** 同じ撃ち合いを n 回繰り返して当たりを数える */
function trials(n: number, launcherToe: string, targetToe: string) {
  let hits = 0;
  let intercepted = 0;
  let decoyed = 0;
  for (let k = 0; k < n; k++) {
    const a = ship("a", "su", launcherToe, 60000, 10000);
    const t = ship("t", "us", targetToe, 60000, 60000);
    const picket = ship("p", "su", "gen_dd", 60000, 50000);
    const { salvos } = launchMissiles([a, t, picket], [], 0, ctx);
    const f = fly(salvos, [a, t, picket], Rng.fromSeed(1000 + k));
    hits += f.hits;
    intercepted += f.intercepted;
    decoyed += f.decoyed;
  }
  return { hits, intercepted, decoyed };
}

describe("対艦誘導弾", () => {
  it("冷戦のルールパックに対艦誘導弾の決まりがある", () => {
    expect(coldWar.naval?.missiles?.terminalHit).toBeGreaterThan(0);
  });

  it("期待挙動:自艦に見えない水平線の向こうの艦も、味方の艦が見ていれば撃てる。誰も見ていなければ撃たない", () => {
    const a = ship("a", "su", "t_launcher", 60000, 10000);
    const t = ship("t", "us", "gen_dd", 60000, 60000);
    const picket = ship("p", "su", "gen_dd", 60000, 52000);
    const seen = launchMissiles([a, t, picket], [], 0, ctx);
    expect(seen.launched.length).toBe(1);
    expect(seen.launched[0]!.targetId).toBe("t");
    expect(seen.launched[0]!.count).toBe(ctx.rules.naval!.missiles!.salvoPerShip);
    const a2 = ship("a", "su", "t_launcher", 60000, 10000);
    const alone = launchMissiles([a2, ship("t", "us", "gen_dd", 60000, 60000)], [], 0, ctx);
    expect(alone.launched.length).toBe(0);
  });

  it("期待挙動:撃ち方待ての艦は撃たず、撃った艦は装填の時間まで次を撃たない", () => {
    const a = ship("a", "su", "t_launcher", 60000, 10000);
    const t = ship("t", "us", "gen_dd", 60000, 60000);
    const picket = ship("p", "su", "gen_dd", 60000, 52000);
    expect(launchMissiles([a, t, picket], [], 0, ctx, () => "hold").launched.length).toBe(0);
    expect(launchMissiles([a, t, picket], [], 0, ctx).launched.length).toBe(1);
    expect(launchMissiles([a, t, picket], [], 60, ctx).launched.length).toBe(0);
    expect(a.missileLoad!.left["t_styx"]).toBe(4 - 2);
  });

  it("期待挙動:守りのない艦にはほとんど当たり、艦隊の防空と自艦の防空のある艦には当たりにくい", () => {
    const open = trials(100, "t_styx_l", "gen_dd");
    const def = trials(100, "t_styx_l", "t_def");
    expect(open.hits).toBeGreaterThan(200 * 0.7);
    expect(def.intercepted).toBeGreaterThan(0);
    expect(def.hits).toBeLessThan(open.hits * 0.7);
  });

  it("期待挙動:海面すれすれの誘導弾は、高く飛ぶ誘導弾より艦隊の防空に落とされにくい", () => {
    const high = trials(100, "t_styx_l", "t_def");
    const low = trials(100, "t_skim_l", "t_def");
    expect(low.intercepted).toBeLessThan(high.intercepted);
    expect(low.hits).toBeGreaterThan(high.hits);
  });

  it("期待挙動:チャフを持つ艦には、それる誘導弾がある", () => {
    const c = trials(100, "t_styx_l", "t_chaff");
    const open = trials(100, "t_styx_l", "gen_dd");
    expect(c.decoyed).toBeGreaterThan(0);
    expect(c.hits).toBeLessThan(open.hits);
  });

  it("期待挙動:誘導弾は狙った点の近くのいちばん大きな艦を捉える(敵味方を見分けないが、撃った陣営の艦は除く)", () => {
    const a = ship("a", "su", "t_styx_l", 60000, 10000);
    const t = ship("t", "us", "gen_dd", 60000, 60000);
    const cv = ship("cv", "us", "t_big", 60500, 59000);
    const picket = ship("p", "su", "gen_dd", 60000, 52000);
    const units = [a, t, cv, picket];
    // 小さな艦を狙って撃つ(大きな艦はまだ誰も見ていない)
    const known = launchMissiles([a, t, picket], [], 0, ctx);
    expect(known.launched[0]!.targetId).toBe("t");
    const f = fly(known.salvos, units, Rng.fromSeed(7));
    expect(f.locked).toContain("cv");
    expect(f.locked).not.toContain("p");
  });

  it("期待挙動:誘導弾を積んだ航空隊は、誘導弾の届く所で撃って帰り、目標の上(対空砲火の内)へは入らない", () => {
    const g = createUnit({ id: "g", side: "su", branch: "air_group", toe: "t_bomber", pos: { x: 60000, y: 0 }, facing: 0, stance: "standard", formation: "deployed" });
    g.air = { status: "outbound", targetId: "t", point: { x: 60000, y: 100000 } } as unknown as NonNullable<Unit["air"]>;
    const t = ship("t", "us", "gen_dd", 60000, 100000);
    const picket = ship("p", "su", "gen_dd", 60000, 92000);
    const units = [g, t, picket];
    const reach = 80000 * ctx.rules.naval!.missiles!.launchRangeShare;
    expect(airMissiles(g, ctx)).toEqual([{ weapon: "t_styx", count: 10, rangeM: 80000 }]);
    let launched = 0;
    let closest = Infinity;
    for (let step = 0; step < 60 && launched === 0; step++) {
      stepAirGroups(units, step * 60, 60, ctx, { su: { entries: { t: { currentLevel: 2 } } } } as never, () => {});
      closest = Math.min(closest, Math.hypot(g.pos.x - t.pos.x, g.pos.y - t.pos.y));
      const l = launchAirMissiles(units, step * 60, ctx, (u) => airMissiles(u, ctx));
      launched += l.launched.reduce((a, x) => a + x.count, 0);
    }
    expect(launched).toBe(10);
    expect(g.air!.status).toBe("returning");
    expect(closest).toBeGreaterThan(reach - 6000);
    // 撃った後はもう撃たない
    expect(launchAirMissiles(units, 9999, ctx, (u) => airMissiles(u, ctx)).launched.length).toBe(0);
  });

  it("期待挙動:対空の捜索電探のある艦は、目で見えない遠くの飛んでいる航空隊を見つける。電探のない艦は見つけない", () => {
    const g = createUnit({ id: "g", side: "su", branch: "air_group", toe: "t_bomber", pos: { x: 60000, y: 300000 }, facing: 180, stance: "standard", formation: "deployed" });
    g.air = { status: "outbound", targetId: "t", point: { x: 60000, y: 0 } } as unknown as NonNullable<Unit["air"]>;
    expect(detectionLevel(ship("r", "us", "t_radar", 60000, 50000), g, ctx)).toBeGreaterThan(0);
    expect(detectionLevel(ship("d", "us", "gen_dd", 60000, 50000), g, ctx)).toBe(0);
  });

  it("期待挙動:上空直衛の戦闘機は、見えている敵の爆撃機の隊が守るものの近くに来れば迎え撃ちに向かい、来なければ持ち場にいる", () => {
    const cv = ship("cv", "us", "t_radar", 60000, 50000);
    const f = createUnit({ id: "f", side: "us", branch: "air_group", toe: "t_fighter", pos: { x: 60000, y: 50000 }, facing: 0, stance: "standard", formation: "deployed" });
    f.air = { status: "cap", overId: "cv" } as unknown as NonNullable<Unit["air"]>;
    const g = createUnit({ id: "g", side: "su", branch: "air_group", toe: "t_bomber", pos: { x: 60000, y: 250000 }, facing: 180, stance: "standard", formation: "deployed" });
    g.air = { status: "outbound", targetId: "cv", point: { x: 60000, y: 50000 } } as unknown as NonNullable<Unit["air"]>;
    const units = [cv, f, g];
    stepAirGroups(units, 60, 60, ctx, { us: { entries: {} } } as never, () => {});
    expect(f.pos.y).toBeGreaterThan(50000 + 1000);
    // 遠すぎる(迎え撃ちの距離の外)隊には向かわない
    const f2 = createUnit({ id: "f2", side: "us", branch: "air_group", toe: "t_fighter", pos: { x: 60000, y: 50000 }, facing: 0, stance: "standard", formation: "deployed" });
    f2.air = { status: "cap", overId: "cv" } as unknown as NonNullable<Unit["air"]>;
    const far = createUnit({ id: "far", side: "su", branch: "air_group", toe: "t_bomber", pos: { x: 60000, y: 50000 + ctx.rules.airGroups!.capPursuitM! + 200000 }, facing: 180, stance: "standard", formation: "deployed" });
    far.air = { status: "outbound", targetId: "cv", point: { x: 60000, y: 50000 } } as unknown as NonNullable<Unit["air"]>;
    stepAirGroups([cv, f2, far], 60, 60, ctx, { us: { entries: {} } } as never, () => {});
    expect(Math.abs(f2.pos.y - 50000)).toBeLessThan(1000);
  });
});
