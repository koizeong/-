import { describe, expect, it } from "vitest";
import { firstMismatch, stateChecksum, type GameState } from "../src/index.js";

describe("状態のチェックサム", () => {
  const s = { turn: 2, time: 3600, units: [{ id: "a", x: 1.5, y: 2 }], rngState: [1, 2, 3, 4] } as unknown as GameState;
  it("同じ中身なら同じ。キーの順序には依存しない", () => {
    const reordered = { rngState: [1, 2, 3, 4], units: [{ y: 2, x: 1.5, id: "a" }], time: 3600, turn: 2 } as unknown as GameState;
    expect(stateChecksum(s)).toBe(stateChecksum(reordered));
    expect(stateChecksum(s)).toMatch(/^[0-9a-f]{16}$/);
  });
  it("位置・乱数の状態が少しでも違えば違う", () => {
    expect(stateChecksum({ ...s, units: [{ id: "a", x: 1.5000001, y: 2 }] } as unknown as GameState)).not.toBe(stateChecksum(s));
    expect(stateChecksum({ ...s, rngState: [1, 2, 3, 5] } as unknown as GameState)).not.toBe(stateChecksum(s));
  });
  it("食い違った最初のターンを返す。記録にないターン・チェックサムのない記録は比べない", () => {
    expect(firstMismatch(["a", "b", "c"], ["a", "b", "c"])).toBeNull();
    expect(firstMismatch(["a", "x", "c"], ["a", "b", "c"])).toBe(2);
    expect(firstMismatch(["a"], ["a", "b"])).toBeNull();
    expect(firstMismatch(undefined, ["a"])).toBeNull();
  });
});
