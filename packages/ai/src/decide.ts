import { spreadDestinations } from "./spacing.js";
import { holdFastUnits } from "./holdfast.js";
import { isArtilleryUnit } from "./assault.js";
import {
  armorNow,
  attackAspect,
  isStanceSpent,
  bearing,
  isNightTurn,
  airControlAt,
  baseAirControl,
  missionCost,
  mobilityOf,
  patrolRangeOf,
  navalInRange,
  findBridges,
  Rng,
  commanderAiCaution, seededCommanders,
  terrainSpeed,
  distance,
  frontageOf,
  toeIndirectMaxRange,
  usesFuel,
  type HqCommand,
  type OwnUnitView,
  type SideView,
  type SimContext,
  type Unit,
  type UnitOrder,
  type SeaOrder,
  type Vec2,
  stanceRequirementError,
  ambushCoverAt,
  supportAvailableForView,
  supportCost,
} from "@brigade/sim-core";
import { ambushRecallCommands, ambushTeamCommands } from "./ambush-team.js";
import { airAssaultCommands } from "./air-assault.js";
import { ASSAULT_STANCE, assaultRole, assumedGarrison, DANGER_CLOSE_MARGIN_M, planAssault, type AssaultPlan, type AssaultRole } from "./assault.js";
import { assess, awayFrom, clampToMap, directRange, nearestThreat, threatNear, type Assessment } from "./assess.js";
import { breakoutPoint, exposureFactor } from "./exposure.js";
import { FLANK_GUARD_MIN_RATIO, frontLine, type FrontLine } from "./front.js";
import { sideGoals } from "./goals.js";
import { PRESS_PRIORITY, pressOrders } from "./press.js";
import { ESCAPE_PRIORITY, escapePlan, navalEscapePlan } from "./escape.js";
import { isAirUnit, isNavalUnit, navalAirOrders } from "./naval.js";
import { squadronOrders } from "./sea.js";
import { airOpsCommands } from "./airops.js";
import { engineerPlan } from "./engineers.js";

/** AIの性格。難易度は判断の精度と慎重さで調整する(企画書12章) */
export interface AiConfig {
  /** 慎重さ(0〜1)。高いほど早めに下がり、敵の多い場所を避ける */
  caution: number;
  /** 判断のぶれ(0なら常に最善の点の行動を選ぶ)。点数に ±noise の揺らぎを加える */
  noise: number;
  /** 攻め気(押している撃ち合いの相手に肉薄の姿勢で詰める)。省略は使う */
  press?: boolean;
  /** 防勢の陣営の陣地の堅守(holdfast.ts)。省略は使う */
  holdFast?: boolean;
  /** 伏撃の姿勢を取れない大きな部隊が、守っている間に伏撃班を出す(ambush-team.ts。既定は使う) */
  ambushTeams?: boolean;
  /** 空中機動(CW5)を使うか(既定は使う) */
  airAssault?: boolean;
  /** 行き先で味方と重なりすぎる命令を横へずらす(密集。spacing.ts)。省略は使う */
  spacing?: boolean;
  /** 盤上の航空隊に任務プリセット(雷撃・急降下爆撃・上空直衛の交代など。docs/air-missions.md)を使う。省略は使う */
  airMissions?: boolean;
  /** 同じ目標へ出す盤上の航空隊を攻撃隊にまとめる(package.ts。docs/air-missions.md の15)。省略は使う */
  airPackages?: boolean;
  /** 海戦の任務部隊の配備を使う(sea.ts の taskForceOrders)。省略は使う */
  taskForces?: boolean;
  /** 司令部コマンド(砲撃・空襲・斥候など)のうち実際に出す割合(0〜1)。省略は全部。易しい AI は支援を使いきれない */
  hqShare?: number;
}

export const DEFAULT_AI: AiConfig = { caution: 0.5, noise: 0.15 };

/**
 * AI の難易度(ユーザー判断 2026-12。画面で選ぶ)。どれも霧の内側だけで判断し、兵力や視界の上乗せはしない。
 * - easy(易しい):判断のぶれが大きく、押している相手に詰めず、支援(砲撃・空襲など)の半分しか使わない
 * - normal(標準):今までの AI
 * - hard(難しい):ぶれをほとんどなくし、やや攻め気
 * 数値は仮置き(AI 同士の対戦で 標準 が 易しい に、難しい が 標準 に勝ち越すことを試験で確かめる)
 */
export type AiLevel = "easy" | "normal" | "hard";
export const AI_LEVELS: Record<AiLevel, AiConfig> = {
  easy: { caution: 0.7, noise: 0.9, press: false, hqShare: 0.3 },
  normal: DEFAULT_AI,
  hard: { caution: 0.45, noise: 0.03 },
};
export function aiConfigFor(level: string | undefined): AiConfig {
  return level && level in AI_LEVELS ? AI_LEVELS[level as AiLevel] : DEFAULT_AI;
}

export interface AiDecision {
  orders: UnitOrder[];
  hqCommands: HqCommand[];
  /** 海戦の戦隊の命令 */
  seaOrders?: SeaOrder[];
}

type Action =
  /** enemyHeld:敵が押さえている目標(奪うには守備隊とぶつかる)。role:総攻撃に加わっているときの、このターンの役割 */
  | { kind: "seize" | "hold"; objectiveId: string; dest: Vec2; score: number; enemyHeld?: boolean; role?: AssaultRole; allOut?: boolean; via?: Vec2 }
  | { kind: "engage"; contactId: string; dest: Vec2; score: number }
  /** 潰走中の敵を追い、退路の先に回り込む */
  | { kind: "pursue"; contactId: string; dest: Vec2; score: number }
  /** 後手からの一撃:前進してきた敵へ、待っていた部隊が反撃に出る(姿勢は変えない) */
  | { kind: "counter"; contactId: string; dest: Vec2; score: number }
  /** 敵を囲む4か所のうちの1か所(slotId)へ回り込む。1か所に1部隊 */
  | { kind: "encircle"; contactId: string; slotId: string; dest: Vec2; score: number; hunt?: boolean }
  | { kind: "withdraw"; dest: Vec2; score: number }
  /** 回り込んでくる敵と翼の端の間へ入り、翼を折り曲げてふさぐ。need:この翼に回す部隊の数 */
  | { kind: "flank"; flank: "left" | "right"; dest: Vec2; score: number; need: number }
  | { kind: "support"; dest: Vec2; score: number };

/** 敵がこの距離以内にいれば、行軍(縦隊)ではなく戦闘移動で進む */
const COMBAT_MOVE_WITHIN_M = 3000;
/** 待ち伏せの部隊が、その場で待つ敵・敵の目標の近さ(m) */
const AMBUSH_HOLD_M = 3000;
/** 目的地にこの距離まで近ければ「着いている」とみなす */
const ARRIVED_M = 150;
/** 守っている目標からこの距離以内に敵が見えていれば「迫っている」とみなす(死守を使う条件) */
const LAST_STAND_THREAT_M = 2000;
/** 伏撃で待ち構える:この距離以内に敵が見えている(近づいてくる)とき */
const AMBUSH_WATCH_M = 4000;
/** 伏撃に入るのは、まだこの距離より近くに敵がいないとき(撃ち合いが始まってからでは遅い) */
const AMBUSH_TOO_CLOSE_M = 700;
/** 敵がまだ見えていなくても、敵の重心(見えた敵・敵の目標から見積もる)がこの距離の内で正面にあれば、森・町の守備隊は先に伏撃に入る(ユーザー判断 2026-12。仮置き) */
const AMBUSH_EXPECT_M = 6000;
/** 攻め手の用心:行き先までの道筋のうち、知っている敵・敵の持つ目標からこの距離の内に伏撃の効く森・町があれば、縦隊にせず展開したまま進む(ユーザー判断 2026-12。仮置き) */
const SUSPECT_COVER_ENEMY_M = 5000;
/** 道筋から脇へ、この距離までの森・町を「怪しい掩蔽」とみなす */
const SUSPECT_COVER_SIDE_M = 300;
/** 道筋を調べる間隔 */
const SUSPECT_COVER_STEP_M = 250;
/** 道筋のうち、今の位置からこの距離までを調べる(仮置き) */
const SUSPECT_COVER_AHEAD_M = 6000;
/** 怪しい掩蔽がこの距離より近ければ、展開したまま(戦闘移動で)進む。遠ければ手前まで行軍で寄って展開する(ユーザー判断 2026-12。遠くから展開すると遅れるため。仮置き) */
const SUSPECT_COVER_DEPLOY_M = 2000;
/** 手前まで寄るとき、怪しい掩蔽からこの距離の所で止まって展開する(仮置き) */
const SUSPECT_COVER_STOP_SHORT_M = 1500;
/** 側面攻撃の対象にする敵の距離 */
const ENGAGE_WITHIN_M = 4000;
/** 制空権がこの割合を下回っていれば、制空任務を多めに出す */
const AIR_CONTEST_BELOW = 0.4;
/** 斥候は1ターンにこの回数まで */
const PATROLS_PER_TURN = 1;
/** 橋の向こう岸から、この距離以内に敵が見えたら、橋を落とすことを考える */
const BRIDGE_THREAT_M = 4000;
/** 橋の向こう岸の、この距離以内に取りに行く目標があれば、橋は落とさない */
const BRIDGE_OBJECTIVE_M = 10000;
/** 目標のこの距離以内に敵が見えていれば、斥候は出さない(もう分かっている) */
const PATROL_SEEN_NEAR_M = 1500;
/** 航空偵察をするのは、制空権がこの割合以上のとき */
const AIR_RECON_MIN_CONTROL = 0.4;
/** 空挺降下をするのは、制空権がこの割合以上のとき(輸送機が迎撃されにくい) */
const AIRBORNE_MIN_CONTROL = 0.5;
/** 射撃の規律(砲弾を分ける時代):砲弾がこれより少ない砲兵は撃たない */
const SHELL_EMPTY_BELOW = 0.05;
/** 砲弾がこれより少ない砲兵は、味方の SHELL_RESERVE_THREAT_M 以内に迫った、今見えている敵にだけ撃つ(仮置き) */
const SHELL_RESERVE = 0.4;
const SHELL_RESERVE_THREAT_M = 2000;
/** 空挺降下の降下先は、この距離以内に敵が見えていない目標 */
const AIRBORNE_CLEAR_M = 2000;
/** 空挺の砲兵は、味方のまとまりから敵と反対の方へ、この距離だけ下げて降ろす */
const AIRBORNE_GUN_BEHIND_M = 1500;
/** 近接航空支援を要請するのは、制空権がこの割合以上のとき(迎撃されにくく、効果が出る) */
const CAS_MIN_CONTROL = 0.35;
/** この制空権より低い空域へ行く攻撃機には、護衛を付ける(基準の50%では付ける。敵に航空戦力がなければ100%なので付けない) */
const ESCORT_BELOW_CONTROL = 0.6;
/** 1回の任務に付ける護衛の出撃数 */
const ESCORT_PER_MISSION = 1;
/** 補給線への攻撃:敵の重心から自陣営と反対へこの距離の地点の、近くの道路を叩く */
const INTERDICTION_BEHIND_M = 3000;
const INTERDICTION_ROAD_WITHIN_M = 2500;
/** 夜襲の対象にする敵の距離 */
const NIGHT_ATTACK_WITHIN_M = 2000;
/** 後手からの一撃:この距離以内に、前進してきた敵が見えていれば反撃に出る */
const COUNTER_WITHIN_M = 3000;
/** 予備:守っている目標からこの距離以内に敵が見えていなければ、予備の姿勢で休ませる */
const RESERVE_CLEAR_M = 3000;
/** 予備の逆襲の条件付き命令の距離(m)。この内に見えた敵へ出る */
const RESERVE_COUNTER_M = 1500;
/** 準備砲撃からの突撃:自軍の砲撃が着弾するターンに、この距離以内の部隊が目標へ詰める */
const ASSAULT_WITHIN_M = 4000;
/** 強襲に切り替える敵との距離(m)。切替のターンに詰め、次のターンに触れる距離 */
const ASSAULT_CONTACT_M = 3000;
/** 準備砲撃からの突撃:目標からこの距離まで詰める(着弾範囲の外で、直接射撃が届く距離) */
const ASSAULT_STANDOFF_M = 700;
/** 消耗抑制:この距離以内に敵が見えていれば、後方へ下がって距離を取る */
const PRESERVE_KEEP_AWAY_M = 2500;
/** 消耗抑制:勝利条件に欠かせない目標からこの距離以内にいる部隊は、守りについているとみなして下げない */
const PRESERVE_GUARD_M = 1500;
/** 追撃:この距離以内に見えている潰走中の敵を追う(勝利条件に敵の損耗があれば、意欲に応じて PURSUE_WITHIN_ATTRITION_M まで広げる) */
const PURSUE_WITHIN_M = 4000;
const PURSUE_WITHIN_ATTRITION_M = 6000;
/** 追撃:潰走中の敵の、この距離だけ先(退路側)へ回り込む */
const PURSUE_BEYOND_M = 800;
/** 包囲:この距離以内の敵を囲みに行く */
const ENCIRCLE_WITHIN_M = 5000;
/** 包囲:敵の周りのこの距離に4部隊を置く(阻止圏500mがつながり、包囲の判定が成り立つ距離) */
const ENCIRCLE_RING_M = 650;
/** 包囲:近くにこの数以上の味方(砲兵以外)がいるときだけ囲みに行く */
const ENCIRCLE_MIN_UNITS = 3;
/** 包囲:回り込み先からこの距離以内にほかの敵がいれば、そこへは行かない(敵中に入らない) */
const ENCIRCLE_SLOT_CLEAR_M = 1000;
/** 包囲:同じ敵を囲む部隊が1つ増えるごとに、残りの回り込み先の価値をこの割合だけ上げる */
const ENCIRCLE_SYNERGY = 0.6;
/** 孤立した敵(突出部)の判定:この距離以内に支える敵が ISOLATED_MAX_SUPPORT 部隊以下 */
const ISOLATION_RADIUS_M = 3000;
const ISOLATED_MAX_SUPPORT = 1;
/** 孤立した敵を囲むために、味方を集める範囲(m)。弱った敵を囲むときより広い */
const HUNT_WITHIN_M = 7000;
/** 孤立した敵を囲む点の大きさ(弱った敵は 2.5) */
const HUNT_BONUS = 2;
/**
 * 守備隊:自陣営の目標の中にいる部隊が、そこを守り続ける点の下限(目標の価値に掛ける。敵が近ければさらに上がる)。
 * これがないと、村を取ってもすぐ次の目標へ動いて空にし、敵に取り返される
 */
