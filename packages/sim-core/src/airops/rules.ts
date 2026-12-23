import { z } from "zod";

/**
 * 空の作り直し(docs/air-design.md)のデータの形。ルールパックの `airOps` と、シナリオの `airForces`。
 * 数値はすべてデータに置く(仮置きは TODO(要裏取り))
 */

/** 機種の役割(編制表の air.role)。strike・scout は海の盤上の航空隊のもの。attackHelicopter は冷戦の攻撃ヘリコプター(CW3b) */
export const AIR_ROLES = ["fighter", "fighterBomber", "diveBomber", "attack", "bomber", "recon", "transport", "strike", "scout", "attackHelicopter"] as const;
export type AirRole = (typeof AIR_ROLES)[number];

/**
 * 任務。support=要請の地点を叩く(即応・予約)、recon・airlift=予約の偵察・空輸、escort=攻撃の編隊の護衛、intercept=敵の編隊の迎撃(戦闘機は自動)、
 * armedRecon=武装偵察(要請に使われていない攻撃機を航空司令部が自動で出し、見つけた敵を叩く。ユーザー判断)、
 * patrol=戦場の上空を張る(戦闘機の使い方の「上空を張る」の飛行隊が交代で出す。ユーザー判断 2026-12)
 */
export const AIR_MISSIONS = ["support", "recon", "airlift", "escort", "intercept", "armedRecon", "patrol"] as const;
export type AirMissionKind = (typeof AIR_MISSIONS)[number];

/**
 * 戦闘機の使い方(飛行隊ごとに1つ。ユーザー判断 2026-12)。standard=今までどおり(攻撃の編隊に1編隊の護衛・敵の編隊ごとに1編隊の迎撃)、
 * escort=護衛を厚く(攻撃・偵察・空輸の機数に合わせて付く)、patrol=戦場の上空を張る(交代で1編隊を居続けさせ、来た敵の編隊にすぐ襲いかかる)、
 * strafe=機銃掃射(迎撃に取っておく分を残して、武装偵察で地上の敵を撃つ)。迎撃にはどの使い方でも出せる機が出る
 */
export const FIGHTER_USES = ["standard", "escort", "patrol", "strafe"] as const;
export type FighterUse = (typeof FIGHTER_USES)[number];

/**
 * ルールパックの airOps。roles:役割ごとの、1日の出撃の上限・積み直しの分・編隊の機数・空域にいられる分・就ける任務。
 * 1機の1回の出撃にかかる時間 = 行き帰り(基地からの距離 ÷ 巡航の速さ × 2)+ 空域にいる時間 + 積み直し。
 * 帰ってきた機は積み直し(turnaroundMinutes)が済むまで次の出撃に出せない。maxSortiesPerDay:1機が1日に出られる回数(飛行隊の機数 × これ。整備・搭乗員の休み。省略は上限なし)
 */
