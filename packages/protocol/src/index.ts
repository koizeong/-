import { z } from "zod";
import { CustomBundleSchema, SeaOrderSchema } from "@brigade/sim-core";
import type {
  AirRole,
  FireObservationRules,
  SeaOrder,
  CustomBundle,
  DevelopmentRules,
  ToePack,
  WeaponPack,
  HqCommand,
  Objective,
  RejectedHqCommand,
  RejectedOrder,
  RoadNetworkDef,
  RoutePreview,
  SideReplay,
  SideView,
  SideVictory,
  TerrainMapDef,
  UnitModifiers,
  UnitOrder,
  VictoryResult,
  ZoneWarning,
} from "@brigade/sim-core";

/**
 * サーバーとクライアントの間のメッセージ(WebSocket、JSON)。
 * サーバーは権威(設計ルール2)。クライアントに送るのは、その陣営に見える情報と、両陣営に公開の静的な情報だけ(設計ルール3)。
 */

/** 戦闘の静的な情報(両陣営に公開してよいものだけ) */
/** 配属された中隊の内訳(表示用) */
export interface AttachmentInfo {
  /** 中隊の名前(元の編制表の要素の名前) */
  name: string;
  count: number;
  /** 元の部隊の ID・兵科・編制表の名前 */
  from: string;
  branch: string;
  fromToeName: string;
  /** 装甲の中隊か(護衛が効く) */
  armored: boolean;
  /** 部隊の耐久のうち、この中隊が占める割合 */
  share: number;
}

