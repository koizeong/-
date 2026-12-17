import { describe, expect, it } from "vitest";
import { checkToe, platesPenetrationFactor, toeArmorPlates, toeFire, toeHitPoints, weaponPenetrationAt, type PenetrationRules, type Toe } from "../src/index.js";
import { loadPacks } from "./helpers.js";

/**
 * 架空の米ソ大戦(1962年・1980年)の装備品パック cw-us・cw-su(tools/packs/build_cold_war.py、docs/research/cold-war.md の6)。
 * 強さの桁が汎用の編制表とそろっているかと、世代・装甲・誘導弾の期待挙動
 */
const packs = loadPacks();
const weapons = { id: "*", weapons: Object.assign({}, ...Object.values(packs.weapons).map((w) => w.weapons)) };
const branches = { id: "*", branches: Object.assign({}, ...Object.values(packs.branches).map((b) => b.branches)) };
const toes: Record<string, Toe> = Object.assign({}, ...Object.values(packs.toes).map((t) => t.toes));
const fire = (id: string, d: number, armored = 0, indirect = false) => toeFire(toes[id]!, weapons, d, armored, indirect).firepower;
const rules = packs.rules["cold-war"]!.combat.penetration! as PenetrationRules;
/** 武器 wid が距離 d で、編制表 tid の正面を抜く度合い(装甲の部分への効き目の倍率) */
const vsFront = (wid: string, d: number, tid: string) => {
  const w = weapons.weapons[wid]!;
  return platesPenetrationFactor(weaponPenetrationAt(w, d)!, toeArmorPlates(toes[tid]!)!, "front", rules, !!w.heat);
};

/** [編制表, 汎用, 量, 下限, 上限] */
const SCALE: [string, string, "soft300" | "armored500" | "indirect", number, number][] = [
  ["us62-tank-bn-m48a2", "tank_battalion", "armored500", 0.5, 3],
  ["us62-tank-bn-m60", "tank_battalion", "armored500", 0.5, 3],
  ["us80-tank-bn-m60a1", "tank_battalion", "armored500", 0.5, 3],
  ["us80-tank-bn-m60a3", "tank_battalion", "armored500", 0.5, 3],
  ["us80-tank-bn-m1", "tank_battalion", "armored500", 0.5, 3],
  ["su62-tank-bn-t55", "tank_battalion", "armored500", 0.5, 3],
  ["su80-tank-bn-t64", "tank_battalion", "armored500", 0.5, 3],
  ["su80-tank-bn-t72", "tank_battalion", "armored500", 0.5, 3],
  ["su80-tank-bn-t62", "tank_battalion", "armored500", 0.5, 3],
  ["su80-tank-bn-t55", "tank_battalion", "armored500", 0.5, 3],
  ["us62-mech-bn", "mechanized_infantry_battalion", "soft300", 0.5, 3],
  ["us80-mech-bn", "mechanized_infantry_battalion", "soft300", 0.5, 3],
  ["su62-mr-bn", "mechanized_infantry_battalion", "soft300", 0.5, 3],
  ["su80-mr-bn-bmp", "mechanized_infantry_battalion", "soft300", 0.5, 3],
  ["su80-mr-bn-btr", "mechanized_infantry_battalion", "soft300", 0.5, 3],
  // 砲兵は1大隊18門(汎用の大隊より多い)
  ["us62-fa-bn-155", "artillery_battalion", "indirect", 1, 4],
  ["us80-fa-bn-m109", "artillery_battalion", "indirect", 1, 4],
  ["su62-art-bn-m30", "artillery_battalion", "indirect", 1, 4],
  ["su80-art-bn-2s1", "artillery_battalion", "indirect", 1, 4],
  ["su80-art-bn-2s3", "artillery_battalion", "indirect", 1, 4],
  // 機甲騎兵大隊は汎用の任務部隊(中隊の組み合わせ)よりずっと大きい
  ["us80-acr-sqn", "armored_task_force", "soft300", 2, 10],
];
const measure = (id: string, m: (typeof SCALE)[number][2]) => (m === "soft300" ? fire(id, 300) : m === "armored500" ? fire(id, 500, 1) : fire(id, 5000, 0, true));

