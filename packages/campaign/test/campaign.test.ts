import { readdirSync, readFileSync } from "node:fs";
import { BiomePackSchema, GeneratorDataSchema } from "@brigade/generator";
import { buildScenario } from "@brigade/sim-core";
import { describe, expect, it } from "vitest";
import { loadPacks } from "../../sim-core/test/helpers.js";
import {
  battleScenario,
  battleScenarioFile,
  campaignAirOrders,
  campaignOrders,
  checkAirOrders,
  CampaignDefSchema,
  evaluateCampaign,
  advanceSnapshot,
  checkOrders,
  checkSnapshot,
  chooseBattle,
  commitOrders,
  newSnapshot,
  playedScenario,
  planStage,
  regionBiome,
  resolveStage,
  campaignSummary,
  campaignRulesId,
  campaignView,
  stageFlyable,
  startCampaign,
  suppliedRegions,
  type BattleOutcome,
  type CampaignEnv,
} from "../src/index.js";

const json = (p: string) => JSON.parse(readFileSync(new URL(`../../../data/${p}`, import.meta.url), "utf-8"));
const env: CampaignEnv = {
  packs: loadPacks(),
  generator: GeneratorDataSchema.parse(json("generators/missions.json")),
  biomes: BiomePackSchema.parse(json("generators/biomes.json")).biomes,
};
const def = CampaignDefSchema.parse(json("campaigns/exercise-river.json"));
const buildOk = (f: unknown) => buildScenario(f as Record<string, unknown>, env.packs).ok;
/** 勝った側の全部隊を無傷、負けた側の全部隊を戦力半分にした決着(AI 同士で解かずに結果の反映を確かめる) */
const fake = (winner: string | null, level: BattleOutcome["level"], units: string[], loserSide: (id: string) => boolean): BattleOutcome => ({
  winner,
  level,
  played: true,
  units: Object.fromEntries(units.map((id) => [id, { strength: loserSide(id) ? 0.5 : 1, morale: 0.8, ammo: 0.7, fuel: 0.8, fatigue: 0.3 }])),
});

