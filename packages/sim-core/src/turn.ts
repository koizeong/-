import { advanceWires } from "./comms.js";
import { repairSitesAtNight } from "./site-repair.js";
import { updateSmoke } from "./blackpowder.js";
import { updateCrowding } from "./crowding.js";
import { updateAntiAirRoles } from "./antiair.js";
import { addDisorder, disorderFromMove, markVolley, recoverDisorder, volleyLoaded, volleyStateAt } from "./linear.js";
import { seededCommanders, unitCommander } from "./commanders.js";
import { airBasePos, airMissiles, computeAirCombat, isAirborne, isAirGroup, launchEvents, stepAirAsw, stepAirGroups, tryAirReaction, updateJamming, type AirEvent } from "./air-groups.js";
import { powerOut, stepShipDamage } from "./gunnery.js";
import { breakOffDamaged, seaPoint } from "./breakoff.js";
import { advanceTorpedoes, spotTorpedoes, launchTorpedoes, type TorpedoSalvo } from "./torpedo.js";
import { aamDamage, launchAams, resolveAams, seadResponse, updateAirIdentification, type AamSalvo } from "./air-missiles.js";
import { advanceMissiles, launchAirMissiles, launchMissiles, type MissileSalvo } from "./sea/missile.js";
import { seaStopWatch, type SeaStopReason } from "./sea/turn-stop.js";
import { airTurnStart, applyAirOpsCommands, type AirRequestEvent } from "./airops/day.js";
import { stepFlights, visibleEnemyFlightIds, visibleFlights, type FlightEvent } from "./airops/flights.js";
import type { AirRequest } from "./airops/requests.js";
import { initialAirOps, type AirOpsState } from "./airops/plan.js";
import { advanceBaseWeather, updateForecasts } from "./airops/weather.js";
import { applySeaOrders, ensureSquadrons, seaBreakOff, seaReactions, seaUpkeep, steerRetiring, type SeaOrderRejection, type Squadrons } from "./sea/squadron.js";
import { maxSpeedMps, stepSquadrons } from "./sea/motion.js";
import { applyTaskForceOrders, ensureTaskForces, stepTaskForces, type TaskForceEvent, type TaskForces } from "./sea/taskforce.js";
import { seaGunnery } from "./sea/gunnery.js";
import { initialSubState, refreshSubContacts, revealSubmarine, stepAsw, stepSubmarine, type AswEvent, type SubDepth } from "./sea/submarine.js";
import { applyShell, applyTorpedo, gunsLeft, hullOf, stepHull, type DamageEvent } from "./sea/damage.js";
import { sideOf as seaSideOf, squadronMembers, squadronOfShip } from "./sea/squadron.js";
import type { SeaOrder } from "./sea/orders.js";
export type { SeaStopReason } from "./sea/turn-stop.js";
import { deploySecondsOf, moveModeFor } from "./branch.js";
import { advanceNavalFormation, flagshipOf, isNaval, isShip, squadronIdOf, squadronShips, squadronUpkeep, stationPoint } from "./naval.js";
import { trainingOf } from "./training.js";
import { resolveAssaults } from "./assault.js";
import { enemyLossRatio, forceNow, ownLossRatio } from "./attrition.js";
import { toeHitPoints } from "./toe.js";
import { checkZones, holdingZones, type HoldingZone } from "./breakthrough.js";
import { encirclementRays, isEncircled } from "./encirclement.js";
import { isLandingWater, landingShockMultiplier } from "./specialty.js";
import { updateBattleStations, updateIdentification, updateIllumination } from "./identify.js";
import { applyFire, computeFire, targetsInRange, type Factor, type FireResult, type GaugeChange } from "./combat.js";
import type { Aspect } from "./facing.js";
import { forgetStaleGhosts } from "./fog-density.js";
import { fatigueSpeedMultiplier, updateFatigue } from "./fatigue.js";
import type { SimContext } from "./context.js";
import type { Depot } from "./depot.js";
import { detectionLevel, isInfiltrating, type DetectionLevel } from "./detection.js";
import { distanceToFront, frontageOf, frontOf, nearestOnFront, unitDistance } from "./frontage.js";
import { angleBetween, bearing, distance, normalizeBearing, type Vec2 } from "./geometry.js";
import { cloneIntel, recordSighting, sidesOf, updateIntel, type IntelState } from "./intel.js";
import { applyDeferredOrder, applyOrderBody, applyOrders, type Condition, type OrderBody, type RejectedOrder, type UnitOrder } from "./orders.js";
import { airEffect, applyAirDrop, computeAirStrike, computeCloseSupport, dogfightLosses, flakPoints, flakResult, interceptChance, strikeWindow, updateAirControl, type AirPresence } from "./air.js";
import {
  computeIndirectFire,
  scheduleHqCommands,
  type AirMission,
  type AirSorties,
  type AirGroups,
  type AirPools,
  type AirControl,
  type CloseAirSupport,
  type Interdiction,
  airControlAt,
  airSectorOf,
  dailyAirSorties,
  initialAirGroups,
  missionCost,
  replenishAirGroups,
  computeNavalGunfire,
  initialAirborneReady,
  initialNavalLeft,
  type NavalMission,
  baseAirControl,
  type AirborneReady,
  initialAirSorties,
  type FireMission,
  type HqCommand,
  type RejectedHqCommand,
  escapeRouteAt,
  escapeTarget,
  ambushTeamId,
} from "./hq.js";
import { supportAvailable } from "./support.js";
import { updateMorale } from "./morale.js";
import { planRoute, routeCrossesKnownObstacle, terrainSpeed, type RoutePoint } from "./pathfinding.js";
import { executeAirAssault, type AirAssaultEvent } from "./air-assault.js";
import { ambushTeamUpkeep, mergeAmbushTeam, noteAmbushTeamFire, recallAmbushTeam, spawnAmbushTeam, type AmbushTeamEvent } from "./ambush-team.js";
import { moveSpeedMps } from "./route-preview.js";
import { cloneObstacle, clonePontoon, engineerManpower, initialObstacles, obstacleCrossed, progressEngineering, strikeObstacle, type EngineerEvent, type EngineerWork, type Obstacle, type Pontoon } from "./engineering.js";
import { findBridges, initialBridges, nearBridge, routeCrossesClosed, withBridges, withPontoons, type BridgeStates } from "./bridges.js";
import { captureDepots, currentSupplyRoutes, distributeSupply, type SupplyRoute } from "./resupply.js";
import { OBSERVATION_LABELS, prepareFireMissions, registerFired, type Registrations } from "./observation.js";
import { advanceGround, advanceWeather, airAllowed, groundSpeedMultiplier, initialGround, initialWeather, weatherVisibility, type GroundState, type WeatherState } from "./weather.js";
import { drawSecrets, evaluateVictory, initialHolders, initialObjectiveLog, updateObjectiveLog, type ObjectiveLog, isDarkTurn, isNightTurn, updateHolders, type ObjectiveHolders, type VictoryResult } from "./scenario.js";
import { Rng, type RngState } from "./rng.js";
import { effectiveStance, isStanceSpent, reconSignature, stanceOf } from "./stance.js";
import { clearPatrolPhantoms, deliverPatrol, observePatrol, planPatrol, type PendingPatrol } from "./patrol.js";
import { consumeAmmo, consumeFuel, fuelRangeM, isOutOfStock, mobilityOf } from "./supply.js";
import { cloneUnit, createUnit, type Unit } from "./unit.js";

/** 部隊1つの戦果 */
export interface CombatCredit {
  side: string;
  /** 敵に失わせた戦力(相手の編制表の耐久 × 失った戦力の割合の合計) */
  dealt: number;
  /** 撃破・撃沈・撃墜した数(いちばん多く損害を与えた部隊に数える) */
  kills: number;
}

export interface GameState {
  turn: number;
  /** シナリオ開始からの経過時間(秒) */
  time: number;
  /**
   * 今のターンのうち、もう解いた秒数(海戦の可変長のターンで、出来事で途中で止まったとき。省略は0)。
   * ターンの区切り(turn が進む)は時計の上で変わらず、次の resolveTurn は残りから続ける
   */
  turnElapsedSec?: number;
  /** 陣営ごとの、持ち越した支援ポイント(このターンの分を足す前。省略は始めの持ち点 rules.supportPointsStart。support.ts) */
  supportPoints?: Record<string, number>;
  /** 航空司令部ごとの、飛行隊の機数・哨戒の空域・上空援護・要請の残り・今日の計画(docs/air-design.md) */
  airOps?: AirOpsState;
  /** 陣営ごとの、見えている敵の編隊の ID(霧のフィルタで使う) */
  airSeen?: Record<string, string[]>;
  /** 海戦の戦隊(命令・航跡。docs/naval-design.md の2) */
  squadrons?: Squadrons;
  /** 任務部隊(複数の戦隊の配備・役割・信号。docs/naval-design.md の13) */
  taskForces?: TaskForces;
  /** 海戦の接触:どちらかの陣営が敵の艦を見たことがあるか、最後に見た時刻(秒)。接触を失ったら海戦を終える(naval.endAfterNoContactMinutes) */
  seaContact?: { lastSec: number };
  /** 直前の resolveTurn が途中で止まった理由(可変長のターン。区切りまで進んだときは省略) */
  stoppedBy?: SeaStopReason;
  units: Unit[];
  /** 陣営ごとの敵情報 */
  intel: IntelState;
  /** 司令部・集積所 */
  depots: Depot[];
  /** 予約済みの砲撃(着弾するターンを持つ) */
  fireMissions: FireMission[];
  /** 陣営ごとの標定した地点(観測して撃った地点。弾着観測 combat.observation) */
  registrations?: Registrations;
  /** 行って見ている途中・報告を待っている斥候(結果がターンをまたぐもの。docs/research/patrols.md) */
  patrols?: PendingPatrol[];
  /** 目標地点の保持陣営(両陣営に公開) */
  objectives: ObjectiveHolders;
  /** 目標の保持の記録(勝利点の判定用。省略は開始時の保持から始める) */
  objectiveLog?: ObjectiveLog;
  /** 陣営ごとの、引いた秘密の副目標の ID(霧のフィルタでは自陣営の分だけ見せる) */
  secrets?: Record<string, string[]>;
  /**
   * 直前のターンの直接射撃の撃ち合い(撃った部隊 → 撃たれた部隊 → 撃たれた部隊が失った戦力)。
   * 霧のフィルタでは、自軍が関わった組だけを、見えている敵の contactId に置き換えて見せる(SideView.fireBalance)
   */
  lastFire?: { attackerId: string; targetId: string; strength: number }[];
  /**
   * 部隊ごとの戦果(戦闘詳報・戦役の総括の MVP に使う。霧のフィルタは見せない)。
   * dealt は敵に失わせた戦力(相手の編制表の耐久 × 失った戦力の割合)、kills は撃破・撃沈・撃墜の数
   */
  ledger?: Record<string, CombatCredit>;
  /** 部隊ごとの、最後に撃った部隊とその重み(火災・浸水・投降など撃った部隊のいない損害を、その部隊に数える) */
  lastHitBy?: Record<string, Record<string, number>>;
  /** 走っている魚雷の斉射(1隻ずつの艦の発射管。相手には見えない) */
  torpedoes?: TorpedoSalvo[];
  /** 飛んでいる対艦誘導弾(CW6。sea/missile.ts。相手には見えない) */
  missiles?: MissileSalvo[];
  /** 飛んでいる空対空の誘導弾(BVR2。air-missiles.ts。相手には見えない) */
  aams?: AamSalvo[];
  /** 漂っている煙幕の雲(位置と消えるまでの秒。naval.smoke) */
  smoke?: { x: number; y: number; leftSec: number }[];
  /** 規定ターンより前に決着した(全滅・撤退)。isGameOver が true になる */
  ended?: boolean;
  /** 脱出路から撤退して戦場を去った部隊(去ったときの状態。戦役へ持ち越す) */
  escaped?: Unit[];
  /** 1部隊でも撤退した陣営(その陣営は負け=相手の決定的勝利になる) */
  retreatedSides?: string[];
  /** 倒れた指揮官(戦死・負傷。効果は消える)。陣営つき(霧のフィルタで自陣営の分だけ見せる) */
  commandersLost?: { id: string; side: string }[];
  /** これから解決するターンの天候(両陣営に公開) */
  weather: WeatherState;
  /** 予約済みの空襲・空輸 */
  airMissions: AirMission[];
  /** 陣営ごとの、その日の残りの出撃枠 */
  airSortiesLeft: AirSorties;
  /** 陣営ごとの、残っている編隊の数(失った分は持ち越す) */
  airGroups: AirGroups;
  /** 空域ごとの制空権の割合(航空戦力を持つ陣営どうしで合計1。両陣営に公開) */
  airControl: AirControl;
  /** 補給線への攻撃の効果(道路の輸送力の低下)が続いているもの */
  interdictions: Interdiction[];
  /** 陣営ごとの、待機中の空挺部隊(まだ降りていない・予約していない) */
  airborneReady: AirborneReady;
  /** 予約済みの艦砲射撃と、陣営ごとのその日の残りの回数 */
  navalMissions: NavalMission[];
  navalLeft: Record<string, number>;
  /** 部隊ID → 直前の補給で使った補給路(つながっていた部隊だけ) */
  supplyRoutes: Record<string, SupplyRoute>;
  /** 陣営ごとの、その日の残りの斥候の回数(載っていない陣営は満タン) */
  patrolsLeft: Record<string, number>;
  /** これから解決するターンが昼か夜か(両陣営に公開) */
  phase: "day" | "night";
  /** これから解決するターンが暗い時間(darkTurns)か。航空隊は発進できない(両陣営に公開) */
  dark?: boolean;
  /** 架空の指揮官を付け直す種(戦闘の種。省略はシナリオの既定の人) */
  commanderSeed?: number;
  /** 陣営ごとの、これまでに加わった総戦力(開始時 + 到着した増援。編制表の耐久 × 戦力)。損耗率の分母 */
  forceTotals: Record<string, number>;
  /** 陣営ごとの、自陣営の損耗率(ターン終了時の値。霧のフィルタでは自陣営の分だけ見せる) */
  ownLoss: Record<string, number>;
  /** 陣営ごとの「死守の重み」。死守を命じるとたまり、ターンごとに抜ける。重いほど陣営全体の士気の回復が遅い */
  lastStand: Record<string, number>;
  /** 橋の状態(壊れたかは両陣営に公開。修理の進み具合は修理する陣営だけ)。載っていない橋は無事 */
  bridges: BridgeStates;
  /** 障害物(地雷原・鉄条網・対戦車壕。霧のフィルタでは自陣営のものと、知っている敵のものだけ見せる) */
  obstacles?: Obstacle[];
  /** 工兵の作業(ターンをまたいで進む。霧のフィルタでは自陣営の分だけ) */
  engineerWorks?: EngineerWork[];
  /** 工兵の架けた浮橋(作りかけも。出来上がったものは両陣営に公開、作りかけは自陣営だけ) */
  pontoons?: Pontoon[];
  /** 地面の状態(ぬかるみ・積雪。両陣営に公開)。これから解決するターンの移動に効く */
  ground: GroundState;
  rngState: RngState;
}

export function newGameState(
  units: readonly Unit[],
  seed: number,
  depots: readonly Depot[] = [],
  objectives: ObjectiveHolders = {},
  weather: WeatherState = { current: "clear", since: 0 },
): GameState {
  return {
    objectives: { ...objectives },
    objectiveLog: initialObjectiveLog(objectives),
    weather: { ...weather },
    airMissions: [],
    airSortiesLeft: {},
    airGroups: {},
    airControl: {},
    interdictions: [],
    airborneReady: {},
    navalMissions: [],
    navalLeft: {},
    patrolsLeft: {},
    supplyRoutes: {},
    phase: "day",
    lastStand: {},
    bridges: {},
    ground: { mud: 0, snow: 0 },
    forceTotals: {},
    ownLoss: {},
    turn: 1,
    time: 0,
    units: units.map(cloneUnit),
    intel: {},
    depots: depots.map((d) => ({ ...d })),
    fireMissions: [],
    rngState: Rng.fromSeed(seed).getState(),
  };
}

/** 再生用の軌跡の1点 */
export interface TrackPoint {
  t: number;
  x: number;
  y: number;
  facing: number;
}

export type TurnEvent =
  | { t: number; unitId: string; type: "arrived" }
  /** 正面の変換:横隊が旋回で回れる角度を超えて向きを変えるため、縦隊に崩して展開し直した(ルールパックの姿勢の wheel) */
  | { t: number; unitId: string; type: "changeFront" }
  | { t: number; unitId: string; type: "formationChanged"; from: Unit["formation"]; to: Unit["formation"] }
  | { t: number; unitId: string; type: "stanceChanged"; from: string; to: string }
  /** 盤上の航空隊の発進・攻撃の始まり・帰投・再発進の準備・喪失・目標を見失った */
  | AirEvent
  | AmbushTeamEvent
  /** 部隊の指揮官が倒れた(戦死・負傷) */
  | { t: number; unitId: string; type: "commanderLost"; commanderId: string; name: string }
  /** 艦艇の戦隊の陣形を変え終わった */
  | { t: number; unitId: string; type: "navalFormationChanged"; to: string }
  /** 魚雷を撃った(本数と、狙った未来位置) */
  | { t: number; unitId: string; type: "torpedoLaunched"; count: number; at: Vec2 }
  /** 魚雷が当たった(当たった艦・撃った艦・本数) */
  | { t: number; unitId: string; type: "torpedoHit"; by: string; hits: number }
  /** 対艦誘導弾を撃った(撃った艦・発数・狙った点。CW6) */
  | { t: number; unitId: string; type: "missileLaunched"; count: number; at: Vec2 }
  /** 対艦誘導弾を撃ち落とした(撃ち落とした艦・層・発数) */
  | { t: number; unitId: string; type: "missileIntercepted"; count: number; layer: string; at: Vec2 }
  /** 対艦誘導弾がチャフ・妨害でそれた(狙われた艦・発数) */
  | { t: number; unitId: string; type: "missileDecoyed"; count: number }
  /** 対艦誘導弾が当たった(当たった艦・撃った艦・発数) */
  | { t: number; unitId: string; type: "missileHit"; by: string; hits: number }
  /** 空対空の誘導弾(BVR2):撃った(unitId=撃った隊、at=狙った隊の位置)・当たった(unitId=落とされた隊、hits=落ちた機数)・外れた(unitId=撃った隊) */
  | { t: number; unitId: string; type: "aamLaunched"; count: number; at: Vec2 }
  /** SEAD の隊が、撃った地対空の陣地へ対電波放射源の誘導弾を撃ち返した(陣地は電探を止める。hit=当たった。AIR3) */
  | { t: number; unitId: string; type: "seadStrike"; siteId: string; hit: boolean }
  | { t: number; unitId: string; type: "aamHit"; by: string; hits: number }
  | { t: number; unitId: string; type: "aamMissed"; count: number; reason: "miss" | "guidance" | "gone" }
  /** 雷跡を見て避け始めた(魚雷と同じ向きへ艦尾を向けて走る) */
  | { t: number; unitId: string; type: "torpedoEvaded" }
  /** 艦の損害の目立つ出来事(弾薬庫の誘爆・砲塔の損失・舵の故障など。docs/naval-design.md の6) */
  | { t: number; unitId: string; type: "shipDamage"; kind: DamageEvent["kind"]; weapon?: string; by?: string }
  /** 艦が遅すぎて戦隊から落伍した・戦隊に戻った・旗艦を継いだ(from は前の旗艦) */
  | { t: number; unitId: string; type: "shipDetached"; reason: "straggle" | "breakOff" }
  /** 大破して戦列を離れた(敵から離れる向きへ走る) */
  | { t: number; unitId: string; type: "shipBrokeOff" }
  | { t: number; unitId: string; type: "shipRejoined" }
  | { t: number; unitId: string; type: "flagshipChanged"; from: string }
  | { t: number; unitId: string; type: "entrenchmentChanged"; from: number; to: number }
  /** この部隊が新たに敵と接触した */
  | { t: number; unitId: string; type: "contact" }
  | { t: number; unitId: string; type: "conditionalTriggered"; condition: Condition["type"] }
  /** 戦隊の反応が発動した(unitId は戦隊の先導の艦) */
  | { t: number; unitId: string; type: "seaReaction"; when: "enemyShipSeen" | "shipDamaged"; then: "engage" | "withdraw" | "torpedoAttack" }
  /** この部隊が撃った(at は目標の位置。目標のIDは霧のため載せない) */
  | { t: number; unitId: string; type: "fired"; at: Vec2 }
  /** この部隊が撃たれた。各ゲージの変化量 */
  | { t: number; unitId: string; type: "hit"; strength: number; suppression: number; morale: number }
  /** 敵の障害物(地雷原・鉄条網・対戦車壕)を越え、失った戦力(地雷)と止まった(engineering.ts) */
  /** 故障・擱座で戦力を失った(第一次大戦の戦車。そのターンの合計) */
  | { t: number; unitId: string; type: "brokeDown"; strength: number }
  | { t: number; unitId: string; type: "obstacleStruck"; obstacleId: string; kind: Obstacle["kind"]; strength: number; at: Vec2 }
  /** 燃料切れで動けなかった(ターンに1回まで) */
  | { t: number; unitId: string; type: "outOfFuel" }
  /** 対砲兵戦:砲撃の最中に撃たれ、このターンの残りの砲撃をやめた */
  | { t: number; unitId: string; type: "fireHalted" }
  /** 敵の阻止圏で止められた(ターンに1回まで。相手のIDは霧のため載せない) */
  | { t: number; unitId: string; type: "blocked" }
  /** この部隊が敵の阻止圏を突破した(相手ごとにターンに1回) */
  | { t: number; unitId: string; type: "breakthrough" }
  /** この部隊の阻止圏が敵に突破された(相手ごとにターンに1回) */
  | { t: number; unitId: string; type: "breached" }
  /** この部隊が敵の集積所を奪った */
  | { t: number; unitId: string; type: "depotCaptured"; depotId: string }
  /** 補給路のつながりが変わった */
  | { t: number; unitId: string; type: "supplyStatus"; supplied: boolean }
  /** 戦場から去った(別の方面への転用など。損耗ではない) */
  | { t: number; unitId: string; type: "withdrawn" }
  /** 脱出路から撤退して戦場を去った(戦力を保ったまま。撤退した陣営は負けになる) */
  | { t: number; unitId: string; type: "retreated" }
  /** 退避群の艦が脱出路から戦場を去った(艦隊の撤退ではない。負けにしない) */
  | { t: number; unitId: string; type: "shipLeft" }
  | ({ t: number } & TaskForceEvent)
  /** 退避した艦が、去る途中で沈んだ(帰り道の浸水・敵の追撃。naval.crew.retiredSink) */
  | { t: number; unitId: string; type: "shipLostRetiring" }
  /** 自沈した */
  | { t: number; unitId: string; type: "shipScuttled" }
  /** 潜水艦の深さが変わった(forced:電池が尽きた・爆雷の損傷で浮上した) */
  | { t: number; unitId: string; type: "subDepth"; from: SubDepth; to: SubDepth; forced?: "battery" | "damage" }
  /** 潜水艦が対潜の艦(by)に探知された・爆雷の攻撃を受けた(unitId は潜水艦) */
  | AswEvent
  /** 姿勢の効果が切れた(強襲の息切れ) */
  | { t: number; unitId: string; type: "stanceSpent"; stance: string }
  /** ターン終了時の補給で受け取った量(トン) */
  | { t: number; unitId: string; type: "resupplied"; ammoT: number; fuelT: number }
  | { t: number; unitId: string; type: "routed" }
  | { t: number; unitId: string; type: "rallied" }
  /** 敵に取りつかれたまま崩れ、逃げ遅れ・捕虜で戦力を失った */
  | { t: number; unitId: string; type: "overrun" }
  /** 肉薄した(combat.assault)。success なら守り手を陣地から追い出した。相手のIDは霧のため載せない */
  | { t: number; unitId: string; type: "assault"; success: boolean }
  /** 陣地に肉薄された。success なら陣地を追い出された */
  | { t: number; unitId: string; type: "stormed"; success: boolean }
  /** 敵の阻止圏に包囲されている(ターン終了時。士気を失う) */
  | { t: number; unitId: string; type: "landed" }
  /** 伏撃を受けた(見つけていなかった敵に隠れた所から撃たれた。士気を morale 失った)。相手のIDは霧のため載せない */
  | { t: number; unitId: string; type: "ambushed"; morale: number }
  /** 伏撃が決まった(この部隊が隠れた所から撃ち始め、気づいていなかった敵を撃った。hits=混乱させた敵の数) */
  | { t: number; unitId: string; type: "ambushSprung"; hits: number }
  /** 強襲の姿勢の敵と撃ち合い、伏撃が崩された(combat.ambush.broken) */
  | { t: number; unitId: string; type: "ambushBroken" }
  | { t: number; unitId: string; type: "encircled"; morale: number; cause?: "ring" | "trapped" | "isolated" }
  /** 潰走中に包囲され、投降した(ターン終了時。このあと除去される) */
  | { t: number; unitId: string; type: "surrendered" }
  /** 戦力0で除去された(ターン終了時) */
  | { t: number; unitId: string; type: "destroyed" }
  /** 夜間行動の士気コスト(夜の終わり) */
  | { t: number; unitId: string; type: "nightStrain"; morale: number }
  /** 飛行場・電探の局を夜のうちに直した(airGroups.siteNightRepair。strength は戻した戦力) */
  | { t: number; unitId: string; type: "siteRepaired"; strength: number }
  /** 増援として到着した(ターン終了時。次のターンから命令できる) */
  | { t: number; unitId: string; type: "reinforced" };

