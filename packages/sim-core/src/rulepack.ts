import { SeaDamageSchema, SeaFireControlSchema } from "./sea/rules.js";
import { AirOpsRulesSchema } from "./airops/rules.js";
import { z } from "zod";
import { SubmarineRulesSchema } from "./sea/submarine.js";
import { EngineeringRulesSchema } from "./engineering-rules.js";

/**
 * 時代ルールパック。時代ごとに変わる数値はここに置き、コードに直書きしない。
 * 項目は機能を実装するたびに足していく。
 */
export const FacingRulesSchema = z
  .object({
    /** 正面とみなす半角(度)。攻撃方向と正面の差がこれ以下なら「前」 */
    frontHalfArcDeg: z.number().min(0).max(180),
    /** 背面とみなす半角(度)。真後ろからの差がこれ以下なら「背面」 */
    rearHalfArcDeg: z.number().min(0).max(180),
    /** 受ける損害への倍率 */
    damageMultiplier: z.object({
      front: z.number().positive(),
      flank: z.number().positive(),
      rear: z.number().positive(),
    }),
    /**
     * 装甲の目標(装甲の部分)が受ける損害への倍率(省略は damageMultiplier と同じ)。
     * 戦車は正面装甲が厚く側面・背後が薄いので、面による差が歩兵より大きい。
     * 装甲化率が中間の目標は、損害のうち装甲の部分に当たる割合で按分する
     */
    armoredDamageMultiplier: z
      .object({
        front: z.number().positive(),
        flank: z.number().positive(),
        rear: z.number().positive(),
      })
      .optional(),
  })
  .refine((f) => f.frontHalfArcDeg + f.rearHalfArcDeg <= 180, {
    message: "frontHalfArcDeg と rearHalfArcDeg の合計は180以下にしてください(正面と背面が重なります)",
  });

export const TerrainRulesSchema = z.object({
  name: z.string().min(1),
  /** この地形で築ける陣地レベルの基本上限 */
  entrenchmentCap: z.number().int(),
  /** 徒歩の移動速度への倍率。0なら徒歩では入れない */
  speedMultiplier: z.number().min(0),
  /** 車両(燃料を使う編成)の移動速度への倍率。0なら車両では入れない。省略は徒歩と同じ */
  vehicleSpeedMultiplier: z.number().min(0).optional(),
  /** 揚陸能力のある編成の移動速度への倍率(川・海を渡る)。省略は車両と同じ */
  amphibiousSpeedMultiplier: z.number().min(0).optional(),
  /** この地形を動いたときの疲れのたまり方の倍率(省略は1。高地・山腹は大きい) */
  moveFatigueMultiplier: z.number().positive().default(1),
  /** 艦船が入れる(海)。艦砲射撃は、この地形から一定距離以内に届く(省略は false) */
  navigable: z.boolean().default(false),
  /** 艦艇(編制表の naval)の移動速度への倍率。省略は navigable なら1・そうでなければ0(艦艇は入れない) */
  navalSpeedMultiplier: z.number().min(0).optional(),
  /** この地形にいる目標を探知できる距離への倍率(森林・町は小さい) */
  concealment: z.number().positive(),
  /**
   * 伏撃の掩蔽(撃つまで隠れる姿勢 revealOnFire の部隊に、姿勢の見つかりにくさにさらにかける倍率。省略は1)。
   * 森林・市街地は小さく(伏撃が決まる)、平地は1(伏撃は見破られる)。ユーザー判断
   */
  ambushCover: z.number().positive().default(1),
  /** 標高(m)。見通しの判定に使う */
  elevationM: z.number().default(0),
  /** 遮蔽物(樹木・建物)の高さ(m)。標高に足して見通しをさえぎる */
  obstacleHeightM: z.number().min(0).default(0),
  /** この地形にいる部隊が受ける損害の倍率(高地は小さい) */
  damageTakenMultiplier: z.number().positive().default(1),
  /** この地形にいる観測者の探知距離の倍率(高地は大きい) */
  observerVisionMultiplier: z.number().positive().default(1),
  /** 水の地形(川・大河・海)。ここを横切る道路の区間が橋になる */
  water: z.boolean().default(false),
  /** 戦車が擱座する危険の倍率(編制表の breakdown.ditchPerKm に掛ける。砲弾穴・塹壕は大きい。省略は1) */
  ditchRisk: z.number().min(0).default(1),
});

const StanceEffectsSchema = z.object({
  name: z.string().min(1),
  /** 陣地レベル上限への加減 */
  entrenchmentCapModifier: z.number().int(),
  /** 観測側として:探知距離への倍率 */
  visionMultiplier: z.number().positive(),
  /** 目標側として:探知される距離への倍率(小さいほど見つかりにくい) */
  signatureMultiplier: z.number().positive(),
  /** 観測側として:規模推定の誤差への倍率 */
  estimateErrorMultiplier: z.number().min(0),
  /** 与える損害への倍率 */
  firepowerMultiplier: z.number().min(0),
  /** 受ける損害への倍率 */
  damageTakenMultiplier: z.number().positive(),
  /**
   * 撃たれたときの士気の減り方の倍率(省略は1)。強襲(遮二無二の突撃)は損害を顧みずに押すので小さい:
   * 崩れるまでに多くの損害を払う
   */
  moraleDamageTakenMultiplier: z.number().positive().default(1),
  /** 弾薬消費への倍率 */
  ammoConsumptionMultiplier: z.number().min(0),
  /** 突破する側の力への倍率(省略は1) */
  breakthroughMultiplier: z.number().min(0).default(1),
  /** 突破する側として、自分の制圧・動揺で突破の力が下がらない(損害を無視して突っ込む。省略は false) */
  breakthroughIgnoresDamage: z.boolean().default(false),
  /** 疲労のたまり方への倍率(回復には効かない。省略は1) */
  fatigueMultiplier: z.number().min(0).default(1),
  /** この姿勢の間は移動しない(死守・伏撃。省略は false) */
  immobile: z.boolean().default(false),
  /** 士気が下がっても潰走しない(死守。省略は false) */
  neverRouts: z.boolean().default(false),
  /** 動揺(士気が morale.shakenBelow 未満)の間に受けた損害の、戦力ゲージへの振り分けの倍率(省略は1) */
  shakenStrengthWeightMultiplier: z.number().min(0).default(1),
  /** 士気が morale.routBelow 未満(潰走しない姿勢で踏みとどまっている)の間の、同じ倍率(省略は1) */
  brokenStrengthWeightMultiplier: z.number().min(0).default(1),
  /** 側面・背後から撃たれたときに、向きの倍率にさらにかける倍率(伏撃。省略は1) */
  flankRearDamageTakenMultiplier: z.number().positive().default(1),
  /**
   * 撃つ側の兵科ごとの、受ける損害の倍率(直接射撃。省略は1)。兵科どうしの相性:方陣は騎兵に強く、密集しているので砲兵・歩兵の射撃には脆い
   */
  damageTakenFromBranch: z.record(z.string(), z.number().positive()).default({}),
  /** 撃つと位置が露呈し、撃たずに1ターン過ごすまで signatureMultiplier が効かない(伏撃。省略は false) */
  revealOnFire: z.boolean().default(false),
  /** 隠れた状態から撃ち始めてから openingFireMinutes 分間の火力の倍率(伏撃の初撃。省略は1) */
  openingFireMultiplier: z.number().min(0).default(1),
  openingFireMinutes: z.number().min(0).default(0),
  /**
   * 撃ち始める距離(m。伏撃):隠れている間は、この距離の内に敵が入るまで撃たない(遠くから撃って居場所を明かさない)。
   * 撃たれたら(見つかったら)待たずに撃ち返す。省略は待たない
   */
  holdFireBeyondM: z.number().positive().optional(),
  /**
   * 偵察(斥候・航空偵察の写真)で見つかる見込みにかける倍率(伏撃:目で見つける距離は掩蔽で大きく縮むが、偵察で探られると
   * 確率で見つかる。省略は signatureMultiplier と同じ)
   */
  reconSignatureMultiplier: z.number().positive().optional(),
  /** 死守の姿勢(陣営の「死守の重み」に数え、壊滅すると陣営全体の士気が下がる。省略は false) */
  lastStand: z.boolean().default(false),
  /** 士気・疲労の回復の倍率(予備。省略は1) */
  moraleRecoveryMultiplier: z.number().min(0).default(1),
  fatigueRecoveryMultiplier: z.number().min(0).default(1),
  /** 反撃の好機に、counterattack の倍率にさらにかける倍率(予備。省略は1) */
  counterattackMultiplier: z.number().positive().default(1),
  /**
   * 反撃の好機を、前のターンに動いた敵だけでなく、このターンに動いている(前進してくる)敵にも認める(予備:ターンの途中で
   * 出てくる敵を迎え撃つ逆襲。省略は false)
   */
  counterattackVsAdvancing: z.boolean().default(false),
  /** この姿勢からほかの姿勢へは、切替の1ターンを待たずにすぐ移れる(予備:控えていた部隊はすぐ出られる。省略は false) */
  releaseImmediate: z.boolean().default(false),
  /** 正面幅への倍率(突撃隊形は狭く密集する。省略は1) */
  frontageMultiplier: z.number().positive().default(1),
  /**
   * 隊形の密度(横隊・ふつうの展開=1。省略は1)。撃つ武器の densityEffect の割合だけ、受ける損害に掛かる
   * (方陣・縦隊は大きく、散開した散兵は小さい)
   */
  density: z.number().positive().default(1),
  /** 隊形の縦の深さ(横隊=1。省略は1)。撃つ武器の depthEffect の割合だけ、受ける損害に掛かる(実体弾と縦隊) */
  depth: z.number().positive().default(1),
  /** 敵の阻止圏の中で近づくときの速さに、breakthrough.zoneSpeedMultiplier へさらにかける倍率(突撃隊形は勢いで押し込む。省略は1) */
  zoneSpeedMultiplier: z.number().positive().default(1),
  /** 向きの倍率を使わない(全周防御:どの方向から撃たれても正面と同じ。阻止の力も正面で数える。省略は false) */
  ignoresFacing: z.boolean().default(false),
  /** 包囲されたときに失う士気(encirclement.moraleLoss)への倍率(全周防御は小さい。省略は1) */
  encirclementMoraleMultiplier: z.number().min(0).default(1),
  /** 突撃する側として:士気の衝撃(combat.assault.shock)の勢いへの倍率(突撃縦隊・騎兵の突撃は大きい。省略は1) */
  shockMultiplier: z.number().positive().default(1),
  /** 突撃される側として:撃ってくる兵科ごとの落ち着きの倍率(方陣は騎兵の突撃に動じない、散兵は騎兵に蹴散らされる。省略は1) */
  shockResistFromBranch: z.record(z.string(), z.number().positive()).default({}),
  /** 地図に描く形(表示用):line=正面の帯、wedge=小さな三角形(突撃隊形)、ring=円(全周防御)。省略は line */
  shape: z.enum(["line", "wedge", "ring"]).default("line"),
  /**
   * 展開したまま動く(戦闘移動)ときの速さの倍率(省略は1)。ナポレオン戦争の横隊は整列を保つので遅く、縦隊・散兵は速い。
   * 帯の旋回で翼の端が動く速さにもかかる
   */
  moveSpeedMultiplier: z.number().positive().default(1),
  /** 帯を持っていても、向きをすぐ変えられる(散兵・縦隊。旋回の時間がかからない。省略は false) */
  pivotsFreely: z.boolean().default(false),
  /**
   * 接近の隊形(AI の使い分け。省略は false):敵から遠い間はこの隊形で寄り、近づいてから既定の隊形(横隊)に展開する
   * (操典の「行軍の縦隊 → 大隊の縦隊で接近 → 横隊に展開」)
   */
  approach: z.boolean().default(false),
  /**
   * 帯の旋回の決まり(省略は、帯の真ん中を軸に、展開したままの速さでどこまでも回る)。
   * maxDeg:一度に旋回で向きを変えられるのはここまで。それより大きく向きを変えると(回れ右も)、縦隊に崩して向きを変え、展開し直す(正面の変換)。
   * その間は展開中の隊形で、changeFrontMinutes(と maxDeg を旋回する時間の長いほう)かかり、ルールパックの cohesion.changeFront だけ乱れる。
   * speedMultiplier:旋回のときの翼の端の速さの倍率(整列を保ちながら回るので遅い)。
   * radiusM:旋回の半径の上限(m。省略は正面幅の半分)。旅団の横隊は大隊ごとに回るので、旅団の正面幅の半分ほどは回らない
   */
  wheel: z
    .object({ maxDeg: z.number().positive().max(180), changeFrontMinutes: z.number().min(0), speedMultiplier: z.number().positive().default(1), radiusM: z.number().positive().optional() })
    .optional(),
});

export const StanceRulesSchema = StanceEffectsSchema.extend({
  /** この姿勢を取れる兵科(省略はすべての兵科)。兵科専用の姿勢(機甲の突撃隊形・歩兵の全周防御など) */
  branches: z.array(z.string().min(1)).optional(),
  /**
   * この姿勢を取れる部隊の条件(浸透戦術・伏撃。ユーザー判断 2026-12)。training=取れる練度(training.levels のキー)。
   * equipment=編制表の要素の装備品のうち categories(装備品の種類)が、人員100人あたり perHundred 以上。
   * specialties=編制表の特技のどれかを持てば、装備品の条件の代わりになる(人員・装備品で書いていない汎用の編制表)。
   * 練度・規模は書いたものを必ず満たし、装備品か特技を書いたときはどちらかを満たす。省略は条件なし
   */
  requires: z
    .object({
      training: z.array(z.string().min(1)).min(1).optional(),
      /** 取れる規模(編制表の symbol.echelon。伏撃は大隊以下だけ=ユーザー判断 2026-12)。省略は規模を問わない */
      echelons: z.array(z.enum(["company", "battalion", "regiment", "brigade"])).min(1).optional(),
      equipment: z.object({ categories: z.array(z.string().min(1)).min(1), perHundred: z.number().min(0) }).optional(),
      specialties: z.array(z.string().min(1)).optional(),
    })
    .optional(),
  /**
   * 敵の阻止圏で、自分を見つけていない敵には止められない(浸透:撃ってこない拠点のすき間をすり抜けて奥へ。省略は false)
   */
  slipsUnseen: z.boolean().default(false),
  /**
   * 効果が続くターン数(省略は無期限)。切替が終わってからこのターン数を過ぎると「息切れ」し、
   * spent に書いた値で効果を上書きする(強襲:勢いは短い間しか続かない)。
   * 同じ姿勢を命じ直しても戻らない。いったん別の姿勢に切り替える必要がある
   */
  effectTurns: z.number().int().positive().optional(),
  /** 息切れしたら、その場で既定の姿勢(標準)に戻る(省略は false:息切れしたまま spent の効果で残る) */
  revertWhenSpent: z.boolean().default(false),
  /** 息切れした後の効果(書いた項目だけ上書きする) */
  spent: StanceEffectsSchema.omit({ name: true }).partial().optional(),
  /**
   * 包囲されている間の効果(書いた項目だけ上書きする。ユーザー判断:死守の部隊は包囲されると自動で輪になる=
   * 向きの不利なし・包囲の士気の落ち方を減らす・正面幅を狭めて輪の形)。包囲は部隊の encircledTurns が1以上
   */
  whenEncircled: StanceEffectsSchema.omit({ name: true }).partial().optional(),
  /** 説明(画面の札に出す) */
  notes: z.string().optional(),
  /** 命じるとすぐ効き、やめるのもすぐ(艦の回避運動・煙幕。陸の姿勢の切替の1ターンを待たない。省略は false) */
  immediate: z.boolean().default(false),
  /**
   * この姿勢へ替えるのにかかる分(省略は、陸の姿勢の切替=ターンの終わりに替わる)。書けばターンの途中、この分が過ぎたステップで替わる
   * (ナポレオン戦争の隊形:横隊から方陣へ数分。切替の間は既定の姿勢として扱う)。この姿勢から替えるときも、行き先に書いていなければこの値を使う
   */
  changeMinutes: z.number().min(0).optional(),
  /**
   * 艦の動き。spoilsRanging:回避運動(この艦を撃つ側も、この艦が撃つ側も射撃の修正が進まない)。torpedoHitMultiplier:走る魚雷の当たりの倍率。
   * speedMultiplier:進む速さの倍率(之字に走る)。smoke:煙幕を張る(naval.smoke の雲を後ろに残す)。
   * holdGuns:撃ち方待て(砲は、撃ってきて位置が露呈した艦にだけ撃つ。魚雷は撃つ。発砲の光で居場所を明かさない)
   */
  naval: z
    .object({
      spoilsRanging: z.boolean().default(false),
      torpedoHitMultiplier: z.number().min(0).default(1),
      speedMultiplier: z.number().positive().default(1),
      smoke: z.boolean().default(false),
      holdGuns: z.boolean().default(false),
    })
    .optional(),
});

/**
 * 後手からの一撃(反撃の好機)。前のターンに動かなかった部隊が、このターンに動いて(反撃に出て)、
 * 前のターンに前進していた敵を攻めると、与える損害と突破の力が上がる
 */
export const CounterattackRulesSchema = z.object({
  firepowerMultiplier: z.number().positive(),
  breakthroughMultiplier: z.number().positive(),
});

/** 死守の連発への歯止め(陣営ごとの「死守の重み」) */
export const LastStandRulesSchema = z.object({
  /** 死守を命じるたびにたまる重み */
  gaugePerOrder: z.number().min(0),
  /** 1ターンごとに抜ける重み */
  decayPerTurn: z.number().min(0),
  /** 重み1あたりの、陣営の全部隊の士気の回復の低下(割合) */
  moraleRecoveryPenaltyPerPoint: z.number().min(0),
  /** 士気の回復の倍率の下限 */
  moraleRecoveryFloor: z.number().min(0).max(1),
  /** 死守していた部隊が除去されたときに、陣営の全部隊が失う士気 */
  lossMoraleShock: z.number().min(0).max(1),
});

