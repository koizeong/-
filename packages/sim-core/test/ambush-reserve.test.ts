import { describe, expect, it } from "vitest";
import { counterattackMultiplier, createUnit, firepowerFactors, detectionRange, holdingZones, reconSignature, resolveTurn, stanceSignature, updateFatigue, updateMorale, type GameState } from "../src/index.js";
import { ger, inf, rules, state, unitOf, wideCtx } from "./helpers.js";

const AMBUSH = rules.stances.ambush!;
const RESERVE = rules.stances.reserve!;

/**
 * 東から近づく独軍を、西で待つ米軍が迎える。N ターン後の状態。
 * where="forest" は広いマップの森林(x, y とも 5000〜6000m)の中で待ち、"plain" は平地で待つ
 */
function approach(stance: string, mode: "march" | "combat", turns: number, where: "forest" | "plain" = "forest") {
  // 森林は道路(y=5000 の東西の幹線)の北の縁(y=5150)で、道路を見下ろして待つ。行軍の縦隊は道路を通る
  const y = where === "forest" ? 5150 : 2000;
  // 森林の東の縁(x=6000)のすぐ内側で、東の平地を見張る
  const dx = where === "forest" ? 5950 : 3000;
  let s: GameState = state(inf("d", dx, y, { stance, formation: "deployed", facing: 90 }), ger("g", dx + 3500, where === "forest" ? 5000 : y, { formation: mode === "march" ? "column" : "deployed", facing: 270 }));
  let firstShot: { t: number; dist: number } | undefined;
  let gFirst: number | undefined;
  for (let i = 0; i < turns; i++) {
    const r = resolveTurn(s, i === 0 ? [{ unitId: "g", waypoints: [{ x: dx - 2000, y: where === "forest" ? 5000 : y }], moveMode: mode }] : [], wideCtx);
    const shot = r.shots.find((x) => x.attackerId === "d");
    if (!firstShot && shot) {
      const at = (r.tracks["g"] ?? []).filter((p) => p.t <= shot.t).at(-1);
      firstShot = { t: shot.t, dist: at ? Math.abs(at.x - dx) : NaN };
    }
    const gs = r.shots.find((x) => x.attackerId === "g");
    if (gFirst === undefined && gs) gFirst = gs.t;
    s = r.state;
  }
  return { g: unitOf(s, "g"), d: unitOf(s, "d"), firstShot, gFirst };
}