describe("冷戦の装備品パック(cw-us・cw-su)", () => {
  it("どの編制表も参照が切れていない", () => {
    const ids = Object.keys(toes).filter((k) => /^(us|su)(62|80)-/.test(k));
    expect(ids.length).toBeGreaterThan(15);
    for (const id of ids) expect(checkToe(toes[id]!, weapons, branches).filter((x) => x.level === "error"), id).toEqual([]);
  });

  it.each(SCALE)("%s の強さは汎用の %s の決まった幅(%s・%s〜%s 倍)", (id, generic, m, lo, hi) => {
    const r = measure(id, m) / measure(generic, m);
    expect(r).toBeGreaterThan(lo);
    expect(r).toBeLessThan(hi);
    expect(toeHitPoints(toes[id]!)).toBeGreaterThan(0);
  });

  it("期待挙動:1980年の戦車大隊は1962年の大隊より 2,000m の対装甲の火力がずっと強い(測遠機と APFSDS)", () => {
    expect(fire("us80-tank-bn-m60a1", 2000, 1)).toBeGreaterThan(fire("us62-tank-bn-m60", 2000, 1) * 1.5);
    expect(fire("su80-tank-bn-t72", 2000, 1)).toBeGreaterThan(fire("su62-tank-bn-t55", 2000, 1) * 1.5);
  });

  it("期待挙動:M1・T-72 は M60A1・T-55 より正面が厚い。M1 の複合装甲は成形炸薬(サガー・RPG)にずっと強い", () => {
    expect(vsFront("sucw-sagger", 1000, "us80-tank-bn-m60a1")).toBeGreaterThan(0.9);
    expect(vsFront("sucw-sagger", 1000, "us80-tank-bn-m1")).toBeLessThan(0.5);
    expect(vsFront("sucw-rpg7", 100, "us80-tank-bn-m1")).toBeLessThan(vsFront("sucw-rpg7", 100, "us80-tank-bn-m60a1"));
    // 運動エネルギー弾には倍率をかけない:125mm は M1 の正面を 2,000m で抜く
    expect(vsFront("su80-2a46", 2000, "us80-tank-bn-m1")).toBeGreaterThan(0.9);
  });

  it("期待挙動:1980年の 105mm(M735)は T-72 の正面を 2,000m で抜くが、1962年の M392 は抜きにくい", () => {
    expect(vsFront("us80-105mm-m68", 2000, "su80-tank-bn-t72")).toBeGreaterThan(0.9);
    expect(vsFront("us62-105mm-m68", 2000, "su80-tank-bn-t72")).toBeLessThan(0.5);
  });

  it("期待挙動:誘導弾は戦車砲より遠くまで届き、サガーは 500m より近くでは撃てない", () => {
    expect(weapons.weapons["us80-tow"]!.guided!.guidance).toBe("saclos");
    expect(weapons.weapons["sucw-sagger"]!.guided!.guidance).toBe("mclos");
    expect(fire("su80-atgm-bty", 3500, 1)).toBeGreaterThan(0);
    expect(fire("su62-tank-bn-t55", 2500, 1)).toBe(0);
    const sagger = toeFire({ ...toes["su80-mr-bn-bmp"]!, elements: toes["su80-mr-bn-bmp"]!.elements.map((e) => ({ ...e, weapons: e.weapons.filter((w) => w.weapon === "sucw-sagger") })) }, weapons, 400, 1, false).firepower;
    expect(sagger).toBe(0);
  });

  it("期待挙動:1980年の機械化歩兵大隊は、誘導弾で1962年の大隊より 1,500m の対装甲の火力がずっと強い", () => {
    expect(fire("us80-mech-bn", 1500, 1)).toBeGreaterThan(fire("us62-mech-bn", 1500, 1) * 5);
    expect(fire("su80-mr-bn-bmp", 1500, 1)).toBeGreaterThan(fire("su62-mr-bn", 1500, 1) * 5);
  });

  it("期待挙動:安定装置と照準器は装備品から要素へ写る(M60A3 は熱線映像、T-72 は能動式の赤外線)", () => {
    const a3 = toes["us80-tank-bn-m60a3"]!.elements.find((e) => e.name === "戦車中隊")!;
    expect(a3.sight).toBe("thermal");
    expect(a3.stabilized).toBeGreaterThan(0.5);
    const t72 = toes["su80-tank-bn-t72"]!.elements.find((e) => e.name === "戦車中隊")!;
    expect(t72.sight).toBe("activeIr");
  });
});
