import { describe, expect, it } from "vitest";
import { resolveTurn } from "../src/index.js";
import { branches, inf, state, unitOf, wideCtx } from "./helpers.js";

/** 砲兵の陣地転換(ユーザー判断 2026-12):牽引の砲兵は戦闘移動できず、撤収と陣地進入に時間がかかる。自走砲兵は速い */
const ART = branches.branches["artillery"]!;
const SP = branches.branches["sp_artillery"]!;

describe("砲兵の陣地転換", () => {
  it("牽引の砲兵は戦闘移動を命じても縦隊で動く", () => {
    const s = state(inf("a", 2000, 2000, { branch: "artillery", formation: "deployed" }));
    const r = resolveTurn(s, [{ unitId: "a", waypoints: [{ x: 6000, y: 2000 }], moveMode: "combat" }], wideCtx);
    const u = unitOf(r.state, "a");
    expect(u.moveMode).toBe("march");
    expect(u.formation).toBe("column");
  });

  it("期待挙動:展開した牽引の砲兵は、撤収(packUpMinutes)が済むまで動き出さない", () => {
    expect(ART.marchOnly).toBe(true);
    expect(ART.packUpMinutes).toBeGreaterThan(SP.packUpMinutes);
    const s = state(inf("a", 2000, 2000, { branch: "artillery", formation: "deployed" }));
    const r = resolveTurn(s, [{ unitId: "a", waypoints: [{ x: 9000, y: 2000 }] }], wideCtx);
    const track = r.tracks["a"] ?? [];
    const firstMove = track.find((p) => p.x > 2001);
    expect(firstMove).toBeDefined();
    expect(firstMove!.t).toBeGreaterThanOrEqual(ART.packUpMinutes * 60 - 120);
    // 縦隊のまま止まっていた砲兵は、撤収なしですぐ動く
    const col = resolveTurn(state(inf("a", 2000, 2000, { branch: "artillery", formation: "column" })), [{ unitId: "a", waypoints: [{ x: 9000, y: 2000 }] }], wideCtx);
    expect((col.tracks["a"] ?? []).find((p) => p.x > 2001)!.t).toBeLessThan(300);
  });

  it("期待挙動:同じ距離を動くと、自走砲兵は牽引の砲兵より先に着く(撤収が短い)", () => {
    const go = (branch: string) => {
      const r = resolveTurn(state(inf("a", 2000, 2000, { branch, toe: branch === "sp_artillery" ? "sp_artillery_battalion" : "artillery_battalion", formation: "deployed" })), [{ unitId: "a", waypoints: [{ x: 3000, y: 2000 }] }], wideCtx);
      return (r.tracks["a"] ?? []).find((p) => p.x >= 2999)?.t ?? Infinity;
    };
    expect(go("sp_artillery")).toBeLessThan(go("artillery"));
  });

  it("陣地進入:牽引の砲兵の展開は自走砲兵より長い", () => {
    expect(ART.deployMultiplier).toBeGreaterThan(SP.deployMultiplier);
  });
});