describe("伏撃(ユーザー判断で使えるように直した)", () => {
  it("期待挙動:撃ち始める距離の内に敵が入るまで撃たない(標準の部隊は射程いっぱいから撃つ)", () => {
    const amb = approach("ambush", "march", 4).firstShot!;
    const std = approach("standard", "march", 4).firstShot!;
    expect(std.dist).toBeGreaterThan(AMBUSH.holdFireBeyondM! + 100);
    expect(amb.dist).toBeLessThanOrEqual(AMBUSH.holdFireBeyondM! + 50);
  });

  it("期待挙動:森林で待つと、気づかずに踏み込んできた行軍の縦隊に、標準で待つより大きな打撃を与える", () => {
    const amb = approach("ambush", "march", 5);
    const std = approach("standard", "march", 5);
    expect(1 - amb.g.strength).toBeGreaterThan((1 - std.g.strength) * 1.5);
    expect(amb.g.morale).toBeLessThan(std.g.morale - 0.1);
  });

  it("期待挙動:森林・町では撃ち始める距離より近くまで見つからず、平地では手前で見破られる", () => {
    const seen = (x: number, y: number) => {
      const o = createUnit(ger("o", x + 2000, y));
      return detectionRange(o, createUnit(inf("t", x, y, { stance: "ambush", formation: "deployed" })), wideCtx);
    };
    expect(seen(5500, 5500)).toBeLessThan(AMBUSH.holdFireBeyondM!); // 森林
    expect(seen(2000, 2000)).toBeGreaterThan(AMBUSH.holdFireBeyondM!); // 平地
  });

  it("期待挙動:平地の伏撃は見破られて決まらない(標準で待つより縦隊に与える打撃が小さい)", () => {
    const amb = approach("ambush", "march", 5, "plain");
    const std = approach("standard", "march", 5, "plain");
    expect(1 - amb.g.strength).toBeLessThan(1 - std.g.strength);
    // 森林では決まる
    expect(1 - approach("ambush", "march", 5).g.strength).toBeGreaterThan((1 - amb.g.strength) * 3);
  });

  it("偵察(斥候・航空写真)には、目で見るより見つかりやすい(確率で見破られる)", () => {
    const u = createUnit(inf("t", 5500, 5500, { stance: "ambush", formation: "deployed" }));
    expect(reconSignature(u, rules)).toBeCloseTo(AMBUSH.reconSignatureMultiplier!);
    expect(stanceSignature(u, wideCtx)).toBeLessThan(reconSignature(u, rules) / 2);
    // 森林の斥候の見込み(偵察の兵科でない部隊から):2〜5割
    const chance = rules.patrol.detectChance * rules.terrain.forest!.concealment * reconSignature(u, rules);
    expect(chance).toBeGreaterThan(0.2);
    expect(chance).toBeLessThan(0.5);
  });

  it("隠れている間は阻止圏で敵を止めない(撃てば止める)", () => {
    const u = createUnit(inf("d", 3000, 2000, { stance: "ambush", formation: "deployed" }));
    expect(holdingZones([u], wideCtx)).toHaveLength(0);
    u.revealed = true;
    expect(holdingZones([u], wideCtx)).toHaveLength(1);
  });

  it("撃たれたら、撃ち始める距離を待たずに撃ち返す", () => {
    // 平地の伏撃は見つかる距離が撃ち始める距離より長い:700m の敵に撃たれ、撃ち返す
    const s0 = state(inf("d", 3000, 2000, { stance: "ambush", formation: "deployed", facing: 90 }), ger("g", 3700, 2000, { formation: "deployed", facing: 270 }));
    const r = resolveTurn(s0, [], wideCtx);
    const g = r.shots.find((x) => x.attackerId === "g")!;
    const d = r.shots.find((x) => x.attackerId === "d")!;
    expect(g.t).toBeLessThan(d.t);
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

describe("伏撃を受けた混乱(combat.ambush。ユーザー判断 2026-12)", () => {
  const AM = rules.combat.ambush!;
  /** 森林の縁(5950, 5150)で伏撃する部隊の、撃ち始める距離の内に敵を置いて1ターン */
  function sprung(formation: "column" | "deployed", where: "forest" | "plain" = "forest") {
    const [x, y] = where === "forest" ? [5950, 5150] : [3000, 2000];
    const s = state(inf("d", x, y, { stance: "ambush", formation: "deployed", facing: 90 }), ger("g", x + 150, where === "forest" ? 5000 : y, { formation, facing: 270 }));
    const r = resolveTurn(s, [], wideCtx);
    const hit = r.events.find((e) => e.type === "ambushed" && e.unitId === "g") as { morale: number } | undefined;
    return { r, hit, sprung: r.events.some((e) => e.type === "ambushSprung" && e.unitId === "d") };
  }

  it("期待挙動:気づいていなかった縦隊は、伏撃の初撃で士気を一度に失う", () => {
    const { hit, sprung: ok } = sprung("column");
    expect(ok).toBe(true);
    expect(hit!.morale).toBeCloseTo(AM.moraleLoss);
  });

  it("期待挙動:展開した部隊も混乱するが、縦隊の deployedShare 倍だけ", () => {
    const { hit } = sprung("deployed");
    expect(hit!.morale).toBeCloseTo(AM.moraleLoss * AM.deployedShare);
  });

  it("撃ち手を見つけていた部隊(平地の伏撃)は混乱しない", () => {
    const { hit } = sprung("column", "plain");
    expect(hit).toBeUndefined();
  });

  it("混乱の間は火力が落ちる(補正の札に出る)", () => {
    const u = createUnit(ger("g", 1000, 1000, { formation: "deployed" }));
    expect(firepowerFactors(u, wideCtx).some((f) => f.id === "ambushed")).toBe(false);
    u.ambushedSec = 60;
    expect(firepowerFactors(u, wideCtx).find((f) => f.id === "ambushed")?.value).toBeCloseTo(AM.firepowerMultiplier);
  });

  it("期待挙動:伏撃を受けた部隊は、しばらく殺傷地帯で止まる(同じ命令でも伏撃のない所より進まない)", () => {
    const go = (stance: string) => {
      const s = state(inf("d", 5950, 5150, { stance, formation: "deployed", facing: 90, ...(stance === "ambush" ? {} : { revealed: true }) }), ger("g", 6100, 5000, { formation: "deployed", facing: 270 }));
      const r = resolveTurn(s, [{ unitId: "g", waypoints: [{ x: 9000, y: 5000 }], moveMode: "combat" }], wideCtx);
      return unitOf(r.state, "g").pos.x;
    };
    expect(go("ambush")).toBeLessThan(go("standard"));
  });
});