const GARRISON_HOLD = 1.5;
/** 消耗した部隊(動揺・戦力が尽きかけ)の、攻める候補の点の倍率(下がって立て直す方を選ばせる) */
const WORN_DOWN_FACTOR = 0.15;
/** 翼の守りの点の大きさ(側面攻撃の点の大きさに掛ける) */
const FLANK_GUARD_SCORE = 2;
/** 翼の守りに回す部隊の数を決める:回り込む敵の推定戦力をこの値で割って切り上げる(上限 FLANK_GUARD_MAX) */
const FLANK_GUARD_PER_UNIT = 0.8;
const FLANK_GUARD_MAX = 3;
/** 翼の守りの位置からこの距離(m)で、点が半分になる(近くの部隊を回す) */
const FLANK_GUARD_HALF_M = 3000;
/** 包囲されかけたときに下がる点の大きさ(全方位をふさがれて1。目標を守る点より大きくなるように) */
const BREAKOUT_SCORE = 40;
/**
 * 突進(装甲の先鋒):攻める側(勝利条件に欠かせない目標がまだ敵の手にある陣営)の、装甲化率がこれ以上で、
 * 万全に近い(準備の度合い SPEARHEAD_READY 以上)部隊は、目標を取ったら守備を近くの歩兵に任せて次の目標へ進む
 * (戦車は守備に向かず、取った村に居座ると突進が止まる)。
 * 試したがやめたもの(docs/research/validation.md):包囲されかけでも下がらない(アラクールが独軍寄りになった)、
 * 総攻撃で集結を待たずに突入する(ポヌイリの独軍の機甲の損失が19%から42%に増えた)
 */
const SPEARHEAD_ARMOR = 0.5;
const SPEARHEAD_READY = 0.4;
/** 先鋒が、取った目標の守備を歩兵に任せるときの守る点の倍率 */
const SPEARHEAD_GARRISON = 0.3;
/** 守備を任せられる味方(装甲でない、砲兵でない、潰走していない部隊)が、目標からこの距離以内にいれば任せる */
const SPEARHEAD_HANDOVER_M = 2500;

/** 文字列から32bitのシードを作る(FNV-1a) */
function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * 陣営のビューから、その陣営の命令と司令部コマンドを決める(効用ベース)。
 * 入力に敵の本当の位置は含まれない(視界のチートをしない)。同じ入力からは同じ出力になる。
 */
export function decide(fullView: SideView, baseCtx: SimContext, baseConfig: AiConfig = DEFAULT_AI, seed = 0): AiDecision {
  const d = decideAll(fullView, baseCtx, baseConfig, seed);
  const share = baseConfig.hqShare;
  if (share === undefined || share >= 1 || d.hqCommands.length === 0) return d;
  // 支援を使いきれない:ターンと陣営で決まる順に、割合の分だけ残す(同じ入力からは同じ出力)
  const rng = Rng.fromSeed(hash(`hq:${fullView.side}:${fullView.turn}:${seed}`));
  const kept = d.hqCommands.filter(() => rng.next() < share);
  return { ...d, hqCommands: kept };
}

function decideAll(fullView: SideView, baseCtx: SimContext, baseConfig: AiConfig, seed: number): AiDecision {
  // 架空の指揮官は戦闘の種で付け直したもの(解決と同じ顔ぶれ)
  const ctx = seededCommanders(baseCtx, fullView.commanderSeed);
  // 指揮官の個性:陣営の最上位の指揮官の気性で、慎重さが動く(猛将は攻め、慎重な人は守る)
  const lean = commanderAiCaution(fullView.side, ctx);
  const config: AiConfig = lean === 0 ? baseConfig : { ...baseConfig, caution: Math.max(0, Math.min(1, baseConfig.caution + lean)) };
  // 艦艇の戦隊と航空隊は海戦の AI で決め、陸の判断には渡さない
  const sea = navalAirOrders(fullView, ctx, config.airMissions !== false, config.airPackages !== false);
  // 艦は戦隊の命令(戦隊の命令の決まりがあるとき。sea.ts)
  // 海戦の撤退:負けが込めば、戦隊を自陣営の後ろの端(脱出路)へ下げて撤退させる
  const seaEscape = ctx.rules.naval?.motion ? navalEscapePlan(fullView, ctx) : null;
  const seaOrders = seaEscape ? seaEscape.seaOrders : ctx.rules.naval?.motion ? squadronOrders(fullView, ctx, config.taskForces !== false) : [];
  // 動かない施設(編制表の fixedSite。飛行場・電探・地対空誘導弾の陣地)にも陸の命令は出さない
  const landRaw = decideLand({ ...fullView, own: fullView.own.filter((u) => !isNavalUnit(u, ctx) && !isAirUnit(u, ctx) && !ctx.toes.toes[u.toe]?.fixedSite) }, ctx, config, seed);
  const land = seaEscape?.hq.length ? { ...landRaw, hqCommands: [...seaEscape.hq, ...landRaw.hqCommands] } : landRaw;
  // 入れない地形(海など)を目的地にした陸の命令は出さない(島の守備隊が海へ下がろうとするなど)
  const reachable = land.orders.filter((o) => reachableDestination(o, fullView, ctx));
  // 行き先で味方と重なりすぎる命令は、横へずらす(密集。spacing.ts)
  const orders = config.spacing === false ? reachable : spreadDestinations(reachable, fullView, ctx, Infinity);
  // 部隊への命令は支援ポイントを使わない。司令部コマンド・航空の要請だけを、並べた順に使える分まで(support.ts)
  const hqCommands = fitSupport(land.hqCommands, supportAvailableForView(fullView, ctx));
  const withSea = seaOrders.length ? { seaOrders } : {};
  return { orders: [...orders, ...sea], hqCommands, ...withSea };
}

/** 支援ポイントに収まる司令部コマンド(使わないものはいつも出す。並べた順に、使える分まで) */
export function fitSupport(hq: readonly HqCommand[], points: number | undefined): HqCommand[] {
  if (points === undefined) return [...hq];
  let left = points;
  return hq.filter((c) => {
    const cost = supportCost(c);
    if (cost > left) return false;
    left -= cost;
    return true;
  });
}

function decideLand(view: SideView, ctx: SimContext, config: AiConfig, seed: number): AiDecision {
  const a = assess(view, ctx);
  // 敵が押さえている目標への総攻撃の段取り(集結 → 準備砲撃 → 一斉に突入)
  const plan = view.phase === "night" ? null : planAssault(view, a, ctx, seed);
  // 前線と、回り込まれている翼
  const front = frontLine(view.own, a.threats, a.enemyCentroid, ctx, (u) => isArtillery(u, ctx), (u) => frontageOf(u as Unit, ctx));
  // 揺らぎはシード・ターン・陣営から決まる(同じ入力なら同じ決定)
  const rng = Rng.fromSeed(hash(`${seed}:${view.turn}:${view.side}`));
  // 伏撃班は命令を受けない(撃ち合いの後に親へ戻る)
  const units = [...view.own].filter((u) => u.strength > 0 && !u.routed && !u.ambushTeam).sort((x, y) => (x.id < y.id ? -1 : 1));
  const planned: { order: UnitOrder; priority: number }[] = [];

  // 護送する部隊(勝利条件の unitReach)は、ほかの判断をせずに送り届ける先へ向かう
  const convoy = convoyOrders(units, view, ctx);
  for (const o of convoy.values()) if (o) planned.push({ order: o, priority: 2 });

  // 砲兵は別扱い。敵と接している間は、半分ずつ交互に前へ出る(躍進。残りの半分は陣地で撃ち続ける)
  const guns = units.filter((x) => isArtillery(x, ctx) && !convoy.has(x.id));
  const leap = { inBattery: guns.filter((x) => x.formation === "deployed" && x.route.length === 0).length, keep: Math.ceil(guns.length / 2) };
  for (const u of guns) {
    const o = artilleryOrder(u, a, view, ctx, guns.length >= 2 && a.threats.length > 0 ? leap : null);
    if (o) planned.push({ order: o, priority: 1 });
  }

  // 部隊ごとの候補と判断のぶれ(乱数は部隊のID順・候補の順に先に引く。決める順番に結果が左右されないように)
  // 勝利条件に消耗抑制があれば、意欲に応じて慎重になる(早めに下がる・敵の多い場所を避ける)
  const cautious: AiConfig = { ...config, caution: config.caution + (1 - config.caution) * a.preserveDrive };
  // 防勢の陣営で勝機がなければ、陣地に入った部隊はその場で守る(命令を出さない)
  const held = config.holdFast === false ? new Set<string>() : holdFastUnits(view, a, ctx);
  // 工兵の作業(工兵の兵科の部隊。作業中・作業を命じた・作業の場所へ寄る部隊は、ほかの判断に回さない)
  const eng = view.phase === "night" ? { hq: [], orders: [], busy: new Set<string>((view.engineerWorks ?? []).map((w) => w.unitId)) } : engineerPlan(view, a, ctx);
  for (const o of eng.orders) planned.push({ order: o, priority: 1 });
  const pool = units
    .filter((u) => !isArtillery(u, ctx) && !convoy.has(u.id) && !held.has(u.id) && !eng.busy.has(u.id))
    .map((u) => ({
      u,
      options: candidates(u, a, view, ctx, cautious, plan, front).map((action) => ({ action, jitter: 1 + config.noise * (2 * rng.next() - 1) })),
    }));

  // 全部隊・全候補の中から、点の高い組み合わせを順に決める。
  // 同じ目標への割り当ては、必要な部隊数までは少しずつ、超えたら大きく割り引く
  const assigned = new Map<string, number>();
  const adjusted = (action: Action, jitter: number) => {
    // 包囲の回り込み先は1か所に1部隊(2部隊目以降は行かない)。
    // 包囲は1部隊では成り立たないので、同じ敵を囲む部隊がすでにいるほど、残りの回り込み先の価値が上がる
    if (action.kind === "encircle") {
      if (assigned.has(action.slotId)) return 0;
      return action.score * jitter * (1 + ENCIRCLE_SYNERGY * (assigned.get(`ring:${action.contactId}`) ?? 0));
    }
    // 翼の守りは、回り込む敵の戦力に見合う数まで(それ以上は大きく割り引く)
    if (action.kind === "flank") {
      const n = assigned.get(`flank:${action.flank}`) ?? 0;
      return action.score * jitter * (n < action.need ? 1 / (1 + 0.3 * n) : 0.1 / (1 + n));
    }
    if (!("objectiveId" in action)) return action.score * jitter;
    const n = assigned.get(action.objectiveId) ?? 0;
    // 総攻撃の目標には、加わる部隊を全部送る(ばらばらに突っ込ませない)
    const need =
      action.kind === "seize" && action.role ? plan!.slots.size : (a.objectiveNeed.get(action.objectiveId) ?? 1) + (action.kind === "seize" ? 1 : 0);
    return action.score * jitter * (n < need ? 1 / (1 + 0.3 * n) : 0.15 / (1 + n));
  };
  while (pool.length > 0) {
    let pick: { i: number; action: Action; score: number } | null = null;
    pool.forEach((p, i) => {
      for (const { action, jitter } of p.options) {
        const s = adjusted(action, jitter);
        if (!pick || s > pick.score) pick = { i, action, score: s };
      }
    });
    if (!pick) break;
    const { i, action } = pick as { i: number; action: Action; score: number };
    const u = pool[i]!.u;
    pool.splice(i, 1);
    if ("objectiveId" in action) assigned.set(action.objectiveId, (assigned.get(action.objectiveId) ?? 0) + 1);
    if (action.kind === "encircle") {
      assigned.set(action.slotId, 1);
      assigned.set(`ring:${action.contactId}`, (assigned.get(`ring:${action.contactId}`) ?? 0) + 1);
    }
    if (action.kind === "flank") assigned.set(`flank:${action.flank}`, (assigned.get(`flank:${action.flank}`) ?? 0) + 1);
    // 夜:夜間行動は成否にかかわらず士気を大きく削るので、夜襲と、敵のいない目標の確保にだけ使う。
    // ほかの部隊は命令を出さずに休ませる(夜は夜間行動命令を出した部隊しか動かない)
    if (view.phase === "night" && !(action.kind === "engage" || (action.kind === "seize" && u.morale >= 0.7))) continue;
    // 待ち伏せ:伏撃の姿勢でまだ撃っていない部隊は、近くに知っている敵か敵の持つ目標があれば、その場で待つ(下がるときを除く)。
    // 撃って居場所が知れたら(revealed)、次のターンから動ける(ヴィレル=ボカージュのティーガーは、待ち伏せを捨てて縦隊で出ていった)
    if (holdsAmbush(u, action, a, view, ctx)) continue;
    const o = toOrder(u, action, a, view, ctx, view.phase === "night");
    if (o) planned.push({ order: o, priority: priorityOf(o, action) });
  }
  // 候補のない部隊(pool に残らない)は命令を出さない

  // 次のターンが夜なら、砲撃も航空も要請しない(夜は使えない)。
  // 種類ごとの並び(砲撃・航空・艦砲・斥候)を、1つずつ交互に並べる(支援ポイントが足りないときに、1種類だけが残らないように)。
  // 総攻撃の準備砲撃は砲撃の並びの先頭にあるので、最初に残る
  const night = isNightTurn(ctx.scenario, view.turn + 1);
  // 航空司令部への要請(支援ポイントを使う)と工兵の作業(使わない)。司令部コマンドと交互に並べる(withAirOps)
  const airOps = [...airOpsCommands(view, a, ctx, plan), ...eng.hq];
  const hq = interleave([
    // 弾着観測のある時代は、砲撃は要請したターンのうちに着弾する(このターンが夜でなければ撃てる)
    (ctx.rules.combat.observation && ctx.rules.combat.observedFireDelayMinutes !== undefined ? isNightTurn(ctx.scenario, view.turn) : night) ? [] : fireMissions(view, a, ctx, plan),
    night ? [] : airCommands(view, a, ctx),
    config.airAssault === false ? [] : airAssaultCommands(view, a, ctx),
    night ? [] : navalCommands(view, a, ctx),
    patrolCommands(view, a, ctx),
    bridgeCommands(view, a, ctx),
    config.ambushTeams === false ? [] : ambushTeamCommands(view, a, ctx, planned),
  ]);
  // 攻め気:押している撃ち合いの相手には、肉薄の姿勢で詰める(護送する部隊は除く。決めた命令に重ねる)
  for (const [id, o] of config.press === false ? [] : pressOrders(view, a, ctx, new Set(convoy.keys()))) {
    const i = planned.findIndex((p) => p.order.unitId === id);
    const prev = i >= 0 ? planned[i]!.order : undefined;
    // 姿勢だけの切り替えなら、決めてあった移動はそのまま(取りつくときは移動も置き換える)
    const order: UnitOrder = o.waypoints ? o : { ...(prev ?? { unitId: id }), stance: o.stance! };
    if (i >= 0) planned.splice(i, 1);
    planned.push({ order, priority: PRESS_PRIORITY });
  }
  // 伏撃班の回収(支援ポイントは使わない):決まった命令で元の部隊が動くなら戻す(ambush-team.ts)
  const recalls = () => (config.ambushTeams === false ? [] : ambushRecallCommands(view, a, ctx, planned));
  // 撤退:負けが込んでいて脱出路が開いていれば、部隊を脱出路へ向かわせて撤退させる(ほかの判断より先)
  const escape = escapePlan(view, ctx);
  if (escape) {
    for (const id of escape.hold) {
      const i = planned.findIndex((p) => p.order.unitId === id);
      if (i >= 0) planned.splice(i, 1);
    }
    for (const o of escape.orders) {
      const i = planned.findIndex((p) => p.order.unitId === o.unitId);
      if (i >= 0) planned.splice(i, 1);
      planned.push({ order: o, priority: ESCAPE_PRIORITY });
    }
    return withAirOps({ orders: planned.map((p) => p.order), hqCommands: [...escape.hq, ...recalls(), ...hq] }, airOps);
  }
  return withAirOps({ orders: sortPlanned(planned), hqCommands: [...recalls(), ...hq] }, airOps);
}

