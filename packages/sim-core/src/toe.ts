import { AIR_ROLES } from "./airops/rules.js";
import { z } from "zod";
import { parseWith, type ParseResult } from "./rulepack.js";
import { ArmorMmSchema, weaponMaxRange, weaponPenetrationAt, weaponBandAt, weaponPowerAt, type EquipmentCatalog, type Weapon, type WeaponPack } from "./weapon.js";

/**
 * 編制表(TO&E)。部隊の能力はここと武器データから導出する(設計ルール5)。
 * 要素(中隊など)の数と、要素ごとの武器・耐久、編成全体の装甲化率を持つ。
 */
export const ToeElementSchema = z.object({
  name: z.string().min(1),
  count: z.number().int().positive(),
  /** 1要素あたりの耐久(損害ポイント)。部隊全体の耐久はこの合計 */
  hitPoints: z.number().positive(),
  weapons: z.array(z.object({ weapon: z.string().min(1), count: z.number().int().positive() })),
  /**
   * 装甲の要素(戦車中隊など)。どれかの要素に true があると、その編制表は「装甲の部分」と「非装甲の部分」を分けて持つ:
   * 撃たれると武器の効果(非装甲・装甲)に応じてそれぞれが減り、減った部分の武器は撃てなくなる。
   * 機関銃は随伴歩兵を削れても戦車は削れず、歩兵がいなくなった戦車連隊には対戦車の武器しか効かない。
   * どの要素にもなければ、編制表の armorRatio で按分する(半装軌車の歩兵など、要素を分けられないもの)
   */
  armored: z.boolean().optional(),
  /**
   * 散兵の要素(軽歩兵中隊・選抜中隊。ルールパックの combat.skirmishScreen)。本隊の前に幕を張り、遠くからの射撃を引き受ける
   */
  skirmishers: z.boolean().optional(),
  /**
   * 工兵の要素(工兵中隊・小隊。docs/research/engineers.md)。人員(personnel)が作業の人手になり、工兵の司令部コマンドで
   * 地雷原・障害物を作り、啓開する。工兵の兵科(engineer)の編制表は、書かなくてもすべての要素が工兵
   */
  engineer: z.boolean().optional(),
  /**
   * 連隊・大隊の中の偵察の要素(乗馬小隊・自転車小隊・車両の偵察小隊。docs/research/organic-recon-trains.md)。
   * その部隊から出す斥候が、ルールパックの patrol.organicRecon の足(進出距離・速さ・無線・見つける力)で出る。戦う力は変えない
   */
  recon: z.enum(["horse", "bicycle", "motor"]).optional(),
  /**
   * 戦いの前に別の部隊から配属された中隊(歩兵直協の戦車・突撃砲など)。from は元の部隊の ID、branch は元の部隊の兵科(地図の印に使う)。
   * 戦闘の計算はほかの要素と同じ(部隊の一部として撃ち、撃たれる)。表示と、配属の内訳を出すのに使う
   */
  attachedFrom: z.object({ unit: z.string().min(1), branch: z.string().min(1), toe: z.string().min(1) }).optional(),
  /**
   * 装甲の厚さ(mm、傾斜を含めた実質の厚さ)。正面・側面・背後(省略は側面と同じ)。書くと、貫通力を持つ武器の効き目が
   * 貫通力 ÷ 装甲 で決まる。装甲の要素(armored)に書く。
   * 砲塔(turretFront・turretSide)を書くと、当たる弾のうちルールパックの combat.penetration.turretShare の割合が砲塔に当たる
   * (砲塔の背後は砲塔の側面と同じ)。書かなければ車体だけ(固定戦闘室の駆逐戦車など)
   */
  armorMm: ArmorMmSchema.optional(),
  /** 砲の安定装置(0〜1。省略は0):動きながらの射撃の火力の落ち方を、この割合だけ打ち消す(冷戦。装備品で書いた要素は装備品から出す) */
  stabilized: z.number().min(0).max(1).optional(),
  /** 暗視・熱線映像の照準器(ルールパックの detection.sights の名前。装備品で書いた要素は装備品から出す) */
  sight: z.string().min(1).optional(),
  /**
   * 人員と装備品(実数の定数。1要素あたり)。書くと、撃つ武器・耐久・装甲は装備品の一覧(武器パックの equipment)から出す
   * (resolveElement)。weapons に書いた武器は装備品の武器に足す。hitPoints・armored・armorMm を書けば、それが勝つ
   */
  personnel: z.number().int().min(0).optional(),
  /**
   * 表示用の所属(線図・編制表で要素をまとめる見出し。例「第I大隊」「連隊本部」)。戦闘には効かない。
   * count が2以上の要素を大隊ごとに分けて見せるときは、groupCount に大隊の数を書く(count はその合計)
   */
  group: z.string().optional(),
  groupCount: z.number().int().positive().optional(),
  equipment: z.array(z.object({ item: z.string().min(1), count: z.number().int().positive() })).optional(),
  /** 装備品の種類ごとの数(1要素あたり。装備品で書いた要素から読み込みで出す。姿勢の requires の判定に使う) */
  categories: z.record(z.string(), z.number().min(0)).optional(),
});

