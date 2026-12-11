import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BiomePackSchema, generateMap, type TerrainFeature } from "../src/index.js";

const pack = BiomePackSchema.parse(JSON.parse(readFileSync(new URL("../../../data/generators/biomes.json", import.meta.url), "utf-8")));
const gen = (seed: number, features?: TerrainFeature[], featureSide?: 0 | 1) =>
  generateMap({ seed, widthM: 16000, heightM: 12000, cellSizeM: 250, axis: "ew", biome: pack.biomes["western-farmland"]!, ...(features ? { features } : {}), ...(featureSide !== undefined ? { featureSide } : {}) });
const count = (g: ReturnType<typeof gen>, role: string, pred: (c: number, r: number) => boolean = () => true) =>
  g.roles.reduce((n, row, r) => n + row.filter((x, c) => x === role && pred(c, r)).length, 0);

describe("史実の地形の寄せ", () => {
  it("寄せのない地図は今までと同じ(寄せは別の乱数の流れ)", () => {
    const a = gen(5);
    expect(a.landmarks).toEqual([]);
    expect(gen(5, [])).toEqual(a);
  });
  it("高地は守る側(東)の帯に塊で置き、目印に名前が付く", () => {
    for (const seed of [1, 2, 3]) {
      const g = gen(seed, [{ kind: "heights", name: "モンテ・カッシーノ" }], 1);
      const lm = g.landmarks.find((l) => l.kind === "heights")!;
      expect(lm.name).toBe("モンテ・カッシーノ");
      expect(lm.x / 16000).toBeGreaterThan(0.6);
      expect(count(g, "hill", (c) => c >= 40)).toBeGreaterThan(count(gen(seed), "hill", (c) => c >= 40) + 20);
    }
  });
  it("大きな町は名前どおりで、ほかの町より大きい", () => {
    const g = gen(4, [{ kind: "city", name: "スターリングラード" }], 0);
    const city = g.towns.find((t) => t.name === "スターリングラード")!;
    expect(city).toBeDefined();
    expect(city.x / 16000).toBeLessThan(0.4); // 守る側は西
    expect(Math.max(...g.towns.filter((t) => t !== city).map((t) => t.cells))).toBeLessThan(city.cells);
  });
  it("川は横の端から端まで、両軍の間を流れる", () => {
    const g = gen(6, [{ kind: "river", big: true }], 1);
    const rows = g.roles.length;
    for (let r = 0; r < rows; r++) {
      const cols = g.roles[r]!.map((x, c) => (x === "bigRiver" ? c : -1)).filter((c) => c >= 0 && c >= 24 && c <= 44);
      expect(cols.length).toBeGreaterThan(0);
    }
  });
  it("峠は両翼が峻険な高地になり、真ん中は通れる", () => {
    const g = gen(7, [{ kind: "pass" }], 1);
    const mid = Math.floor(g.roles[0]!.length * 0.55);
    const col = g.roles.map((row) => row[mid]!);
    expect(col[0]).toBe("peak");
    expect(col[col.length - 1]).toBe("peak");
    expect(col[Math.floor(col.length / 2)]).not.toBe("peak");
  });
  it("尾根・森も足せる", () => {
    const base = gen(8);
    expect(count(gen(8, [{ kind: "ridge" }], 1), "hill")).toBeGreaterThan(count(base, "hill") + 30);
    expect(count(gen(8, [{ kind: "forest" }]), "wood")).toBeGreaterThan(count(base, "wood"));
  });
});
