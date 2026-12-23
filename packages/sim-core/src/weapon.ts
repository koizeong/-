import { z } from "zod";
import { parseWith, type ParseResult } from "./rulepack.js";

/** 射程帯。maxRangeM までの距離で power を発揮する(近い帯から順に並べる) */
export const RangeBandSchema = z.object({
  maxRangeM: z.number().positive(),
  /** 1分あたりの火力(損害ポイント) */
  power: z.number().min(0),
  /**
   * この距離帯での装甲の貫通力(mm、均質圧延鋼板)。書くと、装甲の厚さ(編制表の armorMm)を持つ目標への効き目が
   * 貫通力 ÷ 装甲 で決まる(ルールパックの combat.penetration)。省略すると、これまでどおり effectiveness.armored だけ
   */
  penetrationMm: z.number().positive().optional(),
  /** この距離帯での隊形の密度・縦の深さの効き(省略は武器の densityEffect・depthEffect)。大砲の近い帯=ぶどう弾、遠い帯=実体弾 */
  densityEffect: z.number().min(0).max(1).optional(),
  depthEffect: z.number().min(0).max(1).optional(),
  /** この距離帯での士気への打撃の倍率(省略は1)。マスケットの近い距離の斉射は、死傷よりも士気を大きく削る */
  moraleEffect: z.number().min(0).optional(),
});