/** 読み込むときの要素:人員・装備品で書くなら、武器と耐久は省ける */
const ToeElementInputSchema = ToeElementSchema.extend({
  hitPoints: z.number().positive().optional(),
  weapons: z.array(z.object({ weapon: z.string().min(1), count: z.number().int().positive() })).default([]),
});

export const ToeSchema = z.object({
  name: z.string().min(1),
  /** 兵科ID(兵科パックのキー) */
  branch: z.string().min(1),
  /** 装甲化率(0〜1)。撃たれたときに、武器の装甲への効果がこの割合で効く */
  armorRatio: z.number().min(0).max(1),
  /**
   * 戦いの前の配属(中隊を歩兵の部隊へ付ける)を、兵科の決まり(ルールパックの development.attachment.fromBranches)に関わらず許す・許さない。
   * 省略は兵科の決まりのまま(例:米の戦車駆逐大隊は、駆逐戦車でも歩兵へ配属できる=史実の分散)
   */
  attachable: z.boolean().optional(),
  /**
   * 連隊・大隊の段列(輜重)の足(docs/research/organic-recon-trains.md):自動車・馬・駄馬と人力。補給路から携行備蓄が戻る速さ・
   * 補給路の長さによる落ち方・ぬかるみと積雪の影響が、ルールパックの supply.trains の値で変わる。段列は駒にせず、耐久(戦う力)にも数えない。
   * 省略は前の決まり(どれも倍率1)
   */
  trains: z.enum(["motor", "horse", "porter"]).optional(),
  /** 携行備蓄の上限と燃料消費。装備編成の「補給量スロット」ができるまでは編制表に直接書く */
  supply: z
    .object({
      ammoCapacityT: z.number().min(0),
      fuelCapacityT: z.number().min(0),
      /** 移動1kmあたりの燃料消費(トン)。0なら燃料を使わない(徒歩) */
      fuelPerKmT: z.number().min(0),
    })
    .refine((s) => s.fuelPerKmT === 0 || s.fuelCapacityT > 0, {
      message: "燃料を使う編成(fuelPerKmT > 0)は fuelCapacityT も 0 より大きくしてください",
    }),
  elements: z.array(ToeElementSchema).min(1),
  /**
   * 正面幅(m)。展開したときに受け持つ帯の幅(frontage.ts)。阻止圏・射撃の距離と向き・戦闘正面幅・砲撃の当たり方に効く。
   * 省略は0(点として扱う)
   */
  frontageM: z.number().min(0).default(0),
  /** 特技(ルールパックの specialties の名前。海兵・陸戦隊 marine=水ぎわ、山岳部隊 mountain=山地。省略はなし) */
  specialties: z.array(z.string().min(1)).optional(),
  /**
   * 動いたぶんの故障と擱座(第一次大戦の戦車。ユーザー判断 2026-12、docs/research/ww1-tanks-trenches.md)。
   * perKm=1km 動くごとに機械の故障で失う戦力の割合、ditchPerKm=道路の外を1km 動くごとに溝・砲弾穴・塹壕にはまって失う割合
   * (地形の ditchRisk を掛ける)。戦いの間は戻らない。省略は故障しない
   */
  breakdown: z.object({ perKm: z.number().min(0).max(1), ditchPerKm: z.number().min(0).max(1).default(0) }).optional(),
  /** 乗員の疲れのたまり方の倍率(第一次大戦の戦車の車内は熱と排気で数時間で乗員が倒れる。省略は1) */
  crewFatigueMultiplier: z.number().positive().optional(),
  /** 無線を持つ(ルールパックの comms:電話線から離れても観測射撃が遅れない。省略はルールパックの comms.defaultRadio) */
  radio: z.boolean().optional(),
  /** 揚陸能力(川・海のセルを渡れる。陸上は車両と同じ扱い。省略は false) */
  amphibious: z.boolean().default(false),
  /**
   * 艦艇の戦隊(海の地形 navigable だけを動く。いつも戦える隊形で、行軍の縦隊・展開はなく、陣形 naval.formations を持つ。
   * 陣地・阻止圏・包囲と投降・肉薄はない。省略は false)
   */
  naval: z.boolean().optional(),
  /** 移動の速さ(m/分)。兵科の行軍速度の代わりに使う(艦級で速さが違う艦艇など。省略は兵科の値) */
  speedMpm: z.number().positive().optional(),
  /**
   * 縦隊(行軍)のときだけ、この兵科の行軍速度で動く(自動車化・機械化の歩兵はトラック・半装軌車に乗って機甲と同じ速さ。
   * 展開・戦闘移動は下車した足=speedMpm か自分の兵科の値のまま)。省略・兵科パックにない兵科は自分の兵科の値
   */
  marchAs: z.string().optional(),
  /** 対水上の電探の探知距離(m)。この距離までの艦艇は、夜・天候の視界によらず位置だけは分かる(省略は電探なし) */
  radarRangeM: z.number().positive().optional(),
  /**
   * 対空の捜索電探の探知距離(m。CW6)。飛んでいる航空隊をこの距離まで、夜・天候の視界によらず見つける(低く飛ぶ機=編制表の air.altitude が low は
   * ルールパックの airGroups.lowAltitudeRadarShare 倍まで)。艦の対空捜索電探と早期警戒機。省略は目で見る距離(airGroups.detectRangeM)だけ
   */
  airSearchRadarM: z.number().positive().optional(),
  /** 対空の捜索電探が見下ろしで低く飛ぶ機も見つける(早期警戒機の E-2C など。lowAltitudeRadarShare をかけない。BVR2) */
  airSearchLookDown: z.boolean().optional(),
  /**
   * 対空の捜索電探の見る扇の幅(度。BOB2)。部隊の向き(facing)を真ん中にこの幅の内だけを見る(チェーン・ホームの局は海の側だけ)。
   * 省略は全周。目で見る距離(airGroups.detectRangeM)には効かない
   */
  airSearchArcDeg: z.number().positive().max(360).optional(),
  /**
   * 動かない施設(BVR3):飛行場・電探の基地・地対空誘導弾の陣地。動く命令を受けず、潰走しても下がらない。
   * 航空戦だけの作戦で、盤上の航空隊の基地(air.baseId)や攻撃の目標にする
   */
  fixedSite: z.boolean().optional(),
  /**
   * 飛行場(BVR3):盤上の航空隊の基地(シナリオの航空隊の air.baseId)にできる陸の施設。戦力が airGroups.carrierOpsMinStrength を下回ると
   * 発着できず(滑走路の穴)、飛んでいる隊はほかの飛行場・母艦へ降りる
   */
  airbase: z.boolean().optional(),
  /**
   * 射撃用の電探(艦の主砲の射撃指揮)。rangeM までの目標には、電探の反応だけでも当たりやすく(hitMultiplier。省略はルールパックの値)、
   * 距離を電探で測るので射撃の修正が速い(rangingMultiplier 倍の時間で済む。省略はルールパックの値)。時代ごとの電探の差は艦級ごとに書く
   */
  fireControlRadar: z.object({ rangeM: z.number().positive(), hitMultiplier: z.number().min(0).max(1).optional(), rangingMultiplier: z.number().positive().optional() }).optional(),
  /**
   * 1隻の艦(艦級)。艦艇を1隻ずつの部隊にするときに書く(戦隊はシナリオの上級部隊 formations で組む)。
   * type:艦種(戦艦・重巡など。表示と AI の判断に使う)。beltMm・deckMm・turretMm:舷側・甲板・砲塔の装甲の厚さ。
   * batteries:砲・発射管の群れ。guns は門数(発射管の数)、bow・beam・stern は艦首・片舷・艦尾の方向へ向けられる数。
   * 群れに書いた武器は、撃つ方位の数だけ撃つ(要素の武器の数の代わり)。群れに書かない武器(対空など)は、要素の数のまま
   */
  ship: z
    .object({
      type: z.enum(["battleship", "battlecruiser", "heavy_cruiser", "light_cruiser", "destroyer", "carrier", "light_carrier", "escort", "auxiliary", "submarine"]),
      displacementT: z.number().positive().optional(),
      /** 旋回の直径(m、全速で舵いっぱい)。省略はルールパックの艦種ごとの値(naval.motion.handling) */
      turnDiameterM: z.number().positive().optional(),
      beltMm: z.number().min(0).default(0),
      deckMm: z.number().min(0).default(0),
      /** 空母の装甲した飛行甲板の厚さ(mm。大鳳・英の装甲空母)。これを抜けない爆弾は飛行甲板に穴を開けない。省略は0 */
      flightDeckMm: z.number().min(0).optional(),
      turretMm: z.number().min(0).default(0),
      /** 砲塔の基部(バーベット)・司令塔の装甲の厚さ(mm)。省略は砲塔・舷側と同じ */
      barbetteMm: z.number().min(0).optional(),
      conningTowerMm: z.number().min(0).optional(),
      /** 射撃指揮の質(砲戦の命中の確率の倍率。方位盤・測距儀・射撃用の電探。省略は1) */
      fireControl: z.number().positive().default(1),
      /** 魚雷の次発装填(積んでいる予備の斉射の数。省略は0=1度撃てば終わり) */
      torpedoReloads: z.number().int().min(0).default(0),
      /** 探照灯の届く距離(m)。暗いとき、撃つ艦はこの距離の内のいちばん近い敵の艦を照らす(naval.illumination)。省略は照らさない(使わない決まりの海軍も) */
      searchlightM: z.number().positive().optional(),
      /** 夜の見張り:暗いとき(naval.sighting.darkBelow 以下)の、艦を目で見つける距離の倍率(訓練された見張り員と夜用の双眼鏡。省略は1) */
      nightLookout: z.number().positive().default(1),
      /**
       * 艦載の水上偵察機(戦艦・巡洋艦のカタパルトから出す索敵機)。toe は水偵の航空隊の編制表(機数はその編制表の機の数)。
       * シナリオを読むとき、この艦を母艦にした航空隊「艦の ID~fp」を自動で載せる(シナリオに同じ ID があれば足さない)
       */
      floatplanes: z.object({ toe: z.string().min(1) }).optional(),
      /**
       * 潜水艦(type が submarine のとき。docs/research/submarines.md)。submergedKnots:水中の最大の速さ(ノット)、
       * batteryHours:満充電で低速(lowKnots)のまま潜っていられる時間(時間)。速く走ると naval.submarines.battery.drainExponent の割合で早く減る
       */
      submarine: z.object({ submergedKnots: z.number().positive(), batteryHours: z.number().positive(), lowKnots: z.number().positive().default(3) }).optional(),
      /** 対潜の装備(探信儀・聴音機と爆雷)。depthCharges:爆雷の攻撃(1回の散布)の回数 */
      asw: z.object({ depthCharges: z.number().int().min(0) }).optional(),
      /** 対艦誘導弾の予備(発射機に込めた分のほかに積む斉射の数。省略は0=発射機の分だけ) */
      missileReloads: z.number().int().min(0).default(0),
      /**
       * 誘導弾への備え(CW6)。層ごとに、届く距離・1分に撃てる数・1発で落とす見込み。area=艦隊の防空(ほかの艦へ向かう誘導弾も撃つ)、
       * point=自艦の防空(自艦へ向かう誘導弾だけ。短距離の誘導弾・機関砲)。chaff:チャフ・電波妨害で誘導弾の探知をそらす
       */
      missileDefense: z.array(z.object({ name: z.string().min(1), kind: z.enum(["area", "point"]), rangeM: z.number().positive(), perMin: z.number().positive(), pk: z.number().min(0).max(1) })).optional(),
      chaff: z.boolean().optional(),
      /** 地図の印に描く艦種の略号(省略は艦種から。艦種の決まりに合わない小艦艇=魚雷艇の PT など) */
      abbr: z.string().min(1).max(4).optional(),
      batteries: z
        .array(
          z.object({
            weapon: z.string().min(1),
            guns: z.number().int().min(0),
            /** 砲塔(砲架・発射管)の数。1発で失うのは1つの砲塔の砲。省略は2門ずつ(1門なら1) */
            mounts: z.number().int().min(1).optional(),
            bow: z.number().int().min(0),
            beam: z.number().int().min(0),
            stern: z.number().int().min(0),
            /** 1門あたりの徹甲弾・榴弾(対地・対空の弾)の数。省略は数えない(撃ち尽くさない)。砲戦(naval.gunnery.ammo)で減る */
            apPerGun: z.number().min(0).optional(),
            hePerGun: z.number().min(0).optional(),
          }),
        )
        .default([]),
    })
    .optional(),
  /** 航空隊を載せて発着艦できる(空母の戦隊。戦力が airGroups.carrierOpsMinStrength を下回ると発着艦できない) */
  carrier: z.boolean().optional(),
  /** 国(図鑑で分ける。de・us・jp・uk など。ID の頭から分からない航空隊に書く。省略は ID の頭から) */
  nation: z.string().min(1).optional(),
  /**
   * 航空隊(盤上の部隊)。母艦か陸の飛行場から、目標を指すと飛んで行って攻撃し、帰って再発進の準備をする。
   * role:fighter=戦闘機(敵の航空隊と空戦する)・strike=攻撃機(艦艇・部隊を攻撃する)・scout=索敵機。
   * speedMpm:巡航の速さ(m/分)。radiusM:行動半径(m。基地から目標までの距離の上限)。visionM:空から見つけられる距離(m)。
   * payloadT:輸送機1機で空輸できる量(トン。航空司令部の空輸)
   */
  air: z
    .object({
      role: z.enum(AIR_ROLES),
      speedMpm: z.number().positive(),
      radiusM: z.number().positive(),
      visionM: z.number().positive().optional(),
      payloadT: z.number().min(0).optional(),
      /** 飛ぶ高さ(CW3。省略は medium)。low=地形に隠れて低く飛ぶヘリコプター。対空の武器の高さの帯との倍率はルールパックの antiAir.altitude */
      altitude: z.enum(["low", "medium", "high"]).optional(),
      /**
       * 機上の電探(BVR2)。飛んでいる敵の航空隊を、見上げなら lookUpM・見下ろし(相手が低く飛ぶ air.altitude low)なら lookDownM まで見つける。
       * 電波で誘導する空対空の誘導弾は、この電探で捉えた目標にだけ撃てる。省略は電探なし(目で見る距離だけ)
       */
      radar: z.object({ lookUpM: z.number().positive(), lookDownM: z.number().min(0) }).optional(),
      /**
       * 夜・暗い間も飛べる(AIR3。電探や吊光弾を持つ夜間戦闘機・夜間雷撃の隊)。省略は昼だけ
       * (ルールパックの airGroups.night.radarAllWeather が真なら、機上の電探 radar を持つ機も夜に飛べる)
       */
      nightCapable: z.boolean().optional(),
      /**
       * 急降下爆撃の装備(ダイブブレーキ・急降下に耐える機体・降下の照準器。ジェットはスピードブレーキ)がある(ユーザー判断 2026-12)。
       * 攻撃機(role strike)は true のときだけ任務プリセットの急降下爆撃(dive)に出せる(双発でも装備があれば出せる)。
       * 戦闘機(戦闘爆撃)は省略で出せ、false で出せない
       */
      diveCapable: z.boolean().optional(),
      /**
       * 電子妨害の機(AIR3):飛んでいる間、radiusM の内の味方の航空隊を、敵の電探(機上・対空の捜索)が捉える距離と
       * 電波誘導の誘導弾の当たる見込みに multiplier を掛ける(いちばん強い妨害の1つ)
       */
      jammer: z.object({ radiusM: z.number().positive(), multiplier: z.number().min(0).max(1) }).optional(),
      /** 空中給油機(AIR3):区域の哨戒(空中給油の任務)で周回し、radiusM の内の味方の機に給油する(airGroups.tanker) */
      tanker: z.object({ radiusM: z.number().positive() }).optional(),
      /** 電波妨害と回避の装置で、この隊に向かう電波誘導の誘導弾の当たる見込みにかける倍率(BVR2。省略は1) */
      ecm: z.number().min(0).max(1).optional(),
      /** 上空直衛で上にいられる時間(分。BVR3。省略はルールパックの airGroups.capMinutes)。ジェット機は燃料の限りで短い */
      capMinutes: z.number().positive().optional(),
      /** 帰ってから再び出られるまで(分。BVR3。省略はルールパックの airGroups.turnaroundMinutes) */
      turnaroundMinutes: z.number().positive().optional(),
      /**
       * 選べる兵装(1機あたりの武器)と、積み替えにかかる時間(分)。最初の兵装がこの編制表の兵装。
       * シナリオを読むと、ほかの兵装の編制表「ID@兵装」ができる(loadouts.ts の expandLoadouts)。
       * 兵装を替えると、どの兵装にも出てこない武器(機銃など)は残し、兵装の武器だけを入れ替える
       */
      loadouts: z
        .array(
          z.object({
            id: z.string().min(1).regex(/^[^@]+$/),
            name: z.string().min(1),
            weapons: z.array(z.object({ weapon: z.string().min(1), count: z.number().int().positive() })).min(1),
            minutes: z.number().positive(),
          }),
        )
        .min(2)
        .optional(),
      /** 読み込みで付く:この編制表の兵装(loadouts の id)と、兵装を替える前の元の編制表の ID */
      loadout: z.string().optional(),
      baseToe: z.string().optional(),
    })
    .optional(),
  /**
   * 地図に描く兵科記号の補い(表示だけ。ルールには効かない)。echelon:規模の印(中隊 I・大隊 II・連隊 III・旅団 X)。
   * modifiers:兵科の印に重ねる印(空挺=翼、グライダー、機械化=楕円、自動車化、水陸両用=波、装甲=楕円)
   */
  symbol: z
    .object({
      echelon: z.enum(["company", "battalion", "regiment", "brigade"]).optional(),
      modifiers: z.array(z.enum(["airborne", "glider", "mechanized", "motorized", "amphibious", "armored"])).default([]),
    })
    .optional(),
});

