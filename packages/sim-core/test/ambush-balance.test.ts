import { describe, expect, it } from "vitest";
import { createUnit, damageTakenFactors, firepowerFactors, resolveTurn, type SimContext } from "../src/index.js";
import { ger, inf, rules, state, unitOf, wideCtx } from "./helpers.js";

/** 伏撃の釣り合い(ユーザー判断 2026-12):前衛の偵察・連隊の偵察小隊・強襲で崩す・陣地の上限 */
const AM = rules.combat.ambush!;

/** 森林の縁(5950, 5150)で伏撃する米軍の前、撃ち始める距離の内に独の縦隊 g。extra で味方を足す */
function spring(c: SimContext = wideCtx, ...extra: Parameters<typeof ger>[]) {
  const s = state(
    inf("d", 5950, 5150, { stance: "ambush", formation: "deployed", facing: 90 }),
    ger("g", 6100, 5000, { formation: "column", facing: 270 }),
    ...extra.map((a) => ger(...a)),
  );
  return resolveTurn(s, [], c);
}

describe("伏撃の釣り合い", () => {
  it("期待挙動:前に味方の偵察の部隊(前衛)がいれば、撃たれても伏撃に気づいていて混乱しない", () => {
    const bare = spring();
    expect(bare.events.some((e) => e.type === "ambushed" && e.unitId === "g")).toBe(true);
    const screened = spring(wideCtx, ["r", 6050, 5000, { branch: "recon", formation: "deployed", facing: 270 }]);
    expect(screened.events.some((e) => e.type === "ambushed" && e.unitId === "g")).toBe(false);
    expect(screened.events.some((e) => e.type === "ambushForewarned" && e.unitId === "g")).toBe(true);
  });

  it("縦隊で走っている前衛の兵科の部隊は前衛にならない(展開して前を探っている部隊だけ)", () => {
    // 偵察は自分で伏撃を見つけて展開してしまうので、前衛の兵科を歩兵に替えて決まりだけを確かめる
    const c: SimContext = { ...wideCtx, rules: { ...wideCtx.rules, combat: { ...wideCtx.rules.combat, ambush: { ...AM, screenBranches: ["infantry"] } } } };
    const col = spring(c, ["r", 6050, 5000, { formation: "column", facing: 270 }]);
    expect(col.events.some((e) => e.type === "ambushForewarned")).toBe(false);
    const dep = spring(c, ["r", 6050, 5000, { formation: "deployed", facing: 270 }]);
    expect(dep.events.some((e) => e.type === "ambushForewarned" && e.unitId === "g")).toBe(true);
  });

  it("後ろにいる偵察の部隊は前衛にならない", () => {
    const r = spring(wideCtx, ["r", 7000, 5000, { branch: "recon", formation: "deployed", facing: 270 }]);
    expect(r.events.some((e) => e.type === "ambushed" && e.unitId === "g")).toBe(true);
  });

  it("期待挙動:連隊の中に偵察小隊を持つ部隊は、受ける混乱が organicReconShare 倍", () => {
    const toe = wideCtx.toes.toes["infantry_regiment"]!;
    const withRecon: SimContext = {
      ...wideCtx,
      toes: { ...wideCtx.toes, toes: { ...wideCtx.toes.toes, infantry_regiment: { ...toe, elements: toe.elements.map((e, i) => (i === 0 ? { ...e, recon: "motor" as const } : e)) } } },
    };
    const hit = spring(withRecon).events.find((e) => e.type === "ambushed" && e.unitId === "g") as { morale: number } | undefined;
    expect(hit!.morale).toBeCloseTo(AM.moraleLoss * AM.organicReconShare);
  });

  it("期待挙動:強襲の姿勢の敵と撃ち合うと、伏撃は崩れる(火力が落ち、受ける損害が増える)", () => {
    const s = state(
      inf("d", 5950, 5150, { stance: "ambush", formation: "deployed", facing: 90 }),
      ger("g", 6150, 5150, { stance: "attack", formation: "deployed", facing: 270 }),
    );
    const r = resolveTurn(s, [], wideCtx);
    expect(r.events.some((e) => e.type === "ambushBroken" && e.unitId === "d")).toBe(true);
    const u = createUnit(inf("x", 1000, 1000, { formation: "deployed" }));
    u.ambushBrokenSec = 60;
    expect(firepowerFactors(u, wideCtx).find((f) => f.id === "ambushBroken")?.value).toBeCloseTo(AM.broken!.firepowerMultiplier);
    expect(damageTakenFactors(u, wideCtx).find((f) => f.id === "ambushBroken")?.value).toBeCloseTo(AM.broken!.damageTakenMultiplier);
  });

  it("標準の姿勢の敵と撃ち合っても伏撃は崩れない", () => {
    const s = state(
      inf("d", 5950, 5150, { stance: "ambush", formation: "deployed", facing: 90 }),
      ger("g", 6150, 5150, { formation: "deployed", facing: 270 }),
    );
    expect(resolveTurn(s, [], wideCtx).events.some((e) => e.type === "ambushBroken")).toBe(false);
    expect(unitOf(resolveTurn(s, [], wideCtx).state, "d").ambushBrokenSec).toBeUndefined();
  });

  it("伏撃の陣地は軽い(陣地の上限を下げる)", () => {
    expect(rules.stances.ambush!.entrenchmentCapModifier).toBeLessThan(0);
  });
});