export const WeaponSchema = z
  .object({
    name: z.string().min(1),
    bands: z.array(RangeBandSchema).min(1),
    /**
     * 目標への効果倍率。非装甲(soft)と装甲(armored)の2つを持ち、
     * 実際の効果は目標の装甲化率で按分する
     */
    effectiveness: z.object({ soft: z.number().min(0), armored: z.number().min(0) }),
    /** 成形炸薬(HEAT)の弾頭。装甲の厚さに目標の armorMm.heatMultiplier を掛けて比べる(対戦車誘導弾・RPG など) */
    heat: z.boolean().optional(),
    /** 航空機の爆弾(航空司令部の攻撃で、落とし方=急降下爆撃・戦闘機の降下爆撃・水平爆撃の倍率がかかる。ルールパックの airOps.effects.delivery) */
    airBomb: z.boolean().optional(),
    /** 間接射撃(砲兵など)。直接射撃の戦闘解決では撃たない */
    indirect: z.boolean(),
    /** 撃っている間の弾薬消費(トン/分、1門・1挺あたり) */
    ammoPerMin: z.number().min(0),
    /** 間接射撃の武器の基数(1門あたりの携行の発数)。省略はルールパックの supply.shells.basicLoadRounds */
    basicLoadRounds: z.number().positive().optional(),
    /** 制圧のしやすさ(殺傷力に対する、制圧への効きの倍率。省略は1)。機関銃・砲兵は大きく、戦車砲は小さい */
    suppression: z.number().min(0).default(1),
    /** 対空の力(航空機に対して。省略は0)。対空砲を持つ部隊のまわりで空襲すると、機を失い効果が下がる */
    antiAir: z.number().min(0).default(0),
    /** 対空の届く半径(m)。省略はルールパックの antiAir.radiusClasses で1門あたりの対空の力から決める */
    antiAirRadiusM: z.number().positive().optional(),
    /**
     * 狙える高さの帯(CW3、docs/research/cold-war.md の3.3。省略は both)。low=機関砲・携帯式の誘導弾(低く飛ぶヘリコプターに強く、高い所に届かない)、
     * high=ホーク・SA-6 のような高い所向けの誘導弾(低く飛ぶヘリコプターを捉えにくい)。倍率はルールパックの antiAir.altitude
     */
    antiAirAltitude: z.enum(["low", "high", "both"]).optional(),
    /** 対電波放射源の誘導弾(AIR3):これを積んだ航空隊は SEAD の任務に出られる(airGroups.sead) */
    antiRadiation: z.boolean().optional(),
    /**
     * 陣地に強い(0〜1。省略は0)。この武器の火力については、目標の陣地の守り(受ける損害の陣地の倍率)をこの割合だけ打ち消す。
     * 火炎放射器、突撃砲・歩兵砲の直接照準の榴弾(トーチカ・機関銃座を潰す)
     */
    entrenchmentPierce: z.number().min(0).max(1).default(0),
    /** 曲射(省略は false)。直接射撃だが、間の部隊にさえぎられない(擲弾筒・迫撃砲など、弧を描いて届く) */
    arcing: z.boolean().default(false),
    /**
     * 目標の隊形の密度の効き(0〜1。省略は0)。目標の姿勢の density(横隊=1)が大きいほど、この割合だけ損害が増える
     * (ぶどう弾・榴弾は密集した方陣・縦隊にばらまくほど当たる。狙って撃つ小銃は効きが小さい)
     */
    densityEffect: z.number().min(0).max(1).default(0),
    /** 目標の隊形の縦の深さの効き(0〜1。省略は0)。実体弾は列を貫いて跳ね、縦に深い縦隊ほど多く倒す(目標の姿勢の depth) */
    depthEffect: z.number().min(0).max(1).default(0),
    /** 撃ったときの硝煙の出かた(0〜。省略は0=無煙火薬)。ルールパックの combat.smoke があるときだけ効く(マスケット1・大砲2ほど) */
    smoke: z.number().min(0).default(0),
    /** 斉射で撃つ(省略は false)。ルールパックの combat.volley があるときだけ効く:最初の斉射と、練度ごとの撃ち始める距離(マスケット) */
    volley: z.boolean().optional(),
    /**
     * 魚雷(省略は false)。艦艇の戦隊にだけ撃ち、撃てるのはルールパックの naval.torpedoSalvoMinutes の間だけ(撃ち尽くすと戦いの中では積み直せない)
     */
    torpedo: z.boolean().optional(),
    /**
     * 誘導弾(対戦車誘導弾など。冷戦、docs/research/cold-war.md の3.1)。ルールパックの combat.guided があるときだけ効く。
     * guidance:誘導の方式(mclos=手動指令、saclos=半自動指令。ルールパックの guided.guidance の名前)、minRangeM:これより近いと撃てない(誘導の効く前)、
     * speedMps:平均の速さ(飛ぶ時間 = 距離 ÷ これ)。距離による当たりの落ち方は帯の power で書く(遠くでもあまり落ちない)。撃てるのは止まっているときだけ
     */
    guided: z.object({ guidance: z.string().min(1), minRangeM: z.number().min(0).default(0), speedMps: z.number().positive() }).optional(),
    /**
     * 艦砲の砲戦(1隻ずつの艦どうし。ルールパックの naval.gunnery があるときだけ使う)。rofPerMin:1門の1分あたりの発射の数(斉射の間隔からの実際の数)、
     * shellKg:徹甲弾の重さ、beltPenetration・deckPenetration:距離(m)ごとの舷側(垂直)・甲板(水平)の装甲を抜ける厚さ(mm。間は直線で補う)
     */
    /**
     * 走る魚雷(1隻ずつの艦の発射管。ルールパックの naval.torpedoes があるときだけ使う)。speedMpm:雷速(m/分)、rangeM:その雷速での射程、
     * warheadKg:炸薬の重さ、reliability:当たって爆発する割合(不発・深度の不具合)
     */
    /**
     * 航空機の爆弾・魚雷(1機1発)。1隻ずつの艦を攻撃するときに、ルールパックの airGroups.ordnance で命中を数える。
     * kg:重さ(魚雷は炸薬)、deckPenetrationMm:爆弾が抜ける甲板の厚さ、reliability:魚雷の当たって爆発する割合、accuracy:命中の倍率
     */
    airOrdnance: z
      .object({
        kind: z.enum(["bomb", "torpedo"]),
        kg: z.number().positive(),
        deckPenetrationMm: z.number().min(0).default(0),
        reliability: z.number().min(0).max(1).default(1),
        /** 命中の確率の倍率(急降下爆撃・雷撃は1、水平爆撃は小さい) */
        accuracy: z.number().min(0).default(1),
        /** 魚雷の雷速(ノット)。ルールパックの airGroups.ordnance.torpedoSpeed で命中に効く(遅い魚雷は艦にかわされる) */
        speedKn: z.number().positive().optional(),
        /** 投下できる速さの上限(ノット。実際に寄る速さ)。airGroups.ordnance.torpedoRelease で対空砲火に撃たれる時間に効く(遅く低く寄る間に撃たれる) */
        releaseKn: z.number().positive().optional(),
      })
      .optional(),
    /**
     * 対艦誘導弾(1隻ずつの艦の発射機・航空機。ルールパックの naval.missiles があるときだけ使う。CW6、docs/research/cold-war.md の12)。
     * rangeM:射程、speedMps:飛ぶ速さ(m/秒)、warheadKg:弾頭の重さ、penMm:抜ける装甲の厚さ、seekerRangeM:終末の探知の距離(狙った点の近くで目標を探す)、
     * seaSkimming:海面すれすれに飛ぶ(艦の電探に映るのが遅く、遠くの対空誘導弾に撃たれにくい)、reliability:飛んで探知まで働く割合
     */
    missile: z
      .object({
        rangeM: z.number().positive(),
        speedMps: z.number().positive(),
        warheadKg: z.number().positive(),
        penMm: z.number().min(0).default(0),
        seekerRangeM: z.number().positive(),
        seaSkimming: z.boolean().default(false),
        reliability: z.number().min(0).max(1).default(1),
      })
      .optional(),
    /**
     * 空対空の誘導弾(BVR2。docs/research/bvr.md。ルールパックの airGroups.aam があるときだけ使う)。航空隊の編制表の要素の武器の数=1機あたりの数。
     * rangeM:最大射程、minRangeM:最短射程、speedMps:飛ぶ速さ(着くまでの時間)、guidance:semiActive=撃った機が当たるまで電探で照らし続ける・
     * active=終末は自ら電波を出す(撃ちっ放し)・ir=赤外線、pk:開発の試験の当たる見込み(1発で1機を落とす)、reliability:働く割合
     */
    aam: z
      .object({
        rangeM: z.number().positive(),
        minRangeM: z.number().min(0).default(0),
        speedMps: z.number().positive(),
        guidance: z.enum(["semiActive", "active", "ir"]),
        pk: z.number().min(0).max(1),
        reliability: z.number().min(0).max(1).default(1),
      })
      .optional(),
    torpedoRun: z
      .object({
        speedMpm: z.number().positive(),
        rangeM: z.number().positive(),
        warheadKg: z.number().positive(),
        reliability: z.number().min(0).max(1).default(1),
        /** 雷跡の見えやすさ(1=ふつう。酸素魚雷の九三式は雷跡がほとんど見えず小さい。naval.torpedoes.evasion の見つける距離にかける) */
        wakeVisibility: z.number().min(0).default(1),
      })
      .optional(),
    naval: z
      .object({
        rofPerMin: z.number().positive(),
        shellKg: z.number().positive(),
        beltPenetration: z.array(z.object({ rangeM: z.number().min(0), mm: z.number().min(0) })).min(1),
        deckPenetration: z.array(z.object({ rangeM: z.number().min(0), mm: z.number().min(0) })).min(1),
      })
      .optional(),
  })
  .superRefine((w, ctx) => {
    for (let i = 1; i < w.bands.length; i++) {
      if (w.bands[i]!.maxRangeM <= w.bands[i - 1]!.maxRangeM) {
        ctx.addIssue({ code: "custom", path: ["bands", i], message: "射程帯は近い順に、maxRangeM が増えるように並べてください" });
      }
    }
  });