describe("戦役の土台", () => {
  it("期待挙動:互いの地域へ同時に動いた敵どうしは、すれ違わずに途中で出会って戦う(動いた戦力の多い側が押し通る)", () => {
    const s = startCampaign(def, env, 1);
    s.formations["red-1div"]!.region = "crossing";
    s.control.crossing = "red";
    const plan = planStage(def, s, { blue: [{ formation: "blue-1div", to: "crossing" }], red: [{ formation: "red-1div", to: "west-town" }] });
    // 戦わずに相手の地域を取ることはない
    expect(plan.captures.filter((c) => c.region === "crossing" || c.region === "west-town")).toEqual([]);
    const b = plan.battles.filter((x) => x.region === "crossing" || x.region === "west-town");
    expect(b).toHaveLength(1);
    expect(b[0]!.attacker).not.toBeNull();
    expect(b[0]!.sides.blue!.formations).toEqual(["blue-1div"]);
    expect(b[0]!.sides.red!.formations).toEqual(["red-1div"]);
  });

  it("期待挙動:守る地域に別の地域から合流した味方は守る側に加わり、引き分けても戻されない(攻めた敵だけが戻る)", () => {
    const s = startCampaign(def, env, 1);
    s.formations["red-1div"]!.region = "crossing";
    s.control.crossing = "red";
    const plan = planStage(def, s, { blue: [{ formation: "blue-armd", to: "west-town" }], red: [{ formation: "red-1div", to: "west-town" }] });
    const b = plan.battles.find((x) => x.region === "west-town")!;
    expect(b).toMatchObject({ mission: "attack-defense", attacker: "red" });
    expect(b.sides.blue!.formations.sort()).toEqual(["blue-1div", "blue-armd"]);
    const units = [...b.sides.blue!.units, ...b.sides.red!.units];
    const next = resolveStage(def, s, plan, env, { [b.id]: fake(null, "draw", units, () => false) });
    expect(next.formations["blue-armd"]!.region).toBe("west-town");
    expect(next.formations["blue-1div"]!.region).toBe("west-town");
    expect(next.formations["red-1div"]!.region).toBe("crossing");
    expect(next.control["west-town"]).toBe("blue");
  });

  it("期待挙動:戦闘に出た部隊は従軍の記録(出た戦闘の数・初めて出たときの戦力・戦果)を持ち、壊滅しても総括に残る。MVP は与えた損害のいちばん大きい部隊", () => {
    const s = startCampaign(def, env, 1);
    s.formations["red-1div"]!.region = "crossing";
    s.control.crossing = "red";
    const plan = planStage(def, s, { blue: [{ formation: "blue-armd", to: "west-town" }], red: [{ formation: "red-1div", to: "west-town" }] });
    const b = plan.battles.find((x) => x.region === "west-town")!;
    const blue = b.sides.blue!.units;
    const red = b.sides.red!.units;
    const out = fake("blue", "limited", [...blue, ...red.slice(1)], (id) => red.includes(id));
    out.credits = { [blue[0]!]: { dealt: 30, kills: 1 }, [blue[1]!]: { dealt: 10, kills: 0 }, [red[1]!]: { dealt: 5, kills: 0 } };
    const next = resolveStage(def, s, plan, env, { [b.id]: out });
    expect(next.record![blue[0]!]).toMatchObject({ side: "blue", battles: 1, dealt: 30, kills: 1, start: 1 });
    // 最初の赤の部隊は壊滅したが、記録は残る
    expect(next.units[red[0]!]).toBeUndefined();
    const sum = campaignSummary(def, env, next);
    expect(sum.units.find((u) => u.id === red[0])).toMatchObject({ fate: "destroyed", end: 0, battles: 1 });
    expect(sum.mvp).toContainEqual({ side: "blue", kind: "land", unitId: blue[0] });
    expect(sum.mvp).toContainEqual({ side: "red", kind: "land", unitId: red[1] });
  });

  describe("戦役地図の霧(敵の情報のぼかし・誤報)", () => {
    const snapOf = (edit: (st: ReturnType<typeof startCampaign>) => void, d = def) => {
      const st = startCampaign(d, env, 1);
      edit(st);
      return { version: 1 as const, campaignId: d.id, side: "blue", state: st };
    };
    it("期待挙動:見える地域(自軍のいる地域と隣・自陣営の地域)の外の、見たことのない敵は出さない。見える敵は戦力を幅で出し、内訳は出さない", () => {
      const v0 = campaignView(def, env, snapOf(() => {}));
      expect(v0.formations.some((f) => f.side === "red")).toBe(false);
      const v = campaignView(def, env, snapOf((st) => (st.formations["red-1div"]!.region = "crossing")));
      const r = v.formations.find((f) => f.id === "red-1div")!;
      expect(r.intel).toMatchObject({ seen: "now", stage: 1 });
      expect(r.units).toEqual([]);
      expect(r.intel!.powerRange[0]).toBeLessThanOrEqual(r.power);
      expect(r.intel!.powerRange[1]).toBeGreaterThanOrEqual(r.power);
      expect(r.intel!.powerRange[1]).toBeGreaterThan(r.intel!.powerRange[0]);
      // 同じ段階なら何度見ても同じ報告(種で決まる)
      expect(campaignView(def, env, snapOf((st) => (st.formations["red-1div"]!.region = "crossing"))).formations).toEqual(v.formations);
      // 自軍はそのまま
      expect(v.formations.find((f) => f.id === "blue-1div")!.intel).toBeUndefined();
    });
    it("期待挙動:見えなくなった敵は、最後に見た地域に古い情報として残る", () => {
      const v = campaignView(
        def,
        env,
        snapOf((st) => {
          st.intel = { blue: { "red-1div": { region: "crossing", stage: 1 } } };
          st.stage = 2;
        }),
      );
      expect(v.formations.find((f) => f.id === "red-1div")).toMatchObject({ region: "crossing", intel: { seen: "stale", stage: 1 } });
    });
    it("期待挙動:いない敵の部隊の誤報が混じることがあり、戦役が終われば霧は晴れる", () => {
      const noisy = { ...def, rules: { ...def.rules, intel: { ...def.rules.intel, phantomChance: 1 } } };
      const v = campaignView(noisy, env, snapOf(() => {}, noisy));
      const ghost = v.formations.find((f) => f.id.startsWith("phantom:"))!;
      expect(ghost.side).toBe("red");
      expect(Object.values(snapOf(() => {}, noisy).state.formations).some((f) => f.region === ghost.region)).toBe(false);
      const over = campaignView(def, env, snapOf((st) => (st.result = { winner: null, level: "draw", perSide: {} } as never)));
      expect(over.formations.filter((f) => f.side === "red").length).toBe(3);
      expect(over.formations.every((f) => !f.intel)).toBe(true);
    });
  });

  it("読み込みで誤りを知らせる(ない地域・陣営・重複した部隊)", () => {
    const bad = json("campaigns/exercise-river.json");
    bad.links.push({ a: "west-town", b: "nowhere" });
    bad.formations[0].units.push({ id: "red-1div-inf1", toe: "infantry_regiment" });
    const r = CampaignDefSchema.safeParse(bad);
    expect(r.success).toBe(false);
    const text = r.success ? "" : r.error.issues.map((i) => i.message).join("\n");
    expect(text).toContain('地域 "nowhere" がありません');
    expect(text).toContain('部隊の ID "red-1div-inf1" が重複しています');
  });

  it("始めの状態:部隊ごとの状態と、陣営の総戦力", () => {
    const s = startCampaign(def, env, 1);
    expect(s.stage).toBe(1);
    expect(Object.keys(s.units)).toHaveLength(18);
    expect(s.units["blue-1div-inf1"]).toMatchObject({ strength: 1, training: "regular", xp: 0 });
    expect(s.forceTotals.blue).toBeGreaterThan(0);
  });

  it("命令はつながった地域へだけ。相手の師団・旅団には出せない", () => {
    const s = startCampaign(def, env, 1);
    expect(checkOrders(def, s, "blue", [{ formation: "blue-1div", to: "crossing" }])).toEqual([]);
    expect(checkOrders(def, s, "blue", [{ formation: "blue-1div", to: "red-base" }])[0]).toContain("つながっていない");
    expect(checkOrders(def, s, "blue", [{ formation: "red-1div", to: "crossing" }])[0]).toContain("自陣営");
  });

  it("同じ地域に両陣営が入れば戦闘。もとからいた側が守り、入ってきた側が攻める。片方だけなら戦わずに取る", () => {
    const s = startCampaign(def, env, 1);
    const plan = planStage(def, s, {
      blue: [
        { formation: "blue-1div", to: "crossing" },
        { formation: "blue-armd", to: "bridge" },
      ],
      red: [{ formation: "red-1div", to: "crossing" }],
    });
    expect(plan.battles.map((b) => [b.region, b.mission, b.attacker])).toEqual([["crossing", "encounter", null]]);
    expect(plan.captures).toEqual([{ region: "bridge", side: "blue" }]);
    const attack = planStage(def, s, { blue: [{ formation: "blue-1div", to: "crossing" }], red: [] });
    expect(attack.battles).toEqual([]);
    const assault = planStage(def, { ...s, formations: { ...s.formations, "blue-1div": { side: "blue", region: "crossing" } }, control: { ...s.control, crossing: "blue" } }, {
      blue: [],
      red: [{ formation: "red-1div", to: "crossing" }],
    });
    expect(assault.battles[0]).toMatchObject({ region: "crossing", mission: "attack-defense", attacker: "red" });
  });

  it("戦闘の戦術シナリオは、地域の地形の傾向で作られ、出る部隊は持ち越した戦力のまま置かれる", () => {
    const s = startCampaign(def, env, 1);
    s.units["blue-1div-inf1"]!.strength = 0.6;
    s.units["blue-1div-inf1"]!.training = "veteran";
    const plan = planStage(def, s, { blue: [{ formation: "blue-1div", to: "crossing" }], red: [{ formation: "red-1div", to: "crossing" }] });
    const sc = battleScenario(def, s, plan.battles[0]!, env);
    expect(sc.def.id).toBe("camp:exercise-river:1:crossing");
    const u = sc.units.find((x) => x.id === "blue-1div-inf1")!;
    expect(u.strength).toBeCloseTo(0.6);
    expect(u.training).toBe("veteran");
    expect(sc.units.filter((x) => x.side === "red").map((x) => x.id).sort()).toEqual(["red-1div-art", "red-1div-inf1", "red-1div-inf2"]);
  });

  it("期待挙動:攻めた側が決定的に勝つと地域を取り、負けた側は戦力をさらに失って下がる。勝った部隊は経験を積む", () => {
    const s0 = startCampaign(def, env, 1);
    const s = { ...s0, formations: { ...s0.formations, "blue-1div": { side: "blue", region: "crossing" } }, control: { ...s0.control, crossing: "blue" } };
    const plan = planStage(def, s, { blue: [], red: [{ formation: "red-1div", to: "crossing" }] });
    const b = plan.battles[0]!;
    const all = [...b.sides.blue!.units, ...b.sides.red!.units];
    const next = resolveStage(def, s, plan, env, { [b.id]: fake("red", "decisive", all, (id) => id.startsWith("blue")) });
    expect(next.control.crossing).toBe("red");
    expect(next.formations["red-1div"]!.region).toBe("crossing");
    expect(next.formations["blue-1div"]!.region).toBe("west-town");
    // 決定的に負けた:戦力0.5 × (1 − 0.1) に、補給の届く地域での補充 0.05
    expect(next.units["blue-1div-inf1"]!.strength).toBeCloseTo(0.5 * 0.9 + 0.05);
    expect(next.units["red-1div-inf1"]!.xp).toBe(2);
    expect(next.history[0]!.battles[0]).toMatchObject({ region: "crossing", winner: "red", level: "decisive", played: true });
    expect(next.stage).toBe(2);
  });

  it("戦闘には、総ターンの半分が過ぎたターンから開く脱出路が陣営ごとにある。戦略地図の上で囲まれている陣営にはない", () => {
    const s0 = startCampaign(def, env, 1);
    const free = planStage(def, s0, { blue: [{ formation: "blue-1div", to: "crossing" }], red: [{ formation: "red-1div", to: "crossing" }] });
    const f = battleScenarioFile(def, s0, free.battles[0]!, env) as { rules: { maxTurns: number; escapeRoutes: { side: string; x: number; y: number; fromTurn: number }[] } };
    expect(f.rules.escapeRoutes.map((e) => e.side).sort()).toEqual(["blue", "red"]);
    const m = (f as unknown as { map: { cellSizeM: number; rows: string[] } }).map;
    const [w, h] = [m.rows[0]!.length * m.cellSizeM, m.rows.length * m.cellSizeM];
    for (const e of f.rules.escapeRoutes) {
      expect(e.fromTurn).toBe(Math.floor(f.rules.maxTurns / 2) + 1);
      // 地図の端のセル
      expect(Math.min(e.x, e.y, w - e.x, h - e.y)).toBeLessThanOrEqual(m.cellSizeM);
    }
    expect(buildOk(f)).toBe(true);
    // 青の第1師団が渡河点にいて、隣の西の町・橋はどちらも赤のもの → 青は囲まれている
    const s = { ...s0, formations: { ...s0.formations, "blue-1div": { side: "blue", region: "crossing" } }, control: { ...s0.control, crossing: "blue", "west-town": "red", bridge: "red" } };
    const plan = planStage(def, s, { blue: [], red: [{ formation: "red-1div", to: "crossing" }] });
    const g = battleScenarioFile(def, s, plan.battles[0]!, env) as { rules: { escapeRoutes: { side: string }[] } };
    expect(g.rules.escapeRoutes.map((e) => e.side)).toEqual(["red"]);
  });

  it("期待挙動:戦闘に戦役の師団が上級部隊として入り、架空の指揮官は戦役を通して同じ人。史実の指揮官を書けばその人", () => {
    const commandersOf = (d: typeof def, s: ReturnType<typeof startCampaign>, b: Parameters<typeof battleScenarioFile>[2]) => {
      const f = battleScenarioFile(d, s, b, env) as { formations: Record<string, { side: string; units: string[] }> };
      const r = buildScenario(f, env.packs);
      if (!r.ok) throw new Error(r.errors.join("\n"));
      return { f, commanders: r.value.ctx.commanders ?? [] };
    };
    const s0 = startCampaign(def, env, 1);
    const p1 = planStage(def, s0, { blue: [{ formation: "blue-1div", to: "crossing" }], red: [{ formation: "red-1div", to: "crossing" }] });
    const a = commandersOf(def, s0, p1.battles[0]!);
    expect(a.f.formations["blue-1div"]).toMatchObject({ side: "blue" });
    expect(a.f.formations["blue-1div"]!.units).toContain("blue-1div-inf1");
    const divA = a.commanders.find((c) => c.formationId === "blue-1div")!;
    const regA = a.commanders.find((c) => c.unitId === "blue-1div-inf1")!;
    expect(divA.fictional).toBe(true);
    // 別の種・別の段階の戦闘でも同じ人
    const s1 = startCampaign(def, env, 7);
    const p2 = planStage(def, { ...s1, stage: 3 }, { blue: [{ formation: "blue-1div", to: "crossing" }], red: [{ formation: "red-1div", to: "crossing" }] });
    const b = commandersOf(def, { ...s1, stage: 3 }, p2.battles[0]!);
    expect(b.commanders.find((c) => c.formationId === "blue-1div")).toMatchObject({ name: divA.name, traits: divA.traits });
    expect(b.commanders.find((c) => c.unitId === "blue-1div-inf1")).toMatchObject({ name: regA.name, traits: regA.traits });
    // 史実の指揮官
    const hist = { ...def, formations: def.formations.map((f) => (f.id === "blue-1div" ? { ...f, commander: { name: "試験の師団長", rank: "少将", traits: [] } } : f)) };
    const c = commandersOf(hist, s0, p1.battles[0]!);
    expect(c.commanders.find((x) => x.formationId === "blue-1div")).toMatchObject({ name: "試験の師団長", fictional: false });
  });

  it("期待挙動:脱出路から撤退した部隊は、決定的に負けても追加の損害を受けない", () => {
    const s0 = startCampaign(def, env, 1);
    const s = { ...s0, formations: { ...s0.formations, "blue-1div": { side: "blue", region: "crossing" } }, control: { ...s0.control, crossing: "blue" } };
    const plan = planStage(def, s, { blue: [], red: [{ formation: "red-1div", to: "crossing" }] });
    const b = plan.battles[0]!;
    const outcome = { ...fake("red", "decisive", [...b.sides.blue!.units, ...b.sides.red!.units], (id) => id.startsWith("blue")), escaped: ["blue-1div-inf1"] };
    const next = resolveStage(def, s, plan, env, { [b.id]: outcome });
    expect(next.units["blue-1div-inf1"]!.strength).toBeCloseTo(0.5 + 0.05);
    expect(next.units["blue-1div-inf2"]!.strength).toBeCloseTo(0.5 * 0.9 + 0.05);
  });

  it("期待挙動:攻めた側が勝てなければ、元の地域へ戻る", () => {
    const s0 = startCampaign(def, env, 1);
    const s = { ...s0, formations: { ...s0.formations, "blue-1div": { side: "blue", region: "crossing" } }, control: { ...s0.control, crossing: "blue" } };
    const plan = planStage(def, s, { blue: [], red: [{ formation: "red-1div", to: "crossing" }] });
    const b = plan.battles[0]!;
    const next = resolveStage(def, s, plan, env, { [b.id]: fake("blue", "limited", [...b.sides.blue!.units, ...b.sides.red!.units], (id) => id.startsWith("red")) });
    expect(next.control.crossing).toBe("blue");
    expect(next.formations["red-1div"]!.region).toBe("east-town");
  });

  it("期待挙動:下がる先(自陣営の、敵のいない隣の地域)がなければ、包囲されて壊滅する", () => {
    const s0 = startCampaign(def, env, 1);
    // 青の第1師団が渡河点にいて、隣の西の町・橋はどちらも赤のもの
    const s = { ...s0, formations: { ...s0.formations, "blue-1div": { side: "blue", region: "crossing" } }, control: { ...s0.control, crossing: "blue", "west-town": "red", bridge: "red" } };
    const plan = planStage(def, s, { blue: [], red: [{ formation: "red-1div", to: "crossing" }] });
    const b = plan.battles[0]!;
    const next = resolveStage(def, s, plan, env, { [b.id]: fake("red", "limited", [...b.sides.blue!.units, ...b.sides.red!.units], (id) => id.startsWith("blue")) });
    expect(next.formations["blue-1div"]).toBeUndefined();
    expect(next.units["blue-1div-inf1"]).toBeUndefined();
    expect(next.history[0]!.destroyed).toEqual(["blue-1div"]);
  });

  it("期待挙動:補給の源から自陣営の地域をたどって届かない部隊は、補充されず携行備蓄が減る", () => {
    const s0 = startCampaign(def, env, 1);
    // 西の町を孤立させる(鉄道終点・南の農場を赤が持つ)
    const s = {
      ...s0,
      control: { ...s0.control, "blue-base": "red", "south-farm": "red" },
      formations: { ...s0.formations, "blue-2div": { side: "blue", region: "west-town" }, "blue-armd": { side: "blue", region: "west-town" } },
    };
    expect(suppliedRegions(def, s, "blue").has("west-town")).toBe(false);
    s.units["blue-1div-inf1"]!.strength = 0.7;
    const next = resolveStage(def, s, planStage(def, s, { blue: [], red: [] }), env);
    expect(next.units["blue-1div-inf1"]!.strength).toBeCloseTo(0.7);
    expect(next.units["blue-1div-inf1"]!.ammo).toBeCloseTo(0.7);
  });

  it("作戦の AI の命令はどれも正しく、最後の段階を解くと勝敗が出る(AI 同士・2段階)", () => {
    const short = { ...def, calendar: { ...def.calendar, stages: 2 } };
    let s = startCampaign(short, env, 3);
    while (!s.result) {
      const orders = { blue: campaignOrders(short, s, "blue", env), red: campaignOrders(short, s, "red", env) };
      for (const [side, list] of Object.entries(orders)) expect(checkOrders(short, s, side, list)).toEqual([]);
      s = resolveStage(short, s, planStage(short, s, orders), env);
    }
    expect(s.history).toHaveLength(2);
    expect(["decisive", "limited", "draw"]).toContain(s.result.level);
  }, 300000);

  it("進み具合(セーブデータ):命令は1段階に1度だけ確定、指揮する戦闘は1つ、指揮した戦闘の結果を使って次の段階へ", () => {
    const r = newSnapshot(def, env, "blue", 5);
    if (!r.ok) throw new Error(r.errors.join());
    expect(chooseBattle(def, env, r.value, "s1-crossing").ok).toBe(false);
    const c = commitOrders(def, env, r.value, [{ formation: "blue-1div", to: "crossing" }]);
    if (!c.ok) throw new Error(c.errors.join());
    expect(commitOrders(def, env, c.value, []).ok).toBe(false);
    expect(commitOrders(def, env, r.value, [{ formation: "blue-1div", to: "crossing" }, { formation: "blue-1div", to: "west-town" }]).ok).toBe(false);
    const b = chooseBattle(def, env, c.value, "s1-crossing");
    if (!b.ok) throw new Error(b.errors.join());
    expect(checkSnapshot(def, env, b.value)).toEqual([]);
    // 戦術シナリオの ID は状態ごとに違う(同じ状態なら同じ)
    const sc = playedScenario(def, env, b.value)!;
    expect(sc.def.id).toMatch(/^camp:exercise-river:1:crossing:[0-9a-f]{12}$/);
    expect(playedScenario(def, env, b.value)!.def.id).toBe(sc.def.id);
    // 指揮した戦闘で青が決定的に勝った
    const units = sc.units.map((u) => u.id);
    const a = advanceSnapshot(def, env, b.value, fake("blue", "decisive", units, (id) => id.startsWith("red")));
    if (!a.ok) throw new Error(a.errors.join());
    expect(a.value.report.battles[0]).toMatchObject({ id: "s1-crossing", winner: "blue", played: true });
    expect(a.value.snapshot.state.control.crossing).toBe("blue");
    expect(a.value.snapshot.orders).toBeUndefined();
    expect(a.value.snapshot.battleId).toBeUndefined();
    // 書き換えた記録(相手の師団への命令)は弾く
    expect(checkSnapshot(def, env, { ...r.value, orders: [{ formation: "red-1div", to: "crossing" }] })[0]).toContain("自陣営");
  });

  it("期待挙動:増援はその段階の始めに着く。着く地域が敵の手にあれば補給の源へ。着くまでは総戦力に入れない", () => {
    const withReinf = CampaignDefSchema.parse({
      ...json("campaigns/exercise-river.json"),
      formations: [
        ...json("campaigns/exercise-river.json").formations,
        { id: "blue-3div", side: "blue", name: "第3歩兵師団", region: "west-town", arriveStage: 2, units: [{ id: "blue-3div-inf1", toe: "infantry_regiment" }] },
      ],
    });
    const s = startCampaign(withReinf, env, 1);
    expect(s.formations["blue-3div"]).toBeUndefined();
    const total = s.forceTotals.blue!;
    const next = resolveStage(withReinf, s, planStage(withReinf, s, { blue: [], red: [] }), env);
    expect(next.formations["blue-3div"]).toEqual({ side: "blue", region: "west-town" });
    expect(next.forceTotals.blue!).toBeGreaterThan(total);
    expect(next.history[0]!.arrivals).toEqual([{ formation: "blue-3div", region: "west-town" }]);
    // 西の町が赤の手にあれば、青の鉄道終点へ
    const lost = resolveStage(withReinf, { ...s, control: { ...s.control, "west-town": "red" } }, planStage(withReinf, s, { blue: [], red: [] }), env);
    expect(lost.formations["blue-3div"]!.region).toBe("blue-base");
  });

  it("マレー作戦(史実 v0):読み込めて、増援は後から着き、両陣営の作戦の AI の命令が正しい", () => {
    const malaya = CampaignDefSchema.parse(json("campaigns/malaya-1941.json"));
    expect(malaya.calendar).toMatchObject({ startDate: "1941-12-08", daysPerStage: 5, stages: 14 });
    expect(malaya.historicalOutcome).toMatchObject({ winner: "jp", level: "decisive" });
    const s = startCampaign(malaya, env, 1);
    expect(s.formations["jp-5div"]).toEqual({ side: "jp", region: "singora" });
    // 第45インド旅団(1月3日にシンガポール)は始めにはいない
    expect(s.formations["uk-45bde"]).toBeUndefined();
    expect(malaya.formations.find((f) => f.id === "uk-45bde")!.arriveStage).toBe(6);
    for (const side of ["jp", "uk"]) expect(checkOrders(malaya, s, side, campaignOrders(malaya, s, side, env))).toEqual([]);
    // 第5師団はジットラへ攻める(シンゴラの隣の敵はジットラだけで、攻めれば足止めできる)
    expect(campaignOrders(malaya, s, "jp", env)).toContainEqual({ formation: "jp-5div", to: "jitra" });
    // 航空隊:日本の戦闘機・爆撃機隊はシンゴラに、ハリケーンは8段階目(1月13日ごろ)に着く
    expect(Object.keys(s.wings!).sort()).toEqual(["jp-bombers", "jp-fighters", "uk-blenheims", "uk-hudsons", "uk-north-fighters", "uk-singapore-fighters", "uk-vildebeests"]);
    expect(malaya.airWings.find((w) => w.id === "uk-hurricanes")!.arriveStage).toBe(8);
    expect(malaya.rules.air.airOps?.aircraftPerGroup).toEqual({ fighter: 12, strike: 12 });
    const plan = planStage(malaya, s, { jp: campaignOrders(malaya, s, "jp", env), uk: campaignOrders(malaya, s, "uk", env) });
    for (const side of ["jp", "uk"]) expect(checkAirOrders(malaya, s, side, campaignAirOrders(malaya, s, side, plan, env), plan)).toEqual([]);
  });

  it("期待挙動:陣営の備蓄の上限(stockCap)より上には、補給しても燃料が戻らない。始めの燃料も書ける", () => {
    const raw = json("campaigns/exercise-river.json");
    raw.rules = { ...(raw.rules ?? {}), stockCap: { red: { fuel: 0.4 } } };
    const first = raw.formations.find((f: { side: string }) => f.side === "red");
    first.units[0].fuel = 0.2;
    const d = CampaignDefSchema.parse(raw);
    const s = startCampaign(d, env, 1);
    const id = first.units[0].id;
    expect(s.units[id]!.fuel).toBe(0.2);
    const next = resolveStage(d, s, planStage(d, s, { blue: [], red: [] }), env);
    expect(next.units[id]!.fuel).toBeCloseTo(0.4);
    const blueId = raw.formations.find((f: { side: string }) => f.side === "blue").units[0].id;
    s.units[blueId]!.fuel = 0.2;
    expect(resolveStage(d, s, planStage(d, s, { blue: [], red: [] }), env).units[blueId]!.fuel).toBeCloseTo(1);
  });

  it("バルジの戦い(史実 v0):読み込めて、増援は後から着き、天候の予定で23日ごろまで飛べず、両陣営の命令が正しい", () => {
    const bulge = CampaignDefSchema.parse(json("campaigns/bulge-1944.json"));
    expect(bulge.calendar).toMatchObject({ startDate: "1944-12-16", daysPerStage: 2, stages: 12 });
    const s = startCampaign(bulge, env, 1);
    expect(s.formations["us-101"]).toBeUndefined();
    expect(bulge.formations.find((f) => f.id === "us-101")!.arriveStage).toBe(2);
    expect(bulge.formations.find((f) => f.id === "de-2sspzk")!.arriveStage).toBe(3);
    expect([1, 2, 3].map((st) => stageFlyable(bulge, st, env))).toEqual([false, false, false]);
    expect(stageFlyable(bulge, 4, env)).toBe(true);
    expect(bulge.rules.stockCap["de"]?.fuel).toBe(0.4);
    for (const side of ["us", "de"]) expect(checkOrders(bulge, s, side, campaignOrders(bulge, s, side, env))).toEqual([]);
    const plan = planStage(bulge, s, { us: campaignOrders(bulge, s, "us", env), de: campaignOrders(bulge, s, "de", env) });
    for (const side of ["us", "de"]) expect(checkAirOrders(bulge, s, side, campaignAirOrders(bulge, s, side, plan, env), plan)).toEqual([]);
  });

  it("ノルマンディーの突破(史実 v0):読み込めて、第3軍・カナダ軍・反撃の装甲は後から着き、両陣営の命令が正しい", () => {
    const d = CampaignDefSchema.parse(json("campaigns/normandy-1944.json"));
    expect(d.calendar).toMatchObject({ startDate: "1944-07-25", daysPerStage: 2, stages: 14 });
    const s = startCampaign(d, env, 1);
    expect(s.formations["us-3army"]).toBeUndefined();
    expect(d.formations.find((f) => f.id === "de-luttich")!.arriveStage).toBe(6);
    for (const side of ["us", "de"]) expect(checkOrders(d, s, side, campaignOrders(d, s, side, env))).toEqual([]);
    const plan = planStage(d, s, { us: campaignOrders(d, s, "us", env), de: campaignOrders(d, s, "de", env) });
    for (const side of ["us", "de"]) expect(checkAirOrders(d, s, side, campaignAirOrders(d, s, side, plan, env), plan)).toEqual([]);
  });

  it("バルバロッサ作戦・中央軍集団(史実 v0):読み込めて、予備の軍は後から着き、両陣営の命令が正しい", () => {
    const d = CampaignDefSchema.parse(json("campaigns/barbarossa-1941.json"));
    expect(d.calendar).toMatchObject({ startDate: "1941-06-22", daysPerStage: 3, stages: 15 });
    const s = startCampaign(d, env, 1);
    expect(s.formations["su-res-n"]).toBeUndefined();
    expect(s.units["su-3a-r1"]!.strength).toBeCloseTo(0.6);
    for (const side of ["de", "su"]) expect(checkOrders(d, s, side, campaignOrders(d, s, side, env))).toEqual([]);
    const plan = planStage(d, s, { de: campaignOrders(d, s, "de", env), su: campaignOrders(d, s, "su", env) });
    for (const side of ["de", "su"]) expect(checkAirOrders(d, s, side, campaignAirOrders(d, s, side, plan, env), plan)).toEqual([]);
  });

  it("朝鮮1950(史実 v0):読み込めて、第10軍団は仁川に上陸の増援として着き、両陣営の命令が正しい", () => {
    const d = CampaignDefSchema.parse(json("campaigns/korea-1950.json"));
    expect(d.calendar).toMatchObject({ startDate: "1950-08-04", daysPerStage: 4, stages: 14 });
    const x = d.formations.find((f) => f.id === "un-xcorps")!;
    expect(x).toMatchObject({ region: "inchon", landing: true, arriveStage: 11 });
    const s = startCampaign(d, env, 1);
    for (const side of ["un", "kp"]) expect(checkOrders(d, s, side, campaignOrders(d, s, side, env))).toEqual([]);
    const plan = planStage(d, s, { un: campaignOrders(d, s, "un", env), kp: campaignOrders(d, s, "kp", env) });
    expect(buildScenario(battleScenarioFile(d, s, plan.battles[0]!, env), env.packs).ok).toBe(true);
  });

  it("オリンピック作戦(架空 v0):読み込めて、米軍は11月1日に3か所へ上陸の増援として着き、日本軍の命令が正しい", () => {
    const d = CampaignDefSchema.parse(json("campaigns/olympic-1945.json"));
    expect(d.historicalOutcome).toBeUndefined();
    const landings = d.formations.filter((f) => f.landing);
    expect(new Set(landings.filter((f) => f.arriveStage === 2).map((f) => f.region))).toEqual(new Set(["kushikino", "ariake", "miyazaki"]));
    const s = startCampaign(d, env, 1);
    expect(Object.values(s.formations).every((f) => f.side === "jp")).toBe(true);
    expect(checkOrders(d, s, "jp", campaignOrders(d, s, "jp", env))).toEqual([]);
    const next = resolveStage(d, s, planStage(d, s, { us: [], jp: campaignOrders(d, s, "jp", env) }), env);
    expect(Object.keys(next.formations).filter((f) => next.formations[f]!.side === "us").sort()).toEqual(["us-east", "us-south", "us-vac"]);
  });

  it("築城した地域:上陸の海岸を日本軍が守る戦闘は塹壕線の上で陣地4から始まり、築いていない陣営が守るときは敷かない", () => {
    const d = CampaignDefSchema.parse(json("campaigns/olympic-1945.json"));
    expect(d.regions.ariake!.fortified).toEqual({ works: "trench", side: "jp" });
    let s = startCampaign(d, env, 1);
    s = resolveStage(d, s, planStage(d, s, { us: [], jp: campaignOrders(d, s, "jp", env) }), env);
    // 上陸した有明湾で、米が攻める攻撃と防御の戦闘を作る
    const at = (side: string) => Object.keys(s.formations).filter((f) => s.formations[f]!.side === side && s.formations[f]!.region === "ariake");
    const units = (fs: string[]) => fs.flatMap((f) => Object.keys(s.units).filter((u) => u.startsWith(`${f}-`))).slice(0, 6);
    const beach = {
      id: `s${s.stage}-ariake`,
      region: "ariake",
      mission: "attack-defense" as const,
      attacker: "us",
      sides: { us: { formations: at("us"), units: units(at("us")) }, jp: { formations: at("jp"), units: units(at("jp")) } },
      from: {},
    };
    expect(beach.sides.us.units.length).toBeGreaterThan(0);
    expect(beach.sides.jp.units.length).toBeGreaterThan(0);
    const file = battleScenarioFile(d, s, beach, env) as { map: { legend: Record<string, string> } };
    expect(file.map.legend.Z).toBe("trench");
    const r = buildScenario(file, env.packs);
    if (!r.ok) throw new Error(r.errors.join("\n"));
    expect(r.value.start(1).units.some((u) => u.side === "jp" && u.entrenchment === 4)).toBe(true);
    // 同じ戦闘を米が守る側として作ると、塹壕線は敷かない
    const swapped = battleScenarioFile(d, s, { ...beach, attacker: "jp" }, env) as { map: { legend: Record<string, string> } };
    expect(swapped.map.legend.Z).toBeUndefined();
  });

  it("青作戦 第1段階(史実 v0):読み込めて、ソ連の予備の軍は後から着き、両陣営の作戦の AI の命令が正しい", () => {
    const blau = CampaignDefSchema.parse(json("campaigns/blau-1942.json"));
    expect(blau.calendar).toMatchObject({ startDate: "1942-06-28", daysPerStage: 3, stages: 9 });
    expect(blau.historicalOutcome).toMatchObject({ winner: "de", level: "limited" });
    const s = startCampaign(blau, env, 1);
    expect(s.formations["de-48pzk"]).toEqual({ side: "de", region: "kursk" });
    expect(s.formations["su-62a"]).toBeUndefined();
    // ソ連の狙撃兵師団は充足率6割
    expect(s.units["su-40a-r1"]!.strength).toBeCloseTo(0.6);
    for (const side of ["de", "su"]) expect(checkOrders(blau, s, side, campaignOrders(blau, s, side, env))).toEqual([]);
    // 航空隊:独の第8航空軍団(クルスク)と南の航空軍団、ソの第2・第8航空軍と南部戦線の航空軍
    expect(Object.keys(s.wings!).sort()).toEqual(["de-iv-fk", "de-viii-fk", "su-2va", "su-8va", "su-south-va"]);
    const plan = planStage(blau, s, { de: campaignOrders(blau, s, "de", env), su: campaignOrders(blau, s, "su", env) });
    for (const side of ["de", "su"]) expect(checkAirOrders(blau, s, side, campaignAirOrders(blau, s, side, plan, env), plan)).toEqual([]);
  });
});

