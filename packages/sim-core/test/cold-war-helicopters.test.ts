import { describe, expect, it } from "vitest";
import { buildScenario, Rng, stepFlights, type Flight, type LoadedScenario, type Unit } from "../src/index.js";
import { loadPacks, loadScenarioJson } from "./helpers.js";

/**
 * 攻撃ヘリコプター(CW3b、docs/research/cold-war.md の3.5・8)。航空司令部の役割 attackHelicopter(攻撃にかける分が長い)、
 * 低く飛ぶ機は戦闘機に撃ちにくく(flight.altitudeAirCombatTaken)、高い所向けの誘導弾に捉えにくい(antiAir.altitude)
 */
const packs = loadPacks();

function load(): LoadedScenario {
  const file = structuredClone(loadScenarioJson("test-symmetric")) as Record<string, any>;
  file.packs = { rules: "cold-war", branches: "ww1-korea", weapons: ["ww1-korea-generic", "air-generic", "cw-us", "cw-su"], toe: ["ww1-korea-generic", "air-generic", "cw-us", "cw-su"] };
  file.rules.airForces = file.sides.map((s: { id: string }) => ({
    id: `${s.id}-af`,
    side: s.id,
    name: `${s.id} の航空`,
    bases: [{ id: "b1", name: "基地", distanceM: 30000 }],
    squadrons: [
      { id: "fg", name: "戦闘機隊", toe: "gen_air_fighter", base: "b1", aircraft: 8 },
      { id: "fb", name: "戦闘爆撃機隊", toe: "gen_air_fighter_bomber", base: "b1", aircraft: 8 },
      { id: "ah", name: "攻撃ヘリコプター隊", toe: s.id === "us" ? "us80-ah1s" : "su80-mi24d", base: "b1", aircraft: 8 },
    ],
  }));
  const r = buildScenario(file, packs);
  if (!r.ok) throw new Error(r.errors.join("\n"));
  return r.value;
}

const sc = load();
const [a, b] = sc.def.sides.map((x) => x.id) as [string, string];
const center = { x: sc.ctx.terrain.widthM / 2, y: sc.ctx.terrain.heightM / 2 };
// 武装偵察で勝手に出ないように止めた文脈
const ctx = { ...sc.ctx, rules: { ...sc.ctx.rules, airOps: { ...sc.ctx.rules.airOps!, armedRecon: undefined } } };

/** 編隊を1つ空域に置き、minutes 分だけ進めて、敵の部隊に与えた損害と失った機数を返す */
function fly(toe: string, squadron: string, minutes: number, setup: (units: Unit[]) => void, enemyFlight?: Flight) {
  const s = sc.start(1);
  const units = structuredClone(s.units).filter((u) => u.side === b).slice(0, 1);
  units[0]!.pos = { ...center };
  setup(units);
  const ops = structuredClone(s.airOps!);
  for (const st of Object.values(ops)) {
    st.flights = [];
    st.sorties = [];
  }
  const f: Flight = { id: "f1", force: `${a}-af`, side: a, squadron, toe, mission: "support", aircraft: 4, pos: { ...center }, entry: { x: 0, y: center.y }, station: { ...center }, phase: "station", onStationSec: s.time, offStationSec: s.time + 3600 };
  ops[`${a}-af`]!.flights = [f];
  if (enemyFlight) ops[`${b}-af`]!.flights = [enemyFlight];
  const rng = Rng.fromSeed(7);
  let damage = 0;
  for (let i = 0; i < minutes; i++) {
    const r = stepFlights(ops, units, structuredClone(s.intel), s.time + i * 60, 60, true, ctx, rng);
    damage += r.fire.reduce((t, x) => t + x.damage, 0);
  }
  const left = ops[`${a}-af`]?.flights?.find((x) => x.id === "f1")?.aircraft ?? 0;
  return { damage, lost: 4 - left };
}

describe("攻撃ヘリコプター(cold-war)", () => {
  it("役割 attackHelicopter は攻撃にかける分が戦闘爆撃機より長い", () => {
    const roles = ctx.rules.airOps!.roles;
    expect(roles["attackHelicopter"]!.strikeMinutes).toBeGreaterThan(ctx.rules.airOps!.flight.strikeMinutes);
    expect(sc.ctx.toes.toes["us80-ah1s"]!.air!.altitude).toBe("low");
  });

  it("期待挙動:戦車の大隊への1回の攻撃で、ヘリコプターの編隊は戦闘爆撃機の編隊より大きな損害を与える(誘導弾と長い攻撃の時間)", () => {
    const tanks = (u: Unit[]) => (u[0]!.toe = "su80-tank-bn-t62");
    const heli = fly("us80-ah1s", "ah", 20, tanks);
    const fb = fly("gen_air_fighter_bomber", "fb", 20, tanks);
    expect(heli.damage).toBeGreaterThan(fb.damage * 1.5);
  });

  it("期待挙動:敵の戦闘機に襲われても、低く飛ぶヘリコプターは戦闘爆撃機より落ちにくい", () => {
    const fighter = (): Flight => ({ id: "e1", force: `${b}-af`, side: b, squadron: "fg", toe: "gen_air_fighter", mission: "patrol", aircraft: 24, pos: { ...center }, entry: { x: sc.ctx.terrain.widthM, y: center.y }, station: { ...center }, phase: "station", onStationSec: 0, offStationSec: 1e9 });
    const none = () => {};
    const heli = fly("us80-ah1s", "ah", 5, none, fighter()).lost;
    const fb = fly("gen_air_fighter_bomber", "fb", 5, none, fighter()).lost;
        expect(heli).toBeLessThan(fb);
  });

  it("期待挙動:SA-6(高い所向け)の上では、同じ時間あたりヘリコプターは戦闘爆撃機より落ちにくい", () => {
    const aa = (toe: string) => (u: Unit[]) => {
      u[0]!.toe = toe;
      (u[0] as { branch: string }).branch = "anti_aircraft";
    };
    const heliSa6 = fly("us80-ah1s", "ah", 5, aa("su80-sam-regt-sa6")).lost;
    const fbSa6 = fly("gen_air_fighter_bomber", "fb", 5, aa("su80-sam-regt-sa6")).lost;
    expect(heliSa6).toBeLessThan(fbSa6);
  });
});