/** 司令部コマンドの結果。要請した陣営にだけ伝える */
export type HqEvent =
  /** 航空司令部への要請の結果(受けた・遅れる・断った・朝を待つ) */
  | { t: number; side: string; type: "airRequest"; force: string; request: AirRequest }
  /** 航空司令部の編隊の出来事(着いた・攻撃・失った機・爆弾を捨てて帰った・偵察。自陣営の編隊の分だけ伝える) */
  | ({ t: number } & FlightEvent)
  | { t: number; side: string; type: "airAborted"; kind: AirMission["kind"] | "closeAirSupport" | "airAssault"; target: Vec2; weather: string }
  | { t: number; side: string; type: "airStrike"; target: Vec2 }
  /** 制空任務の結果、空域 sector の自陣営の制空権の割合が control になった */
  | { t: number; side: string; type: "airSuperiority"; sector: string; control: number }
  /** 空域 sector で空戦になり、戦闘機の編隊を lostGroups 失った */
  | { t: number; side: string; type: "dogfight"; sector: string; lostGroups: number }
  /** 対空砲に撃たれ、攻撃機の編隊を lostGroups 失った */
  | { t: number; side: string; type: "flak"; kind: AirMission["kind"] | "closeAirSupport"; target: Vec2; lostGroups: number }
  /** 補給線への攻撃が始まった */
  | { t: number; side: string; type: "interdiction"; target: Vec2 }
  /** 航空任務が迎撃されて失敗した */
  | { t: number; side: string; type: "airIntercepted"; kind: AirMission["kind"] | "closeAirSupport"; target: Vec2 }
  /** 斥候が戻った(found は見つけた敵の数、caught は斥候が見つかったか) */
  | {
      t: number;
      side: string;
      type: "patrol";
      unitId: string;
      target: Vec2;
      found: number;
      caught: boolean;
      failed?: boolean;
      /** 敵の警戒の幕に当たって手前で引き返した */
      screened?: boolean;
      /** 探った時刻(報告が届いた時刻より前のとき。帰ってきてから報告した斥候) */
      observedAt?: number;
      /** 探った深さ(m) */
      depthM?: number;
    }
  /** 航空偵察で撮影した(found は見つけた敵の数) */
  | { t: number; side: string; type: "airRecon"; target: Vec2; found: number }
  /** 艦砲射撃が始まった */
  | { t: number; side: string; type: "navalGunfire"; target: Vec2 }
  /** 近接航空支援が飛来した */
  | { t: number; side: string; type: "closeAirSupport"; unitId: string }
  /** 空挺部隊が降りた(at は降りた地点、strengthLoss は降下で失った戦力) */
  | { t: number; side: string; type: "airborneLanded"; unitId: string; at: Vec2; strengthLoss: number; intercepted: boolean }
  /** 空中機動の部隊が降着地点へ降りた(CW3c。strengthLoss は道中・乗り降りで失った戦力、hot は降着地点のそばに敵がいた) */
  | AirAssaultEvent
  /** 死守していた部隊を失い、陣営の全部隊の士気が下がった */
  | { t: number; side: string; type: "lastStandLost"; unitId: string; morale: number }
  | { t: number; side: string; type: "airDrop"; target: Vec2; receiver: string | null; ammoT: number; fuelT: number }
  /** 橋の爆破(success:成功したか。reason:頼んだ後に橋のそばの部隊がいなくなったなど、試せなかった理由) */
  | { t: number; side: string; type: "bridgeDemolition"; bridgeId: string; success: boolean; reason?: string }
  /** 橋の修理を始めた */
  | { t: number; side: string; type: "bridgeRepairStarted"; bridgeId: string }
  /** 対砲兵戦:敵の砲兵が砲撃を撃ち始め、その位置(at)を標定した */
  | { t: number; side: string; type: "batteryLocated"; at: Vec2 }
  /** 工兵の作業の進み・終わり・止まった理由、敵の障害物に気づいた */
  | ({ t: number } & EngineerEvent);

/** 陣営に関わる公開イベント(目標の奪取など)。部隊のイベントとは別に、両陣営へ送る */
export type PublicEvent =
  | { t: number; type: "objectiveCaptured"; objectiveId: string; from: string | null; to: string }
  /** 次のターンの天候が変わった */
  | { t: number; type: "weatherChanged"; from: string; to: string }
  /** 橋が落ちた(爆破・空襲)。次のターンから通れない */
  | { t: number; type: "bridgeDestroyed"; bridgeId: string; by: "demolition" | "airStrike" }
  /** 橋の修理が終わった。次のターンから通れる */
  | { t: number; type: "bridgeRepaired"; bridgeId: string };

/** 直接射撃の1回分(小ステップごと)。再生の表示用。霧のフィルタで陣営ごとに絞る */
export interface Shot {
  t: number;
  attackerId: string;
  targetId: string;
  /** 艦砲の撃ち合いの、この刻みに当たった弾の数(再生の着弾の表示用。艦砲だけ) */
  hits?: number;
  /** 撃ち方(黒色火薬の時代の再生の描き分け):装填して待った最初の斉射・操典どおりのそろった斉射・ばらばらの射撃・大砲 */
  style?: "first" | "volley" | "atWill" | "gun";
  /** 撃った部隊の帯の幅(m)と向き(度)。斉射の閃光と硝煙を帯に沿って描く */
  widthM?: number;
  facing?: number;
}

/** 砲撃・空襲の着弾(小ステップごと)。再生の表示用 */
export interface Impact {
  t: number;
  /** 要請した陣営 */
  side: string;
  kind: "artillery" | "air";
  x: number;
  y: number;
  radiusM: number;
  /** 着弾が見えた(聞こえた)陣営。要請した陣営と、近く(基本視程以内)に部隊がいた陣営 */
  seenBy: string[];
  /** 盤上を飛ぶ機(盤上の航空隊・航空司令部の編隊)の攻撃。機そのものが地図に描かれるので、演出の編隊を重ねない */
  onMap?: boolean;
}

/** このターンの、直接射撃の撃ち合い1組(撃った部隊 → 撃たれた部隊)の合計。画面の戦況まとめ用 */
export interface Engagement {
  attackerId: string;
  targetId: string;
  /** 撃たれた部隊が失った戦力・士気(0〜1。同じ目標を撃った部隊のあいだで、損害の割合で分けたもの) */
  strength: number;
  morale: number;
  /** いちばん多く損害を与えた面 */
  aspect: Aspect;
  /** この組にかかった、その場の倍率(撃たれた面・後手の一撃・伏撃の初撃・夜襲・戦闘正面幅など。損害で重みをつけた平均) */
  situational: Factor[];
}

/** このターンの砲撃・空襲・近接航空支援・艦砲射撃・補給線への攻撃1回分の結果。画面用 */
export interface StrikeReport {
  side: string;
  kind: "artillery" | "airStrike" | "interdiction" | "closeAirSupport" | "naval";
  /** 着弾の中心(近接航空支援は支援した部隊の位置) */
  target: Vec2;
  /** 撃った砲兵・支援した部隊 */
  unitId?: string;
  /** 効果にかかった倍率(制空権・対空砲) */
  effect: Factor[];
  /** 損害を受けた部隊(味方への誤射も含む) */
  hits: { unitId: string; strength: number; morale: number }[];
}

/** 沈んだ艦を戦隊から外し、空の戦隊を消す */
function pruneSquadrons(squadrons: Squadrons, survivors: readonly Unit[]): Squadrons {
  const alive = new Set(survivors.map((u) => u.id));
  const out: Squadrons = {};
  for (const [id, sq] of Object.entries(squadrons)) {
    const ships = sq.ships.filter((s) => alive.has(s));
    if (ships.length) out[id] = { ...sq, ships };
  }
  return out;
}

export interface TurnResult {
  state: GameState;
  events: TurnEvent[];
  tracks: Record<string, TrackPoint[]>;
  /** 航空司令部の編隊の小ステップごとの位置(再生の演出用。seen はその刻みに見えていた陣営) */
  flightTracks?: Record<string, FlightTrack>;
  shots: Shot[];
  impacts: Impact[];
  /** [陣営][敵部隊ID] → 小ステップごとの探知段階(tracks と同じ長さ)。霧のフィルタに使う */
  detections: Record<string, Record<string, DetectionLevel[]>>;
  rejectedOrders: RejectedOrder[];
  /** 弾いた戦隊の命令(海戦) */
  rejectedSeaOrders?: SeaOrderRejection[];
  rejectedHqCommands: RejectedHqCommand[];
  /** このターンに除去された部隊(除去時点の状態)。state.units には含まれない */
  destroyed: Unit[];
  publicEvents: PublicEvent[];
  hqEvents: HqEvent[];
  /** 直接射撃の撃ち合いの組ごとの合計(霧のフィルタを通してから見せる) */
  engagements: Engagement[];
  /** 砲撃・空襲などの1回ごとの結果(霧のフィルタを通してから見せる) */
  strikes: StrikeReport[];
  /** 規定ターンを終えたら勝敗。それまでは null(途中で決着はつけない) */
  result: VictoryResult | null;
  /** 海戦の数(陣営ごとの撃った弾・当たった弾・撃った魚雷・当たった魚雷。砲弾は距離の帯ごとも)。史実と比べる確かめに使う(霧は通さない) */
  navalTally: Record<string, NavalTally>;
}

/** 航空司令部の編隊の軌跡 */
export interface FlightTrack {
  side: string;
  mission: string;
  points: { t: number; x: number; y: number; aircraft: number; phase: string; seen: string[] }[];
}

/** 海戦の数。bands は砲弾の距離の帯(km の下限 → 撃った弾・当たった弾) */
export interface NavalTally {
  shells: number;
  shellHits: number;
  torpedoes: number;
  torpedoHits: number;
  bands: Record<string, { shells: number; hits: number }>;
}

/** 砲弾の距離の帯(km):0〜5・5〜10・10〜15・15〜20・20〜 */
const TALLY_BANDS_KM = [0, 5, 10, 15, 20];

export function emptyNavalTally(): NavalTally {
  return { shells: 0, shellHits: 0, torpedoes: 0, torpedoHits: 0, bands: {} };
}

/**
 * その時点の状態を反映した文脈:壊れた橋を道路網から外し、地面の状態を入れる。ターンの解決と、経路の見積もりで同じものを使う
 */
export function stateContext(
  ctx: SimContext,
  state: Pick<GameState, "bridges" | "ground" | "commandersLost" | "commanderSeed"> & { pontoons?: readonly Pontoon[]; obstacles?: readonly Obstacle[] },
): SimContext {
  return {
    ...withBridges(withPontoons(seededCommanders(ctx, state.commanderSeed), state.pontoons), state.bridges),
    ground: state.ground ?? { mud: 0, snow: 0 },
    ...(state.commandersLost?.length ? { lostCommanders: new Set(state.commandersLost.map((c) => c.id)) } : {}),
    ...(state.obstacles?.length ? { obstacles: state.obstacles } : {}),
  };
}

/** シナリオの開始状態を作る(目標の保持はシナリオの初期値) */
export function startScenario(units: readonly Unit[], seed: number, ctx: SimContext, depots: readonly Depot[] = []): GameState {
  const s = newGameState(units, seed, depots, initialHolders(ctx.scenario), initialWeather(ctx));
  s.airSortiesLeft = initialAirSorties(ctx);
  if (isDarkTurn(ctx.scenario, 1)) s.dark = true;
  // 架空の指揮官は戦闘の種で付け直す
  if (ctx.autoCommanderSource) s.commanderSeed = seed;
  s.airGroups = initialAirGroups(ctx);
  s.airControl = baseAirControl(ctx);
  s.airborneReady = initialAirborneReady(ctx);
  s.navalLeft = initialNavalLeft(ctx);
  s.patrolsLeft = Object.fromEntries(Object.keys(ctx.scenario.victory).map((side) => [side, ctx.rules.patrol.perDay]));
  s.forceTotals = forceNow(s.units, ctx);
  s.supplyRoutes = currentSupplyRoutes(s.units, s.depots, ctx);
  s.phase = isNightTurn(ctx.scenario, 1) ? "night" : "day";
  s.bridges = initialBridges(ctx);
  if (ctx.scenario.obstacles?.length) s.obstacles = initialObstacles(ctx.scenario.obstacles, Object.keys(ctx.scenario.victory));
  s.ground = initialGround(ctx);
  // 前もって標定した地点(弾着観測のある時代だけ)
  if (ctx.rules.combat.observation && Object.keys(ctx.scenario.preRegistered ?? {}).length > 0) {
    const max = ctx.rules.combat.observation.registrationMax;
    s.registrations = Object.fromEntries(Object.entries(ctx.scenario.preRegistered).map(([side, pts]) => [side, pts.slice(-max).map((p) => ({ x: p.x, y: p.y }))]));
  }
  const secrets = drawSecrets(ctx.scenario, seed);
  if (Object.keys(secrets).length > 0) s.secrets = secrets;
  // 始めから位置を知られている部隊
  for (const k of ctx.scenario.knownAtStart) {
    const target = s.units.find((u) => u.id === k.unitId);
    if (target) recordSighting(s.intel, k.side, target, s.time);
    // 飛行場は始めから飛行場と分かる(平時からの偵察)
    if (target && ctx.toes.toes[target.toe]?.airbase) s.intel[k.side]!.entries[target.id]!.airbase = true;
  }
  s.supplyRoutes = currentSupplyRoutes(s.units, s.depots, withBridges(ctx, s.bridges));
  // 航空司令部(盤の外の別の指揮系統)。はじめの画面で予報を見せる
  if (ctx.scenario.airForces.length && ctx.rules.airOps) {
    const ops = initialAirOps(ctx, seed);
    updateForecasts(ops, s.turn - 1, s.weather, ctx, s.rngState);
    s.airOps = ops;
  }
  // 海戦の戦隊(はじめの画面から戦隊の命令を出せるように)
  if (ctx.rules.naval?.motion) {
    const squadrons = ensureSquadrons(undefined, s.units, ctx);
    if (Object.keys(squadrons).length) s.squadrons = squadrons;
    const tfs = ensureTaskForces(undefined, squadrons, new Map(s.units.map((u) => [u.id, u])), ctx);
    if (Object.keys(squadrons).length && ctx.rules.naval?.taskForces) s.taskForces = tfs;
  }
  return s;
}

/** 潰走して下がろうとしたのに、ターンの間にこの距離しか動けなかったら、逃げ場を失ったとみなす */
const TRAPPED_WITHIN_M = 50;

/** d の内に敵の陸の部隊(艦・航空隊でない、戦力の残る)がいるか */
function enemyGroundWithin(u: Unit, units: readonly Unit[], d: number, ctx: SimContext): boolean {
  return units.some((e) => e.side !== u.side && e.strength > 0 && !isNaval(e, ctx) && !isAirGroup(e, ctx) && distance(e.pos, u.pos) <= d);
}

export function isGameOver(state: GameState, ctx: SimContext): boolean {
  return !!state.ended || state.turn > ctx.scenario.maxTurns;
}

/** シナリオのデータ同士の参照が切れていないかを調べる */
export function validateContext(ctx: SimContext, units: readonly Unit[], depots: readonly Depot[] = [], turn = 1): string[] {
  const errors: string[] = validatePacks(ctx);
  const { rules, branches, terrain } = ctx;
  if (!Number.isInteger(ctx.turnSeconds / ctx.stepSeconds) || ctx.stepSeconds <= 0) {
    errors.push(`turnSeconds(${ctx.turnSeconds}) が stepSeconds(${ctx.stepSeconds}) で割り切れません`);
  }
  for (const id of terrain.terrainIds()) {
    if (!(id in rules.terrain)) errors.push(`マップの地形 "${id}" がルールパックにありません`);
  }
  for (const u of units) {
    if (!(u.branch in branches.branches)) errors.push(`${u.id}: 兵科 "${u.branch}" が兵科パックにありません`);
    if (!(u.stance in rules.stances)) errors.push(`${u.id}: 姿勢 "${u.stance}" がルールパックにありません`);
    if (u.training !== undefined && !(u.training in rules.training.levels)) errors.push(`${u.id}: 練度 "${u.training}" がルールパックにありません`);
    const toe = ctx.toes.toes[u.toe];
    if (!toe) errors.push(`${u.id}: 編制表 "${u.toe}" が編制パックにありません`);
    else if (toe.branch !== u.branch) errors.push(`${u.id}: 兵科 "${u.branch}" が編制表の兵科 "${toe.branch}" と一致しません`);
  }
  for (const d of depots) {
    if (!ctx.roads.hasNode(d.nodeId)) errors.push(`集積所 ${d.id}: 道路ノード "${d.nodeId}" がありません`);
  }
  for (const [side, a] of Object.entries(ctx.scenario.air)) {
    if (a.strike && !(a.strike.weapon in ctx.weapons.weapons)) errors.push(`${side} の空襲の武器 "${a.strike.weapon}" が武器パックにありません`);
  }
  const nightCfg = ctx.scenario.night;
  if (nightCfg && !Number.isInteger((nightCfg.hours * 3600) / rules.night.stepSeconds)) {
    errors.push(`夜の長さ(${nightCfg.hours}時間)が夜の刻み(${rules.night.stepSeconds}秒)で割り切れません`);
  }
  const ids = new Set(units.map((u) => u.id));
  // まだ到着していない増援だけを調べる(到着済みのものは units に入っている)
  for (const r of ctx.scenario.reinforcements.filter((x) => x.turn > turn)) {
    if (ids.has(r.id)) errors.push(`増援 ${r.id}: IDが既存の部隊と重複しています`);
    ids.add(r.id);
    const toe = ctx.toes.toes[r.toe];
    if (!toe) errors.push(`増援 ${r.id}: 編制表 "${r.toe}" が編制パックにありません`);
    else if (r.branch !== undefined && toe.branch !== r.branch) errors.push(`増援 ${r.id}: 兵科 "${r.branch}" が編制表の兵科 "${toe.branch}" と一致しません`);
    if (r.training !== undefined && !(r.training in rules.training.levels)) errors.push(`増援 ${r.id}: 練度 "${r.training}" がルールパックにありません`);
  }
  if (ctx.fogDensity !== undefined && !(ctx.fogDensity in rules.fog.levels)) {
    errors.push(`霧の濃度 "${ctx.fogDensity}" がルールパックにありません`);
  }
  for (const w of ctx.scenario.weather.allowed ?? []) {
    if (!(w in rules.weather.types)) errors.push(`シナリオの天候の幅 "${w}" がルールパックにありません`);
  }
  for (const e of ctx.scenario.weather.schedule ?? []) {
    for (const w of [e.weather, ...(e.allowed ?? [])]) if (!(w in rules.weather.types)) errors.push(`天候の予定(${e.turn}ターン目)の "${w}" がルールパックにありません`);
  }
  // 離脱は開始時だけ調べる(去った・失われた部隊は、その後のターンには残っていない)
  if (turn <= 1) {
    for (const w of ctx.scenario.withdrawals) {
      if (!ids.has(w.id)) errors.push(`離脱 ${w.id}: そのIDの部隊・増援がありません`);
    }
  }
  if (!(ctx.scenario.weather.initial in rules.weather.types)) {
    errors.push(`シナリオの天候 "${ctx.scenario.weather.initial}" がルールパックにありません`);
  }
  return errors;
}

/** パック同士(編制表 → 武器・兵科)の参照を調べる */
export function validatePacks(ctx: SimContext): string[] {
  const errors: string[] = [];
  for (const [id, toe] of Object.entries(ctx.toes.toes)) {
    if (!(toe.branch in ctx.branches.branches)) errors.push(`編制表 ${id}: 兵科 "${toe.branch}" が兵科パックにありません`);
    for (const sp of toe.specialties ?? []) if (!ctx.rules.specialties?.[sp]) errors.push(`編制表 ${id}: 特技 "${sp}" がルールパックにありません`);
    for (const e of toe.elements) {
      for (const ref of e.weapons) {
        if (!(ref.weapon in ctx.weapons.weapons)) errors.push(`編制表 ${id} / ${e.name}: 武器 "${ref.weapon}" が武器パックにありません`);
      }
    }
  }
  return errors;
}

/** 今いる地形・兵科・姿勢から決まる陣地レベルの上限 */
export function entrenchmentCap(u: Unit, ctx: SimContext): number {
  const { rules } = ctx;
  const terrain = rules.terrain[ctx.terrain.terrainAt(u.pos)]!;
  const branch = ctx.branches.branches[u.branch]!;
  const stance = stanceOf(u, rules);
  const cap = terrain.entrenchmentCap + branch.entrenchmentCapModifier + stance.entrenchmentCapModifier;
  // 野戦で築けるのは fieldMaxLevel まで。築城の地形(塹壕線・坑道陣地)にいれば maxLevel まで
  const field = rules.entrenchment.fieldMaxLevel ?? rules.entrenchment.maxLevel;
  const limit = terrain.entrenchmentCap > field ? rules.entrenchment.maxLevel : field;
  return Math.min(limit, Math.max(rules.entrenchment.minLevel, cap));
}

const speedMps = moveSpeedMps;

/** 追撃で、行き先にこの距離まで来たら着いたとみなす(m) */
const PURSUIT_ARRIVED_M = 50;
/** 追撃で、敵が動いて行き先がこの距離以上ずれたら経路を引き直す(m) */
const PURSUIT_REPLAN_M = 100;

/** 展開したまま動く速さ(m/秒)。帯の旋回で、翼の端が動く速さに使う */
function deployedSpeedMps(u: Unit, ctx: SimContext): number {
  const branch = ctx.branches.branches[u.branch]!;
  const ground = terrainSpeed(ctx.terrain.terrainAt(u.pos), mobilityOf(u, ctx), ctx);
  return ((ctx.toes.toes[u.toe]?.speedMpm ?? branch.marchSpeedMpm) / 60) * ctx.rules.combatMoveSpeedRatio * ground * groundSpeedMultiplier(ctx, mobilityOf(u, ctx), false) * fatigueSpeedMultiplier(u, ctx) * stanceOf(u, ctx.rules).moveSpeedMultiplier;
}

/**
 * 帯(正面幅)を持つ部隊か。展開済みで潰走していない部隊は、向きを変えるのに旋回の時間がかかる
 * (縦隊・展開中・潰走中は点として扱い、向きはすぐ変わる)
 */
function wheels(u: Unit, ctx: SimContext): boolean {
  return u.formation === "deployed" && !u.routed && frontageOf(u, ctx) > 0 && !stanceOf(u, ctx.rules).pivotsFreely;
}

/**
 * 向き from から desired へ回る角度(度、時計回りが正。-180〜180)。ちょうど反対向きのときは 180
 * (回る向きは決めない。帯を持つ部隊は横に回らず、その場で回れ右をする)
 */
function turnAngle(from: number, desired: number, _pos: Vec2, _ctx: SimContext): number {
  const d = normalizeBearing(desired - from);
  if (Math.abs(d - 180) < 1e-9) return 180;
  return d > 180 ? d - 360 : d;
}

function lerp(a: Vec2, b: Vec2, k: number): Vec2 {
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
}

/**
 * 1ターンを解決する。入力の state は変更しない。
 * 小ステップごとに 移動 → 探知 → 反応(条件付き命令・接敵) → 直接射撃 の順に処理する。
 * 携行備蓄(弾薬・燃料)は移動と射撃で減り、ターン終了時に補給路から補充される。間接射撃は未実装。
 */