describe("上陸の増援(landing)", () => {
  it("期待挙動:敵の地域でも敵がいなければ上がって押さえる。敵がいれば上がって、次の段階に上陸した側が攻め手になって戦う", () => {
    const raw = json("campaigns/exercise-river.json");
    const enemyRegion = "east-town";
    raw.formations.push({ id: "blue-landing", side: "blue", name: "上陸部隊", region: enemyRegion, arriveStage: 2, landing: true, units: [{ id: "blue-landing-1", toe: raw.formations.find((f: { side: string }) => f.side === "blue").units[0].toe }] });
    const d = CampaignDefSchema.parse(raw);
    const s = startCampaign(d, env, 1);
    for (const f of Object.values(s.formations)) if (f.region === enemyRegion) f.region = "red-base";
    const next = resolveStage(d, s, planStage(d, s, { blue: [], red: [] }), env);
    expect(next.formations["blue-landing"]).toEqual({ side: "blue", region: enemyRegion });
    expect(next.control[enemyRegion]).toBe("blue");
    expect(next.landed).toBeUndefined();
    // 敵がいれば上がるが押さえず、次の段階は上陸した側の攻撃
    const s2 = startCampaign(d, env, 1);
    const n2 = resolveStage(d, s2, planStage(d, s2, { blue: [], red: [] }), env);
    expect(n2.formations["blue-landing"]).toEqual({ side: "blue", region: enemyRegion });
    expect(n2.control[enemyRegion]).toBe("red");
    expect(n2.landed).toEqual(["blue-landing"]);
    const battle = planStage(d, n2, { blue: [], red: [] }).battles.find((b) => b.region === enemyRegion)!;
    expect(battle).toMatchObject({ mission: "attack-defense", attacker: "blue" });
  });
});