export interface ScenarioInfo {
  id: string;
  name: string;
  description?: string;
  /** このクライアントの陣営 */
  mySide: string;
  sides: { id: string; name: string }[];
  map: TerrainMapDef;
  roads: RoadNetworkDef;
  objectives: Objective[];
  /** 勝利条件(両陣営に公開)。陣営ID → 決定的勝利・限定的勝利の条件 */
  /** 陣営ごとの勝利条件(勝利点制。条件と、段階ごとの勝利点の下限・満たすべき条件) */
  victory: Record<string, SideVictory>;
  /** 名前の表(表示用) */
  terrainNames: Record<string, string>;
  /** 姿勢。lastStand は死守の重みに数える姿勢、immobile は移動できない姿勢(表示用) */
  /** effectTurns:効果の続くターン数(省略は無期限。過ぎると息切れ) */
  /** branches:取れる兵科(省略はすべて)。shape:地図に描く形。frontageMultiplier:正面幅の倍率 */
  stances: {
    id: string;
    name: string;
    lastStand: boolean;
    immobile: boolean;
    effectTurns?: number;
    branches?: string[];
    shape: "line" | "wedge" | "ring";
    frontageMultiplier: number;
    /** 包囲されている間の形と正面幅(死守は輪になる。ルールパックの姿勢の whenEncircled) */
    whenEncircled?: { shape?: "line" | "wedge" | "ring"; frontageMultiplier?: number };
    /** 説明(ルールパックの姿勢の notes。画面の選択の下に出す) */
    notes?: string;
    /** 予備:ほかの姿勢へすぐ移れる */
    releaseImmediate?: boolean;
    /** 取れる自陣営の部隊(条件のある姿勢=浸透。練度・装備品。省略は兵科で決まる) */
    units?: string[];
  }[];
  defaultStance: string;
  branchNames: Record<string, string>;
  toeNames: Record<string, string>;
  /**
   * 海戦(艦艇の陣形の一覧と、艦艇・空母・航空隊の編制表)。艦艇の戦隊は陣形を変えられ、航空隊は攻撃・上空直衛・索敵・帰投の命令を受ける。
   * 海戦のないシナリオでは省略
   */
  fleet?: {
    formations: { id: string; name: string }[];
    defaultFormation: string;
    changeSeconds: number;
    /** 艦艇の戦隊の編制表(ID → 空母か) */
    /** single:1隻ずつの艦(編制表の ship。艦を選ぶと戦隊の旗艦を選ぶ)。type:艦種 */
    shipToes: Record<string, { carrier: boolean; single?: boolean; type?: string; torpedoes?: boolean; missiles?: boolean; abbr?: string }>;
    /** 自沈できる艦の戦力の上限(これを下回るか動けない艦。ルールパックの naval.crew.scuttleBelow) */
    scuttleBelow?: number;
    /** 肉薄雷撃:撃つ距離(m)と、命じられる戦隊の旗艦の艦種(ルールパックの naval.torpedoes.closeLaunchM・closeAttackLeaders) */
    torpedoClose?: { launchM: number; leaders: string[] };
    /** 任務部隊(配備の型・役割・信号の秒。陣営の信号の手段は sideSignals) */
    taskForces?: {
      dispositions: { id: string; name: string; kind: "column" | "stations" }[];
      roles: { id: string; name: string; torpedoAttackM?: number }[];
      signals: { flagSec: number; radioSec: number; nightMultiplier: number; mixedMultiplier: number };
      sideSignals: Record<string, { radio: boolean; mixed: boolean }>;
    };
    /** 航空隊の編制表(ID → 役割・行動半径 m・機数・巡航の速さ m/分) */
    /** loadout・loadouts:兵装を選べる航空隊の今の兵装と、選べる兵装(積み替えの時間(分)・その兵装の編制表の ID) */
    /** ordnance:積んでいる爆弾・魚雷の種類(loadouts の kind も) */
    /** night:夜に飛べる・missiles:対艦誘導弾を積む・antiRadiation:対電波放射源の誘導弾を積む・jammer:電子妨害の機・tanker:給油機(AIR3) */
    airToes: Record<string, { role: AirRole; radiusM: number; aircraft?: number; speedMpm?: number; ordnance?: "bomb" | "torpedo"; loadout?: string; loadouts?: { id: string; name: string; minutes: number; toe: string; kind?: "bomb" | "torpedo" }[]; night?: boolean; noDive?: boolean; diveHitMultiplier?: number; missiles?: boolean; antiRadiation?: boolean; jammer?: boolean; tanker?: boolean; visionM?: number }>;
    turnaroundMinutes: number;
    /** 航空隊の任務プリセット(ルールパックの airGroups.missions。docs/air-missions.md)と、扇の索敵の線の上限・高さの帯があるか */
    airMissions?: { id: string; name: string; kind: "strike" | "patrol" | "cap" | "search" | "alert"; shape?: "sector" | "route" | "area"; method?: boolean; dive?: boolean; roles?: string[]; approach?: "beam" | "direct"; sync?: boolean; escort?: boolean; pursue?: "bombers" | "all"; asw?: boolean; skip?: boolean; missile?: boolean; armedRecon?: boolean; night?: boolean; flares?: boolean; sead?: boolean; jam?: boolean; tanker?: boolean; loadout?: "torpedo" | "bomb"; altitude?: "low" | "medium" | "high"; rotate?: number; notes?: string }[];
    searchMaxLines?: number;
    searchMaxWaypoints?: number;
    /** 空から見つけられる距離の既定(m。区域の索敵の輪の間を見込むのに使う) */
    defaultVisionM?: number;
    /** 攻撃隊(PKG。ルールパックの airGroups.package):1つの攻撃隊にできる基地の間の距離・経由点の上限・集合を待つ上限・分かれる距離 */
    airPackage?: { joinRadiusM: number; maxWaypoints: number; formUpMaxMinutes: number; splitM: number };
    /** 制空の厚さ(CAP1。ルールパックの airGroups.coverage):厚さ = 機数 ÷ refAircraft × (refRadiusM ÷ 半径)² */
    coverage?: { refAircraft: number; refRadiusM: number; reactMinutes: number };
    /** 母艦の甲板が使えない境(火災がこれを超える・飛行甲板の穴がこれを超える・戦力がこれを下回る)。発艦できない空母を画面に出す */
    deckLimits?: { maxFire?: number; flightDeckOpsMax?: number; minStrength?: number };
    altitudes?: boolean;
    torpedoNeedsLow?: boolean;
    /** 攻撃にかける分・直衛でいられる分・1隊の発艦にかかる分(出撃の見込みに使う) */
    strikeMinutes?: number;
    capMinutes?: number;
    launchMinutes?: number;
    /** 艦の砲の名前(武器ID → 名前。残りの弾の表示に使う) */
    gunNames?: Record<string, string>;
    /** 艦の取れる動き(姿勢。回避運動・煙幕など) */
    stances?: { id: string; name: string; notes?: string }[];
  };
  /**
   * 自陣営の部隊の編制表に配属された中隊(編制表ID → 配属の一覧)。歩兵直協の戦車・突撃砲など。
   * 中隊は部隊の一部として撃ち、撃たれる(装甲の部分は近くの敵から歩兵が護衛する)。地図の印と部隊の欄の内訳に使う
   */
  attachments: Record<string, AttachmentInfo[]>;
  /** 自陣営の部隊の表示名(部隊ID → 名前。シナリオに書いたものだけ。ないものは ID を出す) */
  unitNames: Record<string, string>;
  /**
   * 自陣営の指揮区分(オンライン対戦で陣営を何人かで受け持つ。シナリオの commands。書かれていなければ陣営まるごと1つ)と、
   * 自陣営の部隊(増援・空挺も)がどの指揮区分に入るか
   */
  commands?: { id: string; name: string }[];
  unitCommands?: Record<string, string>;
  /** 自陣営の指揮官(部隊・上級部隊の指揮官。特性は名前と説明つき)。fictional は架空の人物 */
  commanders: CommanderInfo[];
  /** 自陣営の上級部隊(上級部隊ID → 名前・上の上級部隊・直属の部隊)。隷下をまとめて選び、まとめた命令は上級部隊ごとに指揮ポイント1つ */
  formations: Record<string, { name: string; parent?: string | undefined; units: string[] }>;
  /** 地図に描く兵科記号(兵科ごとの印と、編制表ごとの規模・重ねる印) */
  symbols: UnitSymbols;
  /** 暗い時間のターン(昼のターンだが暗い。夜明け前・夜襲など。表示用) */
  darkTurns: { from: number; to: number }[];
  fogDensity: string;
  /** 情報の霧の濃さの名前(表示用) */
  fogDensityName: string;
  /** 1ターンに増える支援ポイント(null は無制限。部隊への命令は使わず、砲撃・航空の要請などの支援が使う。使わなかった分は持ち越す) */
  commandPoints: number | null;
  /** 始めの支援ポイントの持ち点(霧の情報の supportBank がないときの持ち越し) */
  supportPointsStart?: number;
  maxTurns: number;
  night: { turn: number; hours: number; everyTurns?: number | undefined } | null;
  /** 1日目の日付(YYYY-MM-DD。表示用。なければ日付を出さない) */
  startDate?: string;
  /** 史実の結末(結果の画面で比べる)。史実のないシナリオ(演習)にはない */
  historicalOutcome?: { winner: string | null; level: "decisive" | "limited" | "draw"; summary: string; losses?: Record<string, { share: number; text: string }> | undefined; lossNote?: string | undefined };
  turnSeconds: number;
  startHour: number;
  weatherNames: Record<string, string>;
  /** 航空機が飛べない天候 */
  noFlyWeather?: string[];
  /** 自陣営の航空戦力の有無 */
  air: { strike: boolean; airlift: boolean; fighters: boolean };
  /**
   * 自陣営の航空司令部(盤の外の別の指揮系統。docs/air-design.md)。飛行隊の機種名・役割、要請の1日の枠、事前計画を前もって出すターン数、
   * 編隊の攻撃の半径。航空司令部のないシナリオでは空
   */
  airForces: {
    id: string;
    name: string;
    /** 要請の1日の枠(省略は枠なし) */
    requestsPerDay?: number;
    bases: { id: string; name: string; distanceM: number }[];
    /** 飛行隊。inRange:基地が行動半径の内か・transitMinutes:片道の分・stationMinutes:戦場の上にいられる分・sortiesPerDay:1機が1日に出られる回数(遠い基地ほど少ない) */
    squadrons: { id: string; name: string; toeName: string; role: string; base: string; inRange?: boolean; transitMinutes?: number; stationMinutes?: number; sortiesPerDay?: number }[];
  }[];
  airOpsRules: { preplanLeadTurns: number; strikeRadiusM: number; leadTurns: number } | null;
  /** 制空権を持つ空域の分け方(地図を cols × rows に等分。view.airControl はこの順:南の行から、西から東へ) */
  airSectors: { cols: number; rows: number };
  /** 自陣営の艦砲射撃(海からこの距離以内に届く)。使えなければ null */
  naval: { rangeFromSeaM: number } | null;
  /** 砲撃・空襲・空輸の範囲(表示用) */
  ranges: { indirectImpactRadiusM: number; strikeRadiusM: number; dropRadiusM: number; zoneRadiusM: number; closeSupportRadiusM: number; airborneScatterM: number; airReconRadiusM: number; patrolRangeM: number; patrolHalfAngleDeg: number; interdictionRadiusM: number; encirclementEscapeM: number };
  /** 正面幅(表示用):編制表ごとの幅(m)と、損耗で縮むしきい値・倍率 */
  frontage: { byToe: Record<string, number>; reducedBelowStrength: number; reducedMultiplier: number };
  /** 斥候の1日の回数(陣営ごと) */
  patrolsPerDay: number;
  /**
   * 伏撃班(司令部コマンド ambushTeam):killZoneM は撃ち始める距離。部隊から rangeM の内の隠れられる地形(coverTerrains)へ戦力の share を出す。
   * units は出せる自陣営の部隊。ルールパックにないときはない
   */
  ambushTeam?: { rangeM: number; killZoneM: number; share: number; returnAfterMinutes: number; leashM: number; recallMergeM?: number; coverTerrains: string[]; units: string[] };
  /**
   * 空中機動(司令部コマンド airAssault。CW3c):部隊から rangeM の内の降着地点へ運ぶ。enemyNearM の内に敵がいる降着地点は熱い(損害と制圧が増える)。
   * units は運べる自陣営の部隊(特技 airmobile)。ルールパックにないとき・運べる部隊がいないときはない
   */
  airAssault?: { rangeM: number; enemyNearM: number; units: string[] };
  /** 自陣営の砲兵部隊の間接射撃の射程(m)。部隊ID → 射程 */
  artilleryRanges: Record<string, number>;
  /** 自陣営の防空の部隊の対空の届く半径(m)。部隊ID → 半径(ルールパックの antiAir があるときだけ) */
  antiAirRanges?: Record<string, number>;
  /** 砲弾を弾薬と分ける時代か(ルールパックの supply.shells)。部隊の欄に砲弾のゲージを出す */
  shellsSeparate?: boolean;
  /**
   * 砲弾の目安(砲弾を分ける時代だけ)。部隊ID → 間接射撃の門数(満の戦力)・1門の基数(発)・
   * 続けて撃つと1時間に減る割合・補給が届けば1日に戻る割合(段列の速さ込み。集積所の在庫が足りなければ減る)
   */
  shells?: Record<string, { guns: number; roundsPerGun: number; sharePerHour: number; refillPerDay?: number }>;
  /** 対砲兵戦:前のターンに撃たれた砲兵は砲撃を要請できない(ルールパックの combat.counterBattery) */
  fireBlockedUnderFire: boolean;
  /** 砲撃は要請したターンのうちに着弾するか(弾着観測のある時代。combat.observation)。夜の前のターンでも昼なら撃てる */
  fireSameTurn?: boolean;
  /** 連絡の決まりが効いている(ルールパックの comms。試しなら trial) */
  comms?: { trial: boolean };
  /** 前段の航空戦の結果(BVR4):解き方・勝者・陣営(この作戦の陣営)ごとの戦闘機・攻撃機の生き残りと飛行場の残りの割合 */
  airPrelude?: AirPreludeOutcome;
  /** 砲撃の観測の見込みに使う決まり(弾着観測のある時代だけ。sim-core の previewFireObservation に渡す) */
  fireObservation?: FireObservationRules;
  /** 自陣営の部隊の直接射撃の射程(m)。部隊ID → 射程(表示用) */
  directRanges: Record<string, number>;
  /** 自陣営の空挺部隊(マップの外で待機。司令部コマンドで降ろす) */
  airborne: { id: string; toeName: string; availableFromTurn: number }[];
  /** 地図の橋(水の地形を横切る道路の区間。両陣営に公開)と、爆破・修理の条件(表示用) */
  bridges: { id: string; x: number; y: number }[];
  /** 自陣営の脱出路(戦役の戦闘。fromTurn のターンから開く)と、その半径・撤退できる「近くに敵がいない」距離。edge があれば地図の端の全体(端から depthM 以内)、なければ点(半径 radiusM) */
  escape: { routes: { x: number; y: number; fromTurn: number; edge?: "west" | "east" | "south" | "north"; depthM?: number }[]; radiusM: number; enemyClearM: number };
  /** 海の局地のスコール(両陣営に公開) */
  squalls?: { x: number; y: number; radiusM: number }[];
  /** 煙幕の雲の半径(m。naval.smoke) */
  smokeRadiusM?: number;
  bridgeRules: { workRangeM: number; repairHours: number; repairClearM: number; demolitionSuccess: number; engineerDemolitionSuccess?: number; engineerRepairMultiplier?: number };
  /** 工兵の作業の決まり(表示と照準用。ルールパックに engineering がある時代だけ) */
  engineering?: { workRangeM: number; minLengthM: number; maxLengthM: number; laneRadiusM: number; bridgingMaxM?: number; bridgingManHoursPer100m?: number; bridgingStoresPer100mT?: number };
  /** この士気未満は動揺(表示用) */
  shakenBelow: number;
  /** 死守の重みの効き方(表示用) */
  lastStand: { gaugePerOrder: number; moraleRecoveryPenaltyPerPoint: number; moraleRecoveryFloor: number; decayPerTurn: number };
}