export const SupplyRulesSchema = z.object({
  /** 弾薬が切れたときに残る火力の割合 */
  outOfAmmoFirepowerMultiplier: z.number().min(0).max(1),
  /** 携行備蓄(弾薬、または燃料を使う部隊の燃料)が切れている間の士気低下(1分あたり) */
  outOfStockMoraleLossPerMin: z.number().min(0),
  /**
   * 備蓄切れの士気低下はこの値で止まる(省略は0)。潰走中の部隊は下がらない。ユーザー判断 2026-12:
   * 弾切れ・燃料切れだけでは潰走まで落ちず、潰走した部隊は備蓄がなくても立ち直れる(固まったまま投降しない)
   */
  outOfStockMoraleFloor: z.number().min(0).max(1).optional(),
  /** 戦闘移動の燃料消費の倍率(行軍に対して) */
  combatMoveFuelMultiplier: z.number().min(0),
  /** 戦闘移動しながら撃つときの弾薬消費の倍率 */
  combatMoveAmmoMultiplier: z.number().min(0),
  /** 道路ノード・集積所を「押さえる」距離(m)。敵だけがこの距離内にいるノードは通れず、集積所は奪われる */
  controlRangeM: z.number().positive(),
  /** 部隊が補給を受け取れる、最寄りの道路ノードまでの距離(m) */
  accessRangeM: z.number().positive(),
  /** 距離による減衰の基準(m)。経路の長さがこの距離のとき、届く量は輸送能力の半分 */
  distanceScaleM: z.number().positive(),
  /**
   * 砲弾(ユーザー判断 2026-12。docs/research/supply-redesign.md):砲兵・迫撃砲の間接射撃の弾を、直接射撃の弾薬と別の携行備蓄にする。
   * 省略すると前の決まり(間接射撃も弾薬を使う。ナポレオン戦争・中世のルールパック)。
   * 携行の量 = 間接射撃の武器の門数 × 基数(1門あたりの発数) × 1発の重さ。1発の重さは武器の ammoPerMin ÷ roundsPerMinute
   * (ammoPerMin は毎分 roundsPerMinute 発撃ったときの重さとして書いてある)
   */
  shells: z
    .object({
      /** 1門あたりの基数(発)。武器の basicLoadRounds で書き換え */
      basicLoadRounds: z.number().positive(),
      /** 武器の ammoPerMin が表す発射の速さ(発/分) */
      roundsPerMinute: z.number().positive(),
      /** 砲撃(1時間)で実際に撃つ速さの倍率。損害と砲弾の消費の両方にかかる(既定1)。
       *  0.5 = 1門毎分0.5発・1時間で約30発(史実の補給の良い戦場の1日分の半分ほど。docs/research/artillery-supply-history.md) */
      fireRateMultiplier: z.number().positive().optional(),
    })
    .optional(),
  /**
   * 段列(弾薬・燃料の車列)が部隊へ運べる速さ(ユーザー判断 2026-12)。空の携行備蓄が満タンに戻るまでの時間(時間)で書き、
   * 1ターンに戻るのは 時間 ÷ この時間 の割合まで(夜の長いターンはまとめて戻る)。省略すると前の決まり(道路と在庫の許す限り満タン)
   */
  /**
   * 段列の種類ごとの倍率(編制表の trains。docs/research/organic-recon-trains.md)。rateMultiplier:携行備蓄が戻る速さ、
   * distanceScaleMultiplier:補給路の長さによる落ち方の物差し(distanceScaleM)の倍率(小さいほど遠いと届かない)、
   * mudMultiplier・snowMultiplier:地面のぬかるみ・積雪が1のときの速さの倍率(0〜1。地面の状態の割合で効く)。
   * 編制表に trains のない部隊は倍率1
   */
  trains: z
    .record(
      z.enum(["motor", "horse", "porter"]),
      z.object({
        rateMultiplier: z.number().positive(),
        distanceScaleMultiplier: z.number().positive(),
        mudMultiplier: z.number().min(0).max(1).optional(),
        snowMultiplier: z.number().min(0).max(1).optional(),
      }),
    )
    .optional(),
  resupply: z
    .object({
      ammoHoursToFull: z.number().positive(),
      /** 砲弾(supply.shells があるとき) */
      indirectHoursToFull: z.number().positive(),
      fuelHoursToFull: z.number().positive(),
    })
    .optional(),
});

export const CombatRulesSchema = z.object({
  /** 火力(損害ポイント/分)から実際の損害への換算係数 */
  damageScale: z.number().positive(),
  /** 損害の揺らぎ(0.15 なら ±15%) */
  damageSpread: z.number().min(0).lt(1),
  /** 戦闘移動しながら撃つときの火力の倍率 */
  combatMoveFirepowerMultiplier: z.number().min(0),
  /**
   * 立って前進する歩兵(第一次大戦。ユーザー判断 2026-12):このステップに動いた部隊が直接射撃で受ける戦力の損害の倍率(制圧・士気への打撃は増やさない)。
   * branches の兵科だけ(歩兵が立って歩いて進む)。stances に書いた姿勢はその倍率を使う(浸透の小さな組は地形を伝って進むので小さい)
   */
  /**
   * 誘導弾(冷戦。ユーザー判断 2026-12、docs/research/cold-war.md の3.1):武器の guided を持つ武器の当たりの決まり。
   * 撃てるのは止まっているときだけ(このステップに動いた部隊は撃たない)。guidance ごとに、練度の倍率(手動指令は練度で大きく変わる)と、
   * 動く目標への1秒あたりの外れ(飛ぶ時間 = 距離 ÷ 武器の speedMps の間、照準を追い続ける)。suppressionMiss:射手の制圧1あたりに当たりが落ちる割合
   */
  guided: z
    .object({
      guidance: z.record(
        z.string(),
        z.object({
          trainingMultiplier: z.record(z.string(), z.number().min(0)).default({}),
          movingTargetMissPerSec: z.number().min(0).default(0),
        }),
      ),
      suppressionMiss: z.number().min(0).max(1).default(0),
    })
    .optional(),
  advancingDamageTaken: z
    .object({
      multiplier: z.number().min(1),
      branches: z.array(z.string()).min(1),
      stances: z.record(z.string(), z.number().min(1)).default({}),
    })
    .optional(),
  /** 撃たれた側の隊形による損害の倍率(縦隊は不利) */
  formationDamageTaken: z.object({
    column: z.number().positive(),
    deploying: z.number().positive(),
    deployed: z.number().positive(),
  }),
  /** 陣地レベルごとの受ける損害の倍率。minLevel から maxLevel まで順に並べる */
  entrenchmentDamageTaken: z.array(z.number().positive()).min(1),
  /**
   * 陣地レベルごとの、間接射撃(砲撃・空襲・艦砲)にだけさらに掛ける受ける損害の倍率(坑道陣地・トーチカは曲射の砲撃・爆撃がほとんど効かない)。
   * minLevel から maxLevel まで順に並べる。省略はすべて1
   */
  indirectEntrenchmentDamageTaken: z.array(z.number().positive()).optional(),
  /** 士気の状態ごとの受ける損害の倍率(動揺=士気が morale.shakenBelow 未満、潰走=潰走中)。直接射撃・砲撃・空襲すべてにかかる */
  moraleStateDamageTaken: z.object({ shaken: z.number().positive(), routed: z.number().positive() }),
  /** 潰走中に受けた損害の、戦力ゲージへの振り分けの倍率(落伍・投降を表す) */
  routedStrengthWeightMultiplier: z.number().min(0),
  /**
   * routedStrengthWeightMultiplier を直接射撃(近くの敵の追撃)にだけかける。砲撃・空襲・艦砲射撃では捕虜は出ないので、
   * ふだんの振り分けのまま。省略は全部にかける(以前のまま)
   */
  routedStrengthWeightDirectOnly: z.boolean().optional(),
  /**
   * 潰走中の部隊にかける隊形の倍率(formationDamageTaken の代わり)。潰走は道を整然と進む行軍ではなく散り散りに下がる動きなので、
   * 縦隊の割り増しをかけない。省略は今の隊形の倍率(以前のまま)
   */
  routedFormationDamageTaken: z.number().positive().optional(),
  /**
   * 追撃:撃つ側の兵科ごとの、潰走している相手への火力の倍率(直接射撃。省略は1)。騎兵は崩れた歩兵を斬り立てる
   */
  pursuitByBranch: z.record(z.string(), z.number().positive()).optional(),
  /** 損害1(耐久に対する割合)を各ゲージにどれだけ振り分けるか。時代で比重が変わる */
  gaugeWeights: z.object({
    strength: z.number().min(0),
    suppression: z.number().min(0),
    morale: z.number().min(0),
  }),
  /** 制圧ゲージ1(満タン)のときに失う火力の割合 */
  suppressionFirepowerPenalty: z.number().min(0).max(1),
  /**
   * 肉薄:突撃の姿勢(stances)の部隊が、弱った敵(制圧 minSuppression 以上か動揺)に rangeM まで迫ったら、陣地を奪い合う判定をする。
   * 突破の力 ÷ 阻止の力が ratioThreshold 以上なら守り手は陣地を捨てて崩れ、戦力を defenderStrengthLoss 失う。
   * 届かなければ攻め手が戦力を attackerStrengthLoss・士気を attackerMoraleLoss 失う。省略すると使わない
   */
  assault: z
    .object({
      stances: z.array(z.string()).min(1),
      rangeM: z.number().positive(),
      minSuppression: z.number().min(0).max(1),
      ratioThreshold: z.number().positive(),
      defenderStrengthLoss: z.number().min(0).max(1),
      attackerStrengthLoss: z.number().min(0).max(1),
      attackerMoraleLoss: z.number().min(0).max(1),
      /**
       * 守り手の陣地レベルごとの、要る力の比の倍率(minLevel から順に。省略は全部1)。阻止の力の陣地の倍率に重ねて、
       * 固い陣地(掩蓋・交通壕)に取りついても、中の守り手を追い出すのは難しいことを表す
       */
      entrenchmentRatioMultiplier: z.array(z.number().positive()).optional(),
      /**
       * 士気の衝撃(省略は、力の比で決める):銃剣・騎兵の突撃は白兵まで届くことが稀で、近づく間に守り手が崩れるかどうかで決まる。
       * 書くと、弱った相手でなくても rangeM まで迫れば判定し、守り手の落ち着き(士気・制圧・隊形・突かれた面)と攻め手の勢い
       * (士気・制圧・隊形・力の比)から守り手が踏みとどまる見込みを出して、シード付き乱数で決める。
       * 踏みとどまれば突撃は撃退され、攻め手は repulsedMoraleLoss を失う。崩れれば今までの成功と同じ(守り手は潰走)
       */
      shock: z
        .object({
          /** 見込みの鋭さ:落ち着き^k ÷(落ち着き^k + 勢い^k) */
          sharpness: z.number().positive(),
          /** 制圧が落ち着き・勢いを下げる割合(制圧1で、この割合だけ下がる) */
          suppressionWeight: z.number().min(0).max(1),
          /** 側面・背後を突かれたときの落ち着きの倍率 */
          flankMultiplier: z.number().positive(),
          rearMultiplier: z.number().positive(),
          /** 力の比(突破の力 ÷ 阻止の力)が勢いに効く指数(0 で効かない) */
          ratioExponent: z.number().min(0),
          /** 撃退された攻め手の士気の減り(attackerMoraleLoss の代わり) */
          repulsedMoraleLoss: z.number().min(0).max(1),
        })
        .optional(),
    })
    .optional(),
  /**
   * 黒色火薬の硝煙(省略は無煙火薬)。撃つと部隊のまわりに煙がたまり(1分あたり perMinute × 武器の smoke の平均)、decayPerMin の割合で晴れる。
   * 撃つ側・撃たれる側の煙の多いほうで、火力が hitPenalty、探知の距離が visionPenalty だけ下がる(煙1で)
   */
  smoke: z.object({ perMinute: z.number().min(0), decayPerMin: z.number().min(0), hitPenalty: z.number().min(0).max(1), visionPenalty: z.number().min(0).max(1) }).optional(),
  /**
   * 斉射(省略はなし。武器の volley のものだけ)。装填して待った最初の斉射は firstVolleyMultiplier 倍効く。撃つと装填は乱れ、撃たずに
   * restoreMinutes 待つと(落ち着いて込め直し)また最初の斉射になる。openFireM:練度ごとの、撃ち始める距離(m)。統制のとれた部隊は近くまで撃たずに待つ
   * (未熟な部隊は遠くから撃ち始め、弾と最初の斉射を無駄にする)。書いていない練度はどこからでも撃つ
   */
  volley: z
    .object({
      firstVolleyMultiplier: z.number().min(1),
      restoreMinutes: z.number().min(0),
      openFireM: z.record(z.string(), z.number().positive()).default({}),
      /**
       * 最初の斉射の後の撃ち合いの効き(練度ごと。省略は1)。操典どおりの小隊ごとの斉射を保てる部隊は落ちにくく、
       * 未熟な部隊はすぐ各自がばらばらに撃つ(feu de deux rangs・billebaude)
       */
      sustainedByTraining: z.record(z.string(), z.number().positive()).default({}),
      /** 操典どおりの斉射を保てる練度(画面の再生で、ばらばらの射撃ではなく、そろった斉射として描く) */
      controlledTraining: z.array(z.string()).default([]),
      /** 撃ち続けた1分ごとの効きの落ち(銃身の汚れ・燧石の摩耗・疲れ)と、その下限。撃つのをやめて restoreMinutes 待てば戻る */
      foulingPerMin: z.number().min(0).default(0),
      foulingFloor: z.number().min(0).max(1).default(1),
      /** 天候ごとの斉射の武器の効き(雨で火皿が濡れて不発が増える。カッツバッハ1813)。省略は1 */
      weatherMultiplier: z.record(z.string(), z.number().min(0)).default({}),
      /** 装填して待った部隊が突撃を受けると、近い距離の斉射で落ち着きがこの倍率だけ上がる(踏みとどまった横隊が騎兵を撃退する) */
      shockSteadyMultiplier: z.number().positive().default(1),
    })
    .optional(),
  /** 撃たれた面ごとの士気への打撃の倍率(省略は1)。側面を撃たれた横隊はすぐ崩れる */
  flankMoraleMultiplier: z.object({ flank: z.number().positive(), rear: z.number().positive() }).optional(),
  /**
   * 散兵の幕(省略はなし)。散兵の要素(編制表の skirmishers)を持つ部隊は、stances の隊形のとき本隊の前に幕を張り、closeM より遠くからの射撃を
   * 引き受ける:受ける損害 ×(1 − maxReduction ×(自分の幕 − 撃つ側の幕)。幕は散兵の要素の耐久の割合 ÷ fullShare、1まで)。
   * 幕どうしは打ち消し合い、ignoredBy の兵科(騎兵)の突撃・射撃には効かない
   */
  skirmishScreen: z
    .object({ stances: z.array(z.string()).min(1), closeM: z.number().min(0), maxReduction: z.number().min(0).max(1), fullShare: z.number().positive(), ignoredBy: z.array(z.string()).default([]) })
    .optional(),
  /** 装甲化率による制圧の影響の違い。装甲化率1のとき、火力の低下をどれだけ軽くするか / 視界(探知距離)をどれだけ落とすか(制圧1で) */
  armorSuppression: z.object({ firepowerRelief: z.number().min(0).max(1), visionPenalty: z.number().min(0).max(1) }),
  /** 制圧ゲージの回復(1分あたり)。そのステップに撃たれなかったときだけ回復する */
  suppressionRecoveryPerMin: z.number().min(0),
  /** 間接射撃の着弾範囲の半径(m)。範囲内の部隊は敵味方を問わず損害を受ける */
  indirectImpactRadiusM: z.number().positive(),
  /** 間接射撃の換算係数(damageScale に対する倍率) */
  indirectDamageScale: z.number().min(0),
  /**
   * 観測射撃:今見えている敵の近く(着弾範囲以内)への砲撃は、要請したターンのうちに、この分数の後から着弾する。
   * 省略すると、砲撃はすべて次のターンに着弾する
   */
  observedFireDelayMinutes: z.number().min(0).optional(),
  /**
   * 弾着観測(docs/research/observed-fire.md)。省略すると、観測してもしなくても当たりは同じ。
   * 観測のない砲撃(地図射撃)は着弾の中心が散って効き目が落ち、観測した砲撃は試射の間は効き目が小さく、
   * 撃ち始めの効きは一部だけ。観測して撃った地点は標定した地点になり、次からは試射なしで当たる
   */
  observation: z
    .object({
      /** 地図射撃の着弾の中心のずれの目安(m。レイリー分布の尺度) */
      unobservedScatterM: z.number().min(0),
      /** 地図射撃の効き目の倍率 */
      unobservedEffect: z.number().min(0).max(1),
      /** 試射の長さ(分) */
      adjustMinutes: z.number().min(0),
      /** 試射の間の効き目と砲弾の消費の倍率 */
      adjustEffect: z.number().min(0).max(1),
      /** 試射のあとの撃ち始めの効き(openingFire)の上乗せのうち、残る割合 */
      adjustedOpeningShare: z.number().min(0).max(1),
      /** 標定した地点とみなす距離(m) */
      registrationRadiusM: z.number().min(0),
      /** 陣営ごとに覚えておく標定した地点の数 */
      registrationMax: z.number().int().min(0),
      /** 観測機が試射の長さにかける倍率(省略は1) */
      airAdjustMultiplier: z.number().positive().default(1),
    })
    .optional(),
  /**
   * 直接射撃の士気への効きの倍率(gaugeWeights.morale に掛ける。砲撃・空襲には掛けない。省略は1)。
   * 撃ち合いは、損害より先に士気・制圧で決着がつく(撃ち負けた側が先に崩れる)ようにする
   */
  directFireMoraleMultiplier: z.number().min(0).default(1),
  /**
   * 先手(奇襲):撃たれた側が撃った側をまだ見つけていなければ、損害と士気への打撃を上乗せする。
   * その組が撃ち始めてから durationMinutes の間だけ(そのターンの中で)。省略すると使わない
   */
  /**
   * 射撃の目標の選び方(火力の集中)。射程内の敵に、近い・自分の正面にいる・向かってくる敵ほど多く火力を割り振る。
   * 重み = 1 ÷ (1 + 距離 ÷ distanceScaleM) × (正面なら frontWeight) × (向かってくるなら approachingWeight)。省略すると均等に分ける
   */
  targetPriority: z
    .object({
      distanceScaleM: z.number().positive(),
      frontWeight: z.number().min(1),
      approachingWeight: z.number().min(1),
    })
    .optional(),
  /**
   * 砲兵の集中射撃:同じターンに、同じ陣営の複数の砲兵が同じ地点(着弾範囲の半径以内)へ撃つと、
   * 撃ち始めてから firstMinutes の間、損害を 1 + perExtraBattery × (砲兵の数 − 1) 倍(上限 max)にする。
   * 一斉に着弾すると、伏せる・壕に入る前に当たる。省略すると使わない
   */
  massedFire: z
    .object({
      perExtraBattery: z.number().min(0),
      max: z.number().min(1),
      firstMinutes: z.number().positive(),
    })
    .optional(),
  /**
   * 撃ち始めの効き(ユーザー判断 2026-12):どの砲撃も、撃ち始めの minutes 分は損害を multiplier 倍にする(相手がまだ伏せていない)。
   * 史実では死傷の多くは着弾の最初の数秒に出る(docs/research/artillery-casualties.md の1)。集中射撃 massedFire とは重ねてかける。省略すると使わない
   */
  openingFire: z.object({ minutes: z.number().positive(), multiplier: z.number().min(1) }).optional(),
  /**
   * 続けての砲撃(ユーザー判断):前のターンにも砲撃(砲兵の間接射撃・艦砲射撃)を受けた部隊は、壕に入り伏せることを覚えているので、
   * このターンの砲撃で失う戦力を strengthMultiplier 倍にする。制圧・士気への打撃は変えない(撃たれ続ければ頭は上げられない)。
   * 1ターン砲撃を受けなければ元に戻る。省略すると使わない
   */
  repeatedBombardment: z.object({ strengthMultiplier: z.number().min(0).max(1) }).optional(),
  /**
   * 密集(ユーザー判断 2026-12。crowding.ts):同じ陣営の陸の部隊が重なり合ったまま居座ると不利になる。
   * 部隊の帯(正面幅。縦隊などの点は pointWidthM)のうち、前後 depthM の内にいる味方の帯とかぶる割合を小ステップごとに測り、
   * overlapThreshold 以上なら重なりの時間をため、そうでなければ clearRate 倍の速さで減らす。
   * ためた時間が graceMinutes を超えたら効き始め、さらに rampMinutes で最大に(前衛と後衛の入れ替えで通り抜けるだけなら効かない)。
   * 効きの強さはかぶる割合 saturateOverlap で頭打ち。最大のとき:砲撃・空襲・艦砲で受ける損害 indirectDamageTaken 倍、
   * 直接射撃 firepower 倍、移動の速さ speed 倍、士気が毎分 moraleLossPerMin 下がる(混乱だけでは潰走させないよう moraleFloor より下げない)。密集した部隊は士気の立ち直りも遅い。艦・航空隊には効かない。省略すると使わない(数値は仮置き)
   */
  crowding: z
    .object({
      overlapThreshold: z.number().positive(),
      depthM: z.number().positive(),
      pointWidthM: z.number().positive(),
      graceMinutes: z.number().min(0),
      rampMinutes: z.number().positive(),
      clearRate: z.number().positive(),
      saturateOverlap: z.number().positive(),
      indirectDamageTaken: z.number().min(1),
      firepower: z.number().min(0).max(1),
      speed: z.number().min(0).max(1),
      moraleLossPerMin: z.number().min(0),
      moraleFloor: z.number().min(0).max(1).default(0.4),
    })
    .optional(),
  /**
   * 対砲兵戦。revealChance:砲撃(司令部コマンド)を撃ち始めたとき、その砲兵の位置が敵に標定される確率(1ターン・1回の砲撃ごと。
   * 発砲の閃光・音源の標定。標定された砲兵は、敵の地図に兵種つきのゴーストとして出て、砲撃の目標にできる)。
   * blockWhenUnderFire:前のターンに撃たれた(直接射撃・砲撃・空襲のどれでも)砲兵は、砲撃を要請できない。
   * 砲撃の最中に撃たれた砲兵も、そのターンの残りの砲撃をやめる。省略すると使わない
   */
  counterBattery: z
    .object({
      revealChance: z.number().min(0).max(1),
      blockWhenUnderFire: z.boolean().default(true),
    })
    .optional(),
  /**
   * 射線(直接射撃):撃つ側の帯の上の samples 点から撃たれる側へ線を引き、間に展開した部隊の帯(±blockerHalfDepthM)が
   * 横切る線はふさがれる。通る線の割合だけ火力が届く。両端から endClearanceM 以内は数えない(隣に並んでいるだけ)。
   * 部隊の高さ unitHeightM:高い所から撃つ線がこれより上を通れば越えて撃てる。省略すると使わない(間の部隊を無視する)
   */
  /**
   * 貫通力と装甲(武器の penetrationMm と編制表の armorMm がどちらもあるときだけ効く)。装甲の部分への効き目に
   * 貫通力 ÷ 装甲 の比から決まる倍率をかける:比が lowRatio 以下なら minFactor、highRatio 以上なら1、その間は直線。
   * 砲塔の厚さを書いた要素は、当たる弾のうち turretShare の割合が砲塔に当たる。
   * 面の倍率:装甲の部分には facing.damageMultiplier と facing.armoredDamageMultiplier を facingBlend で混ぜたものを使う
   * (0=歩兵と同じ、1=装甲の面の倍率のまま。正面の硬さは装甲の厚さが表すので、正面は1より小さくしない)。
   * 側面・背後の上乗せは、薄い装甲だけでは表せない分(弾薬庫・機関室・乗員に当たりやすい、向き直るまで撃ち返せない)
   */
  /**
   * 護衛:装甲の要素と歩兵(非装甲の要素)が同じ部隊にいるとき、withinM 以内で撃たれた装甲の部分の損害に armoredDamageMultiplier を掛ける
   * (歩兵が肉薄兵を寄せ付けない。突撃砲・戦車は近接戦闘に弱く、歩兵の護衛が要った)。省略すると使わない
   */
  escort: z.object({ withinM: z.number().positive(), armoredDamageMultiplier: z.number().positive().max(1) }).optional(),
  penetration: z
    .object({
      lowRatio: z.number().positive(),
      highRatio: z.number().positive(),
      minFactor: z.number().min(0).max(1),
      turretShare: z.number().min(0).max(1).optional(),
      facingBlend: z.number().min(0).max(1).optional(),
      /** 貫通力が装甲の overmatchRatio 倍以上なら、装甲の部分への効き目は overmatchFactor 倍(highRatio から直線)。一発で確実に撃破する */
      overmatchRatio: z.number().positive().optional(),
      overmatchFactor: z.number().min(1).optional(),
      /** 装甲の部分が受ける士気の損害の倍率(乗員は装甲に守られ、士気は撃破された車両の数で落ちる)。省略は1 */
      armoredMoraleMultiplier: z.number().min(0).max(1).optional(),
      notes: z.string().optional(),
    })
    .optional(),
  lineOfFire: z
    .object({
      samples: z.number().int().min(1),
      blockerHalfDepthM: z.number().positive(),
      endClearanceM: z.number().min(0),
      unitHeightM: z.number().min(0),
    })
    .optional(),
  surprise: z
    .object({
      damageMultiplier: z.number().min(1),
      moraleMultiplier: z.number().min(1),
      durationMinutes: z.number().positive(),
    })
    .optional(),
  /**
   * 伏撃を受けた混乱(ユーザー判断 2026-12。省略は混乱なし)。隠れた伏撃の部隊(姿勢の revealOnFire)の初撃を、
   * それを見つけていなかった陸の部隊が受けると、士気を一度に moraleLoss 失い、shockMinutes の間は火力が firepowerMultiplier 倍、
   * haltMinutes の間は動けない(殺傷地帯に閉じ込められる)。縦隊・展開中でない(展開した)部隊は、どれも deployedShare 倍だけ効く
   */
  ambush: z
    .object({
      moraleLoss: z.number().min(0).max(1),
      shockMinutes: z.number().min(0),
      firepowerMultiplier: z.number().min(0).max(1),
      haltMinutes: z.number().min(0),
      deployedShare: z.number().min(0).max(1),
      /**
       * 強襲で伏撃を崩す(ユーザー判断 2026-12):伏撃の姿勢の部隊が assaultStances の姿勢の敵と撃ち合うと、broken.minutes の間、
       * 初撃の火力の上乗せを失い、火力が broken.firepowerMultiplier 倍・受ける損害が broken.damageTakenMultiplier 倍になる
       * (隠れた射点が押し包まれ、射界の狭い伏撃の陣地のまま戦うことになる)
       */
      assaultStances: z.array(z.string()).default([]),
      /**
       * 伏撃班(ユーザー判断 2026-12、docs/research/ambush.md の7):司令部コマンドで、陸の部隊から戦力の share を分けて、rangeM の内の
       * 隠れられる地形(伏撃の姿勢で見つかる距離が撃ち始める距離より短い所)に出す。支援ポイントを1つ使い、1部隊に1つまで。
       * 着くと伏撃の姿勢で待ち、撃ち合いを始めて returnAfterMinutes 経つか、親が leashM より離れる・潰走すると親に戻る(戦力を足し戻す)
       */
      team: z
        .object({
          share: z.number().gt(0).lt(1),
          rangeM: z.number().positive(),
          returnAfterMinutes: z.number().positive(),
          leashM: z.number().positive(),
          /** 回収(司令部コマンド recallAmbushTeam)した班が親に合流する距離(ユーザー判断 2026-12) */
          recallMergeM: z.number().positive().default(300),
        })
        .optional(),
      broken: z
        .object({
          minutes: z.number().min(0),
          firepowerMultiplier: z.number().min(0).max(1),
          damageTakenMultiplier: z.number().min(1),
        })
        .optional(),
    })
    .optional(),
});