describe("実数の編制表の歩兵連隊の AI", () => {
  it("期待挙動:迫撃砲・歩兵砲を持つ歩兵連隊を砲兵と取り違えず、攻める側なら1ターン目から目標へ動く", async () => {
    const { generateScenario } = await import("@brigade/generator");
    const { decide } = await import("@brigade/ai");
    const { viewForSide } = await import("@brigade/sim-core");
    const U = (id: string, toe: string) => ({ id, toe, strength: 1, morale: 1, ammo: 1, fuel: 1, fatigue: 0 });
    const g = generateScenario({ mission: "attack-defense", biome: "western-farmland", size: "s", era: "1944-leyte", seed: 1 }, env.generator, env.biomes, env.packs, {
      forces: [[U("u1", "us-ir-1944"), U("u2", "us-ir-1944"), U("ua", "artillery_battalion")], [U("j1", "jp-inf-regt-1944")]],
      attacker: 0,
      cards: [],
      noSecrets: true,
    });
    const r = buildScenario(g.file, env.packs);
    if (!r.ok) throw new Error(r.errors.join("\n"));
    const orders = decide(viewForSide(r.value.start(1), "us"), r.value.ctx).orders;
    expect(orders.filter((o) => o.unitId === "u1" || o.unitId === "u2").length).toBe(2);
  });
});

