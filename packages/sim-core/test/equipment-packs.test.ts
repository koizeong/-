import { describe, expect, it } from "vitest";
import { checkToe, toeFire, toeHitPoints, weaponPenetrationAt, type Toe } from "../src/index.js";
import { loadPacks } from "./helpers.js";

/**
 * 国ごとの装備品パック(実数の編制表)が、汎用の編制表と強さの桁がそろっているかを確かめる(docs/research/equipment-calibration.md)。
 * 実数の部隊は汎用の抽象の部隊より人員が多いことがあるので、幅は広め(半分〜3倍)
 */
const packs = loadPacks();
const weapons = { id: "*", weapons: Object.assign({}, ...Object.values(packs.weapons).map((w) => w.weapons)) };
const branches = { id: "*", branches: Object.assign({}, ...Object.values(packs.branches).map((b) => b.branches)) };
const toes: Record<string, Toe> = Object.assign({}, ...Object.values(packs.toes).map((t) => t.toes));
const fire = (id: string, d: number, armored = 0, indirect = false) => toeFire(toes[id]!, weapons, d, armored, indirect).firepower;

/** [国の編制表, 比べる汎用の編制表, 比べる量] */
const PAIRS: [string, string, "soft300" | "armored500" | "indirect"][] = [
  ["de-ir-1939", "infantry_regiment", "soft300"],
  ["de-gr-1944", "infantry_regiment", "soft300"],
  ["de-vgr-1944", "infantry_regiment", "soft300"],
  ["de-ir-1918", "infantry_regiment", "soft300"],
  ["de-panther-abt-1944", "tank_battalion", "armored500"],
  ["de-pz4-abt-1944", "tank_battalion", "armored500"],
  ["de-pz-abt-1940", "tank_battalion", "armored500"],
  ["de-stug-brigade-1944", "tank_destroyer_battalion", "armored500"],
  ["de-jgpz-abt-1944", "tank_destroyer_battalion", "armored500"],
  ["de-pzgr-bn-1944", "mechanized_infantry_battalion", "soft300"],
  ["de-art-abt-lefh18", "artillery_battalion", "indirect"],
  ["de-art-abt-sfh18", "artillery_battalion", "indirect"],
  ["us-ir-1944", "infantry_regiment", "soft300"],
  ["us-ir-1918", "infantry_regiment", "soft300"],
  ["us-tank-bn-1944", "tank_battalion", "armored500"],
  ["us-tank-bn-1945", "tank_battalion", "armored500"],
  ["us-tank-bn-1950-m26", "tank_battalion", "armored500"],
  ["us-tank-bn-1950-e8", "tank_battalion", "armored500"],
  ["us-td-bn-m10", "tank_destroyer_battalion", "armored500"],
  ["us-td-bn-m18", "tank_destroyer_battalion", "armored500"],
  ["us-td-bn-m36", "tank_destroyer_battalion", "armored500"],
  ["us-armd-inf-bn-1944", "mechanized_infantry_battalion", "soft300"],
  ["us-fa-bn-105", "artillery_battalion", "indirect"],
  ["us-fa-bn-155", "artillery_battalion", "indirect"],
  ["su-rifle-regt-1942", "infantry_regiment", "soft300"],
  ["su-rifle-regt-1944", "infantry_regiment", "soft300"],
  ["su-tank-bde-1942", "armor_combat_command", "armored500"],
  ["su-tank-bde-1944", "armor_combat_command", "armored500"],
  ["su-heavy-tank-regt-1944", "tank_battalion", "armored500"],
  ["su-sp-regt-su76", "tank_destroyer_battalion", "armored500"],
  ["su-sp-regt-su85", "tank_destroyer_battalion", "armored500"],
  ["su-art-bn-zis3", "artillery_battalion", "indirect"],
  ["su-art-bn-m30", "artillery_battalion", "indirect"],
  ["uk-inf-bn-1944", "infantry_battalion", "soft300"],
  ["uk-inf-bde-1944", "infantry_regiment", "soft300"],
  ["uk-inf-bn-1941", "infantry_battalion", "soft300"],
  ["uk-armd-regt-1944", "tank_battalion", "armored500"],
  ["uk-churchill-regt-1944", "tank_battalion", "armored500"],
  ["uk-matilda-bn-1941", "tank_battalion", "armored500"],
  ["uk-atk-regt-1944", "tank_destroyer_battalion", "armored500"],
  ["uk-field-regt-25pdr", "artillery_battalion", "indirect"],
  ["jp-inf-regt-1941", "infantry_regiment", "soft300"],
  ["jp-inf-regt-1944", "infantry_regiment", "soft300"],
  ["jp-tank-regt-1941", "tank_battalion", "armored500"],
  ["jp-tank-regt-1944", "tank_battalion", "armored500"],
  ["us-pir-1944", "airborne_regiment", "soft300"],
  ["us-armd-team-1944", "armored_task_force", "armored500"],
  ["us-cc-1944", "armor_combat_command", "armored500"],
  ["de-pz-regt-1944", "panzer_regiment", "armored500"],
  ["de-pz-lehr-130-1944", "panzer_regiment", "armored500"],
  ["de-pzgr-regt-1944", "panzergrenadier_regiment", "soft300"],
  ["de-pzgr-regt-1944-spw", "panzergrenadier_regiment", "soft300"],
  ["de-fjr-1944", "volksgrenadier_regiment", "soft300"],
  ["de-ir-1942", "infantry_regiment", "soft300"],
  ["de-pz-abt-1942", "tank_battalion", "armored500"],
  ["de-tiger-abt-1942", "tank_battalion", "armored500"],
  ["de-tiger-abt-1943", "tank_battalion", "armored500"],
  ["de-stug-abt-1942", "tank_destroyer_battalion", "armored500"],
  ["su-rifle-regt-1941", "infantry_regiment", "soft300"],
  ["us-ir-1942", "infantry_regiment", "soft300"],
  ["us-tank-bn-1942-lee", "tank_battalion", "armored500"],
  ["uk-armd-regt-1942", "tank_battalion", "armored500"],
  ["uk-valentine-bn-1942", "tank_battalion", "armored500"],
  ["us-ir-1950", "infantry_regiment", "soft300"],
  ["uk-inf-bn-1918", "infantry_battalion", "soft300"],
  ["uk-mg-bn-1918", "infantry_battalion", "soft300"],
  ["kp-inf-regt-1950", "infantry_regiment", "soft300"],
  ["kp-tank-regt-1950", "tank_battalion", "armored500"],
  ["cn-inf-regt-1950", "infantry_regiment", "soft300"],
  ["jp-tank-regt-1945", "tank_battalion", "armored500"],
  ["uk-inf-bde-1918", "infantry_regiment", "soft300"],
  ["uk-armd-regt-1950", "tank_battalion", "armored500"],
  ["fr-ir-1940", "infantry_regiment", "soft300"],
  ["fr-ir-1918", "infantry_regiment", "soft300"],
  ["fr-s35-sqn-grp-1940", "tank_battalion", "armored500"],
  ["it-ir-1940", "infantry_regiment", "soft300"],
  ["it-m13-bn-1941", "tank_battalion", "armored500"],
  ["de-art-abt-1918", "artillery_battalion", "indirect"],
  // 汎用の編成で仮置きしていた部隊の置き換え(docs/research/equipment-*.md)
  ["us-gir-1944", "glider_infantry_regiment", "soft300"],
  ["us-cav-recon-sqdn-1944", "recon_squadron", "soft300"],
  ["us-pfab-1944", "artillery_battalion", "indirect"],
  ["us-ab-divarty-1944", "artillery_group", "indirect"],
  ["us-divarty-1944", "artillery_group", "indirect"],
  ["us-armd-divarty-1944", "artillery_group", "indirect"],
  ["us-ab-aaat-bn-1944", "antitank_battalion", "armored500"],
  ["usmc-regt-1950", "amphibious_infantry_regiment", "soft300"],
  ["usmc-bn-1950", "amphibious_infantry_battalion", "soft300"],
  ["usmc-art-regt-1950", "artillery_group", "indirect"],
  ["jp-mtn-art-bn-1941", "artillery_battalion", "indirect"],
  ["jp-field-art-bn-1941", "artillery_battalion", "indirect"],
  ["jp-how-bn-105", "artillery_battalion", "indirect"],
  ["jp-how-bn-150", "artillery_battalion", "indirect"],
  ["de-art-regt-1944", "artillery_group", "indirect"],
  ["de-pz-art-regt-1942", "artillery_group", "indirect"],
  ["de-gr-bn-1944", "infantry_battalion", "soft300"],
  ["de-vgr-bn-1944", "volksgrenadier_battalion", "soft300"],
  ["de-pz-aa-1944", "recon_squadron", "soft300"],
  ["de-aa-1942", "recon_squadron", "soft300"],
  ["de-pz-regt-1942", "panzer_regiment", "armored500"],
  ["de-schuetzen-regt-1942", "panzergrenadier_regiment", "soft300"],
  ["de-ferdinand-abt-1943", "tank_destroyer_battalion", "armored500"],
  ["de-pak-abt-1944", "antitank_battalion", "armored500"],
  ["uk-para-bn-1944", "airborne_battalion", "soft300"],
  ["uk-para-bde-1944", "airborne_regiment", "soft300"],
  ["uk-airlanding-bde-1944", "glider_infantry_regiment", "soft300"],
  ["uk-ab-lt-regt-1944", "artillery_battalion", "indirect"],
  ["uk-guards-group-1944", "armor_combat_command", "armored500"],
  ["uk-ac-regt-1944", "recon_squadron", "soft300"],
  ["uk-divarty-25pdr", "artillery_group", "indirect"],
  ["uk-inf-bde-1942", "infantry_regiment", "soft300"],
  ["uk-motor-bde-1942", "infantry_regiment", "soft300"],
  ["it-art-grp-75", "artillery_battalion", "indirect"],
  ["it-art-regt-1942", "artillery_group", "indirect"],
  ["su-art-regt-1943", "artillery_group", "indirect"],
  ["su-atk-regt-1943", "antitank_battalion", "armored500"],
  ["kp-art-bn-1950", "artillery_battalion", "indirect"],
  ["rok-inf-regt-1950", "infantry_regiment", "soft300"],
  ["tr-bde-1950", "infantry_regiment", "soft300"],
  ["kmc-bn-1950", "amphibious_infantry_battalion", "soft300"],
];
/**
 * 汎用の型より大きな部隊を写した編制表(ガザラの英の機甲旅団・陸軍戦車旅団は、汎用の戦闘団・任務部隊の型で置いていた)と、軽い山砲の大隊。
 * 幅を広く取る:[国の編制表, 汎用, 量, 下限, 上限]
 */
