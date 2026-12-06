import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { loadCampaigns, loadDataDir, loadGeneratorData, loadBiomes, loadTutorials } from "../src/index.js";

const dataDir = fileURLToPath(new URL("../../../data/", import.meta.url));
const { scenarios, packs } = loadDataDir(dataDir);
const campaigns = loadCampaigns(dataDir, { packs, generator: loadGeneratorData(dataDir)!, biomes: loadBiomes(dataDir) });

describe("手引き", () => {
  it("data/tutorials の手引きは、形式と参照(シナリオ・陣営・部隊・地図の印)が正しい", () => {
    const list = loadTutorials(dataDir, scenarios, campaigns);
    expect(list.map((t) => t.id)).toEqual(expect.arrayContaining(["bastogne-basics", "savo-night", "air-support", "engineers", "campaign-basics"]));
    // 最後の段は条件なし(自由に遊ぶ前の締めくくり)
    for (const t of list) expect(t.steps.at(-1)!.until).toBeUndefined();
  });

  it("ない部隊を指す手引きは、どこが悪いかを書いて弾く", () => {
    const dir = mkdtempSync(join(tmpdir(), "tut-"));
    mkdirSync(join(dir, "tutorials"));
    const t = JSON.parse(readFileSync(join(dataDir, "tutorials/bastogne-basics.json"), "utf-8")) as { steps: { until?: { unitId?: string } }[] };
    t.steps.find((s) => s.until?.unitId)!.until!.unitId = "us-nobody";
    writeFileSync(join(dir, "tutorials/bad.json"), JSON.stringify(t));
    expect(() => loadTutorials(dir, scenarios)).toThrow(/us-nobody/);
  });

  it("海戦の手引きの戦隊がその陣営にない戦隊なら弾く", () => {
    const dir = mkdtempSync(join(tmpdir(), "tut-"));
    mkdirSync(join(dir, "tutorials"));
    const t = JSON.parse(readFileSync(join(dataDir, "tutorials/savo-night.json"), "utf-8")) as { steps: { until?: { type: string; squadron?: string } }[] };
    t.steps.find((s) => s.until?.type === "sea")!.until!.squadron = "al-north";
    writeFileSync(join(dir, "tutorials/bad.json"), JSON.stringify(t));
    expect(() => loadTutorials(dir, scenarios)).toThrow(/al-north/);
  });

  it("手引きのディレクトリがなければ空", () => {
    expect(loadTutorials(mkdtempSync(join(tmpdir(), "tut-")), scenarios)).toEqual([]);
  });

  it("戦役の手引き:相手の陣営の師団・ない地域・戦役のないときは弾く", () => {
    const base = JSON.parse(readFileSync(join(dataDir, "tutorials/campaign-basics.json"), "utf-8")) as { steps: { until?: { type: string; formation?: string; to?: string } }[] };
    const write = (t: unknown) => {
      const dir = mkdtempSync(join(tmpdir(), "tut-"));
      mkdirSync(join(dir, "tutorials"));
      writeFileSync(join(dir, "tutorials/bad.json"), JSON.stringify(t));
      return dir;
    };
    const enemy = structuredClone(base);
    enemy.steps.find((s) => s.until?.type === "campaignSelect")!.until!.formation = "red-armd";
    expect(() => loadTutorials(write(enemy), scenarios, campaigns)).toThrow(/red-armd/);
    const nowhere = structuredClone(base);
    nowhere.steps.find((s) => s.until?.type === "campaignOrder")!.until!.to = "atlantis";
    expect(() => loadTutorials(write(nowhere), scenarios, campaigns)).toThrow(/atlantis/);
    expect(() => loadTutorials(write(base), scenarios)).toThrow(/exercise-river/);
  });

  it("戦闘の条件を戦役の手引きに書く・作戦と戦役の両方を書くのは形式の誤り", () => {
    const base = JSON.parse(readFileSync(join(dataDir, "tutorials/campaign-basics.json"), "utf-8")) as Record<string, unknown> & { steps: { until?: unknown }[] };
    const dir = mkdtempSync(join(tmpdir(), "tut-"));
    mkdirSync(join(dir, "tutorials"));
    const mixed = structuredClone(base);
    mixed.steps[0]!.until = { type: "turn", atLeast: 2 };
    writeFileSync(join(dir, "tutorials/bad.json"), JSON.stringify(mixed));
    expect(() => loadTutorials(dir, scenarios, campaigns)).toThrow(/戦闘の条件/);
    writeFileSync(join(dir, "tutorials/bad.json"), JSON.stringify({ ...base, scenarioId: "test-air" }));
    expect(() => loadTutorials(dir, scenarios, campaigns)).toThrow(/どちらか1つ/);
  });
});