describe("同梱の史実の戦役", () => {
  const dir = new URL("../../../data/campaigns/", import.meta.url);
  const files = readdirSync(dir).filter((f) => f.endsWith(".json"));

  it.each(files)("%s:読み込めて、生成器の編成があり、両陣営の作戦の AI の命令と航空の命令が正しい", (f) => {
    const def = CampaignDefSchema.parse(json(`campaigns/${f}`));
    const era = env.generator.eras[def.era];
    expect(era, def.era).toBeDefined();
    expect(era!.sides.map((s) => s.id)).toEqual(def.sides.map((s) => s.id));
    const s = startCampaign(def, env, 1);
    const orders = Object.fromEntries(def.sides.map((x) => [x.id, campaignOrders(def, s, x.id, env)]));
    for (const [side, list] of Object.entries(orders)) expect(checkOrders(def, s, side, list)).toEqual([]);
    const plan = planStage(def, s, orders);
    for (const x of def.sides) expect(checkAirOrders(def, s, x.id, campaignAirOrders(def, s, x.id, plan, env), plan)).toEqual([]);
    // 史実の指揮官の特性は、戦役のルールパックの特性
    const traits = Object.keys(env.packs.rules[campaignRulesId(def, env)]?.commanders?.traits ?? {});
    for (const fm of def.formations) for (const t of fm.commander?.traits ?? []) expect(traits, `${fm.id}`).toContain(t);
  });
});

