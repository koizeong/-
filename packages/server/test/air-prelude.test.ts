import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { loadDataDir, Match, scenarioSummary, startScenario } from "../src/index.js";

const { scenarios, packs } = loadDataDir(fileURLToPath(new URL("../../../data/", import.meta.url)));
const fulda = scenarios.get("fulda-1980-08-04")!;
const air = scenarios.get("central-europe-air-1980-08-04")!;
const find = (id: string) => scenarios.get(id);
const aircraft = (sc: typeof fulda, side: string) =>
  Object.fromEntries(sc.def.rules.airForces!.filter((f) => f.side === side).flatMap((f) => f.squadrons.map((q) => [q.id, q.aircraft])));

describe("前段の航空戦(BVR4)", () => {
  it("フルダ峡谷 1980 は中部ヨーロッパの航空戦を前段に持ち、一覧に名前が出る", () => {
    expect(fulda.def.airPrelude?.scenario).toBe("central-europe-air-1980-08-04");
    const s = scenarioSummary(fulda, air.def.name);
    expect(s.airPrelude?.name).toBe(air.def.name);
  });

  it("AI 同士で解くと、ヘリコプターのほかの飛行隊の機数が減り、同じ種なら同じになる", () => {
    const a = startScenario(fulda, packs, "us", { airPrelude: { mode: "auto", seed: 3 } }, find);
    const b = startScenario(fulda, packs, "us", { airPrelude: { mode: "auto", seed: 3 } }, find);
    expect(a.ok && b.ok).toBe(true);
    if (!a.ok || !b.ok) return;
    for (const side of ["us", "su"]) {
      const before = aircraft(fulda, side);
      const after = aircraft(a.value, side);
      expect(after).toEqual(aircraft(b.value, side));
      for (const [id, n] of Object.entries(after)) expect(n).toBeLessThanOrEqual(before[id]!);
      // ヘリコプターは航空撃滅戦の外
      const heli = side === "us" ? "ah1" : "mi24";
      expect(after[heli]).toBe(before[heli]);
      expect(Object.values(after).reduce((x, y) => x + y, 0)).toBeLessThan(Object.values(before).reduce((x, y) => x + y, 0));
    }
    const o = a.value.def.airPreludeOutcome!;
    expect(o.mode).toBe("auto");
    // 画面の情報はこの作戦の陣営に読み替える
    const m = new Match(a.value, "us", 1, undefined, { airPrelude: { mode: "auto", seed: 3 } });
    const info = m.info();
    expect(Object.keys(info.airPrelude!.sides).sort()).toEqual(["su", "us"]);
    expect(info.airPrelude!.winner === null || ["us", "su"].includes(info.airPrelude!.winner)).toBe(true);
  }, 60_000);

  it("遊んだ前段の記録からも作れ、記録を続きから作り直すと同じ機数になる", () => {
    // 前段を2ターンだけ遊ぶ(残りは AI 同士で解く)
    const pre = new Match(air, "nato", 5);
    pre.submit(1, [], []);
    pre.submit(2, [], []);
    const how = { airPrelude: { mode: "played" as const, record: pre.record() } };
    const a = startScenario(fulda, packs, "us", how, find);
    expect(a.ok).toBe(true);
    if (!a.ok) return;
    expect(a.value.def.airPreludeOutcome!.mode).toBe("played");
    const land = new Match(a.value, "us", 7, undefined, how);
    land.submit(1, [], []);
    const rec = land.record();
    expect(rec.airPrelude?.mode).toBe("played");
    const again = startScenario(fulda, packs, rec.side, how, find);
    expect(again.ok).toBe(true);
    if (!again.ok) return;
    expect(aircraft(again.value, "us")).toEqual(aircraft(a.value, "us"));
    const r = Match.resume(again.value, rec);
    expect(r.diverged).toBeNull();
  }, 60_000);

  it("前段の記録がほかの作戦のものなら弾く", () => {
    const other = new Match(scenarios.get("bastogne-1944-12-19")!, "us", 1);
    const r = startScenario(fulda, packs, "us", { airPrelude: { mode: "played", record: other.record() } }, find);
    expect(r.ok).toBe(false);
  });
});
