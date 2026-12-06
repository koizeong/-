import type { SideReplay } from "@brigade/sim-core";
import { describe, expect, it } from "vitest";
import { airCues, groundCues } from "../src/replaySound.js";
import { pickTrack, type BgmTrack } from "../src/bgm.js";
import { initialMood, updateMood } from "../src/battleMood.js";
import { buildAirShow } from "../src/flavor.js";
import { DEFAULT_AUDIO, loadAudioSettings } from "../src/audio.js";

// 効果音と BGM(ユーザー判断 2026-12):再生に合わせて鳴らす音の段取り(音そのものはブラウザでしか鳴らない)
const track = (n: number) => Array.from({ length: n }, (_, i) => ({ t: i * 60, x: 0, y: 0, facing: 0, formation: "deployed" }));
const replay = (over: Partial<SideReplay>): SideReplay =>
  ({ own: { a: track(61) }, contacts: {}, events: [], publicEvents: [], hqEvents: [], shots: [], impacts: [], engagements: [], strikes: [], ...over }) as unknown as SideReplay;
const shot = (t: number, dir: "out" | "in", range: number, extra = {}) => ({ t, dir, ownId: "a", contactId: "c1", from: { x: 0, y: 0 }, to: { x: range, y: 0 }, ...extra });

describe("再生の効果音の段取り", () => {
  it("期待挙動:1つの小ステップの撃ち合いが多くても、鳴らすのは数を絞る(音が団子にならない)", () => {
    const shots = Array.from({ length: 40 }, () => shot(600, "out", 500));
    const cues = groundCues(replay({ shots: shots as SideReplay["shots"] }));
    expect(cues.length).toBeLessThanOrEqual(3);
    expect(cues.length).toBeGreaterThan(0);
    // 小ステップの中に散らす
    expect(cues.every((c) => c.at >= 600 && c.at < 660)).toBe(true);
  });

  it("期待挙動:遠い撃ち合いは砲の音、近い撃ち合いは小銃・機関銃", () => {
    const far = groundCues(replay({ shots: [shot(60, "out", 3000)] as SideReplay["shots"] }));
    const near = groundCues(replay({ shots: [shot(60, "out", 400)] as SideReplay["shots"] }));
    expect(far[0]!.kind).toBe("cannon");
    expect(["rifle", "mg"]).toContain(near[0]!.kind);
  });

  it("期待挙動:艦砲は撃った時に砲声、飛んだ後に当たれば炸裂・外れれば水柱", () => {
    const cues = groundCues(replay({ shots: [shot(120, "out", 10000, { hits: 1 }), shot(180, "in", 10000, { hits: 0 })] as SideReplay["shots"] }));
    const kinds = cues.map((c) => c.kind);
    expect(kinds.filter((k) => k === "naval")).toHaveLength(2);
    const hit = cues.find((c) => c.kind === "shellHit")!;
    expect(hit.at).toBeGreaterThan(120);
    expect(kinds).toContain("splash");
  });

  it("期待挙動:砲撃の着弾・被雷・撃破にも音が付く", () => {
    const cues = groundCues(
      replay({
        impacts: [{ t: 300, kind: "artillery", own: true, x: 0, y: 0, radiusM: 200 }],
        events: [{ t: 400, unitId: "a", type: "torpedoHit" } as never, { t: 500, unitId: "a", type: "destroyed" }],
      }),
    );
    expect(cues.map((c) => c.kind)).toEqual(["artillery", "torpedo", "explosion"]);
  });

  it("期待挙動:航空の場面は始めに機の唸り、攻撃の場面は真ん中で投弾の爆発", () => {
    const pt = (t: number, x: number, phase: string) => ({ t, x, y: 5000, aircraft: 4, phase });
    const rp = replay({ flights: [{ id: "f", own: true, mission: "support", points: [pt(600, 0, "inbound"), pt(660, 5000, "station"), pt(720, 5000, "station")], fx: [{ t: 660, kind: "attack" }] }] });
    const show = buildAirShow(rp, 6000, () => "");
    const cues = airCues(show);
    const v = show.vignettes[0]!;
    expect(cues[0]).toMatchObject({ kind: "plane", at: v.start });
    expect(cues.some((c) => c.kind === "explosion" || c.kind === "mg")).toBe(true);
  });
});