describe("陣営ごとの補充と季節", () => {
  it("期待挙動:陣営ごとの補充を書くと、その陣営だけ補充が少ない(書かない陣営は replacementPerStage)", () => {
    const d = CampaignDefSchema.parse({ ...json("campaigns/exercise-river.json"), rules: { replacementPerStage: 0.1, replacementBySide: { red: 0 } } });
    const s = startCampaign(d, env, 1);
    for (const u of Object.values(s.units)) u.strength = 0.5;
    const next = resolveStage(d, s, planStage(d, s, { blue: [], red: [] }), env);
    const avg = (side: string) => {
      const us = Object.values(next.units).filter((u) => u.side === side);
      return us.reduce((t, u) => t + u.strength, 0) / us.length;
    };
    expect(avg("blue")).toBeCloseTo(0.6, 5);
    expect(avg("red")).toBeCloseTo(0.5, 5);
  });

  it("期待挙動:季節が来ると、戦闘の地図の地形の傾向が置き換わり、始めの地面がぬかるむ。戦役地図に季節の名前が出る", () => {
    const d = CampaignDefSchema.parse({
      ...json("campaigns/exercise-river.json"),
      seasons: [{ stage: 2, name: "泥濘の季節", biomes: { "western-farmland": "ardennes-winter" }, ground: { mud: 0.7 } }],
    });
    const s = startCampaign(d, env, 1);
    s.formations["red-1div"]!.region = "crossing";
    s.control.crossing = "red";
    const battle = () => planStage(d, s, { blue: [{ formation: "blue-1div", to: "crossing" }], red: [] }).battles.find((b) => b.region === "crossing")!;
    expect(regionBiome(d, "crossing", 1)).toBe("western-farmland");
    const f1 = battleScenarioFile(d, s, battle(), env) as { rules: { weather: { ground?: unknown } } };
    expect(f1.rules.weather.ground).toBeUndefined();
    s.stage = 2;
    expect(regionBiome(d, "crossing", 2)).toBe("ardennes-winter");
    const f2 = battleScenarioFile(d, s, battle(), env) as { rules: { weather: { ground?: { mud: number } } } };
    expect(f2.rules.weather.ground?.mud).toBe(0.7);
    expect(buildOk(f2)).toBe(true);
  });
});

