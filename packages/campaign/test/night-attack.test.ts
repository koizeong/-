import { readFileSync } from "node:fs";
import { BiomePackSchema, GeneratorDataSchema } from "@brigade/generator";
import { buildScenario } from "@brigade/sim-core";
import { describe, expect, it } from "vitest";
import { loadPacks } from "../../sim-core/test/helpers.js";
import { battleScenarioFile, campaignOrders, CampaignDefSchema, planStage, resolveStage, startCampaign, type CampaignEnv } from "../src/index.js";

const json = (p: string) => JSON.parse(readFileSync(new URL(`../../../data/${p}`, import.meta.url), "utf-8"));
const env: CampaignEnv = { packs: loadPacks(), generator: GeneratorDataSchema.parse(json("generators/missions.json")), biomes: BiomePackSchema.parse(json("generators/biomes.json")).biomes };

/** 演習「川」で攻め手の決まった陸の戦闘が起きるまで進め、その戦闘の攻め手に夜襲の決まりを付けた場合と付けない場合のシナリオを作る */
function files(nightFor: "attacker" | "defender") {
  const raw = json("campaigns/exercise-river.json");
  let def = CampaignDefSchema.parse(raw);
  let s = startCampaign(def, env, 1);
  for (let i = 0; i < 6; i++) {
    const orders = Object.fromEntries(def.sides.map((x) => [x.id, campaignOrders(def, s, x.id, env)]));
    const plan = planStage(def, s, orders);
    const battle = plan.battles.find((b) => b.mission !== "naval" && b.attacker);
    if (battle) {
      const plain = battleScenarioFile(def, s, battle, env);
      const side = nightFor === "attacker" ? battle.attacker! : def.sides.map((x) => x.id).find((x) => x !== battle.attacker)!;
      def = CampaignDefSchema.parse({ ...raw, rules: { ...raw.rules, nightAttack: { [side]: 4 } } });
      return { plain, night: battleScenarioFile(def, s, battle, env) };
    }
    s = resolveStage(def, s, plan, env);
  }
  throw new Error("攻め手の決まった戦闘ができない");
}

describe("戦役の夜襲(rules.nightAttack。志願軍の夜の攻め)", () => {
  it("期待挙動:夜襲の陣営が攻め手の戦闘は、始めのターンが暗い時間で開始の時刻が早い", () => {
    const { plain, night } = files("attacker");
    const time = (f: Record<string, unknown>) => (f.time as { startHour: number }).startHour;
    expect((night.rules as { darkTurns?: unknown }).darkTurns).toEqual([{ from: 1, to: 4 }]);
    expect(time(night)).toBeLessThan(time(plain));
    const r = buildScenario(night, env.packs);
    if (!r.ok) throw new Error(r.errors.join());
    expect(r.value.ctx.scenario.darkTurns).toEqual([{ from: 1, to: 4 }]);
  });

  it("守る側の夜襲の決まりは効かない(昼に始まる)", () => {
    const { plain, night } = files("defender");
    expect((night.rules as { darkTurns?: unknown }).darkTurns).toBeUndefined();
    expect((night.time as { startHour: number }).startHour).toBe((plain.time as { startHour: number }).startHour);
  });
});