/** 航空の要請を司令部コマンドと交互に並べる(支援ポイントが砲撃だけで埋まって航空が出せなくならないように) */
function withAirOps(d: AiDecision, airOps: HqCommand[]): AiDecision {
  return airOps.length ? { ...d, hqCommands: interleave([d.hqCommands, airOps]) } : d;
}

/** 並びを1つずつ交互に合わせる([[a1,a2],[b1]] → [a1,b1,a2]) */
function interleave<T>(lists: T[][]): T[] {
  const out: T[] = [];
  for (let i = 0; lists.some((l) => i < l.length); i++) for (const l of lists) if (i < l.length) out.push(l[i]!);
  return out;
}

/** 命令を優先度の順に(支援ポイントの前の割り振りと同じ並び) */
function sortPlanned(planned: { order: UnitOrder; priority: number }[]): UnitOrder[] {
  return [...planned].sort((x, y) => y.priority - x.priority || (x.order.unitId < y.order.unitId ? -1 : 1)).map((p) => p.order);
}

/**
 * 斥候(1ターンに PATROLS_PER_TURN 回まで。その日の残りの回数の範囲で)。敵が保持している目標で、今は見えていないものを、
 * 届く範囲にいるいちばん近い部隊(砲兵・潰走中を除く)から探る
 */
function patrolCommands(view: SideView, a: Assessment, ctx: SimContext): HqCommand[] {
  const pr = ctx.rules.patrol;
  const out: HqCommand[] = [];
  const used = new Set<string>();
  const limit = Math.min(PATROLS_PER_TURN, view.patrolsLeft ?? pr.perDay);
  const targets = ctx.scenario.objectives
    .filter((o) => {
      const h = view.objectives[o.id];
      return h !== undefined && h !== null && h !== view.side && !a.threats.some((c) => c.currentLevel > 0 && distance(c.pos, o) <= PATROL_SEEN_NEAR_M);
    })
    .sort((p, q) => (a.objectiveValue.get(q.id) ?? 0) - (a.objectiveValue.get(p.id) ?? 0) || (p.id < q.id ? -1 : 1));
  for (const o of targets) {
    if (out.length >= limit) break;
    const src = view.own
      .filter((u) => u.strength > 0 && !u.routed && !isArtillery(u, ctx) && !used.has(u.id) && distance(u.pos, o) <= (view.patrolRanges?.[u.id] ?? patrolRangeOf(u as Unit, ctx)))
      .sort((p, q) => distance(p.pos, o) - distance(q.pos, o) || (p.id < q.id ? -1 : 1))[0];
    if (!src) continue;
    used.add(src.id);
    out.push({ side: view.side, type: "patrol", unitId: src.id, target: { x: o.x, y: o.y } });
  }
  return out;
}

/**
 * 橋の爆破と修理。
 * - 爆破:橋のそばに自軍がいて、川の向こう岸の側から敵が近づいており、向こう岸に自軍がおらず、
 *   向こう岸に取りに行く目標(自陣営が押さえていない目標)もないとき(守る側が渡河点を断つ)
 * - 修理:壊れた橋のそばに自軍がいて、近くに敵が見えず、まだ自陣営が修理していないとき
 * 岸の向き:橋の両端の道路ノードのうち、近い方の端の側にいるとみなす
 */
function bridgeCommands(view: SideView, a: Assessment, ctx: SimContext): HqCommand[] {
  const br = ctx.rules.bridges;
  const out: HqCommand[] = [];
  const able = view.own.filter((u) => u.strength > 0 && !u.routed);
  for (const b of findBridges(ctx)) {
    const st = view.bridges[b.id];
    if (!able.some((u) => distance(u.pos, b.pos) <= br.workRangeM)) continue;
    const ends = [ctx.roads.pos(b.from), ctx.roads.pos(b.to)] as const;
    const endOf = (p: Vec2) => (distance(p, ends[0]) <= distance(p, ends[1]) ? 0 : 1);
    if (st?.destroyed) {
      if (st.repairSec === undefined && threatNear(b.pos, a.threats, br.repairClearM) === 0) out.push({ side: view.side, type: "repairBridge", bridgeId: b.id });
      continue;
    }
    // こちら岸:橋のそばの自軍がいる側
    const near = able.filter((u) => distance(u.pos, b.pos) <= br.workRangeM);
    const mine = endOf(near.sort((p, q) => distance(p.pos, b.pos) - distance(q.pos, b.pos))[0]!.pos);
    const far = (p: Vec2) => endOf(p) !== mine;
    const enemyComing = a.threats.some((c) => c.currentLevel > 0 && !c.routed && far(c.pos) && distance(c.pos, b.pos) <= BRIDGE_THREAT_M);
    const ownBeyond = able.some((u) => far(u.pos) && distance(u.pos, b.pos) <= BRIDGE_THREAT_M);
    const wantBeyond = ctx.scenario.objectives.some((o) => view.objectives[o.id] !== view.side && far(o) && distance(o, b.pos) <= BRIDGE_OBJECTIVE_M);
    if (enemyComing && !ownBeyond && !wantBeyond) out.push({ side: view.side, type: "demolishBridge", bridgeId: b.id });
  }
  return out;
}

/**
 * 艦砲射撃(1ターンに1回まで)。海から届く範囲で、見えている敵のうち推定規模が大きく、味方から離れたものを撃つ
 */
function navalCommands(view: SideView, a: Assessment, ctx: SimContext): HqCommand[] {
  if (!ctx.scenario.naval[view.side] || view.navalLeft - view.navalMissions.length <= 0) return [];
  const safety = ctx.rules.combat.indirectImpactRadiusM + (a.attritionDrive > 0 ? DANGER_CLOSE_MARGIN_M : 800);
  let target: { pos: Vec2; value: number } | null = null;
  for (const c of a.threats) {
    if (c.currentLevel === 0 || view.own.some((f) => distance(f.pos, c.pos) < safety) || !navalInRange(view.side, c.pos, ctx)) continue;
    const value = (c.estimatedStrength ?? 0.7) * (c.formation === "deployed" ? 1.2 : 1);
    if (!target || value > target.value) target = { pos: c.pos, value };
  }
  return target ? [{ side: view.side, type: "navalGunfire", target: { ...target.pos } }] : [];
}

/**
 * 航空(出撃枠の配分)。今の天候が航空を許すときだけ要請する(天候はすぐには変わらないので、次のターンも飛べる見込みが高い)。
 * その日の残りの出撃枠を、その日の残りのターンにならして使う。
 * - 攻撃機:交戦中の味方への近接航空支援 → 敵の部隊への空襲 → 余れば敵の後方の道路への補給線攻撃
 * - 戦闘機:制空権が低い空域へ行く攻撃機の護衛 → 主な戦場の空域への制空任務 → 余れば航空偵察
 */
function airCommands(view: SideView, a: Assessment, ctx: SimContext): HqCommand[] {
  if (!ctx.rules.weather.types[view.weather]?.airAllowed) return [];
  const cfg = ctx.scenario.air[view.side];
  if (!cfg) return [];
  const out: HqCommand[] = [];
  // 残りの出撃枠(予約済みの任務の分を引く)
  const left = { ...view.airSortiesLeft };
  for (const m of view.airMissions) {
    const c = missionCost(m.kind, m.escort);
    left.fighter -= c.fighter;
    left.attack -= c.attack;
    left.transport -= c.transport;
  }
  // その日の残りのターン(次の夜まで。夜のないシナリオは終わりまで)
  let turnsToday = 1;
  for (let t = view.turn + 2; t <= ctx.scenario.maxTurns && !isNightTurn(ctx.scenario, t); t++) turnsToday++;
  let fighters = Math.min(left.fighter, Math.ceil(left.fighter / turnsToday));
  let attacks = Math.min(left.attack, Math.ceil(left.attack / turnsToday));
  // 制空権は持ち越さないので、このターンの見込みは基準の割合(2陣営なら50%)。前のターンの結果は使わない
  const base = baseAirControl(ctx);
  const controlAt = (p: Vec2) => airControlAt(base, view.side, p, ctx);
  /** 制空権が低い空域へ行くなら、残っている戦闘機から護衛を付ける */
  const escortFor = (p: Vec2) => {
    if (!cfg.fighters || controlAt(p) >= ESCORT_BELOW_CONTROL || fighters <= 0) return 0;
    const n = Math.min(fighters, ESCORT_PER_MISSION);
    fighters -= n;
    return n;
  };
  const seen = a.threats.filter((c) => c.currentLevel > 0);

  // 近接航空支援:近くにいちばん多くの敵が見えている味方のために要請する(このターンのうちに飛来)
  let supported: { id: string; pos: Vec2; threat: number } | null = null;
  if (cfg.strike && view.phase === "day" && attacks > 0) {
    for (const u of [...view.own].sort((x, y) => (x.id < y.id ? -1 : 1))) {
      if (u.strength <= 0 || u.routed) continue;
      const threat = threatNear(u.pos, seen, ctx.rules.air.closeSupport.radiusM);
      if (threat > 0 && (!supported || threat > supported.threat)) supported = { id: u.id, pos: u.pos, threat };
    }
    if (supported && controlAt(supported.pos) >= CAS_MIN_CONTROL) {
      attacks--;
      const escort = escortFor(supported.pos);
      out.push({ side: view.side, type: "closeAirSupport", unitId: supported.id, ...(escort ? { escort } : {}) });
    }
  }

  // 空襲:味方から離れた、見えている敵の部隊(装甲を重く見る)
  if (cfg.strike && attacks > 0) {
    const safety = ctx.rules.air.strikeRadiusM + 800;
    let target: { pos: Vec2; value: number } | null = null;
    for (const c of seen) {
      if (view.own.some((f) => distance(f.pos, c.pos) < safety)) continue;
      const armored = c.branch === "armor" || c.branch === "tank_destroyer" || c.branch === "assault_gun" ? 1.5 : 1;
      const value = (c.estimatedStrength ?? 0.7) * armored;
      if (!target || value > target.value) target = { pos: c.pos, value };
    }
    if (target && controlAt(target.pos) >= CAS_MIN_CONTROL) {
      attacks--;
      const escort = escortFor(target.pos);
      out.push({ side: view.side, type: "airStrike", target: { ...target.pos }, ...(escort ? { escort } : {}) });
    }
  }

  // 補給線への攻撃:攻撃機が余れば、敵の後方(敵の重心から、自陣営と反対へ3km)のいちばん近い道路の地点を叩く
  if (cfg.strike && attacks > 0 && a.threats.length > 0) {
    const behind = awayFrom(a.enemyCentroid, a.rear, INTERDICTION_BEHIND_M, ctx);
    const node = ctx.roads.nearestNode(behind, INTERDICTION_ROAD_WITHIN_M, () => true);
    const at = node ? ctx.roads.pos(node) : null;
    if (at && !view.own.some((f) => distance(f.pos, at) < ctx.rules.air.interdiction.radiusM + 500) && controlAt(at) >= CAS_MIN_CONTROL) {
      attacks--;
      const escort = escortFor(at);
      out.push({ side: view.side, type: "interdiction", target: { ...at }, ...(escort ? { escort } : {}) });
    }
  }

  // 航空偵察:敵がいそうなのに今は見えていない場所を撮影する(敵が保持している目標のうち価値の高いもの。なければ敵の重心のあたり)。
  // 敵が1つも見えていなければ制空任務より先に、見えていれば戦闘機が余ったときだけ
  const reconNow = () => {
    if (!cfg.fighters || fighters <= 0) return;
    const r = ctx.rules.air.recon.radiusM;
    const unseen = (p: Vec2) => !seen.some((c) => distance(c.pos, p) <= r * 0.5);
    const held = ctx.scenario.objectives
      .filter((o) => { const h = view.objectives[o.id]; return h !== undefined && h !== null && h !== view.side && unseen(o); })
      .sort((p, q) => (a.objectiveValue.get(q.id) ?? 0) - (a.objectiveValue.get(p.id) ?? 0) || (p.id < q.id ? -1 : 1))[0];
    const spot = held ? { x: held.x, y: held.y } : unseen(a.enemyCentroid) ? a.enemyCentroid : null;
    if (spot && controlAt(spot) >= AIR_RECON_MIN_CONTROL) {
      out.push({ side: view.side, type: "airRecon", target: { ...spot } });
      fighters--;
    }
  };
  if (seen.length === 0) reconNow();


  // 制空任務:主な戦場(交戦中の味方、なければ敵との中間)の空域へ。制空権で劣っていれば厚く
  if (cfg.fighters && fighters > 0) {
    const front = supported?.pos ?? { x: (a.enemyCentroid.x + a.rear.x) / 2, y: (a.enemyCentroid.y + a.rear.y) / 2 };
    const n = Math.min(fighters, controlAt(front) < AIR_CONTEST_BELOW ? 2 : 1);
    for (let i = 0; i < n; i++) out.push({ side: view.side, type: "airSuperiority", target: { ...front } });
    fighters -= n;
  }

  if (seen.length > 0) reconNow();

  // 空挺降下:降下地点の空域の制空権がある程度あれば、待機中の空挺部隊を、近くに敵が見えていない目標
  // (自陣営がまだ持っていないもののうち、価値のいちばん高いもの)へ降ろす
  const scheduled = new Set(view.airMissions.filter((m) => m.kind === "airborneDrop").map((m) => m.unitId));
  const taken = new Set<string>();
  const dropsNow: Vec2[] = [];
  // 砲兵は目標の上には降ろさず、歩兵を先に決めてから、味方(降りる・いる)のまとまりの後ろへ降ろす
  const isGun = (id: string) => ctx.toes.toes[ctx.scenario.airborne.find((x) => x.id === id)?.toe ?? ""]?.branch === "artillery";
  const ready = view.airborneReady.filter((x) => !scheduled.has(x)).sort((p, q) => Number(isGun(p)) - Number(isGun(q)) || (p < q ? -1 : 1));
  for (const id of ready) {
    const def = ctx.scenario.airborne.find((x) => x.id === id);
    if (!def || view.turn + 1 < def.availableFromTurn) continue;
    if (isGun(id)) {
      const friends = [...dropsNow, ...view.own.filter((u) => u.strength > 0 && !u.routed).map((u) => u.pos)];
      const anchor = friends.sort((p, q) => threatNear(p, a.threats, 3000) - threatNear(q, a.threats, 3000) || p.x - q.x || p.y - q.y)[0];
      if (!anchor) continue;
      const at = awayFrom(anchor, a.enemyCentroid, AIRBORNE_GUN_BEHIND_M, ctx);
      if (controlAt(at) < AIRBORNE_MIN_CONTROL) continue;
      out.push({ side: view.side, type: "airborneDrop", unitId: id, target: at });
      continue;
    }
    const target = ctx.scenario.objectives
      .filter((o) => view.objectives[o.id] !== view.side && !taken.has(o.id) && !a.threats.some((c) => distance(c.pos, o) <= AIRBORNE_CLEAR_M) && controlAt(o) >= AIRBORNE_MIN_CONTROL)
      .sort((p, q) => (a.objectiveValue.get(q.id) ?? 0) - (a.objectiveValue.get(p.id) ?? 0) || (p.id < q.id ? -1 : 1))[0];
    if (!target) continue;
    taken.add(target.id);
    dropsNow.push({ x: target.x, y: target.y });
    out.push({ side: view.side, type: "airborneDrop", unitId: id, target: { x: target.x, y: target.y } });
  }

  // 空輸:補給を断たれて弾薬・燃料が尽きかけた部隊へ(1ターンに1回)
  if (left.transport > 0 && !view.airMissions.some((m) => m.kind === "airDrop")) {
    const radius = ctx.rules.air.dropRadiusM;
    const needy = view.own
      .filter((u) => u.strength > 0 && !u.supplied && (u.ammo < 0.4 || (usesFuel(u as Unit, ctx) && u.fuel < 0.4)))
      .filter((u) => !a.threats.some((c) => distance(c.pos, u.pos) < radius))
      .sort((x, y) => x.ammo + x.fuel - (y.ammo + y.fuel) || (x.id < y.id ? -1 : 1))[0];
    if (needy) out.push({ side: view.side, type: "airDrop", target: { ...needy.pos } });
  }
  return out;
}