export const MoraleRulesSchema = z
  .object({
    /** 士気がこれ未満で「動揺」(火力が落ちる) */
    shakenBelow: z.number().min(0).max(1),
    shakenFirepowerMultiplier: z.number().min(0).max(1),
    /** 士気がこれ未満で「潰走」(命令を受け付けず、敵から離れる方向へ後退する。撃たない) */
    routBelow: z.number().min(0).max(1),
    /** 潰走中に士気がこれ以上に戻ると立ち直る */
    rallyAbove: z.number().min(0).max(1),
    /** 潰走したときに下がる距離(m) */
    routRetreatDistanceM: z.number().positive(),
    /**
     * 潰走したら味方のもとへ(省略は前の決まり=敵から routRetreatDistanceM 離れるだけ)。ユーザー判断 2026-12:
     * 散り散りに逃げると敵中に孤立した部隊が残ってしまうので、searchM の内の潰走していない陸の味方のうち、
     * 自分より behindM 以上敵から遠く(敵の側へ逃げ込まない)、見えている敵の阻止圏をかすめずに行ける最寄りの部隊の
     * standoffM 後ろ(敵から離れる側)まで下がる。行ける味方がいなければ前の決まりで下がる。
     * 見えている敵がいなくても、最寄りの味方が standoffM より遠ければそこへ寄る
     */
    routToFriends: z
      .object({
        searchM: z.number().positive(),
        behindM: z.number().min(0),
        standoffM: z.number().min(0),
      })
      .optional(),
    /** 潰走中の移動速度の倍率(統制を失い散り散りになるので足が鈍る) */
    routedSpeedMultiplier: z.number().positive(),
    /** 潰走中の速さ(m/分)。書けば兵科・編制表・移動モードに関わらずこの徒歩の足で逃げる(地形・道路・地面・疲労は効く)。省けば routedSpeedMultiplier の倍率 */
    routedSpeedMpm: z.number().positive().optional(),
    /** 撃たれておらず、携行備蓄があるときの士気の回復(1分あたり) */
    recoveryPerMin: z.number().min(0),
    /**
     * 携行備蓄(弾薬・燃料)が尽きた部隊の士気の回復の倍率(省略は0=回復しない)。ユーザー判断 2026-12:
     * 潰走したまま補給が切れた部隊が永遠に立ち直れず固まらないよう、ゆっくりでも戻す(立ち直っても弾がなければ撃てない)
     */
    outOfStockRecoveryMultiplier: z.number().min(0).max(1).optional(),
    /**
     * 支援(省略はなし)。後ろ rearM の内に、潰走していない味方の部隊(第2線)がいる部隊は、受ける士気の打撃が moraleDamageMultiplier 倍になる
     * (ナポレオン戦争の第2線は100〜400歩後ろ)
     */
    support: z.object({ rearM: z.number().positive(), moraleDamageMultiplier: z.number().positive() }).optional(),
    /** 潰走の波及(省略はなし)。部隊が潰走すると、radiusM の内の味方の部隊は士気を moraleLoss 失う(逃げる味方を見た第2線が崩れる) */
    routContagion: z.object({ radiusM: z.number().positive(), moraleLoss: z.number().min(0).max(1) }).optional(),
    /** 陣地レベル1あたりの回復の上乗せ(回復量への倍率に加算) */
    entrenchmentRecoveryBonusPerLevel: z.number().min(0),
    /** 縦深:この距離以内に接敵していない味方がいれば回復を上乗せする */
    depthRangeM: z.number().min(0),
    depthRecoveryBonus: z.number().min(0),
    /**
     * 蹂躙:持ち場を守っている(動いていない)部隊が潰走したとき、この距離(m)以内に敵(潰走していない)がいれば、
     * 取り残された兵・捕虜として戦力をこの割合だけ失う。
     * 取りつかれてから崩れた守備隊は、逃げ遅れが多い。0 なら使わない
     */
    overrunStrengthLoss: z.number().min(0).max(1).default(0),
    overrunRangeM: z.number().min(0).default(0),
    /**
     * 損耗による士気の上限:士気は 1 − lossCeilingFactor × (失った戦力) までしか回復しない。
     * 大きな損害を出した部隊は、休んでも元のようには戦えない。0 なら使わない
     */
    lossCeilingFactor: z.number().min(0).default(0),
    /**
     * 潰走の代償:潰走するたびに、捨てた重火器・落伍・捕虜として戦力をこの割合だけ失う(蹂躙とは別に、いつも)。0 なら使わない
     */
    routStrengthLoss: z.number().min(0).max(1).default(0),
    /**
     * 潰走を重ねた部隊は、潰走1回ごとに立ち直れる士気の上限がこれだけ下がる(上限が立ち直りのしきい値を割ると、もう立ち直らない)。0 なら使わない
     */
    routCeilingLoss: z.number().min(0).max(1).default(0),
  })
  .refine((m) => m.routBelow <= m.shakenBelow, { message: "routBelow は shakenBelow 以下にしてください" })
  .refine((m) => m.routBelow < m.rallyAbove, { message: "rallyAbove は routBelow より大きくしてください" });

export const WeatherRulesSchema = z
  .object({
    /** 天候の並び(悪い → 良い)。天候は隣の状態へだけ変わる */
    order: z.array(z.string()).min(1),
    types: z.record(
      z.string(),
      z.object({
        name: z.string().min(1),
        /** 視程の倍率 */
        visibilityMultiplier: z.number().positive(),
        /** 航空(空襲・空輸)が使えるか */
        airAllowed: z.boolean(),
      }),
    ),
  })
  // types には order にない天候(雨・雪など)を置ける。そうした天候は、シナリオが自分の並び(scenario.weather.order)や
  // 予定(schedule)・初期値で使うときだけ現れる(ルールパックの並びを変えると、既存のシナリオの天候の動きが変わるため)
  .refine((w) => w.order.every((id) => id in w.types), {
    message: "order に types にない天候があります",
  });

/**
 * 地面の状態:雨が続くとぬかるみ、雪が続くと積雪がたまり(0〜1。マップ全体で1つ)、晴れても少しずつしか戻らない。
 * 移動の速さに、地面の状態に応じた倍率をかける(道路以外の徒歩・車両、道路で別々)
 */
const GroundEffectSchema = z.object({
  /** 状態が1のときに、徒歩(道路以外)の速さから引く割合 */
  foot: z.number().min(0).max(1),
  /** 状態が1のときに、車両(道路以外)の速さから引く割合 */
  vehicle: z.number().min(0).max(1),
  /** 状態が1のときに、道路を行軍する速さから引く割合 */
  road: z.number().min(0).max(1),
});
export const GroundRulesSchema = z.object({
  /** 天候ごとの、1時間あたりのぬかるみ・積雪の増減(負なら乾く・解ける)。書いていない天候は増減しない */
  weather: z.record(z.string(), z.object({ mudPerHour: z.number().default(0), snowPerHour: z.number().default(0) })).default({}),
  mud: GroundEffectSchema.default({ foot: 0, vehicle: 0, road: 0 }),
  snow: GroundEffectSchema.default({ foot: 0, vehicle: 0, road: 0 }),
  /** 地面の状態による速さの倍率の下限 */
  minMultiplier: z.number().positive().max(1).default(0.2),
});

export const AirRulesSchema = z.object({
  /** 空襲の範囲の半径(m)。範囲内は敵味方を問わず損害を受ける */
  strikeRadiusM: z.number().positive(),
  /** 空輸の投下地点から、受け取れる部隊までの距離(m) */
  dropRadiusM: z.number().positive(),
  /**
   * 制空権。陣営ごとの「制空権の割合」(合計1)を持ち、制空任務を出した分だけ自陣営へ動く。
   * 割合が低いほど、空襲・空輸・近接航空支援が迎撃されやすく、届いても効果が落ちる
   */
  superiority: z.object({
    /** 1ターンの制空任務で、割合が「出撃数の比」へ近づく速さ(0〜1) */
    learningRate: z.number().min(0).max(1),
    /** 制空権の割合が0のときに、航空任務が迎撃される確率 */
    interceptMax: z.number().min(0).max(1),
    /** 制空権の割合が0のときの、空襲・近接航空支援の効果の倍率(割合1で1倍) */
    effectAtNoControl: z.number().min(0).max(1),
  }),
  /** 1編隊が1日に出撃できる回数。1日の出撃枠 = 編隊の数 × この値(四捨五入) */
  sortiesPerGroupPerDay: z.number().positive(),
  /** 制空権を持つ空域の分け方(既定。シナリオの airSectors で上書きできる) */
  sectors: z.object({ cols: z.number().int().min(1), rows: z.number().int().min(1) }),
  /** 空戦:同じ空域に両陣営の戦闘機がいれば、相手の出撃1回あたり、相手の割合をかけた分だけ編隊を失う */
  dogfightLossPerSortie: z.number().min(0),
  /** 迎撃されたときに失う編隊 */
  interceptLossGroups: z.number().min(0),
  /** 護衛:迎撃の確率を 1 / (1 + この値 × 護衛の出撃数) 倍にする */
  escortInterceptReduction: z.number().min(0),
  /** 護衛は、空域の戦闘機の数に、この重みで数える(制空権の取り合いへの寄与) */
  escortPresenceWeight: z.number().min(0),
  /** 対空砲:目標から radiusM 以内の敵の対空の力の合計(点)に応じて、編隊を失い(最大 maxLossGroups)、効果が 1 / (1 + 点 × effectPerPoint) 倍になる */
  flak: z.object({
    radiusM: z.number().positive(),
    lossPerPoint: z.number().min(0),
    maxLossGroups: z.number().min(0),
    effectPerPoint: z.number().min(0),
  }),
  /** 補給線への攻撃:目標から radiusM 以内の道路の輸送力を durationHours の間 capacityMultiplier 倍にし、範囲の縦隊を叩く */
  interdiction: z.object({
    radiusM: z.number().positive(),
    capacityMultiplier: z.number().min(0).max(1),
    durationHours: z.number().positive(),
  }),
  /** 航空偵察。撮影した範囲の敵を、確率で兵種まで見つける(その時点の写真として残る) */
  recon: z.object({
    /** 撮影する範囲の半径(m) */
    radiusM: z.number().positive(),
    /** 見つける確率の基本値。目標の地形の隠蔽(concealment)と姿勢の見つかりにくさ(signatureMultiplier)をかける */
    detectChance: z.number().min(0).max(1),
  }),
  /** 空挺降下。降下地点のまわりに散らばり、少し戦力を失って、展開途中の状態で降りる */
  airborne: z.object({
    /** 散らばる距離の目安(m)。降下地点からの距離は 0〜この値 */
    scatterM: z.number().min(0),
    /** 戦力の損失の幅(0〜1) */
    lossMin: z.number().min(0).max(1),
    lossMax: z.number().min(0).max(1),
    /** 降りた地点から enemyNearM 以内に敵がいれば、さらに失う戦力 */
    enemyNearM: z.number().min(0),
    enemyNearLoss: z.number().min(0).max(1),
    /** 輸送機が迎撃されたとき:中止ではなく、大きく散らばり、大きな損害を受けて降りる */
    interceptedScatterM: z.number().min(0),
    interceptedLoss: z.number().min(0).max(1),
  }),
  /** 近接航空支援。要請したターンのうちに、指定した味方の近くの見えている敵を叩く */
  closeSupport: z.object({
    /** 支援する味方からこの距離(m)以内の敵を叩く */
    radiusM: z.number().positive(),
    /** 要請から飛来までの時間(分) */
    delayMinutes: z.number().min(0),
    /** 攻撃が続く時間(分) */
    strikeMinutes: z.number().positive(),
  }),
});

