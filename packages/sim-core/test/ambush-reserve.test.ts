import { describe, expect, it } from "vitest";
import { counterattackMultiplier, createUnit, holdingZones, resolveTurn, updateFatigue, updateMorale, type GameState } from "../src/index.js";
import { ger, inf, rules, state, unitOf, wideCtx } from "./helpers.js";

const AMBUSH = rules.stances.ambush!;
const RESERVE = rules.stances.reserve!;

/** 東から行軍で近づく独軍の縦隊を、西で待つ米軍が迎える。N ターン後の状態 */
function approach(stance: string, mode: "march" | "combat", turns: number) {
  let s: GameState = state(inf("d", 3000, 2000, { stance, formation: "deployed", facing: 90 }), ger("g", 6500, 2000, { formation: mode === "march" ? "column" : "deployed", facing: 270 }));
  let firstShot: { t: number; dist: number } | undefined;
  for (let i = 0; i < turns; i++) {
    const r = resolveTurn(s, i === 0 ? [{ unitId: "g", waypoints: [{ x: 1000, y: 2000 }], moveMode: mode }] : [], wideCtx);
    const shot = r.shots.find((x) => x.attackerId === "d");
    if (!firstShot && shot) {
      const at = (r.tracks["g"] ?? []).filter((p) => p.t <= shot.t).at(-1);
      firstShot = { t: shot.t, dist: at ? Math.abs(at.x - 3000) : NaN };
    }
    s = r.state;
  }
  return { g: unitOf(s, "g"), d: unitOf(s, "d"), firstShot };
}

describe("伏撃(ユーザー判断で使えるように直した)", () => {
  it("期待挙動:撃ち始める距離の内に敵が入るまで撃たない(標準の部隊は射程いっぱいから撃つ)", () => {
    const amb = approach("ambush", "march", 3).firstShot!;
    const std = approach("standard", "march", 3).firstShot!;
    expect(std.dist).toBeGreaterThan(AMBUSH.holdFireBeyondM! + 100);
    expect(amb.dist).toBeLessThanOrEqual(AMBUSH.holdFireBeyondM! + 50);
  });

  it("期待挙動:気づかずに踏み込んできた行軍の縦隊には、標準で待つより大きな打撃を与える", () => {
    const amb = approach("ambush", "march", 4);
    const std = approach("standard", "march", 4);
    expect(1 - amb.g.strength).toBeGreaterThan((1 - std.g.strength) * 2);
    expect(amb.g.morale).toBeLessThan(std.g.morale - 0.1);
  });

  it("隠れている間は阻止圏で敵を止めない(撃てば止める)", () => {
    const u = createUnit(inf("d", 3000, 2000, { stance: "ambush", formation: "deployed" }));
    expect(holdingZones([u], wideCtx)).toHaveLength(0);
    u.revealed = true;
    expect(holdingZones([u], wideCtx)).toHaveLength(1);
  });

  it("撃たれたら、撃ち始める距離を待たずに撃ち返す", () => {
    // 伏撃の部隊のすぐ近く(見つかる距離の内)にいる敵が先に撃つ。撃ち始める距離の外にもう1つの敵
    const s0 = state(inf("d", 3000, 2000, { stance: "ambush", formation: "deployed", facing: 90 }), ger("g", 3300, 2000, { formation: "deployed", facing: 270 }));
    const r = resolveTurn(s0, [], wideCtx);
    expect(r.shots.some((x) => x.attackerId === "d")).toBe(true);
  });
});