/** 前段の航空戦の結果(BVR4) */
export interface AirPreludeOutcome {
  mode: "auto" | "played";
  /** 航空戦の勝者(この作戦の陣営に読み替えたもの。引き分けは null) */
  winner: string | null;
  level: "decisive" | "limited" | "draw";
  /** この作戦の陣営ごとの割合 */
  sides: Record<string, { fighters: number; strike: number; bases: number }>;
}

/** 前段の航空戦の始め方(BVR4。docs/research/bvr.md の4.3):AI 同士で解く(種)か、遊んだ前段の記録 */
export type AirPreludeStart = { mode: "auto"; seed: number } | { mode: "played"; record: GameRecord };

/**
 * 戦闘の記録(セーブデータ)。sim-core は決定論なので、シナリオ・陣営・シードと毎ターンの人間の命令があれば、
 * 同じ戦闘を再生して同じ状態に戻せる。AIの命令は記録しない(同じ入力からは同じ命令になる)
 */
export interface GameRecord {
  version: 1;
  scenarioId: string;
  side: string;
  seed: number;
  /** シナリオと使うパックの中身のハッシュ。違えば、データが変わったので結果が保存したときと違うことがある */
  scenarioHash: string;
  /** 解決したターンごとの人間の命令と司令部コマンドと海戦の戦隊の命令(1ターン目から順に。可変長のターンは止まるたびに1つ) */
  turns: { orders: UnitOrder[]; hqCommands: HqCommand[]; seaOrders?: SeaOrder[] }[];
  /** 装備編成(持ち込んだ武器・テンプレートと部隊の差し替え)。記録を再生するときも同じ差し替えで始める */
  custom?: CustomStart;
  /** AIの陣営をおまかせ編成にした方針(ルールパックの development.autoStyles のキー) */
  aiAuto?: string;
  /** 編成の選択(シナリオの presets のキー。例 "historical" = 史実の編成) */
  preset?: string;
  /** 出撃前の任務部隊の編成(海戦) */
  taskOrg?: TaskOrg;
  /** AI の難易度(easy・hard。標準は書かない) */
  aiLevel?: string;
  /** 連絡の決まり(試し)を入れた */
  comms?: boolean;
  /** 前段の航空戦(BVR4):AI 同士で解いた種か、遊んだ前段の記録。陸の作戦の航空司令部の機数がこれで決まる */
  airPrelude?: AirPreludeStart;
  /**
   * 解決したターンごとの状態のチェックサム(turns と同じ並び。sim-core の stateChecksum)。
   * 続きからで作り直した状態と照らし合わせ、食い違いを知らせる。古い記録にはない
   */
  checksums?: string[];
  /** 記録を作ったゲームの版(版の名前とプログラム・データのチェックサム)。古い記録にはない */
  build?: GameVersion;
}

/**
 * ゲームの版のチェックサム(GET /api/version)。プログラム(sim-core・AI・戦役・生成器・通信・サーバー・画面のソース)と
 * データ(data/)の中身のハッシュ。シナリオパック(MOD)は別に mods。どれも改行を LF にそろえた中身から作る(改ざん防止ではない)
 */
export interface GameVersion {
  /** 版の名前(package.json の version) */
  version: string;
  program: string;
  data: string;
  /** 読み込んだシナリオパックの中身のハッシュ(なければ空) */
  mods?: string;
}

/** 出撃前の任務部隊の編成:任務部隊ごとの戦隊(2つ以上)。書かなかった戦隊は独立。id はシナリオの任務部隊の ID を使ってよい */
export interface TaskOrg {
  taskForces: { id?: string; squadrons: string[] }[];
}

/**
 * オンライン対戦の記録(両陣営の命令)。命令の中身は相手に見せないので、戦闘が終わってからだけ渡す。
 * turns は陣営ごとの人間の命令(AI が受け持ったターンの陣営は入らない)
 */
