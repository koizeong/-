import { describe, expect, it } from "vitest";
import {
  computeFire,
  createUnit,
  dayOfTurn,
  isNightTurn,
  parseRoadNetwork,
  replayForSide,
  resolveTurn,
  RoadNetwork,
  Rng,
  startScenario,
  viewForSide,
  type GameState,
  type NewUnit,
  type SimContext,
} from "../src/index.js";
import { branches, ger, inf, rules, unitOf, unwrap, wideCtx } from "./helpers.js";
import { noObservation, withoutFatigue } from "./helpers.js";

/** 1ターン目が昼、2ターン目が夜(14時間)、それで終わり */
const nightCtx: SimContext = {
  ...wideCtx,
  scenario: { ...wideCtx.scenario, maxTurns: 2, night: { turn: 2, hours: 14 } },
};
const N = rules.night;
const start = (...units: NewUnit[]) => startScenario(units.map(createUnit), 1, nightCtx);
/** 1ターン目(昼)を何もせずに過ごし、夜の手前の状態を返す */
const dusk = (...units: NewUnit[]): GameState => resolveTurn(start(...units), [], nightCtx).state;

describe("夜間フェイズ", () => {
  it("2ターン目が夜で、14時間進む。刻みは粗く、昼夜は両陣営に公開", () => {
    const s = dusk(inf("a", 1000, 1000));
    expect(s.phase).toBe("night");
    expect(viewForSide(s, "us").phase).toBe("night");
    const r = resolveTurn(s, [], nightCtx);
    expect(r.state.time - s.time).toBe(14 * 3600);
    expect(r.tracks.a!.length).toBe((14 * 3600) / N.stepSeconds + 1);
  });

  it("夜は探知距離が縮む", () => {
    const d = rules.detection.baseRangeM * 0.5;
    const s = dusk(inf("a", 1000, 5000), ger("g", 1000 + d, 5000));
    expect(s.intel.us!.entries.g!.currentLevel).toBeGreaterThan(0);
    const r = resolveTurn(s, [], nightCtx);
    // 夜は14時間あるので、中濃度(ゴーストは6時間)では夜のあいだに忘れていることもある
    expect(r.state.intel.us!.entries.g?.currentLevel ?? 0).toBe(0);
    expect(r.detections.us!.g!.slice(1).every((level) => level === 0)).toBe(true);
  });

  it("夜は砲撃も航空も要請できない(夜に実行される要請はその場で弾く)", () => {
    // 弾着観測のない時代:夜の前のターンの要請は、夜に実行されるのでその場で弾く
    const old = noObservation(nightCtx);
    const s0 = startScenario([inf("art", 1000, 1000, { branch: "artillery", formation: "deployed" }), ger("g", 6000, 6000)].map(createUnit), 1, old);
    const r = resolveTurn(s0, [], old, [{ side: "us", type: "fireMission", unitId: "art", target: { x: 6000, y: 6000 } }]);
    expect(r.rejectedHqCommands.map((x) => x.reason)).toEqual(["夜間フェイズには使えません"]);
    // 弾着観測のある時代:夜のターンの要請は、夜のうちには着弾しない
    const s1 = dusk(inf("art", 1000, 1000, { branch: "artillery", formation: "deployed" }), ger("g", 6000, 6000));
    const r1 = resolveTurn(s1, [], nightCtx, [{ side: "us", type: "fireMission", unitId: "art", target: { x: 6000, y: 6000 } }]);
    expect(r1.impacts.filter((i) => i.kind === "artillery")).toEqual([]);
  });

  it("期待挙動:弾着観測のある時代は、次のターンが夜でも、昼のうちに要請した砲撃はそのターンに着弾する", () => {
    const s0 = start(inf("art", 1000, 1000, { branch: "artillery", formation: "deployed" }), ger("g", 6000, 6000));
    const r = resolveTurn(s0, [], nightCtx, [{ side: "us", type: "fireMission", unitId: "art", target: { x: 6000, y: 6000 } }]);
    expect(r.rejectedHqCommands).toEqual([]);
    expect(r.impacts.some((i) => i.kind === "artillery" && i.side === "us")).toBe(true);
  });

  it("夜でも、展開は昼の1ターン分(30分)で終わる", () => {
    const r = resolveTurn(dusk(inf("a", 1000, 1000)), [{ unitId: "a", deployAfterStop: true }], nightCtx);
    const done = r.events.find((e) => e.type === "formationChanged" && e.to === "deployed")!;
    expect(done.t - r.state.time + 14 * 3600).toBe(1800);
  });

  it("夜は長いぶん、道路で大量に補給が届く", () => {
    const thin = new RoadNetwork(unwrap(parseRoadNetwork({ nodes: { s: { x: 0, y: 5000 }, e: { x: 1000, y: 5000 } }, edges: [{ from: "s", to: "e", capacityTPerHour: 20 }] })));
    const ctx = { ...nightCtx, roads: thin };
    const s0 = startScenario([createUnit(inf("a", 1000, 5100, { ammo: 0 }))], 1, ctx, [{ id: "d", side: "us", nodeId: "s", ammoT: 1000, fuelT: 0 }]);
    const day = resolveTurn(s0, [], ctx).state;
    expect(unitOf(day, "a").ammo).toBeLessThan(0.2); // 昼の1ターンでは10トン足らず
    unitOf(day, "a").ammo = 0;
    expect(unitOf(resolveTurn(day, [], ctx).state, "a").ammo).toBeCloseTo(1); // 夜で満タン
  });
});

