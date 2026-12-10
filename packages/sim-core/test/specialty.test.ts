import { describe, expect, it } from "vitest";
import { createUnit, parseTerrainMap, resolveTurn, startScenario, TerrainMap, type NewUnit, type SimContext, type ToePack } from "../src/index.js";
import { ctx as baseCtx, inf, rules, unitOf, unwrap } from "./helpers.js";

/** 特技の印を付けた編制表を足す(元の編制表の写し) */
function withSpecialty(c: SimContext, from: string, id: string, specialties: string[]): SimContext {
  const toes: ToePack = { ...c.toes, toes: { ...c.toes.toes, [id]: { ...c.toes.toes[from]!, specialties } } };
  return { ...c, toes };
}

/** 1km セル × 20 × 10。西の 4 列が海(大河)、その東が平地の海岸 */
const coast = new TerrainMap(
  unwrap(parseTerrainMap({ cellSizeM: 1000, legend: { W: "large_river", ".": "plain" }, rows: Array.from({ length: 10 }, () => "WWWW................") })),
);
const coastCtx = withSpecialty(
  withSpecialty({ ...baseCtx, terrain: coast }, "amphibious_infantry_regiment", "marine_regiment", ["marine"]),
  "amphibious_infantry_regiment",
  "amphibious_plain",
  [],
);

/** 1km セル × 20 × 10。全面が高地 */
const hills = new TerrainMap(unwrap(parseTerrainMap({ cellSizeM: 1000, legend: { H: "hill" }, rows: Array.from({ length: 10 }, () => "H".repeat(20)) })));
const hillCtx = withSpecialty({ ...baseCtx, terrain: hills }, "infantry_regiment", "mountain_regiment", ["mountain"]);

describe("海兵・陸戦隊(水ぎわに強い)", () => {
  /** 海の上(岸の 300m 手前)から陸へ上がり、上陸したときの制圧・士気と出来事を返す */
  const land = (toe: string) => {
    const u: NewUnit = inf("m", 3700, 5000, { toe });
    const r = resolveTurn(startScenario([createUnit(u)], 1, coastCtx), [{ unitId: "m", waypoints: [{ x: 6000, y: 5000 }], deployAfterStop: true }], coastCtx);
    const ev = r.events.find((e) => e.unitId === "m" && e.type === "landed");
    return { ev, u: unitOf(r.state, "m") };
  };

  it("海から陸へ上がると上陸の混乱(制圧・士気)を受ける。海兵は小さい", () => {
    const plain = land("amphibious_plain");
    const marine = land("marine_regiment");
    expect(plain.ev).toBeDefined();
    expect(marine.ev).toBeDefined();
    expect(rules.landing).toBeDefined();
    expect(plain.u.morale).toBeLessThan(marine.u.morale);
  });

  it("干潟は海兵のほうが速く渡れる", () => {
    const flat = new TerrainMap(unwrap(parseTerrainMap({ cellSizeM: 1000, legend: { "~": "tidal_flat" }, rows: Array.from({ length: 10 }, () => "~".repeat(20)) })));
    const c = { ...coastCtx, terrain: flat };
    const go = (toe: string) =>
      unitOf(resolveTurn(startScenario([createUnit(inf("m", 1000, 5000, { toe }))], 1, c), [{ unitId: "m", waypoints: [{ x: 19000, y: 5000 }] }], c).state, "m").pos.x - 1000;
    expect(go("marine_regiment")).toBeGreaterThan(go("amphibious_plain") * 1.5);
  });
});

describe("山岳部隊(山地に強い)", () => {
  const march = (toe: string) => {
    const r = resolveTurn(startScenario([createUnit(inf("a", 1000, 5000, { toe }))], 1, hillCtx), [{ unitId: "a", waypoints: [{ x: 19000, y: 5000 }] }], hillCtx);
    const u = unitOf(r.state, "a");
    return { dist: u.pos.x - 1000, fatigue: u.fatigue };
  };

  it("高地を速く動き、疲れにくい", () => {
    const plain = march("infantry_regiment");
    const mtn = march("mountain_regiment");
    expect(mtn.dist).toBeGreaterThan(plain.dist * 1.2);
    expect(mtn.fatigue).toBeLessThan(plain.fatigue);
  });

  it("ルールパックにない特技を書いた編制表は読み込まない", () => {
    const bad = withSpecialty(hillCtx, "infantry_regiment", "bad", ["ninja"]);
    expect(() => resolveTurn(startScenario([createUnit(inf("a", 1000, 5000, { toe: "bad" }))], 1, bad), [], bad)).toThrow(/特技/);
  });
});