describe("BGM の曲選び", () => {
  const list = [
    { file: "t.m4a", scenes: ["title" as const, "winning" as const] },
    { file: "b1.m4a", scenes: ["battle" as const] },
    { file: "b2.m4a", scenes: ["battle" as const] },
    { file: "b3.m4a", scenes: ["battle" as const] },
  ];
  it("期待挙動:場面に曲がいくつかあれば、前の曲を避けてでたらめに選ぶ", () => {
    for (const r of [0, 0.3, 0.6, 0.99]) {
      const t = pickTrack(list, "battle", r, "b2.m4a")!;
      expect(t.file).not.toBe("b2.m4a");
      expect(t.file).toMatch(/^b/);
    }
    expect(new Set([0, 0.4, 0.8].map((r) => pickTrack(list, "battle", r)!.file)).size).toBe(3);
  });
  it("期待挙動:曲のない場面は、戦闘の系統なら戦闘の曲、ほかは表紙の曲", () => {
    expect(pickTrack(list, "naval", 0)!.file).toBe("b1.m4a");
    expect(pickTrack(list, "losing", 0)!.file).toBe("b1.m4a");
    expect(pickTrack(list, "winning", 0, "t.m4a")!.file).toBe("t.m4a");
    expect(pickTrack(list, "report", 0)!.file).toBe("t.m4a");
    expect(pickTrack([], "title", 0)).toBeNull();
  });
  it("同梱の曲は manifest に書いた場面に揃っていて、ファイルがある", async () => {
    const { readFileSync, existsSync } = await import("node:fs");
    const { fileURLToPath } = await import("node:url");
    const dir = fileURLToPath(new URL("../public/audio/bgm/", import.meta.url));
    const m = JSON.parse(readFileSync(dir + "manifest.json", "utf8")) as { tracks: BgmTrack[] };
    for (const t of m.tracks) expect(existsSync(dir + t.file), t.file).toBe(true);
    for (const sc of ["title", "strategy", "report", "battle", "winning", "losing"] as const) expect(m.tracks.some((t) => t.scenes.includes(sc))).toBe(true);
    expect(m.tracks.filter((t) => t.scenes.includes("battle")).length).toBe(3);
  });
});

describe("BGM の戦況(頻繁に変えない縛り)", () => {
  const base = { ownLoss: 0, enemyLoss: 0, objectives: { a: "us", b: "de" }, mySide: "us" };
  const run = (steps: Partial<typeof base & { turn: number }>[]) => {
    let st = initialMood();
    const moods: string[] = [];
    steps.forEach((x, i) => {
      st = updateMood(st, { ...base, turn: i + 1, ...x });
      moods.push(st.mood);
    });
    return moods;
  };
  it("期待挙動:敵の損耗が大きくても、2ターン続くまでは変えない。始めのターンは通常のまま", () => {
    const m = run([{ enemyLoss: 0.3 }, { enemyLoss: 0.3 }, { enemyLoss: 0.3 }, { enemyLoss: 0.3 }]);
    expect(m).toEqual(["normal", "normal", "normal", "winning"]);
  });
  it("期待挙動:1ターンだけの揺れでは変えず、閾値の近くで行き来しない", () => {
    expect(run([{}, {}, { ownLoss: 0.2 }, {}, { ownLoss: 0.2 }, {}])).toEqual(Array(6).fill("normal"));
    // 優勢に入った後は、点が少し下がってもとどまる
    const m = run([{}, {}, { enemyLoss: 0.15 }, { enemyLoss: 0.15 }, { enemyLoss: 0.06 }, { enemyLoss: 0.06 }]);
    expect(m.slice(3)).toEqual(["winning", "winning", "winning"]);
  });
  it("期待挙動:目標を奪われ続けると劣勢", () => {
    const lost = { objectives: { a: "de", b: "de" } };
    expect(run([{}, {}, lost, lost]).at(-1)).toBe("losing");
  });
  it("同じターンを何度測っても変わらない", () => {
    let st = initialMood();
    for (let i = 0; i < 5; i++) st = updateMood(st, { ...base, turn: 4, enemyLoss: 0.5 });
    expect(st.mood).toBe("normal");
  });
});

describe("音量の設定", () => {
  it("保存がなければ既定の値(ブラウザの外でも落ちない)", () => {
    expect(loadAudioSettings()).toEqual(DEFAULT_AUDIO);
  });
});

// 録音の素材(ユーザー判断 2026-12):manifest.json の種類・ファイル・出典が揃っていること(公開のリポジトリなので CC0・PD だけ)
describe("効果音の素材の一覧", async () => {
  const { readFileSync, existsSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const { SFX_KINDS } = await import("../src/audio.js");
  const dir = fileURLToPath(new URL("../public/audio/sfx/", import.meta.url));
  const m = JSON.parse(readFileSync(dir + "manifest.json", "utf8")) as {
    files: Record<string, string | string[]>;
    gain: Record<string, number>;
    credits: { title: string; author: string; license: string; source: string }[];
  };
  it("種類は効果音の種類のどれかで、ファイルはみなある", () => {
    for (const [kind, files] of Object.entries(m.files)) {
      expect(SFX_KINDS).toContain(kind);
      for (const f of Array.isArray(files) ? files : [files]) expect(existsSync(dir + f), f).toBe(true);
    }
    for (const kind of Object.keys(m.gain)) expect(m.files[kind]).toBeDefined();
  });
  it("出典は CC0 かパブリックドメインだけ", () => {
    expect(m.credits.length).toBeGreaterThan(0);
    for (const c of m.credits) {
      expect(["CC0", "パブリックドメイン"]).toContain(c.license);
      expect(c.source).toMatch(/^https:\/\//);
    }
  });
});
