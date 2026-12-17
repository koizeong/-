import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  createUnit,
  detectionRange,
  guidedHitMultiplier,
  parseRulePack,
  parseTerrainMap,
  parseWeaponPack,
  resolveTurn,
  startScenario,
  TerrainMap,
  type SimContext,
  type ToePack,
  type Unit,
} from "../src/index.js";
import { ctx as baseCtx, unwrap } from "./helpers.js";

/**
 * 冷戦の時代ルール(ユーザー判断 2026-12、docs/research/cold-war.md の3.1・3.2):
 * 誘導弾(最短射程・止まって撃つ・練度・射手の制圧・動く目標)、砲の安定装置、暗視・熱線映像
 */
const cw = unwrap(parseRulePack(JSON.parse(readFileSync(new URL("../../../data/rulepacks/cold-war.json", import.meta.url), "utf8"))));

// 試験用の武器:遠くでも当たりの落ちない誘導弾(手動指令・半自動指令)と、遠いほど落ちる戦車砲
const testWeapons = unwrap(
  parseWeaponPack({
    id: "test-cw",
    weapons: {
      atgm_mclos: { name: "手動指令の誘導弾", bands: [{ maxRangeM: 3000, power: 1 }], effectiveness: { soft: 0.1, armored: 1 }, indirect: false, ammoPerMin: 0.001, guided: { guidance: "mclos", minRangeM: 500, speedMps: 120 } },
      atgm_saclos: { name: "半自動指令の誘導弾", bands: [{ maxRangeM: 3750, power: 1 }], effectiveness: { soft: 0.1, armored: 1 }, indirect: false, ammoPerMin: 0.001, guided: { guidance: "saclos", minRangeM: 65, speedMps: 290 } },
      tank_gun: { name: "戦車砲", bands: [{ maxRangeM: 1000, power: 1 }, { maxRangeM: 2000, power: 0.5 }, { maxRangeM: 3000, power: 0.2 }], effectiveness: { soft: 0.3, armored: 1 }, indirect: false, ammoPerMin: 0.001 },
    },
  }),
);

const tankEl = (extra: object = {}) => ({ name: "戦車", count: 40, hitPoints: 4, weapons: [{ weapon: "tank_gun", count: 1 }], armored: true, ...extra });
const testToes: ToePack["toes"] = {
  atgm_mclos_co: { name: "誘導弾中隊(手動)", branch: "infantry", armorRatio: 0, frontageM: 0, amphibious: false, supply: { ammoCapacityT: 10, fuelCapacityT: 0, fuelPerKmT: 0 }, elements: [{ name: "発射機", count: 30, hitPoints: 1, weapons: [{ weapon: "atgm_mclos", count: 1 }] }] },
  atgm_saclos_co: { name: "誘導弾中隊(半自動)", branch: "infantry", armorRatio: 0, frontageM: 0, amphibious: false, supply: { ammoCapacityT: 10, fuelCapacityT: 0, fuelPerKmT: 0 }, elements: [{ name: "発射機", count: 30, hitPoints: 1, weapons: [{ weapon: "atgm_saclos", count: 1 }] }] },
  tank_old: { name: "戦車大隊(安定装置なし)", branch: "armor", armorRatio: 1, frontageM: 0, amphibious: false, supply: { ammoCapacityT: 50, fuelCapacityT: 50, fuelPerKmT: 0.1 }, elements: [tankEl()] },
  tank_new: { name: "戦車大隊(安定装置・熱線映像)", branch: "armor", armorRatio: 1, frontageM: 0, amphibious: false, supply: { ammoCapacityT: 50, fuelCapacityT: 50, fuelPerKmT: 0.1 }, elements: [tankEl({ stabilized: 0.8, sight: "thermal" })] },
  tank_ir: { name: "戦車大隊(能動式の赤外線)", branch: "armor", armorRatio: 1, frontageM: 0, amphibious: false, supply: { ammoCapacityT: 50, fuelCapacityT: 50, fuelPerKmT: 0.1 }, elements: [tankEl({ sight: "activeIr" })] },
} as ToePack["toes"];

