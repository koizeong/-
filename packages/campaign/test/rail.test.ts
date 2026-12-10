import { readFileSync } from "node:fs";
import { BiomePackSchema, GeneratorDataSchema } from "@brigade/generator";
import { describe, expect, it } from "vitest";
import { loadPacks } from "../../sim-core/test/helpers.js";
import { campaignOrders, CampaignDefSchema, checkOrders, destinations, planStage, railMoves, startCampaign, type CampaignEnv } from "../src/index.js";

const json = (p: string) => JSON.parse(readFileSync(new URL(`../../../data/${p}`, import.meta.url), "utf-8"));
const env: CampaignEnv = {
  packs: loadPacks(),
  generator: GeneratorDataSchema.parse(json("generators/missions.json")),
  biomes: BiomePackSchema.parse(json("generators/biomes.json")).biomes,
};

/**
 * 青の後方 a から鉄道で b・c・d・e と東へ一列(e の先が赤の前線 front)。f は c から道路だけでつながる青の地域。
 * control・赤の師団の置き場所・railHops は試験ごとに変える
 */
function makeDef(opts: { control?: Record<string, string>; redAt?: string; railHops?: number } = {}) {
  const regt = (fid: string) => [{ id: `${fid}-1`, toe: "infantry_regiment" }];
  const r = (name: string, x: number, extra: object = {}) => ({ name, x, y: 0, biome: "western-farmland", ...extra });
  return CampaignDefSchema.parse({
    id: "test-rail",
    name: "試験:鉄道",
    era: "generic",
    sides: [{ id: "blue", name: "青軍" }, { id: "red", name: "赤軍" }],
    calendar: { startDate: "1944-06-01", daysPerStage: 2, stages: 4 },
    regions: { a: r("A", 0, { supply: "blue" }), b: r("B", 20), c: r("C", 40), d: r("D", 60), e: r("E", 80), f: r("F", 40), front: r("前線", 100, { supply: "red" }) },
    links: [
      { a: "a", b: "b", kind: "rail" },
      { a: "b", b: "c", kind: "rail" },
      { a: "c", b: "d", kind: "rail" },
      { a: "d", b: "e", kind: "rail" },
      { a: "c", b: "f" },
      { a: "e", b: "front" },
    ],
    control: { a: "blue", b: "blue", c: "blue", d: "blue", e: "blue", f: "blue", front: "red", ...opts.control },
    formations: [
      { id: "blue-1", side: "blue", name: "青の師団", region: "a", units: regt("blue-1") },
      { id: "red-1", side: "red", name: "赤の師団", region: opts.redAt ?? "front", units: regt("red-1") },
    ],
    victory: {
      blue: { conditions: [{ id: "front", type: "region", region: "front", points: 3 }], decisive: { minPoints: 3 }, limited: { minPoints: 1 } },
      red: { conditions: [{ id: "front", type: "region", region: "front", points: 3 }], decisive: { minPoints: 3 }, limited: { minPoints: 1 } },
    },
    ...(opts.railHops !== undefined ? { rules: { railHops: opts.railHops } } : {}),
  });
}

describe("戦役の鉄道の輸送", () => {
  it("期待挙動:自陣営の地域どうしを鉄道でつなぐ所は、1段階に railHops(既定3)の地域まで進める", () => {
    const def = makeDef();
    const s = startCampaign(def, env, 1);
    expect(railMoves(def, s, "blue", "a")).toEqual(["c", "d"]);
    expect(destinations(def, s, "blue-1").sort()).toEqual(["b", "c", "d"]);
    expect(checkOrders(def, s, "blue", [{ formation: "blue-1", to: "d" }])).toEqual([]);
    expect(planStage(def, s, { blue: [{ formation: "blue-1", to: "d" }], red: [] }).positions["blue-1"]).toBe("d");
    // 鉄道の先の道路だけの地域・railHops より先へは行けない
    expect(checkOrders(def, s, "blue", [{ formation: "blue-1", to: "f" }])).toHaveLength(1);
    expect(checkOrders(def, s, "blue", [{ formation: "blue-1", to: "e" }])).toHaveLength(1);
  });

  it("期待挙動:敵の地域・敵のいる地域は鉄道で通り抜けられない", () => {
    const held = makeDef({ control: { c: "red" } });
    expect(railMoves(held, startCampaign(held, env, 1), "blue", "a")).toEqual([]);
    const occupied = makeDef({ redAt: "c" });
    expect(railMoves(occupied, startCampaign(occupied, env, 1), "blue", "a")).toEqual([]);
  });

  it("railHops 0 では隣の地域だけ", () => {
    const def = makeDef({ railHops: 0 });
    const s = startCampaign(def, env, 1);
    expect(destinations(def, s, "blue-1")).toEqual(["b"]);
  });

  it("作戦の AI は後方の部隊を鉄道で前線へ寄せる", () => {
    const def = makeDef();
    const s = startCampaign(def, env, 1);
    const orders = campaignOrders(def, s, "blue", env);
    expect(checkOrders(def, s, "blue", orders)).toEqual([]);
    expect(orders).toContainEqual({ formation: "blue-1", to: "d" });
  });
});