export interface OnlineRecord {
  version: 1;
  kind: "online";
  scenarioId: string;
  seed: number;
  scenarioHash: string;
  turns: Record<string, { orders: UnitOrder[]; hqCommands: HqCommand[]; seaOrders?: SeaOrder[] }>[];
  custom: Record<string, CustomStart>;
  preset?: string;
  /** 陣営ごとの出撃前の任務部隊の編成 */
  taskOrg?: Record<string, TaskOrg>;
  /** 解決したターンごとの状態のチェックサム(turns と同じ並び) */
  checksums?: string[];
  /** 部屋を開いたゲームサーバーの版 */
  build?: GameVersion;
}

/** オンライン対戦の部屋の様子(両者に送る。命令の中身は含めない) */
export interface RoomStatus {
  code: string;
  scenarioId: string;
  started: boolean;
  over: boolean;
  turn: number;
  /** 1ターンの制限時間(秒。0は制限なし)と、このターンの残り(秒。制限がなければ null) */
  timeLimitSec: number;
  remainingSec: number | null;
  /** 座った人(陣営・受け持つ指揮区分)。seat は座席の ID(p1〜p4) */
  seats: { seat: string; side: string; commands: string[]; connected: boolean; ai: boolean; submitted: boolean }[];
  /** 部屋の人数(揃ったら始まる) */
  players: number;
  /** 人が受け持てる陣営と、まだ空いている指揮区分(始まった後は、受け持つ人のいない指揮区分は味方の AI) */
  open: { side: string; commands: { id: string; name: string }[] }[];
  /** 陣営と指揮区分の ID → 名前(待合で見せる) */
  names?: Record<string, string>;
}

/** 装備編成をして始める:持ち込み(開発した武器・連隊テンプレート)と、部隊ID → テンプレートのID */
export interface CustomStart {
  bundle: CustomBundle;
  substitutions: Record<string, string>;
  /** 配属(戦いの前に、部隊 from の要素 element の中隊を1つ、部隊 to に付ける) */
  attachments?: { from: string; element: number; to: string }[];
}

/** 開始画面に出すシナリオの概要(両陣営に公開の情報だけ) */
export interface ScenarioSummary {
  id: string;
  name: string;
  description?: string;
  sides: { id: string; name: string; units: number }[];
  maxTurns: number;
  /** 何日にわたるか(夜のターンの数 + 1) */
  days: number;
  startDate?: string;
  objectives: { id: string; name: string }[];
  victory: ScenarioInfo["victory"];
  hash: string;
  /** 装備編成で部隊を差し替えられる陣営(なければ空) */
  customizableSides: string[];
  /** 陣営ごとの指揮区分(オンライン対戦で陣営を何人かで受け持つ。書いたシナリオだけ) */
  commands?: Record<string, { id: string; name: string }[]>;
  /** 編成の選択(例 史実の編成)。なければ空 */
  presets: { id: string; name: string; description?: string }[];
  /** シナリオパックのシナリオなら、そのパック(基本のデータのシナリオにはない) */
  pack?: { id: string; name: string };
  /** 調整中の時代ルールで戦う作戦なら、その一言(ルールパックの tuning。ユーザー判断 2026-12) */
  tuning?: string;
  /** 連絡の決まりを試しに入れられる(ルールパックの comms が optIn。開始の選択 comms) */
  commsTrial?: boolean;
  /** 前段の航空戦(BVR4):この作戦の前に戦える航空戦だけの作戦の ID と名前 */
  airPrelude?: { scenario: string; name: string; sides: Record<string, string> };
}

/**
 * シナリオ選択・部隊編成の画面に渡す、1つのシナリオの詳しい情報(GET /api/scenario?id=<ID>&side=<陣営>&preset=<編成の選択>)。
 * 地図・道路・目標は両陣営に公開。部隊は選んだ陣営のものだけ(敵の配置は霧の内側なので含めない)
 */
export interface ScenarioDetail {
  id: string;
  name: string;
  side: string;
  map: TerrainMapDef;
  roads: RoadNetworkDef;
  objectives: Objective[];
  terrainNames: Record<string, string>;
  /**
   * 選んだ陣営の部隊。初めからいる部隊と増援(reinforcementTurn に到着するターン)と、
   * マップの外で待機する空挺部隊(airborneFromTurn から降ろせる。位置は降下地点しだいなので x・y は持たない)
   */
  units: { id: string; name?: string; toe: string; toeName: string; branch: string; branchName: string; x?: number; y?: number; facing?: number; reinforcementTurn?: number; airborneFromTurn?: number }[];
  /** 選んだ陣営の上級部隊(階層の木) */
  formations: Record<string, { name: string; parent?: string | undefined; units: string[] }>;
  symbols: UnitSymbols;
  /** 選んだ陣営の指揮官 */
  commanders: CommanderInfo[];
  /** 選んだ陣営の艦隊(海戦):戦隊と、初めの任務部隊の顔ぶれ。出撃前の任務部隊の編成に使う */
  fleet?: { squadrons: { id: string; name: string; ships: number; carrier: boolean }[]; taskForces: { id: string; name: string; squadrons: string[] }[] };
}

/** 指揮官(表示用)。fictional は架空の人物 */
export interface CommanderInfo {
  id: string;
  name: string;
  rank?: string;
  unitId?: string;
  formationId?: string;
  traits: { id: string; name: string; description: string }[];
  fictional: boolean;
  note?: string;
}

/** 兵科記号の材料。branches:兵科 → 基本の印、toes:編制表 → 規模と重ねる印(データの symbol) */
export interface UnitSymbols {
  branches: Record<string, string>;
  toes: Record<string, { echelon?: string; modifiers: string[] }>;
}

/**
 * 装備と編制の図鑑(GET /api/catalog)。読み込んだすべての武器パックの装備品と、すべての編制表(人員・装備品で書いたものは
 * 要素ごとに personnel・equipment・group を持つ)。装備品の札・線図の編制表に使う。両陣営に公開の情報(シナリオに関わらない)
 */
export interface CatalogResponse {
  /** 国の表示名(装備品の nation のキー) */
  nations: Record<string, string>;
  equipment: Record<string, CatalogEquipment>;
  weapons: Record<string, CatalogWeapon>;
  toes: Record<string, CatalogToe>;
  /** 艦艇(艦級。編制表の ship を持つもの) */
  ships: Record<string, CatalogShip>;
  /** 航空機(機種ごと。編制表の air を持つ航空隊を、機数の違いをまとめて) */
  aircraft: Record<string, CatalogAircraft>;
  branchNames: Record<string, string>;
  symbols: UnitSymbols;
}

/** 図鑑の航空機(機種)1つ */
export interface CatalogAircraft {
  name: string;
  nation: string;
  /** 機種を収めたパックの年(1942年・1944年など。汎用は省略) */
  year?: number;
  /** 役割(fighter・strike・scout・bomber など) */
  role: string;
  /** 巡航の速さ(km/時)・行動半径(km)・見張りの距離(km) */
  speedKmh: number;
  radiusKm: number;
  visionKm?: number;
  /** 1機の耐久(撃墜されにくさの目安) */
  hitPoints: number;
  /** 1機の武装(機銃・爆弾・魚雷) */
  weapons: string[];
  /** この機種の航空隊の機数(18機・27機など)と、その編制表 */
  groups: { toe: string; aircraft: number }[];
  /** 選べる兵装(積み替え。最初がこの機種の兵装)と、積み替えにかかる時間(分) */
  loadouts?: { name: string; minutes: number; weapons: string[] }[];
}

