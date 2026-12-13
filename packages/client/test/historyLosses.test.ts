import { describe, expect, it } from "vitest";
import { exchangeRatio, lossGrade, lossVerdict } from "../src/historyLosses.js";

describe("史実の損害との比べ", () => {
  it("損耗の段階:史実の半分はずっと軽い、2倍はずっと重い、ほぼ同じは史実どおり", () => {
    expect(lossGrade(0.1, 0.2).score).toBe(2);
    expect(lossGrade(0.4, 0.2).score).toBe(-2);
    expect(lossGrade(0.21, 0.2).score).toBe(0);
  });
  it("交換比は自軍の損耗が0でも跳ね上がりすぎない", () => {
    expect(exchangeRatio(0, 0.5)).toBeCloseTo(51);
    expect(exchangeRatio(0.1, 0.3)).toBeCloseTo(0.31 / 0.11);
  });
  it("史実どおりに勝って交換比が史実より良ければ、安い代価と評価する", () => {
    expect(lossVerdict({ myRank: 2, histRank: 2, own: 0.05, enemy: 0.6, histOwn: 0.15, histEnemy: 0.6 })).toContain("安い代価");
    expect(lossVerdict({ myRank: 2, histRank: 2, own: 0.4, enemy: 0.6, histOwn: 0.15, histEnemy: 0.6 })).toContain("高くついた");
    expect(lossVerdict({ myRank: -1, histRank: -2, own: 0.3, enemy: 0.3, histOwn: 0.6, histEnemy: 0.1 })).toContain("史実より良い結果");
  });
});