export const ToePackSchema = z.object({
  id: z.string().min(1),
  notes: z.string().optional(),
  toes: z.record(z.string(), ToeSchema),
});

const ToePackInputSchema = z.object({
  id: z.string().min(1),
  notes: z.string().optional(),
  toes: z.record(z.string(), ToeSchema.extend({ elements: z.array(ToeElementInputSchema).min(1) })),
});
type ToeElementInput = z.infer<typeof ToeElementInputSchema>;

export type ToeElement = z.infer<typeof ToeElementSchema>;
export type Toe = z.infer<typeof ToeSchema>;
export type ToePack = z.infer<typeof ToePackSchema>;

/**
 * 編制表のパックを読む。人員・装備品で書いた要素は、装備品の一覧(catalog)から武器・耐久・装甲を出す。
 * 装備品を使うのに catalog を渡さなければ誤り
 */
export function parseToePack(input: unknown, catalog?: EquipmentCatalog): ParseResult<ToePack> {
  const raw = parseWith(ToePackInputSchema, input);
  if (!raw.ok) return raw;
  const errors: string[] = [];
  const toes: Record<string, unknown> = {};
  for (const [id, t] of Object.entries(raw.value.toes)) {
    toes[id] = { ...t, elements: t.elements.map((e, i) => resolveElement(e, catalog, (m) => errors.push(`toes.${id}.elements.${i}: ${m}`))) };
  }
  if (errors.length) return { ok: false, errors };
  return parseWith(ToePackSchema, { ...raw.value, toes });
}