/** 図鑑の艦艇(艦級)1つ */
export interface CatalogShip {
  name: string;
  /** 国(ID の頭 jp- などから。汎用は generic) */
  nation: string;
  /** 艦級を収めたパックの年(1942年・1944年など。汎用は省略) */
  year?: number;
  /** 艦種(battleship・heavy_cruiser・destroyer など)と、地図に描く略号の上書き */
  type: string;
  abbr?: string;
  displacementT?: number;
  /** 最大速力(ノット) */
  speedKn: number;
  beltMm: number;
  deckMm: number;
  turretMm: number;
  /** 砲と発射管の群れ:武器・門数(基数)・艦首・片舷・艦尾へ向けられる数・1門あたりの弾数 */
  batteries: { weapon: string; guns: number; mounts?: number; bow: number; beam: number; stern: number; apPerGun?: number; hePerGun?: number }[];
  /** 魚雷の次発装填の斉射の数 */
  torpedoReloads: number;
  /** 見張りの電探の探知距離(m)と、射撃用の電探の距離(m) */
  radarRangeM?: number;
  fireControlRadarM?: number;
  /** 夜の見張りの倍率・探照灯の届く距離(m) */
  nightLookout: number;
  searchlightM?: number;
  /** 載せている水上偵察機の隊の名前と機数 */
  floatplanes?: { name: string; aircraft?: number };
  /** 航空隊を載せて発着艦できる(空母) */
  carrier: boolean;
}

export interface CatalogEquipment {
  name: string;
  short?: string;
  nation?: string;
  years?: { from: number; to?: number | undefined };
  category: string;
  weapons: { weapon: string; count: number }[];
  crew: number;
  hitPoints: number;
  armored: boolean;
  armorMm?: { front: number; side: number; rear?: number | undefined; turretFront?: number | undefined; turretSide?: number | undefined };
  specs: Record<string, string | number>;
  description?: string;
  /** この装備品を使っている編制表の ID */
  usedBy: string[];
}

export interface CatalogWeapon {
  name: string;
  bands: { maxRangeM: number; power: number; penetrationMm?: number | undefined }[];
  indirect: boolean;
  arcing: boolean;
  effectiveness: { soft: number; armored: number };
  /** 艦砲:徹甲弾の重さ(kg)・1門1分あたりの発射の数・距離ごとの舷側の装甲を抜ける厚さ(mm) */
  naval?: { shellKg: number; rofPerMin: number; beltPenetration: { rangeM: number; mm: number }[] };
  /** 走る魚雷:射程(m)・雷速(ノット)・炸薬(kg) */
  torpedoRun?: { rangeM: number; speedKn: number; warheadKg: number };
  /** 航空機の爆弾・魚雷(1機1発):種類・重さ(kg。魚雷は炸薬)・抜ける甲板の厚さ(mm)・命中の倍率 */
  airOrdnance?: { kind: "bomb" | "torpedo"; kg: number; deckPenetrationMm: number; accuracy: number };
}

export interface CatalogToe {
  name: string;
  branch: string;
  /** 国(ID の頭 de- などから。汎用は generic) */
  nation: string;
  /** 人員・装備品で書いた実数の編制表か */
  real: boolean;
  hitPoints: number;
  elements: {
    name: string;
    count: number;
    hitPoints: number;
    weapons: { weapon: string; count: number }[];
    armored: boolean;
    personnel?: number;
    equipment?: { item: string; count: number }[];
    group?: string;
    groupCount?: number;
    attachedFrom?: { unit: string; branch: string; toe: string };
  }[];
}

/**
 * 装備編成の画面に渡す情報(GET /api/development?scenario=<ID>)。シナリオのルールパックの開発の決まりと、
 * シナリオで使う武器・編制表(テンプレートの元・載せる武器)、陣営ごとの差し替えられる部隊
 */
export interface DevelopmentInfo {
  scenarioId: string;
  scenarioName: string;
  development: DevelopmentRules;
  weapons: WeaponPack;
  toes: ToePack;
  branchNames: Record<string, string>;
  sides: Record<string, { name: string; budgetMultiplier: number; units: { id: string; toe: string; reinforcementTurn?: number }[] }>;
  /** 上級部隊(階層の木) */
  formations: Record<string, { name: string; side: string; parent?: string | undefined; units: string[] }>;
  /**
   * 工兵の配属(ユーザー判断 2026-12。装備編成のない作戦でもできる):決まり(付けられる兵科・1部隊の上限)と、陣営ごとの初めからいる部隊
   */
  engineer?: { toBranches: string[]; maxPerHost: number; units: Record<string, { id: string; toe: string }[]> };
}

export type ClientMessage =
  | { type: "join"; scenarioId?: string; side?: string; seed?: number; resume?: GameRecord; custom?: CustomStart; aiAuto?: string; preset?: string; taskOrg?: TaskOrg; aiLevel?: "easy" | "normal" | "hard"; comms?: boolean; airPrelude?: AirPreludeStart }
  /** オンライン対戦:部屋を作る(陣営を選ぶ)・合言葉で入る(空いている陣営に座る)・鍵で戻る */
  /** players:部屋の人数(2〜4。揃ったら始まる)。commands:受け持つ指揮区分(省略は陣営の空いている指揮区分すべて) */
  /** program:画面のプログラムの版のチェックサム(ビルドで埋めた値。開発用の起動では送らない)。ゲームサーバーと違えば部屋に入れない */
  | { type: "createRoom"; scenarioId: string; side: string; timeLimitSec: number; seed?: number; custom?: CustomStart; preset?: string; taskOrg?: TaskOrg; players?: number; commands?: string[]; program?: string }
  /** side・commands:座る陣営と指揮区分(省略は、人のいない陣営の指揮区分すべて。なければ空いている指揮区分) */
  | { type: "joinRoom"; code: string; custom?: CustomStart; taskOrg?: TaskOrg; side?: string; commands?: string[]; program?: string }
  | { type: "rejoinRoom"; code: string; token: string; program?: string }
  | { type: "submitTurn"; turn: number; orders: UnitOrder[]; hqCommands: HqCommand[]; seaOrders?: SeaOrder[] }
  /** 移動の命令の下書きから経路を見積もる(何度送ってもよい。戦闘の状態は変えない) */
  | { type: "preview"; requestId: number; unitId: string; waypoints: { x: number; y: number }[]; moveMode?: "march" | "combat" };

/** 経路の見積もり:sim-core の見積もりに、知っている敵の阻止圏に入る所を加えたもの */
export interface MovePreview extends RoutePreview {
  zones: ZoneWarning[];
}

export interface TurnOutcome {
  /** 解決したターン */
  turn: number;
  replay: SideReplay;
  rejectedOrders: RejectedOrder[];
  rejectedHqCommands: RejectedHqCommand[];
  /** 規定ターンを終えたら勝敗 */
  result: VictoryResult | null;
  /** 勝敗がついたときだけ:敵味方の全部隊の損耗と戦果(戦闘詳報。終わった後なので敵も明かす) */
  debrief?: Debrief;
}

/** 戦闘詳報の部隊1つ */
export interface DebriefUnit {
  id: string;
  side: string;
  /** 部隊の表示名(なければ編制表の名前) */
  name: string;
  toeName: string;
  kind: "land" | "sea" | "air";
  /** 加わったとき・終わったときの戦力(0〜1) */
  start: number;
  end: number;
  /** 最後の様子 */
  fate: "active" | "destroyed" | "surrendered" | "scuttled" | "left" | "withdrawn" | "retreated";
  /** 敵に失わせた戦力(相手の編制表の耐久 × 失わせた割合)と、撃破・撃沈・撃墜の数 */
  dealt: number;
  kills: number;
}

