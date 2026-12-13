import { describe, expect, it } from "vitest";
import { mapLook } from "../src/terrainArt.js";

describe("地図の絵の平地の見た目", () => {
  it("地図に書いた look が先、なければ作戦ごとの土地柄、どちらもなければ西欧の畑", () => {
    expect(mapLook("gazala-1942-05-27")).toBe("desert");
    expect(mapLook("kursk-south-1943-07-05")).toBe("steppe");
    expect(mapLook("gazala-1942-05-27", "paddy")).toBe("paddy");
    expect(mapLook("bastogne-1944-12")).toBe("farmland");
    expect(mapLook("x", "unknown-look")).toBe("farmland");
  });
});