/**
 * 人員・装備品で書いた要素から、撃つ武器・耐久・装甲を出す。
 * 武器:装備品ごとの武器 × 数(書いた weapons はその後ろに足す)。耐久:人員 × 1人あたりの耐久 + 車両の耐久 × 数。
 * 装甲:装甲の装備品(armored)があれば装甲の要素。装甲の厚さは、装甲の装備品のうちいちばん薄い値(面ごと)
 */
export function resolveElement(e: ToeElementInput, catalog: EquipmentCatalog | undefined, error: (m: string) => void): ToeElement | ToeElementInput {
  if (!e.equipment && e.personnel === undefined) {
    if (e.hitPoints === undefined) error("hitPoints か、人員(personnel)・装備品(equipment)を書いてください");
    return e;
  }
  // 耐久を書き、装備品を書かない要素の人員は数えるだけ(工兵の作業の人手など)。装備品の一覧は要らない
  if (!e.equipment && e.hitPoints !== undefined) return e;
  if (!catalog) {
    error("人員・装備品で書いた要素には、装備品の一覧(武器パックの equipment)が要ります");
    return e;
  }
  const weapons = new Map<string, number>();
  const categories: Record<string, number> = {};
  let vehicleHp = 0;
  const armoredItems: { armorMm?: ToeElement["armorMm"] }[] = [];
  const stab = { sum: 0, n: 0 };
  let sight: string | undefined;
  for (const ref of e.equipment ?? []) {
    const item = catalog.items[ref.item];
    if (!item) {
      error(`装備品 "${ref.item}" がありません`);
      continue;
    }
    for (const w of item.weapons) weapons.set(w.weapon, (weapons.get(w.weapon) ?? 0) + w.count * ref.count);
    categories[item.category] = (categories[item.category] ?? 0) + ref.count;
    vehicleHp += item.hitPoints * ref.count;
    if (item.armored) armoredItems.push(item);
    if (item.stabilized !== undefined && item.weapons.length) {
      stab.sum += item.stabilized * ref.count;
    }
    if (item.weapons.length && item.category !== "truck" && item.category !== "prime_mover") stab.n += ref.count;
    if (item.sight && !sight) sight = item.sight;
  }
  for (const w of e.weapons) weapons.set(w.weapon, (weapons.get(w.weapon) ?? 0) + w.count);
  const hitPoints = e.hitPoints ?? (e.personnel ?? 0) * catalog.personnelHitPoints + vehicleHp;
  if (!(hitPoints > 0)) error("耐久が0です(人員か、耐久を持つ装備品を書いてください)");
  const armored = e.armored ?? armoredItems.length > 0;
  const withArmor = armoredItems.filter((x) => x.armorMm).map((x) => x.armorMm!);
  const thinnest = (k: "front" | "side" | "rear" | "turretFront" | "turretSide") => {
    const v = withArmor.map((a) => (k === "rear" ? (a.rear ?? a.side) : a[k]));
    return v.every((x) => x !== undefined) && v.length ? Math.min(...(v as number[])) : undefined;
  };
  const derivedArmor = withArmor.length
    ? {
        front: thinnest("front")!,
        side: thinnest("side")!,
        rear: thinnest("rear")!,
        ...(thinnest("turretFront") !== undefined ? { turretFront: thinnest("turretFront")! } : {}),
        ...(thinnest("turretSide") !== undefined ? { turretSide: thinnest("turretSide")! } : {}),
        ...(withArmor.some((a) => a.heatMultiplier !== undefined) ? { heatMultiplier: Math.min(...withArmor.map((a) => a.heatMultiplier ?? 1)) } : {}),
      }
    : undefined;
  const armorMm = e.armorMm ?? (armored ? derivedArmor : undefined);
  return {
    ...e,
    weapons: [...weapons].map(([weapon, count]) => ({ weapon, count })),
    hitPoints,
    ...(armored ? { armored } : {}),
    ...(armorMm ? { armorMm } : {}),
    ...(Object.keys(categories).length ? { categories } : {}),
    ...(e.stabilized === undefined && stab.sum > 0 ? { stabilized: stab.sum / Math.max(1, stab.n) } : {}),
    ...(e.sight === undefined && sight ? { sight } : {}),
  };
}