export function resolveTurn(
  state: GameState,
  orders: readonly UnitOrder[],
  ctx: SimContext,
  hqCommands: readonly HqCommand[] = [],
  seaOrders: readonly SeaOrder[] = [],
): TurnResult {
  const contextErrors = validateContext(ctx, state.units, state.depots, state.turn);
  if (!(state.weather.current in ctx.rules.weather.types)) contextErrors.push(`天候 "${state.weather.current}" がルールパックにありません`);
  if (contextErrors.length) throw new Error(`シナリオデータが不正です:\n${contextErrors.join("\n")}`);
  // このターンの条件(天候・昼夜)を反映した文脈。夜間フェイズは長さと刻みが変わるが、展開にかかる時間は昼の1ターン分のまま
  const night = isNightTurn(ctx.scenario, state.turn);
  ctx = {
    ...ctx,
    visibilityMultiplier:
      ctx.visibilityMultiplier * weatherVisibility(state.weather, ctx) * (night || isDarkTurn(ctx.scenario, state.turn) ? ctx.rules.night.visibilityMultiplier : 1),
    phase: night ? "night" : "day",
    dark: isDarkTurn(ctx.scenario, state.turn),
    weather: state.weather.current,
    deploySeconds: ctx.rules.time?.deploySeconds ?? ctx.turnSeconds,
    ...(night ? { turnSeconds: ctx.scenario.night!.hours * 3600, stepSeconds: ctx.rules.night.stepSeconds } : {}),
  };
  if (isGameOver(state, ctx)) throw new Error(`規定ターン(${ctx.scenario.maxTurns})を過ぎています`);
  // 壊れた橋は、このターンの行軍の道路・補給路から外す。地面の状態(ぬかるみ・積雪)は移動の速さに効く
  ctx = stateContext(ctx, state);

  // 処理順で結果が変わらないよう、ID順に固定する
  const units = state.units.map(cloneUnit).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  // 前のターンまでに引いた経路が、その後に落ちた橋を渡るなら、同じ行き先へ引き直す(届かなければ止まる)
  for (const u of units) {
    // 知った敵の障害物を越える経路も、避けられるなら引き直す
    if (u.route.length > 0 && (routeCrossesClosed(u.pos, u.route, ctx) || routeCrossesKnownObstacle(u.pos, u.route, u.side, ctx))) {
      u.route = planRoute(u.pos, [u.route.at(-1)!], u.moveMode, ctx, mobilityOf(u, ctx), u.side) ?? [];
    }
  }
  const byId = new Map(units.map((u) => [u.id, u]));
  // 支援ポイント:部隊への命令は使わず、司令部コマンド → 航空の要請の順に、送られてきた順で使う(support.ts。ユーザー判断 2026-12)
  const cpLeft = new Map(
    Object.keys(ctx.scenario.commandPoints).map((side) => [side, supportAvailable(state.supportPoints, side, ctx)!] as const),
  );
  const spend = (side: string, cost = 1) => {
    const left = cpLeft.get(side);
    if (left === undefined || cost <= 0) return true;
    if (left < cost) return false;
    cpLeft.set(side, left - cost);
    return true;
  };
  const acceptedOrders: UnitOrder[] = [];
  // 練度による命令の遅れ(昼だけ):遅れのある部隊の命令は、遅れの分だけ経ってから効かせる。それまでは前の命令のまま動く
  // 短いターン(海戦の20分など)では、遅れはターンの4分の3まで(どのターンにも命令が効くように)
  const orderDelay = (u: Unit) => (night ? 0 : Math.min(trainingOf(u, ctx.rules).orderDelayMinutes * 60, ctx.turnSeconds * 0.75));
  const deferredOrders: UnitOrder[] = [];
  // 航空隊:命令の前の様子(発進の知らせに使う)
  const airBefore = new Map(units.filter((u) => u.air).map((u) => [u.id, u.air!.status]));
  // 海戦の戦隊(艦には陸の命令を使わず、戦隊の命令を受ける。docs/naval-design.md の2)
  const seaMotion = !!ctx.rules.naval?.motion;
  const squadrons: Squadrons = seaMotion ? ensureSquadrons(state.squadrons, units, ctx) : {};
  const shipOrders = seaMotion ? orders.filter((o) => { const u = byId.get(o.unitId); return !!u && isShip(u, ctx); }) : [];
  const rejectedOrders = [
    ...shipOrders.map((o) => ({ unitId: o.unitId, reason: "艦には戦隊の命令(海戦の命令)を出してください" })),
    ...applyOrders(byId, shipOrders.length ? orders.filter((o) => !shipOrders.includes(o)) : orders, ctx, acceptedOrders, state.intel, (u) => orderDelay(u) > 0, deferredOrders),
  ];
  // 航空隊から分けて出した隊(分遣)を盤に加える
  for (const u of byId.values()) {
    if (units.includes(u)) continue;
    units.push(u);
    airBefore.set(u.id, "ready");
  }
  // 自沈:戦隊の艦で、大破した(naval.crew.scuttleBelow 未満)か動けない艦だけ。ターンの終わりに沈める
  const scuttles = new Set<string>();
  const scuttleRejects: SeaOrderRejection[] = [];
  for (const o of seaMotion ? seaOrders : []) {
    for (const id of o.scuttle ?? []) {
      const u = byId.get(id);
      const below = ctx.rules.naval?.crew?.scuttleBelow ?? 0.25;
      if (!u || u.strength <= 0 || squadronOfShip(squadrons, id) !== o.squadron) scuttleRejects.push({ order: o, reason: `${id} はこの戦隊の艦ではありません` });
      else if (u.strength >= below && maxSpeedMps(u, ctx) > 0) scuttleRejects.push({ order: o, reason: `${id} はまだ動けて大破していないので自沈できません` });
      else scuttles.add(id);
    }
  }
  // 任務部隊:任務部隊への命令を基準の戦隊・隷下の戦隊への命令に直し、配備・役割は信号の遅れの後に効かせる
  const turnDark = night || isDarkTurn(ctx.scenario, state.turn);
  const taskForces: TaskForces = seaMotion ? ensureTaskForces(state.taskForces, squadrons, byId, ctx) : {};
  const tfOrders = seaMotion ? applyTaskForceOrders(taskForces, seaOrders, squadrons, byId, state.time - (state.turnElapsedSec ?? 0), turnDark, ctx) : { forwarded: [], rejected: [], rest: seaOrders };
  const rejectedSeaOrders: SeaOrderRejection[] = seaMotion
    ? [...scuttleRejects, ...tfOrders.rejected, ...applySeaOrders(squadrons, [...tfOrders.forwarded, ...tfOrders.rest], () => undefined, byId, state.intel, ctx)]
    : [];
  const seaLeads = new Map(Object.entries(squadrons).flatMap(([id, sq]) => (sq.ships[0] ? [[id, sq.ships[0]] as const] : [])));
  // 死守の重み:死守への切替を命じた分だけたまる。このターンの士気の回復は、たまった後の重みで遅くなる
  const lastStand: Record<string, number> = { ...state.lastStand };
  for (const o of acceptedOrders) {
    const u = byId.get(o.unitId)!;
    // 遅れて効く命令の死守も、命じた時点で数える
    const switching = u.pendingStance === o.stance || (deferredOrders.includes(o) && u.stance !== o.stance);
    if (o.stance !== undefined && switching && ctx.rules.stances[o.stance]!.lastStand) {
      lastStand[u.side] = (lastStand[u.side] ?? 0) + ctx.rules.lastStand.gaugePerOrder;
    }
  }
  const ls = ctx.rules.lastStand;
  const moraleRecovery = (side: string) => Math.max(ls.moraleRecoveryFloor, 1 - (lastStand[side] ?? 0) * ls.moraleRecoveryPenaltyPerPoint);
  // 夜間フェイズに行動するのは、このターン(夜)に目的地つきの命令(夜間行動命令)を受けた部隊だけ。
  // 昼から引き継いだ経路や移動モードでは夜は動かない(誤って夜襲に突入しないように)
  if (night) {
    ctx = { ...ctx, nightActors: new Set(acceptedOrders.filter((o) => (o.waypoints?.length ?? 0) > 0 || o.pursue != null).map((o) => o.unitId)) };
  }
  // 司令部コマンドは次のターンに着弾する。今のターンに着弾するのは前のターンまでに予約した分
  const scheduled = scheduleHqCommands(hqCommands, byId, state.turn, ctx, spend, {
    left: state.airSortiesLeft,
    pending: state.airMissions,
    airborneReady: state.airborneReady,
  }, { left: state.navalLeft, pending: state.navalMissions }, state.patrolsLeft, (side, target) =>
    Object.values(state.intel[side]?.entries ?? {}).some(
      (e) => e.currentLevel > 0 && !e.confirmedDestroyed && distance(e.lastSeenPos, target) <= ctx.rules.combat.indirectImpactRadiusM,
    ), state.bridges, state.obstacles ?? [], state.pontoons ?? []);
  // 工兵の作業を命じた部隊は、その場で作業する(経路と追撃をやめる。このターンに後から動けば作業は止まる)
  for (const o of scheduled.engineerOrders) {
    const u = byId.get(o.unitId);
    if (!u) continue;
    u.route = [];
    delete u.pursuing;
  }
  // 伏撃班:親から戦力を分けて、地点へ歩かせる(夜も動く)
  const teamEvents: AmbushTeamEvent[] = [];
  for (const o of scheduled.ambushTeams) {
    const parent = byId.get(o.unitId);
    const made = parent && spawnAmbushTeam(o, parent, ctx, state.time);
    if (!made) continue;
    units.push(made.team);
    byId.set(made.team.id, made.team);
    teamEvents.push(made.event);
    if (night) (ctx.nightActors as Set<string> | undefined)?.add(made.team.id);
  }
  // 伏撃班の回収:伏撃をやめて親へ歩いて戻らせる(合流は小ステップの世話で)
  for (const parentId of scheduled.ambushRecalls) {
    const parent = byId.get(parentId);
    const team = byId.get(ambushTeamId(parentId));
    if (!parent || !team || !recallAmbushTeam(team, parent, ctx)) continue;
    teamEvents.push({ t: state.time, unitId: team.id, type: "ambushTeamRecalled", into: parent.id });
    if (night) (ctx.nightActors as Set<string> | undefined)?.add(team.id);
  }
  // 空中機動:このターンの始めにヘリコプターで降着地点へ運ぶ(敵の配置は運ぶ前のもので判定する。CW3c)
  const assaultEvents: (AirAssaultEvent | Extract<HqEvent, { type: "airAborted" }>)[] = [];
  if (scheduled.airAssaults.length > 0 && !airAllowed(state.weather, ctx)) {
    // 飛べない天候なら取りやめ(支援ポイントは使ったまま。空挺降下の中止と同じ)
    for (const o of scheduled.airAssaults) assaultEvents.push({ t: state.time, side: o.side, type: "airAborted", kind: "airAssault", target: { ...o.target }, weather: state.weather.current });
  } else if (scheduled.airAssaults.length > 0) {
    const enemiesBefore = units.filter((e) => e.strength > 0).map((e) => ({ ...e, pos: { ...e.pos } }));
    for (const o of scheduled.airAssaults) {
      const u = byId.get(o.unitId);
      if (!u || u.strength <= 0) continue;
      assaultEvents.push(executeAirAssault(o, u, enemiesBefore, ctx, state.time));
    }
  }
  // 艦砲射撃:このターンに着弾するのは前のターンまでに予約した分(夜は撃たない。要請の時点で弾いているが念のため)
  const activeNaval = night ? [] : state.navalMissions.filter((m) => m.turn === state.turn);
  const laterNaval = state.navalMissions.filter((m) => m.turn > state.turn);
  const navalLeft = { ...state.navalLeft };
  for (const m of activeNaval) navalLeft[m.side] = (navalLeft[m.side] ?? 0) - 1;
  // 空挺部隊:予約した部隊は待機から外す(天候で中止になれば戻す)
  const airborneReady: AirborneReady = structuredClone(state.airborneReady);
  for (const m of scheduled.airMissions.filter((x) => x.kind === "airborneDrop")) {
    airborneReady[m.side] = (airborneReady[m.side] ?? []).filter((id) => id !== m.unitId);
  }
  // 夜間フェイズには砲撃しない(要請の時点で弾いているが、念のため)
  // 観測射撃(このターンに要請し、このターンのうちに着弾する)も加える
  const rawMissions = night ? [] : [...state.fireMissions.filter((m) => m.turn === state.turn), ...scheduled.missions.filter((m) => m.turn === state.turn)];
  const laterMissions = state.fireMissions.filter((m) => m.turn > state.turn);

  // 航空:このターンの天候で飛べなければ中止(出撃枠は使わない)。飛べば出撃枠を使う
  const hqEvents: HqEvent[] = [...assaultEvents];
  const airSortiesLeft: AirSorties = structuredClone(state.airSortiesLeft);
  const airGroups: AirGroups = Object.keys(state.airGroups).length ? structuredClone(state.airGroups) : initialAirGroups(ctx);
  const torpedoes: TorpedoSalvo[] = structuredClone(state.torpedoes ?? []);
  const missiles: MissileSalvo[] = structuredClone(state.missiles ?? []);
  const aams: AamSalvo[] = structuredClone(state.aams ?? []);
  const navalTally: Record<string, NavalTally> = {};
  // 煙幕とスコール:目で見るのをさえぎる雲。刻みごとに煙幕を足し・消して入れ替える
  const smoke = structuredClone(state.smoke ?? []);
  const smokeRule = ctx.rules.naval?.smoke;
  const obscurants: NonNullable<SimContext["obscurants"]> = [];
  const refreshObscurants = () => {
    if (!smokeRule) return;
    obscurants.splice(
      0,
      obscurants.length,
      ...ctx.scenario.squalls.map((q) => ({ pos: { x: q.x, y: q.y }, radiusM: q.radiusM, multiplier: smokeRule.squallVisualMultiplier })),
      ...smoke.map((c) => ({ pos: { x: c.x, y: c.y }, radiusM: smokeRule.radiusM, multiplier: smokeRule.visualMultiplier })),
    );
  };
  if (smokeRule) {
    ctx = { ...ctx, obscurants };
    refreshObscurants();
  }
  /** 戦隊ごとの、前のステップの旗艦(旗艦が沈んだ・離れたときに命令を引き継ぐ) */
  const prevFlags = new Map<string, Unit>();
  const laterAir = state.airMissions.filter((m) => m.turn > state.turn);
  // 暗い時間(darkTurns)も、盤上の航空隊は発進せず、飛んでいれば帰る
  const weatherFlyable = airAllowed(state.weather, ctx);
  const flyable = !night && !isDarkTurn(ctx.scenario, state.turn) && weatherFlyable;
  const rng = Rng.fromState(state.rngState);
  // 弾着観測:このターンに撃つ砲撃を、標定した地点・観測射撃・地図射撃に分ける(docs/research/observed-fire.md)
  const activeMissions = prepareFireMissions(rawMissions, units, state.registrations ?? {}, flyable, ctx, rng);
  const firedMissions = new Set<FireMission>();
  const spendSorties = (side: string, cost: AirPools) => {
    const p = (airSortiesLeft[side] ??= { fighter: 0, attack: 0, transport: 0 });
    p.fighter -= cost.fighter;
    p.attack -= cost.attack;
    p.transport -= cost.transport;
  };
  /** 失った編隊(持ち越す) */
  const loseGroups = (side: string, kind: "fighters" | "attack", n: number) => {
    const g = (airGroups[side] ??= { fighters: 0, attack: 0 });
    g[kind] = Math.max(0, g[kind] - n);
  };
  const due = state.airMissions.filter((x) => x.turn === state.turn);
  const flyingDue: AirMission[] = [];
  for (const m of due) {
    if (!flyable) {
      hqEvents.push({ t: state.time, side: m.side, type: "airAborted", kind: m.kind, target: { ...m.target }, weather: state.weather.current });
      if (m.kind === "airborneDrop") (airborneReady[m.side] ??= []).push(m.unitId!);
      continue;
    }
    spendSorties(m.side, missionCost(m.kind, m.escort));
    flyingDue.push(m);
  }
  // 近接航空支援はこのターンに要請して、このターンに飛ぶ
  const casFlying: CloseAirSupport[] = [];
  for (const c of scheduled.closeSupport) {
    const at = byId.get(c.unitId)!.pos;
    if (!flyable) {
      hqEvents.push({ t: state.time, side: c.side, type: "airAborted", kind: "closeAirSupport", target: { ...at }, weather: state.weather.current });
      continue;
    }
    spendSorties(c.side, missionCost("closeAirSupport", c.escort));
    casFlying.push(c);
  }
  // 1) 空域ごとの戦闘機(制空任務と護衛)。同じ空域に両陣営がいれば空戦になり、双方が編隊を失う。
  //    そのあと、戦闘機がいた空域の制空権が出撃数の比へ動く(このターンの空襲・空輸より先に効く)。
  //    制空権は持ち越さない:どの空域も毎ターン基準の割合(2陣営なら50%)から始まる
  let airControl: AirControl = baseAirControl(ctx);
  const presence: AirPresence = {};
  const addPresence = (at: Vec2, side: string, n: number) => {
    if (n <= 0) return;
    const k = airSectorOf(at, ctx);
    const here = (presence[k] ??= {});
    here[side] = (here[side] ?? 0) + n;
  };
  const escortWeight = ctx.rules.air.escortPresenceWeight;
  for (const m of flyingDue) {
    if (m.kind === "airSuperiority") addPresence(m.target, m.side, 1);
    else addPresence(m.target, m.side, (m.escort ?? 0) * escortWeight);
  }
  for (const c of casFlying) addPresence(byId.get(c.unitId)!.pos, c.side, (c.escort ?? 0) * escortWeight);
  for (const sector of Object.keys(presence).sort()) {
    const losses = dogfightLosses(presence[sector]!, ctx);
    for (const side of Object.keys(losses).sort()) {
      loseGroups(side, "fighters", losses[side]!);
      hqEvents.push({ t: state.time, side, type: "dogfight", sector, lostGroups: losses[side]! });
    }
  }
  airControl = updateAirControl(airControl, presence, ctx);
  for (const sector of Object.keys(presence).sort()) {
    for (const side of Object.keys(presence[sector]!).sort()) {
      if (flyingDue.some((m) => m.side === side && m.kind === "airSuperiority" && airSectorOf(m.target, ctx) === sector)) {
        hqEvents.push({ t: state.time, side, type: "airSuperiority", sector, control: airControl[sector]?.[side] ?? 0 });
      }
    }
  }
  // 迎撃:その空域の制空権が低いほど、護衛が少ないほど、航空任務が迎撃されて失敗する(出撃枠は使う)。迎撃の可能性がなければ乱数を引かない
  const intercepted = (side: string, at: Vec2, escort = 0) => {
    const p = interceptChance(airControlAt(airControl, side, at, ctx), ctx, escort);
    return p > 0 && rng.next() < p;
  };
  /** 対空砲:目標のまわりの敵の対空の力に応じて、攻撃機の編隊を失い、効果が下がる。効果の倍率を返す */
  const underFlak = (side: string, kind: AirMission["kind"] | "closeAirSupport", at: Vec2): number => {
    const pts = flakPoints(side, at, units, ctx);
    if (pts <= 0) return 1;
    const f = flakResult(pts, ctx);
    loseGroups(side, "attack", f.lostGroups);
    hqEvents.push({ t: state.time, side, type: "flak", kind, target: { ...at }, lostGroups: f.lostGroups });
    return f.effect;
  };
  const flakEffect = new Map<AirMission | CloseAirSupport, number>();
  // 2) 空襲・空輸・補給線への攻撃
  const flying: AirMission[] = [];
  for (const m of flyingDue.filter((x) => x.kind === "airStrike" || x.kind === "airDrop" || x.kind === "interdiction")) {
    if (intercepted(m.side, m.target, m.escort ?? 0)) {
      if (m.kind !== "airDrop") loseGroups(m.side, "attack", ctx.rules.air.interceptLossGroups);
      hqEvents.push({ t: state.time, side: m.side, type: "airIntercepted", kind: m.kind, target: { ...m.target } });
      continue;
    }
    if (m.kind !== "airDrop") flakEffect.set(m, underFlak(m.side, m.kind, m.target));
    flying.push(m);
  }
  // 3) 航空偵察:ターン中のどこかの時刻に撮影する(時刻はミッションごとに乱数を1回)
  const reconSteps = ctx.turnSeconds / ctx.stepSeconds;
  const reconFlights: { m: AirMission; step: number }[] = [];
  for (const m of flyingDue.filter((x) => x.kind === "airRecon")) {
    if (intercepted(m.side, m.target)) {
      loseGroups(m.side, "fighters", ctx.rules.air.interceptLossGroups);
      hqEvents.push({ t: state.time, side: m.side, type: "airIntercepted", kind: m.kind, target: { ...m.target } });
      continue;
    }
    reconFlights.push({ m, step: Math.floor(rng.next() * reconSteps) });
  }
  // 補給線への攻撃の効果(道路の輸送力の低下)は、durationHours の間続く
  const interdictions: Interdiction[] = [
    ...state.interdictions.filter((x) => x.until > state.time),
    ...flying.filter((m) => m.kind === "interdiction").map((m) => ({ side: m.side, target: { ...m.target }, until: state.time + ctx.rules.air.interdiction.durationHours * 3600 })),
  ];

  const patrolsLeft = { ...state.patrolsLeft };
  for (const p of scheduled.patrols) patrolsLeft[p.side] = (patrolsLeft[p.side] ?? ctx.rules.patrol.perDay) - 1;
  // 斥候:行って見る時刻と報告が届く時刻を、実際の距離と足の速さで決める。このターンに届かない斥候は次のターン以降に持ち越す
  const patrolDark = night || !!ctx.dark;
  const patrols: PendingPatrol[] = [
    ...(state.patrols ?? []).map((p) => ({ ...p, ...(p.result ? { result: { ...p.result } } : {}) })),
    ...scheduled.patrols.filter((p) => byId.has(p.unitId)).map((p) => planPatrol(p, byId.get(p.unitId)!, state.time, patrolDark, ctx)),
  ];
  if (!ctx.rules.patrol.rangeM) {
    // 前の決まり:そのターンのうちに結果が出る(最後の小ステップまで)
    const last = state.time + (reconSteps - 1) * ctx.stepSeconds + ctx.stepSeconds;
    for (const p of patrols) {
      p.observeAt = Math.min(p.observeAt, last);
      p.reportAt = Math.min(p.reportAt, last);
    }
  }

  // 4) 空挺降下:次のターンの始め(このターンの始め)に、降下地点のまわりに散らばって降りる。展開途中の状態で、少し戦力を失う。
  // 迎撃されたら中止ではなく、大きく散らばり、大きな損害を受けて降りる。悪天候なら中止して待機に戻す
  const ab = ctx.rules.air.airborne;
  /** このターンに降りた空挺部隊(損耗率の分母に、満員時の戦力を足す。降下で失った分は損耗に数える) */
  const landedAirborne: Unit[] = [];
  // 降下地点の近くの敵は、このターンに降りる前の配置で判定する(処理順で、後から降りる側だけ不利にならないように)
  const beforeLanding = units.filter((e) => e.strength > 0).map((e) => ({ side: e.side, pos: { ...e.pos } }));
  for (const m of flyingDue.filter((x) => x.kind === "airborneDrop")) {
    const def = ctx.scenario.airborne.find((a) => a.id === m.unitId)!;
    const wasIntercepted = intercepted(m.side, m.target);
    const scatter = wasIntercepted ? ab.interceptedScatterM : ab.scatterM;
    let pos: Vec2 = { ...m.target };
    for (let i = 0; i < 8; i++) {
      const ang = rng.next() * 2 * Math.PI;
      const d = Math.sqrt(rng.next()) * scatter;
      const p = {
        x: Math.min(ctx.terrain.widthM, Math.max(0, m.target.x + Math.sin(ang) * d)),
        y: Math.min(ctx.terrain.heightM, Math.max(0, m.target.y + Math.cos(ang) * d)),
      };
      if (terrainSpeed(ctx.terrain.terrainAt(p), "foot", ctx) > 0) {
        pos = p;
        break;
      }
    }
    let loss = wasIntercepted ? ab.interceptedLoss : ab.lossMin + (ab.lossMax - ab.lossMin) * rng.next();
    if (beforeLanding.some((e) => e.side !== m.side && distance(e.pos, pos) <= ab.enemyNearM)) loss += ab.enemyNearLoss;
    const u = createUnit({
      id: def.id,
      side: def.side,
      branch: def.branch ?? ctx.toes.toes[def.toe]!.branch,
      toe: def.toe,
      pos,
      facing: 0,
      stance: def.stance ?? ctx.rules.defaultStance,
      formation: "deploying",
    });
    u.strength = Math.max(0.05, 1 - loss);
    units.push(u);
    byId.set(u.id, u);
    landedAirborne.push(u);
    hqEvents.push({ t: state.time, side: m.side, type: "airborneLanded", unitId: u.id, at: { ...pos }, strengthLoss: 1 - u.strength, intercepted: wasIntercepted });
  }
  units.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  // 5) 近接航空支援:このターンのうちに、要請から delayMinutes 後に飛来し、strikeMinutes の間叩く
  const cs = ctx.rules.air.closeSupport;
  const csFrom = Math.round((cs.delayMinutes * 60) / ctx.stepSeconds);
  const csTo = csFrom + Math.max(1, Math.round((cs.strikeMinutes * 60) / ctx.stepSeconds));
  const closeSupport: CloseAirSupport[] = [];
  for (const c of casFlying) {
    const at = byId.get(c.unitId)!.pos;
    if (intercepted(c.side, at, c.escort ?? 0)) {
      loseGroups(c.side, "attack", ctx.rules.air.interceptLossGroups);
      hqEvents.push({ t: state.time, side: c.side, type: "airIntercepted", kind: "closeAirSupport", target: { ...at } });
      continue;
    }
    flakEffect.set(c, underFlak(c.side, "closeAirSupport", at));
    closeSupport.push(c);
  }
  const intel = cloneIntel(state.intel);
  // 航空司令部:ターンの始めに、昼の始めなら要請の枠を戻し、このターンの予約を飛ばす。それから要請を受ける
  let airOps: AirOpsState | undefined = state.airOps ? structuredClone(state.airOps) : undefined;
  const airRequestEvents: AirRequestEvent[] = [];
  if (airOps && state.turnElapsedSec === undefined) airOps = airTurnStart(airOps, state, ctx, airRequestEvents);
  const airOpsResult = airOps
    ? applyAirOpsCommands(airOps, hqCommands, { units, weather: state.weather }, { turn: state.turn, turnStartSec: state.time - (state.turnElapsedSec ?? 0), timeSec: state.time }, ctx, spend)
    : { rejected: [], requests: [] };
  const rejectedAirOps = airOpsResult.rejected;
  airRequestEvents.push(...airOpsResult.requests);
  for (const e of airRequestEvents) hqEvents.push({ t: state.time, side: e.side, type: "airRequest", force: e.force, request: e.request });
  // 夜襲する部隊:夜間フェイズの始めに、戦闘移動で動こうとしている部隊。夜のあいだ夜襲を続ける
  const nightFire = night
    ? { attackers: new Set(units.filter((u) => ctx.nightActors!.has(u.id) && u.moveMode === "combat" && !u.routed).map((u) => u.id)) }
    : undefined;
  // 空襲の時間帯(ミッションごとに乱数を1回)
  const strikes = flying.filter((m) => m.kind === "airStrike" || m.kind === "interdiction").map((m) => ({ m, window: strikeWindow(ctx, m.side, rng) }));

  const events: TurnEvent[] = [...teamEvents];
  events.push(...launchEvents(airBefore, units, state.time));
  const airGroupEvents = (e: AirEvent) => events.push(e);
  const tracks: Record<string, TrackPoint[]> = {};
  const flightTracks: Record<string, FlightTrack> = {};
  const shots: Shot[] = [];
  const impacts: Impact[] = [];
  // 戦況まとめ:撃ち合いの組ごと・砲撃や空襲の1回ごとに、与えた損害を足し上げる
  const engagementTally = new Map<string, { e: Engagement; byAspect: Record<string, number>; factors: Map<string, { label: string; sum: number; weight: number }>; weight: number }>();
  const strikeTally = new Map<string, { r: StrikeReport; hits: Map<string, { strength: number; morale: number }> }>();
  // 部隊ごとの戦果:小ステップごとに、撃った部隊の手がかり(撃ち合い・砲撃の損害、艦砲の着弾、魚雷の命中、航空攻撃)を集め、
  // 減った戦力をその部隊へ割り振る。撃った部隊のいない損害(火災・浸水・潰走・投降)は最後に撃った部隊に数える
  const ledger: Record<string, CombatCredit> = structuredClone(state.ledger ?? {});
  const lastHitBy: Record<string, Record<string, number>> = structuredClone(state.lastHitBy ?? {});
  let stepHints: { a: string; t: string; w: number }[] = [];
  const sideOfId = new Map(units.map((u) => [u.id, u.side]));
  const creditLosses = (before: ReadonlyMap<string, number>, shotsFrom: number, eventsFrom: number) => {
    for (const sh of shots.slice(shotsFrom)) if (sh.hits !== undefined) stepHints.push({ a: sh.attackerId, t: sh.targetId, w: Math.max(0.1, sh.hits) });
    for (const e of events.slice(eventsFrom)) {
      if (e.type === "torpedoHit") stepHints.push({ a: e.by, t: e.unitId, w: 5 * e.hits });
      else if (e.type === "airStrikeBegan") stepHints.push({ a: e.unitId, t: e.targetId, w: 1 });
    }
    const fresh = new Map<string, Record<string, number>>();
    for (const h of stepHints) {
      const sa = sideOfId.get(h.a) ?? byId.get(h.a)?.side;
      const st = sideOfId.get(h.t) ?? byId.get(h.t)?.side;
      if (!sa || !st || sa === st || h.w <= 0) continue;
      const m = fresh.get(h.t) ?? {};
      m[h.a] = (m[h.a] ?? 0) + h.w;
      fresh.set(h.t, m);
    }
    stepHints = [];
    for (const [t, m] of fresh) lastHitBy[t] = m;
    for (const [id, was] of before) {
      const u = byId.get(id);
      if (!u) continue;
      const now = Math.max(0, u.strength);
      const loss = was - now;
      if (loss <= 1e-9) continue;
      const by = lastHitBy[id];
      if (!by) continue;
      const total = Object.values(by).reduce((a, b) => a + b, 0);
      if (total <= 0) continue;
      const hp = toeHitPoints(ctx.toes.toes[u.toe]!);
      for (const [a, w] of Object.entries(by)) {
        const c = (ledger[a] ??= { side: sideOfId.get(a) ?? byId.get(a)?.side ?? "", dealt: 0, kills: 0 });
        c.dealt += (loss * hp * w) / total;
      }
      if (was > 0 && now <= 0) {
        const top = Object.entries(by).sort((p, q) => q[1] - p[1] || (p[0] < q[0] ? -1 : 1))[0]![0];
        ledger[top]!.kills++;
        delete lastHitBy[id];
      }
    }
  };
  /** 射撃の結果ごとの出どころ(砲撃・空襲など。直接射撃は持たない) */
  const sourceOf = new Map<FireResult, Omit<StrikeReport, "hits"> & { key: string }>();
  const airEffectFactors = (side: string, at: Vec2, flak: number): Factor[] => {
    const control = airControlAt(airControl, side, at, ctx);
    const out: Factor[] = [];
    const e = airEffect(control, ctx);
    if (e !== 1) out.push({ id: "airControl", label: `制空権 ${Math.round(control * 100)}%`, value: e });
    if (flak !== 1) out.push({ id: "flak", label: "対空砲", value: flak });
    return out;
  };
  /** 砲撃・空襲が撃たれたことを記録する(何にも当たらなかったときも「効果なし」として見せるため) */
  const noteStrike = (src: Omit<StrikeReport, "hits"> & { key: string }) => {
    if (strikeTally.has(src.key)) return;
    const { key, ...report } = src;
    strikeTally.set(key, { r: { ...report, hits: [] }, hits: new Map() });
  };
  /** 適用した損害を、出どころ(撃ち合いの組・砲撃や空襲の1回)ごとに分けて足す */
  const tally = (results: readonly FireResult[], hits: ReadonlyMap<string, GaugeChange>) => {
    const total = new Map<string, number>();
    for (const r of results) total.set(r.targetId, (total.get(r.targetId) ?? 0) + r.damage);
    for (const r of results) {
      const ch = hits.get(r.targetId);
      const sum = total.get(r.targetId) ?? 0;
      if (!ch || sum <= 0 || r.damage <= 0) continue;
      const share = r.damage / sum;
      const strength = -ch.strength * share;
      const morale = -ch.morale * share;
      const src = sourceOf.get(r);
      const atk = src ? src.unitId : r.attackerId;
      if (atk && strength > 0) stepHints.push({ a: atk, t: r.targetId, w: strength });
      if (src) {
        const { key, ...report } = src;
        const t = strikeTally.get(key) ?? { r: { ...report, hits: [] }, hits: new Map() };
        const h = t.hits.get(r.targetId) ?? { strength: 0, morale: 0 };
        h.strength += strength;
        h.morale += morale;
        t.hits.set(r.targetId, h);
        strikeTally.set(key, t);
        continue;
      }
      if (r.aspect === "indirect") continue;
      const key = `${r.attackerId}>${r.targetId}`;
      const t = engagementTally.get(key) ?? {
        e: { attackerId: r.attackerId, targetId: r.targetId, strength: 0, morale: 0, aspect: r.aspect, situational: [] },
        byAspect: {} as Record<string, number>,
        factors: new Map(),
        weight: 0,
      };
      t.e.strength += strength;
      t.e.morale += morale;
      t.byAspect[r.aspect] = (t.byAspect[r.aspect] ?? 0) + r.damage;
      t.weight += r.damage;
      for (const f of r.situational ?? []) {
        const a = t.factors.get(f.id) ?? { label: f.label, sum: 0, weight: 0 };
        a.sum += f.value * r.damage;
        a.weight += r.damage;
        t.factors.set(f.id, a);
      }
      engagementTally.set(key, t);
    }
  };
  /** 着弾が見えた陣営:要請した陣営と、基本視程以内に部隊がいた陣営 */
  const impactSeenBy = (side: string, at: Vec2) => {
    const sides = new Set([side]);
    for (const u of units) if (u.strength > 0 && distance(u.pos, at) <= ctx.rules.detection.baseRangeM) sides.add(u.side);
    return [...sides].sort();
  };
  const startedDeployed = new Map(units.map((u) => [u.id, u.formation === "deployed"]));
  const moved = new Set<string>();
  /** 障害物(越えると地雷を踏み・止まる。知った陣営を書き足すので写しを持つ) */
  const obstacles = (state.obstacles ?? []).map(cloneObstacle);
  /** 追撃で最後に経路を引いた行き先(部隊ID → 行き先)。行き先が PURSUIT_REPLAN_M 以上ずれたら引き直す */
  const pursuitPlanned = new Map<string, Vec2>();
  /** このターンに並行移動・小さな向きの直しだけをした部隊(陣地は失わないが、このターンは築き進めない) */
  const shifted = new Set<string>();
  let movedThisStep = new Set<string>();
  const outOfFuelReported = new Set<string>();
  /** このターンに撃った部隊(撃たずにターンを終えた部隊は、露呈が解ける) */
  const firedThisTurn = new Set<string>();
  /** このターンに撃たれた部隊(次のターンの砲撃の要請を止める) */
  const hitThisTurn = new Set<string>();
  /** このターンに直接射撃で撃たれた部隊(条件付き命令の「撃たれたら」。砲撃・空襲は hitThisTurn) */
  const shotAtThisTurn = new Set<string>();
  /** このターンに砲撃(砲兵の間接射撃・艦砲射撃)で損害を受けた部隊(続けての砲撃 combat.repeatedBombardment) */
  const shelledThisTurn = new Set<string>();
  // このターンに肉薄した部隊(1ターンに1回)
  const assaultDone = new Set<string>();
  /** このターンに砲撃を撃ち始めた砲兵(標定の判定は1回の砲撃につき1度) */
  const batteryOpened = new Set<string>();
  /** 撃ち合いの組ごとの、このターンに撃ち始めた時刻(先手の時間の判定) */
  const firstShotAt = new Map<string, number>();
  /** 伏撃で隠れた状態から撃ち始めた時刻 */
  const openingSince = new Map<string, number>();
  const blockedReported = new Set<string>();
  /** ターンの始めの位置(逃げ場を失った潰走の判定に使う) */
  const startPos = new Map(units.map((u) => [u.id, { ...u.pos }]));
  /** 突破した部隊 → 突破された相手。そのターンの残りは、その相手への与ダメージが上がる */
  const breached = new Map<string, Set<string>>();
  const breachShock = new Map<string, number>();
  /** 故障・擱座で失った戦力の割合(ターンの終わりに出来事にまとめる) */
  const brokenDown = new Map<string, number>();
  /** ステップ開始時点の阻止圏 */
  let zones: HoldingZone[] = [];
  // ターンの始めの時刻(可変長のターンで途中から続けるときは、もう解いた分を引く)
  const t0 = state.time - (state.turnElapsedSec ?? 0);
  /** 夜間フェイズで、移動と夜襲を行える時間内か(昼は常に true) */
  const activeAt = (tEnd: number) => !night || tEnd - t0 <= ctx.rules.night.activeHours * 3600;

  /** 正面の変換の出来事の時刻(今解いているステップの終わり) */
  let tChangeFront = t0;
  const setFormation = (u: Unit, to: Unit["formation"], t: number) => {
    if (u.formation === to) return;
    events.push({ t, unitId: u.id, type: "formationChanged", from: u.formation, to });
    u.formation = to;
    u.deployProgressSec = 0;
  };
  const setEntrenchment = (u: Unit, to: number, t: number) => {
    if (u.entrenchment === to) return;
    events.push({ t, unitId: u.id, type: "entrenchmentChanged", from: u.entrenchment, to });
    u.entrenchment = to;
  };
  const detections: TurnResult["detections"] = {};
  const record = (u: Unit, t: number) => {
    (tracks[u.id] ??= []).push({ t, x: u.pos.x, y: u.pos.y, facing: u.facing });
  };
  const detect = (t: number) => {
    const levels = updateIntel(intel, units, t, ctx, rng);
    for (const [side, byTarget] of Object.entries(levels)) {
      const d = (detections[side] ??= {});
      for (const [targetId, level] of Object.entries(byTarget)) (d[targetId] ??= []).push(level);
    }
    return levels;
  };

  /** 探知の結果に反応する:条件付き命令 → 接敵による展開 */
  const react = (t: number, levels: Record<string, Record<string, DetectionLevel>>) => {
    // 戦隊の反応(敵の艦を見たら交戦・退避・雷撃、損害で退避)
    if (seaMotion && !night) for (const x of seaReactions(squadrons, byId, levels, intel, ctx)) events.push({ t, unitId: x.lead, type: "seaReaction", when: x.reaction.when.type, then: x.reaction.then });
    if (seaMotion) for (const e of stepTaskForces(taskForces, squadrons, byId, levels, t, turnDark, ctx)) events.push({ t, ...e });
    for (const u of units) {
      const enemies = units.filter((e) => e.side !== u.side);
      const sideLevels = levels[u.side] ?? {};
      // 航空隊の反応(敵機が来たら迎撃・敵空母を見つけたら攻撃)。分けて出した隊は盤に加える
      if (isAirGroup(u, ctx)) {
        const fired = u.conditional && !night ? tryAirReaction(u, byId, intel, sideLevels, ctx) : null;
        if (fired) {
          events.push({ t, unitId: u.id, type: "conditionalTriggered", condition: fired });
          for (const x of byId.values()) if (!units.includes(x)) units.push(x);
        }
        continue;
      }

      let triggered = false;
      // 条件付き命令は夜は発動しない(夜に動くのは夜間行動命令を出した部隊だけ)。翌朝まで保留する
      if (u.conditional && !u.routed && !night && conditionMet(u, u.conditional.when, enemies, sideLevels)) {
        events.push({ t, unitId: u.id, type: "conditionalTriggered", condition: u.conditional.when.type });
        const { counterattack, ...then } = u.conditional.then;
        applyOrderBody(u, counterattack ? counterattackBody(u, u.conditional.when, enemies, sideLevels, then) : then, ctx);
        u.conditional = null;
        triggered = true;
      }

      // 航空隊との接触は数えない(頭上を飛ぶ航空隊で、縦隊が止まって展開することはない)
      const inContact = enemies
        .filter((e) => !isAirGroup(e, ctx) && !isAirGroup(u, ctx) && unitDistance(u, e, ctx) <= ctx.rules.contactRangeM && detectionLevel(u, e, ctx) > 0)
        .map((e) => e.id);
      const isNew = inContact.some((id) => !u.inContactWith.includes(id));
      u.inContactWith = inContact;
      if (!isNew) continue;
      events.push({ t, unitId: u.id, type: "contact" });
      // 偶発的な接敵:縦隊は停止して展開を始める。
      // 同じ瞬間に条件付き命令が発動していれば、プレイヤーの指示を優先する
      // 浸透移動中(夜の行軍)は止まらない
      if (!triggered && !u.routed && u.formation === "column" && !isInfiltrating(u, ctx)) {
        u.route = [];
        u.deployAfterStop = false;
        setFormation(u, "deploying", t);
      }
    }
  };

  for (const u of units) record(u, t0);
  refreshSubContacts(units, t0);
  react(t0, detect(t0));

  /** 直接射撃。全員がステップ時点の状態で同時に撃ち、まとめて適用する */
  /** 海戦の新しい砲戦・損害(戦隊の命令と naval.damage のあるとき) */
  const seaCombat = seaMotion && !!ctx.rules.naval?.damage && !!ctx.rules.naval?.fireControl;
  /** このステップの、動く前の艦の向き(変針の大きさを射撃の解に効かせる) */
  let stepFacing = new Map<string, number>();
  const seaSquadron = (u: Unit) => {
    const id = squadronOfShip(squadrons, u.id);
    return id ? squadrons[id] : undefined;
  };
  const fire = (t: number) => {
    // 夜は、活動時間を過ぎたら夜襲も終わる(夜襲以外は夜は撃ち合わない)
    const fireRule = nightFire && !activeAt(t) ? { attackers: new Set<string>() } : nightFire;
    // 伏撃の初撃:隠れた状態から撃ち始めてから一定時間は火力が上がる
    const opening = (a: Unit) => {
      const st = stanceOf(a, ctx.rules);
      if (st.openingFireMultiplier === 1 || a.ambushBrokenSec) return 1;
      const since = openingSince.get(a.id);
      if (since === undefined) return a.revealed ? 1 : st.openingFireMultiplier;
      return t - since < st.openingFireMinutes * 60 ? st.openingFireMultiplier : 1;
    };
    // 敵陣に入り込んでいる部隊:このターンに突破し、今も敵の阻止圏(展開済み・潰走していない敵)の中にいる
    const R = ctx.rules.breakthrough.zoneRadiusM;
    const exposed = new Set(
      ctx.rules.breakthrough.penetratorExposed
        ? [...breached.keys()].filter((id) => {
            const u = byId.get(id)!;
            return units.some((e) => e.side !== u.side && e.strength > 0 && !e.routed && e.formation === "deployed" && distanceToFront(frontOf(e, ctx), u.pos) < R);
          })
        : [],
    );
    // 先手の時間:組ごとに、このターンに撃ち始めた時刻を覚えておく
    const sw = ctx.rules.combat.surprise;
    const surpriseOpen = (a: Unit, target: Unit) => {
      const since = firstShotAt.get(`${a.id}>${target.id}`);
      return since === undefined || (sw !== undefined && t - since < sw.durationMinutes * 60);
    };
    // 艦が電探で追っている敵の艦を見分けていく(見分けるまで撃たない)
    updateIdentification(units, ctx, ctx.stepSeconds / 60);
    // 戦闘配置についていない艦は、敵を見つけてから配置につく
    updateBattleStations(units, ctx, ctx.stepSeconds / 60);
    // 探照灯で照らす(暗いとき)
    updateIllumination(units, ctx);
    const results = computeFire(units, ctx, rng, movedThisStep, fireRule, exposed, opening, moved, surpriseOpen, (a, _t, rangeM, shotsN, hitsN) => {
      const tl = (navalTally[a.side] ??= emptyNavalTally());
      tl.shells += shotsN;
      tl.shellHits += hitsN;
      const band = String([...TALLY_BANDS_KM].reverse().find((k) => rangeM >= k * 1000) ?? 0);
      const b = (tl.bands[band] ??= { shells: 0, hits: 0 });
      b.shells += shotsN;
      b.hits += hitsN;
    }, (a) => volleyStateAt(a, t, ctx));
    // 斉射で撃った部隊は装填が乱れる(撃たずに待てば、また最初の斉射になる)
    const volleyed = new Set(results.filter((r) => r.volley).map((r) => r.attackerId));
    for (const id of volleyed) markVolley(byId.get(id)!, t, ctx);
    // 黒色火薬の硝煙:晴らしてから、この刻みに撃った部隊の煙をたす
    updateSmoke(units, new Set(results.map((r) => r.attackerId)), ctx);
    // 海戦の砲戦(艦どうし):砲の群れごとの目標と射撃の解、1発ごとの当たった場所
    const seaFirers = new Set<string>();
    if (seaCombat) {
      const sea = seaGunnery({ units, byId, squadrons, ctx, rng, t, facingBefore: stepFacing });
      const pairs = new Map<string, { a: string; t: string; d: number; hits: number }>();
      for (const sh of sea.shots) {
        const tl = (navalTally[byId.get(sh.attackerId)!.side] ??= emptyNavalTally());
        tl.shells += sh.shells;
        tl.shellHits += sh.hits;
        const band = String([...TALLY_BANDS_KM].reverse().find((k) => sh.rangeM >= k * 1000) ?? 0);
        const b = (tl.bands[band] ??= { shells: 0, hits: 0 });
        b.shells += sh.shells;
        b.hits += sh.hits;
        const key = `${sh.attackerId}>${sh.targetId}`;
        pairs.set(key, { a: sh.attackerId, t: sh.targetId, d: sh.rangeM, hits: (pairs.get(key)?.hits ?? 0) + sh.hits });
        seaFirers.add(sh.attackerId);
      }
      for (const { a, t: tid, hits } of pairs.values()) {
        const target = byId.get(tid)!;
        events.push({ t, unitId: a, type: "fired", at: { ...target.pos } });
        shots.push({ t, attackerId: a, targetId: tid, hits: Math.round(hits) });
        hitThisTurn.add(tid);
      }
      // 撃たれた時刻(夜の戦列離脱の遅れ・AI の夜の撃ち方が使う)。艦砲の命中も陸の射撃と同じに数える
      for (const h of sea.hits) {
        const hu = byId.get(h.targetId);
        if (hu && hu.firstHitSec === undefined) hu.firstHitSec = t;
      }
      for (const h of sea.hits) for (const e of h.events) if (e.kind !== "fire") events.push({ t, unitId: h.targetId, type: "shipDamage", kind: e.kind, ...(e.kind === "mountLost" ? { weapon: e.weapon } : {}), by: h.attackerId });
    }
    // 次発装填は撃ち合っていない間にしか進まない(naval.torpedoes.reloadWhenQuiet):この刻みに撃った・撃たれた艦は装填が遅れる
    if (ctx.rules.naval?.torpedoes?.reloadWhenQuiet) {
      const engaged = new Set([...results.flatMap((r) => [r.attackerId, r.targetId]), ...seaFirers]);
      const quietM = ctx.rules.naval.torpedoes.reloadQuietRangeM;
      const enemyNear = (u: Unit) =>
        quietM !== undefined && units.some((e) => e.side !== u.side && e.strength > 0 && isNaval(e, ctx) && distance(u.pos, e.pos) <= quietM && detectionLevel(u, e, ctx) > 0);
      for (const u of units) if (u.torpedoLoad && u.torpedoLoad.salvosLeft > 0 && u.torpedoLoad.readyAt > t && (engaged.has(u.id) || enemyNear(u))) u.torpedoLoad.readyAt += ctx.stepSeconds;
    }
    // 走る魚雷:撃てる艦は撃ち、走っている斉射を進めて、前を通った敵の艦に当てる
    const launch = launchTorpedoes(
      units,
      t,
      ctx,
      seaCombat
        ? {
            mode: (a) => seaSquadron(a)?.torpedoes ?? "free",
            turnAway: (a, heading) => {
              const sq = seaSquadron(a);
              // 戦隊で最初に撃った艦の反転だけを効かせる(後から撃った艦で向きを決め直さない)
              if (!sq || sq.regroup) return;
              delete sq.toward;
              delete sq.route;
              delete sq.follow;
              delete sq.engage;
              sq.course = heading;
              sq.turnMode = "together";
              sq.inLine = false;
              sq.torpedoes = "hold";
              // 反転は turnAwayM だけ。離れたら戦速に落とし、単縦陣に組み直す(全速で地図の端まで走り続けない)
              const away = seaPoint(a.pos, heading, ctx.rules.naval?.torpedoes?.turnAwayM ?? 5000, ctx);
              if (away) sq.toward = away;
              sq.regroup = true;
            },
            bringToBear: (a, heading) => {
              const sq = seaSquadron(a);
              if (!sq) return;
              delete sq.toward;
              delete sq.route;
              delete sq.follow;
              sq.course = heading;
            },
            tubesLeft: (a, weapon) => gunsLeft(a, ctx.toes.toes[a.toe]!, weapon),
          }
        : undefined,
    );
    torpedoes.push(...launch.salvos);
    for (const l of launch.launched) {
      events.push({ t, unitId: l.unitId, type: "torpedoLaunched", count: l.count, at: { ...l.aim } });
      // 潜水艦は雷跡と発射の位置から、敵に位置を知られる
      const lu = byId.get(l.unitId)!;
      if (lu.sub) revealSubmarine(lu, sidesOf(units).filter((x) => x !== lu.side), t, ctx);
      (navalTally[byId.get(l.unitId)!.side] ??= emptyNavalTally()).torpedoes += l.count;
    }
    for (const sp of spotTorpedoes(torpedoes, units, t, ctx)) events.push({ t, unitId: sp.unitId, type: "torpedoEvaded" });
    const evadeK = Object.values(ctx.rules.stances).find((st) => st.naval?.spoilsRanging)?.naval?.torpedoHitMultiplier ?? 1;
    for (const h of advanceTorpedoes(torpedoes, units, ctx, rng, seaCombat ? (u) => (seaSquadron(u)?.evade ? evadeK : 1) : undefined)) {
      const tg = byId.get(h.targetId)!;
      const g = ctx.rules.naval?.gunnery;
      events.push({ t, unitId: h.targetId, type: "torpedoHit", by: h.salvo.launchedBy, hits: h.hits });
      (navalTally[h.salvo.side] ??= emptyNavalTally()).torpedoHits += h.hits;
      if (seaCombat) {
        const w = ctx.weapons.weapons[h.salvo.weapon]!;
        const out = applyTorpedo(tg, w.torpedoRun?.warheadKg ?? 200, h.hits, seaSideOf(tg.pos, tg.facing, h.salvo.pos) > 0, t, ctx, rng);
        for (const e of out.events) events.push({ t, unitId: tg.id, type: "shipDamage", kind: e.kind, by: h.salvo.launchedBy });
        hitThisTurn.add(tg.id);
        if (tg.firstHitSec === undefined) tg.firstHitSec = t;
        continue;
      }
      results.push({
        attackerId: h.salvo.launchedBy,
        targetId: h.targetId,
        aspect: "flank",
        damage: h.result.hp / toeHitPoints(ctx.toes.toes[tg.toe]!) / ctx.rules.combat.gaugeWeights.strength,
        moraleMultiplier: g?.moraleMultiplier ?? 1,
        suppressionMultiplier: g?.suppressionMultiplier ?? 1,
        shipHits: h.result,
      });
    }
    // 対艦誘導弾(CW6):撃てる艦は撃ち、飛んでいる誘導弾を進めて、撃ち落とし・チャフ・命中を決める。損害は naval.damage のあるときだけ
    if (ctx.rules.naval?.missiles) {
      const ml = launchMissiles(units, missiles, t, ctx, (a) => seaSquadron(a)?.missiles ?? "free");
      const al = launchAirMissiles(units, t, ctx, (g) => airMissiles(g, ctx));
      missiles.push(...ml.salvos, ...al.salvos);
      for (const l of [...ml.launched, ...al.launched]) events.push({ t, unitId: l.unitId, type: "missileLaunched", count: l.count, at: { ...l.aim } });
      const mo = advanceMissiles(missiles, units, ctx, rng);
      for (const x of mo.intercepted) events.push({ t, unitId: x.defenderId, type: "missileIntercepted", count: x.count, layer: x.layer, at: { ...x.salvo.pos } });
      for (const x of mo.decoyed) events.push({ t, unitId: x.targetId, type: "missileDecoyed", count: x.count });
      const mr = ctx.rules.naval.missiles;
      const fireStep = ctx.rules.naval.damage?.fire.step ?? 0;
      for (const h of mo.hits) {
        const tg = byId.get(h.targetId)!;
        events.push({ t, unitId: h.targetId, type: "missileHit", by: h.salvo.launchedBy, hits: h.hits });
        if (!ctx.rules.naval.damage) continue;
        const m = ctx.weapons.weapons[h.salvo.weapon]!.missile!;
        for (let i = 0; i < h.hits; i++) {
          const out = applyShell(tg, { weapon: h.salvo.weapon, shellKg: m.warheadKg * mr.warheadKgMultiplier, beltPenMm: m.penMm, deckPenMm: m.penMm, he: false, deckShare: m.seaSkimming ? mr.deckShare : Math.min(1, mr.deckShare * 2), starboard: seaSideOf(tg.pos, tg.facing, h.salvo.pos) > 0, t }, ctx, rng);
          for (const e of out.events) events.push({ t, unitId: tg.id, type: "shipDamage", kind: e.kind, ...(e.kind === "mountLost" ? { weapon: e.weapon } : {}), by: h.salvo.launchedBy });
          // 残った燃料が燃える
          if (rng.next() < mr.fireChance) {
            const hull = hullOf(tg);
            hull.fire = Math.min(1, hull.fire + fireStep);
            events.push({ t, unitId: tg.id, type: "shipDamage", kind: "fire", by: h.salvo.launchedBy });
          }
        }
        hitThisTurn.add(tg.id);
        if (tg.firstHitSec === undefined) tg.firstHitSec = t;
      }
    }
    for (const r of results) if (!firstShotAt.has(`${r.attackerId}>${r.targetId}`)) firstShotAt.set(`${r.attackerId}>${r.targetId}`, t - ctx.stepSeconds);
    // 弾薬は、撃った部隊ごとに射程内の目標から消費量を出す(撃つ前の状態で判定)
    const firers = new Set([...results.map((r) => r.attackerId), ...seaFirers]);
    // 魚雷:このステップに魚雷を撃った戦隊は、撃てる時間を使う
    for (const id of new Set(results.filter((r) => r.torpedo).map((r) => r.attackerId))) {
      const u = byId.get(id);
      if (!u) continue;
      u.torpedoSecUsed = (u.torpedoSecUsed ?? 0) + ctx.stepSeconds;
    }
    // 伏撃の初撃:隠れたまま撃った部隊に、それを見つけていなかった陸の部隊が撃たれると混乱する(combat.ambush)
    springAmbushes(results, byId, t, ctx, events);
    // 強襲の姿勢の敵と撃ち合った伏撃の部隊は、伏撃が崩される(combat.ambush.broken)
    breakAmbushes(results, byId, t, ctx, events);
    noteAmbushTeamFire(results, byId, t);
    // 撃った部隊は位置が露呈する(伏撃の見つかりにくさが消える)。初撃の時刻を覚えておく
    for (const id of firers) {
      // 前のターンに撃った魚雷の斉射は、撃った艦が沈んだ後も走る(当たりの撃ち手はもういない)
      const u = byId.get(id);
      if (!u) continue;
      firedThisTurn.add(id);
      if (!u.revealed && stanceOf(u, ctx.rules).revealOnFire) openingSince.set(id, t);
      u.revealed = true;
    }
    // 撃たれた伏撃の部隊は見つかっている:撃ち始める距離を待たずに撃ち返す(初撃の上乗せはない)
    for (const r of results) {
      shotAtThisTurn.add(r.targetId);
      const tu = byId.get(r.targetId);
      if (tu && !tu.revealed && stanceOf(tu, ctx.rules).holdFireBeyondM !== undefined) {
        tu.revealed = true;
        firedThisTurn.add(tu.id);
      }
    }
    for (const u of units) {
      if (firers.has(u.id)) consumeAmmo(u, targetsInRange(u, units, ctx, fireRule), movedThisStep.has(u.id), ctx);
    }
    for (const r of results) {
      const target = byId.get(r.targetId)!;
      events.push({ t, unitId: r.attackerId, type: "fired", at: { ...target.pos } });
      // 黒色火薬の時代(combat.volley)は、再生で撃ち方を描き分ける:最初の斉射・そろった斉射・ばらばらの射撃・大砲。帯の幅と向きも渡す
      const style = ctx.rules.combat.volley ? (r.fireStyle ?? (ctx.branches.branches[byId.get(r.attackerId)!.branch]?.symbol === "artillery" ? "gun" : "atWill")) : undefined;
      const shooter = byId.get(r.attackerId)!;
      shots.push({ t, attackerId: r.attackerId, targetId: r.targetId, ...(style ? { style, widthM: Math.round(frontageOf(shooter, ctx)), facing: Math.round(shooter.facing) } : {}) });
    }
    // 間接射撃(予約済みの砲撃)。着弾範囲内は敵味方を問わない
    // 対砲兵戦:このターンに撃たれた砲兵は、残りの砲撃をやめる
    const firing = ctx.rules.combat.counterBattery?.blockWhenUnderFire ? activeMissions.filter((m) => !hitThisTurn.has(m.unitId)) : activeMissions;
    const indirect = computeIndirectFire(firing, units, byId, ctx, rng, movedThisStep, (t - t0) / 60 - ctx.stepSeconds / 60);
    const artSource = (m: FireMission) => {
      const k = indirect.massing.get(m);
      // 弾着観測の分け方(地図射撃は効き目の倍率つき)
      const ob = m.observation ? [{ id: m.observation, label: OBSERVATION_LABELS[m.observation], value: m.observation === "unobserved" ? ctx.rules.combat.observation!.unobservedEffect : 1 }] : [];
      return { key: `art:${m.unitId}:${m.turn}`, side: m.side, kind: "artillery" as const, target: { ...(m.aim ?? m.target) }, unitId: m.unitId, effect: [...(k ? [{ id: "massed", label: "集中射撃(撃ち始め)", value: k }] : []), ...ob] };
    };
    for (const m of indirect.fired) {
      noteStrike(artSource(m));
      firedMissions.add(m);
    }
    for (const r of indirect.results) {
      if (r.damage > 0) shelledThisTurn.add(r.targetId);
      const m = indirect.fired.find((x) => x.unitId === r.attackerId);
      if (m) sourceOf.set(r, artSource(m));
    }
    // 対砲兵戦:砲撃を撃ち始めた砲兵は、ある確率で敵に位置を標定される(兵種つきで敵の地図に残る)
    const cb = ctx.rules.combat.counterBattery;
    for (const m of indirect.fired) {
      if (!cb || batteryOpened.has(m.unitId)) continue;
      batteryOpened.add(m.unitId);
      if (rng.next() >= cb.revealChance) continue;
      const a = byId.get(m.unitId)!;
      for (const side of sidesOf(units)) {
        if (side === a.side) continue;
        recordSighting(intel, side, a, t);
        hqEvents.push({ t, side, type: "batteryLocated", at: { ...a.pos } });
      }
    }
    for (const m of indirect.fired) {
      events.push({ t, unitId: m.unitId, type: "fired", at: { ...(m.aim ?? m.target) } });
      const radiusM = ctx.rules.combat.indirectImpactRadiusM;
      const aim = m.aim ?? m.target;
      impacts.push({ t, side: m.side, kind: "artillery", x: aim.x, y: aim.y, radiusM, seenBy: impactSeenBy(m.side, aim) });
    }
    // 空襲:時間帯に入っているものだけ
    const stepIndex = Math.round((t - t0) / ctx.stepSeconds) - 1;
    const air = strikes
      .filter((s) => stepIndex >= s.window.from && stepIndex < s.window.to)
      .flatMap((s) => {
        const interdict = s.m.kind === "interdiction";
        if (stepIndex === s.window.from) hqEvents.push({ t, side: s.m.side, type: interdict ? "interdiction" : "airStrike", target: { ...s.m.target } });
        const tg = s.m.target;
        const radiusM = interdict ? ctx.rules.air.interdiction.radiusM : ctx.rules.air.strikeRadiusM;
        impacts.push({ t, side: s.m.side, kind: "air", x: tg.x, y: tg.y, radiusM, seenBy: impactSeenBy(s.m.side, tg) });
        const effect = airEffect(airControlAt(airControl, s.m.side, tg, ctx), ctx) * (flakEffect.get(s.m) ?? 1);
        // 補給線への攻撃は、範囲を行軍している敵の縦隊だけを叩く
        const res = computeAirStrike(s.m, units, ctx, rng, effect, interdict ? { radiusM, only: (u) => u.side !== s.m.side && u.formation === "column" } : {});
        const src = { key: `air:${strikes.indexOf(s)}`, side: s.m.side, kind: s.m.kind as "airStrike" | "interdiction", target: { ...tg }, effect: airEffectFactors(s.m.side, tg, flakEffect.get(s.m) ?? 1) };
        noteStrike(src);
        for (const r of res) sourceOf.set(r, src);
        return res;
      });
    // 艦砲射撃:1ターンかけて着弾する(砲撃と同じ)
    for (const m of activeNaval) {
      if (stepIndex === 0) hqEvents.push({ t, side: m.side, type: "navalGunfire", target: { ...m.target } });
      impacts.push({ t, side: m.side, kind: "artillery", x: m.target.x, y: m.target.y, radiusM: ctx.rules.combat.indirectImpactRadiusM, seenBy: impactSeenBy(m.side, m.target) });
      const res = computeNavalGunfire(m, units, ctx, rng);
      const src = { key: `naval:${activeNaval.indexOf(m)}`, side: m.side, kind: "naval" as const, target: { ...m.target }, effect: [] };
      noteStrike(src);
      for (const r of res) {
        sourceOf.set(r, src);
        if (r.damage > 0) shelledThisTurn.add(r.targetId);
      }
      air.push(...res);
    }
    // 近接航空支援:飛来している間、支援する味方の近くの、見えている敵を叩く
    for (const c of closeSupport) {
      if (stepIndex < csFrom || stepIndex >= csTo) continue;
      const supported = byId.get(c.unitId);
      if (!supported || supported.strength <= 0) continue;
      if (stepIndex === csFrom) hqEvents.push({ t, side: c.side, type: "closeAirSupport", unitId: c.unitId });
      const seen = (u: Unit) => (intel[c.side]?.entries[u.id]?.currentLevel ?? 0) > 0;
      const res = computeCloseSupport(c.side, supported, units, seen, ctx, rng, airEffect(airControlAt(airControl, c.side, supported.pos, ctx), ctx) * (flakEffect.get(c) ?? 1));
      const src = {
        key: `cas:${closeSupport.indexOf(c)}`,
        side: c.side,
        kind: "closeAirSupport" as const,
        target: { ...supported.pos },
        unitId: c.unitId,
        effect: airEffectFactors(c.side, supported.pos, flakEffect.get(c) ?? 1),
      };
      noteStrike(src);
      for (const r of res) {
        const tg = byId.get(r.targetId)!;
        impacts.push({ t, side: c.side, kind: "air", x: tg.pos.x, y: tg.pos.y, radiusM: 200, seenBy: impactSeenBy(c.side, tg.pos) });
        sourceOf.set(r, src);
      }
      air.push(...res);
    }
    // 空対空の誘導弾(BVR2):識別し、着いた誘導弾を解き、撃てる隊は撃つ。当たった1発で1機が落ちる
    if (ctx.rules.airGroups?.aam) {
      // 電子妨害の機に守られている隊(敵の電探の距離・電波誘導の誘導弾。AIR3)
      updateJamming(units, ctx);
      updateAirIdentification(units, ctx.stepSeconds, ctx, rng);
      const ao = resolveAams(aams, units, t, ctx, rng);
      for (const h of ao.hits) {
        const tg = byId.get(h.salvo.targetId)!;
        events.push({ t, unitId: tg.id, type: "aamHit", by: h.salvo.launchedBy, hits: h.hits });
        air.push({ attackerId: h.salvo.launchedBy, targetId: tg.id, aspect: "indirect", damage: aamDamage(tg, h.hits, ctx), suppressionMultiplier: 0 });
      }
      for (const m of ao.missed) events.push({ t, unitId: m.salvo.launchedBy, type: "aamMissed", count: m.salvo.count, reason: m.reason });
      const al = launchAams(units, aams, t, ctx);
      aams.push(...al.salvos);
      for (const sv of al.salvos) events.push({ t, unitId: sv.launchedBy, type: "aamLaunched", count: sv.count, at: { ...byId.get(sv.targetId)!.pos } });
      // SEAD:撃った地対空の陣地に、近くの SEAD の隊が対電波放射源の誘導弾で撃ち返す(AIR3)
      for (const sd of seadResponse(al.salvos, units, t, ctx, rng)) {
        events.push({ t, unitId: sd.by, type: "seadStrike", siteId: sd.siteId, hit: sd.hit });
        if (sd.hit) air.push({ attackerId: sd.by, targetId: sd.siteId, aspect: "indirect", damage: sd.damage / ctx.rules.combat.gaugeWeights.strength, suppressionMultiplier: 0 });
      }
    }
    // 盤上の航空隊の空戦・対空射撃・攻撃
    const airGroupFire = computeAirCombat(units, ctx, rng, t);
    for (const r of airGroupFire) {
      const tg = byId.get(r.targetId)!;
      events.push({ t, unitId: r.attackerId, type: "fired", at: { ...tg.pos } });
      if (!isAirGroup(tg, ctx)) impacts.push({ t, side: byId.get(r.attackerId)!.side, kind: "air", x: tg.pos.x, y: tg.pos.y, radiusM: 300, seenBy: impactSeenBy(byId.get(r.attackerId)!.side, tg.pos), onMap: true });
    }
    air.push(...airGroupFire);
    // 航空司令部の編隊(盤上の飛行。docs/air-design.md の4)
    if (airOps && ctx.rules.airOps) {
      const fl = stepFlights(airOps, units, intel, t, ctx.stepSeconds, flyable, ctx, rng);
      air.push(...fl.fire);
      for (const e of fl.events) hqEvents.push({ t, ...e });
      for (const e of fl.events) if (e.type === "airAttack") impacts.push({ t, side: e.side, kind: "air", x: e.at.x, y: e.at.y, radiusM: ctx.rules.airOps.flight.strikeRadiusM, seenBy: impactSeenBy(e.side, e.at), onMap: true });
      // 再生の演出:編隊の位置と、その刻みに見えていた陣営
      const sides = Object.keys(ctx.scenario.victory);
      const seenIds = new Map(sides.map((sd) => [sd, visibleEnemyFlightIds(airOps, sd, units, ctx)] as const));
      for (const st of Object.values(airOps)) {
        for (const f of st.flights ?? []) {
          let tr = flightTracks[f.id];
          if (!tr) {
            tr = flightTracks[f.id] = { side: f.side, mission: f.mission, points: [] };
            // この刻みに飛び込んできた編隊は、地図の縁の入口から(1刻みで数 km 進むので、ないと持ち場にいきなり現れる)
            if (f.phase !== "outbound" && (f.entry.x !== f.pos.x || f.entry.y !== f.pos.y))
              tr.points.push({ t: t - ctx.stepSeconds, x: f.entry.x, y: f.entry.y, aircraft: f.aircraft, phase: "inbound", seen: sides.filter((sd) => sd === f.side || seenIds.get(sd)!.has(f.id)) });
          }
          tr.mission = f.mission;
          tr.points.push({ t, x: f.pos.x, y: f.pos.y, aircraft: f.aircraft, phase: f.phase, seen: sides.filter((sd) => sd === f.side || seenIds.get(sd)!.has(f.id)) });
        }
      }
    }
    const all = [...results, ...indirect.results, ...air];
    const hits = applyFire(byId, all, ctx);
    for (const id of hits.keys()) {
      const hu = byId.get(id);
      if (hu && hu.firstHitSec === undefined) hu.firstHitSec = t;
    }
    tally(all, hits);
    sourceOf.clear();
    // 隊形の乱れ:損害を受けた分だけ乱れ、このステップに動かなかった部隊は整列し直す
    if (ctx.rules.cohesion) {
      for (const [id, ch] of hits) if (ch.strength < 0) addDisorder(byId.get(id)!, -ch.strength * ctx.rules.cohesion.lossMultiplier, ctx);
      recoverDisorder(units, movedThisStep, new Set(hits.keys()), ctx);
    }
    for (const [unitId, ch] of hits) {
      events.push({ t, unitId, type: "hit", ...ch });
      // 砲撃の最中に撃たれた砲兵は、残りの砲撃をやめる(知らせは1度だけ)
      if (ctx.rules.combat.counterBattery?.blockWhenUnderFire && !hitThisTurn.has(unitId) && batteryOpened.has(unitId) && activeMissions.some((m) => m.unitId === unitId))
        events.push({ t, unitId, type: "fireHalted" });
      hitThisTurn.add(unitId);
    }
    // 疲労:動いた・撃った(直接射撃・砲撃)・撃たれた分だけたまり、休んでいれば回復する
    updateFatigue(
      units,
      { moved: movedThisStep, fired: new Set([...firers, ...indirect.fired.map((m) => m.unitId)]), hit: new Set(hits.keys()), nightActors: ctx.nightActors },
      ctx,
    );
    // 艦の火災・浸水:浮力を削り、応急で減る(砲戦の決まり naval.gunnery があるときだけ)
    for (const u of units) {
      if (u.hull) for (const e of stepHull(u, ctx.stepSeconds / 60, ctx).events) events.push({ t, unitId: u.id, type: "shipDamage", kind: e.kind });
      else if (u.shipDamage) stepShipDamage(u, ctx);
    }
    // 大破した艦は戦列を離れる(艦長の判断)
    if (seaMotion) {
      const nearestSeen = (u: Unit) =>
        units
          .filter((e) => e.side !== u.side && e.strength > 0 && isShip(e, ctx) && distance(e.pos, u.pos) <= (ctx.rules.naval?.crew?.breakOffContactM ?? 0) && detectionLevel(u, e, ctx) > 0)
          .sort((p, q) => distance(p.pos, u.pos) - distance(q.pos, u.pos) || (p.id < q.id ? -1 : 1))[0]?.pos;
      // 夜の奇襲の直後は、艦長が状況をつかむまで戦列を離れる判断をしない(naval.crew.breakOffDelayDarkMinutes)
      const delay = (ctx.rules.naval?.crew?.breakOffDelayDarkMinutes ?? 0) * 60;
      const darkNow = night || isDarkTurn(ctx.scenario, state.turn);
      const canDecide = (u: Unit) => !darkNow || delay <= 0 || (u.firstHitSec !== undefined && t - u.firstHitSec >= delay);
      for (const e of seaBreakOff(squadrons, byId, nearestSeen, powerOut, ctx, canDecide)) events.push({ t, unitId: e.unitId, type: "shipBrokeOff" });
      for (const e of seaUpkeep(squadrons, byId, seaLeads, (u) => maxSpeedMps(u, ctx), ctx)) events.push({ t, ...e });
    } else {
      for (const id of breakOffDamaged(units, ctx)) events.push({ t, unitId: id, type: "shipBrokeOff" });
      // 撃たれて沈んだ・遅くなった艦の戦隊を、すぐに見直す(ターンの最後のステップに旗艦が沈んでも命令が残るように)
      for (const e of squadronUpkeep(units, byId, prevFlags, ctx)) events.push({ t, ...e });
    }
    // 制圧は、このステップに撃たれなかった部隊だけが回復する
    const recovery = ctx.rules.combat.suppressionRecoveryPerMin * (ctx.stepSeconds / 60);
    for (const u of units) if (!hits.has(u.id)) u.suppression = Math.max(0, u.suppression - recovery);
    // 携行備蓄が切れている間は士気が下がる(outOfStockMoraleFloor まで。潰走中の部隊は下げない=立ち直れなくなるので)
    const moraleLoss = ctx.rules.supply.outOfStockMoraleLossPerMin * (ctx.stepSeconds / 60);
    const stockFloor = ctx.rules.supply.outOfStockMoraleFloor ?? 0;
    for (const u of units) {
      if (!isOutOfStock(u, ctx) || (stockFloor > 0 && u.routed) || u.morale <= stockFloor) continue;
      u.morale = Math.max(stockFloor, u.morale - moraleLoss);
    }
    // 肉薄:突撃の姿勢の部隊が、弱った敵に取りついたら陣地を奪い合う(崩れた守り手は、このあとの士気の結果で潰走する)
    const volleyHooks = ctx.rules.combat.volley ? { loaded: (u: Unit) => volleyLoaded(u, t, ctx), fire: (u: Unit) => markVolley(u, t, ctx) } : undefined;
    for (const r of resolveAssaults(units, assaultDone, ctx, rng, volleyHooks)) {
      // 突撃した側は隊形が乱れる(撃退されればなお)
      const coh = ctx.rules.cohesion;
      if (coh) addDisorder(byId.get(r.attackerId)!, coh.assaultAttacker + (r.success ? 0 : coh.assaultRepulsed), ctx);
      events.push({ t, unitId: r.attackerId, type: "assault", success: r.success });
      events.push({ t, unitId: r.targetId, type: "stormed", success: r.success });
    }
    for (const e of updateMorale(units, new Set(hits.keys()), intel, ctx, moraleRecovery)) events.push({ t, ...e });
  };

  const steps = ctx.turnSeconds / ctx.stepSeconds;
  const firstStep = Math.round((state.turnElapsedSec ?? 0) / ctx.stepSeconds);
  // 可変長のターン:艦のいるシナリオで、砲撃・空襲など時刻を決めた司令部コマンドがこのターンにないときだけ、出来事で止める
  const seaTurn = ctx.rules.naval?.turn;
  const stopWatch =
    seaTurn && !night && units.some((u) => isShip(u, ctx)) && activeMissions.length === 0 && flying.length === 0 && activeNaval.length === 0
      ? seaStopWatch(seaTurn, units, intel, t0 + firstStep * ctx.stepSeconds, ctx)
      : null;
  let stoppedBy: SeaStopReason | undefined;
  let lastStep = steps - 1;
  for (let s = firstStep; s < steps; s++) {
    const tEnd = t0 + (s + 1) * ctx.stepSeconds;
    const eventsBefore = events.length;
    const shotsBefore = shots.length;
    const strengthBefore = new Map(units.map((u) => [u.id, u.strength]));
    // 伏撃班:着いたら伏撃に入り、撃ち合いの後・親が離れたら親に戻る
    if (ctx.rules.combat.ambush?.team) events.push(...ambushTeamUpkeep(units, byId, tEnd - ctx.stepSeconds, ctx));
    // 煙幕:古い雲は消え、煙幕を張っている艦は今の位置に雲を残す
    if (smokeRule) {
      for (const c of smoke) c.leftSec -= ctx.stepSeconds;
      smoke.splice(0, smoke.length, ...smoke.filter((c) => c.leftSec > 0));
      for (const u of units) {
        const laying = seaMotion ? !!Object.values(squadrons).find((sq) => sq.ships.includes(u.id))?.smoke : !!stanceOf(u, ctx.rules).naval?.smoke;
        if (u.strength > 0 && isShip(u, ctx) && laying && !powerOut(u)) smoke.push({ x: u.pos.x, y: u.pos.y, leftSec: smokeRule.leftMinutes * 60 });
      }
      refreshObscurants();
    }
    // 遅れて効く命令:遅れの時刻に達したら、その時点の位置から経路を引き直して効かせる
    for (let i = deferredOrders.length - 1; i >= 0; i--) {
      const o = deferredOrders[i]!;
      const u = byId.get(o.unitId);
      if (!u || u.strength <= 0 || u.routed) {
        deferredOrders.splice(i, 1);
        continue;
      }
      if (t0 + s * ctx.stepSeconds >= t0 + orderDelay(u)) {
        applyDeferredOrder(u, o, ctx);
        deferredOrders.splice(i, 1);
      }
    }
    movedThisStep = new Set();
    // 空襲の足止め・障害物での足止めの残りを減らす
    for (const u of units) {
      if (u.airPinnedSec) {
        if (u.airPinnedSec > ctx.stepSeconds) u.airPinnedSec -= ctx.stepSeconds;
        else delete u.airPinnedSec;
      }
      if (u.obstacleHaltSec) {
        if (u.obstacleHaltSec > ctx.stepSeconds) u.obstacleHaltSec -= ctx.stepSeconds;
        else delete u.obstacleHaltSec;
      }
      // 伏撃を受けた混乱と、殺傷地帯での足止め
      if (u.ambushedSec) {
        if (u.ambushedSec > ctx.stepSeconds) u.ambushedSec -= ctx.stepSeconds;
        else delete u.ambushedSec;
      }
      if (u.ambushHaltSec) {
        if (u.ambushHaltSec > ctx.stepSeconds) u.ambushHaltSec -= ctx.stepSeconds;
        else delete u.ambushHaltSec;
      }
      if (u.ambushBrokenSec) {
        if (u.ambushBrokenSec > ctx.stepSeconds) u.ambushBrokenSec -= ctx.stepSeconds;
        else delete u.ambushBrokenSec;
      }
    }
    zones = holdingZones(units, ctx);
    // 航空隊:基地に乗ったまま・飛んで行き先へ・攻撃・帰投(飛べない天候・夜なら帰投)
    stepAirGroups(units, tEnd, ctx.stepSeconds, flyable ? ctx : { ...ctx, phase: "night", ...(weatherFlyable ? {} : { noFly: true }) }, intel, airGroupEvents);
    // 持ち場の任務・積み替えの後の発進で出た分遣
    for (const x of units) if (!byId.has(x.id)) byId.set(x.id, x);
    // 艦の戦隊:落伍・合流と、旗艦が沈んだ・離れたときの命令の引き継ぎ
    if (seaMotion) {
      stepFacing = new Map(units.map((u) => [u.id, u.facing]));
      for (const e of seaUpkeep(squadrons, byId, seaLeads, (u) => maxSpeedMps(u, ctx), ctx)) events.push({ t: tEnd - ctx.stepSeconds, ...e });
      // 落伍艦の心得:退避群は脱出路(なければ引き揚げの点、それもなければ敵から離れる向き)へ全速で退く
      steerRetiring(
        squadrons,
        byId,
        (lead) => {
          const routes = ctx.scenario.escapeRoutes.filter((e) => e.side === lead.side && state.turn >= e.fromTurn);
          const best = routes.map((e) => escapeTarget(e, lead.pos, ctx)).sort((p, q) => distance(p, lead.pos) - distance(q, lead.pos))[0];
          if (best) return best;
          const w = ctx.scenario.withdrawBy.find((x) => x.side === lead.side && state.turn >= x.fromTurn);
          return w ? { x: w.x, y: w.y } : undefined;
        },
        (lead) =>
          units
            .filter((e) => e.side !== lead.side && e.strength > 0 && isShip(e, ctx) && detectionLevel(lead, e, ctx) > 0)
            .sort((p, q) => distance(p.pos, lead.pos) - distance(q.pos, lead.pos) || (p.id < q.id ? -1 : 1))[0]?.pos,
        ctx.rules.naval?.motion?.arriveM,
        (lead) => {
          const own = Object.values(squadrons)
            .filter((q) => q.side === lead.side && !q.retiring)
            .map((q) => squadronMembers(q, byId)[0])
            .filter((u): u is Unit => !!u && isShip(u, ctx))
            .sort((p, q) => distance(p.pos, lead.pos) - distance(q.pos, lead.pos) || (p.id < q.id ? -1 : 1));
          return own[0];
        },
      );
      for (const id of stepSquadrons({ squadrons, units, byId, intel, tEnd, dt: ctx.stepSeconds, ctx, taskForces })) movedThisStep.add(id);
    } else for (const e of squadronUpkeep(units, byId, prevFlags, ctx)) events.push({ t: tEnd - ctx.stepSeconds, ...e });
    for (const u of units) {
      stepStanceChange(u, tEnd);
      stepUnit(u, tEnd);
      record(u, tEnd);
    }
    for (const [id, loss] of breachShock) {
      const v = byId.get(id);
      if (v) v.morale = Math.max(0, v.morale - loss);
    }
    breachShock.clear();
    // 潜水艦:深さ・電池と、対潜の艦の探知・爆雷(sea/submarine.ts)
    if (ctx.rules.naval?.submarines) {
      for (const u of units) {
        if (!u.sub || u.strength <= 0) continue;
        const d = stepSubmarine(u, ctx.stepSeconds, ctx);
        if (d) events.push({ t: tEnd, unitId: u.id, type: "subDepth", from: d.from, to: d.to, ...(d.forced ? { forced: d.forced } : {}) });
      }
      // 攻撃の出来事(depthChargeAttack)のすぐ後に、受けた潜水艦の出来事(depthCharged)が続く。戦果はその対潜の艦へ
      let hunter: string | undefined;
      for (const e of [...stepAsw(units, tEnd, ctx.stepSeconds, ctx, rng), ...stepAirAsw(units, tEnd, ctx.stepSeconds, ctx, rng)]) {
        events.push(e);
        if (e.type === "depthChargeAttack") hunter = e.unitId;
        else if (e.type === "depthCharged" && e.result !== "miss") {
          hitThisTurn.add(e.unitId);
          if (hunter) stepHints.push({ a: hunter, t: e.unitId, w: 1 });
        }
      }
      refreshSubContacts(units, tEnd);
    }
    // 密集:動いた後の重なりを測り、居座った部隊に効かせる(crowding.ts)
    updateCrowding(units, ctx.stepSeconds, ctx);
    // 高射砲の構え:近くに敵の陸の部隊が来れば地上を満の火力で撃つ(antiair.ts)
    updateAntiAirRoles(units, ctx);
    react(tEnd, detect(tEnd));
    photograph(s, tEnd);
    scout(s, tEnd);
    fire(tEnd);
    creditLosses(strengthBefore, shotsBefore, eventsBefore);
    if (stopWatch && s < steps - 1) {
      const why = stopWatch(tEnd, events.slice(eventsBefore));
      if (why) {
        stoppedBy = why;
        lastStep = s;
        break;
      }
    }
  }

  /**
   * 航空偵察の撮影。範囲内の敵を、地形の隠蔽と姿勢の見つかりにくさに応じた確率で、兵種まで見つける。
   * 見つけた敵は、撮影した時刻の写真として霧の情報に残る
   */
  function photograph(stepIndex: number, t: number) {
    const r = ctx.rules.air.recon;
    for (const f of reconFlights.filter((x) => x.step === stepIndex)) {
      let found = 0;
      for (const e of units) {
        if (e.side === f.m.side || e.strength <= 0 || distance(e.pos, f.m.target) > r.radiusM) continue;
        const signature = reconSignature(e, ctx.rules);
        const chance = r.detectChance * ctx.rules.terrain[ctx.terrain.terrainAt(e.pos)]!.concealment * signature;
        if (rng.next() >= chance) continue;
        recordSighting(intel, f.m.side, e, t);
        found++;
      }
      hqEvents.push({ t, side: f.m.side, type: "airRecon", target: { ...f.m.target }, found });
    }
  }

  /** 斥候:探る時刻が来たら探り(見つかれば出した部隊が損害)、報告の届く時刻が来たら陣営の情報へ(docs/research/patrols.md) */
  function scout(_stepIndex: number, t: number) {
    const vis = Math.min(1, ctx.visibilityMultiplier);
    clearPatrolPhantoms(intel, units, t, ctx);
    for (const p of patrols) {
      if (!p.result && p.observeAt <= t) p.result = observePatrol(p, byId.get(p.unitId), units, t, patrolDark, vis, intel, ctx, rng);
      if (p.result && p.reportAt <= t) {
        deliverPatrol(p, intel);
        const r = p.result;
        hqEvents.push({
          t,
          side: p.side,
          type: "patrol",
          unitId: p.unitId,
          target: { ...p.target },
          found: r.sightings.length,
          caught: r.caught,
          ...(r.failed ? { failed: true } : {}),
          ...(r.screened ? { screened: true } : {}),
          ...(r.observedAt < t - 1 ? { observedAt: r.observedAt } : {}),
          depthM: Math.round(r.depthM),
        });
        p.reportAt = -1;
      }
    }
    for (let k = patrols.length - 1; k >= 0; k--) if (patrols[k]!.reportAt === -1) patrols.splice(k, 1);
  }

  /** 戦隊の旗艦の速さの上限(m/秒):いちばん遅い艦の速さ × naval.stationSpeedMargin。旗艦でない・1隻だけなら上限なし */
  function squadronSpeedCap(u: Unit, target: RoutePoint): number {
    const sq = squadronIdOf(u.id, ctx);
    if (sq === undefined) return Infinity;
    const ships = squadronShips(sq, byId, ctx);
    if (ships.length < 2 || ships[0]!.id !== u.id) return Infinity;
    return Math.min(...ships.map((x) => speedMps(x, target, ctx))) * ctx.rules.naval!.stationSpeedMargin;
  }

  /** 分単位で替わる姿勢(隊形)の切替を進め、済んだらこのステップで替える */
  function stepStanceChange(u: Unit, tEnd: number) {
    if (u.pendingStance === null || u.stanceChangeSec === undefined) return;
    u.stanceChangeSec -= ctx.stepSeconds;
    if (u.stanceChangeSec > 0) return;
    events.push({ t: tEnd, unitId: u.id, type: "stanceChanged", from: u.stance, to: u.pendingStance });
    u.stance = u.pendingStance;
    u.pendingStance = null;
    u.stanceTurns = 0;
    delete u.stanceChangeSec;
    if (ctx.rules.stances[u.stance]!.immobile && !u.routed) u.route = [];
  }

  /** 1小ステップ動かし、水から陸へ上がったら上陸の混乱をかける */
  function stepUnit(u: Unit, tEnd: number) {
    const ground = !isNaval(u, ctx) && !isAirGroup(u, ctx);
    const before = ground ? ctx.terrain.terrainAt(u.pos) : undefined;
    stepUnitMove(u, tEnd);
    if (!ground) return;
    if (u.landingSec !== undefined) {
      u.landingSec -= ctx.stepSeconds;
      if (u.landingSec <= 0) delete u.landingSec;
    }
    if (before !== undefined && isLandingWater(before, ctx) && !isLandingWater(ctx.terrain.terrainAt(u.pos), ctx)) {
      u.landingSec = ctx.turnSeconds;
      const l = ctx.rules.landing;
      if (l) {
        const k = landingShockMultiplier(u, ctx);
        u.suppression = Math.min(1, u.suppression + l.suppression * k);
        u.morale = Math.max(0, u.morale - l.moraleLoss * k);
      }
      events.push({ t: tEnd, unitId: u.id, type: "landed" });
    }
  }

  function stepUnitMove(u: Unit, tEnd: number) {
    tChangeFront = tEnd;
    const dt = ctx.stepSeconds;
    // 艦艇は夜も昼と同じに動く(夜の海戦。夜間行動命令の決まりは陸のもの)
    if (isNaval(u, ctx)) return seaMotion ? undefined : stepShip(u, dt, tEnd);
    // 航空隊は stepAirGroups で動かす
    if (isAirGroup(u, ctx)) return;
    // 夜は、夜間行動命令を受けた部隊(と潰走中の部隊)だけが動く。活動時間を過ぎたら誰も動かない(経由点は残る)
    const nightIdle = night && !u.routed && !ctx.nightActors!.has(u.id);
    if (!activeAt(tEnd) || nightIdle) {
      // その場での展開は移動ではないので、夜でも始められる
      if (u.formation === "column" && u.deployAfterStop) {
        setFormation(u, "deploying", tEnd - dt);
        u.deployAfterStop = false;
      }
      if (u.formation === "deploying") {
        u.deployProgressSec += dt;
        if (u.deployProgressSec >= deploySecondsOf(u, ctx)) setFormation(u, "deployed", tEnd);
      }
      return;
    }
    updatePursuit(u);
    // 燃料切れの部隊は動けない(経由点は残り、補給されれば再び動く)
    const fuelLeft = fuelRangeM(u, ctx);
    if (u.route.length > 0 && fuelLeft <= 0 && !outOfFuelReported.has(u.id)) {
      outOfFuelReported.add(u.id);
      events.push({ t: tEnd - dt, unitId: u.id, type: "outOfFuel" });
    }
    // 死守・伏撃の間は動かない(経路は残る。姿勢を変えれば次のターンから動く)
    const wantsMove = u.route.length > 0 && fuelLeft > 0 && !stanceOf(u, ctx.rules).immobile;

    // 止まっている帯を持つ部隊が、到着後の向きへまだ回りきっていなければ、その場で旋回する(動いたうちに入る)
    // 帯を持たない・向きをすぐ変えられる隊形(縦隊・散兵)は、その場で向きだけ変える(陣地は失わない)。
    // 縦隊もその場で向きを変えられる(ユーザー判断:その場で回頭)。展開の途中の部隊と潰走中の部隊は回らない
    if (!wantsMove && u.route.length === 0 && u.facingOnArrival !== null && !wheels(u, ctx) && !stanceOf(u, ctx.rules).immobile && u.formation !== "deploying" && !u.routed) {
      turnToward(u, u.facingOnArrival, dt);
    }
    if (!wantsMove && u.route.length === 0 && u.facingOnArrival !== null && wheels(u, ctx) && !stanceOf(u, ctx.rules).immobile) {
      if (Math.abs(turnAngle(u.facing, u.facingOnArrival, u.pos, ctx)) >= 1e-6) {
        // 小さな向きの直しは陣地を失わない
        if (smallTurn(u, u.facingOnArrival)) shifted.add(u.id);
        else markMoved(u, tEnd);
        turnToward(u, u.facingOnArrival, dt);
      }
    }

    // 展開したままでは動けない兵科(牽引砲)は、戦闘移動を命じられていても行軍で動く
    if (wantsMove && moveModeFor(u.branch, u.moveMode, ctx) === "march") {
      // 撤収:展開した(展開の途中の)砲を前車につなぐ間は動かない(兵科の packUpMinutes。展開の途中なら進んだ割合だけ)
      const packUp = (ctx.branches.branches[u.branch]?.packUpMinutes ?? 0) * 60;
      if (packUp > 0 && u.formation !== "column") {
        const done = u.formation === "deployed" ? 1 : Math.min(1, u.deployProgressSec / Math.max(1, deploySecondsOf(u, ctx)));
        if (done > 0) u.limberSec = packUp * done;
      }
      // 行軍を始めると自動で縦隊になる(展開中なら展開を放棄)
      setFormation(u, "column", tEnd - dt);
      if (u.limberSec && u.limberSec > 0) {
        u.limberSec -= dt;
        if (u.limberSec <= 0) delete u.limberSec;
        markMoved(u, tEnd);
        return;
      }
      moveAlongRoute(u, dt, tEnd);
      return;
    }
    if (wantsMove && u.formation === "deployed") {
      moveAlongRoute(u, dt, tEnd);
      return;
    }
    // ここに来るのは「停止中」か「縦隊・展開中の部隊への戦闘移動」。
    // 戦闘移動は展開した隊形のまま動くので、まずその場で展開する。
    const shouldStartDeploy = u.formation === "column" && (u.deployAfterStop || wantsMove);
    if (shouldStartDeploy) {
      setFormation(u, "deploying", tEnd - dt);
      u.deployAfterStop = false;
    }
    if (u.formation === "deploying") {
      u.deployProgressSec += dt;
      // 展開完了までは1ターン(設計ルール10)
      if (u.deployProgressSec >= deploySecondsOf(u, ctx)) setFormation(u, "deployed", tEnd);
    }
  }

  /**
   * 艦艇の戦隊:行軍の縦隊・展開はなく、いつも撃てる隊形のまま、針路を向いて進む。陣形を変えている間は時間を進める
   */
  function stepShip(u: Unit, dt: number, tEnd: number) {
    if (u.formation !== "deployed") setFormation(u, "deployed", tEnd - dt);
    // 戦隊の旗艦でない艦:旗艦の陣形・速さの命令に合わせ、持ち場(旗艦の位置と針路から決まる)へつく
    const flag = flagshipOf(u, byId, ctx);
    // 雷跡を見て避けている艦は、持ち場につかず自分で走る
    if (flag.id !== u.id && !u.combing) {
      u.moveMode = flag.moveMode;
      if (flag.torpedoTurnAway) u.torpedoTurnAway = true;
      else delete u.torpedoTurnAway;
      // 回避運動・煙幕も戦隊そろって
      if (u.stance !== flag.stance && (ctx.rules.stances[flag.stance]?.immediate || ctx.rules.stances[u.stance]?.immediate)) {
        u.stance = flag.stance;
        u.pendingStance = null;
      }
      if (flag.navalFormation !== undefined) u.navalFormation = flag.navalFormation;
      else delete u.navalFormation;
      if (flag.navalChange) u.navalChange = { ...flag.navalChange };
      else delete u.navalChange;
      delete u.pursuing;
      const ships = squadronShips(squadronIdOf(u.id, ctx)!, byId, ctx);
      const k = ships.findIndex((x) => x.id === u.id);
      let station = stationPoint(flag, k, ships.length, ctx);
      // 持ち場が海でなければ(島・岸)、旗艦の後ろへ寄る
      if (terrainSpeed(ctx.terrain.terrainAt(station), "naval", ctx) <= 0) station = { ...flag.pos };
      if (distance(u.pos, station) > ctx.rules.naval!.stationToleranceM) {
        u.route = [{ x: station.x, y: station.y }];
        u.facingOnArrival = flag.facing;
      } else {
        u.route = [];
        u.facingOnArrival = flag.facing;
      }
    }
    // 哨戒:経路を使い切ったら次の哨戒点へ
    if (u.patrol && u.route.length === 0 && !u.pursuing) {
      const p = u.patrol.points[u.patrol.next % u.patrol.points.length]!;
      u.patrol.next = (u.patrol.next + 1) % u.patrol.points.length;
      u.route = planRoute(u.pos, [p], u.moveMode, ctx, mobilityOf(u, ctx), u.side) ?? [];
      u.facingOnArrival = null;
    }
    const done = advanceNavalFormation(u, dt);
    if (done !== null) events.push({ t: tEnd, unitId: u.id, type: "navalFormationChanged", to: done });
    updatePursuit(u);
    const fuelLeft = fuelRangeM(u, ctx);
    if (u.route.length > 0 && fuelLeft <= 0 && !outOfFuelReported.has(u.id)) {
      outOfFuelReported.add(u.id);
      events.push({ t: tEnd - dt, unitId: u.id, type: "outOfFuel" });
    }
    const before = { ...u.pos };
    if (u.route.length > 0 && fuelLeft > 0) moveAlongRoute(u, dt, tEnd);
    else if (u.facingOnArrival !== null && Math.abs(turnAngle(u.facing, u.facingOnArrival, u.pos, ctx)) >= 1e-6) turnToward(u, u.facingOnArrival, dt);
    // 出した速さ(航跡の見つかりやすさ)
    u.speedMps = dt > 0 ? distance(before, u.pos) / dt : 0;
  }

  /** 追撃をやめる。縦隊なら止まったところで展開する */
  function endPursuit(u: Unit) {
    delete u.pursuing;
    u.route = [];
    if (u.formation === "column") u.deployAfterStop = true;
  }

  /**
   * 追撃:選んだ敵の今の位置(見えていなければ最後に見た位置)を目的地にして、経路を引き直す。
   * 見えている敵が阻止圏を持っていれば、その帯の肉薄の距離(closeAssaultM)手前まで詰めて、敵の方を向く。
   * 最後に見た位置まで来ても見つからない・撃破・投降したら追撃をやめる(潰走している敵は追い続ける)
   */
  function updatePursuit(u: Unit) {
    if (u.pursuing === undefined) return;
    const found = Object.entries(intel[u.side]?.entries ?? {}).find(([, e]) => e.contactId === u.pursuing);
    const target = found ? byId.get(found[0]) : undefined;
    if (!found || found[1].confirmedDestroyed || !target || target.strength <= 0) return endPursuit(u);
    const e = found[1];
    let dest: Vec2;
    let face: Vec2;
    if (e.currentLevel > 0) {
      const near = nearestOnFront(frontOf(target, ctx), u.pos);
      const stop = target.formation === "deployed" && !target.routed ? ctx.rules.breakthrough.closeAssaultM : 0;
      const d = distance(u.pos, near);
      if (d <= stop + PURSUIT_ARRIVED_M) {
        // 取りついた:止まって敵の方を向く(追撃は続け、敵が動けばまた追う)
        u.route = [];
        if (d > 0) u.facingOnArrival = bearing(u.pos, near);
        return;
      }
      dest = lerp(near, u.pos, stop / d);
      face = near;
    } else {
      dest = e.lastSeenPos;
      // 最後に見た位置まで来ても見つからなければ、追撃をやめる
      if (distance(u.pos, dest) <= PURSUIT_ARRIVED_M) return endPursuit(u);
      face = dest;
    }
    const last = pursuitPlanned.get(u.id);
    if (!last || u.route.length === 0 || distance(last, dest) > PURSUIT_REPLAN_M) {
      u.route = planRoute(u.pos, [dest], u.moveMode, ctx, mobilityOf(u, ctx), u.side) ?? [];
      pursuitPlanned.set(u.id, dest);
    }
    if (distance(dest, face) > 1) u.facingOnArrival = bearing(dest, face);
    else if (distance(u.pos, face) > 1) u.facingOnArrival = bearing(u.pos, face);
  }

  /** 動いた(陣地は0に戻る。旋回も動いたうちに入る) */
  function markMoved(u: Unit, tEnd: number) {
    movedThisStep.add(u.id);
    if (!moved.has(u.id)) {
      moved.add(u.id);
      setEntrenchment(u, ctx.rules.entrenchment.minLevel, tEnd - ctx.stepSeconds);
    }
  }

  /**
   * 向きを desired へ変える。帯を持つ部隊は、翼の端が展開したままの速さで動くので、
   * 角速度は 速さ ÷ (正面幅 / 2)。timeLeft 秒のうちに回りきれなければ途中まで回る。使った秒数を返す
   */
  function turnToward(u: Unit, desired: number, timeLeft: number): number {
    if (!wheels(u, ctx)) {
      u.facing = normalizeBearing(desired);
      return 0;
    }
    const diff = turnAngle(u.facing, desired, u.pos, ctx);
    if (Math.abs(diff) < 1e-6) return 0;
    const wheel = stanceOf(u, ctx.rules).wheel;
    const v = deployedSpeedMps(u, ctx) * (wheel?.speedMultiplier ?? 1);
    const half = Math.min(frontageOf(u, ctx) / 2, wheel?.radiusM ?? Infinity);
    // 正面の変換:旋回で回れる角度を超えて向きを変える(回れ右も)横隊は、縦隊に崩して向きを変え、展開し直す。
    // その間は展開中の隊形(撃てず、脆い)で、整列も乱れる
    if (wheel && Math.abs(diff) > wheel.maxDeg + 1e-6) {
      const wheelSec = v > 0 ? ((wheel.maxDeg * Math.PI) / 180) * (half / v) : 0;
      const need = Math.max(wheel.changeFrontMinutes * 60, wheelSec);
      const tAt = tChangeFront;
      setFormation(u, "deploying", tAt);
      u.deployProgressSec = deploySecondsOf(u, ctx) - need;
      u.facing = normalizeBearing(desired);
      addDisorder(u, ctx.rules.cohesion?.changeFront ?? 0, ctx);
      events.push({ t: tAt, unitId: u.id, type: "changeFront" });
      return 0;
    }
    // ちょうど反対向き:横に回らず、その場で回れ右をする(どちら回りかを決めようがなく、横隊もそうして向きを変える)
    if (Math.abs(diff) >= 180 - 1e-9) {
      u.facing = normalizeBearing(desired);
      return 0;
    }
    if (v <= 0) return timeLeft;
    const need = ((Math.abs(diff) * Math.PI) / 180) * (half / v);
    if (need <= timeLeft) {
      u.facing = normalizeBearing(desired);
      return need;
    }
    u.facing = normalizeBearing(u.facing + Math.sign(diff) * (((timeLeft * v) / half) * 180) / Math.PI);
    return timeLeft;
  }

  /** 経路の残りの道のり(m) */
  function routeLength(u: Unit): number {
    let len = 0;
    let p: Vec2 = u.pos;
    for (const q of u.route) {
      len += distance(p, q);
      p = q;
    }
    return len;
  }

  /** 小さな向きの直しか(並行移動の向きの範囲内) */
  function smallTurn(u: Unit, desired: number): boolean {
    const maxDeg = ctx.rules.frontage.shiftMaxTurnDeg;
    return maxDeg !== undefined && ctx.rules.frontage.shiftMaxM !== undefined && Math.abs(turnAngle(u.facing, desired, u.pos, ctx)) <= maxDeg;
  }

  /** 並行移動か:帯を持つ部隊の、短い道のりで向きが大きく変わらない移動 */
  function isShift(u: Unit): boolean {
    const maxM = ctx.rules.frontage.shiftMaxM;
    return wheels(u, ctx) && maxM !== undefined && routeLength(u) <= maxM && smallTurn(u, u.facingOnArrival ?? u.facing);
  }

  /**
   * 動いている間の向き:進む方向を向く。ただし帯を持つ部隊が、到着後の向きから90度より後ろへ下がるときは、
   * 到着後の向きを保ったまま下がる(敵に正面を向けたまま後退する)
   */
  function movingFacing(u: Unit, target: Vec2): number {
    const travel = bearing(u.pos, target);
    if (u.facingOnArrival === null || !wheels(u, ctx)) return travel;
    return Math.abs(turnAngle(u.facingOnArrival, travel, u.pos, ctx)) > 90 ? normalizeBearing(u.facingOnArrival) : travel;
  }

  /** dt 秒だけ経路に沿って進む。区間ごとに速度を出し直す。燃料が尽きればそこで止まる */
  function moveAlongRoute(u: Unit, dt: number, tEnd: number) {
    // 障害物で止まっている(地雷を探り、道を探している)
    if (u.obstacleHaltSec && u.obstacleHaltSec > 0) return;
    // 伏撃を受けて殺傷地帯で止まっている
    if (u.ambushHaltSec && u.ambushHaltSec > 0) return;
    // 並行移動は向きを保ったままずれる。陣地は失わない(動いたうちに入れない)
    const shift = isShift(u);
    if (shift) {
      movedThisStep.add(u.id);
      shifted.add(u.id);
    } else markMoved(u, tEnd);
    let timeLeft = dt;
    let fuelLeft = fuelRangeM(u, ctx);
    let traveled = 0;
    // 阻止圏の判定は短い区切りごとに行う(すり抜けを見逃さないように)
    const checkStepM = ctx.rules.breakthrough.zoneRadiusM / 10;
    while (timeLeft > 0 && fuelLeft > 0 && u.route.length > 0) {
      const target = u.route[0]!;
      const d = distance(u.pos, target);
      // 帯を持つ部隊は、進みながら少しずつ向きを変える(旋回しつつ移動)。並行移動は向きを保つ
      const desired = d > 0 && !shift ? movingFacing(u, target) : null;
      let speed = speedMps(u, target, ctx);
      // 戦隊の旗艦は、いちばん遅い艦に合わせて少し抑える(ほかの艦が持ち場に追いつけるように)
      if (isShip(u, ctx)) speed = Math.min(speed, squadronSpeedCap(u, target));
      // 入れない地形に入り込んでいたら動けない(経路探索は避けるので、通常は起きない)
      if (speed <= 0) break;
      const len = Math.min(d, checkStepM);
      const next = len >= d ? { x: target.x, y: target.y } : lerp(u.pos, target, len / d);
      // 艦艇は入れない地形(陸)へは進まない(経路探索を通さない持ち場・雷撃・退避の行き先でも乗り上げない)。行き先を捨てて止まる
      if (isNaval(u, ctx) && terrainSpeed(ctx.terrain.terrainAt(next), "naval", ctx) <= 0) {
        u.route = [];
        break;
      }
      const zone = checkZones(u, u.pos, next, zones, ctx);
      if (zone.blockedBy) {
        // 突破できない:ここで止まる。経路は残すので次のステップ・次のターンに再挑戦する
        if (!blockedReported.has(u.id)) {
          blockedReported.add(u.id);
          events.push({ t: tEnd - timeLeft, unitId: u.id, type: "blocked" });
        }
        // 止められても、その場で向きは変えられる
        if (desired !== null) turnToward(u, desired, timeLeft);
        break;
      }
      for (const z of zone.breaching) {
        const set = breached.get(u.id) ?? new Set<string>();
        if (!set.has(z.id)) {
          set.add(z.id);
          breached.set(u.id, set);
          events.push({ t: tEnd - timeLeft, unitId: u.id, type: "breakthrough" });
          events.push({ t: tEnd - timeLeft, unitId: z.id, type: "breached" });
          // 突破された側は士気が少し下がる(その場では崩れない。崩れるのは後方を断たれた後)。
          // 処理順で結果が変わらないよう、移動がすべて終わってからまとめて適用する
          breachShock.set(z.id, (breachShock.get(z.id) ?? 0) + ctx.rules.breakthrough.breachedMoraleLoss);
        }
      }
      if (zone.approaching) speed *= ctx.rules.breakthrough.zoneSpeedMultiplier * stanceOf(u, ctx.rules).zoneSpeedMultiplier;
      const go = Math.min(len, timeLeft * speed, fuelLeft);
      // 敵の障害物を越える:地雷原は損害と足止め、鉄条網・壕は足止め。越えた所で止まる(経路は残る)
      const dest = go >= d ? { x: target.x, y: target.y } : d > 0 ? lerp(u.pos, target, go / d) : u.pos;
      const struck = obstacles.length && ctx.rules.engineering && !isNaval(u, ctx) && !isAirGroup(u, ctx) ? obstacleCrossed(u.pos, dest, u.side, obstacles, ctx.rules.engineering) : null;
      if (struck) {
        traveled += distance(u.pos, struck.at);
        u.pos = { ...struck.at };
        const lost = strikeObstacle(u, struck.obstacle, mobilityOf(u, ctx) !== "foot", ctx);
        if (lost > 0) hitThisTurn.add(u.id);
        events.push({ t: tEnd - timeLeft, unitId: u.id, type: "obstacleStruck", obstacleId: struck.obstacle.id, kind: struck.obstacle.kind, strength: lost, at: { ...struck.at } });
        break;
      }
      u.pos = dest;
      if (go >= d) u.route.shift();
      traveled += go;
      fuelLeft -= go;
      // 第一次大戦の戦車:動いたぶんだけ故障し、道路の外では溝・砲弾穴・塹壕にはまる(編制表の breakdown)
      const bd = ctx.toes.toes[u.toe]?.breakdown;
      if (bd && go > 0 && u.strength > 0) {
        const ditch = target.onRoad && u.moveMode === "march" ? 0 : bd.ditchPerKm * ctx.rules.terrain[ctx.terrain.terrainAt(u.pos)]!.ditchRisk;
        const frac = Math.min(1, ((bd.perKm + ditch) * go) / 1000);
        const lost = u.strength * frac;
        u.strength -= lost;
        brokenDown.set(u.id, (brokenDown.get(u.id) ?? 0) + lost);
      }
      // 展開した隊形で森・村・川などを越えると、整列が乱れる
      disorderFromMove(u, ctx.terrain.terrainAt(u.pos), go, ctx);
      // 時間か燃料で区切りの途中までしか進めなかったら、このステップはここまで
      // 進んだ時間のぶんだけ回る
      if (desired !== null) turnToward(u, desired, Math.min(timeLeft, go / speed));
      if (go < len) break;
      timeLeft -= go / speed;
    }
    consumeFuel(u, traveled, ctx);
    if (u.route.length === 0) {
      events.push({ t: tEnd, unitId: u.id, type: "arrived" });
      // 到着後の向きへ。帯を持つ部隊は残りの時間で旋回し、回りきれなければ次のステップ以降も回り続ける
      if (u.facingOnArrival !== null) turnToward(u, u.facingOnArrival, Math.max(0, timeLeft));
      // 行軍が終わっても縦隊のまま。展開するのは指示があるときだけ
      if (u.formation === "column" && u.deployAfterStop) {
        setFormation(u, "deploying", tEnd);
        u.deployAfterStop = false;
      }
    }
  }

  /**
   * 逆襲の命令:条件の距離の内のいちばん近い見えている敵を追撃して、戦闘移動で出る。動けない姿勢(死守・伏撃)なら標準に戻す
   * (予備ならそのまま出る=反撃の倍率が効く)。見えている敵がいなければ then のまま
   */
  function counterattackBody(u: Unit, when: Condition, enemies: readonly Unit[], sideLevels: Record<string, DetectionLevel>, then: OrderBody): OrderBody {
    const within = when.type === "enemyDetected" ? when.withinM : ctx.rules.contactRangeM;
    const seen = enemies
      .filter((e) => (sideLevels[e.id] ?? 0) > 0 && !isAirGroup(e, ctx) && !isNaval(e, ctx) && unitDistance(u, e, ctx) <= within)
      .sort((a, b) => unitDistance(u, a, ctx) - unitDistance(u, b, ctx) || (a.id < b.id ? -1 : 1));
    const cid = seen[0] ? intel[u.side]?.entries[seen[0].id]?.contactId : undefined;
    if (!cid) return then;
    const body: OrderBody = { ...then, pursue: cid, moveMode: "combat" };
    if (stanceOf(u, ctx.rules).immobile && then.stance === undefined) body.stance = ctx.rules.defaultStance;
    return body;
  }

  function conditionMet(
    u: Unit,
    c: Condition,
    enemies: readonly Unit[],
    sideLevels: Record<string, DetectionLevel>,
  ): boolean {
    switch (c.type) {
      case "enemyDetected":
        return enemies.some(
          (e) =>
            (sideLevels[e.id] ?? 0) > 0 &&
            unitDistance(u, e, ctx) <= c.withinM &&
            // 兵種まで見分けた敵(探知の段階2以上)だけを兵科で選ぶ(見分けていない敵は数えない)
            (!c.branches || ((sideLevels[e.id] ?? 0) >= 2 && c.branches.includes(e.branch))),
        );
      case "strengthBelow":
        return u.strength < c.threshold;
      case "underFire":
        return shotAtThisTurn.has(u.id) || hitThisTurn.has(u.id);
      default:
        // 航空隊の条件は tryAirReaction で見る
        return false;
    }
  }

  /** ターンの区切りまで解いたか(可変長のターンで途中で止まったら false。区切りの処理=補給・増援・天候・勝敗などは区切りでだけ行う) */
  const boundary = stoppedBy === undefined;
  const tTurnEnd = t0 + (lastStep + 1) * ctx.stepSeconds;
  for (const [id, lost] of brokenDown) if (lost >= 0.005) events.push({ t: tTurnEnd, unitId: id, type: "brokeDown", strength: lost });

  // 夜間行動(浸透移動・夜襲)の士気コスト:成否にかかわらず、夜の終わりに大きく削る(休息で回復した後に差し引く)
  if (night) {
    for (const u of units) {
      if (!ctx.nightActors!.has(u.id) || u.strength <= 0) continue;
      const before = u.morale;
      u.morale = Math.max(0, u.morale - ctx.rules.night.actionMoraleCost);
      events.push({ t: tTurnEnd, unitId: u.id, type: "nightStrain", morale: u.morale - before });
    }
    // 飛行場・電探の局の夜の直し(airGroups.siteNightRepair。BOB2)と、盤上の航空隊の夜の修理と補充(シナリオの airNightRepair。BOB3)
    for (const r of repairSitesAtNight(units, ctx)) events.push({ t: tTurnEnd, unitId: r.unitId, type: "siteRepaired", strength: r.strength });
  }

  // 空輸の投下(補給路からの補給より先)
  for (const m of flying.filter((x) => x.kind === "airDrop")) {
    const drop = applyAirDrop(m, units, ctx);
    const ammoT = drop.deliveries.reduce((s, d) => s + d.ammoT, 0);
    const fuelT = drop.deliveries.reduce((s, d) => s + d.fuelT, 0);
    hqEvents.push({ t: tTurnEnd, side: m.side, type: "airDrop", target: { ...m.target }, receiver: drop.receiver, ammoT, fuelT });
    for (const d of drop.deliveries) events.push({ t: tTurnEnd, unitId: d.unitId, type: "resupplied", ammoT: d.ammoT, fuelT: d.fuelT });
  }

  // 補給:集積所の奪取 → 補給路からの補給
  const depots = state.depots.map((d) => ({ ...d }));
  for (const c of boundary ? captureDepots(depots, units, ctx) : []) {
    events.push({ t: tTurnEnd, unitId: c.unitId, type: "depotCaptured", depotId: c.depotId });
  }
  const supplyRoutes: Record<string, SupplyRoute> = {};
  for (const d of boundary ? distributeSupply(units, depots, ctx, interdictions) : []) {
    if (d.route) supplyRoutes[d.unitId] = d.route;
    const u = byId.get(d.unitId)!;
    if (u.supplied !== d.supplied) events.push({ t: tTurnEnd, unitId: u.id, type: "supplyStatus", supplied: d.supplied });
    u.supplied = d.supplied;
    if (d.ammoT > 0 || d.fuelT > 0) events.push({ t: tTurnEnd, unitId: u.id, type: "resupplied", ammoT: d.ammoT, fuelT: d.fuelT });
  }

  for (const u of boundary ? units : []) {
    // 姿勢の切替はターン終了時に完了する
    // (このターンに効いていた姿勢は、効いたターン数を1つ進める。切り替わったら0から数え直す)
    if (u.pendingStance === null) {
      const wasSpent = isStanceSpent(u, ctx.rules);
      u.stanceTurns++;
      if (!wasSpent && isStanceSpent(u, ctx.rules)) {
        events.push({ t: tTurnEnd, unitId: u.id, type: "stanceSpent", stance: u.stance });
        // 息切れしたら標準に戻る姿勢(強襲):その場で既定の姿勢に戻す(もう一度強襲するには、また切り替える)
        if (ctx.rules.stances[u.stance]!.revertWhenSpent && u.stance !== ctx.rules.defaultStance) {
          events.push({ t: tTurnEnd, unitId: u.id, type: "stanceChanged", from: u.stance, to: ctx.rules.defaultStance });
          u.stance = ctx.rules.defaultStance;
          u.stanceTurns = 0;
        }
      }
    } else if (u.stanceChangeSec === undefined || u.stanceChangeSec <= 0) {
      // (分単位で替わる姿勢で、まだ済んでいなければ次のターンへ持ち越す)
      events.push({ t: tTurnEnd, unitId: u.id, type: "stanceChanged", from: u.stance, to: u.pendingStance });
      u.stance = u.pendingStance;
      u.pendingStance = null;
      u.stanceTurns = 0;
      // 死守・伏撃に入ったら、残りの経路は捨てる(その場に留まる)。潰走中の退却の経路は捨てない
      if (ctx.rules.stances[u.stance]!.immobile && !u.routed) u.route = [];
    }
    // 露呈:このターンに撃たなかった部隊は、また隠れる
    u.revealed = firedThisTurn.has(u.id);
    delete u.releasedFrom;
    // 続けての砲撃:このターンに砲撃を受けた部隊は数を重ね、受けなかった部隊は元に戻る
    if (shelledThisTurn.has(u.id)) u.shelledTurns = (u.shelledTurns ?? 0) + 1;
    else delete u.shelledTurns;
    // 後手からの一撃の判定用:このターンに動いたか
    u.movedLastTurn = moved.has(u.id);
    if (hitThisTurn.has(u.id)) u.underFire = true;
    else delete u.underFire;
    // 陣地:展開済みのまま動かなかったターンだけ、動かずにいた時間が積み上がり、その時間で段が決まる
    // (hoursToLevel がなければ1ターンごとに1段)。上限は切替後の姿勢で判定。動けば0に戻る
    const cap = entrenchmentCap(u, ctx);
    // 並行移動・小さな向きの直しだけなら、陣地はそのまま(このターンは築き進めない)
    const held = u.formation === "deployed" && startedDeployed.get(u.id) === true && !moved.has(u.id) && !shifted.has(u.id);
    const ent = ctx.rules.entrenchment;
    if (held) u.dugInSeconds += ctx.turnSeconds * (ctx.branches.branches[u.branch]?.entrenchmentRateMultiplier ?? 1);
    else if (moved.has(u.id) || u.formation !== "deployed") u.dugInSeconds = 0;
    const byTime = ent.hoursToLevel ? ent.minLevel + ent.hoursToLevel.filter((h) => u.dugInSeconds >= h * 3600).length : u.entrenchment + 1;
    // 開始時から築いてあった陣地は、動かない限り保つ
    const next = held ? Math.max(u.entrenchment, byTime) : u.formation === "deployed" ? u.entrenchment : ent.minLevel;
    setEntrenchment(u, Math.min(cap, Math.max(ent.minLevel, next)), tTurnEnd);
  }

  // 見えている敵の「前のターンに動いたか」を、いま記録した値(このターンに動いたか)に更新する
  for (const si of Object.values(intel)) {
    for (const u of boundary ? units : []) {
      const e = si.entries[u.id];
      if (e && e.currentLevel >= 2) e.lastSeenMoved = u.movedLastTurn;
    }
  }

  // 包囲:全員の判定をそろえてから適用する(処理順で結果が変わらないように)。
  // 包囲されると士気を失い(包囲が続く間は回復しない)、潰走中に包囲されていれば投降して消滅する。
  // 籠城の限界:潰走していなくても(死守していても)、士気か弾薬が尽きれば投降する
  // 連絡(仮実装):電話線を部隊へ寄せる
  if (boundary) advanceWires(units, startPos, ctx.turnSeconds, ctx);
  const enc = ctx.rules.encirclement;
  const endZones = holdingZones(units, ctx, true);
  // 包囲と数える理由(ring=全方向がふさがれた・trapped=潰走して逃げ道をふさがれた・isolated=孤立して弾も尽きた)
  const encircled = new Map<string, "ring" | "trapped" | "isolated">(units.filter((u) => u.strength > 0 && isEncircled(u, endZones, ctx)).map((u) => [u.id, "ring"]));
  // 逃げ場を失った潰走:潰走して下がろうとしたが、敵の阻止圏に阻まれて一歩も動けなかった。
  // 囲みに隙間があっても、退路をふさがれて撃たれ続けているので、包囲と同じく投降までのターンを数える
  for (const u of boundary ? units : []) {
    const from = startPos.get(u.id);
    if (u.strength > 0 && u.routed && blockedReported.has(u.id) && from && distance(from, u.pos) < TRAPPED_WITHIN_M && !encircled.has(u.id)) encircled.set(u.id, "trapped");
    // 孤立して弾も尽きた:補給路から切れ、弾薬も尽きた部隊は、囲まれていなくても戦い続けられない。
    // 包囲と同じく士気を失い、投降までのターンを数える(弾薬が尽きているので、数え終われば投降する)
    // ただし近く(escapeDistanceM の内)に敵の陸の部隊がいるときだけ(敵のいない所で補給路から外れただけの部隊は、投降する相手もいない)
    if (u.strength > 0 && !u.supplied && u.ammo <= enc.surrenderAmmoBelow && enemyGroundWithin(u, units, enc.escapeDistanceM, ctx) && !encircled.has(u.id)) encircled.set(u.id, "isolated");
  }
  const noSurrender = new Set(ctx.scenario.noSurrender);
  const beforeSurrender = new Map(units.map((u) => [u.id, u.strength]));
  for (const u of boundary ? units : []) {
    if (u.strength <= 0) continue;
    // 画面用の包囲の様子:近くに敵の陸の部隊がいれば逃げ道の各方向を、包囲と数えたなら理由を残す
    if (boundary && !isNaval(u, ctx) && !isAirGroup(u, ctx)) {
      const cause = encircled.get(u.id);
      const near = enemyGroundWithin(u, units, enc.escapeDistanceM + ctx.rules.breakthrough.zoneRadiusM, ctx);
      const rays = near ? encirclementRays(u, endZones, ctx) : [];
      const anyBlocked = rays.some((r) => r.blockedAtM !== null);
      if (cause || anyBlocked) u.encircle = { ...(cause ? { cause } : {}), ...(anyBlocked ? { rays } : {}) };
      else delete u.encircle;
    }
    // 艦艇の戦隊・航空隊は包囲されず、投降もしない(海の上には退路をふさぐ阻止圏がない)
    if (!encircled.has(u.id) || noSurrender.has(u.side) || isNaval(u, ctx) || isAirGroup(u, ctx)) {
      // 囲みが途切れても、すぐには数え直さない(1ターン隙間が開いただけで投降が遠のかないように)
      u.encircledTurns = enc.releasePerTurn === undefined ? 0 : Math.max(0, u.encircledTurns - enc.releasePerTurn);
      continue;
    }
    u.encircledTurns++;
    const longEnough = u.encircledTurns >= enc.surrenderAfterTurns;
    if (u.routed && longEnough) {
      u.strength = 0;
      events.push({ t: tTurnEnd, unitId: u.id, type: "surrendered" });
      continue;
    }
    const before = u.morale;
    u.morale = Math.max(0, u.morale - enc.moraleLoss * stanceOf(u, ctx.rules).encirclementMoraleMultiplier);
    events.push({ t: tTurnEnd, unitId: u.id, type: "encircled", morale: u.morale - before, cause: encircled.get(u.id)! });
    if (longEnough && (u.morale <= enc.surrenderMoraleBelow || u.ammo <= enc.surrenderAmmoBelow)) {
      u.strength = 0;
      events.push({ t: tTurnEnd, unitId: u.id, type: "surrendered" });
    }
  }
  // 投降で失った戦力は、最後に撃った部隊の戦果に数える
  creditLosses(beforeSurrender, shots.length, events.length);

  // 指揮官が倒れる:このターンに大きな損害を受けた部隊の指揮官は、失った戦力に応じた確率で倒れる。撃破された部隊の指揮官も倒れる
  const commandersLost = [...(state.commandersLost ?? [])];
  const cas = ctx.rules.commanders?.casualty;
  for (const u of units) {
    const c = unitCommander(u.id, ctx);
    if (!c) continue;
    const before = state.units.find((x) => x.id === u.id)?.strength ?? u.strength;
    const lostNow = before - u.strength;
    const falls = u.strength <= 0 || (!!cas && lostNow > cas.threshold && rng.next() < lostNow * cas.chancePerLoss);
    if (!falls) continue;
    commandersLost.push({ id: c.id, side: c.side });
    events.push({ t: tTurnEnd, unitId: u.id, type: "commanderLost", commanderId: c.id, name: c.name });
    if (u.strength > 0 && cas) u.morale = Math.max(0, u.morale - cas.moraleLoss);
  }

  // 霧の濃度に応じて、古くなったゴーストを忘れる
  forgetStaleGhosts(intel, tTurnEnd, ctx, units);

  // 戦力0の部隊を除去する。その瞬間を見ていた陣営には撃破を伝え、見ていなければゴーストのまま
  // 元の隊に戻った分遣は、損耗ではないので撃破として扱わずに除く
  // 親に戻った伏撃班も同じ(戦果は親の部隊に数える)
  for (const u of units.filter((x) => x.air?.merged || x.ambushTeam?.merged)) for (const si of Object.values(intel)) delete si.entries[u.id];
  for (const u of units.filter((x) => x.ambushTeam?.merged)) {
    const c = ledger[u.id];
    if (!c) continue;
    const p = (ledger[u.ambushTeam!.of] ??= { side: c.side, dealt: 0, kills: 0 });
    p.dealt += c.dealt;
    p.kills += c.kills;
    delete ledger[u.id];
  }
  const destroyed = units.filter((u) => u.strength <= 0 && !u.air?.merged && !u.ambushTeam?.merged);
  // 死守していた部隊を失うと、その陣営の全部隊の士気が下がる
  for (const u of destroyed.filter((x) => stanceOf(x, ctx.rules).lastStand)) {
    for (const f of units) if (f.side === u.side && f.strength > 0) f.morale = Math.max(0, f.morale - ls.lossMoraleShock);
    hqEvents.push({ t: tTurnEnd, side: u.side, type: "lastStandLost", unitId: u.id, morale: -ls.lossMoraleShock });
  }
  for (const u of destroyed) {
    events.push({ t: tTurnEnd, unitId: u.id, type: "destroyed" });
    for (const si of Object.values(intel)) {
      const e = si.entries[u.id];
      if (!e) continue;
      if (e.currentLevel > 0) e.confirmedDestroyed = true;
      e.currentLevel = 0;
    }
  }
  const survivors = units.filter((u) => u.strength > 0);
  const alive = new Set(survivors.map((u) => u.id));

  // 損耗率の分母:開始時の総戦力(newGameState から始めた戦闘では、最初に解決するターンの開始時の値)に、到着した増援を足していく
  const forceTotals: Record<string, number> = { ...forceNow(state.units, ctx), ...state.forceTotals };
  for (const u of landedAirborne) forceTotals[u.side] = (forceTotals[u.side] ?? 0) + toeHitPoints(ctx.toes.toes[u.toe]!);
  // 増援:次のターンの始めに到着する部隊を置く
  for (const r of ctx.scenario.reinforcements.filter((x) => boundary && x.turn === state.turn + 1)) {
    forceTotals[r.side] = (forceTotals[r.side] ?? 0) + toeHitPoints(ctx.toes.toes[r.toe]!) * (r.strength ?? 1);
    survivors.push(
      withSub(createUnit({
        id: r.id,
        side: r.side,
        branch: r.branch ?? ctx.toes.toes[r.toe]!.branch,
        toe: r.toe,
        pos: { x: r.x, y: r.y },
        facing: r.facing,
        stance: r.stance ?? ctx.rules.defaultStance,
        ...(r.training !== undefined ? { training: r.training } : {}),
        ...(r.strength !== undefined ? { strength: r.strength } : {}),
        ...(r.morale !== undefined ? { morale: r.morale } : {}),
        ...(r.ammo !== undefined ? { ammo: r.ammo } : {}),
        ...(r.indirectAmmo !== undefined ? { indirectAmmo: r.indirectAmmo } : {}),
        ...(r.fuel !== undefined ? { fuel: r.fuel } : {}),
        ...(r.fatigue !== undefined ? { fatigue: r.fatigue } : {}),
      }), ctx),
    );
    events.push({ t: tTurnEnd, unitId: r.id, type: "reinforced" });
  }
  // 戦場からの離脱:次のターンの始めに去る部隊を除く(損耗ではないので、残っていた戦力を分母からも除く)
  for (const w of ctx.scenario.withdrawals.filter((x) => boundary && x.turn === state.turn + 1)) {
    const i = survivors.findIndex((u) => u.id === w.id);
    if (i < 0) continue;
    const u = survivors[i]!;
    forceTotals[u.side] = (forceTotals[u.side] ?? 0) - toeHitPoints(ctx.toes.toes[u.toe]!) * u.strength;
    survivors.splice(i, 1);
    events.push({ t: tTurnEnd, unitId: u.id, type: "withdrawn" });
  }
  // 撤退:脱出路から戦場を去る(損耗ではないので、残っていた戦力を分母からも除く)。撤退した陣営は負けになる
  const escaped = [...(state.escaped ?? [])];
  const retreatedSides = new Set(state.retreatedSides ?? []);
  for (const r of scheduled.retreats) {
    const i = survivors.findIndex((u) => u.id === r.unitId);
    if (i < 0) continue;
    const u = survivors[i]!;
    forceTotals[u.side] = (forceTotals[u.side] ?? 0) - toeHitPoints(ctx.toes.toes[u.toe]!) * u.strength;
    survivors.splice(i, 1);
    escaped.push(cloneUnit(u));
    retreatedSides.add(u.side);
    events.push({ t: tTurnEnd, unitId: u.id, type: "retreated" });
  }
  // 自沈:残っていた戦力は敵の戦果にしない(分母から除く)
  for (const id of scuttles) {
    const i = survivors.findIndex((u) => u.id === id);
    if (i < 0) continue;
    const u = survivors[i]!;
    forceTotals[u.side] = (forceTotals[u.side] ?? 0) - toeHitPoints(ctx.toes.toes[u.toe]!) * u.strength;
    survivors.splice(i, 1);
    events.push({ t: tTurnEnd, unitId: u.id, type: "shipScuttled" });
  }
  // 退避群の艦が脱出路に着き、近くに敵がいなければ戦場を去る(載っている航空隊も)。艦隊の撤退ではないので負けにしない
  if (seaMotion) {
    const clear = ctx.rules.escape.enemyClearM;
    for (const sq of Object.values(squadrons)) {
      if (!sq.retiring) continue;
      for (const id of sq.ships) {
        const u = survivors.find((x) => x.id === id);
        if (!u || !escapeRouteAt(u.side, u.pos, state.turn, ctx) || survivors.some((e) => e.side !== u.side && e.strength > 0 && distance(e.pos, u.pos) <= clear)) continue;
        // 傷の深い艦は、去る途中で沈むことがある(損耗に数える)。載っている航空隊は飛び立って去る
        const sink = ctx.rules.naval?.crew?.retiredSink;
        if (sink && sink.below > 0 && u.strength < sink.below && rng.next() < (sink.maxChance * (sink.below - u.strength)) / sink.below) {
          survivors.splice(survivors.indexOf(u), 1);
          u.strength = 0;
          events.push({ t: tTurnEnd, unitId: u.id, type: "shipLostRetiring" });
          for (const g of survivors.filter((x) => x.air?.baseId === u.id && (x.air.status === "ready" || x.air.status === "rearming"))) {
            forceTotals[g.side] = (forceTotals[g.side] ?? 0) - toeHitPoints(ctx.toes.toes[g.toe]!) * g.strength;
            survivors.splice(survivors.indexOf(g), 1);
            escaped.push(cloneUnit(g));
            events.push({ t: tTurnEnd, unitId: g.id, type: "shipLeft" });
          }
          continue;
        }
        for (const g of [u, ...survivors.filter((x) => x.air?.baseId === u.id && (x.air.status === "ready" || x.air.status === "rearming"))]) {
          const i = survivors.indexOf(g);
          if (i < 0) continue;
          forceTotals[g.side] = (forceTotals[g.side] ?? 0) - toeHitPoints(ctx.toes.toes[g.toe]!) * g.strength;
          survivors.splice(i, 1);
          escaped.push(cloneUnit(g));
          events.push({ t: tTurnEnd, unitId: g.id, type: "shipLeft" });
        }
      }
    }
  }
  survivors.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  // 戦いの終わりにまだ退いている途中の大破した艦も、帰り道で沈むかを決める(脱出路のない海戦。naval.crew.retiredSink)
  const sinkRule = ctx.rules.naval?.crew?.retiredSink;
  if (seaMotion && sinkRule && sinkRule.below > 0 && boundary && state.turn >= ctx.scenario.maxTurns) {
    for (const sq of Object.values(squadrons)) {
      if (!sq.retiring) continue;
      for (const id of sq.ships) {
        const u = survivors.find((x) => x.id === id);
        if (!u || u.strength >= sinkRule.below || rng.next() >= (sinkRule.maxChance * (sinkRule.below - u.strength)) / sinkRule.below) continue;
        survivors.splice(survivors.indexOf(u), 1);
        u.strength = 0;
        events.push({ t: tTurnEnd, unitId: u.id, type: "shipLostRetiring" });
      }
    }
  }

  // 目標の保持と勝敗(規定ターンを終えたとき、または片方が盤上からいなくなったときに判定)
  const objectives = { ...state.objectives };
  const publicEvents: PublicEvent[] = updateHolders(objectives, survivors, ctx).map((c) => ({
    t: tTurnEnd,
    type: "objectiveCaptured",
    objectiveId: c.id,
    from: c.from,
    to: c.to,
  }));
  const now = forceNow(survivors, ctx);
  const sides = Object.keys(forceTotals);
  const ownLoss = Object.fromEntries(sides.map((s) => [s, ownLossRatio(s, forceTotals, now)]));
  const enemyLoss = Object.fromEntries(Object.keys(ctx.scenario.victory).map((s) => [s, enemyLossRatio(s, forceTotals, now)]));
  const objectiveLog = !boundary ? (state.objectiveLog ?? initialObjectiveLog(state.objectives)) : updateObjectiveLog(state.objectiveLog ?? initialObjectiveLog(state.objectives), objectives, state.turn);
  // 全滅:部隊が盤上に1つも残っていない陣営(待機中の空挺部隊がいれば、まだ戦える。後から来る増援は待たない)
  const victorySides = Object.keys(ctx.scenario.victory);
  // (このターンの始めに盤上にいた陣営だけ。増援や空挺降下でこれから来る陣営は、まだ戦いに入っていない)
  const wiped = victorySides.filter((side) => state.units.some((u) => u.side === side) && !survivors.some((u) => u.side === side) && (airborneReady[side]?.length ?? 0) === 0);
  // 海戦の終わり:艦と航空隊だけの戦いで、どちらの陣営からも敵の艦が見えなくなって決まった時間が過ぎ、走る魚雷も飛んでいる航空隊もない
  const seeing = survivors.some((u) => isShip(u, ctx) && Object.entries(intel).some(([side, si]) => side !== u.side && (si.entries[u.id]?.currentLevel ?? 0) > 0));
  const seaContact = seeing ? { lastSec: tTurnEnd } : state.seaContact;
  const endAfter = ctx.rules.naval?.endAfterNoContactMinutes;
  const contactLost =
    endAfter !== undefined &&
    !!seaContact &&
    tTurnEnd - seaContact.lastSec >= endAfter * 60 &&
    survivors.every((u) => isShip(u, ctx) || isAirGroup(u, ctx)) &&
    torpedoes.length === 0 &&
    missiles.length === 0 &&
    aams.length === 0 &&
    !survivors.some((u) => isAirGroup(u, ctx) && isAirborne(u)) &&
    // 敵の艦に届く攻撃隊・索敵機がまだ基地にいれば(陸の飛行場から艦隊を探して叩く戦いなど)、探し直せるので終えない
    !survivors.some((u) => {
      const spec = ctx.toes.toes[u.toe]?.air;
      const base = isAirGroup(u, ctx) && spec && spec.role !== "fighter" ? airBasePos(u, survivors) : undefined;
      return !!base && survivors.some((e) => e.side !== u.side && isShip(e, ctx) && distance(base, e.pos) <= spec!.radiusM);
    });
  const decided = (boundary && state.turn >= ctx.scenario.maxTurns) || wiped.length > 0 || contactLost;
  const result = decided ? decideResult(evaluateVictory(objectives, ctx, enemyLoss, ownLoss, objectiveLog, state.secrets, survivors, forceTotals), victorySides, wiped, retreatedSides) : null;

  // 橋:修理の進み → このターンに頼まれた爆破・修理 → 空襲で落ちた橋。どれも次のターンから効く
  const bridges: BridgeStates = structuredClone(state.bridges ?? {});
  const br = ctx.rules.bridges;
  const bridgeList = findBridges(ctx);
  const bridgeOf = (id: string) => bridgeList.find((b) => b.id === id)!;
  // 橋のそばに工兵の要素のある自軍の部隊がいるか(爆破が確かになり、修理が速い)
  const engineersAt = (b: (typeof bridgeList)[number], side: string, task: "demolish" | "repair") =>
    survivors.some((u) => u.side === side && u.strength > 0 && !u.routed && distance(u.pos, b.pos) <= br.workRangeM && engineerManpower(u, ctx, task) > 0);
  for (const b of bridgeList) {
    const st = bridges[b.id];
    if (!st?.repair) continue;
    const { side } = st.repair;
    // 橋のそばに自軍がいて、近くに敵がいないあいだだけ進む
    if (!nearBridge(b, survivors, side, br.workRangeM) || nearBridge(b, survivors, side, br.repairClearM, false)) continue;
    st.repair.progressSec += boundary ? ctx.turnSeconds * (engineersAt(b, side, "repair") ? (br.engineerRepairMultiplier ?? 1) : 1) : 0;
    if (st.repair.progressSec >= br.repairHours * 3600) {
      bridges[b.id] = { destroyed: false };
      publicEvents.push({ t: tTurnEnd, type: "bridgeRepaired", bridgeId: b.id });
    }
  }
  for (const w of scheduled.bridgeWorks) {
    const b = bridgeOf(w.bridgeId);
    const st = (bridges[b.id] ??= { destroyed: false });
    if (w.kind === "repair") {
      if (!st.destroyed) continue;
      st.repair = { side: w.side, progressSec: 0 };
      hqEvents.push({ t: tTurnEnd, side: w.side, type: "bridgeRepairStarted", bridgeId: b.id });
      continue;
    }
    if (st.destroyed) continue;
    // 頼んだ後に橋のそばの部隊がいなくなれば、試せない
    if (!nearBridge(b, survivors, w.side, br.workRangeM)) {
      hqEvents.push({ t: tTurnEnd, side: w.side, type: "bridgeDemolition", bridgeId: b.id, success: false, reason: "橋のそばに自軍の部隊がいなくなった" });
      continue;
    }
    const success = rng.next() < (engineersAt(b, w.side, "demolish") ? (br.engineerDemolitionSuccess ?? br.demolitionSuccess) : br.demolitionSuccess);
    hqEvents.push({ t: tTurnEnd, side: w.side, type: "bridgeDemolition", bridgeId: b.id, success });
    if (success) {
      bridges[b.id] = { destroyed: true };
      publicEvents.push({ t: tTurnEnd, type: "bridgeDestroyed", bridgeId: b.id, by: "demolition" });
    }
  }
  for (const m of flying.filter((x) => x.kind === "airStrike")) {
    for (const b of bridgeList) {
      if (bridges[b.id]?.destroyed || distance(b.pos, m.target) > ctx.rules.air.strikeRadiusM) continue;
      if (rng.next() < br.airStrikeChance * (flakEffect.get(m) ?? 1)) {
        bridges[b.id] = { destroyed: true };
        publicEvents.push({ t: tTurnEnd, type: "bridgeDestroyed", bridgeId: b.id, by: "airStrike" });
      }
    }
  }

  // 工兵の作業:このターンに命じた作業を加え、動かなかった部隊の作業を進め、敵の障害物の近くの部隊が気づく
  const engineerWorks: EngineerWork[] = (state.engineerWorks ?? []).map((w) => ({ ...w, ...(w.at ? { at: { ...w.at } } : {}) }));
  const pontoons: Pontoon[] = (state.pontoons ?? []).map(clonePontoon);
  if (boundary && ctx.rules.engineering) {
    for (const e of progressEngineering({
      pontoons,
      obstacles,
      works: engineerWorks,
      orders: scheduled.engineerOrders,
      units: survivors,
      moved,
      underFire: new Set([...hitThisTurn, ...shotAtThisTurn]),
      hours: ctx.turnSeconds / 3600,
      turn: state.turn,
      ctx,
    }))
      hqEvents.push({ t: tTurnEnd, ...e });
  }

  // 次のターンの天候
  const weather = { ...state.weather };
  const before = weather.current;
  if (boundary && advanceWeather(weather, tTurnEnd, ctx.turnSeconds / 3600, ctx, rng, state.turn + 1)) {
    publicEvents.push({ t: tTurnEnd, type: "weatherChanged", from: before, to: weather.current });
  }
  // 基地の天候と、航空司令部の気象班の予報(AIR5)
  if (airOps && boundary && ctx.rules.airOps) {
    advanceBaseWeather(airOps, tTurnEnd, ctx.turnSeconds / 3600, state.turn + 1, ctx, rng);
    updateForecasts(airOps, state.turn + 1, weather, ctx, rng.getState());
  }

  // 試合が終わるなら、まだ出ている伏撃班を親に戻す(戦役へ持ち越すのは親の部隊だけ)
  if ((result && (state.turn < ctx.scenario.maxTurns || !boundary)) || (boundary && state.turn + 1 > ctx.scenario.maxTurns)) {
    const live = new Map(survivors.map((u) => [u.id, u]));
    for (let i = survivors.length - 1; i >= 0; i--) {
      const u = survivors[i]!;
      const parent = u.ambushTeam ? live.get(u.ambushTeam.of) : undefined;
      if (!parent) continue;
      mergeAmbushTeam(u, parent);
      survivors.splice(i, 1);
      const c = ledger[u.id];
      if (c) {
        const p = (ledger[parent.id] ??= { side: c.side, dealt: 0, kills: 0 });
        p.dealt += c.dealt;
        p.kills += c.kills;
        delete ledger[u.id];
      }
    }
  }
  return {
    state: {
      turn: boundary ? state.turn + 1 : state.turn,
      time: tTurnEnd,
      ...(seaMotion && Object.keys(squadrons).length ? { squadrons: pruneSquadrons(squadrons, survivors) } : {}),
      // 任務部隊は空でも残す(解いた任務部隊を、次のターンに上級部隊から作り直さないように)
      ...(seaMotion && ctx.rules.naval?.taskForces && Object.keys(squadrons).length ? { taskForces } : {}),
      ...(seaContact ? { seaContact } : {}),
      ...(airOps ? { airOps, airSeen: Object.fromEntries(Object.keys(ctx.scenario.victory).map((side) => [side, visibleFlights(airOps, side, survivors, ctx).filter((f) => f.side !== side).map((f) => f.id)])) } : {}),
      ...(stoppedBy !== undefined ? { turnElapsedSec: tTurnEnd - t0, stoppedBy } : {}),
      // 使わなかった支援ポイントは持ち越す(上限なし)。ターンの途中で止まったときは、次に足すこのターンの分を引いておく
      ...(cpLeft.size
        ? { supportPoints: Object.fromEntries([...cpLeft].map(([side, left]) => [side, boundary ? left : left - (ctx.scenario.commandPoints[side] ?? 0)])) }
        : {}),
      units: survivors,
      intel,
      depots,
      fireMissions: [...laterMissions, ...scheduled.missions.filter((m) => m.turn > state.turn)].filter((m) => alive.has(m.unitId)),
      ...(patrols.length ? { patrols: patrols.filter((p) => survivors.some((u) => u.side === p.side)) } : {}),
      ...(ctx.rules.combat.observation ? { registrations: registerFired(state.registrations ?? {}, [...firedMissions], ctx) } : {}),
      objectives,
      objectiveLog,
      ...(state.secrets ? { secrets: state.secrets } : {}),
      ...(state.commanderSeed !== undefined ? { commanderSeed: state.commanderSeed } : {}),
      ...(result && (state.turn < ctx.scenario.maxTurns || !boundary) ? { ended: true } : {}),
      ...(escaped.length ? { escaped } : {}),
      ...(retreatedSides.size ? { retreatedSides: [...retreatedSides].sort() } : {}),
      ...(commandersLost.length ? { commandersLost } : {}),
      lastFire: [...engagementTally.values()].map(({ e }) => ({ attackerId: e.attackerId, targetId: e.targetId, strength: e.strength })),
      ...(Object.keys(ledger).length ? { ledger } : {}),
      ...(Object.keys(lastHitBy).length ? { lastHitBy: Object.fromEntries(Object.entries(lastHitBy).filter(([id]) => survivors.some((u) => u.id === id))) } : {}),
      weather,
      airMissions: [...laterAir, ...scheduled.airMissions],
      // 夜が明けたら、1日ごとの回数(航空の出撃・艦砲射撃・斥候)が戻る。航空は補充した後の編隊の数から出撃枠を作る
      airSortiesLeft: night ? dailyAirSorties(replenishAirGroups(airGroups, ctx), ctx) : airSortiesLeft,
      airGroups: night ? replenishAirGroups(airGroups, ctx) : airGroups,
      ...(torpedoes.length ? { torpedoes } : {}),
      ...(missiles.length ? { missiles } : {}),
      ...(aams.length ? { aams } : {}),
      ...(smoke.length ? { smoke } : {}),
      airControl,
      interdictions: interdictions.filter((x) => x.until > tTurnEnd),
      airborneReady,
      navalMissions: [...laterNaval, ...scheduled.navalMissions],
      navalLeft: night ? initialNavalLeft(ctx) : navalLeft,
      patrolsLeft: night
        ? Object.fromEntries([...new Set([...Object.keys(ctx.scenario.victory), ...Object.keys(patrolsLeft)])].map((side) => [side, ctx.rules.patrol.perDay]))
        : patrolsLeft,
      supplyRoutes: Object.fromEntries(Object.entries(boundary ? supplyRoutes : state.supplyRoutes).filter(([id]) => survivors.some((u) => u.id === id))),
      // 死守の重みはターンごとに抜ける
      forceTotals,
      ownLoss,
      lastStand: Object.fromEntries(Object.entries(lastStand).map(([side, g]) => [side, Math.max(0, g - (boundary ? ls.decayPerTurn : 0))])),
      bridges,
      ...(obstacles.length ? { obstacles } : {}),
      ...(engineerWorks.length ? { engineerWorks } : {}),
      ...(pontoons.length ? { pontoons } : {}),
      // このターンの天候が続いた分だけ、地面がぬかるむ・雪が積もる(乾く・解ける)
      ground: boundary ? advanceGround(state.ground ?? { mud: 0, snow: 0 }, state.weather.current, ctx.turnSeconds / 3600, ctx) : (state.ground ?? { mud: 0, snow: 0 }),
      phase: isNightTurn(ctx.scenario, boundary ? state.turn + 1 : state.turn) ? "night" : "day",
      dark: isDarkTurn(ctx.scenario, boundary ? state.turn + 1 : state.turn),
      rngState: rng.getState(),
    },
    events,
    tracks,
    ...(Object.keys(flightTracks).length ? { flightTracks } : {}),
    shots,
    impacts,
    detections,
    rejectedOrders,
    ...(rejectedSeaOrders.length ? { rejectedSeaOrders } : {}),
    rejectedHqCommands: [...scheduled.rejected, ...rejectedAirOps],
    destroyed,
    publicEvents,
    hqEvents,
    engagements: [...engagementTally.values()].map(({ e, byAspect, factors }) => ({
      ...e,
      aspect: (Object.entries(byAspect).sort((p, q) => q[1] - p[1])[0]?.[0] ?? e.aspect) as Aspect,
      situational: [...factors.entries()]
        .map(([id, f]) => ({ id, label: f.label, value: f.sum / f.weight }))
        // 一部の射撃にだけかかった倍率は、組全体ではその割合だけ効いたとみなす(損害で重みをつけた平均。かからなかった射撃は1)
        .map((f) => ({ ...f, value: 1 + (f.value - 1) * (factors.get(f.id)!.weight / (engagementTally.get(`${e.attackerId}>${e.targetId}`)!.weight || 1)) }))
        .filter((f) => Math.abs(f.value - 1) > 0.005),
    })),
    strikes: [...strikeTally.values()].map(({ r, hits }) => ({ ...r, hits: [...hits.entries()].map(([unitId, h]) => ({ unitId, ...h })) })),
    result,
    navalTally,
  };
}