/** 斥候。部隊から小部隊を出して、離れた地点を探る(司令部コマンド。そのターンのうちに結果が出る) */
export const PatrolRulesSchema = z.object({
  /** 陣営ごとの、1日に出せる回数 */
  perDay: z.number().int().min(0),
  /** 探る扇形の長さ(m)。出す部隊を要に、選んだ地点の方向へ広がる */
  maxRangeM: z.number().positive(),
  /** 探る扇形の半角(度) */
  halfAngleDeg: z.number().positive().max(180),
  /** 何もつかめずに戻ってくる確率(道に迷う・敵の警戒線を抜けられない)。このときは敵を見つけない */
  failChance: z.number().min(0).max(1),
  /** 1kmあたりにかかる時間(分)。扇形の半分の距離に応じて、結果が遅れて出る */
  minutesPerKm: z.number().min(0),
  /** 見つける確率の基本値。目標の地形の隠蔽と姿勢の見つかりにくさをかける。夜は視程の倍率もかける */
  detectChance: z.number().min(0).max(1),
  /** 偵察の兵科・偵察重視の姿勢の部隊から出したときの、見つける確率の倍率 */
  reconBonus: z.number().min(1),
  /** 探った範囲に敵がいるとき、斥候が見つかる確率 */
  caughtChance: z.number().min(0).max(1),
  /** 斥候が見つかったときに、出した部隊が失う戦力・士気 */
  caughtStrengthLoss: z.number().min(0).max(1),
  caughtMoraleLoss: z.number().min(0).max(1),
  /**
   * 出す部隊ごとの進出距離(m。docs/research/patrols.md)。徒歩の戦う部隊・偵察の兵科(徒歩)・車両の偵察部隊。
   * 書けば、探る扇形の長さは選んだ地点までの距離(この上限まで)になり、結果は実際の距離と足の速さで遅れて出る。
   * 省略は前の決まり(どの部隊からも maxRangeM、扇形の半分の距離の分だけ遅れる)
   */
  rangeM: z.object({ foot: z.number().positive(), recon: z.number().positive(), vehicle: z.number().positive() }).optional(),
  /**
   * 連隊・大隊の中の偵察の要素(編制表の要素の recon=乗馬・自転車・車両)を持つ部隊の斥候の足(docs/research/organic-recon-trains.md)。
   * rangeM:進出距離、minutesPerKm:1km の時間(分)、radio:無線で報告する(往復しない)、detectMultiplier:見つける確率の倍率。
   * 偵察の兵科の部隊は、兵科の足とこの足のよいほう
   */
  organicRecon: z
    .record(
      z.enum(["horse", "bicycle", "motor"]),
      z.object({ rangeM: z.number().positive(), minutesPerKm: z.number().min(0), radio: z.boolean().optional(), detectMultiplier: z.number().min(1).optional() }),
    )
    .optional(),
  /** 車両の偵察部隊の 1km あたりの時間(分。省略は minutesPerKm) */
  vehicleMinutesPerKm: z.number().min(0).optional(),
  /** 夜・暗い時間の、進む時間の倍率 */
  nightTimeMultiplier: z.number().positive().optional(),
  /** 着いてから見て回る時間(分) */
  lookMinutes: z.number().min(0).optional(),
  /** 無線のない斥候(偵察の兵科でない部隊から出したもの)は、帰ってくるまで報告が届かない */
  roundTrip: z.boolean().optional(),
  /** 失敗の見込みを状況で:failChance + 1kmごと + 夜 + 探る先の地形の隠れやすさ(1 - 隠蔽)× cover。上限 max */
  fail: z.object({ perKm: z.number().min(0), night: z.number().min(0), cover: z.number().min(0), max: z.number().min(0).max(1) }).optional(),
  /** 敵の警戒の幕:行く道筋から radiusM の内に敵がいれば、そこで引き返す(その先は見ない)。そのときの見つかる見込み */
  screen: z.object({ radiusM: z.number().positive(), caughtChance: z.number().min(0).max(1) }).optional(),
  /** 誤報:位置のずれ(1km 先あたりの m)・兵種の取り違え・いない部隊の報告。夜はどれも nightMultiplier 倍。いない部隊の報告は phantomMinutes で消え、自陣営の部隊が phantomClearM まで来ても消える */
  misreport: z
    .object({
      positionErrorM: z.number().min(0),
      misidentifyChance: z.number().min(0).max(1),
      falseReportChance: z.number().min(0).max(1),
      nightMultiplier: z.number().min(0),
      phantomMinutes: z.number().positive(),
      phantomClearM: z.number().positive(),
    })
    .optional(),
});

export const NightRulesSchema = z.object({
  /** 夜の視程の倍率(天候の倍率にさらにかける) */
  visibilityMultiplier: z.number().positive(),
  /** 夜間フェイズの小ステップ(秒)。夜は長いので昼より粗く刻む */
  stepSeconds: z.number().positive(),
  /** 夜のうち、移動(浸透移動)と夜襲を行える時間(時間)。残りは休息と補給だけ */
  activeHours: z.number().min(0),
  /** 浸透移動(夜の行軍):速度と、見つかりにくさ(探知される距離への倍率) */
  infiltration: z.object({
    speedMultiplier: z.number().positive(),
    signatureMultiplier: z.number().positive(),
  }),
  /** 夜間行動(浸透移動・夜襲)をした部隊が、成否にかかわらず夜の終わりに失う士気 */
  actionMoraleCost: z.number().min(0).max(1),
  /** 夜襲(夜の戦闘移動) */
  nightAttack: z.object({
    /** 夜襲する側の火力の倍率 */
    firepowerMultiplier: z.number().min(0),
    /** 夜襲された側の陣地の効果を、どれだけ残すか(0なら陣地の効果なし、1ならそのまま) */
    entrenchmentEffectRetained: z.number().min(0).max(1),
    /** 夜襲の撃ち合いでの士気への打撃の倍率(双方。奇襲と混乱) */
    moraleDamageMultiplier: z.number().min(0),
  }),
});

/** 疲労(0〜1、0が元気)。1時間あたりの増減で持つ */
export const FatigueRulesSchema = z.object({
  marchPerHour: z.number().min(0),
  combatMovePerHour: z.number().min(0),
  firingPerHour: z.number().min(0),
  underFirePerHour: z.number().min(0),
  /** 夜間行動(浸透移動・夜襲)の上乗せ */
  nightActionPerHour: z.number().min(0),
  /** 動かず、撃たず、撃たれていないときの回復 */
  restPerHour: z.number().min(0),
  /** 疲労1(限界)のときに失う速度・火力の割合 */
  speedPenalty: z.number().min(0).max(1),
  firepowerPenalty: z.number().min(0).max(1),
});

/** 阻止圏と突破。展開済みの部隊は周囲に阻止圏を持ち、敵はその中を突破判定に勝たないと進めない */
export const BreakthroughRulesSchema = z.object({
  /** 阻止圏の半径(m) */
  zoneRadiusM: z.number().positive(),
  /** 突破できる力の比(突破する側 ÷ 阻止する側)。この値以上なら突破 */
  ratioThreshold: z.number().positive(),
  /** 装甲化率1のときに突破する側の力に足す倍率(力 × (1 + armorBonus × 装甲化率)) */
  armorBonus: z.number().min(0),
  /** 縦隊(行軍)のまま突破しようとするときの力の倍率 */
  columnMultiplier: z.number().min(0),
  /** 夜の浸透移動で突破しようとするときの力の倍率(縦隊の倍率の代わりに使う) */
  infiltrationMultiplier: z.number().min(0),
  /** 阻止する側の陣地レベルごとの力の倍率(minLevel から順に) */
  entrenchmentMultiplier: z.array(z.number().positive()),
  /** 制圧1のときに失う力の割合(双方) */
  suppressionPenalty: z.number().min(0).max(1),
  /**
   * 陣地による制圧の影響の軽減(阻止する側だけ)。陣地レベル1つごとに、制圧で阻止の力が落ちる割合をこの分だけ減らす
   * (例 0.2:陣地3なら制圧の影響は4割)。壕に入った部隊は、撃たれても持ち場を保ちやすい
   */
  entrenchedSuppressionShield: z.number().min(0).max(1).default(0),
  /** 動揺(士気が shakenBelow 未満)しているときの力の倍率(双方) */
  shakenMultiplier: z.number().min(0),
  /** 突破中(阻止圏の中で相手に近づいているあいだ)の速度の倍率 */
  zoneSpeedMultiplier: z.number().positive(),
  /**
   * 突破された側の士気の低下(突破されるたびに1回。相手ごとに1ターン1回まで)。
   * 突破された部隊はその場では崩れず、崩れるのは後方を断たれた後(補給切れ・包囲)
   */
  breachedMoraleLoss: z.number().min(0).max(1).default(0),
  /**
   * 突破した部隊は、そのターンのうち敵の阻止圏の中にいる間は、正面から撃たれても側面から撃たれた扱いになる
   * (敵陣に入り込んで周りから撃たれる。封じ込められると大きな損害を受ける)
   */
  penetratorExposed: z.boolean().default(false),
  /**
   * 戦力の集中:同じ阻止圏に押し入ろうとしている味方(展開済みで、その敵からこの距離以内にいて、敵へ近づく経路を持つ)の
   * 突破の力を、この重みで足し合わせる(重点の形成)。0なら1部隊ずつ判定する
   */
  concentrationRadiusM: z.number().min(0).default(0),
  concentrationWeight: z.number().min(0).max(1).default(0),
  /**
   * 肉薄:目的地がその敵の阻止圏の中にある(その敵を攻める)動きは、敵からこの距離(m)までは突破判定なしで近づける
   * (阻止圏の中なので速度は zoneSpeedMultiplier。近づけば近距離の撃ち合いになる)。これより内へ踏み込む動きと、
   * 敵の脇を抜けて別の場所へ向かう動き(すり抜け)は突破判定。0 なら阻止圏の縁から突破判定
   */
  closeAssaultM: z.number().min(0).default(0),
  /**
   * 対装甲の力で割り引く阻止:装甲の部隊が突破を試みるとき、阻止する側の力を、その部隊が装甲を撃てる度合いで割り引く
   * (対戦車火器のない歩兵は、戦車を阻止圏で止められない)。度合いは、阻止する側の編制表の rangeM での
   * 対装甲の火力 ÷ 対人の火力(突破する側の編制表の装甲厚と貫通力も効く)を fullRatio で割ったもの(上限1、下限 minFactor)。
   * 阻止の力 × (1 − 突破する側の装甲化率 × (1 − 度合い))。省略すれば割り引かない
   */
  antiArmor: z.object({ rangeM: z.number().positive(), fullRatio: z.number().positive(), minFactor: z.number().min(0).max(1) }).optional(),
});

/**
 * 正面幅(frontage.ts)。展開済みの部隊は編制表の frontageM の幅の帯を受け持つ。
 * 幅は一定で、戦力が reducedBelowStrength を割ると reducedMultiplier 倍に縮む
 */
export const FrontageRulesSchema = z.object({
  reducedBelowStrength: z.number().min(0).max(1),
  reducedMultiplier: z.number().min(0).max(1),
  /**
   * 戦闘正面幅:1つの目標を正面から撃つ部隊の正面幅の合計(火力を分けていれば、その割合をかけた幅)が、
   * 目標の正面幅のこの倍数を超えると、正面から撃つ部隊の損害を比例して減らす(あふれた部隊は側面・背後に回らないと効かない)。
   * 省略は上限なし
   */
  combatWidthMultiplier: z.number().positive().optional(),
  /**
   * 並行移動:帯を持つ部隊の移動が、残りの道のり shiftMaxM 以内で、向きの変化(到着後の向き − 今の向き)が
   * shiftMaxTurnDeg 以内なら、向きを保ったまま横・前後へずれ、最後に小さく回る。陣地は失わない
   * (その場で shiftMaxTurnDeg 以内だけ向きを直すのも同じ)。どちらかを省略すると並行移動はしない
   */
  shiftMaxM: z.number().min(0).optional(),
  shiftMaxTurnDeg: z.number().min(0).max(180).optional(),
});

/** 包囲。ターン終了時に判定する */
export const EncirclementRulesSchema = z.object({
  /** 脱出路を調べる方向の数 */
  directions: z.number().int().min(4),
  /** 脱出路の長さ(m)。この距離まで抜けられる方向が1つもなければ包囲 */
  escapeDistanceM: z.number().positive(),
  /** 包囲された部隊が失う士気(ターンごと)。潰走中に包囲されていれば投降して消滅する */
  moraleLoss: z.number().min(0).max(1),
  /**
   * 籠城の限界:包囲された部隊は士気が回復せず、士気がこの値以下になるか、弾薬がこの割合以下になると、
   * 潰走していなくても(死守していても)投降して消滅する
   */
  surrenderMoraleBelow: z.number().min(0).max(1).default(0),
  /**
   * 包囲が途切れたターンに、包囲のターン数をいくつ減らすか。省略すると0に戻す。
   * 隙間が1ターン開いただけで数え直しにならないように、小さい値にする(数が残っている間は士気も回復しない)
   */
  releasePerTurn: z.number().int().min(1).optional(),
  /**
   * 投降するまでに、続けて包囲されているターン数(潰走中も籠城の限界も。省略は1:包囲されたそのターンに投降しうる)。
   * 夜は1ターンが長いので、日をまたぐ包囲は夜1回で数ターン分にあたる
   */
  surrenderAfterTurns: z.number().int().min(1).default(1),
  surrenderAmmoBelow: z.number().min(0).max(1).default(0),
});

/** 霧の濃度(戦闘の設定。両陣営に同じものを適用する) */
export const FogRulesSchema = z
  .object({
    /** 既定の濃度 */
    default: z.string(),
    levels: z.record(
      z.string(),
      z.object({
        name: z.string().min(1),
        /** 探知距離の倍率 */
        detectionRangeMultiplier: z.number().positive(),
        /** 規模推定の誤差の倍率 */
        sizeEstimateErrorMultiplier: z.number().min(0),
        /** 見失った敵(ゴースト)を覚えている時間(時間)。null なら忘れない */
        ghostHours: z.number().positive().nullable(),
      }),
    ),
  })
  .refine((f) => f.default in f.levels, { message: "default の濃度が levels にありません", path: ["default"] });

export const DetectionRulesSchema = z
  .object({
    /** 基本視程(m)。これに天候・地形・姿勢などの倍率をかけたものが探知距離 */
    baseRangeM: z.number().positive(),
    /** 探知距離のこの割合以内なら兵種まで判明 */
    typeIdentifiedRatio: z.number().gt(0).max(1),
    /** 探知距離のこの割合以内なら規模・装備まで判明 */
    fullyIdentifiedRatio: z.number().gt(0).max(1),
    /** 規模推定の誤差(0.2 なら ±20%) */
    sizeEstimateError: z.number().min(0).lt(1),
    /** 見通しの判定で、観測者・目標の地面からの高さ(m) */
    eyeHeightM: z.number().min(0),
    /** 動いている(経路を持つ)目標の見つかりやすさの倍率(探知距離に掛ける)。止まって待つ側が先に見つける */
    movingSignatureMultiplier: z.number().positive().default(1),
    /**
     * 暗視・熱線映像の照準器(冷戦。docs/research/cold-war.md の3.2):編制表の要素の sight を持つ部隊が見る探知距離。
     * visibility:夜・霧・雨で落ちた視界の倍率をこの値まで戻す(下限)。obscurants:煙幕を通す見通しの下限。rangeM:この距離で打ち切る(能動式の赤外線は照らせる距離まで)
     */
    sights: z
      .record(
        z.string(),
        z.object({ visibility: z.number().positive(), obscurants: z.number().min(0).max(1).default(0), rangeM: z.number().positive().optional() }),
      )
      .optional(),
  })
  .refine((d) => d.fullyIdentifiedRatio <= d.typeIdentifiedRatio, {
    message: "fullyIdentifiedRatio は typeIdentifiedRatio 以下にしてください",
  });

export const EntrenchmentRulesSchema = z
  .object({
    minLevel: z.number().int(),
    maxLevel: z.number().int(),
    /**
     * 陣地を築く時間:各段(minLevel+1 〜 maxLevel)に上がるのに要る、展開済みで動かずにいた累計時間(時間)。
     * 例 [0.5, 2, 8]:簡易壕30分、フォックスホール2時間、本格的な陣地8時間。省略すると動かないターンごとに1段
     */
    hoursToLevel: z.array(z.number().min(0)).optional(),
    /**
     * 戦いの途中に築ける陣地の上限(野戦の陣地)。地形・兵科・姿勢の上限がこれを超えても、ここで止まる。
     * 築城の地形(地形の entrenchmentCap がこれより大きい塹壕線・坑道陣地)にいるときだけ maxLevel まで上がる。省略は maxLevel
     */
    fieldMaxLevel: z.number().int().optional(),
  })
  .refine((e) => e.minLevel <= e.maxLevel, { message: "minLevel は maxLevel 以下にしてください" })
  .refine((e) => !e.hoursToLevel || e.hoursToLevel.length === e.maxLevel - e.minLevel, { message: "hoursToLevel の数は段の数と同じにしてください" });

/** 練度。部隊ごと(シナリオの配置・増援)に段階を指定し、効果はここで定義する */
export const TrainingRulesSchema = z
  .object({
    /** 指定のない部隊の段階 */
    default: z.string(),
    levels: z.record(
      z.string(),
      z.object({
        name: z.string().min(1),
        /** 撃つときの火力の倍率 */
        firepowerMultiplier: z.number().positive(),
        /** 撃たれたときの士気の減り方の倍率 */
        moraleDamageTakenMultiplier: z.number().positive(),
        /** 突破の力・阻止の力の倍率 */
        breakthroughMultiplier: z.number().positive(),
        /**
         * 命令が効き始めるまでの遅れ(分)。それまでは前の命令のまま動く(昼だけ。省略は0)。
         * 訓練の浅い部隊は、命令が届いて動き出すまでに時間がかかり、攻撃の足並みがそろわない
         */
        orderDelayMinutes: z.number().min(0).default(0),
        /** 観測側としての探知距離の倍率(省略は1)。経験のある部隊は敵を早く見つける(先手を取りやすい) */
        visionMultiplier: z.number().positive().default(1),
      }),
    ),
  })
  .refine((t) => t.default in t.levels, { message: "default の練度が levels にありません", path: ["default"] });

/** 橋の爆破と修理(司令部コマンド)、空襲で橋が落ちること */
const BridgeRulesSchema = z.object({
  /** 爆破・修理を頼むには、橋からこの距離(m)以内に自軍の部隊(潰走していない)がいる */
  workRangeM: z.number().positive(),
  /** 爆破が成功する確率 */
  demolitionSuccess: z.number().min(0).max(1),
  /** 修理にかかる時間(時間)。橋のそばに自軍がいて、近くに敵がいないあいだだけ進む */
  repairHours: z.number().positive(),
  /** 修理が進むのは、橋からこの距離(m)以内に敵(潰走していない)がいないとき */
  repairClearM: z.number().positive(),
  /** 空襲1回で、着弾範囲の中の橋が落ちる確率 */
  airStrikeChance: z.number().min(0).max(1),
  /** 橋のそば(workRangeM)に自軍の工兵の要素のある部隊がいるときの爆破の成功の確率(省略は demolitionSuccess のまま) */
  engineerDemolitionSuccess: z.number().min(0).max(1).optional(),
  /** 橋のそばに自軍の工兵の要素のある部隊がいるときの修理の速さの倍率(省略は1) */
  engineerRepairMultiplier: z.number().positive().optional(),
});

/**
 * 装備編成(武器の開発・連隊テンプレート)。ルールパックごとに、開発できる武器の型と調整できる値の範囲(時代の上限)、
 * 武器・編制表の点数の式、テンプレートの上限を決める
 */
const DesignParamSchema = z
  .object({
    name: z.string().min(1),
    /** 単位(表示用。例 "mm"、"口径") */
    unit: z.string().default(""),
    min: z.number(),
    max: z.number(),
    /** 基準の値。元の武器(reference)はこの値のときの性能 */
    default: z.number().positive(),
    step: z.number().positive().default(1),
  })
  .refine((p) => p.min > 0 && p.min <= p.default && p.default <= p.max, { message: "0 < min ≦ default ≦ max にしてください" });

/** 調整の効き方:値が基準の何倍かを exponent 乗して、target に掛ける(例 口径が1.2倍で exponent 1.5 なら 1.2^1.5 倍) */
const DesignEffectSchema = z.object({
  target: z.enum(["power", "range", "penetration", "ammoPerMin", "suppression", "antiAir"]),
  param: z.string().min(1),
  exponent: z.number(),
});

const DesignArchetypeSchema = z
  .object({
    name: z.string().min(1),
    description: z.string().optional(),
    /** 元の武器(調整する値が基準のときの性能。武器パックの武器と同じ形) */
    reference: z.object({
      bands: z.array(z.object({ maxRangeM: z.number().positive(), power: z.number().min(0), penetrationMm: z.number().positive().optional() })).min(1),
      effectiveness: z.object({ soft: z.number().min(0), armored: z.number().min(0) }),
      indirect: z.boolean(),
      ammoPerMin: z.number().min(0),
      suppression: z.number().min(0).default(1),
      antiAir: z.number().min(0).default(0),
    }),
    params: z.record(z.string(), DesignParamSchema),
    effects: z.array(DesignEffectSchema),
  })
  .superRefine((a, ctx) => {
    a.effects.forEach((e, i) => {
      if (!(e.param in a.params)) ctx.addIssue({ code: "custom", path: ["effects", i, "param"], message: `調整する値 "${e.param}" が params にありません` });
    });
  });