/** 命令の優先度。撤退が最優先、移動を伴う命令が次、姿勢や条件付き命令だけの変更は後回し */
function priorityOf(o: UnitOrder, action: Action): number {
  if (action.kind === "withdraw") return 1000 + action.score;
  return o.waypoints !== undefined ? 10 + action.score : action.score * 0.5;
}

function isArtillery(u: OwnUnitView, ctx: SimContext): boolean {
  return isArtilleryUnit(u, ctx);
}

/** 戦える状態か(0〜1) */
function readiness(u: OwnUnitView, ctx: SimContext): number {
  const fuel = usesFuel(u as Unit, ctx) && u.fuel < 0.1 ? 0.2 : 1;
  const ammo = u.ammo < 0.1 ? 0.3 : 1;
  return u.strength * u.morale * (1 - 0.5 * u.suppression) * (1 - 0.5 * u.fatigue) * fuel * ammo;
}

function candidates(u: OwnUnitView, a: Assessment, view: SideView, ctx: SimContext, config: AiConfig, plan: AssaultPlan | null, front: FrontLine | null): Action[] {
  const victory = sideGoals(ctx, view.side);
  const requiredByMe = (id: string) => !!victory && (victory.decisive.required.includes(id) || victory.limited.required.includes(id));
  const out: Action[] = [];
  const ready = readiness(u, ctx);
  const dist = (p: Vec2) => distance(u.pos, p);
  // 遠いほど価値が下がる(10kmで半分)
  const near = (p: Vec2) => 1 / (1 + dist(p) / 10000);

  const night = view.phase === "night";
  // 突進:攻める側の、万全に近い装甲の部隊(先鋒)
  const attacking = !!victory && [...victory.decisive.required, ...victory.limited.required].some((id) => view.objectives[id] !== view.side);
  const spearhead = attacking && !night && armorNow(u as Unit, ctx) >= SPEARHEAD_ARMOR && ready >= SPEARHEAD_READY;
  for (const o of ctx.scenario.objectives) {
    const value = a.objectiveValue.get(o.id) ?? 0;
    const holder = view.objectives[o.id];
    const danger = threatNear(o, a.threats, 2500);
    // 夜は、敵のいる目標を取りに行かない(取りに行くなら浸透移動で、敵のいない目標だけ)
    if (night && holder !== view.side && danger > 0) continue;
    if (holder === view.side) {
      // 守る:敵が近いほど急ぐ。すでに中にいる部隊は、空にすると取り返されるので、守り続ける方を重く見る
      const inside = dist(o) <= o.radiusM;
      // 守る位置:すでに目標の範囲の中にいれば、その場で陣地を築く(中心へ向かい続けると、町に入り込んだ敵の前で
      // 陣地のないまま撃たれ続ける)。外にいれば、範囲の縁まで入る
      const holdAt = inside ? { ...u.pos } : toward(o, u.pos, o.radiusM * 0.8, ctx);
      // 先鋒は、近くに守備を任せられる歩兵がいれば、取った目標に居座らずに次へ進む
      const handover =
        spearhead &&
        view.own.some((f) => f.id !== u.id && f.strength > 0 && !f.routed && !isArtillery(f, ctx) && armorNow(f as Unit, ctx) < SPEARHEAD_ARMOR && distance(f.pos, o) <= SPEARHEAD_HANDOVER_M);
      out.push({ kind: "hold", objectiveId: o.id, dest: holdAt, score: value * near(o) * ((inside ? GARRISON_HOLD : 0.6) + danger) * (handover ? SPEARHEAD_GARRISON : 1) });
    } else {
      // 奪う:敵が多いほど、慎重なほど点が下がる。敵が押さえている目標の守備隊は、見えている敵より多いことがある
      // (敵の勝利条件に欠かせない目標は大きな守備隊がいるとみなす)。1部隊で突っ込んでも取れないので、総攻撃に任せる。
      // 急ぐ陣営(遮二無二の突撃の時期)と、自軍の限定的勝利に欠かせない目標(取り返さなければ負ける)は、損害を承知で詰め寄るので見込まない
      const mustRetake = !!victory?.limited.required.includes(o.id);
      const held = !!holder && holder !== view.side && !a.urgent && !mustRetake ? assumedGarrison(o, view.side, a, ctx) : 0;
      const odds = ready / (ready + Math.max(danger, held) * (0.5 + config.caution));
      // 消耗を抑えたい陣営は、勝利条件に欠かせない目標でなければ奪いに出ていかない(意欲に応じて価値を下げる)
      const restraint = requiredByMe(o.id) ? 1 : (1 - a.preserveDrive) ** 2;
      // 敵の損耗を狙う陣営は、自軍の砲撃がこのターンに着弾する目標へは、着弾範囲の外まで詰めて待つ(味方の砲撃に入らない)
      const barraged = a.attritionDrive > 0 && view.fireMissions.some((m) => m.turn === view.turn && distance(m.target, o) <= ctx.rules.combat.indirectImpactRadiusM);
      const dest = barraged ? standoff(u.pos, o, ctx) : { x: o.x, y: o.y };
      const enemyHeld = !!holder && holder !== view.side;
      // 持続できる攻勢:動揺した部隊は攻めるのをやめて下がり、立て直す(押し続けるのは遮二無二の突撃のときだけ)。
      // 押し続けると、崩れるまで撃たれて損害が膨らむ
      const shaken = u.morale < ctx.rules.morale.shakenBelow;
      if (shaken && enemyHeld && !(plan && plan.objectiveId === o.id && plan.allOut) && !requiredByMe(o.id)) continue;
      if (plan && plan.objectiveId === o.id && plan.slots.has(u.id)) {
        if (shaken && !plan.allOut) continue;
        // 総攻撃:集結点で待つ → 砲撃の着弾中は着弾範囲の外で待つ → 強襲が効いているターンに突入
        // 点は上げる(集結の途中で別の目標に気が移らないように)。勝ち目の見積もり(odds)は集結した全体で戦うので使わない
        const role = assaultRole(u, plan, ctx);
        // 取りついた部隊:遮二無二の突撃ならその場で強襲に切り替え、持続できる攻勢なら標準の姿勢のまま詰める
        const at =
          role === "storm" || (role === "press" && !plan.allOut)
            ? { x: o.x, y: o.y }
            : role === "press"
              ? { ...u.pos }
              : role === "wait"
                ? standoff(u.pos, o, ctx)
                : plan.slots.get(u.id)!;
        const via = role === "ring" ? plan.via.get(u.id) : undefined;
        out.push({ kind: "seize", objectiveId: o.id, dest: at, score: value * near(o) * 1.5 * restraint, enemyHeld, role, allOut: plan.allOut, ...(via ? { via } : {}) });
        continue;
      }
      out.push({ kind: "seize", objectiveId: o.id, dest, score: value * near(o) * odds * 1.2 * restraint, enemyHeld });
    }
  }

  // 近くに見えている敵を側面から攻める(自分より弱そうなとき)。敵陣の奥へは行かない。
  // 勝利条件で撃破を狙う兵科の敵(護送する部隊など)は、遠くても強そうでも狙う
  const prey = new Set((victory?.victory.conditions ?? []).flatMap((x) => (x.type === "unitLoss" && x.branch ? [x.branch] : [])));
  for (const c of a.threats) {
    const hunt = c.branch !== undefined && prey.has(c.branch);
    if (c.currentLevel === 0 || dist(c.pos) > (night ? NIGHT_ATTACK_WITHIN_M : ENGAGE_WITHIN_M * (hunt ? PREY_RANGE : 1))) continue;
    const est = c.estimatedStrength ?? 0.7;
    // 夜襲は、近くにいる、はっきり弱い敵にだけ仕掛ける
    if (!hunt && est > ready * (night ? 0.6 : 1.2 - config.caution * 0.6)) continue;
    const standoff = night ? 300 : Math.min(directRange(u.toe, ctx) * 0.6, 800);
    const at = (deg: number) => {
      const rad = (deg * Math.PI) / 180;
      return clampToMap({ x: c.pos.x + Math.sin(rad) * standoff, y: c.pos.y + Math.cos(rad) * standoff }, ctx);
    };
    // 向きが分かっていれば、左右の側面のうち自分に近い方へ回り込む(同じ距離なら自陣営の後方に近い方。
    // 敵と同じ地点にいるときに左右を固定で選ぶと、鏡写しの状況で左右が入れ替わるため)。分からなければ正対する
    const dest =
      c.facing === undefined
        ? at(bearing(c.pos, u.pos))
        : [at(c.facing + 90), at(c.facing - 90)].sort((p, q) => dist(p) - dist(q) || distance(p, a.rear) - distance(q, a.rear))[0]!;
    // 勝利条件に敵の損耗があれば、側面攻撃も積極的に
    out.push({
      kind: "engage",
      contactId: c.contactId,
      dest,
      score: a.engageScale * near(c.pos) * Math.max(0.3, ready - est + 0.5) * (1 + a.attritionDrive) * (1 - a.preserveDrive) * (hunt ? PREY_BONUS : 1),
    });
  }

  if (!night) out.push(...pursueAndEncircle(u, ready, a, view, ctx), ...assaultAfterBarrage(u, ready, a, view, ctx), ...counterattack(u, ready, a, ctx));

  // 片翼包囲を嫌う:戦力が大きく劣っていなければ、回り込んでくる敵と翼の端の間へ部隊を回してふさぐ。
  // 勝利条件に欠かせない目標の中で守っている部隊は動かさない。大きく劣っていれば、囲まれる前に下がる方(下の breakout)に任せる
  const garrison = ctx.scenario.objectives.some((o) => requiredByMe(o.id) && distance(u.pos, o) <= o.radiusM);
  if (!night && !garrison && front && front.ratio >= FLANK_GUARD_MIN_RATIO) {
    for (const f of front.flanks) {
      const need = Math.min(FLANK_GUARD_MAX, Math.max(1, Math.ceil(f.strength / FLANK_GUARD_PER_UNIT)));
      const score = a.engageScale * FLANK_GUARD_SCORE * Math.min(2, f.strength) * ready * (1 / (1 + dist(f.guard) / FLANK_GUARD_HALF_M)) * (1 - 0.5 * a.preserveDrive);
      out.push({ kind: "flank", flank: f.side, dest: f.guard, score, need });
    }
  }

  // 弱っていれば、自陣営の集積所(なければ後方)へ下がって休む。慎重なほど早く。
  // 戦力は補充されないので、判断は主に回復できるもの(士気・制圧・弾薬)で行う
  const m = ctx.rules.morale;
  const shaken = u.morale < m.shakenBelow + 0.1 * config.caution;
  const spent = u.strength < 0.25 + 0.1 * config.caution;
  const dry = u.ammo < 0.1 && a.threats.length > 0;
  const pinned = u.suppression > 0.7 - 0.2 * config.caution;
  const exhausted = u.fatigue > 0.8 - 0.1 * config.caution;
  // 消耗を抑えたい陣営は、近くに敵がいれば後方へ下がって距離を取る。
  // ただし勝利条件に欠かせない目標を守っている部隊は下がらない(目標を明け渡すと勝てないため)
  const guarding = ctx.scenario.objectives.some((o) => requiredByMe(o.id) && distance(u.pos, o) <= PRESERVE_GUARD_M);
  if (a.preserveDrive > 0 && !guarding && threatNear(u.pos, a.threats, PRESERVE_KEEP_AWAY_M) > 0) {
    out.push({ kind: "withdraw", dest: a.restPoint, score: 10 * a.preserveDrive });
  }
  // 消耗した部隊(動揺・戦力が尽きかけ)は、攻める点を大きく下げ、下がって立て直す方を選ばせる。
  // 消耗した大隊を攻撃に戻し続けると、崩れるまで撃たれて全滅する。押し続けるのは遮二無二の突撃のときだけ。
  // 守り(陣地に入っている部隊)は下げない(持ち場を空けると、そこから崩れる)
  if (shaken || spent) {
    for (const x of out) {
      if (x.kind === "withdraw" || x.kind === "hold" || (x.kind === "seize" && x.allOut)) continue;
      x.score *= WORN_DOWN_FACTOR;
    }
  }
  // 遮二無二の突撃に加わっている部隊は、制圧されただけでは下がらない(砲撃の下を押し切る。第一次大戦の塹壕の攻撃で、
  // 集結点で撃たれて下がるのを繰り返し、突入できなかった)。動揺・戦力の尽きかけ・弾切れ・疲れ切りでは下がる
  const storming = out.some((x) => x.kind === "seize" && x.allOut);
  const pinnedBack = pinned && !storming;
  if (shaken || spent || dry || pinnedBack || exhausted) {
    const dest = a.restPoint;
    const urgency = (shaken ? 1 : 0) + (spent ? 1 : 0) + (dry ? 1 : 0) + (pinnedBack ? 0.5 : 0) + (exhausted ? 0.5 : 0);
    out.push({ kind: "withdraw", dest, score: 10 * urgency * (0.5 + config.caution) });
  }

  // 突出を避ける:行き先のまわりに味方より敵が多い攻めの行動は、点を下げる(1部隊だけで敵中へ出ていって囲まれないように)。
  // 総攻撃の段取り(集結・包囲の輪・突入)は、まとまって動くので下げない
  for (const x of out) {
    if (x.kind === "hold" || x.kind === "withdraw" || x.kind === "support" || x.kind === "flank" || (x.kind === "seize" && x.role) || (x.kind === "encircle" && x.hunt)) continue;
    x.score *= exposureFactor(u, x.dest, view.own, a.threats, ctx);
  }
  // 包囲されかけ:抜けられる方向が少なくなったら、空いている方向から後方へ下がる。
  // 勝利条件に欠かせない目標の中で守っている部隊は下がらない(籠城する)
  const breakout = night || garrison ? null : breakoutPoint(u, a.threats, a.rear, ctx);
  if (breakout) out.push({ kind: "withdraw", dest: breakout.dest, score: BREAKOUT_SCORE * breakout.closed * (0.5 + config.caution) });
  return out;
}