const plain = new TerrainMap(unwrap(parseTerrainMap({ cellSizeM: 250, legend: { ".": "plain" }, rows: Array.from({ length: 40 }, () => ".".repeat(60)) })));
const c: SimContext = {
  ...baseCtx,
  rules: cw,
  terrain: plain,
  weapons: { ...baseCtx.weapons, weapons: { ...baseCtx.weapons.weapons, ...testWeapons.weapons } },
  toes: { ...baseCtx.toes, toes: { ...baseCtx.toes.toes, ...testToes } },
};

/** shooter が target を撃った戦力の損害(1ターン)。shooterMoves で撃つ側を横へ動かす */
function duel(shooterToe: string, rangeM: number, opts: { shooterMoves?: boolean; ctx?: SimContext } = {}) {
  const cx = opts.ctx ?? c;
  const branch = cx.toes.toes[shooterToe]!.branch;
  const a = createUnit({ id: "a", side: "us", branch, toe: shooterToe, pos: { x: 3000, y: 5000 }, facing: 90, stance: "standard", formation: "deployed" });
  const t = createUnit({ id: "t", side: "su", branch: "armor", toe: "tank_old", pos: { x: 3000 + rangeM, y: 5000 }, facing: 270, stance: "standard", formation: "deployed" });
  a.deployProgressSec = t.deployProgressSec = 9999;
  const orders = [
    ...(opts.shooterMoves ? [{ unitId: "a", waypoints: [{ x: 3000, y: 9000 }], moveMode: "combat" as const }] : []),
  ];
  const r = resolveTurn(startScenario([a, t], 1, cx), orders, cx);
  const e = r.engagements.find((x) => x.targetId === "t" && x.attackerId === "a");
  return { strength: e?.strength ?? 0, moving: e?.situational.find((f) => f.id === "moving")?.value ?? 1 };
}

describe("誘導弾", () => {
  it("最短射程より近い敵には撃てない(手動指令は 500m の内が死角)", () => {
    expect(duel("atgm_mclos_co", 400).strength).toBe(0);
    expect(duel("atgm_mclos_co", 1500).strength).toBeGreaterThan(0);
  });

  it("遠くでも当たりが落ちず、遠い間合いでは戦車砲より強い", () => {
    const missileFar = duel("atgm_saclos_co", 2500).strength;
    const missileNear = duel("atgm_saclos_co", 800).strength;
    const gunFar = duel("tank_old", 2500).strength;
    const gunNear = duel("tank_old", 800).strength;
    expect(missileFar / missileNear).toBeGreaterThan(0.8);
    expect(gunFar / gunNear).toBeLessThan(0.4);
  });

  it("動きながらは撃てない(射手は止まって誘導する)", () => {
    expect(duel("atgm_saclos_co", 2000).strength).toBeGreaterThan(0);
    expect(duel("atgm_saclos_co", 2000, { shooterMoves: true }).strength).toBe(0);
  });

  it("手動指令は練度で大きく変わり、半自動指令は変わりにくい", () => {
    const w = c.weapons.weapons;
    const u = (training: Unit["training"]) => createUnit({ id: "a", side: "us", branch: "infantry", toe: "atgm_mclos_co", pos: { x: 0, y: 0 }, facing: 0, stance: "standard", ...(training ? { training } : {}) });
    const t = createUnit({ id: "t", side: "su", branch: "armor", toe: "tank_old", pos: { x: 2000, y: 0 }, facing: 0, stance: "standard" });
    const mclos = (tr: Unit["training"]) => guidedHitMultiplier(w["atgm_mclos"]!, u(tr), t, 2000, false, c);
    const saclos = (tr: Unit["training"]) => guidedHitMultiplier(w["atgm_saclos"]!, u(tr), t, 2000, false, c);
    expect(mclos("veteran") / mclos("green")).toBeGreaterThan(2);
    expect(saclos("veteran") / saclos("green")).toBeLessThan(1.3);
  });

  it("動く目標には、長く飛ぶ手動指令の誘導弾ほど外れる", () => {
    const w = c.weapons.weapons;
    const a = createUnit({ id: "a", side: "us", branch: "infantry", toe: "atgm_mclos_co", pos: { x: 0, y: 0 }, facing: 0, stance: "standard" });
    const t = createUnit({ id: "t", side: "su", branch: "armor", toe: "tank_old", pos: { x: 3000, y: 0 }, facing: 0, stance: "standard" });
    const mclosK = guidedHitMultiplier(w["atgm_mclos"]!, a, t, 3000, true, c) / guidedHitMultiplier(w["atgm_mclos"]!, a, t, 3000, false, c);
    const saclosK = guidedHitMultiplier(w["atgm_saclos"]!, a, t, 3000, true, c) / guidedHitMultiplier(w["atgm_saclos"]!, a, t, 3000, false, c);
    expect(mclosK).toBeLessThan(0.6);
    expect(saclosK).toBeGreaterThan(0.9);
  });

  it("制圧された射手は照準を保てない", () => {
    const w = c.weapons.weapons;
    const a = createUnit({ id: "a", side: "us", branch: "infantry", toe: "atgm_saclos_co", pos: { x: 0, y: 0 }, facing: 0, stance: "standard" });
    const t = createUnit({ id: "t", side: "su", branch: "armor", toe: "tank_old", pos: { x: 2000, y: 0 }, facing: 0, stance: "standard" });
    const calm = guidedHitMultiplier(w["atgm_saclos"]!, a, t, 2000, false, c);
    a.suppression = 0.5;
    expect(guidedHitMultiplier(w["atgm_saclos"]!, a, t, 2000, false, c)).toBeCloseTo(calm * 0.6, 5);
  });

  it("誘導弾の決まりのないルールパックでは、ふつうの武器と同じ(当たりの倍率1)", () => {
    const old: SimContext = { ...c, rules: baseCtx.rules };
    const a = createUnit({ id: "a", side: "us", branch: "infantry", toe: "atgm_mclos_co", pos: { x: 0, y: 0 }, facing: 0, stance: "standard", training: "green" });
    const t = createUnit({ id: "t", side: "su", branch: "armor", toe: "tank_old", pos: { x: 3000, y: 0 }, facing: 0, stance: "standard" });
    expect(guidedHitMultiplier(old.weapons.weapons["atgm_mclos"]!, a, t, 3000, true, old)).toBe(1);
  });
});

