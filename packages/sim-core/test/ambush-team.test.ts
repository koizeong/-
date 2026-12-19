import { describe, expect, it } from "vitest";
import { ambushTeamId, applyOrders, resolveTurn, toeHitPoints, type GameState, type HqCommand, type SimContext, type Unit } from "../src/index.js";
import { ger, inf, rules, state, unitOf, wideCtx } from "./helpers.js";

/**
 * 伏撃班(ユーザー判断 2026-12、docs/research/ambush.md の7):連隊から戦力の一部を分けて前の森に出す。
 * 試験の地図(wideCtx)は x 5000〜6000・y 5000〜6000 が森林、y=5000 に東西の幹線
 */
const TEAM = rules.combat.ambush!.team!;
const FOREST = { x: 5500, y: 5150 };

const send = (side = "us", unitId = "d", target = FOREST): HqCommand => ({ side, type: "ambushTeam", unitId, target });

function total(s: GameState, side: string, c: SimContext = wideCtx): number {
  return s.units.filter((u) => u.side === side).reduce((a, u) => a + toeHitPoints(c.toes.toes[u.toe]!) * u.strength, 0);
}

describe("伏撃班", () => {
  it("連隊から戦力の一部を分けて森へ出し、着くと伏撃の姿勢で待つ(戦力の合計は変わらない)", () => {
    const s = state(inf("d", 5500, 4600, { formation: "deployed" }));
    const r = resolveTurn(s, [], wideCtx, [send()]);
    const r2 = resolveTurn(r.state, [], wideCtx);
    const team = unitOf(r2.state, ambushTeamId("d"));
    expect(team.ambushTeam?.of).toBe("d");
    expect(team.strength).toBeCloseTo(TEAM.share, 2);
    expect(unitOf(r.state, "d").strength).toBeCloseTo(1 - TEAM.share, 2);
    expect(total(r.state, "us")).toBeCloseTo(total(s, "us"), 6);
    expect(Math.hypot(team.pos.x - FOREST.x, team.pos.y - FOREST.y)).toBeLessThan(1);
    expect(team.stance).toBe("ambush");
    expect(r.events.some((e) => e.type === "ambushTeamOut" && e.unitId === team.id)).toBe(true);
  });

  it("出せない所・出せない部隊は弾く(隠れられない平地・遠すぎる・2つ目・砲兵)", () => {
    const s = state(
      inf("d", 5500, 4200, { formation: "deployed" }),
      inf("e", 5500, 2500, { formation: "deployed" }),
      inf("a", 5000, 4200, { branch: "artillery", formation: "deployed" }),
    );
    const reasons = resolveTurn(s, [], wideCtx, [
      send("us", "d", { x: 5500, y: 4500 }),
      send("us", "e"),
      send("us", "d"),
      send("us", "d"),
      send("us", "a"),
    ]).rejectedHqCommands.map((x) => x.reason);
    expect(reasons).toEqual([
      "隠れられる地形(森・町など)を選んでください",
      "部隊から 2km の内で選んでください",
      "この部隊はもう伏撃班を出しています",
      "この部隊は伏撃班を出せません(歩兵・機甲などの戦う部隊だけ)",
    ]);
  });

  it("支援ポイントを1つ使う", () => {
    const c: SimContext = { ...wideCtx, scenario: { ...wideCtx.scenario, commandPoints: { us: 0 } } };
    const r = resolveTurn(state(inf("d", 5500, 4200, { formation: "deployed" })), [], c, [send()]);
    expect(r.rejectedHqCommands.map((x) => x.reason)).toEqual(["支援ポイントが足りません"]);
  });

  it("回収:伏撃をやめて元の部隊へ歩いて戻り、近づくと合流する(支援ポイントは使わない)", () => {
    const s = state(inf("d", 5500, 4600, { formation: "deployed" }));
    const out = resolveTurn(resolveTurn(s, [], wideCtx, [send()]).state, [], wideCtx);
    expect(unitOf(out.state, ambushTeamId("d")).stance).toBe("ambush");
    const c: SimContext = { ...wideCtx, scenario: { ...wideCtx.scenario, commandPoints: { us: 0 } } };
    const recall: HqCommand = { side: "us", type: "recallAmbushTeam", unitId: "d" };
    let r = resolveTurn({ ...out.state, supportPoints: { us: 0 } }, [], c, [recall]);
    expect(r.rejectedHqCommands).toEqual([]);
    expect(r.events.some((e) => e.type === "ambushTeamRecalled" && e.unitId === ambushTeamId("d"))).toBe(true);
    for (let i = 0; i < 3 && r.state.units.some((u) => u.id === ambushTeamId("d")); i++) r = resolveTurn(r.state, [], c);
    expect(r.state.units.some((u) => u.id === ambushTeamId("d"))).toBe(false);
    expect(unitOf(r.state, "d").strength).toBeCloseTo(1, 6);
  });

  it("回収は出している班にだけ、1回だけ", () => {
    const s = state(inf("d", 5500, 4600, { formation: "deployed" }), inf("e", 5000, 3000, { formation: "deployed" }));
    const out = resolveTurn(s, [], wideCtx, [send()]);
    const recall = (unitId: string): HqCommand => ({ side: "us", type: "recallAmbushTeam", unitId });
    const reasons = resolveTurn(out.state, [], wideCtx, [recall("e"), recall("d"), recall("d")]).rejectedHqCommands.map((x) => x.reason);
    expect(reasons).toEqual(["この部隊は伏撃班を出していません", "もう回収を命じています"]);
  });

  it("伏撃班には命令できない", () => {
    const r = resolveTurn(state(inf("d", 5500, 4200, { formation: "deployed" })), [], wideCtx, [send()]);
    const byId = new Map(r.state.units.map((u) => [u.id, structuredClone(u) as Unit]));
    const rejected = applyOrders(byId, [{ unitId: ambushTeamId("d"), waypoints: [{ x: 1000, y: 1000 }] }], wideCtx);
    expect(rejected[0]?.reason).toBe("伏撃班には命令できません(撃ち合いの後に元の部隊へ戻ります)");
  });

  it("期待挙動:森の脇を通る縦隊を伏撃し、撃ち合いの後に親へ戻る(戦果は親の部隊に数える)", () => {
    const c: SimContext = { ...wideCtx, scenario: { ...wideCtx.scenario, maxTurns: 10 } };
    // 親は道から見えない後ろ(2km 先)に置き、伏撃班が着くまで待つ
    let s = resolveTurn(state(inf("d", 5500, 3200, { formation: "deployed" })), [], c, [send()]).state;
    for (let i = 0; i < 4 && unitOf(s, ambushTeamId("d")).stance !== "ambush"; i++) s = resolveTurn(s, [], c).state;
    expect(unitOf(s, ambushTeamId("d")).stance).toBe("ambush");
    s = structuredClone(s);
    s.units.push(...state(ger("g", 7500, 5000, { formation: "column", moveMode: "march", facing: 270 })).units);
    const r1 = resolveTurn(s, [{ unitId: "g", waypoints: [{ x: 1000, y: 5000 }], moveMode: "march" }], c);
    expect(r1.events.some((e) => e.type === "ambushed" && e.unitId === "g")).toBe(true);
    // 撃ち合いを始めてから returnAfterMinutes 経てば戻る(このターンに残りがなければ次のターンに)
    const r = resolveTurn(r1.state, [], c);
    const back = [...r1.events, ...r.events].find((e) => e.type === "ambushTeamReturned" && e.unitId === ambushTeamId("d"));
    const sprung = r1.events.find((e) => e.type === "ambushSprung")!;
    expect(back && back.t - sprung.t).toBeGreaterThanOrEqual(TEAM.returnAfterMinutes * 60 - 60);
    expect(back && back.t - sprung.t).toBeLessThanOrEqual(TEAM.returnAfterMinutes * 60 + 60);
    expect(r.state.units.some((u) => u.id === ambushTeamId("d"))).toBe(false);
    expect(r.events.some((e) => e.type === "destroyed" && e.unitId === ambushTeamId("d"))).toBe(false);
    expect(unitOf(r.state, "d").strength).toBeGreaterThan(1 - TEAM.share);
    expect(r.state.ledger?.[ambushTeamId("d")]).toBeUndefined();
    expect(r.state.ledger?.["d"]?.dealt ?? 0).toBeGreaterThan(0);
  });

  it("試合が終わるときは、出ている伏撃班を親に戻す(戦役へ持ち越すのは親だけ)", () => {
    const c: SimContext = { ...wideCtx, scenario: { ...wideCtx.scenario, maxTurns: 1 } };
    const r = resolveTurn(state(inf("d", 5500, 4200, { formation: "deployed" })), [], c, [send()]);
    expect(r.state.units.map((u) => u.id)).toEqual(["d"]);
    expect(unitOf(r.state, "d").strength).toBeCloseTo(1, 6);
  });

  it("伏撃の姿勢は大隊以下の部隊だけが取れる(連隊は伏撃班で)", () => {
    const byId = new Map([
      ["r", structuredClone(state(inf("r", 1000, 1000, { formation: "deployed" })).units[0]!)],
      ["b", structuredClone(state(inf("b", 2000, 1000, { formation: "deployed", toe: "infantry_battalion" })).units[0]!)],
    ]);
    const rejected = applyOrders(byId, [{ unitId: "r", stance: "ambush" }, { unitId: "b", stance: "ambush" }], wideCtx);
    expect(rejected.map((x) => x.unitId)).toEqual(["r"]);
    expect(rejected[0]!.reason).toContain("大隊");
  });
});