describe("浸透移動(夜の行軍)", () => {
  it("遅く、夜の活動時間を過ぎたら止まる", () => {
    const r = resolveTurn(dusk(inf("a", 500, 2000)), [{ unitId: "a", waypoints: [{ x: 9500, y: 2000 }] }], withoutFatigue(nightCtx));
    const expected = branches.branches.infantry!.marchSpeedMpm * N.infiltration.speedMultiplier * N.activeHours * 60;
    expect(unitOf(r.state, "a").pos.x - 500).toBeCloseTo(expected, 0);
  });

  it("見つかりにくく、接敵しても止まって展開しない", () => {
    // 夜の探知距離 750m。浸透移動中は 375m(動いているので ×1.5 で約560m)まで近づかないと見つからない
    const s = dusk(inf("a", 1000, 3000), ger("g", 2500, 3600, { formation: "deployed" }));
    const r = resolveTurn(s, [{ unitId: "a", waypoints: [{ x: 4000, y: 3000 }] }], nightCtx);
    const a = unitOf(r.state, "a");
    expect(a.pos).toEqual({ x: 4000, y: 3000 });
    expect(a.formation).toBe("column");
    // 夕方(昼)には見つかっていたが、夜の浸透移動中は、最も近づいたとき(600m)でも一度も探知されない
    expect(r.detections.de!.a!.every((level) => level === 0)).toBe(true);
  });
});

describe("夜襲(夜の戦闘移動)", () => {
  it("夜襲する部隊とその相手のあいだでだけ撃ち合い、ほかは夜は撃ち合わない", () => {
    const s = dusk(
      inf("raider", 2000, 5000, { formation: "deployed", facing: 90 }),
      ger("target", 2600, 5000, { formation: "deployed", facing: 270 }),
      inf("idle", 2000, 7000, { formation: "deployed", facing: 90 }),
      ger("idle2", 2500, 7000, { formation: "deployed", facing: 270 }),
    );
    const r = resolveTurn(s, [{ unitId: "raider", waypoints: [{ x: 2400, y: 5000 }], moveMode: "combat" }], nightCtx);
    const fired = new Set(r.events.filter((e) => e.type === "fired").map((e) => e.unitId));
    expect(fired).toEqual(new Set(["raider", "target"]));
    // idle と idle2 は夕方(昼)には撃ち合っていたが、夜は撃ち合わない
    expect(unitOf(r.state, "idle").strength).toBe(unitOf(s, "idle").strength);
    expect(unitOf(r.state, "idle2").strength).toBe(unitOf(s, "idle2").strength);
  });

  it("夜襲は火力が落ちるが、相手の陣地の効果を減らし、士気への打撃が大きい", () => {
    const night = { ...nightCtx, phase: "night" as const, visibilityMultiplier: 1 };
    const raider = createUnit(inf("r", 1000, 1000, { formation: "deployed", facing: 90 }));
    const dug = createUnit(ger("d", 1500, 1000, { formation: "deployed", facing: 270, entrenchment: 3 }));
    const atNight = computeFire([raider, dug], night, Rng.fromSeed(1), new Set(), { attackers: new Set(["r"]) }).find((x) => x.attackerId === "r")!;
    const byDay = computeFire([raider, dug], wideCtx, Rng.fromSeed(1), new Set()).find((x) => x.attackerId === "r")!;
    const keep = rules.combat.entrenchmentDamageTaken[3]!;
    const expected = (N.nightAttack.firepowerMultiplier * (1 - (1 - keep) * N.nightAttack.entrenchmentEffectRetained)) / keep;
    expect(atNight.damage / byDay.damage).toBeCloseTo(expected);
    expect(atNight.moraleMultiplier).toBe(N.nightAttack.moraleDamageMultiplier * rules.combat.directFireMoraleMultiplier);
  });

  it("夜襲も、夜の活動時間を過ぎたら終わる", () => {
    const s = dusk(inf("raider", 2000, 5000, { formation: "deployed", facing: 90 }), ger("target", 2600, 5000, { formation: "deployed", facing: 270 }));
    const r = resolveTurn(s, [{ unitId: "raider", waypoints: [{ x: 2300, y: 5000 }], moveMode: "combat" }], nightCtx);
    const lastShot = Math.max(...r.events.filter((e) => e.type === "fired").map((e) => e.t));
    expect(lastShot - s.time).toBeLessThanOrEqual(N.activeHours * 3600);
  });
});