describe("砲の安定装置", () => {
  it("安定装置のある戦車は、動きながらでも火力が落ちにくい", () => {
    const oldMoving = duel("tank_old", 1500, { shooterMoves: true });
    const newMoving = duel("tank_new", 1500, { shooterMoves: true });
    expect(oldMoving.moving).toBeCloseTo(cw.combat.combatMoveFirepowerMultiplier, 5);
    expect(newMoving.moving).toBeCloseTo(cw.combat.combatMoveFirepowerMultiplier + (1 - cw.combat.combatMoveFirepowerMultiplier) * 0.8, 5);
    expect(newMoving.strength).toBeGreaterThan(oldMoving.strength * 1.2);
    // 止まっていれば同じ
    expect(duel("tank_new", 1500).strength).toBeCloseTo(duel("tank_old", 1500).strength, 1);
  });
});

describe("暗視・熱線映像", () => {
  const at = (toe: string, x: number) => createUnit({ id: toe, side: "us", branch: "armor", toe, pos: { x, y: 5000 }, facing: 90, stance: "standard" });
  const enemy = createUnit({ id: "e", side: "su", branch: "armor", toe: "tank_old", pos: { x: 5000, y: 5000 }, facing: 270, stance: "standard" });
  const night: SimContext = { ...c, visibilityMultiplier: cw.night.visibilityMultiplier };

  it("夜は、熱線映像の照準器のある戦車がずっと遠くまで見える", () => {
    const naked = detectionRange(at("tank_old", 3000), enemy, night);
    const thermal = detectionRange(at("tank_new", 3000), enemy, night);
    expect(thermal).toBeGreaterThan(naked * 3);
  });

  it("能動式の赤外線は、照らせる距離(800m)までしか戻さない", () => {
    const naked = detectionRange(at("tank_old", 3000), enemy, night);
    const ir = detectionRange(at("tank_ir", 3000), enemy, night);
    expect(ir).toBeGreaterThan(naked);
    expect(ir).toBeLessThanOrEqual(Math.max(naked, 800) + 1e-6);
  });

  it("昼は照準器があっても変わらない", () => {
    expect(detectionRange(at("tank_new", 3000), enemy, c)).toBeCloseTo(detectionRange(at("tank_old", 3000), enemy, c), 6);
  });
});
