import { describe, expect, it } from "vitest";
import {
  canEngage,
  createUnit,
  detectionLevel,
  initialSubState,
  orderDepth,
  parseTerrainMap,
  parseToePack,
  parseWeaponPack,
  refreshSubContacts,
  revealSubmarine,
  Rng,
  stepAsw,
  stepSubmarine,
  TerrainMap,
  type SimContext,
  type SubDepth,
  type Unit,
} from "../src/index.js";
import { readFileSync } from "node:fs";
import { ctx as baseCtx, unwrap, withoutFatigue } from "./helpers.js";

const load = (rel: string) => JSON.parse(readFileSync(new URL(`../../../data/${rel}`, import.meta.url), "utf-8"));
const navalToes = unwrap(parseToePack(load("toe/naval-generic.json")));
const navalWeapons = unwrap(parseWeaponPack(load("weapons/naval-generic.json")));
const dd = navalToes.toes["gen_dd"]!;
/** 試験の潜水艦(水中 8 ノット・低速 3 ノットで 22 時間)と、爆雷のある駆逐艦 */
const sub = {
  ...dd,
  name: "試験の潜水艦",
  speedMpm: 700,
  ship: { ...dd.ship!, type: "submarine" as const, submarine: { submergedKnots: 8, batteryHours: 22, lowKnots: 3 } },
};
const aswDd = { ...dd, name: "試験の対潜駆逐艦", ship: { ...dd.ship!, asw: { depthCharges: 10 } } };

const terrain = new TerrainMap(unwrap(parseTerrainMap({ cellSizeM: 500, legend: { "~": "sea" }, rows: Array.from({ length: 60 }, () => "~".repeat(60)) })));
const ctx: SimContext = withoutFatigue({
  ...baseCtx,
  terrain,
  weapons: { ...baseCtx.weapons, weapons: { ...baseCtx.weapons.weapons, ...navalWeapons.weapons } },
  toes: { ...baseCtx.toes, toes: { ...baseCtx.toes.toes, ...navalToes.toes, test_sub: sub as never, test_asw: aswDd as never } },
});

function ship(id: string, side: string, toe: string, x: number, y: number, extra: Partial<Unit> = {}): Unit {
  const u = createUnit({ id, side, branch: "naval", toe, pos: { x, y }, facing: 0, stance: "standard", formation: "deployed" });
  return Object.assign(u, extra);
}
function submarine(depth: SubDepth, x = 15000, y = 15000): Unit {
  const u = ship("ss", "jp", "test_sub", x, y);
  u.sub = initialSubState(depth);
  return u;
}

describe("潜水艦の深さと霧", () => {
  it("ルールパックに潜水艦の決まりがある", () => {
    expect(ctx.rules.naval?.submarines?.sonar.rangeM).toBeGreaterThan(0);
  });

  it("期待挙動:深深度の潜水艦は、すぐ近くの駆逐艦からも(電探でも)見えない", () => {
    const obs = ship("dd", "us", "gen_dd", 15000, 15500);
    expect(detectionLevel(obs, submarine("deep"), ctx)).toBe(0);
  });

  it("期待挙動:潜望鏡深度の潜水艦は近くでだけ見え、浮上していれば遠くからも見える", () => {
    const near = ship("dd", "us", "gen_dd", 15000, 15500);
    const far = ship("dd2", "us", "gen_dd", 15000, 25000);
    expect(detectionLevel(near, submarine("periscope"), ctx)).toBeGreaterThan(0);
    expect(detectionLevel(far, submarine("periscope"), ctx)).toBe(0);
    expect(detectionLevel(far, submarine("surface"), ctx)).toBeGreaterThan(0);
  });

  it("期待挙動:位置が知られた潜水艦は、深深度でもその陣営には位置だけ分かる", () => {
    const s = submarine("deep");
    revealSubmarine(s, ["us"], 0, ctx);
    const obs = ship("dd", "us", "gen_dd", 15000, 16000);
    expect(detectionLevel(obs, s, ctx)).toBe(1);
    // 時間が過ぎれば消える
    refreshSubContacts([s], ctx.rules.naval!.submarines!.revealMinutes * 60 + 1);
    expect(detectionLevel(obs, s, ctx)).toBe(0);
  });

  it("期待挙動:潜っている潜水艦は砲・魚雷では撃たれず、深深度からは何も撃てない", () => {
    const d = ship("dd", "us", "gen_dd", 15000, 16000);
    expect(canEngage(d, submarine("periscope"), ctx)).toBe(false);
    expect(canEngage(d, submarine("surface"), ctx)).toBe(true);
    expect(canEngage(submarine("deep"), d, ctx)).toBe(false);
  });
});