/** 戦闘詳報:全部隊と、陣営・部門(陸・海・空)ごとの MVP(敵に失わせた戦力がいちばん大きい部隊) */
export interface Debrief {
  units: DebriefUnit[];
  mvp: { side: string; kind: "land" | "sea" | "air"; unitId: string }[];
}

/** 自軍部隊にいま効いている補正(部隊ID → 内訳。画面で見せる) */
export type ModifiersByUnit = Record<string, UnitModifiers>;

export type ServerMessage =
  /**
   * 戦闘の始まり(続きからのときは、記録を再生した後の状態)。resumed:再生したターンの数と、データが保存したときと同じか、状態のチェックサムが食い違った最初のターン(diverged)。
   * last:続きからのとき、最後に解決したターンの結果(戦況の欄に出す)
   */
  | { type: "welcome"; info: ScenarioInfo; view: SideView; modifiers: ModifiersByUnit; record?: GameRecord; resumed?: { turns: number; sameData: boolean; diverged?: number; sameProgram?: boolean; recordBuild?: GameVersion }; last?: TurnOutcome }
  /** record:人間1人 対 AI の戦闘の記録(オンライン対戦では送らない。終わってから roomRecord で両陣営の分を送る) */
  | { type: "turnResolved"; outcome: TurnOutcome; view: SideView; modifiers: ModifiersByUnit; record?: GameRecord }
  /** オンライン対戦:部屋に座った(戻るための鍵と陣営)。部屋の様子。終わった戦闘の記録 */
  | { type: "roomJoined"; code: string; token: string; side: string; scenarioName: string; seat?: string; commands?: string[] }
  | { type: "roomStatus"; status: RoomStatus }
  | { type: "roomRecord"; record: OnlineRecord }
  | { type: "preview"; requestId: number; unitId: string; preview: MovePreview | null; error?: string }
  | { type: "error"; message: string };

// ---- クライアントから届くメッセージの検証(サーバー側で使う。クライアントは信用しない) ----

const Vec2Schema = z.object({ x: z.number().finite(), y: z.number().finite() });

const OrderBodySchema = z.object({
  waypoints: z.array(Vec2Schema).max(20).optional(),
  pursue: z.string().max(64).nullable().optional(),
  facingOnArrival: z.number().finite().nullable().optional(),
  moveMode: z.enum(["march", "combat"]).optional(),
  stance: z.string().optional(),
  deployAfterStop: z.boolean().optional(),
  /** 艦艇の戦隊の陣形 */
  navalFormation: z.string().max(32).optional(),
  /** 雷撃して反転(艦) */
  torpedoTurnAway: z.boolean().optional(),
});

const ConditionSchema = z.union([
  z.object({ type: z.literal("enemyDetected"), withinM: z.number().positive(), branches: z.array(z.string().min(1)).max(20).optional() }),
  z.object({ type: z.literal("strengthBelow"), threshold: z.number().gt(0).max(1) }),
  /** 撃たれたら(このターンに直接射撃・砲撃・空襲で損害を受けた) */
  z.object({ type: z.literal("underFire") }),
  /** 航空隊の反応:敵の航空隊が基地から withinM に近づいた・敵の空母を見つけた */
  z.object({ type: z.literal("enemyAirNear"), withinM: z.number().positive() }),
  z.object({ type: z.literal("enemyCarrierSeen") }),
]);

/** 航空隊への命令(攻撃・上空直衛・索敵・帰投・兵装の積み替え)。条件付き命令の攻撃の target "auto" は、見つけた空母 */
/** 任務プリセット(ルールパックの airGroups.missions の id)と「詳しく」で決めた高さ(docs/air-missions.md) */
const AirMission = { mission: z.string().min(1).max(64).optional(), altitude: z.enum(["low", "medium", "high"]).optional() };
const AirOrderSchema = z.union([
  z.object({
    kind: z.literal("strike"),
    target: z.string().max(64),
    aircraft: z.number().int().min(1).max(200).optional(),
    approach: z.enum(["beam", "direct"]).optional(),
    sync: z.boolean().optional(),
    capShare: z.number().gt(0).lt(1).optional(),
    ...AirMission,
  }),
  z.object({ kind: z.literal("cap"), over: z.string().max(64), aircraft: z.number().int().min(1).max(200).optional(), pursuitM: z.number().positive().max(500_000).optional(), ...AirMission }),
  /** 即時待機:母艦・飛行場で待ち、敵の機が来たら上げる */
  z.object({ kind: z.literal("alert"), over: z.string().max(64), radiusM: z.number().positive().max(500_000), aircraft: z.number().int().min(1).max(200).optional(), ...AirMission }),
  z.object({
    kind: z.literal("search"),
    point: Vec2Schema,
    aircraft: z.number().int().min(1).max(200).optional(),
    sector: z.object({ arcDeg: z.number().positive().max(360), lines: z.number().int().min(1).max(12).optional() }).optional(),
    route: z.array(Vec2Schema).max(16).optional(),
    area: z.object({ radiusM: z.number().positive().max(1_000_000) }).optional(),
    ...AirMission,
  }),
  /** 区域の哨戒:円の上で待ち、入った敵の機を迎え撃つ */
  z.object({ kind: z.literal("patrol"), area: Vec2Schema, radiusM: z.number().positive().max(500_000), aircraft: z.number().int().min(1).max(200).optional(), pursuitM: z.number().positive().max(500_000).optional(), ...AirMission }),
  z.object({ kind: z.literal("return") }),
  z.object({ kind: z.literal("rearm"), loadout: z.string().min(1).max(64) }),
  /** 攻撃隊(PKG):攻撃機・戦闘機の隊を1つの攻撃隊に編入し、主目標・経由点・交戦規定を決める */
  z.object({
    kind: z.literal("package"),
    target: z.string().max(64),
    members: z
      .array(z.object({ id: z.string().max(64), aircraft: z.number().int().min(1).max(200).optional(), ...AirMission }))
      .min(1)
      .max(24),
    route: z.array(Vec2Schema).max(20).optional(),
    roe: z
      .object({
        targets: z.enum(["primary", "nearby", "largest"]).optional(),
        fighters: z.enum(["escort", "sweep"]).optional(),
        abort: z.enum(["none", "half"]).optional(),
      })
      .optional(),
  }),
]);

export const UnitOrderSchema = OrderBodySchema.extend({
  unitId: z.string(),
  /** 上級部隊単位のまとめた命令(上級部隊のID) */
  group: z.string().max(64).optional(),
  conditional: z.object({ when: ConditionSchema, then: OrderBodySchema.extend({ air: AirOrderSchema.optional(), counterattack: z.boolean().optional() }) }).nullable().optional(),
  /** 航空隊への命令(攻撃・上空直衛・索敵・帰投) */
  air: AirOrderSchema.optional(),
});

