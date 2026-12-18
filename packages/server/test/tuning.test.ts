import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadBiomes, loadCampaignGenerator, loadCampaigns, loadDataDir, loadGeneratorData, loadWars, startServer } from "../src/index.js";

/** 調整中の札(ユーザー判断 2026-12):戦争モードと、ナポレオン戦争・百年戦争の時代ルールで戦うものにだけ付く */
const dataDir = fileURLToPath(new URL("../../../data/", import.meta.url));
const { scenarios, packs } = loadDataDir(dataDir);
const generator = loadGeneratorData(dataDir)!;
const biomes = loadBiomes(dataDir);
const env = { packs, generator, biomes };
const campaigns = { defs: loadCampaigns(dataDir, env), env, generator: loadCampaignGenerator(dataDir)! };
const wars = loadWars(dataDir);

describe("調整中の札", () => {
  const port = 21000 + Math.floor(Math.random() * 1000);
  const base = `http://localhost:${port}`;
  let server: ReturnType<typeof startServer>;
  beforeAll(() => {
    server = startServer({ port, scenarios, packs, defaultScenario: "bastogne-1944-12-19", defaultSide: "us", generator, biomes, campaigns, wars });
  });
  afterAll(() => new Promise<void>((done) => server.wss.close(() => server.http.close(() => done()))));
  const get = async <T>(path: string) => (await (await fetch(`${base}${path}`)).json()) as T;

  it("作戦:プラツェン高地と冷戦のフルダ峡谷にだけ付き、WWII の作戦には付かない", async () => {
    const list = await get<{ id: string; tuning?: string }[]>("/api/scenarios");
    expect(list.find((s) => s.id === "pratzen-1805-12-02")?.tuning).toBeTruthy();
    expect(list.find((s) => s.id === "fulda-1980-08-04")?.tuning).toBeTruthy();
    expect(list.find((s) => s.id === "fulda-1962-10-27")?.tuning).toBeTruthy();
    expect(list.find((s) => s.id === "east-med-1980-08-05")?.tuning).toBeTruthy();
    expect(list.find((s) => s.id === "central-europe-air-1980-08-04")?.tuning).toBeTruthy();
    expect(list.find((s) => s.id === "bastogne-1944-12")?.tuning).toBeUndefined();
    expect(list.filter((s) => s.tuning).every((s) => ["pratzen-1805-12-02", "fulda-1980-08-04", "fulda-1962-10-27", "east-med-1980-08-05", "central-europe-air-1980-08-04"].includes(s.id))).toBe(true);
  });

  it("戦役:アウステルリッツとロワールに付き、バルジには付かない", async () => {
    const list = await get<{ id: string; tuning?: string }[]>("/api/campaigns");
    const tuned = list.filter((c) => c.tuning).map((c) => c.id).sort();
    expect(tuned).toEqual(["austerlitz-1805", "loire-1429"]);
    const detail = await get<{ tuning?: string }>("/api/campaign?id=loire-1429");
    expect(detail.tuning).toBeTruthy();
  });

  it("戦場を作る・自動生成の戦役の編成:1805年と1429年にだけ付く", async () => {
    const g = await get<{ eras: { id: string; tuning?: string }[] }>("/api/generate/options");
    expect(g.eras.filter((e) => e.tuning).map((e) => e.id).sort()).toEqual(["1429-loire", "1805-austerlitz"]);
    const c = await get<{ eras: { id: string; tuning?: string }[] }>("/api/campaigns/options");
    for (const e of c.eras) expect(!!e.tuning).toBe(e.id === "1429-loire" || e.id === "1805-austerlitz");
  });

  it("戦争:一覧と定義に付く", async () => {
    const list = await get<{ id: string; tuning?: string }[]>("/api/wars");
    expect(list.every((w) => w.tuning)).toBe(true);
    const def = await get<{ tuning?: string }>("/api/war?id=europe-1941");
    expect(def.tuning).toBeTruthy();
  });
});
