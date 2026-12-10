import { describe, expect, it } from "vitest";
import { saturatedFlak } from "../src/airops/flights.js";

// 対空砲火の飽和(ユーザー判断 2026-12-10。docs/research/divisional-troops.md の2.3)
describe("対空砲火の飽和", () => {
  it("書かなければ比例のまま", () => {
    expect(saturatedFlak(20)).toBe(20);
  });
  it("少ないうちはほぼ比例、厚い所では上限に近づく", () => {
    expect(saturatedFlak(0.5, 5)).toBeCloseTo(0.476, 2);
    expect(saturatedFlak(20, 5)).toBeLessThan(5);
    expect(saturatedFlak(20, 5)).toBeGreaterThan(saturatedFlak(4, 5));
    expect(saturatedFlak(60, 5)).toBeLessThanOrEqual(5);
  });
});