/**
 * 装甲の要素が耐久に占める割合(装甲の部分と非装甲の部分を分けて持つ編制表だけ)。分けない編制表は null
 */
export function toeArmoredShare(toe: Toe): number | null {
  if (!toe.elements.some((e) => e.armored)) return null;
  const total = toeHitPoints(toe);
  return total > 0 ? toe.elements.filter((e) => e.armored).reduce((s, e) => s + e.count * e.hitPoints, 0) / total : null;
}

/** 満員のときの耐久の合計 */
export function toeHitPoints(toe: Toe): number {
  return toe.elements.reduce((s, e) => s + e.count * e.hitPoints, 0);
}

/** 装甲化率 armorRatio の目標に対する武器の効果 */
export function weaponEffectAgainst(w: Weapon, armorRatio: number, armoredFactor = 1): number {
  return w.effectiveness.soft * (1 - armorRatio) + w.effectiveness.armored * armoredFactor * armorRatio;
}

export interface PenetrationRules {
  lowRatio: number;
  highRatio: number;
  minFactor: number;
  /** 当たる弾のうち砲塔に当たる割合(砲塔の厚さを書いた要素だけ。省略は0) */
  turretShare?: number | undefined;
  /** 貫通力が装甲を大きく上回る(比が overmatchRatio 以上)と、効き目は overmatchFactor 倍(highRatio から直線)。一発で確実に撃破する。省略は1で頭打ち */
  overmatchRatio?: number | undefined;
  overmatchFactor?: number | undefined;
}

