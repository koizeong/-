import { describe, expect, it } from "vitest";
import { buildScenario, deliveryOf, Rng, stepFlights, type Flight, type LoadedScenario } from "../src/index.js";
import { applyFire } from "../src/combat.js";
import { loadPacks, loadScenarioJson } from "./helpers.js";

/** モルタンの航空司令部に機種を足し、8機の編隊で1つの部隊を叩いたときに失わせる戦力の割合(20回の平均) */
const packs = loadPacks();
const TYPES = ["wa-us-p47d", "wa-de-ju87d", "wa-de-he111h", "wa-de-hs129b", "wa-su-il2-1943", "wa-su-il2-1942"];
function load(): LoadedScenario {
  const file = structuredClone(loadScenarioJson("mortain-1944-08-07")) as any;
  file.rules.airForces[0].squadrons.push(...TYPES.map((t, i) => ({ id: `x${i}`, name: t, toe: t, base: file.rules.airForces[0].squadrons[0].base, aircraft: 8 })));
  const r = buildScenario(file, packs);
  if (!r.ok) throw new Error(r.errors.join("\n"));
  return r.value;
}
const sc = load();
const force = sc.ctx.scenario.airForces![0]!;
const ctx = { ...sc.ctx, rules: { ...sc.ctx.rules, airOps: { ...sc.ctx.rules.airOps!, armedRecon: undefined } } };
function loss(toe: string, target: string, c = ctx): number {
  let sum = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const s = sc.start(seed);
    const t = s.units.find((u) => u.toe === target)!;
    t.pos = { x: sc.ctx.terrain.widthM / 2, y: sc.ctx.terrain.heightM / 2 };
    t.entrenchment = 0;
    const ops = structuredClone(s.airOps!);
    for (const st of Object.values(ops)) {
      st.flights = [];
      st.sorties = [];
    }
    const f = { id: "f", force: force.id, side: force.side, squadron: `x${TYPES.indexOf(toe)}`, toe, mission: "support", aircraft: 8, pos: { ...t.pos }, entry: { x: 0, y: t.pos.y }, station: { ...t.pos }, phase: "station", onStationSec: s.time, offStationSec: s.time + 3600, acquired: true } as Flight;
    ops[force.id]!.flights = [f];
    const rng = Rng.fromSeed(seed);
    for (let k = 0; k < 30; k++) {
      const o = stepFlights(ops, [t], structuredClone(s.intel), s.time + k * 60, 60, true, c, rng);
      const b = t.strength;
      applyFire(new Map([[t.id, t]]), o.fire, c);
      sum += b - t.strength;
    }
  }
  return sum / 20;
}

describe("陸の航空支援の落とし方と貫通力(ユーザー判断 2026-12)", () => {
  it("落とし方は機種から:急降下爆撃の装備=急降下、爆撃機=水平、ほか=降下・低空", () => {
    expect(deliveryOf(sc.ctx.toes.toes["wa-de-ju87d"]!)).toBe("dive");
    expect(deliveryOf(sc.ctx.toes.toes["wa-de-he111h"]!)).toBe("level");
    expect(deliveryOf(sc.ctx.toes.toes["wa-us-p47d"]!)).toBe("glide");
  });

  it("期待挙動:戦車には急降下爆撃が戦闘爆撃機の降下爆撃より、降下爆撃が水平爆撃より効く。歩兵には水平爆撃も効く", () => {
    const tank = "de-pz4-abt-1944";
    const ju87 = loss("wa-de-ju87d", tank);
    const p47 = loss("wa-us-p47d", tank);
    const he111 = loss("wa-de-he111h", tank);
    expect(ju87).toBeGreaterThan(p47 * 1.5);
    expect(he111 / 2000).toBeLessThan(p47 / 900);
    expect(loss("wa-de-he111h", "de-pzgr-regt-1944")).toBeGreaterThan(loss("wa-us-p47d", "de-pzgr-regt-1944"));
  });

  it("史実の物差し:8機の戦闘爆撃機がパンター大隊を叩いて失わせるのは1%未満(モルタンの1回の出撃で約0.02〜0.04両)", () => {
    const p47 = loss("wa-us-p47d", "de-panther-abt-1944");
    expect(p47).toBeGreaterThan(0.002);
    expect(p47).toBeLessThan(0.01);
  });

  it("期待挙動:貫通力のある対戦車の機関砲(Hs 129)と成形炸薬の小型爆弾(PTAB)は戦車に効き、歩兵にはあまり効かない", () => {
    expect(loss("wa-de-hs129b", "de-pz4-abt-1944")).toBeGreaterThan(loss("wa-de-hs129b", "de-pzgr-regt-1944") * 3);
    expect(loss("wa-su-il2-1943", "de-pz4-abt-1944")).toBeGreaterThan(loss("wa-su-il2-1942", "de-pz4-abt-1944") * 3);
  });

  it("貫通力:厚い装甲には機関砲が効きにくい(パンターは IV号より抜きにくい)", () => {
    const pz4 = loss("wa-de-hs129b", "de-pz4-abt-1944");
    const panther = loss("wa-de-hs129b", "de-panther-abt-1944");
    expect(panther).toBeLessThan(pz4);
  });
});