/** 装甲の厚さ(mm、傾斜を含めた実質の厚さ)。編制表の要素の armorMm と同じ形 */
export const ArmorMmSchema = z.object({
  front: z.number().positive(),
  side: z.number().positive(),
  rear: z.number().positive().optional(),
  turretFront: z.number().positive().optional(),
  turretSide: z.number().positive().optional(),
  /**
   * 成形炸薬(武器の heat)に対する装甲の厚さの倍率(省略は1)。複合装甲・空間装甲は、運動エネルギー弾より成形炸薬に
   * ずっと強い(M1 の初期型は 約350mm 対 約700mm の見積もり。docs/research/cold-war.md)
   */
  heatMultiplier: z.number().positive().optional(),
});

/** 装備品の種類(表示・一覧の並べ方に使う。ルールには効かない) */
export const EQUIPMENT_CATEGORIES = [
  "rifle",
  "smg",
  "lmg",
  "hmg",
  "mortar",
  "at_rifle",
  "at_launcher",
  "flamethrower",
  "infantry_gun",
  "at_gun",
  "field_gun",
  "howitzer",
  "heavy_artillery",
  "rocket_artillery",
  "aa_gun",
  "tank",
  "assault_gun",
  "tank_destroyer",
  "spg",
  "armored_car",
  "halftrack",
  "apc",
  "ifv",
  "atgm",
  "sam",
  "truck",
  "prime_mover",
  "warship",
  "carrier",
  "aircraft",
  "other",
] as const;

/**
 * 装備品(小銃・機関銃・砲・戦車など1つ1つの品目)。編制表の要素は「人員と装備品の数」で書け、
 * 撃つ武器・耐久・装甲は装備品から出す(toe.ts の resolveElement)。
 * weapons:1つあたりに載せている武器(戦車なら主砲1・機関銃2)。hitPoints:車両そのものの耐久(人員の耐久は別に数える)。
 * crew:操作に要る人数(表示用。要素の人員に含めて書く)。armored:撃ち合いで装甲の部分として扱う(戦車・突撃砲など。
 * 半装軌車・装甲車のような薄い装甲の輸送車両は false にして、乗る歩兵と同じ扱い)
 */