export const AirOpsRulesSchema = z.object({
  notes: z.string().optional(),
  effectsNotes: z.string().optional(),
  flightNotes: z.string().optional(),
  rangeNotes: z.string().optional(),
  photoReconNotes: z.string().optional(),
  roles: z.record(
    z.string(),
    z.object({
      maxSortiesPerDay: z.number().positive().optional(),
      turnaroundMinutes: z.number().min(0),
      flightSize: z.number().int().min(1),
      stationMinutes: z.number().positive(),
      missions: z.array(z.enum(AIR_MISSIONS)).min(1),
      /** 攻撃にかける分(省略は flight.strikeMinutes)。攻撃ヘリコプターは地形に隠れて浮かび、誘導弾を1発ずつ撃つので長い(CW3b) */
      strikeMinutes: z.number().positive().optional(),
    }),
  ),
  /**
   * 盤上の飛行(AIR3)。interceptRadiusM:戦闘機が敵の編隊に襲いかかる距離。airCombatScale:空戦の損害の物差し(相手の対空の力 × 分 × これ ÷ 1機の耐久 = 失う機数)。
   * strikeMinutes:攻撃にかける分(この間、目標のまわり strikeRadiusM に損害)。flakRadiusM・flakScale:攻撃中・低空の編隊を撃つ対空砲の届く距離と損害の物差し。
   * abortChance:攻撃の編隊が戦闘機に襲われたとき、爆弾を捨てて帰る確率(1分ごと)。sightM:地上の部隊・編隊から敵の編隊が見える距離。
   * visionM:空から地上の部隊を見つける距離(機種の air.visionM がなければ)。airliftPayloadT:輸送機1機で空輸できるトン(機種の air.payloadT がなければ)。
   * warningMinutes:警戒の網(電探・監視哨)が、地図の端に入ってくる敵の編隊を何分前に知らせるか(戦闘機が迎え撃ちに飛び立つ)
   */
  flight: z
    .object({
      interceptRadiusM: z.number().positive(),
      airCombatScale: z.number().min(0),
      strikeMinutes: z.number().positive(),
      strikeRadiusM: z.number().positive(),
      flakRadiusM: z.number().positive(),
      flakScale: z.number().min(0),
      /**
       * 対空砲火の飽和(ユーザー判断 2026-12-10)。書けば、まわりの対空の力の合計 F を S × (1 − e^(−F/S)) に直して撃つ:
       * 少ないうちはほぼ比例、厚い所では S に近づく(撃てる砲は限られ、編隊は避けて飛ぶ)。書かなければ比例のまま
       */
      flakSaturation: z.number().positive().optional(),
      /**
       * 戦闘機の仕事でない編隊(攻撃・偵察・空輸)を戦闘機が撃つときの倍率(ユーザー判断 2026-12-10)。
       * 爆弾を抱えた機・編隊を組んだ機は避けられず、戦闘機は後ろから何度も撃てる。書かなければ1
       */
      vsBomberMultiplier: z.number().min(0).optional(),
      abortChance: z.number().min(0).max(1),
      /** 1回の出撃で空戦できる分(弾と燃料の限り) */
      combatMinutes: z.number().positive().default(5),
      sightM: z.number().positive(),
      visionM: z.number().positive(),
      airliftPayloadT: z.number().min(0).default(2),
      warningMinutes: z.number().min(0).default(15),
      /**
       * 空戦で落ちる機の倍率を、落とされる機の飛ぶ高さ(編制表の air.altitude。省略は medium)ごとに(CW3b。書かない高さは1)。
       * 地形に隠れて低く飛ぶヘリコプターは、戦闘機に見つけにくく撃ちにくい
       */
      altitudeAirCombatTaken: z.object({ low: z.number().min(0).optional(), medium: z.number().min(0).optional(), high: z.number().min(0).optional() }).optional(),
    })
    .default({ interceptRadiusM: 8000, airCombatScale: 0.05, strikeMinutes: 5, strikeRadiusM: 600, flakRadiusM: 2500, flakScale: 0.01, abortChance: 0.15, combatMinutes: 5, sightM: 15000, visionM: 6000, airliftPayloadT: 2, warningMinutes: 15 }),
  /**
   * 効果。photoDelayMinutes:偵察の写真が判読されて届くまでの分。claimInflation:編隊が帰って報告する戦果の誇張の幅(実際の何倍か)
   */
  effects: z
    .object({
      photoDelayMinutes: z.number().min(0),
      claimInflation: z.object({ min: z.number().min(0), max: z.number().min(0) }),
      /** 攻撃の損害の倍率(機数 × 1機の武器の威力 × 戦闘の damageScale にかける)。省略は1 */
      strikeScale: z.number().min(0).default(1),
      /** 攻撃の士気への打撃の倍率(空からの攻撃は士気をくじく)。省略は1 */
      moraleMultiplier: z.number().min(0).default(1),
      /** 足止め:攻撃を受けた部隊は minutes 分のあいだ、移動の速さが speedMultiplier 倍(散って身を隠す)。省略は足止めなし */
      pin: z.object({ minutes: z.number().positive(), speedMultiplier: z.number().min(0).max(1) }).optional(),
      /**
       * 爆弾の落とし方(武器の airBomb)ごとの、非装甲・装甲の部分への効き目の倍率。dive=急降下爆撃の装備のある機(編制表の
       * air.diveCapable)、glide=装備のない単発機の降下・低空の爆撃(戦闘爆撃機・襲撃機)、level=爆撃機の水平爆撃。省略は1
       */
      delivery: z
        .object({
          dive: z.object({ soft: z.number().min(0), armored: z.number().min(0) }),
          glide: z.object({ soft: z.number().min(0), armored: z.number().min(0) }),
          level: z.object({ soft: z.number().min(0), armored: z.number().min(0) }),
        })
        .optional(),
    })
    .default({ photoDelayMinutes: 120, claimInflation: { min: 1.5, max: 3 }, strikeScale: 1, moraleMultiplier: 1 }),
  /**
   * 武装偵察(ユーザー判断):航空司令部が、要請に取っておく分(飛行隊の機数の reserveShare)を残した攻撃機を自動で戦場へ出す。
   * 編隊は陣営が知っている敵のあたり(なければ地図の真ん中)へ飛び、自分の目(機種の visionM)で見つけた敵の部隊を叩く(道路を縦隊で動く部隊を先に)。
   * 見つけられなければ空域の時間が過ぎて帰る。省略は武装偵察なし
   */
  armedRecon: z
    .object({
      reserveShare: z.number().min(0).max(1),
      /**
       * 1日に散らす(ユーザー判断):その日の武装偵察の出撃を、飛べる昼(flyingDayMinutes)の経った割合だけ出す。
       * 省略・false は、出せる機を出せるようになった瞬間に全部出す(朝にまとめて飛び立つ)
       */
      paced: z.boolean().optional(),
    })
    .optional(),
  /**
   * 写真偵察(ユーザー判断:航空偵察は地図全体が分かるように、誤報も含めて)。省略は前の決まり(偵察機の見張りの距離の内の敵を全部写す)。
   * wholeMap:戦場の上に着いたとき、地図全体の敵の地上の部隊を1回撮る。写る見込み = detectChance × 地形の隠蔽 × 姿勢の見つかりにくさ
   *   × 動いた部隊の movingMultiplier ×(1 − 陣地の段 × entrenchedPerLevel)。
   * 誤り:位置は positionErrorM まで、兵種は misidentifyChance で取り違え、1回の偵察で平均 falseReports 個の、いない部隊(擬装・取り違え)を報告する。
   * いない部隊の報告は phantomMinutes で消え、自陣営の部隊がその位置の phantomClearM の内に来れば消える
   */
  photoRecon: z
    .object({
      wholeMap: z.boolean(),
      detectChance: z.number().min(0).max(1),
      movingMultiplier: z.number().min(0),
      entrenchedPerLevel: z.number().min(0).max(1),
      positionErrorM: z.number().min(0),
      misidentifyChance: z.number().min(0).max(1),
      falseReports: z.number().min(0),
      phantomMinutes: z.number().positive(),
      phantomClearM: z.number().positive(),
      /**
       * 偵察機の飛行隊がない・出せないときに、偵察に回せる飛行隊の任務(戦闘機・戦闘爆撃機の写真偵察型。史実の戦術偵察)と、
       * 1回に出す機数。省略は偵察機の飛行隊だけ
       */
      fallbackMissions: z.array(z.enum(AIR_MISSIONS)).optional(),
      fallbackAircraft: z.number().int().min(1).optional(),
    })
    .optional(),
  /**
   * 戦闘機の使い方(FIGHTER_USES)の数値。escortDraw:空戦で、戦闘機の仕事の編隊が相手の力を引きつける重み(機数 × これ。攻撃の編隊は機数 × 1)。
   * 厚い護衛ほど敵の戦闘機の力が攻撃の編隊に向かわない。escortPerAircraft:護衛を厚くした飛行隊が、守る編隊の1機あたりに付ける機数。
   * patrolReserveShare・strafeReserveShare:上空を張る・機銃掃射の飛行隊が、迎撃に取っておく機の割合。
   * patrolChaseM:上空を張る編隊が、見えた敵の編隊へ向かう距離。数値は仮置き
   */
  fighterUse: z
    .object({
      escortDraw: z.number().min(0),
      escortPerAircraft: z.number().min(0),
      patrolReserveShare: z.number().min(0).max(1),
      strafeReserveShare: z.number().min(0).max(1),
      patrolChaseM: z.number().min(0),
    })
    .default({ escortDraw: 2, escortPerAircraft: 1, patrolReserveShare: 0.25, strafeReserveShare: 0.5, patrolChaseM: 15000 }),
  /** 飛べる昼の長さ(分)。1機が1日に回れる回数(昼 ÷ 1回の出撃の時間)と、武装偵察を1日に散らすのに使う。省略は回数の計算に使わない */
  flyingDayMinutes: z.number().positive().optional(),
  /**
   * 行動半径(ユーザー判断)。基地までの距離が機種の行動半径(編制表の air.radiusM。飛行隊の radiusM で書き換えられる)を超える飛行隊は出せない。
   * 行動半径の fullStationShare までは空域に役割の stationMinutes いられ、そこから行動半径までは minStationShare まで短くなる(燃料の残り)
   */
  range: z
    .object({
      fullStationShare: z.number().min(0).max(1),
      minStationShare: z.number().min(0).max(1),
    })
    .optional(),
  /**
   * 天候の予報(AIR5)。leadTurns ターン先まで。先のターンほど外れやすい(1ターン先ごとに errorPerTurn、上限 maxError の確率で、天候の並びの隣にずれる)
   */
  forecast: z
    .object({
      leadTurns: z.number().int().min(0),
      errorPerTurn: z.number().min(0).max(1),
      maxError: z.number().min(0).max(1),
    })
    .default({ leadTurns: 9, errorPerTurn: 0.04, maxError: 0.35 }),
  /** 要請:予約は、来てほしいターンの何ターン前までに出すか */
  requests: z
    .object({
      preplanLeadTurns: z.number().int().min(0).default(2),
    })
    .default({}),
});
export type AirOpsRules = z.infer<typeof AirOpsRulesSchema>;