/**
 * 勝利点の判定に、全滅と撤退を重ねる:片方だけが全滅・撤退していれば、もう片方の決定的勝利。両方なら引き分け。
 * どちらでもなければ勝利点の判定のまま
 */
function decideResult(base: VictoryResult, sides: readonly string[], wiped: readonly string[], retreated: ReadonlySet<string>): VictoryResult {
  const losers = sides.filter((s) => wiped.includes(s) || retreated.has(s));
  if (losers.length === 0) return base;
  const reason = losers.some((s) => retreated.has(s)) ? "retreat" : "annihilation";
  if (losers.length >= sides.length) return { ...base, winner: null, level: "draw", reason };
  return { ...base, winner: sides.find((s) => !losers.includes(s))!, level: "decisive", reason };
}

/** 潜水艦の増援には深さと電池の状態を付ける */
function withSub(u: Unit, ctx: SimContext): Unit {
  if (ctx.toes.toes[u.toe]?.ship?.type === "submarine") u.sub = initialSubState();
  return u;
}

/**
 * 伏撃の初撃(ルールパックの combat.ambush)。このステップに、隠れたまま(revealed でない・姿勢の revealOnFire)撃ち始めた部隊の目標のうち、
 * 撃ち手を見つけていなかった陸の部隊は、士気を一度に失い、しばらく火力が落ちて動けなくなる。縦隊・展開中でない部隊は deployedShare 倍
 */