/** 貫通力 ÷ 装甲 の比から、装甲の部分への効き目の倍率(lowRatio 以下で minFactor、highRatio 以上で1) */
export function penetrationFactor(penetrationMm: number, armorMm: number, r: PenetrationRules): number {
  const ratio = penetrationMm / armorMm;
  if (ratio >= r.highRatio) {
    if (r.overmatchRatio === undefined || r.overmatchFactor === undefined || r.overmatchRatio <= r.highRatio) return 1;
    if (ratio >= r.overmatchRatio) return r.overmatchFactor;
    return 1 + ((r.overmatchFactor - 1) * (ratio - r.highRatio)) / (r.overmatchRatio - r.highRatio);
  }
  if (ratio <= r.lowRatio) return r.minFactor;
  return r.minFactor + ((1 - r.minFactor) * (ratio - r.lowRatio)) / (r.highRatio - r.lowRatio);
}

export type ArmorFace = "front" | "side" | "rear";
/** 装甲の要素1種類の厚さ(mm。車体と砲塔)と、その要素の重み(数 × 耐久) */
export interface ArmorPlate {
  front: number;
  side: number;
  rear: number;
  /** 砲塔の正面・側面・背後(砲塔がなければ undefined) */
  turret?: { front: number; side: number; rear: number };
  /** 成形炸薬に対する厚さの倍率(省略は1) */
  heat?: number;
  weight: number;
}