describe("増援", () => {
  const withReinforcement: SimContext = {
    ...nightCtx,
    scenario: {
      ...nightCtx.scenario,
      reinforcements: [{ turn: 2, id: "relief", side: "us", branch: "armor", toe: "armor_combat_command", x: 500, y: 500, facing: 90 }],
    },
  };

  it("指定のターンの始めに現れ、そのターンから命令でき、敵からは見えない", () => {
    const s0 = startScenario([createUnit(inf("a", 1000, 1000)), createUnit(ger("g", 9000, 9000))], 1, withReinforcement);
    const r1 = resolveTurn(s0, [], withReinforcement);
    expect(r1.state.units.map((u) => u.id)).toContain("relief");
    expect(replayForSide(r1, "us").events).toContainEqual(expect.objectContaining({ unitId: "relief", type: "reinforced" }));
    expect(JSON.stringify(viewForSide(r1.state, "de"))).not.toContain("relief");
    const r2 = resolveTurn(r1.state, [{ unitId: "relief", deployAfterStop: true }], withReinforcement);
    expect(r2.rejectedOrders).toEqual([]);
  });

  it("増援の strength を書くと、その戦力で着く(一部だけが来た部隊)", () => {
    const part = { ...withReinforcement, scenario: { ...withReinforcement.scenario, reinforcements: [{ ...withReinforcement.scenario.reinforcements[0]!, strength: 0.4 }] } };
    const s0 = startScenario([createUnit(inf("a", 1000, 1000)), createUnit(ger("g", 9000, 9000))], 1, part);
    const r1 = resolveTurn(s0, [], part);
    expect(r1.state.units.find((u) => u.id === "relief")!.strength).toBeCloseTo(0.4);
  });

  it("勝敗は夜が明けた時点(夜間フェイズの後)で出る", () => {
    const s0 = startScenario([createUnit(inf("a", 1000, 1000))], 1, withReinforcement);
    const r1 = resolveTurn(s0, [], withReinforcement);
    expect(r1.result).toBeNull();
    expect(resolveTurn(r1.state, [], withReinforcement).result).not.toBeNull();
  });
});

describe("夜間行動命令", () => {
  it("夜に目的地つきの命令を出していない部隊は、昼の経路が残っていても動かず、戦闘移動のままでも夜襲にならない", () => {
    // 夕方に戦闘移動を命じ、目的地に着かないまま夜に入る
    const s0 = start(inf("a", 2000, 5000, { formation: "deployed", facing: 90 }), ger("g", 3000, 5000, { formation: "deployed", facing: 270 }));
    const s = resolveTurn(s0, [{ unitId: "a", waypoints: [{ x: 9000, y: 5000 }], moveMode: "combat" }], nightCtx).state;
    const a = unitOf(s, "a");
    expect(a.route.length).toBeGreaterThan(0);
    const r = resolveTurn(s, [], nightCtx);
    expect(unitOf(r.state, "a").pos).toEqual(a.pos);
    expect(r.events.filter((e) => e.type === "fired")).toEqual([]);
    // 経路は残り、翌朝そのまま続けられる
    expect(unitOf(r.state, "a").route).toEqual(a.route);
  });

  it("夜間行動(浸透移動・夜襲)をした部隊は、成否にかかわらず夜の終わりに士気を大きく失う", () => {
    const s = dusk(inf("sneak", 500, 2000), inf("raider", 2000, 5000, { formation: "deployed" }), inf("rest", 500, 8000), ger("g", 2600, 5000, { formation: "deployed" }));
    const r = resolveTurn(
      s,
      [
        { unitId: "sneak", waypoints: [{ x: 1500, y: 2000 }] },
        { unitId: "raider", waypoints: [{ x: 2300, y: 5000 }], moveMode: "combat" },
      ],
      nightCtx,
    );
    // 浸透移動は撃たれていないので、休息で満タンまで戻ったあとにコストを引かれる
    expect(unitOf(r.state, "sneak").morale).toBeCloseTo(1 - N.actionMoraleCost);
    expect(unitOf(r.state, "rest").morale).toBe(1);
    expect(unitOf(r.state, "raider").morale).toBeLessThanOrEqual(1 - N.actionMoraleCost);
    expect(r.events.filter((e) => e.type === "nightStrain").map((e) => e.unitId).sort()).toEqual(["raider", "sneak"]);
  });

  it("条件付き命令は夜は発動せず、翌朝まで残る", () => {
    const s = dusk(inf("a", 1000, 5000), ger("g", 9000, 9000));
    unitOf(s, "a").strength = 0.3;
    const r = resolveTurn(s, [{ unitId: "a", conditional: { when: { type: "strengthBelow", threshold: 0.5 }, then: { waypoints: [{ x: 1000, y: 1000 }] } } }], nightCtx);
    expect(r.events.some((e) => e.type === "conditionalTriggered")).toBe(false);
    expect(unitOf(r.state, "a").conditional).not.toBeNull();
    expect(unitOf(r.state, "a").pos).toEqual({ x: 1000, y: 5000 });
  });
});