/** 伏撃の姿勢でまだ撃っていない部隊が、その場で待つか(近く AMBUSH_HOLD_M に知っている敵か、敵の持つ目標がある) */
function holdsAmbush(u: OwnUnitView, action: Action, a: Assessment, view: SideView, ctx: SimContext): boolean {
  const st = ctx.rules.stances[u.stance];
  if (!st?.revealOnFire || u.revealed || u.routed || action.kind === "withdraw") return false;
  const near = (p: Vec2) => distance(p, u.pos) <= AMBUSH_HOLD_M;
  return a.threats.some((c) => near(c.pos)) || ctx.scenario.objectives.some((o) => !!view.objectives[o.id] && view.objectives[o.id] !== view.side && near(o));
}

/** 兵科どうしの相性の姿勢を取る、相手の距離と、受ける損害の倍率の上限 */
const VERSUS_STANCE_M = 600;
const VERSUS_STANCE_MAX = 0.5;

function toOrder(u: OwnUnitView, action: Action, a: Assessment, view: SideView, ctx: SimContext, night: boolean): UnitOrder | null {
  const nearestEnemy = nearestThreat(action.dest, a.threats);
  const enemyDir = nearestEnemy?.pos ?? a.enemyCentroid;
  const facing = bearing(action.dest, enemyDir);
  const coverAhead = action.kind !== "withdraw" ? suspectCoverOnWay(u, action.dest, a, view, ctx) : null;
  // 撃たれている(制圧を受けている)部隊は、敵が見えていなくても敵の近くにいる(町の中・霧の中)。縦隊で動くと撃ち返せず損害が大きい
  // 敵が持っている目標を近くまで取りに行くときは、守備隊が見えていなくても(生け垣・森の陰)展開したまま進む(縦隊で守備隊にぶつかると撃ち返せない)
  const enemyClose =
    u.suppression > 0.05 ||
    a.threats.some((c) => distance(c.pos, u.pos) < COMBAT_MOVE_WITHIN_M || distance(c.pos, action.dest) < COMBAT_MOVE_WITHIN_M) ||
    (action.kind === "seize" && !!action.enemyHeld && distance(action.dest, u.pos) < COMBAT_MOVE_WITHIN_M) ||
    // 伏撃への用心:敵の近くの森・町を縦隊で抜けない(朝鮮の軍隅里の「ガントレット」。縦隊は伏撃の初撃で大きく崩れる)。
    // 遠い森は、手前まで行軍で寄って展開する(下の stopShort)
    (coverAhead !== null && coverAhead <= SUSPECT_COVER_DEPLOY_M);
  // 怪しい掩蔽が遠い:その手前で止まって展開する
  const stopShort = !enemyClose && !night && coverAhead !== null ? along(u.pos, action.dest, coverAhead - SUSPECT_COVER_STOP_SHORT_M) : null;

  const arrived = distance(u.pos, action.dest) <= ARRIVED_M;
  // 死守は連発すると全軍の士気の回復が遅くなるので、勝利条件に欠かせない目標を守っていて、
  // 敵が迫っているときだけ使う。それ以外の守備は標準
  const lastStandId = Object.entries(ctx.rules.stances).find(([, s]) => s.lastStand)?.[0];
  const victory = sideGoals(ctx, a.side);
  const required = action.kind === "hold" && !!victory && (victory.decisive.required.includes(action.objectiveId) || victory.limited.required.includes(action.objectiveId));
  const threatened = action.kind === "hold" && a.threats.some((c) => distance(c.pos, action.dest) <= LAST_STAND_THREAT_M);
  // 一度死守したら、同じ目標を守っている間は解かない(敵が見えたり消えたりするたびに切り替えると、死守の重みが無駄にたまる)
  const alreadyHolding = u.stance === lastStandId || u.pendingStance === lastStandId;
  // 消耗を抑えたい陣営は死守しない(崩れると戦力を大きく失うため)
  const lastStand = !!lastStandId && a.preserveDrive === 0 && required && arrived && (threatened || alreadyHolding);
  const ambush = !lastStand && wantsAmbush(u, action, a, ctx, arrived);
  // 予備:後方の目標を守っていて近くに敵がいなければ、予備の姿勢で休ませ、反撃に備える
  const reserveId = Object.entries(ctx.rules.stances).find(([, s]) => s.counterattackMultiplier > 1)?.[0];
  // 全周防御で守っている部隊(囲まれた籠城の陣地。輪になった死守も)は、敵が見えなくても予備に替えない
  const cur = ctx.rules.stances[u.stance];
  const ringHolding = !!cur?.ignoresFacing || (!!cur?.whenEncircled?.ignoresFacing && u.encircledTurns > 0);
  const reserve =
    !lastStand && !ambush && !ringHolding && !!reserveId && action.kind === "hold" && !a.threats.some((c) => distance(c.pos, action.dest) <= RESERVE_CLEAR_M) ? reserveId : null;
  const stance =
    lastStand
      ? lastStandId
      : ambush
        ? ambush
        : reserve
          ? reserve
          : action.kind === "counter"
            ? u.pendingStance ?? u.stance
            : (action.kind === "engage" || action.kind === "seize" || action.kind === "pursue") &&
              allOutWorth(action, a, ctx) &&
              assaultNow(
                u,
                // 総攻撃では、砲撃の着弾中(wait)と、守備隊に取りついた部隊(press)が切り替えて突入のターンに効かせる。集結中(stage)は切り替えない。
                // それ以外は、敵が近いか、撃ち合いに行く地点・敵が押さえている目標(見えない守備隊がいる)が近いとき
                action.kind === "seize" && action.role && action.role !== "storm"
                  ? action.role === "wait" || action.role === "press"
                  : a.threats.some((c) => distance(c.pos, u.pos) <= ASSAULT_CONTACT_M) ||
                      ((action.kind === "engage" || (action.kind === "seize" && !!action.enemyHeld)) && distance(action.dest, u.pos) <= ASSAULT_CONTACT_M),
                ctx,
              )
          ? ASSAULT_STANCE
          : "standard";
  // 兵科専用の姿勢(ルールパックで兵科を限った姿勢):
  //  - 突撃隊形(阻止圏の中で速く押し込める姿勢):機甲が敵の押さえる目標・敵へ向かうとき、標準の代わりに使う
  //  - 全周防御(向きの倍率を使わない姿勢。ほかのルールパック向け):目標を守っていて、敵が2方向以上から迫るとき、標準・死守の代わりに使う。
  //    兵科専用の全周防御がなければ、包囲されると輪になる死守を使う
  //    (死守は正面の守りを固めるが、回り込まれた側面・背後には脆いまま)
  const own = (pick: (st: SimContext["rules"]["stances"][string]) => boolean) =>
    Object.entries(ctx.rules.stances).find(([, st]) => st.branches?.includes(u.branch) && !st.requires && pick(st))?.[0];
  const attacking = (action.kind === "seize" && !!action.enemyHeld) || action.kind === "engage" || action.kind === "pursue";
  const wedge = stance === "standard" && attacking && !night ? own((st) => st.zoneSpeedMultiplier > 1 && st.effectTurns === undefined) : undefined;
  // すでに包囲されている部隊(encircledTurns)は、見えている敵の向きが変わっても全周防御を続ける(死守と行ったり来たりすると、切替のターンに包囲の士気を大きく失う)
  const besieged = action.kind === "hold" && (surrounded(action.dest, a) || u.encircledTurns > 0);
  // 輪になる死守(ユーザー判断:死守の部隊は包囲されると自動で輪になる。全周防御の姿勢をまとめた):兵科専用の全周防御がなければ、
  // 囲まれかけた守備隊は死守する(消耗を抑えたい陣営はしない)
  const ringLastStand =
    !!lastStandId && !!ctx.rules.stances[lastStandId]!.whenEncircled?.ignoresFacing && a.preserveDrive === 0 && arrived ? lastStandId : undefined;
  const ringed = (stance === "standard" || stance === lastStandId) && besieged ? (own((st) => st.ignoresFacing) ?? ringLastStand) : undefined;
  // 浸透(条件のある姿勢。練度・装備品を満たす歩兵):敵の押さえる目標・敵へ向かうとき、標準の代わりに使う
  const infiltrate =
    !wedge && stance === "standard" && attacking && !night
      ? Object.entries(ctx.rules.stances).find(([id, st]) => st.slipsUnseen && (!st.branches || st.branches.includes(u.branch)) && !stanceRequirementError(u, id, ctx))?.[0]
      : undefined;
  let usableStance = wedge ?? infiltrate ?? ringed ?? (stance in ctx.rules.stances ? stance : ctx.rules.defaultStance);
  // 兵科どうしの相性の姿勢(方陣・杭・槍の密集):その姿勢で受ける損害が小さくなる兵科の敵(騎兵)が近くに見えていて、
  // 死守・伏撃でなければ、その場でその姿勢を取る(動けない姿勢なので、動く命令のときは下で標準に戻る)
  if (!lastStand && !ambush && !night) {
    const near = a.threats.filter((c) => !!c.branch && distance(c.pos, u.pos) <= VERSUS_STANCE_M);
    const guard = own((st) => near.some((c) => (st.damageTakenFromBranch[c.branch!] ?? 1) <= VERSUS_STANCE_MAX));
    if (guard && (arrived || action.kind === "hold")) usableStance = guard;
  }

  const order: UnitOrder = { unitId: u.id };
  // 夜は、目的地つきの命令を出さないと動かないので、同じ目的地でも出し直す
  const goingThere = !night && u.route.length > 0 && distance(u.route[u.route.length - 1]!, action.dest) <= ARRIVED_M;
  if (stopShort && !arrived) {
    // 手前で止まって展開する(すでにそこへ向かっていれば出し直さない)
    const there = u.route.length > 0 && distance(u.route[u.route.length - 1]!, stopShort) <= 300;
    if (!there) {
      order.waypoints = [stopShort];
      order.facingOnArrival = bearing(stopShort, action.dest);
      order.moveMode = "march";
      order.deployAfterStop = true;
    }
  } else if (arrived) {
    if (u.route.length > 0) order.waypoints = [];
    if (u.formation === "column") order.deployAfterStop = true;
  } else if (!goingThere) {
    // 包囲の位置へは、目標の近くを突っ切らないよう外回りを経由する
    order.waypoints = action.kind === "seize" && action.via ? [action.via, action.dest] : [action.dest];
    order.facingOnArrival = facing;
    // 敵が近ければ、前進も撤退も展開したまま(撃たれながら縦隊で下がると、接敵で止まって展開し直すのを繰り返し、撃ち返せずに損害が膨らむ)。
    // 夜は、夜襲だけが戦闘移動で、ほかは浸透移動(行軍)
    order.moveMode = night
      ? action.kind === "engage"
        ? "combat"
        : "march"
      : !enemyClose
        ? "march"
        : "combat";
    order.deployAfterStop = action.kind !== "withdraw";
  } else if (coverAhead !== null && enemyClose && u.moveMode === "march") {
    // 行軍のまま怪しい森に近づいた:展開して進む
    order.moveMode = "combat";
  }
  // 接近の隊形(ルールパックの姿勢の approach。ナポレオン戦争の大隊の縦隊):敵が接敵の距離より遠い間は、この隊形で速く寄り、
  // 近づいてから横隊(既定の姿勢)・突撃縦隊に替える。横隊のまま遠くから進むと遅く、向きを変えるたびに正面の変換で止まる
  const approachId = approachStance(u, ctx);
  const moving = (order.waypoints?.length ?? 0) > 0 || (u.route.length > 0 && !arrived);
  if (approachId && !night && moving && !lastStand && !ambush && action.kind !== "withdraw") {
    const nearest = Math.min(Infinity, ...a.threats.filter((c) => !c.destroyed && !c.routed).map((c) => distance(c.pos, u.pos)));
    if (nearest > ctx.rules.contactRangeM && (usableStance === ctx.rules.defaultStance || usableStance === ASSAULT_STANCE)) usableStance = approachId;
  }
  // 動かない姿勢(死守・伏撃)のまま動かそうとしているなら、動ける姿勢に切り替える(切替中は標準扱いで動ける)
  if ((order.waypoints?.length ?? 0) > 0 && ctx.rules.stances[usableStance]!.immobile) usableStance = ctx.rules.defaultStance;
  if (usableStance !== u.stance && usableStance !== u.pendingStance) order.stance = usableStance;

  // 騎兵への備え(方陣など、ある兵科から受ける損害が小さい動けない姿勢があるとき):敵の騎兵が見えていれば、
  // 「その兵科の敵が近づいたら、その姿勢を取る」条件付き命令を前もって出しておく(ターンの途中の騎兵の突撃に間に合う)。損害で下がる命令より先
  const versus = cavalryGuard(u, a, ctx);
  if (versus && !lastStand && !night && u.conditional?.then.stance !== versus.stance) {
    order.conditional = { when: { type: "enemyDetected", withinM: CAVALRY_GUARD_M, branches: versus.branches }, then: { stance: versus.stance } };
  }
  // 予備:控えている間は、敵が近づいたら逆襲に出る条件付き命令を出しておく(ターンの途中で出てきた敵を、予備の反撃の力で叩く)。
  // 予備をやめたら取り消す(攻めに出た部隊が、途中で近くの敵を追い始めないように)
  const counterReady = !!u.conditional?.then.counterattack;
  if (reserve && !night && !order.conditional && !counterReady) {
    order.conditional = { when: { type: "enemyDetected", withinM: RESERVE_COUNTER_M }, then: { counterattack: true } };
  } else if (!reserve && counterReady && !order.conditional) {
    order.conditional = null;
  }
  // 守備隊は、損害が大きくなったら下がる(死守は踏みとどまる)
  if (action.kind === "hold" && !lastStand && !reserve && !(u.conditional && !counterReady) && !order.conditional) {
    // 伏撃など動かない姿勢でも下がれるよう、姿勢も標準に戻す(切替中は標準扱いで動ける)
    order.conditional = {
      when: { type: "strengthBelow", threshold: 0.4 },
      then: { waypoints: [awayFrom(action.dest, enemyDir, 3000, ctx)], moveMode: "march", stance: ctx.rules.defaultStance },
    };
  }
  return Object.keys(order).length > 1 ? order : null;
}