const armorCache = new WeakMap<Toe, ArmorPlate[] | null>();
/**
 * 編制表の装甲の要素ごとの厚さ(正面・側面・背後)と重み。どの要素にも書かれていなければ null。
 * 厚さは平均しない(パンターとIV号の混成なら、75mm砲はIV号だけを抜く。平均の厚さでは両方とも抜きにくくなってしまう)
 */
export function toeArmorPlates(toe: Toe): ArmorPlate[] | null {
  if (armorCache.has(toe)) return armorCache.get(toe)!;
  const out: ArmorPlate[] = [];
  for (const e of toe.elements) {
    if (!e.armorMm) continue;
    const a = e.armorMm;
    const turret = a.turretFront !== undefined ? { front: a.turretFront, side: a.turretSide ?? a.turretFront, rear: a.turretSide ?? a.turretFront } : undefined;
    out.push({ front: a.front, side: a.side, rear: a.rear ?? a.side, ...(turret ? { turret } : {}), ...(a.heatMultiplier !== undefined ? { heat: a.heatMultiplier } : {}), weight: e.count * e.hitPoints });
  }
  const r = out.length > 0 ? out : null;
  armorCache.set(toe, r);
  return r;
}

/** 装甲の厚さの、重みつきの平均(表示用。正面・側面・背後)。どの要素にも書かれていなければ null */
export function toeArmorMm(toe: Toe): { front: number; side: number; rear: number } | null {
  const plates = toeArmorPlates(toe);
  if (!plates) return null;
  const w = plates.reduce((a, p) => a + p.weight, 0);
  const avg = (f: ArmorFace) => plates.reduce((a, p) => a + p[f] * p.weight, 0) / w;
  return { front: avg("front"), side: avg("side"), rear: avg("rear") };
}

/**
 * 貫通力 pen の武器の、装甲の部分への効き目の倍率(要素ごとの倍率を重みで平均)。
 * 砲塔のある要素は、車体と砲塔の倍率を turretShare で按分する
 */
export function platesPenetrationFactor(pen0: number, plates: readonly ArmorPlate[], face: ArmorFace, r: PenetrationRules, heat = false): number {
  const share = r.turretShare ?? 0;
  let w = 0;
  let sum = 0;
  for (const p of plates) {
    w += p.weight;
    // 成形炸薬は複合装甲の倍率だけ厚く見える(貫通力を割るのと同じ)
    const pen = heat && p.heat ? pen0 / p.heat : pen0;
    const hull = penetrationFactor(pen, p[face], r);
    sum += (p.turret && share > 0 ? hull * (1 - share) + penetrationFactor(pen, p.turret[face], r) * share : hull) * p.weight;
  }
  return w > 0 ? sum / w : 1;
}

/** 貫通力を書いた直接射撃の武器を持つか */
export function toeHasPenetration(toe: Toe, weapons: WeaponPack): boolean {
  return toe.elements.some((e) => e.weapons.some((ref) => weapons.weapons[ref.weapon]!.bands.some((b) => b.penetrationMm !== undefined)));
}

/**
 * 満員のときに、距離 d で装甲化率 armorRatio の目標へ与える1分あたりの直接射撃の火力。
 * 武器ごとに「射程帯の火力 × 装甲化率で按分した効果」を合計する。
 */
export function toeDirectFirepower(toe: Toe, weapons: WeaponPack, d: number, armorRatio: number): number {
  return toeFire(toe, weapons, d, armorRatio, false).firepower;
}

/**
 * 火力と、その火力の制圧のしやすさ(武器ごとの suppression を火力で重みづけした平均)。
 * pierce:陣地に強い武器の entrenchmentPierce を火力で重みづけした平均。arcing:火力のうち曲射の武器の割合。
 * density・depth:隊形の密度・縦の深さの効き(武器の densityEffect・depthEffect を火力で重みづけした平均)。
 * indirect で直接射撃・間接射撃を選ぶ
 */