export const DevelopmentRulesSchema = z.object({
  /**
   * 点数の式。武器 = 火力の積分(各射程帯の 火力 × 帯の幅km × (非装甲の効き目×softWeight + 装甲の効き目×armoredWeight×(1 + 最大の貫通力mm×penetrationPerMm)))
   * × firepowerPerKm(間接射撃は × indirectMultiplier)+ 対空の力 × antiAirPoint。
   * 編制表 = 要素ごとに 数 × (elementBase + 耐久 × hitPoint + 装甲厚の平均mm × armorPerMm + 武器の点数 × 数)
   * + 弾薬の携行備蓄t × ammoPerT + 燃料の携行備蓄t × fuelPerT
   */
  cost: z.object({
    firepowerPerKm: z.number().min(0),
    softWeight: z.number().min(0),
    armoredWeight: z.number().min(0),
    indirectMultiplier: z.number().min(0),
    penetrationPerMm: z.number().min(0),
    antiAirPoint: z.number().min(0),
    elementBase: z.number().min(0),
    hitPoint: z.number().min(0),
    armorPerMm: z.number().min(0),
    ammoPerT: z.number().min(0),
    fuelPerT: z.number().min(0),
  }),
  /** 連隊テンプレートの上限 */
  template: z.object({
    /** 要素の数(count の合計)の上限 */
    maxElements: z.number().int().positive(),
    /** 要素1つの耐久の範囲 */
    hitPoints: z.object({ min: z.number().positive(), max: z.number().positive() }),
    /** 要素1つが持てる武器の数(count の合計)の上限 */
    maxWeaponsPerElement: z.number().int().positive(),
    /** 装甲厚の上限(mm) */
    maxArmorMm: z.number().positive(),
  }),
  /** 開発できる武器の型 */
  archetypes: z.record(z.string(), DesignArchetypeSchema),
  /**
   * おまかせ編成の方針。点数の上限の中で、陣営の差し替えられる部隊の導出値(下の重み)が大きくなるように組む。
   * 重みは、元の値からの伸び(対数)に掛ける:soft=300mの対人の火力、armored=300mの対装甲の火力(携行対戦車火器も入る)、long=1000mの火力、hitPoints=耐久
   */
  autoStyles: z
    .record(
      z.string(),
      z.object({
        name: z.string().min(1),
        description: z.string().optional(),
        weights: z.object({ soft: z.number().min(0), armored: z.number().min(0), long: z.number().min(0), hitPoints: z.number().min(0) }),
      }),
    )
    .default({}),
  /** おまかせ編成で武器を付け替えるときの、重い型・軽い型の値(基準から上限・下限までのこの割合だけ動かす) */
  autoWeaponStep: z.number().gt(0).max(1).default(0.5),
  /** おまかせ編成で中隊の数を増減できる幅(元の数に対する割合。少なくとも±1) */
  autoMaxChange: z.number().min(0).max(1).default(0.34),
  /**
   * 配属(戦いの前に、ある部隊の中隊を別の部隊に付ける)。fromBranches の兵科の部隊から、toBranches の兵科の部隊へ。
   * 1つの部隊に付けられる中隊は maxPerHost まで。省略すると配属できない
   */
  attachment: z.object({ fromBranches: z.array(z.string()), toBranches: z.array(z.string()), maxPerHost: z.number().int().positive() }).optional(),
  /** おまかせ編成で、元より下がる値をこの倍に重く数える(大きく削ってほかを伸ばす引き換えを抑える) */
  autoLossWeight: z.number().min(1).default(2),
});

/** 艦艇の陣形:撃つ・受ける方位ごとの倍率(艦首=針路の前 ±bowHalfArcDeg、艦尾=後ろ ±sternHalfArcDeg、そのほかは舷側) */
const ArcMultipliersSchema = z.object({ bow: z.number().min(0), beam: z.number().min(0), stern: z.number().min(0) });

export const NavalFormationSchema = z.object({
  name: z.string().min(1),
  /** 移動の速さへの倍率 */
  speedMultiplier: z.number().positive().default(1),
  /** 撃つ側:目標がいる方位(自分の針路から見て)ごとの火力の倍率。単縦陣は舷側が大きく、艦首・艦尾は前後の艦が射線をふさいで小さい */
  fire: ArcMultipliersSchema,
  /** 受ける側:撃ってくる相手の方位(自分の針路から見て)ごとの損害の倍率。単縦陣を艦首から撃たれる(T字を描かれる)と大きい */
  damageTaken: ArcMultipliersSchema,
  /** 対空射撃の力への倍率(輪形陣は大きい) */
  antiAirMultiplier: z.number().min(0).default(1),
  /** 航空攻撃で受ける損害への倍率(輪形陣は主力の艦を囲んで守る) */
  airDamageTakenMultiplier: z.number().positive().default(1),
  /**
   * 1隻ずつの艦の戦隊での持ち場:column=旗艦の後ろに一列、abreast=旗艦の左右に交互に横一列、ring=旗艦(主力)を中心に円く囲む。
   * spacingM は隣の艦との間隔(輪形陣は半径)。1隻ずつの艦(編制表の ship)では、火力・受ける損害の方位の倍率は使わず、
   * 撃つ方位へ向けられる砲の数と持ち場の並びで決まる
   */
  station: z.object({ kind: z.enum(["column", "abreast", "ring"]), spacingM: z.number().positive() }).default({ kind: "column", spacingM: 600 }),
});

/**
 * 海戦の可変長のターン(docs/naval-design.md の1)。艦のいるシナリオでは、ターンの途中で出来事が起きたら、その小ステップの終わりでターンを止める
 * (時計の上のターンの区切りは変わらず、残りは次の命令の後に続ける)。minSeconds より前には止めない。
 * newContact:どちらかの陣営が新しい敵の艦を見つけた(reacquireMinutes より長く見失っていた艦も新しいと数える)。torpedoSighted:雷跡が見えた。
 * heavyHit:艦がこのターンの始めから浮力をこの割合以上失った。shipLost:艦が沈んだ。airAttack:航空隊が艦への攻撃を始めた
 */
export const SeaTurnSchema = z.object({
  notes: z.string().optional(),
  minSeconds: z.number().min(0),
  reacquireMinutes: z.number().min(0).default(10),
  newContact: z.boolean().default(true),
  torpedoSighted: z.boolean().default(true),
  heavyHit: z.number().gt(0).max(1).optional(),
  shipLost: z.boolean().default(true),
  airAttack: z.boolean().default(true),
});

/** 艦の運動(艦種ごと):旋回の直径(m、全速で舵いっぱい)と、加速・減速(ノット毎分) */
export const ShipHandlingSchema = z.object({
  turnDiameterM: z.number().positive(),
  accelKnPerMin: z.number().positive(),
  decelKnPerMin: z.number().positive(),
});

/** 交戦の距離の帯(戦隊の主砲の最大射程に対する割合) */
const EngageBandSchema = z.object({ min: z.number().min(0), max: z.number().positive() });

/**
 * 戦隊の命令と艦の動き(docs/naval-design.md の2・3)。
 * speeds:速力の段(停止・微速・巡航・戦闘・全速)ごとの、最大速力に対する割合。handling:艦種ごとの運動(byType になければ default)。
 * engageBands:交戦の距離の帯(詰める・保つ・開く)。avoidM:前方のこの距離の内の艦から舵を切って離れる。
 * arriveM:向かう点にこの距離まで来たら着いたとする
 */
export const SeaMotionSchema = z.object({
  notes: z.string().optional(),
  speeds: z.object({ stop: z.number().min(0), slow: z.number().min(0), cruise: z.number().min(0), battle: z.number().min(0), flank: z.number().min(0) }),
  handling: z.object({ default: ShipHandlingSchema, byType: z.record(z.string(), ShipHandlingSchema).default({}) }),
  engageBands: z.object({ close: EngageBandSchema, hold: EngageBandSchema, open: EngageBandSchema }),
  avoidM: z.number().positive().default(350),
  arriveM: z.number().positive().default(1000),
  /** 単縦陣の艦の間隔(m。陣形の station.spacingM がなければ) */
  columnSpacingM: z.number().positive().default(600),
  /** 回避運動:之字の振れ(度)と1往復の分 */
  evade: z.object({ swingDeg: z.number().min(0), periodMinutes: z.number().positive(), speedMultiplier: z.number().positive() }).default({ swingDeg: 30, periodMinutes: 6, speedMultiplier: 0.9 }),
});

/**
 * 任務部隊(複数の戦隊をまとめて動かす。docs/naval-design.md の13)。
 * dispositions:配備の型。column=戦隊を順に後ろへつなぐ単縦の戦列(gapM=前の戦隊の最後の艦との間)。
 * stations=基準の戦隊からの持ち場(基準の戦隊の針路から見た方位と距離)。持ち場は役割の合うものから順に割り当て、合うものがなければ役割のないもの・残りのものへ。
 * roles:戦隊の役割(戦策)。torpedoAttackM があれば、その距離の内に敵の艦が見え、撃てる魚雷があると持ち場を離れて雷撃し(雷撃の距離の帯 torpedoBand=魚雷の射程に対する割合)、撃ち終えると持ち場へ戻る。
 * signals:任務部隊の命令(配備・役割・基準の戦隊の変針)が隷下の戦隊に届くまでの秒。旗・発光の信号か艦隊無線か(シナリオの rules.navalSignals)、夜・寄り合いの艦隊の倍率
 */
export const TaskForceRulesSchema = z.object({
  dispositions: z.record(
    z.string(),
    z.object({
      name: z.string().min(1),
      kind: z.enum(["column", "stations"]),
      gapM: z.number().positive().default(1500),
      slots: z.array(z.object({ role: z.string().min(1).optional(), bearingDeg: z.number(), distM: z.number().min(0) })).default([]),
    }),
  ),
  roles: z.record(
    z.string(),
    z.object({
      name: z.string().min(1),
      torpedoAttackM: z.number().positive().optional(),
      torpedoBand: z.object({ min: z.number().min(0), max: z.number().positive() }).default({ min: 0.3, max: 0.5 }),
    }),
  ),
  /** 役割を書かなかった戦隊の役割:駆逐艦(と軽巡)の戦隊で魚雷を持つものは torpedo、空母は carrier、ほかは main */
  defaultRoles: z.object({ torpedo: z.string().min(1), carrier: z.string().min(1), main: z.string().min(1) }),
  signals: z.object({
    flagSec: z.number().min(0),
    radioSec: z.number().min(0),
    nightMultiplier: z.number().min(1).default(1),
    mixedMultiplier: z.number().min(1).default(1),
    /** この角度(度)を超えて基準の戦隊が変針すると、信号で隷下に知らせる */
    courseChangeDeg: z.number().min(0).default(15),
  }),
  /** 持ち場からこの距離(m)の内にいれば、基準の戦隊と同じ針路・速さで進む */
  stationKeepM: z.number().positive().default(800),
  /** 合同できる距離(m。基準の戦隊の先頭の艦どうし) */
  mergeRadiusM: z.number().positive().default(10000),
});
export type TaskForceRules = z.infer<typeof TaskForceRulesSchema>;