export const HqCommandSchema = z.union([
  z.object({ side: z.string(), type: z.literal("fireMission"), unitId: z.string(), target: Vec2Schema }),
  z.object({ side: z.string(), type: z.literal("airStrike"), target: Vec2Schema, escort: z.number().int().min(0).max(20).optional() }),
  z.object({ side: z.string(), type: z.literal("interdiction"), target: Vec2Schema, escort: z.number().int().min(0).max(20).optional() }),
  z.object({ side: z.string(), type: z.literal("airDrop"), target: Vec2Schema }),
  z.object({ side: z.string(), type: z.literal("airSuperiority"), target: Vec2Schema }),
  z.object({ side: z.string(), type: z.literal("closeAirSupport"), unitId: z.string(), escort: z.number().int().min(0).max(20).optional() }),
  z.object({ side: z.string(), type: z.literal("airborneDrop"), unitId: z.string(), target: Vec2Schema }),
  z.object({ side: z.string(), type: z.literal("navalGunfire"), target: Vec2Schema }),
  z.object({ side: z.string(), type: z.literal("airRecon"), target: Vec2Schema }),
  z.object({ side: z.string(), type: z.literal("patrol"), unitId: z.string(), target: Vec2Schema }),
  z.object({ side: z.string(), type: z.literal("demolishBridge"), bridgeId: z.string().max(200) }),
  z.object({ side: z.string(), type: z.literal("repairBridge"), bridgeId: z.string().max(200) }),
  z.object({ side: z.string(), type: z.literal("retreat"), unitId: z.string().max(200) }),
  z.object({ side: z.string(), type: z.literal("ambushTeam"), unitId: z.string().max(200), target: Vec2Schema }),
  z.object({ side: z.string(), type: z.literal("recallAmbushTeam"), unitId: z.string().max(200) }),
  z.object({ side: z.string(), type: z.literal("airAssault"), unitId: z.string().max(200), target: Vec2Schema }),
  // 工兵(docs/research/engineers.md)
  z.object({ side: z.string(), type: z.literal("layMines"), unitId: z.string().max(200), from: Vec2Schema, to: Vec2Schema, mines: z.enum(["at", "ap", "mixed"]), density: z.enum(["light", "standard", "dense"]).optional() }),
  z.object({ side: z.string(), type: z.literal("buildObstacle"), unitId: z.string().max(200), from: Vec2Schema, to: Vec2Schema, obstacle: z.enum(["wire", "ditch"]) }),
  z.object({ side: z.string(), type: z.literal("continueObstacle"), unitId: z.string().max(200), obstacleId: z.string().max(200) }),
  z.object({ side: z.string(), type: z.literal("breachObstacle"), unitId: z.string().max(200), obstacleId: z.string().max(200), at: Vec2Schema }),
  z.object({ side: z.string(), type: z.literal("bridgeRiver"), unitId: z.string().max(200), from: Vec2Schema, to: Vec2Schema }),
  z.object({ side: z.string(), type: z.literal("airFighterUse"), force: z.string().max(100), squadron: z.string().max(200), use: z.enum(["standard", "escort", "patrol", "strafe"]) }),
  z.object({ side: z.string(), type: z.literal("airRequest"), force: z.string().max(100), kind: z.enum(["support", "onCall", "recon", "airlift"]), target: Vec2Schema, turn: z.number().int().optional(), unitId: z.string().max(200).optional() }),
]);

/** 持ち込みの大きさの上限(武器・テンプレートの数) */
const MAX_CUSTOM_ENTRIES = 50;
export const CustomStartSchema = z.object({
  bundle: CustomBundleSchema.refine((b) => Object.keys(b.designs).length <= MAX_CUSTOM_ENTRIES && Object.keys(b.templates).length <= MAX_CUSTOM_ENTRIES, {
    message: `武器・テンプレートはそれぞれ ${MAX_CUSTOM_ENTRIES} 個までです`,
  }),
  substitutions: z.record(z.string().max(200), z.string().max(200)),
  attachments: z.array(z.object({ from: z.string().max(200), element: z.number().int().min(0).max(100), to: z.string().max(200) })).max(200).optional(),
});

export const TaskOrgSchema = z.object({
  taskForces: z.array(z.object({ id: z.string().min(1).max(100).optional(), squadrons: z.array(z.string().min(1).max(100)).max(40) })).max(20),
});

/** AI の難易度(@brigade/ai の AI_LEVELS) */
export const AiLevelSchema = z.enum(["easy", "normal", "hard"]);

export const GameVersionSchema = z.object({ version: z.string().max(32), program: z.string().max(32), data: z.string().max(32), mods: z.string().max(32).optional() });

const GameRecordBaseSchema = z.object({
  version: z.literal(1),
  scenarioId: z.string().max(200),
  side: z.string().max(64),
  seed: z.number().int(),
  scenarioHash: z.string().max(200),
  turns: z.array(z.object({ orders: z.array(UnitOrderSchema).max(200), hqCommands: z.array(HqCommandSchema).max(50), seaOrders: z.array(SeaOrderSchema).max(100).optional() })).max(5000),
  custom: CustomStartSchema.optional(),
  aiAuto: z.string().max(64).optional(),
  preset: z.string().max(64).optional(),
  taskOrg: TaskOrgSchema.optional(),
  aiLevel: AiLevelSchema.optional(),
  comms: z.boolean().optional(),
  checksums: z.array(z.string().max(32)).max(5000).optional(),
  build: GameVersionSchema.optional(),
});

/** 前段の航空戦の始め方(遊んだ前段の記録は、それ自身に前段を持たない) */
export const AirPreludeStartSchema = z.union([
  z.object({ mode: z.literal("auto"), seed: z.number().int() }),
  z.object({ mode: z.literal("played"), record: GameRecordBaseSchema }),
]);

export const GameRecordSchema = GameRecordBaseSchema.extend({ airPrelude: AirPreludeStartSchema.optional() });

export const ClientMessageSchema = z.union([
  z.object({
    type: z.literal("join"),
    scenarioId: z.string().optional(),
    side: z.string().optional(),
    seed: z.number().int().optional(),
    resume: GameRecordSchema.optional(),
    custom: CustomStartSchema.optional(),
    aiAuto: z.string().max(64).optional(),
    preset: z.string().max(64).optional(),
    taskOrg: TaskOrgSchema.optional(),
    aiLevel: AiLevelSchema.optional(),
    comms: z.boolean().optional(),
    airPrelude: AirPreludeStartSchema.optional(),
  }),
  z.object({
    type: z.literal("createRoom"),
    scenarioId: z.string().max(200),
    side: z.string().max(64),
    timeLimitSec: z.number().int().min(0).max(3600),
    seed: z.number().int().optional(),
    custom: CustomStartSchema.optional(),
    preset: z.string().max(64).optional(),
    taskOrg: TaskOrgSchema.optional(),
    players: z.number().int().min(2).max(4).optional(),
    commands: z.array(z.string().max(64)).max(16).optional(),
    program: z.string().max(32).optional(),
  }),
  z.object({
    type: z.literal("joinRoom"),
    code: z.string().max(16),
    custom: CustomStartSchema.optional(),
    taskOrg: TaskOrgSchema.optional(),
    side: z.string().max(64).optional(),
    commands: z.array(z.string().max(64)).max(16).optional(),
    program: z.string().max(32).optional(),
  }),
  z.object({ type: z.literal("rejoinRoom"), code: z.string().max(16), token: z.string().max(100), program: z.string().max(32).optional() }),
  z.object({
    type: z.literal("submitTurn"),
    turn: z.number().int(),
    orders: z.array(UnitOrderSchema).max(200),
    hqCommands: z.array(HqCommandSchema).max(50),
    seaOrders: z.array(SeaOrderSchema).max(100).optional(),
  }),
  z.object({
    type: z.literal("preview"),
    requestId: z.number().int(),
    unitId: z.string().max(64),
    waypoints: z.array(Vec2Schema).min(1).max(20),
    moveMode: z.enum(["march", "combat"]).optional(),
  }),
]);