describe("予定の撤退", () => {
  const withWithdraw = (stage: number) => {
    const raw = json("campaigns/exercise-river.json");
    raw.formations = raw.formations.map((f: { id: string }) => (f.id === "blue-1div" ? { ...f, withdraw: { stage, from: ["blue-base"] } } : f));
    raw.victory.blue.conditions.push({ id: "evac", type: "withdrawn", min: 0.9, points: 3 });
    return CampaignDefSchema.parse(raw);
  };

  it("期待挙動:撤退の段階に出口の地域にいる師団は、戦力を保ったまま去り、損耗に数えない。撤退の勝利条件を満たす", () => {
    const d = withWithdraw(1);
    const s = startCampaign(d, env, 1);
    const plan = planStage(d, s, { blue: [{ formation: "blue-1div", to: "blue-base" }], red: [] });
    const mid = resolveStage(d, s, plan, env);
    // 1段階目に出口へ動いた:まだ段階の終わりに出口にいるので、その段階で去る
    expect(mid.formations["blue-1div"]).toBeUndefined();
    expect(mid.history.at(-1)!.withdrawn).toEqual([{ formation: "blue-1div", region: "blue-base" }]);
    expect(mid.lost.blue).toBeLessThanOrEqual(0);
    expect(mid.evacuated!.blue).toBeCloseTo(mid.withdrawTotals!.blue!, 5);
    expect(evaluateCampaign(d, mid).perSide.blue!.met.evac).toBe(true);
  });

  it("期待挙動:撤退の段階より前は去らない。作戦の AI は撤退の2段階前から出口へ向かう", () => {
    const d = withWithdraw(3);
    const s = startCampaign(d, env, 1);
    s.formations["blue-1div"]!.region = "blue-base";
    const next = resolveStage(d, s, planStage(d, s, { blue: [], red: [] }), env);
    expect(next.formations["blue-1div"]).toBeDefined();
    const s2 = startCampaign(d, env, 1);
    expect(campaignOrders(d, s2, "blue", env).find((o) => o.formation === "blue-1div")).toEqual({ formation: "blue-1div", to: "blue-base" });
  });
});