export const NavalRulesSchema = z
  .object({
    /** 任務部隊(複数の戦隊をまとめて動かす。省略は任務部隊なし) */
    taskForces: TaskForceRulesSchema.optional(),
    /** 可変長のターン(省略は決まった長さのまま。ユーザー判断で今は使わない) */
    turn: SeaTurnSchema.optional(),
    /** 海戦の1ターンの長さ(秒)。艦のいるシナリオは、このターンの長さでなければ読み込まない(ユーザー判断で20分を守る) */
    turnSeconds: z.number().positive().optional(),
    /** 戦隊の命令と艦の動き(省略は前の動き。作り直しの間だけ) */
    motion: SeaMotionSchema.optional(),
    /** 艦と航空隊だけの戦いで、どちらの陣営からも敵の艦が見えなくなってこの分が過ぎたら、海戦を終える(省略は終えない) */
    endAfterNoContactMinutes: z.number().positive().optional(),
    /** 艦の損害(当たった場所。sea/damage.ts) */
    damage: SeaDamageSchema.optional(),
    /** 射撃の解(sea/gunnery.ts) */
    fireControl: SeaFireControlSchema.optional(),
    formations: z.record(z.string(), NavalFormationSchema),
    defaultFormation: z.string().min(1),
    /** 陣形を変えるのにかかる時間(秒)。変えている間は前の陣形のまま */
    changeSeconds: z.number().min(0),
    bowHalfArcDeg: z.number().min(0).max(90).default(45),
    sternHalfArcDeg: z.number().min(0).max(90).default(45),
    /** 魚雷を撃てる時間(分。戦隊ごとの合計)。撃ち尽くすと、その戦いの中では積み直せない */
    torpedoSalvoMinutes: z.number().min(0).default(6),
    /** 艦艇どうしの、目で見つけられる距離の基本(m。檣楼の見張り。天候・夜の視界の倍率がかかる)。陸の探知の基本距離の代わり */
    surfaceDetectionRangeM: z.number().positive().default(20000),
    /**
     * 1隻ずつの艦の損傷:失った戦力(浮力)1あたりの速力の低下の割合と、速力の下限(倍率)。
     * 戦隊の旗艦は、戦隊のいちばん遅い艦の速さに stationSpeedMargin を掛けた速さまでに抑える(ほかの艦が持ち場に追いつけるように)
     */
    shipDamage: z.object({ speedLossPerDamage: z.number().min(0).default(0.6), minSpeedMultiplier: z.number().min(0).max(1).default(0.15) }).default({}),
    stationSpeedMargin: z.number().gt(0).max(1).default(0.9),
    /**
     * 艦の乗員(陸の部隊の士気・疲労の決まりの代わり)。routs:艦は潰走しない(退くのは指揮の判断)。fatigue:陸の疲労を艦にかけない。
     * shakenAccuracyMultiplier:士気が動揺の線を下回った艦の砲・発射管の力の倍率(陸の動揺の火力の倍率の代わり)。
     * 艦には士気・隊形・陣地による受ける損害の倍率をかけない(装甲は乗員の士気で薄くならない)
     */
    crew: z
      .object({
        routs: z.boolean().default(false),
        fatigue: z.boolean().default(false),
        shakenAccuracyMultiplier: z.number().min(0).max(1).default(0.85),
        /** 大破した艦は戦列を離れる(breakoff.ts):戦力がこれを下回り、見えている敵の艦が breakOffContactM の内にいれば、敵から離れる向きへ breakOffRunM 走る。省略は離れない */
        breakOffBelow: z.number().min(0).max(1).optional(),
        breakOffContactM: z.number().positive().default(20000),
        breakOffRunM: z.number().positive().default(8000),
        /** 自沈できる艦:戦力がこれを下回るか、動けない(速力0)艦。省略は 0.25 */
        scuttleBelow: z.number().min(0).max(1).default(0.25),
        /** 退避群の速さ:最大速力 ×(retiringSpeedFloor +(1 − retiringSpeedFloor)× 群れのいちばん低い戦力)。傷ついた艦は逃げ足も落ちる */
        retiringSpeedFloor: z.number().min(0).max(1).default(1),
        /** 暗いときは、初めて撃たれてからこの時間(分)は戦列を離れる判断をしない(夜の奇襲の直後は艦長が状況をつかめない)。省略は0 */
        breakOffDelayDarkMinutes: z.number().min(0).default(0),
        /**
         * 退避した艦が脱出路から去るとき、帰り道で沈む(手当てが追いつかない・敵の追撃・自沈)確率:
         * maxChance ×(below − 戦力)÷ below(戦力が below 以上なら沈まない)。沈んだ艦は損耗に数える
         */
        retiredSink: z.object({ below: z.number().min(0).max(1), maxChance: z.number().min(0).max(1) }).optional(),
      })
      .default({}),
    /** 持ち場からこの距離(m)以内なら、持ち場についている(動かない) */
    stationToleranceM: z.number().positive().default(150),
    /**
     * 落伍と合流:損傷で、戦隊の速さ(いちばん遅い艦の無傷の速さ)× straggleSpeedRatio より遅くなった艦は、戦隊を離れる(旗艦の行き先へ自分の速さで進む)。
     * 離れた艦は、旗艦から rejoinRadiusM 以内で止まっていて、遅すぎなければ戦隊に戻る
     */
    straggleSpeedRatio: z.number().min(0).max(1).default(0.75),
    rejoinRadiusM: z.number().positive().default(1500),
    /**
     * 砲戦(1隻ずつの艦どうしで、武器に naval がある艦砲)。省略すると、陸と同じ火力の式で撃つ。
     * 1門の命中の数 = 発射の数 × 命中の確率。命中の確率 = 距離の表(hitChance。基準の大きさの艦に)× 射撃の修正(同じ目標を撃ち続けた時間。
     * rangingStart から rangingMinutes で1まで)×(目標の基準排水量 ÷ sizeReferenceT)^sizeExponent × 撃つ側の火力の倍率(練度・指揮官・制圧)× 艦の射撃指揮。
     * 当たった弾は、距離の表(deckShare)の割合で甲板に、残りは舷側に当たる。抜ければ浮力を coefficient × 弾の重さ^exponent 失い、
     * 抜けなければその nonPenetratingDamage 倍。抜けた弾は確率で火災・浸水(舷側だけ)・砲の損失を起こす。
     * 火災・浸水は1分ごとに浮力を削り、応急(damageControlPerMin × 練度の火力の倍率)で減る。浸水は速力も落とす
     */
    /**
     * 走る魚雷(1隻ずつの艦の発射管で、武器に torpedoRun があるもの)。省略すると陸と同じ火力の式で撃つ。
     * 見えている敵の艦が、射程の launchRangeShare 以内で発射管を向けられる方位に入ると、向けられる数だけ1斉射を撃つ(次発装填があれば reloadMinutes 後にもう1度)。
     * 魚雷は目標の未来位置へ、1本あたり spreadDegPerTorpedo の扇に開いて雷速で走り、射程で沈む。敵の艦の前を通ると、1本ごとに
     * (艦の幅 hitHalfWidthM ×(排水量 ÷ 1万トン)^1/3 × 2 ÷ その距離の扇の幅)× aimChance × 信頼性 で当たる。
     * 1本の損害は coefficient × 炸薬^exponent の浮力と、浸水 floodPerHit
     */
    torpedoes: z
      .object({
        launchRangeShare: z.number().gt(0).max(1),
        spreadDegPerTorpedo: z.number().positive(),
        hitHalfWidthM: z.number().positive(),
        aimChance: z.number().min(0).max(1),
        /** 雷速と命中:(雷速 ÷ referenceKn)^exponent を当たりに掛ける(遅い魚雷は走る間に目標の動きの読みがずれ、かわされやすい)。省略は1 */
        speedHit: z.object({ referenceKn: z.number().positive(), exponent: z.number().min(0) }).optional(),
        reloadMinutes: z.number().min(0),
        damage: z.object({ coefficient: z.number().positive(), exponent: z.number().positive() }),
        floodPerHit: z.number().min(0).max(1),
        /**
         * 雷跡を見て避ける:向かってくる斉射が spotRangeM(× 雷跡の見えやすさ × 視界の倍率)の内に見えると、艦は魚雷と同じ向きへ艦尾を向けて runM 走り
         * (minutes 分。終われば前の命令に戻る)、その斉射の当たりは hitMultiplier 倍。避けている間は射撃の修正をやり直す。動力の止まった艦は避けられない
         */
        /** 雷撃して反転:撃った後に敵から離れる向きへ走る距離(m) */
        turnAwayM: z.number().positive().default(5000),
        /** 雷撃して反転のときに撃つ距離(射程の割合。省略は射程いっぱい) */
        /** 次発装填は撃ち合っていない(その刻みに砲を撃たず、撃たれもしない)間にしか進まない。省略は撃ち合いの最中も進む */
        reloadWhenQuiet: z.boolean().default(false),
        /** reloadWhenQuiet のとき、見えている敵の艦がこの距離(m)の内にいる間も装填が進まない(戦場を離れてから装填する)。省略は撃ち合いだけを見る */
        reloadQuietRangeM: z.number().positive().optional(),
        turnAwayLaunchShare: z.number().gt(0).max(1).default(1),
        /** 肉薄雷撃(戦隊の命令の torpedoes: "close"):魚雷の狙う点までこの距離(m)に詰めるまで撃たない。撃ったら反転 */
        closeLaunchM: z.number().positive().default(4000),
        /** 肉薄雷撃を命じられる戦隊の旗艦の艦種 */
        closeAttackLeaders: z.array(z.string()).default(["heavy_cruiser", "light_cruiser", "destroyer"]),
        /** 暗いとき(naval.sighting.darkBelow 以下)は、この距離(m)より遠くへは撃たない(夜戦の雷撃は見える近さで撃つ)。省略は射程の割合だけ */
        nightLaunchMaxM: z.number().positive().optional(),
        /** 目標の選び方:届く敵の艦のうち、大きさ(排水量 ÷ 1万トン)^targetSizeExponent ÷ (1 + 距離 ÷ 5km) の大きいもの。省略は0(いちばん近い艦) */
        targetSizeExponent: z.number().min(0).default(0),
        evasion: z.object({ spotRangeM: z.number().positive(), runM: z.number().positive(), minutes: z.number().positive(), hitMultiplier: z.number().min(0).max(1) }).optional(),
      })
      .optional(),
    /**
     * 対艦誘導弾(武器に missile があるもの。CW6、sea/missile.ts、docs/research/cold-war.md の12)。省略すると誘導弾は撃たない。
     * 陣営の誰か(艦・航空隊・触接)が知っている敵の艦が射程の launchRangeShare 以内にいれば、艦は reloadMinutes ごとに salvoPerShip 発ずつ撃つ
     * (同じ目標へ飛んでいる誘導弾が maxInFlightPerTarget 発に達したら控える)。誘導弾は撃ったときの未来位置へ飛び、そこで探知の円錐 seekerConeDeg の内の
     * いちばん大きな艦(敵味方を見分けない。撃った陣営の艦は除く)を捉える。艦の誘導弾への備え(編制表の ship.missileDefense)が飛ぶ間に撃ち落とし、
     * 海面すれすれの誘導弾は seaSkimmerHorizonM より近くでしか艦隊の防空(area)に撃たれず、その見込みは seaSkimmerAreaMultiplier 倍。
     * 着いた誘導弾は、チャフを持つ艦には chaffDecoy の見込みでそれ、残りは terminalHit × 信頼性で当たる。1発の損害は弾頭の重さ × warheadKgMultiplier の砲弾として数え、
     * 残った燃料で fireChance の見込みでさらに火災
     */
    missiles: z
      .object({
        launchRangeShare: z.number().gt(0).max(1).default(0.9),
        salvoPerShip: z.number().int().positive().default(2),
        reloadMinutes: z.number().min(0).default(2),
        maxInFlightPerTarget: z.number().int().positive().default(6),
        seekerConeDeg: z.number().positive().default(30),
        targetSizeExponent: z.number().min(0).default(1),
        seaSkimmerHorizonM: z.number().positive().default(20000),
        seaSkimmerAreaMultiplier: z.number().min(0).default(0.6),
        chaffDecoy: z.number().min(0).max(1).default(0.3),
        terminalHit: z.number().min(0).max(1).default(0.8),
        warheadKgMultiplier: z.number().positive().default(3),
        deckShare: z.number().min(0).max(1).default(0.2),
        fireChance: z.number().min(0).max(1).default(0.5),
      })
      .optional(),
    /** 夜の海戦:撃った艦は、発砲の光でこの距離(m)まで見える(照明弾・探照灯もここにまとめる) */
    flashRangeM: z.number().positive().optional(),
    /**
     * 艦を見つける見張り・電探の決まり(省略すると陸と同じ:動いている目標は見つかりやすい)。
     * wake:暗いとき(視界の倍率が darkBelow 以下)の艦の見つかりやすさを、動いているかでなく速さ(ノット)で決める(航跡・艦首の波。表の間は直線で補う)。昼は 1。陸の movingSignatureMultiplier の代わり。
     * landBackdrop:見る艦から見て目標の向こう rangeM 以内に陸があると、陸影にまぎれて目で見つけにくい(visualMultiplier)。空から見るときは効かない。
     * radarLand:目標から nearLandM 以内に陸があると、陸の反射で電探の届く距離が clutterMultiplier 倍。見る艦と目標の間に陸があると電探は届かない(blocks)
     */
    /** 見分け:電探の反応だけの艦は、minutes × 練度ごとの倍率(byTraining。練度の ID ごと、省略は1)の間追ってから撃つ(identify.ts) */
    /** 艦が取れる姿勢(省略はすべて)。陸の姿勢(死守・伏撃など)を艦に取らせない */
    stances: z.array(z.string()).optional(),
    /**
     * 煙幕と局地のスコール(目で見るのをさえぎる雲)。煙幕を張る艦は1分ごとに後ろへ雲(半径 radiusM、leftMinutes 分で消える)を残す。
     * 雲を通る見通し・雲の中の艦は、目で見る距離が visualMultiplier 倍(煙幕は 0 でさえぎる)。電探と空からは煙幕を通して見える。
     * スコールはシナリオの squalls に書き、visualMultiplier は squallVisualMultiplier
     */
    smoke: z
      .object({
        radiusM: z.number().positive(),
        leftMinutes: z.number().positive(),
        visualMultiplier: z.number().min(0).max(1),
        squallVisualMultiplier: z.number().min(0).max(1),
        /** スコールを通す・スコールの中の目標への電探の届く距離の倍率(雨の反射でかすむ)。省略は1(電探は雨を通す) */
        squallRadarMultiplier: z.number().min(0).max(1).optional(),
      })
      .optional(),
    /**
     * 艦種の取り違え:兵種まで見えた(規模はまだ)敵の艦を、chance の確率で as の艦種と報告する(利根4号機の「巡洋艦5・駆逐艦5」、サマール沖の
     * 護衛空母を正規空母と見たことなど)。規模まで見えると本当の艦種になる。carrierTypes の艦種と報告されたら空母と見なす
     */
    misidentification: z
      .object({ chance: z.number().min(0).max(1), as: z.record(z.string(), z.string()), carrierTypes: z.array(z.string()).default(["carrier", "light_carrier"]) })
      .optional(),
    /**
     * 照明(探照灯):暗いとき、探照灯のある艦(編制表の ship.searchlightM)は、撃てる状態ならその距離の内のいちばん近い敵の艦を照らす。
     * 照らされた艦は発砲の光と同じく遠くから見え(naval.flashRangeM)、測距・照準がすぐ合うので射撃の修正は済んだものとし(rangingComplete)、砲の命中は hitMultiplier 倍。
     * 照らした艦も光で居場所が見える。省略は照らさない
     */
    illumination: z.object({ rangingComplete: z.boolean().default(true), hitMultiplier: z.number().positive().default(1), notes: z.string().optional() }).optional(),
    /**
     * 戦闘配置:シナリオで unready の艦は、乗員が持ち場についていない(警戒配備の緩み)。敵の艦を見つけてから
     * minutes ÷ 練度の火力の倍率 の間、砲も魚雷も撃てない。味方が撃たれていても、自分で敵を目で見つけるか当たるまでは始まらず、それまでは命令も受けない(哨戒を続ける)
     * (サボ島沖でキャンベラは1発も撃てずに航行不能、北方部隊は南の砲声を味方の撃ち合いと思った)。省略は使わない
     */
    battleStations: z.object({ minutes: z.number().min(0), notes: z.string().optional() }).optional(),
    /** 潜水艦の深さ・電池・探知と、簡単な対潜戦(sea/submarine.ts、docs/research/submarines.md)。省略は潜水艦を使わない */
    submarines: SubmarineRulesSchema.optional(),
    identification: z.object({ minutes: z.number().min(0), byTraining: z.record(z.string(), z.number().min(0)).default({}) }).optional(),
    sighting: z
      .object({
        wake: z.array(z.object({ knots: z.number().min(0), multiplier: z.number().positive() })).min(1),
        /** 航跡が効く暗さ:視界の倍率(夜・天候)がこれ以下のとき。昼は艦の見つかりやすさを変えない */
        darkBelow: z.number().min(0).max(1).default(0.5),
        landBackdrop: z.object({ rangeM: z.number().positive(), visualMultiplier: z.number().positive() }).optional(),
        radarLand: z.object({ nearLandM: z.number().positive(), clutterMultiplier: z.number().positive(), blocks: z.boolean().default(true) }).optional(),
      })
      .optional(),
    gunnery: z
      .object({
        /** 電探の反応だけの目標(目では見えていない)を撃つときの命中の倍率 */
        radarOnlyHitMultiplier: z.number().min(0).max(1).default(0.4),
        /**
         * 突き抜け:徹甲弾が、抜ける厚さの armorRatio 倍以上で装甲(なければ 1mm)を抜き、弾の重さ(kg)÷ 目標の排水量(t)が shellToDisplacement 以上なら、
         * 炸裂せずに抜けて損害は damageMultiplier 倍(戦艦の主砲・重巡の主砲が駆逐艦に当たったとき)。省略は突き抜けない
         */
        overpenetration: z.object({ armorRatio: z.number().positive(), shellToDisplacement: z.number().positive(), damageMultiplier: z.number().min(0).max(1) }).optional(),
        /**
         * 艦砲の目標の選び方(1隻ずつの艦どうし)。砲ごとに、射程の内の艦へ 重み = 大きさ^(sizeExponent × 弾の重さの比) ÷ (1 + 距離 ÷ distanceScaleM) で割り振る。
         * 大きさ = 目標の排水量 ÷ sizeReferenceT、弾の重さの比 = min(1, 弾の重さ ÷ heavyShellKg)。主砲は大きな艦へ、副砲・小さな砲は近い艦へ向く。
         * 撃ち続けている目標(射撃の修正の続き)は keepTargetWeight 倍。省略は陸と同じ(combat.targetPriority)
         */
        targetPriority: z
          .object({
            distanceScaleM: z.number().positive(),
            sizeExponent: z.number().min(0),
            heavyShellKg: z.number().positive(),
            keepTargetWeight: z.number().min(1).default(1),
          })
          .optional(),
        /** 夜の砲戦の命中の倍率(暗いとき。発砲の光・探照灯で見えている目標にも。電探だけの目標の倍率と掛け合わせる) */
        nightHitMultiplier: z.number().min(0).max(1).default(1),
        /** 射撃用の電探(編制表の fireControlRadar)のある艦の、電探の反応だけの目標への命中の倍率と、射撃の修正にかかる時間の倍率(艦級で上書きできる) */
        fireControlRadar: z.object({ radarOnlyHitMultiplier: z.number().min(0).max(1).default(0.7), rangingMultiplier: z.number().positive().default(0.5) }).default({}),
        /**
         * 弾:砲の群れの apPerGun・hePerGun を数えて撃つ。徹甲弾を先に使い、尽きたら榴弾。榴弾は抜ける厚さが hePenetrationMultiplier 倍で、火災は heFireMultiplier 倍。
         * 対地砲撃の榴弾を揚弾していた艦(heLoaded)は、艦を switchMinutes 撃ってから徹甲弾に替わる。
         * rofByRange:遠いほど弾着を見てから次を撃つので、発射の速さが落ちる(距離の表。弾も命中もその分だけ減る)
         */
        /**
         * 動力の停止:抜けた弾 1発・魚雷 1本・甲板を抜けた爆弾 1発ごとに、確率で機関・電路が止まる。止まっている間(minutes ÷ 練度の火力の倍率)は
         * 速さが speedMultiplier 倍、電探(捜索・射撃用)が使えず、砲の命中が accuracyMultiplier 倍(各砲塔の照準で撃つ)。応急で戻る
         */
        powerLoss: z
          .object({
            perPenetratingHit: z.number().min(0).max(1),
            perTorpedoHit: z.number().min(0).max(1),
            perBombHit: z.number().min(0).max(1),
            minutes: z.number().positive(),
            speedMultiplier: z.number().min(0).max(1),
            accuracyMultiplier: z.number().min(0).max(1),
          })
          .optional(),
        ammo: z
          .object({
            hePenetrationMultiplier: z.number().min(0).max(1).default(0.2),
            heFireMultiplier: z.number().min(0).default(2),
            switchMinutes: z.number().min(0).default(15),
            rofByRange: z.array(z.object({ rangeM: z.number().min(0), multiplier: z.number().positive() })).min(1).default([{ rangeM: 0, multiplier: 1 }]),
          })
          .default({}),
        hitChance: z.array(z.object({ rangeM: z.number().min(0), chance: z.number().min(0).max(1) })).min(1),
        rangingMinutes: z.number().positive(),
        rangingStart: z.number().min(0).max(1),
        sizeReferenceT: z.number().positive(),
        sizeExponent: z.number().min(0),
        deckShare: z.array(z.object({ rangeM: z.number().min(0), share: z.number().min(0).max(1) })).min(1),
        damagePerShell: z.object({ coefficient: z.number().positive(), exponent: z.number().positive() }),
        nonPenetratingDamage: z.number().min(0).max(1),
        fireChance: z.object({ penetrating: z.number().min(0).max(1), nonPenetrating: z.number().min(0).max(1) }),
        fireStep: z.number().min(0).max(1),
        floodChance: z.number().min(0).max(1),
        floodStep: z.number().min(0).max(1),
        gunLossChance: z.number().min(0).max(1),
        gunLossStep: z.number().min(0).max(1),
        fireDamagePerMin: z.number().min(0),
        floodDamagePerMin: z.number().min(0),
        damageControlPerMin: z.number().min(0),
        floodSpeedLoss: z.number().min(0).max(1),
        /** 火災がこれを超えると応急が追いつかず、1分あたり runawayFireGrowthPerMin ずつ燃え広がる(省略は燃え広がらない) */
        runawayFireAbove: z.number().min(0).max(1).optional(),
        runawayFireGrowthPerMin: z.number().min(0).default(0),
        /** 空母の火災の損害の倍率(航空燃料・爆弾・魚雷が燃え広がる)。省略は1 */
        carrierFireMultiplier: z.number().min(0).default(1),
        /** 砲戦の損害の、士気・制圧への効きの倍率(ゲージの重みに掛ける。陸の部隊より崩れにくい。艦は乗員が持ち場を離れられない) */
        moraleMultiplier: z.number().min(0).default(1),
        suppressionMultiplier: z.number().min(0).default(1),
      })
      .optional(),
  })
  .refine((n) => n.defaultFormation in n.formations, { message: "defaultFormation が formations に定義されていません", path: ["defaultFormation"] });

/** 指揮官の特性:効果は倍率(省略は1)。数%ほどの小さな違いにとどめる(フレーバーが主) */
export const CommanderTraitSchema = z.object({
  name: z.string().min(1),
  description: z.string().default(""),
  /** 効く部隊(陸の部隊・艦艇の戦隊・航空隊。省略はすべて) */
  domains: z.array(z.enum(["land", "naval", "air"])).optional(),
  firepower: z.number().positive().default(1),
  damageTaken: z.number().positive().default(1),
  moraleDamageTaken: z.number().positive().default(1),
  moraleRecovery: z.number().positive().default(1),
  speed: z.number().positive().default(1),
  vision: z.number().positive().default(1),
  /** 空戦の力(航空隊の戦闘機) */
  airCombat: z.number().positive().default(1),
  /** 連絡の遅れ(comms)の倍率:任された部隊が自分の判断で戦い続ける(小さいほど遅れない) */
  commsDelay: z.number().positive().default(1),
  /** AI の癖:慎重さ(AiConfig.caution)に足す値(負なら攻撃的)。最上位の指揮官の特性で決まる */
  aiCaution: z.number().min(-1).max(1).default(0),
  /** 同じ組の特性は1人に1つだけ(気性など。自動で付けるときに使う) */
  group: z.string().optional(),
});

const EchelonRanksSchema = z.object({
  company: z.string(),
  battalion: z.string(),
  regiment: z.string(),
  brigade: z.string(),
  division: z.string(),
  corps: z.string(),
  army: z.string(),
});

export const CommanderRulesSchema = z.object({
  traits: z.record(z.string(), CommanderTraitSchema),
  /** 上級部隊の指揮官の特性が隷下に効く割合(1なら部隊の指揮官と同じ) */
  formationShare: z.number().min(0).max(1),
  /** 倒れる:1ターンに失った戦力が threshold を超えると、失った戦力 × chancePerLoss の確率で部隊の指揮官が倒れる。部隊の士気が moraleLoss 下がる */
  casualty: z.object({ threshold: z.number().min(0), chancePerLoss: z.number().min(0), moraleLoss: z.number().min(0) }),
  /**
   * 架空の指揮官の名前を作る一覧(国ごと。style は western=名・姓、eastern=姓名)と、陣営の ID → 国の読み替え、規模ごとの階級。
   * シナリオが指揮官を書かなかった部隊・上級部隊に、決まった種で名前・階級・特性を付ける
   */
  names: z
    .object({
      nations: z.record(z.string(), z.object({ style: z.enum(["western", "eastern"]), family: z.array(z.string()).min(1), given: z.array(z.string()).min(1) })),
      aliases: z.record(z.string(), z.string()).default({}),
      ranks: z.object({ land: EchelonRanksSchema, naval: EchelonRanksSchema, air: EchelonRanksSchema }),
    })
    .optional(),
  /** 自動で付ける指揮官の特性の数 */
  auto: z.object({ traitsMin: z.number().int().min(0).max(3), traitsMax: z.number().int().min(0).max(3) }).default({ traitsMin: 2, traitsMax: 3 }),
});