/** 受け取った文字列を検証する。壊れていれば理由を返す */
export function parseClientMessage(text: string): { ok: true; value: ClientMessage } | { ok: false; error: string } {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, error: "JSONとして読めません" };
  }
  const r = ClientMessageSchema.safeParse(json);
  if (!r.success) return { ok: false, error: r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") };
  return { ok: true, value: r.data as ClientMessage };
}

// ---- 手引き(チュートリアル)。data/tutorials/*.json。サーバーが検証して GET /api/tutorials で配る ----

/** 手引きの1段が、次へ進む条件。省略すると「次へ」を押して進む */
export const TutorialUntilSchema = z.union([
  /** その部隊を選んだ */
  z.object({ type: z.literal("select"), unitId: z.string() }),
  /** その部隊への命令の下書きに、その項目が入った(value を書けば、その値になった) */
  z.object({
    type: z.literal("order"),
    unitId: z.string(),
    field: z.enum(["waypoints", "moveMode", "stance", "conditional", "facingOnArrival", "deployAfterStop"]),
    value: z.union([z.string(), z.boolean()]).optional(),
  }),
  /** その種類の司令部コマンドを下書きに入れた(kind を書けば、航空の要請の種類=攻撃・偵察など。工兵の地雷の種類にも) */
  z.object({ type: z.literal("hq"), command: z.string(), kind: z.string().optional() }),
  /** 海戦:戦隊(省けばどれか)の命令の下書きに、その項目が入った(value を書けば、その値になった) */
  z.object({
    type: z.literal("sea"),
    squadron: z.string().optional(),
    field: z.enum(["toward", "route", "course", "speed", "formation", "turn", "engage", "fire", "torpedoes", "missiles", "reaction", "smoke", "evade"]),
    value: z.union([z.string(), z.boolean()]).optional(),
  }),
  /** そのターンの作戦フェイズになった(ターン終了を押して、再生が終わった) */
  z.object({ type: z.literal("turn"), atLeast: z.number().int().min(2) }),
  // ---- 戦役の手引き(campaignId を書いた手引き。ユーザー判断 2026-12) ----
  /** 戦役地図でその師団・旅団を選んだ */
  z.object({ type: z.literal("campaignSelect"), formation: z.string() }),
  /** その師団・旅団の行き先を下書きに入れた(to を書けば、その地域へ) */
  z.object({ type: z.literal("campaignOrder"), formation: z.string(), to: z.string().optional() }),
  /** 命令を確定した */
  z.object({ type: z.literal("campaignCommit") }),
  /** その段階になった(段階を進めた。始めは1) */
  z.object({ type: z.literal("campaignStage"), atLeast: z.number().int().min(2) }),
]);

export const TutorialStepSchema = z.object({
  title: z.string().min(1).max(60),
  text: z.string().min(1).max(1000),
  /** 光らせる画面の部品:data-testid の値 */
  highlight: z.string().max(80).optional(),
  /** 地図の上に印をつける地点(m)と、その名前 */
  mark: z.object({ x: z.number().finite(), y: z.number().finite(), label: z.string().max(30).optional() }).optional(),
  until: TutorialUntilSchema.optional(),
});

/**
 * シナリオパック(データだけの MOD)の名札(パックのフォルダの pack.json)。
 * フォルダの中は data/ と同じ並び(scenarios・weapons・toe・rulepacks・branches・campaigns・tutorials。どれもなくてよい)
 */
export const PackManifestSchema = z.object({
  /** 英小文字・数字・ハイフン。ほかのパックと同じにしない */
  id: z.string().regex(/^[a-z0-9][a-z0-9-]*$/, "id は英小文字・数字・ハイフンで書いてください"),
  name: z.string().min(1),
  version: z.string().min(1),
  author: z.string().optional(),
  description: z.string().optional(),
  /** 先に読み込まれていなければならないパックの id(そのパックの武器・編制表を使うときなど) */
  requires: z.array(z.string()).default([]),
});
export type PackManifest = z.infer<typeof PackManifestSchema>;

/** 読み込んだシナリオパックの様子(GET /api/mods)。ok でなければ、そのパックは外して起動している */
export interface ModPackInfo {
  id: string;
  name: string;
  version: string;
  author?: string;
  description?: string;
  /** パックのフォルダの名前 */
  folder: string;
  ok: boolean;
  /** 誤り(ファイルの場所つき)。ok でも、パックの中の戦役・手引きを外したときの知らせが入ることがある */
  errors: string[];
  scenarios: string[];
  campaigns: string[];
  tutorials: string[];
}

export const TutorialSchema = z
  .object({
    id: z.string().min(1).max(100),
    name: z.string().min(1).max(100),
    description: z.string().max(500).optional(),
    /** 戦闘の手引き:その作戦で始める */
    scenarioId: z.string().optional(),
    /** 戦役の手引き:その戦役で始め、戦役地図で案内する(ユーザー判断 2026-12)。scenarioId とどちらか1つ */
    campaignId: z.string().optional(),
    side: z.string(),
    seed: z.number().int(),
    steps: z.array(TutorialStepSchema).min(1).max(60),
  })
  .superRefine((t, ctx) => {
    if ((t.scenarioId === undefined) === (t.campaignId === undefined))
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["scenarioId"], message: "scenarioId(戦闘の手引き)か campaignId(戦役の手引き)のどちらか1つを書いてください" });
    const campaignKinds = new Set(["campaignSelect", "campaignOrder", "campaignCommit", "campaignStage"]);
    t.steps.forEach((st, i) => {
      if (!st.until) return;
      const forCampaign = campaignKinds.has(st.until.type);
      if (forCampaign !== (t.campaignId !== undefined))
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["steps", i, "until", "type"], message: forCampaign ? "戦役の条件は戦役の手引きにだけ書けます" : "戦闘の条件は戦役の手引きには書けません" });
      if (st.mark && t.campaignId !== undefined) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["steps", i, "mark"], message: "戦役の手引きには地図の印を書けません(光らせる部品 highlight で地域を指す)" });
    });
  });

export type TutorialUntil = z.infer<typeof TutorialUntilSchema>;
export type TutorialStep = z.infer<typeof TutorialStepSchema>;
export type Tutorial = z.infer<typeof TutorialSchema>;

// ---- 編制エディターの HTTP の口(開発用。サーバーの /api/packs・/api/save) ----

/** data/ のパック1ファイル(ファイルに書かれたままの JSON) */
export interface PackFile {
  file: string;
  pack: unknown;
}

/** GET /api/packs の応答 */
export interface PacksResponse {
  rules: PackFile[];
  branches: PackFile[];
  weapons: PackFile[];
  toe: PackFile[];
}

/** エディターで書き換えられるパックの種類 */
export type EditablePackKind = "toe" | "weapons";

/** POST /api/save の本文 */
export interface SaveRequest {
  kind: EditablePackKind;
  file: string;
  pack: unknown;
}

export type SaveResponse = { ok: true } | { ok: false; errors: string[] };
