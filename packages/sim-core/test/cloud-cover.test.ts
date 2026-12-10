import { describe, expect, it } from "vitest";
import { buildScenario, Rng } from "../src/index.js";
import { coverMultiplier, dropOrdnance } from "../src/air-groups.js";
import { loadPacks, loadScenarioJson, unwrap } from "./helpers.js";

/** 雲・スコールの下の艦への命中(airGroups.ordnance.cover・シナリオの clouds。ユーザー判断 2026-12-10) */
describe("雲の下の艦への航空攻撃", () => {
  const sc = unwrap(buildScenario(loadScenarioJson("coral-sea-1942-05-08"), loadPacks()));
  const units = sc.start(1).units;
  const hits = (groupId: string, clear: boolean) => {
    const g = units.find((u) => u.id === groupId)!;
    let n = 0;
    for (let k = 0; k < 200; k++) {
      const t = structuredClone(units.find((u) => u.id === "jp-shokaku")!);
      // 雲の外:米の任務部隊のそば(晴れた空)へ動かす
      if (clear) t.pos = { x: 172500, y: 112500 };
      n += dropOrdnance(g, t, 0, units, sc.ctx, Rng.fromSeed(1000 + k)).hits;
    }
    return n;
  };

  it("期待挙動:前線の雲の下の空母には急降下爆撃が当たりにくく、雷撃はあまり変わらない", () => {
    const shokaku = units.find((u) => u.id === "jp-shokaku")!;
    expect(coverMultiplier(shokaku, "bomb", sc.ctx)).toBeLessThan(coverMultiplier(shokaku, "torpedo", sc.ctx));
    const bombCloud = hits("us-yorktown-vb5", false);
    const bombClear = hits("us-yorktown-vb5", true);
    expect(bombCloud).toBeLessThan(bombClear * 0.75);
    const torpCloud = hits("us-yorktown-vt5", false);
    const torpClear = hits("us-yorktown-vt5", true);
    expect(torpCloud).toBeGreaterThan(torpClear * 0.75);
  });

  it("期待挙動:晴れた空の下の米の空母には雲の倍率がかからない", () => {
    const lex = units.find((u) => u.id === "us-lexington")!;
    expect(coverMultiplier(lex, "bomb", sc.ctx)).toBe(1);
  });
});