/**
 * シナリオの航空司令部(盤の外。陣営ごと)。攻撃機は地上の要請(即応・予約)でだけ飛び、戦闘機は護衛と迎撃に自動で出る。
 * bases:基地。distanceM は戦場(地図の真ん中)までの距離(m)。squadrons:飛行隊(機種の編制表・機数・練度・基地)。
 * requestsPerDay:地上の指揮官が出せる要請の1日の枠(支援ポイントとは別。省略は枠なし)
 */
export const AirForceSchema = z.object({
  id: z.string().min(1),
  side: z.string().min(1),
  name: z.string().min(1),
  /**
   * 基地。bearingDeg は地図の真ん中から見た基地の方位(省略は陣営の部隊の重心の方)。
   * weather:基地の天候(戦場と別。AIR5)。書けば、シナリオの天候と同じ確率で別に移り変わり、予定 schedule があればそれに従う。省略は戦場と同じ
   */
  bases: z
    .array(
      z.object({
        id: z.string().min(1),
        name: z.string().min(1),
        distanceM: z.number().min(0),
        bearingDeg: z.number().optional(),
        weather: z
          .object({
            initial: z.string(),
            allowed: z.array(z.string()).optional(),
            schedule: z.array(z.object({ turn: z.number().int().min(2), weather: z.string(), allowed: z.array(z.string()).optional() })).optional(),
          })
          .optional(),
      }),
    )
    .min(1),
  squadrons: z
    .array(
      z.object({
        id: z.string().min(1),
        name: z.string().min(1),
        toe: z.string().min(1),
        base: z.string().min(1),
        aircraft: z.number().int().min(1),
        training: z.enum(["green", "regular", "veteran", "elite"]).optional(),
        /** 機種の行動半径(m)を、この飛行隊について書き換える(汎用の機種で史実の長い足を表す。出典は notes に) */
        radiusM: z.number().positive().optional(),
        /** 戦闘機の始めの使い方(FIGHTER_USES。省略は標準。戦役の制空任務で出た戦闘機は上空を張る) */
        use: z.enum(FIGHTER_USES).optional(),
        /**
         * 機の質(機種の世代。1=編制表の機種どおり。ユーザー判断 2026-12):空戦の力と、襲った攻撃の編隊に爆弾を捨てさせる見込みに掛ける。
         * 汎用の機種で世代の違いを表す(戦役の航空隊の fighterQuality から)。0.5〜2
         */
        quality: z.number().min(0.5).max(2).optional(),
      }),
    )
    .min(1),
  /**
   * 警戒の網(電探・監視哨)が、敵の編隊を何分前に知らせるか(ルールパックの airOps.flight.warningMinutes をこの航空司令部について書き換える)。
   * 戦闘機は、知らせを受けて飛び立ち、敵の編隊が戦場を離れる前に着けるときだけ迎え撃つ
   */
  warningMinutes: z.number().min(0).optional(),
  /** 要請の1日の枠(省略は枠なし=出せる機の回りだけが上限。ユーザー判断で枠を外した) */
  requestsPerDay: z.number().int().min(0).optional(),
  /**
   * この戦場に回ってくる割合(戦闘ごとの運。ユーザー判断)。航空軍団は戦線全体を受け持つので、飛行隊の機数のうちこの戦場に使えるのは一部。
   * 戦闘の始めに min〜max から引く(戦闘の種で決まり、主の乱数列は使わない)。省略は全部。戦役の戦闘では、作戦の層で決めた値を min = max で渡す
   */
  allotment: z.object({ min: z.number().min(0).max(1), max: z.number().min(0).max(1) }).refine((a) => a.min <= a.max, "allotment.min は max 以下").optional(),
  /** 出典・仮置きの覚え書き */
  notes: z.string().optional(),
});
export type AirForce = z.infer<typeof AirForceSchema>;
