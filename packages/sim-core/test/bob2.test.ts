import { describe, expect, it } from "vitest";
import { buildScenario, createUnit, detectionRange, distance, inAirSearchArc, repairSitesAtNight, resolveTurn, type SimContext, type Unit } from "../src/index.js";
import { forgetStaleGhosts } from "../src/fog-density.js";
import { ctx as baseCtx, loadPacks, loadScenarioJson, unwrap, withoutFatigue } from "./helpers.js";

/** バトル・オブ・ブリテンのための仕組み(BOB2。docs/research/battle-of-britain-1940.md の5):海の側だけを見る電探・飛行場と電探の局の夜の直し */
const infantry = baseCtx.toes.toes["infantry_battalion"]!;
const fighter = Object.values(baseCtx.toes.toes).find((t) => t.air?.role === "fighter");
const station = (arc?: number) => ({ ...infantry, name: "試験の電探の局", fixedSite: true, airSearchRadarM: 150000, ...(arc ? { airSearchArcDeg: arc } : {}) });
const plane = { ...infantry, name: "試験の爆撃機隊", air: { role: "strike", speedMpm: 5000, radiusM: 500000, ...(fighter?.air ?? {}) } };
const ctx: SimContext = withoutFatigue({
  ...baseCtx,
  rules: { ...baseCtx.rules, airGroups: { ...(baseCtx.rules.airGroups ?? {}), siteNightRepair: 0.3 } as never },
  toes: { ...baseCtx.toes, toes: { ...baseCtx.toes.toes, t_ch: station(120) as never, t_all: station() as never, t_plane: plane as never } },
});

function ground(id: string, toe: string, facing = 0): Unit {
  return createUnit({ id, side: "uk", branch: "infantry", toe, pos: { x: 100000, y: 100000 }, facing, stance: "standard", formation: "deployed" });
}
function raid(id: string, x: number, y: number): Unit {
  const u = createUnit({ id, side: "de", branch: "air_group", toe: "t_plane", pos: { x, y }, facing: 0, stance: "standard", formation: "deployed" });
  u.air = { status: "outbound", targetId: "x", point: { x, y } } as unknown as NonNullable<Unit["air"]>;
  return u;
}

describe("バトル・オブ・ブリテンの仕組み(BOB2)", () => {
  it("期待挙動:海の側を向いた電探の局は、扇の内の編隊を遠くから見つけ、背中側(陸の上)の編隊は電探では見ない", () => {
    // 北(方位0)を向いた扇 120度
    const ch = ground("ch", "t_ch", 0);
    const front = raid("a", 100000, 200000); // 真北 100km
    const behind = raid("b", 100000, 40000); // 真南 60km
    expect(inAirSearchArc(ch, front, ctx)).toBe(true);
    expect(inAirSearchArc(ch, behind, ctx)).toBe(false);
    expect(detectionRange(ch, front, ctx)).toBeGreaterThanOrEqual(150000);
    expect(detectionRange(ch, behind, ctx)).toBeLessThan(60000);
    // 扇を書かない局は全周を見る
    const all = ground("all", "t_all", 0);
    expect(detectionRange(all, behind, ctx)).toBeGreaterThanOrEqual(150000);
  });

  it("期待挙動:爆撃で戦力が siteRadarMinStrength を割った電探の局は、扇の内の編隊も電探では見ない", () => {
    const strict = { ...ctx, rules: { ...ctx.rules, airGroups: { ...ctx.rules.airGroups!, siteRadarMinStrength: 0.5 } } };
    const ch = ground("ch", "t_ch", 0);
    const front = raid("a", 100000, 200000);
    ch.strength = 0.6;
    expect(detectionRange(ch, front, strict)).toBeGreaterThanOrEqual(150000);
    ch.strength = 0.4;
    expect(inAirSearchArc(ch, front, strict)).toBe(false);
    expect(detectionRange(ch, front, strict)).toBeLessThan(150000);
    // 下限が0なら壊されるまで働く
    const loose = { ...ctx, rules: { ...ctx.rules, airGroups: { ...ctx.rules.airGroups!, siteRadarMinStrength: 0 } } };
    expect(detectionRange(ch, front, loose)).toBeGreaterThanOrEqual(150000);
  });

  it("期待挙動:夜のうちに、傷ついた飛行場・電探の局は戦力を取り戻す。壊された施設と動く部隊は戻らない", () => {
    const hurt = ground("h", "t_ch");
    hurt.strength = 0.4;
    const dead = ground("d", "t_ch");
    dead.strength = 0;
    const inf = ground("i", "infantry_battalion");
    inf.strength = 0.4;
    const full = ground("f", "t_ch");
    full.strength = 0.9;
    const out = repairSitesAtNight([hurt, dead, inf, full], ctx);
    expect(hurt.strength).toBeCloseTo(0.7);
    expect(full.strength).toBe(1);
    expect(dead.strength).toBe(0);
    expect(inf.strength).toBe(0.4);
    expect(out.map((o) => o.unitId).sort()).toEqual(["f", "h"]);
    // 決まりのないルールパックでは直さない
    const off = { ...ctx, rules: { ...ctx.rules, airGroups: { ...ctx.rules.airGroups!, siteNightRepair: 0 } } };
    const h2 = ground("h2", "t_ch");
    h2.strength = 0.4;
    expect(repairSitesAtNight([h2], off)).toEqual([]);
  });
});

