import type { SideReplay } from "@brigade/sim-core";
import { describe, expect, it } from "vitest";
import { airCues, groundCues } from "../src/replaySound.js";
import { pickTrack } from "../src/bgm.js";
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
    { file: "t.ogg", scenes: ["title" as const] },
    { file: "b1.ogg", scenes: ["battle" as const] },
    { file: "b2.ogg", scenes: ["battle" as const] },
    { file: "v.ogg", scenes: ["victory" as const], once: true },
  ];
  it("期待挙動:場面に曲が2つあれば順に回す", () => {
    expect(pickTrack(list, "battle", 0)!.file).toBe("b1.ogg");
    expect(pickTrack(list, "battle", 1)!.file).toBe("b2.ogg");
    expect(pickTrack(list, "battle", 2)!.file).toBe("b1.ogg");
  });
  it("期待挙動:曲のない場面は表紙の曲。勝敗の曲がなければ鳴らさない", () => {
    expect(pickTrack(list, "naval", 0)!.file).toBe("t.ogg");
    expect(pickTrack(list, "defeat", 0)).toBeNull();
    expect(pickTrack([], "title", 0)).toBeNull();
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
