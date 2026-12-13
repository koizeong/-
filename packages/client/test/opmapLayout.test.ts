import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { halfWidth, relaxLayout, shortRegionName } from "../src/opmapLayout.js";

/** 2つの箱が重なっているか(横は名前の幅、縦は丸と名前の高さ 84 の楕円で見る) */
const overlaps = (a: { x: number; y: number }, b: { x: number; y: number }, la: number, lb: number) =>
  ((b.x - a.x) / (halfWidth(la) + halfWidth(lb))) ** 2 + ((b.y - a.y) / 84) ** 2 < 0.98;

describe("戦役地図の描く位置のほどき", () => {
  it("同じ所に集まった地域は重ならないよう離れ、もとの並び(東西・南北)を保つ", () => {
    const boxes = [
      { id: "narvik", x: 450, y: 100, label: 6 },
      { id: "harstad", x: 440, y: 92, label: 6 },
      { id: "bjornfjell", x: 462, y: 101, label: 8 },
      { id: "oslo", x: 450, y: 600, label: 4 },
    ];
    const { pos, height } = relaxLayout(boxes, 900, 70);
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++) expect(overlaps(pos[boxes[i]!.id]!, pos[boxes[j]!.id]!, boxes[i]!.label, boxes[j]!.label)).toBe(false);
    // 東西:ビョルンフェルはナルヴィクの東、ハーシュタは西。南北:オスロはいちばん南(下)
    expect(pos.bjornfjell!.x).toBeGreaterThan(pos.harstad!.x);
    expect(pos.oslo!.y).toBeGreaterThan(Math.max(pos.narvik!.y, pos.harstad!.y, pos.bjornfjell!.y));
    expect(height).toBeGreaterThan(0);
  });

  it("離れている地域は動かさない(上の縁に合わせてずらすだけ)", () => {
    const { pos } = relaxLayout([{ id: "a", x: 100, y: 100, label: 4 }, { id: "b", x: 600, y: 500, label: 4 }], 900, 70);
    expect(pos.b!.x - pos.a!.x).toBeCloseTo(500);
    expect(pos.b!.y - pos.a!.y).toBeCloseTo(400);
  });

  it("毎回同じ形になる", () => {
    const boxes = [1, 2, 3, 4, 5].map((i) => ({ id: `r${i}`, x: 300 + i, y: 300, label: 5 }));
    expect(relaxLayout(boxes, 900, 70)).toEqual(relaxLayout(boxes, 900, 70));
  });

  it("同梱の戦役の地図はどれも、はっきり離れた地域どうしの東西・南北の並びを入れ替えない(史実の位置関係)", () => {
    const dir = fileURLToPath(new URL("../../../data/campaigns/", import.meta.url));
    for (const f of readdirSync(dir)) {
      const c = JSON.parse(readFileSync(dir + f, "utf-8")) as { regions: Record<string, { name: string; x: number; y: number; mapX?: number; mapY?: number }> };
      const regs = Object.entries(c.regions);
      const W = 900;
      const PAD = 70;
      const xs = regs.map(([, r]) => r.mapX ?? r.x);
      const ys = regs.map(([, r]) => r.mapY ?? r.y);
      const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      const k = (W - 2 * PAD) / Math.max(1, x1 - x0, ((y1 - y0) * (W - 2 * PAD)) / (W * 1.6 - 2 * PAD));
      const h0 = Math.max(320, (y1 - y0) * k + 2 * PAD);
      const { pos } = relaxLayout(
        regs.map(([id, r]) => ({ id, x: PAD + ((r.mapX ?? r.x) - x0) * k, y: h0 - PAD - ((r.mapY ?? r.y) - y0) * k, label: shortRegionName(r.name).length + 3 })),
        W,
        PAD,
      );
      // 本当の位置(km)で地図の広さの4%より離れ、その向きが主な組
      const gx = regs.map(([, r]) => r.x);
      const gy = regs.map(([, r]) => r.y);
      const th = Math.max(Math.max(...gx) - Math.min(...gx), Math.max(...gy) - Math.min(...gy)) * 0.04;
      const flips: string[] = [];
      for (let i = 0; i < regs.length; i++)
        for (let j = i + 1; j < regs.length; j++) {
          const [a, ra] = regs[i]!;
          const [b, rb] = regs[j]!;
          const dx = rb.x - ra.x;
          const dy = rb.y - ra.y;
          if (Math.abs(dx) > th && Math.abs(dx) > Math.abs(dy) * 0.5 && Math.sign(dx) !== Math.sign(pos[b]!.x - pos[a]!.x)) flips.push(`${f} ${a}/${b} 東西`);
          if (Math.abs(dy) > th && Math.abs(dy) > Math.abs(dx) * 0.5 && Math.sign(dy) !== Math.sign(pos[a]!.y - pos[b]!.y)) flips.push(`${f} ${a}/${b} 南北`);
        }
      expect(flips).toEqual([]);
    }
  });

  it("地図に出す名前は括弧の前まで", () => {
    expect(shortRegionName("ハーシュタ(バルドゥフォス飛行場)")).toBe("ハーシュタ");
    expect(shortRegionName("オスロ")).toBe("オスロ");
  });
});