describe("バトル・オブ・ブリテンの作戦(BOB3)", () => {
  const packs = loadPacks();
  const bob = unwrap(buildScenario(loadScenarioJson("battle-of-britain-1940-08-16"), packs));

  it("期待挙動:近接の護衛の Bf 109E は、速い戦闘機でも Ju 87 の隊から離れずに一緒に飛ぶ", () => {
    const s = bob.start(1);
    const cid = s.intel.de!.entries["uk-tangmere"]!.contactId;
    const orders = ["de-lf3-ju87-1", "de-lf3-bf109-1"].map((unitId) => ({ unitId, air: { kind: "strike" as const, target: cid } }));
    const r = resolveTurn(s, orders, bob.ctx);
    const ju87 = r.state.units.find((u) => u.id === "de-lf3-ju87-1")!;
    const bf109 = r.state.units.find((u) => u.id === "de-lf3-bf109-1")!;
    expect(bf109.air!.escorting).toBe(true);
    expect(distance(ju87.pos, bf109.pos)).toBeLessThan(5000);
  });

  it("期待挙動:夜のうちに盤上の航空隊は陣営ごとの割合だけ戦力を取り戻す(全滅した隊は戻らない)", () => {
    const s = bob.start(1);
    const sq = s.units.find((u) => u.id === "uk-sq-biggin-1")!;
    const lost = s.units.find((u) => u.id === "uk-sq-biggin-2")!;
    sq.strength = 0.5;
    lost.strength = 0;
    const de = s.units.find((u) => u.id === "de-lf3-ju87-1")!;
    de.strength = 0.5;
    repairSitesAtNight(s.units, bob.ctx);
    expect(sq.strength).toBeCloseTo(0.5 + bob.ctx.scenario.airNightRepair.uk!, 6);
    expect(de.strength).toBeCloseTo(0.5 + bob.ctx.scenario.airNightRepair.de!, 6);
    expect(lost.strength).toBe(0);
  });

  it("期待挙動:始めから知っている敵の飛行場は、夜を越えても忘れない(次の日も攻撃隊を出せる)", () => {
    const s = bob.start(1);
    const intel = structuredClone(s.intel);
    forgetStaleGhosts(intel, s.time + 48 * 3600, bob.ctx, s.units);
    expect(intel.de!.entries["uk-biggin"]).toBeDefined();
  });
});