/** 追撃の得意な兵科を決めたルールパックで、それ以外の兵科の追撃の点の倍率 */
const NON_PURSUER_FACTOR = 0.25;

/** 接近の隊形(ルールパックの姿勢の approach)のうち、この部隊の兵科が取れるもの。なければ null */
function approachStance(u: OwnUnitView, ctx: SimContext): string | null {
  for (const [id, st] of Object.entries(ctx.rules.stances)) {
    if (st.approach && !st.immobile && (!st.branches || st.branches.includes(u.branch))) return id;
  }
  return null;
}

/** 騎兵への備えの条件付き命令:敵の騎兵がこの距離に近づいたら方陣を組む */
const CAVALRY_GUARD_M = 800;
/** この距離の内に敵の騎兵が見えていれば、騎兵への備えの条件付き命令を出す */
const CAVALRY_WATCH_M = 3000;

/**
 * 騎兵への備え:この部隊の兵科が取れる、動けない姿勢のうち、見えている敵の兵科から受ける損害が VERSUS_STANCE_MAX 以下のもの(方陣)と、
 * その兵科。CAVALRY_WATCH_M の内にその兵科の敵が見えていなければ null
 */
function cavalryGuard(u: OwnUnitView, a: Assessment, ctx: SimContext): { stance: string; branches: string[] } | null {
  const near = a.threats.filter((c) => !!c.branch && distance(c.pos, u.pos) <= CAVALRY_WATCH_M);
  if (near.length === 0) return null;
  for (const [id, st] of Object.entries(ctx.rules.stances)) {
    if (!st.immobile || (st.branches && !st.branches.includes(u.branch))) continue;
    const branches = Object.entries(st.damageTakenFromBranch).filter(([, k]) => k <= VERSUS_STANCE_MAX).map(([b]) => b);
    if (branches.length && near.some((c) => branches.includes(c.branch!))) return { stance: id, branches };
  }
  return null;
}

/** 敵の推定戦力(見えている敵の平均)がこれ未満なら、弱っているとみなす */
const WEAK_ENEMY = 0.5;

/**
 * 遮二無二の突撃(強襲)に値するか。強襲は崩れるまでに多くの損害を払うので、払う価値のあるときだけ使い、
 * それ以外は標準の姿勢で持続できる攻勢をかける(崩れそうなら下がる)。
 * - 総攻撃の役割があれば、総攻撃の判断(残りのターンが少ない・守備隊が弱っている)に従う
 * - 追撃:潰走中の敵を叩く好機なので強襲。敵の損耗を狙う陣営も強襲を惜しまない
 * - それ以外の奪取:勝利条件に欠かせない目標で急ぎ度から見て時期が来ている、または行き先の近くの敵が弱っている
 * - 側面攻撃:行き先の近くの敵が弱っている
 */
/** 守る地点に、近くの敵が2方向以上から迫っている(敵の方位の、いちばん大きな切れ目が240度より小さい) */
function surrounded(at: Vec2, a: Assessment): boolean {
  const near = a.threats.filter((c) => !c.destroyed && !c.routed && distance(c.pos, at) <= LAST_STAND_THREAT_M);
  if (near.length < 2) return false;
  const bs = near.map((c) => bearing(at, c.pos)).sort((x, y) => x - y);
  let gap = 360 - (bs[bs.length - 1]! - bs[0]!);
  for (let i = 1; i < bs.length; i++) gap = Math.max(gap, bs[i]! - bs[i - 1]!);
  return gap < 240;
}

function allOutWorth(action: Action, a: Assessment, ctx: SimContext): boolean {
  // 敵の損耗を狙う陣営は、損害を与えること自体が目的なので強襲を惜しまない
  if (action.kind === "pursue" || a.attritionDrive > 0) return true;
  if (action.kind === "seize" && action.role) return !!action.allOut;
  const near = a.threats.filter((c) => c.currentLevel > 0 && c.estimatedStrength !== undefined && distance(c.pos, action.dest) <= ASSAULT_STANDOFF_M + ctx.rules.breakthrough.zoneRadiusM);
  const weak = near.length > 0 && near.reduce((t, c) => t + c.estimatedStrength!, 0) / near.length < WEAK_ENEMY;
  // 勝利条件に欠かせない目標は、急ぎ度から見て時期が来ていれば
  if (action.kind === "seize" && a.urgent) {
    const victory = sideGoals(ctx, a.side);
    if (victory && (victory.decisive.required.includes(action.objectiveId) || victory.limited.required.includes(action.objectiveId))) return true;
  }
  return weak;
}

/**
 * 強襲に切り替えるか。強襲は切替に1ターンかかり、効くのは effectTurns ターンだけなので、
 * 敵が近く(次のターンに触れそうな距離)なってから切り替える。
 * 切替中・効いている間はそのまま。息切れしたら標準に戻す(戻さないと、次の強襲に使えない)
 */
function assaultNow(u: OwnUnitView, contactNear: boolean, ctx: SimContext): boolean {
  if (!(ASSAULT_STANCE in ctx.rules.stances)) return false;
  if (u.pendingStance === ASSAULT_STANCE) return true;
  if (u.stance === ASSAULT_STANCE && u.pendingStance === null) return !isStanceSpent(u, ctx.rules);
  return contactNear;
}

/**
 * 追撃と包囲の候補(昼だけ)。
 * - 追撃:潰走中の敵(兵種まで見えていれば分かる)の退路の先へ回り込む。潰走中の敵は受ける損害が大きく、
 *   阻止圏も持たないので、追いつけば大きく削れる
 * - 包囲:その場に展開して踏みとどまっている弱った(推定戦力5割未満)敵を、周りの4か所から囲む。近くに味方が3部隊以上いるときだけ
 *   (1〜2部隊では囲めず、目標から部隊を引きはがすだけになる)。
 *   回り込み先が通れない地形・マップの外・ほかの敵の近くなら、そこへは行かない
 */
function pursueAndEncircle(u: OwnUnitView, ready: number, a: Assessment, view: SideView, ctx: SimContext): Action[] {
  const out: Action[] = [];
  const near = (p: Vec2) => 1 / (1 + distance(u.pos, p) / 10000);
  const mobility = mobilityOf(u as Unit, ctx);
  for (const c of a.threats) {
    if (c.currentLevel === 0 || c.destroyed) continue;
    const d = distance(u.pos, c.pos);
    // 勝利条件に敵の損耗があれば、意欲(attritionDrive)に応じて遠くまで、強く追う。
    // 消耗を抑えたいなら(preserveDrive)、追撃・包囲は控える
    const drive = a.attritionDrive;
    const restraint = 1 - a.preserveDrive;
    if (c.routed && d <= PURSUE_WITHIN_M + (PURSUE_WITHIN_ATTRITION_M - PURSUE_WITHIN_M) * drive) {
      const k = Math.max(d, 1);
      const dest = clampToMap({ x: c.pos.x + ((c.pos.x - u.pos.x) / k) * PURSUE_BEYOND_M, y: c.pos.y + ((c.pos.y - u.pos.y) / k) * PURSUE_BEYOND_M }, ctx);
      // 追撃の得意な兵科を決めたルールパック(combat.pursuitByBranch。ナポレオン戦争の騎兵)では、ほかの兵科は深追いしない
      // (歩兵が潰走した敵を地図の端まで追うと、取るべき目標から離れる。追撃は騎兵の仕事)
      const chase = ctx.rules.combat.pursuitByBranch;
      const pursuer = !chase || (chase[u.branch] ?? 1) > 1 ? 1 : NON_PURSUER_FACTOR;
      out.push({ kind: "pursue", contactId: c.contactId, dest, score: a.engageScale * near(c.pos) * ready * (2 + 2 * drive) * restraint * pursuer });
    }
    // 囲むのは、その場に踏みとどまっている敵のうち、弱った敵か、孤立した敵(突出部)。
    // 下がっている敵(縦隊)・潰走中の敵は動き続けて囲めず、目標から部隊を引きはがすだけになる(潰走中の敵は追撃で扱う)
    if (c.routed || c.formation === "column" || c.formation === "deploying") continue;
    const weak = c.estimatedStrength !== undefined && c.estimatedStrength < 0.5 && c.formation === "deployed";
    // 孤立:その敵のまわりに、支える敵(潰走していない)がほとんどいない。近くの味方を集めて数で囲む(選択と集中)
    const support = a.threats.filter((o) => o !== c && !o.routed && distance(o.pos, c.pos) <= ISOLATION_RADIUS_M).length;
    const isolated = support <= ISOLATED_MAX_SUPPORT;
    if (!weak && !isolated) continue;
    const reach = weak ? ENCIRCLE_WITHIN_M : HUNT_WITHIN_M;
    if (d > reach) continue;
    // 囲むには3部隊以上が要る(4か所のうち3か所がふさがれば、残りは阻止圏と地形でふさがりやすい)。
    // 弱っていない孤立した敵は、支える敵の数に応じて、さらに多く集まっていなければ囲まない(相手の2倍+1)
    const helpers = view.own.filter((f) => !f.routed && f.strength > 0 && !isArtillery(f, ctx) && distance(f.pos, c.pos) <= reach).length;
    if (helpers < (weak ? ENCIRCLE_MIN_UNITS : Math.max(ENCIRCLE_MIN_UNITS, 2 * (support + 1) + 1))) continue;
    const bonus = (weak ? 2.5 : HUNT_BONUS) * (1 + drive) * restraint;
    // 4か所は、敵から見て自陣営の方向(正面)を基準に、正面・右・背後・左
    const base = bearing(c.pos, a.rear);
    for (let k = 0; k < 4; k++) {
      const rad = ((base + 90 * k) * Math.PI) / 180;
      // 正面幅が見えていれば、帯の横へ回る分だけ遠くに置く(帯の端から ENCIRCLE_RING_M)
      const half = (c.frontageM ?? 0) / 2;
      const across = c.facing === undefined ? 0 : Math.abs(Math.sin(rad - (c.facing * Math.PI) / 180));
      const ringM = ENCIRCLE_RING_M + half * across;
      const slot = { x: c.pos.x + Math.sin(rad) * ringM, y: c.pos.y + Math.cos(rad) * ringM };
      if (slot.x < 0 || slot.y < 0 || slot.x > ctx.terrain.widthM || slot.y > ctx.terrain.heightM) continue;
      if (terrainSpeed(ctx.terrain.terrainAt(slot), mobility, ctx) <= 0) continue;
      if (a.threats.some((o) => o !== c && distance(o.pos, slot) < ENCIRCLE_SLOT_CLEAR_M)) continue;
      // 同じ点の回り込み先が左右にあるときは、自陣営の後方に近い方を選ぶ(鏡写しの状況で左右を固定しないため)
      const tieBreak = 1 - distance(slot, a.rear) * 1e-9;
      out.push({
        kind: "encircle",
        contactId: c.contactId,
        slotId: `${c.contactId}:${k}`,
        dest: slot,
        score: a.engageScale * near(slot) * ready * bonus * tieBreak,
        // 数をそろえてから囲むので、行き先の突出の見積もりでは下げない
        ...(isolated ? { hunt: true } : {}),
      });
    }
  }
  return out;
}