function springAmbushes(results: readonly FireResult[], byId: ReadonlyMap<string, Unit>, t: number, ctx: SimContext, events: TurnEvent[]): void {
  const am = ctx.rules.combat.ambush;
  if (!am) return;
  const sprung = new Map<string, number>();
  const hit = new Set<string>();
  for (const r of results) {
    const a = byId.get(r.attackerId);
    const target = byId.get(r.targetId);
    if (!a || !target || a.revealed || !stanceOf(a, ctx.rules).revealOnFire) continue;
    if (hit.has(target.id) || target.strength <= 0 || isNaval(target, ctx) || isAirGroup(target, ctx)) continue;
    if (detectionLevel(target, a, ctx) > 0) continue;
    hit.add(target.id);
    const share = target.formation === "deployed" ? am.deployedShare : 1;
    if (share <= 0) continue;
    const loss = Math.min(target.morale, am.moraleLoss * share);
    target.morale -= loss;
    if (am.shockMinutes > 0) target.ambushedSec = Math.max(target.ambushedSec ?? 0, am.shockMinutes * 60 * share);
    if (am.haltMinutes > 0) target.ambushHaltSec = Math.max(target.ambushHaltSec ?? 0, am.haltMinutes * 60 * share);
    events.push({ t, unitId: target.id, type: "ambushed", morale: loss });
    sprung.set(a.id, (sprung.get(a.id) ?? 0) + 1);
  }
  for (const [id, n] of sprung) events.push({ t, unitId: id, type: "ambushSprung", hits: n });
}

