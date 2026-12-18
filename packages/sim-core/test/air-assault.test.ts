import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { parseRulePack, resolveTurn, type HqCommand, type SimContext } from "../src/index.js";
import { ger, inf, state, unitOf, unwrap, wideCtx } from "./helpers.js";

/**
 * 空中機動(CW3c、docs/research/cold-war.md の9):特技 airmobile の部隊を、司令部コマンド airAssault でヘリコプターで降着地点へ運ぶ。
 * 決まりは cold-war のルールパックの airAssault・特技 airmobile を、試験の地図(wideCtx。10km 四方)の文脈に足して使う
 */
const cw = unwrap(parseRulePack(JSON.parse(readFileSync(new URL("../../../data/rulepacks/cold-war.json", import.meta.url), "utf-8"))));
const RULE = cw.airAssault!;
const ctx: SimContext = {
  ...wideCtx,
  rules: { ...wideCtx.rules, airAssault: RULE, specialties: { ...wideCtx.rules.specialties, airmobile: cw.specialties["airmobile"]! } },
  toes: { ...wideCtx.toes, toes: { ...wideCtx.toes.toes, airmobile_bn: { ...wideCtx.toes.toes["infantry_battalion"]!, specialties: ["airmobile"] } } },
};
const heli = (x: number, y: number) => inf("h", x, y, { toe: "airmobile_bn", formation: "deployed" });
const lift = (target: { x: number; y: number }, unitId = "h"): HqCommand => ({ side: "us", type: "airAssault", unitId, target });

describe("空中機動(airAssault)", () => {
  it("ターンの始めに降着地点へ運ばれ、展開途中・制圧を受けて降りる。陣地は捨てる", () => {
    const s = state(heli(1000, 1000), ger("e", 9500, 9500));
    s.units[0]!.entrenchment = 2;
    const r = resolveTurn(s, [], ctx, [lift({ x: 3000, y: 1000 })]);
    const u = unitOf(r.state, "h");
    expect(Math.hypot(u.pos.x - 3000, u.pos.y - 1000)).toBeLessThan(800);
    const ev = r.hqEvents.find((e) => e.type === "airAssaultLanded");
    expect(ev).toMatchObject({ unitId: "h", hot: false });
    expect(u.entrenchment).toBe(0);
    expect(r.rejectedHqCommands).toEqual([]);
  });

  it("期待挙動:敵のそば(熱い降着地点)に降りると、離れた所に降りるより戦力を多く失い、制圧も重い", () => {
    const near = resolveTurn(state(heli(1000, 1000), ger("e", 4000, 1000)), [], ctx, [lift({ x: 3300, y: 1000 })]);
    const far = resolveTurn(state(heli(1000, 1000), ger("e", 9000, 9000)), [], ctx, [lift({ x: 3300, y: 1000 })]);
    const loss = (r: typeof near) => (r.hqEvents.find((e) => e.type === "airAssaultLanded") as { strengthLoss: number; hot: boolean });
    expect(loss(near).hot).toBe(true);
    expect(loss(near).strengthLoss).toBeGreaterThan(loss(far).strengthLoss);
  });

  it("期待挙動:降着地点のそばに敵の防空の部隊がいると、いないときより戦力を多く失う", () => {
    const aa = ger("aa", 5000, 2800, { toe: "aa_battalion", branch: "anti_aircraft", formation: "deployed" });
    const plain = ger("aa", 5000, 2800, { formation: "deployed" });
    const go = (enemy: typeof aa) => resolveTurn(state(heli(1000, 1000), enemy), [], ctx, [lift({ x: 5000, y: 1000 })]).hqEvents.find((e) => e.type === "airAssaultLanded") as { strengthLoss: number };
    expect(go(aa).strengthLoss).toBeGreaterThan(go(plain).strengthLoss);
  });

  it("運べない部隊・遠すぎる所・2つ目は弾く", () => {
    const s = state(heli(1000, 1000), inf("i", 2000, 1000, { toe: "infantry_battalion" }));
    // 試験の地図は10km 四方なので、届く距離を 3km に縮めて確かめる
    const short: SimContext = { ...ctx, rules: { ...ctx.rules, airAssault: { ...RULE, rangeM: 3000 } } };
    const reasons = resolveTurn(s, [], short, [
      lift({ x: 3000, y: 1000 }, "i"),
      lift({ x: 8000, y: 1000 }),
      lift({ x: 3000, y: 1000 }),
      lift({ x: 3500, y: 1000 }),
    ]).rejectedHqCommands.map((x) => x.reason);
    expect(reasons).toEqual(["この部隊は空中機動の部隊ではありません", "部隊から 3km の内で選んでください", "この部隊はもう空輸を頼んでいます"]);
  });

  it("支援ポイントを1つ使い、決まりのないルールパックでは使えない", () => {
    const c: SimContext = { ...ctx, scenario: { ...ctx.scenario, commandPoints: { us: 0 } } };
    expect(resolveTurn(state(heli(1000, 1000)), [], c, [lift({ x: 3000, y: 1000 })]).rejectedHqCommands.map((x) => x.reason)).toEqual(["支援ポイントが足りません"]);
    const old: SimContext = { ...ctx, rules: { ...ctx.rules, airAssault: undefined } };
    expect(resolveTurn(state(heli(1000, 1000)), [], old, [lift({ x: 3000, y: 1000 })]).rejectedHqCommands.map((x) => x.reason)).toEqual(["この時代のルールでは空中機動を使えません"]);
  });
});