/**
 * 後手からの一撃。前のターンに動かなかった部隊が、前進してきた敵(前のターンに動いていた。兵種まで見えていれば分かる)
 * へ反撃に出る。反撃の好機には与える損害と突破の力が上がるので、自分より少し強そうな相手でも出る。
 * 消耗を抑えたい陣営は控える
 */
function counterattack(u: OwnUnitView, ready: number, a: Assessment, ctx: SimContext): Action[] {
  if (u.movedLastTurn || u.formation === "column" || ready < 0.5) return [];
  const out: Action[] = [];
  const near = (p: Vec2) => 1 / (1 + distance(u.pos, p) / 10000);
  const c = ctx.rules.counterattack;
  const edge = c.firepowerMultiplier * ctx.rules.stances[u.pendingStance ?? u.stance]!.counterattackMultiplier;
  for (const e of a.threats) {
    if (!e.movedLastTurn || e.currentLevel === 0 || e.routed || distance(u.pos, e.pos) > COUNTER_WITHIN_M) continue;
    const est = e.estimatedStrength ?? 0.7;
    if (est > ready * edge) continue;
    const dest = standoff(u.pos, e.pos, ctx);
    out.push({ kind: "counter", contactId: e.contactId, dest, score: a.engageScale * near(e.pos) * (ready * edge - est + 0.5) * 2 * (1 - a.preserveDrive) });
  }
  return out;
}

/** 目標 target から、自分の側へ ASSAULT_STANDOFF_M だけ手前の地点(着弾範囲の外で、直接射撃が届く距離) */
function standoff(from: Vec2, target: Vec2, ctx: SimContext): Vec2 {
  const d = Math.max(distance(from, target), 1);
  return clampToMap({ x: target.x + ((from.x - target.x) / d) * ASSAULT_STANDOFF_M, y: target.y + ((from.y - target.y) / d) * ASSAULT_STANDOFF_M }, ctx);
}

/**
 * 準備砲撃からの突撃(敵の損耗を狙う陣営だけ)。自軍の砲撃がこのターンに着弾する敵へ、着弾範囲の外
 * (ASSAULT_STANDOFF_M)まで強襲で詰める。砲撃で制圧されている間に距離を詰め、撃ち合いに入る。
 * 自分より強そうな相手でも詰める(陣取った守備隊を削るため)
 */
function assaultAfterBarrage(u: OwnUnitView, ready: number, a: Assessment, view: SideView, ctx: SimContext): Action[] {
  if (a.attritionDrive <= 0) return [];
  const out: Action[] = [];
  const near = (p: Vec2) => 1 / (1 + distance(u.pos, p) / 10000);
  const radius = ctx.rules.combat.indirectImpactRadiusM;
  for (const m of view.fireMissions.filter((x) => x.turn === view.turn)) {
    // 着弾地点にいる見えている敵。いなければ着弾地点そのもの(敵が保持している目標への探り撃ちなど)へ詰める
    const targets = a.threats.filter((c) => !c.destroyed && distance(c.pos, m.target) <= radius).map((c) => ({ id: c.contactId, pos: c.pos }));
    if (targets.length === 0) targets.push({ id: `barrage:${Math.round(m.target.x)},${Math.round(m.target.y)}`, pos: m.target });
    for (const c of targets) {
      if (distance(u.pos, c.pos) > ASSAULT_WITHIN_M) continue;
      const dest = standoff(u.pos, c.pos, ctx);
      out.push({ kind: "engage", contactId: c.id, dest, score: a.engageScale * near(c.pos) * ready * (1 + 2 * a.attritionDrive) });
    }
  }
  return out;
}

/**
 * 伏撃で待ち構えるか。伏撃の姿勢(撃つと露呈し、初撃が強い姿勢)の ID を返す。使わないなら null。
 * - 目標に陣取って守っていて(動かない)、展開している
 * - 敵が近づいてきている(AMBUSH_WATCH_M 以内に見えている)が、まだ撃ち合う距離ではない
 * - 見えている敵がすべて正面にいる(伏撃は側面・背後を突かれると脆い)
 * すでに伏撃に入っているなら、敵が近くても正面にいる限り解かない(切り替えには1ターンかかる)
 */
function wantsAmbush(u: OwnUnitView, action: Action, a: Assessment, ctx: SimContext, arrived: boolean): string | null {
  const id = Object.entries(ctx.rules.stances).find(([, s]) => s.revealOnFire && s.immobile && s.openingFireMultiplier > 1)?.[0];
  // 伏撃の姿勢を取れない大きな部隊(連隊・旅団)は、司令部コマンドの伏撃班で(ambush-team.ts)
  if (!id || action.kind !== "hold" || !arrived || u.formation === "column" || stanceRequirementError(u, id, ctx)) return null;
  // 伏撃が決まる地形か(ユーザー判断で、平地の伏撃は見破られる):隠れた見つかる距離が撃ち始める距離より短い所だけ
  const st = ctx.rules.stances[id]!;
  const terrain = ctx.rules.terrain[ctx.terrain.terrainAt(u.pos)];
  if (st.holdFireBeyondM !== undefined && terrain) {
    const seenAt = ctx.rules.detection.baseRangeM * terrain.concealment * st.signatureMultiplier * terrain.ambushCover;
    if (seenAt >= st.holdFireBeyondM) return null;
  }
  const watching = a.threats.filter((c) => distance(c.pos, u.pos) <= AMBUSH_WATCH_M);
  // 敵がまだ見えていなくても、来る向き(敵の重心)が近くの正面なら、先に伏撃に入っておく(切り替えに1ターンかかるので、見えてからでは遅い)
  if (watching.length === 0) {
    const expected = distance(a.enemyCentroid, u.pos) <= AMBUSH_EXPECT_M && attackAspect(u.pos, u.facing, a.enemyCentroid, ctx.rules.facing) === "front";
    return expected ? id : null;
  }
  const inAmbush = u.stance === id || u.pendingStance === id;
  if (!inAmbush && watching.some((c) => distance(c.pos, u.pos) < AMBUSH_TOO_CLOSE_M)) return null;
  const allInFront = watching.every((c) => attackAspect(u.pos, u.facing, c.pos, ctx.rules.facing) === "front");
  return allInFront ? id : null;
}


/**
 * 攻め手の用心:今の位置から行き先までの直線の道筋(SUSPECT_COVER_AHEAD_M まで)のうち、知っている敵・敵の持つ目標から SUSPECT_COVER_ENEMY_M の内の所に、
 * 伏撃の効く森・町(脇 SUSPECT_COVER_SIDE_M まで)があれば、いちばん近いものまでの距離(m)。なければ null。
 */
function suspectCoverOnWay(u: OwnUnitView, to: Vec2, a: Assessment, view: SideView, ctx: SimContext): number | null {
  const from = u.pos;
  const anchors: Vec2[] = [
    ...a.threats.filter((c) => !c.destroyed).map((c) => c.pos),
    ...ctx.scenario.objectives.filter((o) => !!view.objectives[o.id] && view.objectives[o.id] !== view.side).map((o) => ({ x: o.x, y: o.y })),
  ];
  if (anchors.length === 0) return null;
  const len = distance(from, to);
  const n = Math.max(1, Math.ceil(Math.min(len, SUSPECT_COVER_AHEAD_M) / SUSPECT_COVER_STEP_M));
  const reach = len > 0 ? Math.min(1, SUSPECT_COVER_AHEAD_M / len) : 1;
  const ux = len > 0 ? (to.x - from.x) / len : 0;
  const uy = len > 0 ? (to.y - from.y) / len : 0;
  for (let i = 1; i <= n; i++) {
    const p = { x: from.x + ((to.x - from.x) * reach * i) / n, y: from.y + ((to.y - from.y) * reach * i) / n };
    if (!anchors.some((q) => distance(p, q) <= SUSPECT_COVER_ENEMY_M)) continue;
    for (const side of [0, -SUSPECT_COVER_SIDE_M, SUSPECT_COVER_SIDE_M]) {
      const q = { x: p.x - uy * side, y: p.y + ux * side };
      if (q.x < 0 || q.y < 0 || q.x >= ctx.terrain.widthM || q.y >= ctx.terrain.heightM) continue;
      if (ambushCoverAt(q, ctx)) return distance(from, p);
    }
  }
  return null;
}

/** from から to へ向かって d メートル進んだ点 */
function along(from: Vec2, to: Vec2, d: number): Vec2 {
  const len = distance(from, to);
  if (len <= 0) return from;
  const k = Math.min(1, Math.max(0, d / len));
  return { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k };
}

/**
 * 護送する部隊の命令:送り届ける先(目標)へ、行軍で向かう(着いたら止まって展開する)。
 * 着いていて止まっているなら命令を出さない。戻り値は部隊ID → 命令(すでに向かっていれば命令なしの部隊も入れる)
 */
function convoyOrders(units: readonly OwnUnitView[], view: SideView, ctx: SimContext): Map<string, UnitOrder | null> {
  const out = new Map<string, UnitOrder | null>();
  const v = ctx.scenario.victory[view.side];
  for (const c of v?.conditions ?? []) {
    if (c.type !== "unitReach") continue;
    const u = units.find((x) => x.id === c.unit);
    const o = ctx.scenario.objectives.find((x) => x.id === c.objective);
    if (!u || !o) continue;
    const inside = distance(u.pos, o) <= o.radiusM * 0.6;
    const heading = u.route.length > 0 && distance(u.route[u.route.length - 1]!, o) <= o.radiusM * 0.6;
    out.set(u.id, inside ? (u.route.length > 0 ? { unitId: u.id, waypoints: [] } : u.formation === "column" ? { unitId: u.id, deployAfterStop: true } : null) : heading ? null : { unitId: u.id, waypoints: [{ x: o.x, y: o.y }], moveMode: "march", deployAfterStop: true });
  }
  // 脱出:限定的な勝利に欠かせない、全軍の大半(BREAKOUT_MIN_SHARE 以上)を出口へ送る条件(包囲からの脱出。コルスン)があれば、
  // 出口の範囲の外の部隊はみな最寄りの出口へ向かう。敵が近ければ展開したまま進み、範囲の中の部隊は出口を守ってその場に留まる
  for (const exits of breakoutExits(view.side, ctx)) {
    const outside: { u: OwnUnitView; exit: (typeof exits)[number] }[] = [];
    for (const u of units) {
      if (out.has(u.id)) continue;
      const near = exits.reduce((b, o) => (distance(u.pos, o) - o.radiusM < distance(u.pos, b) - b.radiusM ? o : b));
      if (distance(u.pos, near) <= near.radiusM * 0.8) {
        out.set(u.id, u.route.length > 0 ? { unitId: u.id, waypoints: [] } : u.formation === "column" ? { unitId: u.id, deployAfterStop: true } : null);
        continue;
      }
      outside.push({ u, exit: near });
    }
    // 1本の道に詰まって縦隊のまま敵の線にぶつからないよう、出口へ向かう線に横並びに散らす(BREAKOUT_SPREAD_M おき)。
    // 出口から BREAKOUT_DEPLOY_M の内(敵の線はその間にある)か、敵が近ければ展開したまま進む
    const byExit = new Map<(typeof exits)[number], OwnUnitView[]>();
    for (const { u, exit } of outside) byExit.set(exit, [...(byExit.get(exit) ?? []), u]);
    for (const [exit, us] of byExit) {
      const cx = us.reduce((s, u) => s + u.pos.x, 0) / us.length;
      const cy = us.reduce((s, u) => s + u.pos.y, 0) / us.length;
      const len = Math.hypot(exit.x - cx, exit.y - cy) || 1;
      const side = { x: -(exit.y - cy) / len, y: (exit.x - cx) / len };
      const lateral = (u: OwnUnitView) => (u.pos.x - cx) * side.x + (u.pos.y - cy) * side.y;
      const ordered = [...us].sort((a, b) => lateral(a) - lateral(b));
      ordered.forEach((u, i) => {
        const off = (i - (ordered.length - 1) / 2) * BREAKOUT_SPREAD_M;
        const dest = clampToMap({ x: exit.x + side.x * off, y: exit.y + side.y * off }, ctx);
        const threatened = view.contacts.some((c) => !c.destroyed && distance(c.pos, u.pos) <= COMBAT_MOVE_WITHIN_M);
        const mode = threatened || distance(u.pos, exit) <= BREAKOUT_DEPLOY_M ? "combat" : "march";
        const heading = u.route.length > 0 && distance(u.route[u.route.length - 1]!, dest) <= 500;
        out.set(u.id, heading && u.moveMode === mode ? null : { unitId: u.id, waypoints: [dest], moveMode: mode, deployAfterStop: true });
      });
    }
  }
  return out;
}

/** 脱出とみなす出口の割合の下限(これより小さい突破の条件は、先鋒を通せばよいのでふだんの判断に任せる) */
const BREAKOUT_MIN_SHARE = 0.4;
/** 脱出の部隊を横に散らす間隔と、展開して進み始める出口からの距離(仮置き) */
const BREAKOUT_SPREAD_M = 700;
const BREAKOUT_DEPLOY_M = 9000;

/** 脱出の条件の出口(条件ごとに)。限定的な勝利に欠かせない自陣営の exitShare の下限が BREAKOUT_MIN_SHARE 以上のもの */
function breakoutExits(side: string, ctx: SimContext): { x: number; y: number; radiusM: number }[][] {
  const v = ctx.scenario.victory[side];
  if (!v) return [];
  return v.conditions
    .filter((c) => c.type === "exitShare" && (c.side === undefined || c.side === side) && (c.min ?? 0) >= BREAKOUT_MIN_SHARE && v.limited.requires.includes(c.id))
    .map((c) => (c.type === "exitShare" ? c.objectives.map((id) => ctx.scenario.objectives.find((o) => o.id === id)).filter((o) => o !== undefined) : []))
    .filter((l) => l.length > 0);
}