/**
 * 強襲で伏撃を崩す(combat.ambush.broken):このステップの撃ち合いで、伏撃の姿勢(revealOnFire)の部隊と、
 * 強襲の姿勢(assaultStances)の敵が撃ち合えば(どちらが撃っても)、伏撃の部隊はしばらく初撃の上乗せを失い、火力が落ち、受ける損害が増える
 */
function breakAmbushes(results: readonly FireResult[], byId: ReadonlyMap<string, Unit>, t: number, ctx: SimContext, events: TurnEvent[]): void {
  const am = ctx.rules.combat.ambush;
  if (!am?.broken || am.broken.minutes <= 0 || am.assaultStances.length === 0) return;
  const sec = am.broken.minutes * 60;
  const mark = (amb: Unit | undefined, by: Unit | undefined) => {
    if (!amb || !by || amb.strength <= 0 || !stanceOf(amb, ctx.rules).revealOnFire || !am.assaultStances.includes(by.stance)) return;
    if (!amb.ambushBrokenSec) events.push({ t, unitId: amb.id, type: "ambushBroken" });
    amb.ambushBrokenSec = sec;
  };
  for (const r of results) {
    const a = byId.get(r.attackerId);
    const tg = byId.get(r.targetId);
    mark(tg, a);
    mark(a, tg);
  }
}