export const EquipmentSchema = z.object({
  name: z.string().min(1),
  /** 短い名前(線図の箱など狭い所の表示用。省略は name) */
  short: z.string().optional(),
  /** 国(表示用。de・us・su・uk・jp など) */
  nation: z.string().optional(),
  /** 使われた年(表示・一覧の時代の絞り込み用) */
  years: z.object({ from: z.number().int(), to: z.number().int().optional() }).optional(),
  category: z.enum(EQUIPMENT_CATEGORIES),
  weapons: z.array(z.object({ weapon: z.string().min(1), count: z.number().int().positive() })).default([]),
  crew: z.number().int().min(0).default(0),
  hitPoints: z.number().min(0).default(0),
  armored: z.boolean().default(false),
  armorMm: ArmorMmSchema.optional(),
  /** 砲の安定装置(0〜1。省略は0):動きながらの射撃の火力の落ち方を、この割合だけ打ち消す(冷戦の主力戦車。docs/research/cold-war.md の3.2) */
  stabilized: z.number().min(0).max(1).optional(),
  /** 暗視・熱線映像の照準器(ルールパックの detection.sights の名前。thermal=熱線映像、activeIr=能動式の赤外線。省略はなし) */
  sight: z.string().min(1).optional(),
  /** 諸元(表示用。重量 t・速度 km/h・口径 mm など、自由な名前と値) */
  specs: z.record(z.string(), z.union([z.string(), z.number()])).default({}),
  description: z.string().optional(),
});

export const WeaponPackSchema = z.object({
  id: z.string().min(1),
  notes: z.string().optional(),
  weapons: z.record(z.string(), WeaponSchema),
  /** 装備品の一覧(編制表の要素を人員・装備品の数で書くときに使う) */
  equipment: z.record(z.string(), EquipmentSchema).optional(),
  /** 人員1人あたりの耐久(装備品で書いた要素の耐久 = 人員 × これ + 車両の耐久)。後ろのパックの値が勝つ */
  personnelHitPoints: z.number().positive().optional(),
});

export type Weapon = z.infer<typeof WeaponSchema>;
export type WeaponPack = z.infer<typeof WeaponPackSchema>;
export type Equipment = z.infer<typeof EquipmentSchema>;

/** 装備品の一覧(重ねた武器パックのもの)。personnelHitPoints は人員1人あたりの耐久 */
export interface EquipmentCatalog {
  items: Record<string, Equipment>;
  personnelHitPoints: number;
}

/** 人員1人あたりの耐久の既定(汎用の小銃中隊 約190人 ≒ 耐久100 に合わせた値。武器パックの personnelHitPoints で変えられる) */
export const DEFAULT_PERSONNEL_HIT_POINTS = 0.5;

/** 武器パックを重ねて、装備品の一覧を作る(後ろのパックが勝つ) */
export function equipmentCatalog(packs: readonly WeaponPack[]): EquipmentCatalog {
  const items: Record<string, Equipment> = {};
  let personnelHitPoints = DEFAULT_PERSONNEL_HIT_POINTS;
  for (const p of packs) {
    Object.assign(items, p.equipment ?? {});
    if (p.personnelHitPoints !== undefined) personnelHitPoints = p.personnelHitPoints;
  }
  return { items, personnelHitPoints };
}

export function parseWeaponPack(input: unknown): ParseResult<WeaponPack> {
  return parseWith(WeaponPackSchema, input);
}

/** 距離 d での貫通力(mm。書かれていない・射程外なら undefined) */
export function weaponPenetrationAt(w: Weapon, d: number): number | undefined {
  for (const b of w.bands) if (d <= b.maxRangeM) return b.penetrationMm;
  return undefined;
}

/** 距離 d での火力(射程外なら0) */
/** 距離 d で使う距離帯(届かなければ undefined) */
export function weaponBandAt(w: Weapon, d: number): Weapon["bands"][number] | undefined {
  return w.bands.find((b) => d <= b.maxRangeM);
}

export function weaponPowerAt(w: Weapon, d: number): number {
  if (w.guided && d < w.guided.minRangeM) return 0;
  for (const b of w.bands) if (d <= b.maxRangeM) return b.power;
  return 0;
}

export function weaponMaxRange(w: Weapon): number {
  return w.bands[w.bands.length - 1]!.maxRangeM;
}