/**
 * 砲兵:前線から下がった位置に陣取る。撃てる目標があれば動かない。
 * leap があれば躍進:陣地で撃てる砲兵(展開して止まっている)が keep を下回るほどには前へ出さない(下がるのは別)
 */
function artilleryOrder(u: OwnUnitView, a: Assessment, view: SideView, ctx: SimContext, leap: { inBattery: number; keep: number } | null): UnitOrder | null {
  const range = toeIndirectMaxRange(ctx.toes.toes[u.toe]!, ctx.weapons);
  // 撃てる目標:見えている敵と、敵が押さえている目標(霧で敵が見えなくなるたびに陣地を変えると、撃てない時間ばかりになる)
  const enemyHeld = ctx.scenario.objectives.filter((o) => {
    const h = view.objectives[o.id];
    return h !== undefined && h !== null && h !== view.side;
  });
  // 守る目標(自陣営が押さえていて、勝利条件に欠かせないもの)が射程内なら、敵が見えなくても前へ出ない(守備隊を支える砲兵の陣地)
  const goals = sideGoals(ctx, view.side);
  const guarded = ctx.scenario.objectives.filter((o) => view.objectives[o.id] === view.side && !!goals && (goals.decisive.required.includes(o.id) || goals.limited.required.includes(o.id)));
  const inRange =
    a.threats.some((c) => distance(c.pos, u.pos) <= range) || enemyHeld.some((o) => distance(o, u.pos) <= range) || guarded.some((o) => distance(o, u.pos) <= range * 0.5);
  const tooClose = a.threats.some((c) => distance(c.pos, u.pos) < 3000);
  if (inRange && !tooClose) {
    if (u.route.length > 0) return { unitId: u.id, waypoints: [] };
    return u.formation === "column" ? { unitId: u.id, deployAfterStop: true } : null;
  }
  // 敵が近すぎれば下がり、遠すぎれば前へ(敵から射程の半分の距離へ)
  const dest = tooClose ? awayFrom(u.pos, a.enemyCentroid, 3000, ctx) : toward(a.enemyCentroid, a.rear, range * 0.5, ctx);
  if (u.route.length > 0 && distance(u.route[u.route.length - 1]!, dest) <= 500) return null;
  if (!tooClose && leap && u.formation === "deployed" && u.route.length === 0) {
    if (leap.inBattery - 1 < leap.keep) return null;
    leap.inBattery -= 1;
  }
  return { unitId: u.id, waypoints: [dest], moveMode: "march", deployAfterStop: true, facingOnArrival: bearing(dest, a.enemyCentroid) };
}

/** from から to の方向へ d メートル進んだ点 */
function toward(from: Vec2, to: Vec2, d: number, ctx: SimContext): Vec2 {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  return clampToMap({ x: from.x + (dx / len) * Math.min(d, len), y: from.y + (dy / len) * Math.min(d, len) }, ctx);
}

/**
 * 砲撃要請:撃てる砲兵ごとに、射程内で最も価値の高い敵へ。
 * 着弾は次ターンなので、味方の近く(着弾半径 + 余裕)には撃たない(誤射を避ける)。
 */
/** 勝利条件で撃破を狙う兵科の敵を攻める点の倍率と、狙いに行く距離の倍率(仮置き) */
const PREY_BONUS = 4;
const PREY_RANGE = 2;

/** 味方のそばへの防御射撃を許す、味方の陣地の段の下限(仮置き) */
const DF_MIN_ENTRENCHMENT = 2;

/** 標定した敵の砲兵を撃つ価値の倍率(仮置き) */
const COUNTER_BATTERY_BONUS = 1.5;

function fireMissions(view: SideView, a: Assessment, ctx: SimContext, plan: AssaultPlan | null = null): HqCommand[] {
  const cmds: HqCommand[] = [];
  const busy = new Set(view.fireMissions.map((m) => m.unitId));
  // 対砲兵戦:前のターンに撃たれた砲兵は、砲撃を要請できない
  if (ctx.rules.combat.counterBattery?.blockWhenUnderFire) for (const u of view.own) if (u.underFire) busy.add(u.id);
  // 射撃の規律(ユーザー判断 2026-12。砲弾を分ける時代だけ):砲弾がほとんどない砲兵は撃たない
  const shellsOn = !!ctx.rules.supply.shells;
  if (shellsOn) for (const u of view.own) if (u.indirectAmmo < SHELL_EMPTY_BELOW) busy.add(u.id);
  // 総攻撃の準備砲撃:届く砲兵(展開済み・予約なし)をすべて目標へ
  if (plan?.requestBarrage) {
    for (const u of [...view.own].sort((x, y) => (x.id < y.id ? -1 : 1))) {
      if (u.strength <= 0 || u.routed || !isArtillery(u, ctx) || u.formation !== "deployed" || busy.has(u.id)) continue;
      if (distance(u.pos, plan.target) > toeIndirectMaxRange(ctx.toes.toes[u.toe]!, ctx.weapons)) continue;
      busy.add(u.id);
      cmds.push({ side: view.side, type: "fireMission", unitId: u.id, target: { ...plan.target } });
    }
  }
  // 総攻撃の目標のまわりは、段取りに合わせて撃つ(突入する味方の上に落とさない)ので、ほかの理由では撃たない
  const nearPlan = (p: Vec2) => !!plan && distance(p, plan.target) <= ctx.rules.combat.indirectImpactRadiusM + ctx.rules.breakthrough.zoneRadiusM;
  // 味方の近くには撃たない。敵の損耗を狙う陣営は、着弾範囲のすぐ外の味方までは許す(危険を承知の近接支援。
  // 突撃する部隊は着弾範囲の外で止まり、阻止圏の縁より内へは入らないため)
  const safety = ctx.rules.combat.indirectImpactRadiusM + (a.attritionDrive > 0 ? DANGER_CLOSE_MARGIN_M : 800);
  // 陣地にこもって動かない味方(防御射撃の計画がある守備隊)のそばには、着弾範囲のすぐ外まで撃つ
  const closeSafety = ctx.rules.combat.indirectImpactRadiusM + DANGER_CLOSE_MARGIN_M;
  const dugIn = (f: OwnUnitView) => f.entrenchment >= DF_MIN_ENTRENCHMENT && f.route.length === 0 && !f.routed;
  // 敵の損耗を狙う陣営は、敵が保持している目標(保持者は公開)も、見えていなくても撃つ(敵がいるはずの場所への探り撃ち)
  const heldByEnemy =
    a.attritionDrive > 0
      ? ctx.scenario.objectives
          .filter((o) => { const h = view.objectives[o.id]; return h !== undefined && h !== null && h !== view.side; })
          .map((o) => ({ contactId: `objective:${o.id}`, pos: { x: o.x, y: o.y }, estimatedStrength: 0.7, currentLevel: 1, formation: "deployed" as const }))
      : [];
  /** 目標ごとの、撃つと決めた砲兵の数 */
  const taken = new Map<string, number>();
  // 集中射撃:同じ目標に n 個目の砲兵を足したときの、1ターン全体での増え方(撃ち始めの間だけ上乗せがある)。
  // 1個目は1。上乗せのぶん、新しい目標より、すでに撃っている目標に重ねる方が得になることがある
  const mf = ctx.rules.combat.massedFire;
  const opening = mf ? Math.min(1, mf.firstMinutes / (ctx.turnSeconds / 60)) : 0;
  const totalOf = (n: number) => (n <= 0 ? 0 : n * (1 + (Math.min(mf?.max ?? 1, 1 + (mf?.perExtraBattery ?? 0) * (n - 1)) - 1) * opening));
  const marginal = (already: number) => (mf ? totalOf(already + 1) - totalOf(already) : already > 0 ? 0 : 1);
  for (const u of [...view.own].sort((x, y) => (x.id < y.id ? -1 : 1))) {
    if (u.strength <= 0 || u.routed || !isArtillery(u, ctx)) continue;
    if (busy.has(u.id)) continue;
    const range = toeIndirectMaxRange(ctx.toes.toes[u.toe]!, ctx.weapons);
    // 砲弾が少ない砲兵は、味方に迫っている今見えている敵にだけ撃つ(見えていない目標への探り撃ち・古い情報の目標には撃たない)
    const sparing = shellsOn && u.indirectAmmo < SHELL_RESERVE;
    let target: { pos: Vec2; value: number; id: string } | null = null;
    for (const c of [...a.threats, ...heldByEnemy]) {
      const already = taken.get(c.contactId) ?? 0;
      if (marginal(already) <= 0 || distance(c.pos, u.pos) > range || nearPlan(c.pos)) continue;
      if (sparing) {
        if (c.contactId.startsWith("objective:") || c.currentLevel <= 0) continue;
        if (!view.own.some((f) => !isArtillery(f, ctx) && f.strength > 0 && distance(f.pos, c.pos) <= SHELL_RESERVE_THREAT_M)) continue;
      }
      // 見えている敵と同じ場所の目標は二重に数えない
      if (c.contactId.startsWith("objective:") && a.threats.some((t) => distance(t.pos, c.pos) <= ctx.rules.combat.indirectImpactRadiusM)) continue;
      if (view.own.some((f) => distance(f.pos, c.pos) < (dugIn(f) ? closeSafety : safety))) continue;
      // 価値:推定規模 × 自陣営の目標への近さ × 情報の新しさ
      const nearObjective = Math.max(0, ...ctx.scenario.objectives.map((o) => 1 / (1 + distance(o, c.pos) / 3000)));
      const fresh = c.currentLevel > 0 ? 1 : 0.5;
      // 敵の損耗を狙う陣営は、その場に陣取った敵で、砲撃の後に味方が攻め込めるもの(機動部隊が近くにいる)を優先する
      const dug = c.formation === "deployed" ? 1 : 0;
      const supported = view.own.some((f) => !isArtillery(f, ctx) && !f.routed && f.strength > 0 && distance(f.pos, c.pos) <= ASSAULT_WITHIN_M) ? 1 : 0;
      const preparation = 1 + a.attritionDrive * (dug + supported);
      // 対砲兵戦:標定した敵の砲兵は、黙らせれば砲撃を止められるので優先する
      const branch = "branch" in c ? c.branch : undefined;
      const battery = branch !== undefined && ctx.branches.branches[branch]?.symbol === "artillery" ? COUNTER_BATTERY_BONUS : 1;
      const value = (c.estimatedStrength ?? 0.7) * (0.5 + nearObjective) * fresh * preparation * battery * marginal(already);
      if (!target || value > target.value) target = { pos: c.pos, value, id: c.contactId };
    }
    if (target) {
      taken.set(target.id, (taken.get(target.id) ?? 0) + 1);
      cmds.push({ side: view.side, type: "fireMission", unitId: u.id, target: { ...target.pos } });
    }
  }
  cmds.push(...preparatoryBarrage(view, ctx, new Set([...busy, ...cmds.map((c) => (c as { unitId: string }).unitId)]), safety));
  return cmds;
}

/** 準備砲撃をするターン(始めから。仮置き) */
export const PREP_BARRAGE_TURNS = 2;

/**
 * 準備砲撃(ユーザー判断 2026-12。docs/research/support-points.md):始めの持ち点(rules.supportPointsStart)を配られた陣営は、
 * 始めの PREP_BARRAGE_TURNS ターン、まだ撃つ敵の見えない砲兵で、知っている敵の陣地を撃つ。
 * 狙うのは前もって標定した地点(rules.preRegistered)と敵の持つ目標(持ち主は公開)。
 * 味方の前線に近い所から、砲兵を目標に均して割り振る(第1線を広く叩く)。味方の近くには撃たない
 */
function preparatoryBarrage(view: SideView, ctx: SimContext, busy: ReadonlySet<string>, safety: number): HqCommand[] {
  if (!((ctx.scenario.supportPointsStart?.[view.side] ?? 0) > 0) || view.turn > PREP_BARRAGE_TURNS) return [];
  const front = view.own.filter((f) => !isArtillery(f, ctx) && f.strength > 0 && !f.routed);
  const points = [
    ...(ctx.scenario.preRegistered[view.side] ?? []),
    ...ctx.scenario.objectives.filter((o) => { const h = view.objectives[o.id]; return h !== undefined && h !== null && h !== view.side; }),
  ]
    .map((p) => ({ x: p.x, y: p.y }))
    .filter((p) => !view.own.some((f) => distance(f.pos, p) < safety));
  if (points.length === 0) return [];
  const depth = (p: Vec2) => Math.min(Infinity, ...front.map((f) => distance(f.pos, p)));
  const assigned = points.map(() => 0);
  const cmds: HqCommand[] = [];
  for (const u of [...view.own].sort((x, y) => (x.id < y.id ? -1 : 1))) {
    if (u.strength <= 0 || u.routed || !isArtillery(u, ctx) || busy.has(u.id)) continue;
    if (ctx.rules.supply.shells && u.indirectAmmo < SHELL_RESERVE) continue;
    const range = toeIndirectMaxRange(ctx.toes.toes[u.toe]!, ctx.weapons);
    let best = -1;
    for (let i = 0; i < points.length; i++) {
      if (distance(u.pos, points[i]!) > range) continue;
      if (best < 0 || assigned[i]! < assigned[best]! || (assigned[i] === assigned[best] && depth(points[i]!) < depth(points[best]!))) best = i;
    }
    if (best < 0) continue;
    assigned[best]! += 1;
    cmds.push({ side: view.side, type: "fireMission", unitId: u.id, target: { ...points[best]! } });
  }
  return cmds;
}

/** 命令の最後の経由点(と条件付き命令の経由点)が、その部隊の入れる地形か */
function reachableDestination(o: UnitOrder, view: SideView, ctx: SimContext): boolean {
  const u = view.own.find((x) => x.id === o.unitId);
  if (!u) return true;
  const toe = ctx.toes.toes[u.toe];
  const mobility = toe?.amphibious ? "amphibious" : (toe?.supply.fuelPerKmT ?? 0) > 0 ? "vehicle" : "foot";
  const ok = (p: { x: number; y: number } | undefined) => !p || terrainSpeed(ctx.terrain.terrainAt(p), mobility, ctx) > 0;
  return ok(o.waypoints?.at(-1)) && ok(o.conditional?.then.waypoints?.at(-1));
}