/** 盤上の航空隊(編制表の air)の決まり */
export const AirGroupRulesSchema = z.object({
  /** 目標からこの距離(m)まで来たら攻撃に入る */
  attackRadiusM: z.number().positive(),
  /** 攻撃にかける時間(分) */
  strikeMinutes: z.number().positive(),
  /** 帰ってから再び出られるまでの時間(分。燃料・爆弾・魚雷の積み直し) */
  turnaroundMinutes: z.number().min(0),
  /** 上空直衛・索敵で上にいられる時間(分。燃料の限り。来るまで・帰るまでの時間は含まない)。過ぎたら帰投する */
  capMinutes: z.number().positive().default(120),
  /**
   * 上空直衛の戦闘機が迎え撃ちに出る距離(m。CW6。省略は迎え撃ちに出ない=守るものの上の空戦の距離だけ)。陣営の誰かが見ている敵の攻撃機・索敵機の隊が、
   * 守るものからこの距離の内にいれば、その隊へ向かう(艦隊の外周の上空直衛の輪をまとめて表す)
   */
  capPursuitM: z.number().positive().optional(),
  /**
   * 上空直衛の戦闘機の持ち場を、守るものから敵の来る向きへこの距離(m)だけ前に出す(CW6。艦隊の外周の空の戦い。省略は守るものの真上)。
   * 敵の来る向きは、陣営がいちばん最近に見た敵の攻撃機・索敵機の隊の位置、なければ知っているいちばん近い敵の艦
   */
  capStationM: z.number().positive().optional(),
  /**
   * 空対空の誘導弾(BVR2。docs/research/bvr.md。省略は誘導弾を撃たない=今までの空戦だけ)。
   * launchRangeShare:最大射程のこの割合の内で撃つ。salvoPerAircraft:1度に1機が撃つ数。rangeFalloff:撃った距離が最大射程に近いほど逃げられる
   * (当たる見込み × (1 − rangeFalloff ×(距離 ÷ 最大射程)²))。evade:誘導の方式ごとの、狙われた隊の回避の倍率。training:撃つ隊の練度ごとの倍率。
   * vidRangeM:目で敵味方を確かめられる距離。identifyChancePerMin:早期警戒機・地上・艦の対空捜索電探で捉えた敵を、1分ごとに敵と識別する見込み
   * (交戦規則 bvr のときの識別)。relaunchMinutes:同じ隊が次に撃つまでの間
   */
  aam: z
    .object({
      launchRangeShare: z.number().positive().max(1).default(0.8),
      salvoPerAircraft: z.number().int().positive().default(1),
      rangeFalloff: z.number().min(0).max(1).default(0.5),
      evade: z.record(z.enum(["semiActive", "active", "ir"]), z.number().min(0)).default({}),
      training: z.record(z.string(), z.number().min(0)).default({}),
      vidRangeM: z.number().positive().default(10000),
      identifyChancePerMin: z.number().min(0).max(1).default(0.3),
      relaunchMinutes: z.number().min(0).default(2),
      /** 地上の地対空誘導弾の陣地が1度に撃つ数(BVR3) */
      samSalvo: z.number().int().positive().default(2),
      /** 1つの隊に同時に向かう誘導弾の上限(狙われた隊の機数の何倍まで。BVR3。省略は2) */
      inFlightPerAircraft: z.number().positive().default(2),
    })
    .optional(),
  /**
   * 夜の直し(BOB2):夜間フェイズの終わりに、動かない施設(編制表の fixedSite=飛行場・電探の局)が取り戻す戦力の割合。
   * 戦力0(壊された)の施設は戻らない。省略は0(直さない)
   */
  siteNightRepair: z.number().min(0).max(1).default(0),
  /** 動かない施設の対空の捜索電探が働く戦力の下限(爆撃で壊れた電探の局は見えなくなる。省略は0=壊されるまで働く) */
  siteRadarMinStrength: z.number().min(0).max(1).default(0),
  /** 低く飛ぶ機(編制表の air.altitude が low)を対空の捜索電探で見つけられる距離の割合(水平線に隠れる。省略は 0.15) */
  lowAltitudeRadarShare: z.number().min(0).max(1).default(0.15),
  /** 攻撃機・索敵機の旋回機銃が、撃ってくる戦闘機に撃ち返す力の倍率(戦闘機どうしの空戦は1のまま。省略は1) */
  gunnerScale: z.number().min(0).default(1),
  /** 敵の航空隊とこの距離(m)以内なら空戦になる */
  interceptRadiusM: z.number().positive(),
  /** 空戦の損害の物差し(対空の力1が1分あたりに与える耐久の損害) */
  airCombatScale: z.number().min(0),
  /** 攻撃中の航空隊は、この距離(m)以内の敵の対空射撃を受ける */
  antiAirRadiusM: z.number().positive(),
  /** 対空射撃の損害の物差し(対空の力1が1分あたりに与える耐久の損害) */
  antiAirScale: z.number().min(0),
  /**
   * 対空射撃に撃たれる時間(分)。攻撃に入ってからこの分だけ撃たれ、爆弾・魚雷を落として離れた後の残りの攻撃の時間は撃たれない。
   * 省略なら攻撃の間ずっと(strikeMinutes)
   */
  antiAirExposureMinutes: z.number().positive().optional(),
  /** true なら攻撃隊についてきた戦闘機(護衛。高い所にいる)は対空射撃を受けない */
  antiAirSparesFighters: z.boolean().default(false),
  /**
   * true なら対空射撃は飽和する:艦・部隊ごとの対空の力を、その射程の内で同じ時に撃たれている敵の隊に機数の割合で分ける
   * (照準の乱れにも分けた力を使う)。false なら隊のそれぞれがまわりの対空の力を丸ごと受ける
   */
  antiAirSaturation: z.boolean().default(false),
  /**
   * 飽和で対空の力を分け合う相手を、この分(分)のうちに同じ所(対空の射程の内)を攻めた隊まで広げる(短い間に続けて来た攻撃隊)。
   * 省略・0 なら同じステップに撃たれている隊だけ
   */
  antiAirSaturationWindowMinutes: z.number().min(0).optional(),
  /** 分け合う隊に雷撃(低空)と爆撃(高空)の隊がそろうと、艦・部隊の対空の力にかける倍率(対空砲が低空と高空に分かれる)。省略は1 */
  antiAirCoordinatedMultiplier: z.number().positive().max(1).optional(),
  /** 攻撃の損害の倍率(直接射撃の damageScale にかける) */
  strikeScale: z.number().min(0),
  /** 飛んでいる航空隊を、地上・艦上から見つけられる距離(m。天候・夜の視界の倍率がかかる) */
  detectRangeM: z.number().positive(),
  /** 空から見つけられる距離の既定(m。編制表の air.visionM を省略したとき) */
  defaultVisionM: z.number().positive(),
  /**
   * 臨機の攻撃:会敵しなかった攻撃隊は、帰り道に自分の目で見つけた敵の艦(今の位置から maxDivertM 以内で、基地から行動半径の内)へ
   * 一度だけ向かい直して攻撃する。近くの護衛の戦闘機もついて行く。省略なら素通りして帰る
   */
  opportunity: z.object({ maxDivertM: z.number().positive() }).optional(),
  /** 母艦の戦力がこれを下回ると発着艦できない(飛行甲板の損傷) */
  carrierOpsMinStrength: z.number().min(0).max(1),
  /** 母艦の火災がこれを超えると発着艦できない(1隻ずつの艦の火災。省略は火災で止めない) */
  carrierOpsMaxFire: z.number().min(0).max(1).optional(),
  /**
   * 帰ってきた隊の母艦の甲板がしばらく使えない(火災・飛行甲板の穴)とき、上で待てる分(燃料の残り)。過ぎれば不時着水して失う。
   * 省略は待たない(すぐ失う。前の決まり)。ユーザー判断 2026-12-10
   */
  deckClosedHoldMinutes: z.number().min(0).optional(),
  /**
   * 飛行甲板:空母は1度に1隊ずつ発艦・着艦する。launchMinutes・recoverMinutes は1隊あたりの時間(甲板に並べて飛ばす・降ろして格納する)。
   * 命令を受けた隊は、甲板が空くまで発艦の準備(spotting)で待つ。省略すると、すぐに飛び立ち・降りる
   */
  deck: z
    .object({
      launchMinutes: z.number().min(0),
      recoverMinutes: z.number().min(0),
      /** スコール(シナリオの squalls)の中の母艦は、発艦・着艦に squallMultiplier 倍かかる(雨で視界が悪く、風が乱れる)。省略は1 */
      squallMultiplier: z.number().min(1).optional(),
    })
    .optional(),
  /**
   * 艦への爆弾・魚雷(武器の airOrdnance)。1隻ずつの艦を攻撃する隊は、着いた最初のステップに1機1発を落とす。
   * 1機の命中の確率 = hitChance(爆弾・魚雷)×(目標の排水量 ÷ 1万トン)^sizeExponent × 練度の火力の倍率 × 陣形の航空攻撃の倍率
   * × exp(−まわりの対空の力 × aaDisruption)(対空砲火で照準が乱れる)。
   * 爆弾は甲板を抜ければ coefficient × 重さ^exponent の浮力と火災 bombFireStep、抜けなければ損害も火災も nonPenetratingDamage 倍。
   * 魚雷は naval.torpedoes の式の損害と浸水。兵装中・発艦待ちの隊を載せた空母に爆弾が当たると、火災が隊1つにつき armedDeckFireStep 増える
   */
  ordnance: z
    .object({
      hitChance: z.object({ bomb: z.number().min(0).max(1), torpedo: z.number().min(0).max(1) }),
      /** 急降下爆撃の装備(ダイブブレーキ)のない機(戦闘機の爆装)が急降下爆撃するときの爆弾の命中の倍率。省略は1 */
      diveWithoutBrakesMultiplier: z.number().min(0).max(1).optional(),
      sizeExponent: z.number().min(0),
      aaDisruption: z.number().min(0),
      /**
       * 対空砲火の照準の乱れを頭打ちにする:書けば exp(−対空 × aaDisruption) の代わりに 1 ÷(1 + 対空 ÷ aaHalf)。
       * 大きな任務部隊でも攻撃がまったく当たらなくはならない(対空の力が aaHalf のとき半分)
       */
      aaHalf: z.number().positive().optional(),
      bombDamage: z.object({ coefficient: z.number().positive(), exponent: z.number().positive() }),
      nonPenetratingDamage: z.number().min(0).max(1),
      bombFireStep: z.number().min(0).max(1),
      armedDeckFireStep: z.number().min(0).max(1),
      /** 兵装を積み替えている隊の誘爆の重み(兵装中の隊1つを1として。外した爆弾・魚雷が格納庫に並ぶ) */
      convertingDeckFireMultiplier: z.number().min(0).default(1),
      torpedoFloodStep: z.number().min(0).max(1),
      /**
       * 雲・スコールの下の艦への命中の倍率(爆弾・魚雷ごと)。目標がシナリオの clouds・squalls の円の内にいれば掛ける(重なれば小さいほう)。
       * 急降下爆撃は雲で目標を見失い・照準の時間が短くなる。低く寄る雷撃はあまり変わらない
       */
      cover: z
        .object({
          cloud: z.object({ bomb: z.number().min(0).max(1), torpedo: z.number().min(0).max(1) }).optional(),
          squall: z.object({ bomb: z.number().min(0).max(1), torpedo: z.number().min(0).max(1) }).optional(),
        })
        .optional(),
      /** 航空魚雷の雷速と命中:(武器の speedKn ÷ referenceKn)^exponent を命中に掛ける(遅い魚雷は走る間に艦にかわされる)。speedKn のない魚雷は1 */
      torpedoSpeed: z.object({ referenceKn: z.number().positive(), exponent: z.number().min(0) }).optional(),
      /**
       * 雷撃の投下の速さと対空砲火:雷撃の隊が撃たれる時間(antiAirExposureMinutes)に (referenceKn ÷ 武器の releaseKn)^exponent を掛ける
       * (投下の速さの上限が低い魚雷は、遅く低く長く寄る間に撃たれる)。releaseKn のない魚雷は1
       */
      torpedoRelease: z.object({ referenceKn: z.number().positive(), exponent: z.number().min(0) }).optional(),
    })
    .optional(),
  /**
   * 任務プリセット(AIR。docs/air-missions.md の2)。航空隊の命令の mission がこの id を指すと、プリセットの高度・兵装・交代で飛ぶ。
   * kind:strike=目標を攻める・patrol=区域の上で待つ・cap=味方の上を守る・search=索敵。roles:出せる役割(省略はどれでも)。
   * loadout:要る兵装の種類(兵装を選べる隊は積み替えてから出る)。altitude:飛ぶ高さ。rotate:持ち場に出す割合(自動の交代。patrol・cap)。
   * targets:攻めてよい目標(ship=艦・stationaryShip=止まった艦・site=動かない施設・ground=陸の部隊。省略はどれでも)。
   * 書かないルールパックは任務プリセットを使わない(前の命令だけ)
   */
  missions: z
    .record(
      z.string(),
      z.object({
        name: z.string().min(1),
        kind: z.enum(["strike", "patrol", "cap", "search", "alert"]),
        /** 攻撃の仕方(雷撃・急降下爆撃・水平爆撃・反跳爆撃・誘導弾攻撃・夜間雷撃):画面では任務の札ではなく兵装の欄・攻撃隊の「詳しく」で選ぶ(ユーザー判断 2026-12) */
        method: z.boolean().optional(),
        /** 索敵の形(kind が search のとき):sector=扇(既定)・route=経由点をたどる・area=円の区域を掃く(ユーザー判断 2026-12) */
        shape: z.enum(["sector", "route", "area"]).optional(),
        roles: z.array(z.string()).optional(),
        loadout: z.enum(["torpedo", "bomb"]).optional(),
        altitude: z.enum(["low", "medium", "high"]).optional(),
        rotate: z.number().positive().max(1).optional(),
        targets: z.array(z.enum(["ship", "stationaryShip", "site", "ground"])).optional(),
        /** 進入の向き(AIR2):beam=目標の舷側へ回り込んでから攻める(airGroups.approach) */
        approach: z.enum(["beam", "direct"]).optional(),
        /** 協同攻撃(AIR2):同じ目標へ向かう協同の隊がそろうまで待つ(airGroups.syncMaxWaitMinutes) */
        sync: z.boolean().optional(),
        /** 護衛(AIR2):同じ目標へ向かう味方の攻撃隊について行く(シナリオの airEscort がなくても) */
        escort: z.boolean().optional(),
        /** 区域の哨戒で追う敵:bombers=攻撃機・索敵機(既定)・all=戦闘機も(掃討) */
        pursue: z.enum(["bombers", "all"]).optional(),
        /** 対潜哨戒(AIR2):区域の上で浮上・潜望鏡深度の潜水艦を探して叩く(airGroups.asw) */
        asw: z.boolean().optional(),
        /** 急降下爆撃:急降下爆撃のできる機種(編制表の air.diveCapable が false でない)だけ */
        dive: z.boolean().optional(),
        /** 反跳・低空爆撃(AIR3):爆弾を海面に跳ねさせて舷側に当てる(airGroups.skip) */
        skip: z.boolean().optional(),
        /** 誘導弾攻撃(AIR3):対艦誘導弾を積んだ隊だけ。射程で撃って帰る */
        missile: z.boolean().optional(),
        /** 武装偵察・阻止の区域(AIR3):区域の哨戒で、区域の内に見えた敵(動く敵を先に)を出撃に1度叩く */
        armedRecon: z.boolean().optional(),
        /** 夜の任務(AIR3):夜・暗い間も飛べる隊(編制表の air.nightCapable)だけ */
        night: z.boolean().optional(),
        /** 吊光弾(AIR3):夜の攻撃で目標を照らし、命中の落ち方を airGroups.night.flareHitMultiplier にとどめる */
        flares: z.boolean().optional(),
        /** この年から使える(AIR3。シナリオの日付の年。日付のないシナリオはいつでも) */
        fromYear: z.number().int().optional(),
        /** SEAD(AIR3):対電波放射源の誘導弾を積んだ隊だけ。区域の哨戒で、撃った敵の地対空の陣地を叩く(airGroups.sead) */
        sead: z.boolean().optional(),
        /** 電子妨害(AIR3):編制表の air.jammer を持つ機だけ。区域の上を周回する */
        jam: z.boolean().optional(),
        /** 空中給油(AIR3):編制表の air.tanker を持つ機だけ。区域の上を周回する(airGroups.tanker) */
        tanker: z.boolean().optional(),
        notes: z.string().optional(),
      }),
    )
    .optional(),
  /**
   * 高度の帯の効き目(AIR。docs/air-missions.md の3。書かない帯は1)。radarMultiplier:電探で見つかる距離・antiAirTakenMultiplier:対空砲火で受ける損害・
   * bombHitMoving / bombHitStationary:爆弾の命中(動く艦・止まった艦)・airCombatTakenMultiplier:空戦で受ける損害。
   * torpedoNeedsLow:魚雷は低空でしか落とせない
   */
  altitude: z
    .object({
      bands: z.record(
        z.enum(["low", "medium", "high"]),
        z.object({
          radarMultiplier: z.number().min(0).default(1),
          antiAirTakenMultiplier: z.number().min(0).default(1),
          bombHitMoving: z.number().min(0).default(1),
          bombHitStationary: z.number().min(0).default(1),
          airCombatTakenMultiplier: z.number().min(0).default(1),
        }),
      ),
      torpedoNeedsLow: z.boolean().default(true),
      /** 止まった艦と見なす速さ(ノット以下) */
      stationaryKn: z.number().min(0).default(2),
    })
    .optional(),
  /** 扇の索敵で出す索敵線の数の上限(AIR) */
  searchMaxLines: z.number().int().positive().default(6),
  /** 索敵の経由点の上限(経路の索敵。ユーザー判断 2026-12) */
  searchMaxWaypoints: z.number().int().positive().default(8),
  /**
   * 進入の向き(AIR2。docs/air-missions.md の9)。approach の beam の隊は、目標から offsetM 横(舷側の側)の点へ回り込んでから攻め、
   * 魚雷の命中が beamTorpedoMultiplier 倍。回り込む間は時間がかかる
   */
  approach: z
    .object({
      offsetM: z.number().positive().default(8000),
      /** 回り込みの点にこれより近づけば回り込んだとみなす */
      reachedM: z.number().positive().default(2000),
      beamTorpedoMultiplier: z.number().min(0).default(1.25),
    })
    .optional(),
  /** 協同攻撃の待ちの上限(分。AIR2):先に着いた協同の隊は、遅い隊を待って旋回する */
  syncMaxWaitMinutes: z.number().min(0).default(20),
  /**
   * 攻撃隊(PKG1。docs/air-missions.md の15):攻撃機・戦闘機の隊を1つの攻撃隊に編入し、母艦の上で集まってから
   * いちばん遅い隊の速さで1つの編隊として経路をたどり、目標の手前 splitM で分かれて攻める。
   * joinRadiusM=1つの攻撃隊にできる隊の基地の間の距離 / formUpMaxMinutes=甲板で発艦を待つ隊のほか(積み替え中など)を待つ上限(過ぎたら集まった隊だけで出る) /
   * rallyRadiusM=集合の点に着いたとみる距離 / sweepLeadM=前方掃討の戦闘機が編隊より前に出てよい距離 / maxWaypoints=経由点の数の上限
   */
  package: z
    .object({
      joinRadiusM: z.number().positive(),
      formUpMaxMinutes: z.number().min(0),
      rallyRadiusM: z.number().positive(),
      splitM: z.number().positive(),
      sweepLeadM: z.number().positive(),
      maxWaypoints: z.number().int().min(0),
      /** 目標の選び方「近くの艦」「いちばん大きな艦」で探す、分かれる点からの距離 */
      retargetRadiusM: z.number().positive(),
      /** 引き返す条件「半数を失ったら」の割合(始めの機数に対する残り) */
      abortBelow: z.number().min(0).max(1),
      notes: z.string().optional(),
    })
    .optional(),
  /**
   * 制空の厚さ(CAP1。docs/air-missions.md の17):区域の哨戒・制空と、守る範囲を決めた上空直衛は、
   * 厚さ = (その円の上にいる味方の戦闘機の機数 ÷ refAircraft) × (refRadiusM ÷ 円の半径)² で効く。
   * 円の内に見えた敵の機がいる間、気づきが 厚さ × 経った分 だけたまり、reactMinutes に達したら向かい始める
   * (厚いほど早く、薄いほど遅れて、その間に抜けられる)。向かい始めた敵は円の外へ出るまで追う。
   * 区域の上では、待つ戦闘機は真ん中ではなく半径の orbitShare の輪を回る。省略は前のまま(見えたらすぐ向かう・真ん中で待つ)。数値は仮置き
   */
  coverage: z
    .object({
      refAircraft: z.number().positive(),
      refRadiusM: z.number().positive(),
      reactMinutes: z.number().min(0),
      orbitShare: z.number().min(0).max(1),
    })
    .optional(),
  /**
   * 航空機の対潜哨戒(AIR2):区域の上を回り、detectM の内の浮上・潜望鏡深度の潜水艦を見つけ(毎分の見込み)、
   * 爆弾・爆雷を積んだ隊は出撃に1度だけ攻める(kill=撃沈・damage=損傷。攻められた潜水艦は潜る)
   */
  asw: z
    .object({
      detectM: z.number().positive().default(8000),
      chancePerMin: z.object({ surface: z.number().min(0).max(1).default(0.3), periscope: z.number().min(0).max(1).default(0.05) }).default({}),
      contactMinutes: z.number().positive().default(20),
      kill: z.number().min(0).max(1).default(0.1),
      damage: z.number().min(0).max(1).default(0.3),
      damageStrength: z.number().min(0).max(1).default(0.15),
      /** 潜望鏡深度の潜水艦への攻撃の効き(浮上中を1) */
      periscopeMultiplier: z.number().min(0).default(0.5),
    })
    .optional(),
  /**
   * 反跳・低空爆撃(AIR3):爆弾の命中が hitMultiplier 倍(高さの帯の倍率の代わり)、当たれば舷側に当たり、
   * 舷側の装甲が beltPenetrationMm 以下なら抜ける(装甲のない商船・駆逐艦に効き、戦艦の舷側には効かない)
   */
  skip: z
    .object({
      hitMultiplier: z.number().min(0).default(2),
      beltPenetrationMm: z.number().min(0).default(25),
    })
    .optional(),
  /**
   * 夜・暗い間の航空隊(AIR3):夜に飛べる隊(編制表の air.nightCapable)の爆弾・魚雷の命中は hitMultiplier 倍(吊光弾を落とす任務は flareHitMultiplier 倍)。
   * 空戦は機上の電探のない隊の撃つ力が airCombatMultiplier 倍。radarAllWeather:機上の電探を持つ機はみな夜に飛べる(冷戦の全天候機)。
   * 書かないルールパックは、どの隊も夜に飛べない(前のまま)
   */
  night: z
    .object({
      hitMultiplier: z.number().min(0).default(0.4),
      flareHitMultiplier: z.number().min(0).default(0.8),
      airCombatMultiplier: z.number().min(0).default(0.3),
      radarAllWeather: z.boolean().default(false),
    })
    .optional(),
  /**
   * SEAD(AIR3):SEAD の任務の隊(区域の哨戒)から rangeM の内で敵の地対空の陣地が誘導弾を撃つと、対電波放射源の誘導弾で撃ち返す。
   * 陣地は suppressMinutes の間電探を止めて撃てず、hitChance で戦力を damage 失う
   */
  sead: z
    .object({
      rangeM: z.number().positive().default(40000),
      hitChance: z.number().min(0).max(1).default(0.3),
      damage: z.number().min(0).max(1).default(0.25),
      suppressMinutes: z.number().min(0).default(20),
    })
    .optional(),
  /**
   * 空中給油(AIR3):周回する給油機の radiusM の内の味方の機は、上にいられる刻限の前に1度だけ給油を受け、上にいられる時間が extendShare 倍だけ延びる。
   * 給油機が周回している間、味方の機の行動半径は (1 + rangeShare) 倍(行き帰りのどこかで給油するとみなす)
   */
  tanker: z
    .object({
      extendShare: z.number().min(0).default(1),
      rangeShare: z.number().min(0).default(0.5),
      /** 刻限のこれだけ前(分)に給油を受ける */
      beforeMinutes: z.number().min(0).default(10),
    })
    .optional(),
});