describe("予備(ユーザー判断で使えるように直した)", () => {
  it("士気と疲労の回復が標準より速い", () => {
    const rec = (stance: string) => {
      const u = createUnit(inf("u", 1000, 1000, { stance, formation: "deployed" }));
      u.morale = 0.5;
      u.fatigue = 0.5;
      updateMorale([u], new Set(), {}, wideCtx);
      updateFatigue([u], { moved: new Set(), fired: new Set(), hit: new Set() }, wideCtx);
      return { morale: u.morale - 0.5, fatigue: 0.5 - u.fatigue };
    };
    const std = rec("standard"), res = rec("reserve");
    expect(res.morale / std.morale).toBeCloseTo(RESERVE.moraleRecoveryMultiplier, 1);
    expect(res.fatigue / std.fatigue).toBeCloseTo(RESERVE.fatigueRecoveryMultiplier, 1);
  });

  it("予備からほかの姿勢へは、切替のターンを待たずにすぐ移る(ほかの姿勢からの切替は1ターンかかる)", () => {
    const r = resolveTurn(state(inf("a", 1000, 2000, { stance: "reserve" }), inf("b", 1000, 4000)), [
      { unitId: "a", stance: "attack" },
      { unitId: "b", stance: "attack" },
    ], wideCtx);
    // a はこのターンから強襲(1ターンで息切れして標準に戻る)。b は切替中だったので、ターンの終わりに強襲になる
    const ev = r.events.filter((e) => e.type === "stanceSpent");
    expect(ev.some((e) => e.unitId === "a")).toBe(true);
    expect(unitOf(r.state, "b").stance).toBe("attack");
  });
});

describe("予備の逆襲の力", () => {
  const C = rules.counterattack;
  const pair = (stance: string) => {
    const a = createUnit(inf("a", 1000, 1000, { stance }));
    const t = createUnit(ger("t", 1500, 1000));
    return { a, t };
  };
  it("期待挙動:予備から出ると、このターンに前進してくる敵にも反撃の力が上がる(標準は前のターンに動いた敵だけ)", () => {
    const res = pair("reserve");
    expect(counterattackMultiplier(res.a, res.t, wideCtx, "firepower", true, true)).toBeCloseTo(C.firepowerMultiplier * RESERVE.counterattackMultiplier);
    const std = pair("standard");
    expect(counterattackMultiplier(std.a, std.t, wideCtx, "firepower", true, true)).toBe(1);
  });
  it("予備からすぐほかの姿勢に移ったターンも、予備の反撃の力を持つ", () => {
    const { a, t } = pair("attack");
    a.releasedFrom = "reserve";
    t.movedLastTurn = true;
    expect(counterattackMultiplier(a, t, wideCtx, "firepower", true)).toBeCloseTo(C.firepowerMultiplier * RESERVE.counterattackMultiplier);
  });
});

describe("条件付き命令(ユーザー判断で陸の選択肢を入れ替えた)", () => {
  it("敵が近づいたら逆襲:ターンの途中で、見つけた敵へ戦闘移動で出る", () => {
    const s0 = state(inf("r", 2000, 2000, { stance: "reserve", formation: "deployed", facing: 90 }), ger("g", 4000, 2000, { formation: "deployed", facing: 270 }));
    const r = resolveTurn(
      s0,
      [
        { unitId: "r", conditional: { when: { type: "enemyDetected", withinM: 1500 }, then: { counterattack: true } } },
        { unitId: "g", waypoints: [{ x: 1000, y: 2000 }], moveMode: "combat" },
      ],
      wideCtx,
    );
    expect(r.events.some((e) => e.type === "conditionalTriggered" && e.unitId === "r")).toBe(true);
    const u = unitOf(r.state, "r");
    expect(u.pos.x).toBeGreaterThan(2000);
    expect(u.moveMode).toBe("combat");
  });

  it("逆襲は「敵を探知したら」とだけ組める", () => {
    const r = resolveTurn(state(inf("r", 2000, 2000)), [{ unitId: "r", conditional: { when: { type: "strengthBelow", threshold: 0.5 }, then: { counterattack: true } } }], wideCtx);
    expect(r.rejectedOrders[0]?.reason).toContain("逆襲");
  });

  it("撃たれたら:撃たれたステップの後に発動する(撃たれなければ発動しない)", () => {
    const order = { unitId: "a", conditional: { when: { type: "underFire" as const }, then: { stance: "defense" } } };
    const hit = resolveTurn(state(inf("a", 3000, 2000, { formation: "deployed", facing: 90 }), ger("g", 3600, 2000, { formation: "deployed", facing: 270 })), [order], wideCtx);
    expect(hit.events.some((e) => e.type === "conditionalTriggered" && e.unitId === "a")).toBe(true);
    const quiet = resolveTurn(state(inf("a", 3000, 2000, { formation: "deployed" }), ger("g", 9000, 9000)), [order], wideCtx);
    expect(quiet.events.some((e) => e.type === "conditionalTriggered")).toBe(false);
  });
});