describe("深さの変更と電池", () => {
  it("深さは1段ずつ時間をかけて変わる(潜望鏡深度 → 深深度は deepMinutes)", () => {
    const s = submarine("surface");
    orderDepth(s, "deep", ctx);
    const r = ctx.rules.naval!.submarines!;
    const seen: SubDepth[] = [];
    for (let t = 0; t < (r.diveMinutes + r.deepMinutes) * 60 + 60; t += 30) {
      const e = stepSubmarine(s, 30, ctx);
      if (e) seen.push(e.to);
    }
    expect(seen).toEqual(["periscope", "deep"]);
  });

  it("期待挙動:水中を全速で走ると電池が尽きて浮上を強いられ、浮上すれば充電する", () => {
    const s = submarine("periscope");
    s.speedMps = (8 * 1852) / 3600;
    let forced: string | undefined;
    for (let t = 0; t < 6 * 3600 && !forced; t += 60) forced = stepSubmarine(s, 60, ctx)?.forced ?? forced;
    expect(forced).toBe("battery");
    expect(s.sub!.depth).toBe("surface");
    // 全速の水中は低速よりずっと早く尽きる(低速なら 22 時間)
    const slow = submarine("periscope");
    slow.speedMps = (3 * 1852) / 3600;
    for (let t = 0; t < 6 * 3600; t += 60) stepSubmarine(slow, 60, ctx);
    expect(slow.sub!.battery).toBeGreaterThan(0.6);
    const before = s.sub!.battery;
    for (let t = 0; t < 3600; t += 60) stepSubmarine(s, 60, ctx);
    expect(s.sub!.battery).toBeGreaterThan(before);
  });
});

describe("対潜戦(簡単に)", () => {
  /** 対潜の艦と潜水艦を並べ、minutes 分のあいだ1分刻みで対潜戦を解く */
  function hunt(hunterKnots: number, minutes: number, depth: SubDepth = "periscope", seed = 1) {
    const s = submarine(depth);
    const h = ship("dd", "us", "test_asw", 15000, 15400, { speedMps: (hunterKnots * 1852) / 3600 });
    const rng = Rng.fromSeed(seed);
    const events = [];
    for (let m = 0; m < minutes; m++) {
      refreshSubContacts([s, h], m * 60);
      events.push(...stepAsw([s, h], m * 60, 60, ctx, rng));
    }
    return { s, h, events };
  }

  it("期待挙動:遅く走る対潜の艦は、近くの潜った潜水艦を探知して爆雷で攻める。攻撃した側には相手の ID を出さない", () => {
    const { events } = hunt(10, 60);
    expect(events.some((e) => e.type === "sonarContact" && e.unitId === "dd")).toBe(true);
    const attacks = events.filter((e) => e.type === "depthChargeAttack");
    expect(attacks.length).toBeGreaterThan(0);
    expect(events.filter((e) => e.type === "depthCharged" && e.unitId === "ss").length).toBe(attacks.length);
    for (const e of events) expect(JSON.stringify(e)).not.toContain(e.unitId === "dd" ? '"ss"' : '"dd"');
  });

  it("期待挙動:速く走る対潜の艦(探信儀の上限より速い)は探知できない", () => {
    const { events } = hunt(25, 60);
    expect(events).toEqual([]);
  });

  it("期待挙動:爆雷の攻撃は間隔をあけ、数に限りがあり、1回で沈む見込みは小さい", () => {
    let sunkFirst = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const s = submarine("periscope");
      revealSubmarine(s, ["us"], 0, ctx);
      const h = ship("dd", "us", "test_asw", 15000, 15400, { speedMps: 5 });
      const ev = stepAsw([s, h], 0, 60, ctx, Rng.fromSeed(seed));
      if (ev.some((e) => e.type === "depthCharged" && e.result === "sunk")) sunkFirst++;
    }
    expect(sunkFirst / 200).toBeLessThan(0.1);
    const { h, events } = hunt(10, 240);
    const n = events.filter((e) => e.type === "depthChargeAttack").length;
    expect(n).toBeLessThanOrEqual(10);
    if (n > 0) expect(h.asw!.left).toBe(10 - n);
  });
});
