import { describe, expect, it } from "vitest";
import { buildScenario, resolveTurn, viewForSide, type HqCommand } from "@brigade/sim-core";
import { AI_LEVELS, aiConfigFor, decide, DEFAULT_AI } from "../src/index.js";
import { loadPacks, loadScenarioJson, unwrap } from "../../sim-core/test/helpers.js";

// AI の難易度(ユーザー判断 2026-12):兵力・視界の上乗せはせず、判断のぶれ・攻め気・支援の使い方だけを変える
const sc = unwrap(buildScenario(loadScenarioJson("test-air"), loadPacks()));

describe("AI の難易度", () => {
  it("名前から設定を引く。知らない名前・省略は標準", () => {
    expect(aiConfigFor(undefined)).toEqual(DEFAULT_AI);
    expect(aiConfigFor("normal")).toEqual(DEFAULT_AI);
    expect(aiConfigFor("whatever")).toEqual(DEFAULT_AI);
    expect(aiConfigFor("easy")).toBe(AI_LEVELS.easy);
    expect(AI_LEVELS.easy.noise).toBeGreaterThan(DEFAULT_AI.noise);
    expect(AI_LEVELS.hard.noise).toBeLessThan(DEFAULT_AI.noise);
  });

  it("期待挙動:易しい AI は砲撃・空襲などの支援を減らして使う(同じ入力からは同じ出力)", () => {
    let s = sc.start(1);
    const sides = sc.def.sides.map((x) => x.id);
    let full = 0;
    let easy = 0;
    for (let k = 0; k < 6; k++) {
      const normal = sides.map((side) => decide(viewForSide(s, side), sc.ctx, DEFAULT_AI, 1));
      const thin = sides.map((side) => decide(viewForSide(s, side), sc.ctx, { ...DEFAULT_AI, hqShare: AI_LEVELS.easy.hqShare! }, 1));
      const again = sides.map((side) => decide(viewForSide(s, side), sc.ctx, { ...DEFAULT_AI, hqShare: AI_LEVELS.easy.hqShare! }, 1));
      expect(again.map((d) => d.hqCommands)).toEqual(thin.map((d) => d.hqCommands));
      const hq: HqCommand[] = normal.flatMap((d) => d.hqCommands);
      full += hq.length;
      easy += thin.flatMap((d) => d.hqCommands).length;
      // 部隊の命令は同じ(支援だけを間引く)
      expect(thin.map((d) => d.orders)).toEqual(normal.map((d) => d.orders));
      s = resolveTurn(s, normal.flatMap((d) => d.orders), sc.ctx, hq).state;
    }
    expect(full).toBeGreaterThan(3);
    expect(easy).toBeLessThan(full);
  });
});