/**
 * 連絡(仮実装。ユーザー判断 2026-12、docs/research/command-comms.md):無線のない部隊は、自分の電話線の先から離れるほど、
 * 観測射撃の修正が伝令の足の分だけ遅れる(試射が長引く)。移動・姿勢・条件付き命令はいつもそのターンに効き、
 * 標定した地点への射撃(計画の射撃)と地図射撃には効かない。電話線の先は、部隊が動くと wireLayMpm、止まっていれば
 * wireCatchUpMpm で部隊を追う。近くの味方(relayM の内)の線までの伝令でもよい。練度・指揮官の特性(commsDelay)で縮む。
 * 編制表の radio を持つ部隊は遅れない。省略は連絡の決まりなし(今までどおり)
 */
export const CommsRulesSchema = z.object({
  /** 電話線の先からこの距離(m)までは遅れない */
  freeM: z.number().min(0),
  /** 伝令の足(m/分) */
  runnerMpm: z.number().positive(),
  /** 遅れの上限(分) */
  maxMinutes: z.number().min(0),
  /** 動いているターンに電話線が部隊を追う速さ(m/分) */
  wireLayMpm: z.number().min(0),
  /** 動かなかったターンに電話線が部隊を追う速さ(m/分) */
  wireCatchUpMpm: z.number().min(0),
  /** 伝令が中継に使える味方の部隊の距離(m) */
  relayM: z.number().min(0),
  /** 練度ごとの遅れの倍率(自律して戦える部隊は小さい。省略は1) */
  trainingMultiplier: z.record(z.string(), z.number().min(0)).default({}),
  /** 試し(opt-in):シナリオの rules.comms が true のときだけ効く(第二次大戦の手触りを確かめる切り替え。ユーザー判断 2026-12) */
  optIn: z.boolean().default(false),
  /** 編制表に radio を書いていない部隊を無線ありとみなす(第二次大戦は無線が普通で、少ない軍の編制表に radio: false を書く) */
  defaultRadio: z.boolean().default(false),
});

/**
 * 防空の半径・庇護と、高射砲の対地戦闘(ユーザー判断 2026-12、docs/research/anti-aircraft.md。数値は仮置き)。
 * radiusClasses:武器の対空の届く半径。1門あたりの対空の力が minPerGun 以上の最初の段(上から)。武器の antiAirRadiusM が先
 * cover:半径の内の味方の部隊は、航空司令部の攻撃で受ける損害が 1 − maxReduction × (1 − e^(−F/saturation)) 倍(F = 覆う対空の力の合計。照準が乱れる)
 * groundFire:兵科 branches の部隊(高射砲)は、ふだんは地上へ multiplier 倍の火力(防空を主に配置)。
 *   敵の陸の部隊が fullWithinM の内に来れば満の火力で地上を撃ち、その間の対空は engagedAntiAirMultiplier 倍。
 *   相手の陣営に飛べる航空戦力がなければ、満の火力で地上を撃つ(防空の仕事がない)
 * altitude:武器の狙える高さの帯(antiAirAltitude)× 機の飛ぶ高さ(編制表の air.altitude)ごとの対空の力の倍率(CW3。書かない組は1)
 */
const AltitudeRowSchema = z.object({ low: z.number().min(0).optional(), medium: z.number().min(0).optional(), high: z.number().min(0).optional() });
const AntiAirRulesSchema = z.object({
  radiusClasses: z.array(z.object({ minPerGun: z.number().min(0), radiusM: z.number().positive() })).min(1),
  altitude: z.object({ low: AltitudeRowSchema.optional(), high: AltitudeRowSchema.optional(), both: AltitudeRowSchema.optional() }).optional(),
  cover: z.object({ maxReduction: z.number().min(0).max(1), saturation: z.number().positive() }).optional(),
  groundFire: z
    .object({
      branches: z.array(z.string()).min(1),
      multiplier: z.number().min(0).max(1),
      fullWithinM: z.number().min(0),
      engagedAntiAirMultiplier: z.number().min(0).max(1).default(1),
    })
    .optional(),
});

export const RulePackSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1),
    /** 数値の根拠や仮置きであることのメモ(JSONにはコメントが書けないため) */
    notes: z.string().optional(),
    /** 調整中の時代ルール(ユーザー判断 2026-12):画面にこの一言を「調整中」の札で出す。調整が済んだら消す */
    tuning: z.string().optional(),
    /**
     * 戦役の作戦の層の決まり(省略は既定)。attackRatioMultiplier:作戦の AI が攻めに出るのに要る戦力比の倍率
     * (第一次大戦の陣地は守りが固く、二次大戦と同じ戦力比で攻めると負け続ける。ユーザー判断 2026-12)
     */
    campaign: z.object({ attackRatioMultiplier: z.number().positive().optional() }).optional(),
    facing: FacingRulesSchema,
    /** 戦闘移動の速度(行軍速度に対する比) */
    combatMoveSpeedRatio: z.number().positive(),
    /** 行軍で道路を進むときの速度倍率(地形の倍率の代わりに使う)。戦闘移動は道路を使わない */
    roadSpeedMultiplier: z.number().positive(),
    entrenchment: EntrenchmentRulesSchema,
    detection: DetectionRulesSchema,
    /** この部隊自身が敵を探知し、かつこの距離(m)以内なら「接敵」。縦隊は停止して展開を始める */
    contactRangeM: z.number().positive(),
    combat: CombatRulesSchema,
    /**
     * 陸のターンの長さ(省略はシナリオの time のまま=1時間)。書くと、陸の戦いのシナリオはこのターンの長さでなければ読み込まず、
     * 自動生成の戦場もこの長さで作る(ナポレオン戦争は15分。ユーザー判断 2026-11)。deploySeconds:縦隊から展開するのにかかる秒(省略は1ターン)
     */
    time: z.object({ turnSeconds: z.number().positive(), stepSeconds: z.number().positive(), deploySeconds: z.number().positive().optional() }).optional(),
    /**
     * 隊形の秩序(乱れ。省略はなし=二次大戦の散開した歩兵には整列がない)。乱れ(0〜1)は、動いて地形を越える(terrainPer100m:地形ごとの100mあたり)、
     * 正面の変換(changeFront)、肉薄(assaultAttacker:攻め手、assaultRepulsed:撃退された攻め手に足す)、損害(lossMultiplier × 失った戦力)で増え、
     * 止まっていれば1分あたり recoveryPerMin 減る(撃たれている間は underFireRecoveryMultiplier 倍)。
     * 乱れ1で、火力が firepowerPenalty、突撃に踏みとどまる落ち着きが shockPenalty だけ下がり、受ける損害が damageTakenIncrease だけ増える
     */
    cohesion: z
      .object({
        terrainPer100m: z.record(z.string(), z.number().min(0)).default({}),
        changeFront: z.number().min(0).default(0),
        assaultAttacker: z.number().min(0).default(0),
        assaultRepulsed: z.number().min(0).default(0),
        lossMultiplier: z.number().min(0).default(0),
        recoveryPerMin: z.number().min(0),
        underFireRecoveryMultiplier: z.number().min(0).default(0),
        firepowerPenalty: z.number().min(0).max(1),
        shockPenalty: z.number().min(0).max(1),
        damageTakenIncrease: z.number().min(0),
      })
      .optional(),
    /**
     * 上陸の混乱(省略はなし)。徒歩では入れない水(海・大河・干潟)から陸へ上がった部隊は、制圧 suppression を受け、士気を moraleLoss 失う
     */
    landing: z.object({ suppression: z.number().min(0).max(1), moraleLoss: z.number().min(0).max(1) }).optional(),
    /**
     * 部隊の特技(編制表の specialties。ユーザー判断 2026-12):terrainSpeedMultiplier=その地形での速さの倍率、
     * terrainFatigueMultiplier=その地形を動いたときの疲れの倍率、landingShockMultiplier=上陸の混乱の倍率、
     * landingDeployMultiplier=上陸から1ターンの間の展開の時間の倍率
     */
    specialties: z
      .record(
        z.string(),
        z.object({
          name: z.string().min(1),
          terrainSpeedMultiplier: z.record(z.string(), z.number().positive()).default({}),
          terrainFatigueMultiplier: z.record(z.string(), z.number().positive()).default({}),
          landingShockMultiplier: z.number().min(0).default(1),
          landingDeployMultiplier: z.number().positive().max(1).default(1),
        }),
      )
      .default({}),
    supply: SupplyRulesSchema,
    morale: MoraleRulesSchema,
    weather: WeatherRulesSchema,
    ground: GroundRulesSchema.default({ weather: {}, mud: { foot: 0, vehicle: 0, road: 0 }, snow: { foot: 0, vehicle: 0, road: 0 }, minMultiplier: 0.2 }),
    air: AirRulesSchema,
    /** 空の作り直し(航空司令部・飛行隊・要請・盤上の飛行。docs/air-design.md)。省略はシナリオの airForces を使えない */
    airOps: AirOpsRulesSchema.optional(),
    /** 防空の半径・庇護と、高射砲の対地戦闘(ユーザー判断 2026-12、docs/research/anti-aircraft.md)。省略は前の決まり */
    antiAir: AntiAirRulesSchema.optional(),
    /**
     * 空中機動(ヘリコプターでの空輸。CW3c、docs/research/cold-war.md の9)。編制表の特技 airmobile の陸の部隊を、司令部コマンド airAssault で
     * rangeM の内の降着地点へこのターンの始めに運ぶ(運び込むだけ。拾い上げは入れない)。道中と降着地点のまわりの敵の対空砲火(低い所の帯)で
     * 戦力を失い、降りると制圧と士気の打撃を受けて展開途中から始まる。省略は使えない
     */
    airAssault: z
      .object({
        /** 部隊から降着地点までの最大の距離(m) */
        rangeM: z.number().positive(),
        /** 飛び立つ地点からこの距離(m)の内に敵がいれば(熱い拾い上げ)、降着地点の熱さと同じだけ失う(霧を漏らさないよう、断らずに損害で表す) */
        pickupClearM: z.number().min(0),
        /** 対空砲火の物差し:道中の平均と降着地点の対空の力(飽和させた後)の和 × この値 = 失う戦力 */
        flakLossScale: z.number().min(0),
        /** 対空の力の飽和(airOps.flight.flakSaturation と同じ形。省略は飽和なし) */
        flakSaturation: z.number().positive().optional(),
        /** 失う戦力の上限 */
        maxLoss: z.number().min(0).max(1),
        /** 降着地点から enemyNearM の内に敵がいれば(熱い降着地点)、さらに enemyNearLoss を失い、制圧 hotSuppression を受ける */
        enemyNearM: z.number().min(0),
        enemyNearLoss: z.number().min(0).max(1),
        hotSuppression: z.number().min(0).max(1),
        /** 降りたときの制圧と士気の打撃(冷たい降着地点でも) */
        suppression: z.number().min(0).max(1),
        moraleLoss: z.number().min(0).max(1),
      })
      .optional(),
    patrol: PatrolRulesSchema,
    /** 工兵の作業と障害物(地雷原・鉄条網・対戦車壕。docs/research/engineers.md)。省略は工兵の司令部コマンドを使えない */
    engineering: EngineeringRulesSchema.optional(),
    /** 連絡(仮実装。無線のない部隊の観測射撃の遅れ。省略はなし) */
    comms: CommsRulesSchema.optional(),
    bridges: BridgeRulesSchema.default({ workRangeM: 1000, demolitionSuccess: 0.85, repairHours: 8, repairClearM: 2000, airStrikeChance: 0.25 }),
    night: NightRulesSchema,
    fatigue: FatigueRulesSchema,
    fog: FogRulesSchema,
    breakthrough: BreakthroughRulesSchema,
    /** 脱出路(シナリオの escapeRoutes):脱出路の半径と、撤退できる「近くに敵がいない」距離(m) */
    escape: z.object({ radiusM: z.number().positive(), enemyClearM: z.number().min(0) }).default({ radiusM: 600, enemyClearM: 1500 }),
    encirclement: EncirclementRulesSchema,
    lastStand: LastStandRulesSchema,
    counterattack: CounterattackRulesSchema,
    terrain: z.record(z.string(), TerrainRulesSchema),
    stances: z.record(z.string(), StanceRulesSchema),
    /** 新規部隊の姿勢であり、姿勢切替中のターンに扱う姿勢 */
    defaultStance: z.string(),
    /**
     * 目標の保持の決め方。count:範囲内の部隊の数の多い陣営(以前の決め方)。
     * strength:範囲内の部隊の力(編制表の耐久 × 戦力。動揺中は shakenWeight 倍)の合計が多い陣営。
     * 多い側が少ない側の (1 + contestedMargin) 倍に届かなければ拮抗(前の保持者のまま、どちらも補給を受けられない)
     */
    objectiveControl: z
      .object({
        measure: z.enum(["count", "strength"]),
        contestedMargin: z.number().min(0).default(0),
        shakenWeight: z.number().min(0).max(1).default(1),
      })
      .default({ measure: "count", contestedMargin: 0, shakenWeight: 1 }),
    frontage: FrontageRulesSchema.default({ reducedBelowStrength: 0.5, reducedMultiplier: 0.5 }),
    /** 装備編成(武器の開発・連隊テンプレート)。省略するとこのルールパックでは装備編成ができない */
    development: DevelopmentRulesSchema.optional(),
    /** 海戦(艦艇の陣形)。省略するとこのルールパックでは艦艇の戦隊を使えない */
    naval: NavalRulesSchema.optional(),
    /** 盤上の航空隊。省略するとこのルールパックでは航空隊の部隊を使えない */
    airGroups: AirGroupRulesSchema.optional(),
    /** 指揮官の特性と倒れる決まり。省略すると指揮官は効かない(名前だけ) */
    commanders: CommanderRulesSchema.optional(),
    training: TrainingRulesSchema.default({
      default: "regular",
      levels: { regular: { name: "標準", firepowerMultiplier: 1, moraleDamageTakenMultiplier: 1, breakthroughMultiplier: 1 } },
    }),
  })
  .refine((r) => r.defaultStance in r.stances, {
    message: "defaultStance が stances に定義されていません",
    path: ["defaultStance"],
  })
  .refine((r) => !r.combat.assault?.entrenchmentRatioMultiplier || r.combat.assault.entrenchmentRatioMultiplier.length === r.entrenchment.maxLevel - r.entrenchment.minLevel + 1, {
    message: "陣地レベルの数(minLevel〜maxLevel)と同じ個数にしてください",
    path: ["combat", "assault", "entrenchmentRatioMultiplier"],
  })
  .refine((r) => (r.combat.assault?.stances ?? []).every((id) => id in r.stances), {
    message: "combat.assault.stances に、stances に定義されていない姿勢があります",
    path: ["combat", "assault", "stances"],
  })
  .refine((r) => !r.combat.indirectEntrenchmentDamageTaken || r.combat.indirectEntrenchmentDamageTaken.length === r.entrenchment.maxLevel - r.entrenchment.minLevel + 1, {
    message: "陣地レベルの数(minLevel〜maxLevel)と同じ個数にしてください",
    path: ["combat", "indirectEntrenchmentDamageTaken"],
  })
  .refine((r) => r.combat.entrenchmentDamageTaken.length === r.entrenchment.maxLevel - r.entrenchment.minLevel + 1, {
    message: "陣地レベルの数(minLevel〜maxLevel)と同じ個数にしてください",
    path: ["combat", "entrenchmentDamageTaken"],
  })
  .refine((r) => r.breakthrough.entrenchmentMultiplier.length === r.entrenchment.maxLevel - r.entrenchment.minLevel + 1, {
    message: "陣地レベルの数(minLevel〜maxLevel)と同じ個数にしてください",
    path: ["breakthrough", "entrenchmentMultiplier"],
  });

export type FacingRules = z.infer<typeof FacingRulesSchema>;
export type FrontageRules = z.infer<typeof FrontageRulesSchema>;
export type TerrainRules = z.infer<typeof TerrainRulesSchema>;
export type StanceRules = z.infer<typeof StanceRulesSchema>;
export type DetectionRules = z.infer<typeof DetectionRulesSchema>;
export type CombatRules = z.infer<typeof CombatRulesSchema>;
export type SupplyRules = z.infer<typeof SupplyRulesSchema>;
export type MoraleRules = z.infer<typeof MoraleRulesSchema>;
export type WeatherRules = z.infer<typeof WeatherRulesSchema>;
export type NightRules = z.infer<typeof NightRulesSchema>;
export type FatigueRules = z.infer<typeof FatigueRulesSchema>;
export type FogRules = z.infer<typeof FogRulesSchema>;
export type BreakthroughRules = z.infer<typeof BreakthroughRulesSchema>;
export type EncirclementRules = z.infer<typeof EncirclementRulesSchema>;
export type LastStandRules = z.infer<typeof LastStandRulesSchema>;
export type CounterattackRules = z.infer<typeof CounterattackRulesSchema>;
export type DevelopmentRules = z.infer<typeof DevelopmentRulesSchema>;
export type NavalRules = z.infer<typeof NavalRulesSchema>;
export type SeaTurnRules = z.infer<typeof SeaTurnSchema>;
export type SeaMotionRules = z.infer<typeof SeaMotionSchema>;
export type ShipHandling = z.infer<typeof ShipHandlingSchema>;
export type AirGroupRules = z.infer<typeof AirGroupRulesSchema>;
export type CommanderTrait = z.infer<typeof CommanderTraitSchema>;
export type NavalFormation = z.infer<typeof NavalFormationSchema>;
export type RulePack = z.infer<typeof RulePackSchema>;

export type ParseResult<T> = { ok: true; value: T } | { ok: false; errors: string[] };

/** スキーマで検証する。壊れたデータは「どこが・なぜ」を並べて返す。 */
export function parseWith<T>(schema: z.ZodType<T, z.ZodTypeDef, unknown>, input: unknown): ParseResult<T> {
  const r = schema.safeParse(input);
  if (r.success) return { ok: true, value: r.data };
  return {
    ok: false,
    errors: r.error.issues.map((i) => `${i.path.length ? i.path.join(".") : "(ルート)"}: ${i.message}`),
  };
}

export function parseRulePack(input: unknown): ParseResult<RulePack> {
  return parseWith(RulePackSchema, input);
}