export function toeFire(
  toe: Toe,
  weapons: WeaponPack,
  d: number,
  armorRatio: number,
  indirect: boolean,
  /** 要素ごとの火力の倍率(装甲・非装甲の部分の残り具合。省略は1) */
  elementWeight?: (e: ToeElement) => number,
  /** 目標の装甲の要素ごとの厚さ・撃たれる面・貫通の規則。貫通力を持つ武器の、装甲の部分への効き目に効く */
  armor?: { plates: readonly ArmorPlate[]; face: ArmorFace; rules: PenetrationRules },
  /** 使わない武器(艦艇でない目標への魚雷・撃ち尽くした魚雷など) */
  skip?: (w: Weapon) => boolean,
  /** 武器ごとの火力の倍率(誘導弾の当たり。省略は1) */
  weaponWeight?: (w: Weapon) => number,
): { firepower: number; suppression: number; pierce: number; arcing: number; density: number; depth: number; morale: number; volley: number } {
  let total = 0;
  let morale = 0;
  let volley = 0;
  let weighted = 0;
  let pierce = 0;
  let arcing = 0;
  let density = 0;
  let depth = 0;
  for (const e of toe.elements) {
    const k = elementWeight ? elementWeight(e) : 1;
    if (k <= 0) continue;
    for (const ref of e.weapons) {
      const w = weapons.weapons[ref.weapon]!;
      if (w.indirect !== indirect) continue;
      if (skip?.(w)) continue;
      const power = weaponPowerAt(w, d) * (weaponWeight ? weaponWeight(w) : 1);
      if (power === 0) continue;
      const pen = armor ? weaponPenetrationAt(w, d) : undefined;
      const effect = pen === undefined ? weaponEffectAgainst(w, armorRatio) : weaponEffectAgainst(w, armorRatio, platesPenetrationFactor(pen, armor!.plates, armor!.face, armor!.rules, !!w.heat));
      const f = k * e.count * ref.count * power * effect;
      total += f;
      weighted += f * w.suppression;
      pierce += f * w.entrenchmentPierce;
      const band = weaponBandAt(w, d);
      density += f * (band?.densityEffect ?? w.densityEffect);
      depth += f * (band?.depthEffect ?? w.depthEffect);
      morale += f * (band?.moraleEffect ?? 1);
      if (w.volley) volley += f;
      if (w.arcing) arcing += f;
    }
  }
  const avg = (x: number) => (total > 0 ? x / total : 0);
  return { firepower: total, suppression: total > 0 ? weighted / total : 1, pierce: avg(pierce), arcing: avg(arcing), density: avg(density), depth: avg(depth), morale: total > 0 ? morale / total : 1, volley: avg(volley) };
}

/** 直接射撃の最大射程(直接射撃の武器がなければ0) */
export function toeDirectMaxRange(toe: Toe, weapons: WeaponPack): number {
  return maxRange(toe, weapons, false);
}

/** 間接射撃の最大射程(間接射撃の武器がなければ0) */
export function toeIndirectMaxRange(toe: Toe, weapons: WeaponPack): number {
  return maxRange(toe, weapons, true);
}

function maxRange(toe: Toe, weapons: WeaponPack, indirect: boolean): number {
  let max = 0;
  for (const e of toe.elements) {
    for (const ref of e.weapons) {
      const w = weapons.weapons[ref.weapon]!;
      if (w.indirect === indirect) max = Math.max(max, weaponMaxRange(w));
    }
  }
  return max;
}

/** 満員のときに、距離 d の地点へ撃ち込む1分あたりの間接射撃の火力(装甲化率 armorRatio の目標に対して) */
export function toeIndirectFirepower(toe: Toe, weapons: WeaponPack, d: number, armorRatio: number): number {
  return toeFire(toe, weapons, d, armorRatio, true).firepower;
}

/** 間接射撃で撃っている間の弾薬消費(トン/分)。射程内の武器だけ */
export function toeIndirectAmmoPerMin(toe: Toe, weapons: WeaponPack, d: number): number {
  let total = 0;
  for (const e of toe.elements) {
    for (const ref of e.weapons) {
      const w = weapons.weapons[ref.weapon]!;
      if (w.indirect && weaponMaxRange(w) >= d) total += e.count * ref.count * w.ammoPerMin;
    }
  }
  return total;
}

/**
 * 砲弾の携行の量(トン)。間接射撃の武器の門数 × 基数 × 1発の重さ(ammoPerMin ÷ 発射の速さ)。
 * shells はルールパックの supply.shells(省略=砲弾を分けない時代は0)
 */
export function toeShellCapacityT(toe: Toe, weapons: WeaponPack, shells: { basicLoadRounds: number; roundsPerMinute: number } | undefined): number {
  if (!shells) return 0;
  let total = 0;
  for (const e of toe.elements) {
    for (const ref of e.weapons) {
      const w = weapons.weapons[ref.weapon];
      if (!w?.indirect || w.ammoPerMin <= 0) continue;
      total += e.count * ref.count * (w.basicLoadRounds ?? shells.basicLoadRounds) * (w.ammoPerMin / shells.roundsPerMinute);
    }
  }
  return total;
}

/** 斉射の武器(武器の volley)を持つか */
export function toeHasVolley(toe: Toe, weapons: WeaponPack): boolean {
  return toe.elements.some((e) => e.weapons.some((r) => !!weapons.weapons[r.weapon]?.volley));
}
