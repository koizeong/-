import { readFileSync } from "node:fs";
import { BiomePackSchema, GeneratorDataSchema } from "@brigade/generator";
import { describe, expect, it } from "vitest";
import { loadPacks } from "../../sim-core/test/helpers.js";
import { campaignOrders, CampaignDefSchema, startCampaign, type CampaignEnv, type CampaignState } from "../src/index.js";

const json = (p: string) => JSON.parse(readFileSync(new URL(`../../../data/${p}`, import.meta.url), "utf-8"));
const env: CampaignEnv = {
  packs: loadPacks(),
  generator: GeneratorDataSchema.parse(json("generators/missions.json")),
  biomes: BiomePackSchema.parse(json("generators/biomes.json")).biomes,
};

/** 青の連隊3つの地域の隣に、赤の連隊2つの地域(戦力比1.5。築城も負けた覚えもなければ攻めに出る)。fortified で赤の地域を築城にする */
function makeDef(fortified?: { works: "trench" | "cave"; side?: string }, blue = 3, era = "generic") {
  const regt = (fid: string, n: number) => Array.from({ length: n }, (_, i) => ({ id: `${fid}-${i + 1}`, toe: "infantry_regiment" }));
  return CampaignDefSchema.parse({
    id: "test-caution",
    name: "試験:攻めの見積もり",
    era,
    sides: [{ id: "blue", name: "青軍" }, { id: "red", name: "赤軍" }],
    calendar: { startDate: "1944-06-01", daysPerStage: 2, stages: 10 },
    regions: {
      home: { name: "青の地域", x: 0, y: 0, biome: "western-farmland", supply: "blue" },
      town: { name: "町", x: 30, y: 0, biome: "western-farmland", ...(fortified ? { fortified } : {}) },
      redbase: { name: "赤の後方", x: 60, y: 0, biome: "western-farmland", supply: "red" },
    },
    links: [{ a: "home", b: "town" }, { a: "town", b: "redbase" }],
    control: { home: "blue", town: "red", redbase: "red" },
    formations: [
      { id: "blue-a", side: "blue", name: "青の師団", region: "home", units: regt("blue-a", blue) },
      { id: "red-a", side: "red", name: "赤の師団", region: "town", units: regt("red-a", 2) },
    ],
    victory: {
      blue: { conditions: [{ id: "town", type: "region", region: "town", points: 3 }], decisive: { minPoints: 3 }, limited: { minPoints: 1 } },
      red: { conditions: [{ id: "town", type: "region", region: "town", points: 3 }], decisive: { minPoints: 3 }, limited: { minPoints: 1 } },
    },
  });
}

const attacks = (def: ReturnType<typeof makeDef>, s: CampaignState) => campaignOrders(def, s, "blue", env).some((o) => o.to === "town");
/** 前の段階に青が町を攻めて勝てなかったことにする */
const repulsedAt = (s: CampaignState, winner: string | null, times = 1): CampaignState =>
  ({
    ...s,
    history: Array.from({ length: times }, () => ({ battles: [{ id: "b1", region: "town", mission: "attack-defense", attacker: "blue", winner, level: "limited", played: false, losses: {} }] })),
  }) as unknown as CampaignState;

describe("作戦の AI の攻めの見積もり", () => {
  it("前提:築城も負けた覚えもなければ、戦力比1.5で攻めに出る", () => {
    const def = makeDef();
    expect(attacks(def, startCampaign(def, env, 1))).toBe(true);
  });

  it("期待挙動:第一次大戦の時代(ルールパックの campaign.attackRatioMultiplier)は、同じ戦力比では攻めず、3倍なら攻める", () => {
    const ww1 = makeDef(undefined, 3, "1918-west");
    expect(attacks(ww1, startCampaign(ww1, env, 1))).toBe(false);
    const massed = makeDef(undefined, 6, "1918-west");
    expect(attacks(massed, startCampaign(massed, env, 1))).toBe(true);
  });

  it("期待挙動:敵の築いた築城の地域は、同じ戦力比では攻めない", () => {
    const def = makeDef({ works: "trench", side: "red" });
    expect(attacks(def, startCampaign(def, env, 1))).toBe(false);
    const cave = makeDef({ works: "cave" });
    expect(attacks(cave, startCampaign(cave, env, 1))).toBe(false);
  });

  it("自陣営の築いた築城は、敵が守っていても守りの足しにならないので見込まない", () => {
    const def = makeDef({ works: "trench", side: "blue" });
    expect(attacks(def, startCampaign(def, env, 1))).toBe(true);
  });

  it("期待挙動:前の段階に攻めて勝てなかった地域へは、同じ戦力比では攻め直さない", () => {
    const def = makeDef();
    const s = startCampaign(def, env, 1);
    expect(attacks(def, repulsedAt(s, "red"))).toBe(false);
    expect(attacks(def, repulsedAt(s, null))).toBe(false);
    // 勝った攻め(取った後に取り返された等)は覚えに入れない
    expect(attacks(def, repulsedAt(s, "blue"))).toBe(true);
  });

  it("期待挙動:続けて負けるほど、もっと多く集めるまで攻め直さない(戦力比2なら1回負けた後は攻め、2回負けた後は攻めない)", () => {
    const def = makeDef(undefined, 4);
    const s = startCampaign(def, env, 1);
    expect(attacks(def, repulsedAt(s, "red", 1))).toBe(true);
    expect(attacks(def, repulsedAt(s, "red", 2))).toBe(false);
  });
});