const WIDE: [string, string, (typeof PAIRS)[number][2], number, number][] = [
  ["uk-armd-bde-1942", "armor_combat_command", "armored500", 1.5, 6],
  ["uk-army-tank-bde-1942", "armored_task_force", "armored500", 3, 15],
  ["de-geb-art-abt-1941", "artillery_battalion", "indirect", 0.3, 1],
];
const measure = (id: string, m: (typeof PAIRS)[number][2]) => (m === "soft300" ? fire(id, 300) : m === "armored500" ? fire(id, 500, 1) : fire(id, 5000, 0, true));

describe("国ごとの装備品パック", () => {
  it("どの編制表も参照が切れていない(装備品から出した武器・兵科)", () => {
    for (const id of Object.keys(toes).filter((k) => /^(de|us|usmc|su|uk|jp|kp|cn|fr|it|rok|tr|kmc)-/.test(k))) {
      const errors = checkToe(toes[id]!, weapons, branches).filter((x) => x.level === "error");
      expect(errors, id).toEqual([]);
    }
  });

  it.each(PAIRS)("%s の強さは汎用の %s の半分〜3倍(%s)", (id, generic, m) => {
    const r = measure(id, m) / measure(generic, m);
    expect(r).toBeGreaterThan(0.5);
    expect(r).toBeLessThan(3);
    const hp = toeHitPoints(toes[id]!) / toeHitPoints(toes[generic]!);
    expect(hp).toBeGreaterThan(0.4);
    expect(hp).toBeLessThan(3);
  });

  it.each(WIDE)("%s の強さは汎用の %s に比べて決まった幅(%s・%s〜%s 倍)", (id, generic, m, lo, hi) => {
    const r = measure(id, m) / measure(generic, m);
    expect(r).toBeGreaterThan(lo);
    expect(r).toBeLessThan(hi);
  });

  it("期待挙動:パンターは IV号 H型より正面の装甲が厚く、対装甲の火力も同じかそれ以上", () => {
    const panther = toes["de-panther-abt-1944"]!.elements.find((e) => e.armored)!;
    const pz4 = toes["de-pz4-abt-1944"]!.elements.find((e) => e.armored)!;
    expect(panther.armorMm!.front).toBeGreaterThan(pz4.armorMm!.front);
    expect(fire("de-panther-abt-1944", 1000, 1)).toBeGreaterThanOrEqual(fire("de-pz4-abt-1944", 1000, 1));
  });

  it("期待挙動:1944年の擲弾兵連隊は、1939年の歩兵連隊より人員が少ないが、近くの対装甲の火力(パンツァーファウスト・シュレック)は強い", () => {
    expect(toeHitPoints(toes["de-gr-1944"]!)).toBeLessThan(toeHitPoints(toes["de-ir-1939"]!));
    expect(fire("de-gr-1944", 50, 1)).toBeGreaterThan(fire("de-ir-1939", 50, 1));
  });

  it("期待挙動:朝鮮の M26 は 1944年の M4 より正面の装甲が厚く、1000m の対装甲の火力も強い", () => {
    const m26 = toes["us-tank-bn-1950-m26"]!.elements.find((e) => e.armored)!;
    const m4 = toes["us-tank-bn-1944"]!.elements.find((e) => e.armored)!;
    expect(m26.armorMm!.front).toBeGreaterThan(m4.armorMm!.front);
    expect(fire("us-tank-bn-1950-m26", 1000, 1)).toBeGreaterThan(fire("us-tank-bn-1944", 1000, 1));
  });

  it("期待挙動:M18 の大隊は M36 の大隊より対装甲の火力が弱く、装甲も薄い", () => {
    expect(fire("us-td-bn-m18", 1000, 1)).toBeLessThan(fire("us-td-bn-m36", 1000, 1));
    const m18 = toes["us-td-bn-m18"]!.elements.find((e) => e.armored)!;
    const m36 = toes["us-td-bn-m36"]!.elements.find((e) => e.armored)!;
    expect(m18.armorMm!.front).toBeLessThan(m36.armorMm!.front);
  });

  it("期待挙動:1944年の米歩兵連隊はバズーカと57mm で、1918年の連隊より近くの対装甲の火力がずっと強い", () => {
    expect(fire("us-ir-1944", 50, 1)).toBeGreaterThan(fire("us-ir-1918", 50, 1) * 3);
  });

  it("期待挙動:1944年の狙撃兵連隊は短機関銃が多く、100m では1942年の連隊より強いが 300m では弱い", () => {
    expect(fire("su-rifle-regt-1944", 100)).toBeGreaterThan(fire("su-rifle-regt-1942", 100));
    expect(fire("su-rifle-regt-1944", 300)).toBeLessThan(fire("su-rifle-regt-1942", 300));
  });

  it("期待挙動:T-34-85 の旅団は1942年の T-34 の旅団より 1000m の対装甲の火力が強い", () => {
    expect(fire("su-tank-bde-1944", 1000, 1)).toBeGreaterThan(fire("su-tank-bde-1942", 1000, 1));
  });

  it("期待挙動:チャーチル VII はクロムウェルより正面が厚く、ファイアフライのいる機甲連隊は 1000m の対装甲の火力が強い", () => {
    const churchill = toes["uk-churchill-regt-1944"]!.elements.find((e) => e.name.includes("チャーチル"))!;
    const cromwell = toes["uk-armd-regt-1944"]!.elements.find((e) => e.name.includes("クロムウェル"))!;
    expect(churchill.armorMm!.front).toBeGreaterThan(cromwell.armorMm!.front);
    expect(fire("uk-armd-regt-1944", 1000, 1)).toBeGreaterThan(fire("uk-churchill-regt-1944", 1000, 1));
  });

  it("期待挙動:新砲塔チハの 47mm は九七式中戦車の短砲身 57mm より 500m でよく貫く。独立速射砲大隊(牽引の47mm 18門)は自走の戦車駆逐大隊よりずっと弱い", () => {
    expect(weaponPenetrationAt(weapons.weapons["jp-type1-tank47"]!, 500)!).toBeGreaterThan(weaponPenetrationAt(weapons.weapons["jp-type97-57"]!, 500)!);
    expect(fire("jp-at-bn-1944", 500, 1)).toBeLessThan(fire("tank_destroyer_battalion", 500, 1) * 0.5);
  });

  it("期待挙動:日本の歩兵連隊(1941)は擲弾筒・軽機が多く、150m の火力は汎用の歩兵連隊より強い", () => {
    expect(fire("jp-inf-regt-1941", 150)).toBeGreaterThan(fire("infantry_regiment", 150));
  });

  it("期待挙動:1943年のティーガー大隊は1942年の III号・IV号の戦車大隊より正面が厚く、1000m の対装甲の火力も強い。T-26 の大隊は1942年の独の戦車大隊より装甲が薄い", () => {
    const tiger = toes["de-tiger-abt-1943"]!.elements.find((e) => e.armored)!;
    const pz = toes["de-pz-abt-1942"]!.elements.find((e) => e.armored)!;
    expect(tiger.armorMm!.front).toBeGreaterThan(pz.armorMm!.front);
    expect(fire("de-tiger-abt-1943", 1000, 1)).toBeGreaterThan(fire("de-pz-abt-1942", 1000, 1));
    const t26 = toes["su-lt-tank-bn-1941"]!.elements.find((e) => e.armored)!;
    expect(t26.armorMm!.front).toBeLessThan(pz.armorMm!.front);
    // 軽戦車31両の大隊は、汎用の(中戦車の)戦車大隊の半分に届かない(強さの幅のテストからは外した)
    expect(fire("su-lt-tank-bn-1941", 500, 1)).toBeLessThan(fire("tank_battalion", 500, 1) * 0.5);
  });

  it("期待挙動:1944年の米歩兵連隊(57mm・バズーカ)は1942年の連隊(37mm)より近くの対装甲の火力が強い。M3 リーは M4 より正面が薄い", () => {
    expect(fire("us-ir-1944", 100, 1)).toBeGreaterThan(fire("us-ir-1942", 100, 1));
    const lee = toes["us-tank-bn-1942-lee"]!.elements.find((e) => e.armored)!;
    const m4 = toes["us-tank-bn-1944"]!.elements.find((e) => e.armored)!;
    expect(lee.armorMm!.front).toBeLessThan(m4.armorMm!.front);
  });

  it("期待挙動:朝鮮戦争の米歩兵連隊(3.5インチ・無反動砲・戦車中隊)は、志願軍の歩兵連隊より 300m の対装甲の火力がずっと強い。志願軍の連隊は近くの火力が主", () => {
    expect(fire("us-ir-1950", 300, 1)).toBeGreaterThan(fire("cn-inf-regt-1950", 300, 1) * 3);
    expect(fire("cn-inf-regt-1950", 100)).toBeGreaterThan(fire("cn-inf-regt-1950", 600) * 3);
  });

  it("期待挙動:B1 bis は S35 より装甲が厚い。センチュリオンの20ポンド砲は17ポンド砲より、チヌの 75mm はチハの 57mm より 1000m でよく貫く", () => {
    const b1 = toes["fr-b1-bn-1940"]!.elements.find((e) => e.armored)!;
    const s35 = toes["fr-s35-sqn-grp-1940"]!.elements.find((e) => e.armored)!;
    expect(b1.armorMm!.front).toBeGreaterThan(s35.armorMm!.front);
    expect(weaponPenetrationAt(weapons.weapons["uk-20pdr"]!, 1000)!).toBeGreaterThan(weaponPenetrationAt(weapons.weapons["uk-17pdr-tank"]!, 1000)!);
    // 75mm 野砲の砲兵大隊は弾が軽く、105mm の大隊(汎用)の半分ほど。B1 bis の大隊は車体の 75mm 榴弾砲を入れていないので弱めに出る(どちらも強さの幅のテストからは外した)
    expect(fire("fr-art-grp-75", 5000, 0, true)).toBeLessThan(fire("artillery_battalion", 5000, 0, true));
    expect(fire("fr-b1-bn-1940", 500, 1)).toBeGreaterThan(fire("tank_battalion", 500, 1) * 0.4);
    expect(weaponPenetrationAt(weapons.weapons["jp-type3-75"]!, 1000)!).toBeGreaterThan(weaponPenetrationAt(weapons.weapons["jp-type97-57"]!, 1000)!);
  });
});
