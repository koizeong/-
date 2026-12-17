import { describe, expect, it } from "vitest";
import { antiAirAt, antiAirReachOf, createUnit, type SimContext } from "../src/index.js";
import { inf, loadPacks, wideCtx } from "./helpers.js";

/**
 * 地対空誘導弾と高さの帯(CW3a、docs/research/cold-war.md の3.3・7)。武器の antiAirAltitude × 機の air.altitude の倍率は
 * ルールパック cold-war の antiAir.altitude。誘導弾は武器の antiAirRadiusM で遠くまで届く
 */
const packs = loadPacks();
const cw = packs.rules["cold-war"]!;
const ctx: SimContext = {
  ...wideCtx,
  rules: cw,
  weapons: { id: "*", weapons: Object.assign({}, ...Object.values(packs.weapons).map((w) => w.weapons)) },
  toes: { id: "*", toes: Object.assign({}, ...Object.values(packs.toes).map((t) => t.toes)) },
};
const unit = (toe: string) => createUnit(inf(toe, 5000, 5000, { branch: "anti_aircraft", toe }));
const at = (d: number) => ({ x: 5000 + d, y: 5000 });

describe("地対空誘導弾と高さの帯(cold-war)", () => {
  it("誘導弾の連隊は 20km 先まで届き、機関砲の中隊は 3km の内だけ", () => {
    expect(antiAirReachOf(unit("su80-sam-regt-sa6"), ctx, 2500)).toBe(20000);
    expect(antiAirAt(unit("su80-sam-regt-sa6"), at(15000), ctx, 2500)).toBeGreaterThan(0);
    expect(antiAirAt(unit("su80-aa-bty"), at(15000), ctx, 2500)).toBe(0);
    expect(antiAirAt(unit("su80-aa-bty"), at(2000), ctx, 2500)).toBeGreaterThan(0);
  });

  it("期待挙動:低く飛ぶヘリコプターは高い所向けの誘導弾(ホーク・SA-6)に捉えにくく、機関砲・携帯式には同じように撃たれる", () => {
    const sa6 = unit("su80-sam-regt-sa6");
    expect(antiAirAt(sa6, at(3000), ctx, 2500, "low")).toBeCloseTo(antiAirAt(sa6, at(3000), ctx, 2500, "medium") * 0.3);
    const shilka = unit("su80-aa-bty");
    expect(antiAirAt(shilka, at(1000), ctx, 2500, "low")).toBeCloseTo(antiAirAt(shilka, at(1000), ctx, 2500, "medium"));
  });

  it("期待挙動:高い所の機には機関砲・携帯式が届きにくく、ホークは満で撃つ", () => {
    const hawk = unit("uscw-hawk-bn");
    expect(antiAirAt(hawk, at(3000), ctx, 2500, "high")).toBeCloseTo(antiAirAt(hawk, at(3000), ctx, 2500, "medium"));
    const ada = unit("us80-ada-bn");
    // チャパラル(両方)は高さで変わらず、バルカン(低い所向け)だけが落ちる
    const hi = antiAirAt(ada, at(1000), ctx, 2500, "high");
    const mid = antiAirAt(ada, at(1000), ctx, 2500, "medium");
    expect(hi).toBeLessThan(mid);
    expect(hi).toBeGreaterThan(mid * 0.2);
  });

  it("高さの帯のないルールパック(ww1-korea)では倍率がかからない", () => {
    const old: SimContext = { ...ctx, rules: packs.rules["ww1-korea"]! };
    const sa6 = unit("su80-sam-regt-sa6");
    expect(antiAirAt(sa6, at(3000), old, 2500, "low")).toBeCloseTo(antiAirAt(sa6, at(3000), old, 2500, "medium"));
  });

  it("1980年の機動の大隊は携帯式の誘導弾を持つ(1962年は持たない)", () => {
    expect(antiAirReachOf(createUnit(inf("a", 0, 0, { toe: "us80-mech-bn" })), ctx, 2500)).toBe(4500);
    expect(antiAirReachOf(createUnit(inf("b", 0, 0, { toe: "su80-mr-bn-bmp" })), ctx, 2500)).toBe(3500);
    expect(antiAirReachOf(createUnit(inf("c", 0, 0, { toe: "us62-mech-bn" })), ctx, 2500)).toBeLessThan(3000);
  });
});
