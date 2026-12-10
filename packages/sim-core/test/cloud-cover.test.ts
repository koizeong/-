import { describe, expect, it } from "vitest";
import { buildScenario, Rng } from "../src/index.js";
import { coverMultiplier, deckSquallMultiplier, dropOrdnance } from "../src/air-groups.js";
import { detectionLevel } from "../src/detection.js";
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

/** スコールの中の発着艦と電探(airGroups.deck.squallMultiplier・naval.smoke.squallRadarMultiplier。ユーザー判断 2026-12-10) */
describe("スコールの中の母艦と電探", () => {
  const sc = unwrap(buildScenario(loadScenarioJson("coral-sea-1942-05-08"), loadPacks()));
  const units = sc.start(1).units;

  it("期待挙動:スコールの中の母艦は、外の母艦より発艦・着艦に時間がかかる", () => {
    const zui = units.find((u) => u.id === "jp-zuikaku")!;
    const sho = units.find((u) => u.id === "jp-shokaku")!;
    expect(deckSquallMultiplier(zui, sc.ctx)).toBeGreaterThan(1);
    expect(deckSquallMultiplier(sho, sc.ctx)).toBe(1);
  });

  it("期待挙動:スコールの中の艦は、電探でも外より近くでないと捉えられない", () => {
    const radarShip = structuredClone(units.find((u) => u.side === "us" && (sc.ctx.toes.toes[u.toe]?.radarRangeM ?? 0) > 0 && !sc.ctx.toes.toes[u.toe]?.air)!);
    const radar = sc.ctx.toes.toes[radarShip.toe]!.radarRangeM!;
    const zui = units.find((u) => u.id === "jp-zuikaku")!;
    const sho = structuredClone(units.find((u) => u.id === "jp-shokaku")!);
    // スコールの外の翔鶴と、スコールの中の瑞鶴に、同じ距離(電探の届く距離の 0.8 倍)から。目では見えない夜にして電探だけで見る
    const ctx = { ...sc.ctx, visibilityMultiplier: 0 };
    const place = (t: { pos: { x: number; y: number } }, dx: number) => ({ ...radarShip, pos: { x: t.pos.x + dx, y: t.pos.y } });
    sho.pos = { x: zui.pos.x - 60000, y: zui.pos.y - 60000 };
    expect(detectionLevel(place(sho, -radar * 0.8), sho, ctx)).toBe(1);
    expect(detectionLevel(place(zui, -radar * 0.8), zui, ctx)).toBe(0);
  });
});