describe("複数日のシナリオ", () => {
  // 昼2ターン + 夜1ターンの繰り返し(3ターン目・6ターン目・9ターン目が夜)
  const days: SimContext = {
    ...wideCtx,
    scenario: { ...wideCtx.scenario, maxTurns: 9, night: { turn: 3, hours: 16, everyTurns: 3 } },
  };

  it("夜が everyTurns ターンごとに来て、何日目かが分かる", () => {
    expect([1, 2, 3, 4, 5, 6, 7].map((t) => isNightTurn(days.scenario, t))).toEqual([false, false, true, false, false, true, false]);
    expect([1, 3, 4, 6, 7].map((t) => dayOfTurn(days.scenario, t))).toEqual([1, 1, 2, 2, 3]);
    // 繰り返しのない夜は1回だけ
    expect(isNightTurn(nightCtx.scenario, 2)).toBe(true);
    expect(isNightTurn(nightCtx.scenario, 4)).toBe(false);
  });

  it("夜が明けると、1日ごとの回数(斥候など)が戻る", () => {
    let s = startScenario([inf("a", 1000, 1000), inf("b", 1200, 1000)].map(createUnit), 1, days);
    s = resolveTurn(s, [], days, [{ side: "us", type: "patrol", unitId: "a", target: { x: 2000, y: 1000 } }]).state;
    expect(s.patrolsLeft.us).toBe(rules.patrol.perDay - 1);
    s = resolveTurn(s, [], days).state; // 2ターン目
    expect(s.phase).toBe("night");
    s = resolveTurn(s, [], days).state; // 夜
    expect(s.phase).toBe("day");
    expect(s.patrolsLeft.us).toBe(rules.patrol.perDay);
  });

  it("夜の間に、動かない部隊は陣地を築ける(陣地3まで)", () => {
    let s = startScenario([createUnit(inf("a", 1900, 100, { formation: "deployed" }))], 1, days);
    for (let i = 0; i < 3; i++) s = resolveTurn(s, [], days).state;
    expect(unitOf(s, "a").entrenchment).toBeGreaterThanOrEqual(1);
  });
});

describe("天候の予定と戦場からの離脱", () => {
  const sched: SimContext = {
    ...wideCtx,
    scenario: {
      ...wideCtx.scenario,
      maxTurns: 6,
      weather: { initial: "fog", changeChancePerHour: 0.5, minHoursBetweenChanges: 0, improveChance: 0.5, allowed: ["fog", "overcast"], schedule: [{ turn: 4, weather: "clear", allowed: ["clear"] }] },
      withdrawals: [{ turn: 3, id: "g" }],
    },
  };
  it("予定のターンの始めに決まった天候になり、そこから先はその幅に収まる", () => {
    const wx: SimContext = { ...sched, scenario: { ...sched.scenario, withdrawals: [] } };
    let s = startScenario([createUnit(inf("a", 1000, 1000))], 1, wx);
    const seen: string[] = [s.weather.current];
    for (let i = 0; i < 5; i++) {
      s = resolveTurn(s, [], wx).state;
      seen.push(s.weather.current);
    }
    expect(seen.slice(0, 3).every((w) => w === "fog" || w === "overcast")).toBe(true);
    expect(seen.slice(3)).toEqual(["clear", "clear", "clear"]);
  });

  it("離脱する部隊は予定のターンの始めに去り、損耗には数えない", () => {
    let s = startScenario([createUnit(inf("a", 1000, 1000)), createUnit(ger("g", 8000, 8000))], 1, sched);
    s = resolveTurn(s, [], sched).state;
    const r = resolveTurn(s, [], sched);
    expect(r.state.units.some((u) => u.id === "g")).toBe(false);
    expect(r.events.some((e) => e.unitId === "g" && e.type === "withdrawn")).toBe(true);
    expect(r.state.ownLoss.de ?? 0).toBeCloseTo(0);
  });
});
