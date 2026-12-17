import { activeComms, commsDelayMinutes, commsGapM, hasRadio } from "./comms.js";
import type { SeaStopReason } from "./sea/turn-stop.js";
import type { Squadrons } from "./sea/squadron.js";
import type { TaskForces } from "./sea/taskforce.js";
import type { AirForceState, AirOpsState } from "./airops/plan.js";
import { contactView, type ContactView } from "./intel.js";
import type { DetectionLevel } from "./detection.js";
import { cloneObstacle, clonePontoon, engineerCapacityT, engineerManpower, onlyOrganicEngineers, type EngineerTask, type EngineerWork, type Obstacle, type Pontoon } from "./engineering.js";
import type { GameState, HqEvent, PublicEvent, StrikeReport, TrackPoint, TurnEvent, TurnResult } from "./turn.js";
import type { Factor } from "./combat.js";
import type { Aspect } from "./facing.js";
import type { Depot } from "./depot.js";
import type { AirMission, AirPools, FireMission, Interdiction, NavalMission } from "./hq.js";
import type { SupplyRoute } from "./resupply.js";
import type { Unit } from "./unit.js";
import type { SimContext } from "./context.js";
import type { Vec2 } from "./geometry.js";
import { patrolRangeOf } from "./patrol.js";

/**
 * 霧のフィルタ(設計ルール3)。サーバーはこれを通したものだけをクライアントに送る。
 * 敵部隊の本当のIDは出さず、陣営ごとの contactId に置き換える。
 */
/** 自軍部隊。敵の本当のIDを含む内部項目は外す */
export type OwnUnitView = Omit<Unit, "inContactWith">;

export interface SideView {
  side: string;
  turn: number;
  time: number;
  /** 海戦の可変長のターンで、今のターンのうちもう解いた秒数と、途中で止まった理由 */
  turnElapsedSec?: number;
  stoppedBy?: SeaStopReason;
  /** 自陣営の航空司令部(飛行隊の機数・哨戒の空域・上空援護・要請の残り・今日の計画) */
  airOps?: AirOpsState;
  /** 見えている敵の編隊(位置・任務の見当・機数の見当) */
  enemyFlights?: { id: string; pos: { x: number; y: number }; mission: string; aircraft: number }[];
  /** 自陣営の海戦の戦隊(交戦の目標は接触の ID に替えてある) */
  squadrons?: Squadrons;
  /** 自陣営の任務部隊(配備・役割・届く前の信号) */
  taskForces?: TaskForces;
  own: OwnUnitView[];
  /** 自軍の集積所だけ。敵の集積所は見せない */
  depots: Depot[];
  /** 自陣営が予約した砲撃 */
  fireMissions: FireMission[];
  /** 自陣営の標定した地点(弾着観測。前もって標定した地点と、観測して撃った地点) */
  registrations?: { x: number; y: number }[];
  /** 自陣営の「死守の重み」(次のターンの始めの値) */
  lastStand: number;
  /** 自陣営の損耗率(正確な値)。敵の損耗率は見せない(霧の内側から estimateEnemyLoss で見積もる) */
  ownLoss: number;
  /** 自陣営が予約した空襲・空輸と、今日の残りの出撃回数 */
  airMissions: AirMission[];
  airSortiesLeft: AirPools;
  /** 自陣営の残りの編隊の数 */
  airGroups: { fighters: number; attack: number };
  /** 空域ごとの自陣営の制空権の割合(0〜1。両陣営に公開の情報)。airSectorKeys の順(南の行から、西から東へ) */
  airControl: number[];
  /** 自陣営の補給線への攻撃で、効果が続いているもの */
  interdictions: Interdiction[];
  /** 自陣営の、待機中の空挺部隊のID */
  airborneReady: string[];
  /** 自陣営が予約した艦砲射撃と、今日の残りの回数 */
  navalMissions: NavalMission[];
  navalLeft: number;
  /** 自軍部隊の補給路(部隊ID → 補給路。つながっていた部隊だけ) */
  supplyRoutes: Record<string, SupplyRoute>;
  /** 今日の残りの斥候の回数(省略は満タン = ルールパックの patrol.perDay) */
  patrolsLeft?: number;
  /** 持ち越した支援ポイント(このターンの分を足す前。省略は始めの持ち点。使えるのは supportAvailable で) */
  supportBank?: number;
  /** 自軍の部隊ごとの斥候の進出距離(m。viewForSide に ctx を渡したときだけ) */
  patrolRanges?: Record<string, number>;
  /** 自陣営の工兵の作業の人手(工兵の要素のある部隊だけ。人)と工兵資材の携行の上限(トン) */
  /** organic:常設の工兵小隊だけの部隊のときの、できる作業と1回の線の長さの上限 */
  engineers?: Record<string, { manpower: number; capacityT: number; organic?: { tasks: EngineerTask[]; maxLengthM: number } }>;
  /** 自軍の部隊の段列の足と、中の偵察の要素の足(編制表の trains・要素の recon。どちらかを持つ部隊だけ。docs/research/organic-recon-trains.md) */
  /**
   * comms=連絡(仮実装。ルールパックの comms):radio=無線あり、gapM=伝令が後ろの線へ届くまでの距離、delayMin=観測射撃の修正の遅れ(分)
   */
  support?: Record<string, { trains?: "motor" | "horse" | "porter"; recon?: "horse" | "bicycle" | "motor"; comms?: { radio?: boolean; gapM: number; delayMin: number } }>;
  /** 出ていて、まだ報告の届かない自陣営の斥候 */
  patrolsOut?: { unitId: string; target: Vec2; reachM: number; reportAt: number }[];
  /** 自陣営が引いた秘密の副目標の ID(シナリオの secretPool から)。相手の分は見せない */
  secrets?: string[];
  /** 目標地点の保持陣営(両陣営に公開) */
  objectives: Record<string, string | null>;
  /** これから解決するターンの天候(両陣営に公開) */
  weather: string;
  /** これから解決するターンが昼か夜か(両陣営に公開) */
  phase: "day" | "night";
  /** これから解決するターンが暗い時間か(航空隊は発進できない。両陣営に公開) */
  dark?: boolean;
  /** 架空の指揮官を付け直す種(両陣営の指揮官の顔ぶれは公開。AI の個性に使う) */
  commanderSeed?: number;
  /** 橋(ID → 壊れているか。両陣営に公開)。自陣営が修理している橋だけ、進んだ時間(秒)も */
  bridges: Record<string, { destroyed: boolean; repairSec?: number }>;
  /** 地面の状態(ぬかるみ・積雪。0〜1。両陣営に公開) */
  ground: { mud: number; snow: number };
  /** 自陣営の障害物と、知っている敵の障害物(地雷原・鉄条網・対戦車壕。engineering.ts) */
  obstacles?: Obstacle[];
  /** 自陣営の工兵の作業 */
  engineerWorks?: EngineerWork[];
  /** 浮橋:出来上がったものはどの陣営にも(道路・橋として公開)、作りかけは自陣営の分だけ */
  pontoons?: Pontoon[];
  /** 漂っている煙幕の雲(両陣営に公開。見えるもの) */
  smoke?: { x: number; y: number }[];
  contacts: ContactView[];
  /**
   * 直前のターンの撃ち合いの優劣(自軍の部隊と、いま見えている敵の組ごと)。与えた損害は段階だけ(撃ち合いの結果の画面と同じ)、
   * 受けた損害は正確に。いま見えていない敵との組は載せない
   */
  fireBalance?: { ownId: string; contactId: string; dealt: LossBand | null; taken: number }[];
  /** 自陣営が脱出路から1部隊でも撤退したか(撤退した陣営は負けが決まっている) */
  retreated?: boolean;
  /** 自陣営の倒れた指揮官の ID(相手の分は見せない) */
  commandersLost?: string[];
}

export function viewForSide(state: GameState, side: string, ctx?: SimContext): SideView {
  const entries = state.intel[side]?.entries ?? {};
  // 撃ち合いの優劣:自軍が関わった組を、見えている敵の contactId でまとめる
  const ownIds = new Set(state.units.filter((u) => u.side === side).map((u) => u.id));
  const balance = new Map<string, { ownId: string; contactId: string; dealt: number | null; taken: number }>();
  for (const f of state.lastFire ?? []) {
    const out = ownIds.has(f.attackerId) && !ownIds.has(f.targetId);
    const inn = ownIds.has(f.targetId) && !ownIds.has(f.attackerId);
    if (!out && !inn) continue;
    const enemyId = out ? f.targetId : f.attackerId;
    const entry = entries[enemyId];
    if (!entry || entry.currentLevel === 0) continue;
    const ownId = out ? f.attackerId : f.targetId;
    const key = `${ownId}>${entry.contactId}`;
    const b = balance.get(key) ?? { ownId, contactId: entry.contactId, dealt: null, taken: 0 };
    if (out) b.dealt = (b.dealt ?? 0) + f.strength;
    else b.taken += f.strength;
    balance.set(key, b);
  }
  return {
    ...(state.retreatedSides?.includes(side) ? { retreated: true } : {}),
    ...(state.commandersLost?.some((c) => c.side === side) ? { commandersLost: state.commandersLost.filter((c) => c.side === side).map((c) => c.id) } : {}),
    fireBalance: [...balance.values()].map((b) => ({ ...b, dealt: b.dealt === null ? null : lossBand(b.dealt) })),
    side,
    turn: state.turn,
    time: state.time,
    ...(state.turnElapsedSec ? { turnElapsedSec: state.turnElapsedSec } : {}),
    ...(state.stoppedBy ? { stoppedBy: state.stoppedBy } : {}),
    ...(state.squadrons ? { squadrons: ownSquadrons(state, side) } : {}),
    ...(state.taskForces ? { taskForces: Object.fromEntries(Object.entries(state.taskForces).filter(([, tf]) => tf.side === side).map(([id, tf]) => [id, structuredClone(tf)])) } : {}),
    ...(state.airOps ? { airOps: Object.fromEntries(Object.entries(state.airOps).filter(([, f]) => f.side === side).map(([id, f]) => [id, ownAirForceView(f)])), enemyFlights: Object.values(state.airOps).flatMap((f) => (f.side === side ? [] : (f.flights ?? []).filter((x) => state.airSeen?.[side]?.includes(x.id)))).map((x) => ({ id: x.id, pos: { ...x.pos }, mission: x.mission, aircraft: x.aircraft })) } : {}),
    own: state.units
      .filter((u) => u.side === side)
      .map(({ inContactWith: _hidden, ...rest }) => structuredClone(rest)),
    depots: state.depots.filter((d) => d.side === side).map((d) => ({ ...d })),
    ...(state.registrations?.[side]?.length ? { registrations: state.registrations[side]!.map((p) => ({ x: p.x, y: p.y })) } : {}),
    objectives: { ...state.objectives },
    weather: state.weather.current,
    phase: state.phase,
    ...(state.dark ? { dark: true } : {}),
    ...(state.commanderSeed !== undefined ? { commanderSeed: state.commanderSeed } : {}),
    ground: { ...(state.ground ?? { mud: 0, snow: 0 }) },
    ...(state.obstacles?.some((o) => o.side === side || o.knownBy.includes(side))
      ? { obstacles: state.obstacles.filter((o) => o.side === side || o.knownBy.includes(side)).map((o) => ({ ...cloneObstacle(o), knownBy: o.side === side ? [...o.knownBy] : [] })) }
      : {}),
    ...(state.pontoons?.some((p) => p.done || p.side === side) ? { pontoons: state.pontoons.filter((p) => p.done || p.side === side).map(clonePontoon) } : {}),
    ...(state.engineerWorks?.some((w) => w.side === side) ? { engineerWorks: state.engineerWorks.filter((w) => w.side === side).map((w) => ({ ...w, ...(w.at ? { at: { ...w.at } } : {}) })) } : {}),
    ...(state.smoke?.length ? { smoke: state.smoke.map(({ x, y }) => ({ x, y })) } : {}),
    bridges: Object.fromEntries(
      Object.entries(state.bridges ?? {}).map(([id, b]) => [id, { destroyed: b.destroyed, ...(b.repair?.side === side ? { repairSec: b.repair.progressSec } : {}) }]),
    ),
    airMissions: state.airMissions.filter((m) => m.side === side).map((m) => ({ ...m, target: { ...m.target } })),
    airSortiesLeft: { fighter: 0, attack: 0, transport: 0, ...state.airSortiesLeft[side] },
    airGroups: { fighters: 0, attack: 0, ...state.airGroups[side] },
    airControl: Object.keys(state.airControl)
      .sort((p, q) => {
        const [pc, pr] = p.split(",").map(Number);
        const [qc, qr] = q.split(",").map(Number);
        return pr! - qr! || pc! - qc!;
      })
      .map((k) => state.airControl[k]![side] ?? 0),
    interdictions: state.interdictions.filter((x) => x.side === side).map((x) => ({ ...x, target: { ...x.target } })),
    airborneReady: [...(state.airborneReady[side] ?? [])],
    navalMissions: state.navalMissions.filter((m) => m.side === side).map((m) => ({ ...m, target: { ...m.target } })),
    navalLeft: state.navalLeft[side] ?? 0,
    supplyRoutes: Object.fromEntries(
      Object.entries(state.supplyRoutes)
        .filter(([id]) => state.units.some((u) => u.id === id && u.side === side))
        .map(([id, r]) => [id, { ...r, edges: [...r.edges] }]),
    ),
    ...(state.patrolsLeft[side] !== undefined ? { patrolsLeft: state.patrolsLeft[side] } : {}),
    ...(state.supportPoints?.[side] !== undefined ? { supportBank: state.supportPoints[side] } : {}),
    ...(ctx && ctx.rules.engineering && state.units.some((u) => u.side === side && u.strength > 0 && engineerManpower(u, ctx) > 0)
      ? {
          engineers: Object.fromEntries(
            state.units.filter((u) => u.side === side && u.strength > 0 && engineerManpower(u, ctx) > 0).map((u) => [
              u.id,
              {
                manpower: Math.round(engineerManpower(u, ctx)),
                capacityT: engineerCapacityT(u, ctx),
                ...(onlyOrganicEngineers(u, ctx) ? { organic: { tasks: [...ctx.rules.engineering!.organic!.tasks], maxLengthM: ctx.rules.engineering!.organic!.maxLengthM } } : {}),
              },
            ]),
          ),
        }
      : {}),
    ...(ctx ? supportOf(state.units.filter((u) => u.side === side && u.strength > 0), ctx) : {}),
    ...(ctx ? { patrolRanges: Object.fromEntries(state.units.filter((u) => u.side === side && u.strength > 0).map((u) => [u.id, patrolRangeOf(u, ctx)])) } : {}),
    ...(state.patrols?.some((p) => p.side === side)
      ? { patrolsOut: state.patrols.filter((p) => p.side === side).map((p) => ({ unitId: p.unitId, target: { ...p.target }, reachM: p.reachM, reportAt: p.reportAt })) }
      : {}),
    ...(state.secrets?.[side] ? { secrets: [...state.secrets[side]] } : {}),
    fireMissions: state.fireMissions.filter((m) => m.side === side).map((m) => ({ ...m, target: { ...m.target } })),
    lastStand: state.lastStand[side] ?? 0,
    ownLoss: state.ownLoss[side] ?? 0,
    contacts: Object.values(entries)
      .map(contactView)
      .sort((a, b) => (a.contactId < b.contactId ? -1 : 1)),
  };
}

export interface ContactTrackPoint {
  t: number;
  x: number;
  y: number;
  level: DetectionLevel;
  /** 規模まで見えているときだけ */
  facing?: number;
}

/** 撃ち合いの1回分(この陣営から見えたもの)。out は自軍が撃った、in は自軍が撃たれた(撃った敵が見えていたときだけ) */
export interface ReplayShot {
  t: number;
  dir: "out" | "in";
  ownId: string;
  /** 相手の contactId(霧の内側の呼び名) */
  contactId: string | null;
  from: { x: number; y: number };
  to: { x: number; y: number };
  /** 艦砲の撃ち合いで、この刻みに当たった弾の数(着弾の閃光は撃った側からも撃たれた側からも見える) */
  hits?: number;
  /** 撃ち方と撃った部隊の帯(黒色火薬の時代。撃った部隊は撃った瞬間に見えている) */
  style?: "first" | "volley" | "atWill" | "gun";
  widthM?: number;
  facing?: number;
}

/** 撃ち方と帯(書いてあるものだけ) */
function shotStyle(s: { style?: ReplayShot["style"]; widthM?: number; facing?: number }): Pick<ReplayShot, "style" | "widthM" | "facing"> {
  return { ...(s.style ? { style: s.style } : {}), ...(s.widthM !== undefined ? { widthM: s.widthM } : {}), ...(s.facing !== undefined ? { facing: s.facing } : {}) };
}

/** 見えていた敵の艦に起きた大きな出来事(水柱・爆発・沈没は目で見える。再生の表示用) */
/**
 * 命中の印(再生の演出用。艦は海戦の演出が受け持つので入れない)。
 * 部隊が受けた損害を時間の窓ごとにまとめたもの。自軍は正確な値、敵はその刻みに見えていた部隊だけで、段階に丸めた値。
 * 撃破・潰走・投降・蹂躙も、自軍と見えていた敵のものを出す
 */
export interface ReplayHitMark {
  t: number;
  x: number;
  y: number;
  /** out:敵が損害を受けた(自軍の戦果) in:自軍が損害を受けた */
  dir: "out" | "in";
  kind: "hit" | "destroyed" | "routed" | "surrendered" | "overrun" | "ambushed";
  /** 失った戦力の割合(hit だけ。敵は段階の代表値) */
  loss?: number;
  /** 盤上の航空隊(撃墜の言い方にする) */
  air?: true;
}
/** 命中の印をまとめる時間の窓(秒)と、出す下限(戦力の割合) */
const HIT_MARK_WINDOW_SEC = 600;
const HIT_MARK_MIN_LOSS = 0.001;
const BAND_VALUE: Record<LossBand, number> = { slight: 0.002, light: 0.006, moderate: 0.02, heavy: 0.05 };

export interface ReplaySeaSight {
  t: number;
  contactId: string;
  x: number;
  y: number;
  kind: "torpedoHit" | "magazine" | "sunk";
}

/** 着弾(この陣営から見えたもの) */
export interface ReplayImpact {
  t: number;
  kind: "artillery" | "air";
  /** 自陣営が要請したものか */
  own: boolean;
  x: number;
  y: number;
  radiusM: number;
  /** 盤上を飛ぶ機の攻撃(機が地図に描かれるので、演出の編隊を重ねない) */
  onMap?: boolean;
}

/** 航空司令部の編隊の再生用の軌跡(自陣営のものは全部、敵のものは見えていた刻みだけ) */
export interface ReplayFlight {
  /** 自陣営の編隊は本当の ID、敵は再生の中だけの番号 */
  id: string;
  own: boolean;
  mission: string;
  points: { t: number; x: number; y: number; aircraft: number; phase: string }[];
  /** 見えていた出来事:攻撃・対空砲火や空戦で落ちた機・空輸の投下・襲われて爆弾を捨てて帰った(abort) */
  fx: { t: number; kind: "attack" | "flak" | "dogfight" | "drop" | "abort"; lost?: number }[];
}

/**
 * 敵に与えた損害の目安。敵の正確な戦力は霧の内側なので、段階でだけ伝える
 * (slight:0.3%未満 / light:0.3〜1% / moderate:1〜3% / heavy:3%以上。1ターン・1組あたり、部隊の戦力に対する割合。
 * 1時間の撃ち合いで連隊が失うのは多くて数%なので、その幅で差が見えるように刻む)
 */
export type LossBand = "slight" | "light" | "moderate" | "heavy";
export function lossBand(x: number): LossBand {
  return x < 0.003 ? "slight" : x < 0.01 ? "light" : x < 0.03 ? "moderate" : "heavy";
}

/**
 * 撃ち合いの組(この陣営から見えたもの)。
 * out:自軍が撃った。与えた損害は段階だけ、かかった倍率は全部(自分の工夫の結果なので見せる)
 * in:自軍が撃たれた。受けた損害は正確に、撃たれた面も見せる(撃った敵が見えていなければ contactId は null)
 */
export type SideEngagement =
  | { dir: "out"; ownId: string; contactId: string | null; dealt: LossBand; aspect: Aspect; situational: Factor[] }
  | { dir: "in"; ownId: string; contactId: string | null; strength: number; morale: number; aspect: Aspect };

/** 砲撃・空襲などの結果(この陣営から見えたもの) */
export interface SideStrike {
  /** 自陣営が要請したものか(敵のものは、自軍が損害を受けたときだけ見える) */
  own: boolean;
  kind: StrikeReport["kind"];
  target: { x: number; y: number };
  /** 撃った砲兵・支援した部隊(自陣営のものだけ) */
  unitId?: string;
  /** 効果にかかった倍率(制空権・対空砲。自陣営のものだけ) */
  effect: Factor[];
  /** 損害を受けた自軍の部隊(正確な値。味方への誤射を含む) */
  ownHits: { unitId: string; strength: number; morale: number }[];
  /** 損害を与えた敵(見えている・前に見た敵だけ。段階で) */
  enemyHits: { contactId: string; dealt: LossBand }[];
  /** 見えていない敵にも当たったか(何に当たったかは分からない) */
  unobservedHits: boolean;
}

export interface SideReplay {
  /** 自軍部隊の軌跡(部隊IDごと) */
  own: Record<string, TrackPoint[]>;
  /** 敵の軌跡(contactIdごと)。見えていた瞬間の点だけを含む */
  contacts: Record<string, ContactTrackPoint[]>;
  /** 自軍部隊のイベントだけ */
  events: TurnEvent[];
  /** 両陣営に公開のイベント(目標の奪取など) */
  publicEvents: PublicEvent[];
  /** 自陣営の司令部コマンドの結果 */
  hqEvents: HqEvent[];
  /** 撃ち合い(線の表示用) */
  shots: ReplayShot[];
  /** 見えていた敵の艦の被雷・誘爆・沈没 */
  seaSights?: ReplaySeaSight[];
  /** このターンに沈んだ自軍の艦の ID(陸の部隊の壊滅を「沈没」と描かないように) */
  ownSunk?: string[];
  /** 命中・撃破などの印(艦のほか。演出用) */
  hitMarks?: ReplayHitMark[];
  /** 砲撃・空襲の着弾(見えたものだけ) */
  impacts: ReplayImpact[];
  /** 航空司令部の編隊の軌跡 */
  flights?: ReplayFlight[];
  /** このターンの撃ち合いの組ごとの結果 */
  engagements: SideEngagement[];
  /** このターンの砲撃・空襲などの結果 */
  strikes: SideStrike[];
}

export function replayForSide(result: TurnResult, side: string): SideReplay {
  const { state } = result;
  // このターンに除去された自軍部隊の軌跡とイベントも自陣営には見せる
  const ownIds = new Set([...state.units, ...result.destroyed].filter((u) => u.side === side).map((u) => u.id));
  const own: SideReplay["own"] = {};
  const contacts: SideReplay["contacts"] = {};
  const entries = state.intel[side]?.entries ?? {};
  const levels = result.detections[side] ?? {};

  for (const [unitId, track] of Object.entries(result.tracks)) {
    if (ownIds.has(unitId)) {
      own[unitId] = track.map((p) => ({ ...p }));
      continue;
    }
    const entry = entries[unitId];
    const perStep = levels[unitId];
    if (!entry || !perStep) continue;
    const points: ContactTrackPoint[] = [];
    track.forEach((p, i) => {
      const level = perStep[i] ?? 0;
      if (level === 0) return;
      const point: ContactTrackPoint = { t: p.t, x: p.x, y: p.y, level };
      if (level >= 3) point.facing = p.facing;
      points.push(point);
    });
    if (points.length) contacts[entry.contactId] = points;
  }
  // 撃ち合い:小ステップの時刻で、その時点の位置を軌跡から引く
  const posAt = (unitId: string, t: number) => result.tracks[unitId]?.find((p) => p.t === t);
  const stepIndex = (unitId: string, t: number) => result.tracks[unitId]?.findIndex((p) => p.t === t) ?? -1;
  const shots: ReplayShot[] = [];
  for (const s of result.shots) {
    const a = posAt(s.attackerId, s.t);
    const b = posAt(s.targetId, s.t);
    if (!a || !b) continue;
    if (ownIds.has(s.attackerId)) {
      shots.push({ t: s.t, dir: "out", ownId: s.attackerId, contactId: entries[s.targetId]?.contactId ?? null, from: { x: a.x, y: a.y }, to: { x: b.x, y: b.y }, ...(s.hits !== undefined ? { hits: s.hits } : {}), ...shotStyle(s) });
    } else if (ownIds.has(s.targetId)) {
      // 撃った敵が、その瞬間に見えていたときだけ線を出す(見えていなければ、撃たれた事実だけが hit イベントで伝わる)
      const seen = (levels[s.attackerId]?.[stepIndex(s.attackerId, s.t)] ?? 0) > 0;
      if (!seen) continue;
      shots.push({ t: s.t, dir: "in", ownId: s.targetId, contactId: entries[s.attackerId]?.contactId ?? null, from: { x: a.x, y: a.y }, to: { x: b.x, y: b.y }, ...(s.hits !== undefined ? { hits: s.hits } : {}), ...shotStyle(s) });
    }
  }
  // 見えていた敵の艦の被雷・誘爆・沈没(その刻みに見えていたときだけ。沈没はターンの終わりの出来事なので、最後に見えていれば)
  const seaSights: ReplaySeaSight[] = [];
  const allUnits = new Map([...state.units, ...result.destroyed].map((u) => [u.id, u] as const));
  for (const e of result.events) {
    if (ownIds.has(e.unitId)) continue;
    const kind = e.type === "torpedoHit" ? "torpedoHit" : e.type === "shipDamage" && e.kind === "magazine" ? "magazine" : e.type === "destroyed" && allUnits.get(e.unitId)?.hull ? "sunk" : undefined;
    if (!kind) continue;
    const track = result.tracks[e.unitId];
    const contactId = entries[e.unitId]?.contactId;
    if (!track || !contactId) continue;
    let i = track.findIndex((p) => p.t >= e.t);
    if (i < 0) i = track.length - 1;
    if ((levels[e.unitId]?.[i] ?? 0) <= 0) continue;
    const p = track[i]!;
    seaSights.push({ t: e.t, contactId, x: p.x, y: p.y, kind });
  }
  const ownSunk = result.events.filter((e) => e.type === "destroyed" && ownIds.has(e.unitId) && allUnits.get(e.unitId)?.hull).map((e) => e.unitId);
  // 命中の印:艦でない部隊の損害を窓ごとにまとめる(自軍は全部、敵は見えていた刻みだけ)
  const hitMarks: ReplayHitMark[] = [];
  const markAt = (unitId: string, t: number): { x: number; y: number } | undefined => {
    const track = result.tracks[unitId];
    if (!track?.length) return undefined;
    let i = track.findIndex((p) => p.t >= t);
    if (i < 0) i = track.length - 1;
    if (!ownIds.has(unitId) && ((levels[unitId]?.[i] ?? 0) <= 0 || !entries[unitId])) return undefined;
    return { x: track[i]!.x, y: track[i]!.y };
  };
  const windows = new Map<string, { t: number; x: number; y: number; dir: "out" | "in"; loss: number; air: boolean }>();
  for (const e of result.events) {
    const u = allUnits.get(e.unitId);
    if (!u || u.hull) continue;
    const dir = ownIds.has(e.unitId) ? "in" : "out";
    const air = !!u.air;
    if (e.type === "hit") {
      if (e.strength >= 0) continue;
      const key = `${e.unitId}@${Math.floor(e.t / HIT_MARK_WINDOW_SEC)}`;
      const w = windows.get(key);
      if (w) { w.loss += -e.strength; continue; }
      const at = markAt(e.unitId, e.t);
      if (at) windows.set(key, { t: e.t, ...at, dir, loss: -e.strength, air });
    } else if (e.type === "destroyed" || e.type === "routed" || e.type === "surrendered" || e.type === "overrun" || e.type === "ambushed") {
      const at = markAt(e.unitId, e.t);
      if (at) hitMarks.push({ t: e.t, ...at, dir, kind: e.type, ...(air ? { air: true as const } : {}) });
    }
  }
  for (const w of windows.values()) {
    if (w.loss < HIT_MARK_MIN_LOSS) continue;
    hitMarks.push({ t: w.t, x: w.x, y: w.y, dir: w.dir, kind: "hit", loss: w.dir === "in" ? w.loss : BAND_VALUE[lossBand(w.loss)], ...(w.air ? { air: true as const } : {}) });
  }
  hitMarks.sort((a, b) => a.t - b.t || a.x - b.x || a.y - b.y);
  const impacts: ReplayImpact[] = result.impacts
    .filter((i) => i.seenBy.includes(side))
    .map((i) => ({ t: i.t, kind: i.kind, own: i.side === side, x: i.x, y: i.y, radiusM: i.radiusM, ...(i.onMap ? { onMap: true } : {}) }));
  const seenDuringTurn = (unitId: string) => (levels[unitId] ?? []).some((l) => l > 0);
  const engagements: SideEngagement[] = [];
  for (const e of result.engagements ?? []) {
    if (ownIds.has(e.attackerId) && !ownIds.has(e.targetId)) {
      engagements.push({ dir: "out", ownId: e.attackerId, contactId: entries[e.targetId]?.contactId ?? null, dealt: lossBand(e.strength), aspect: e.aspect, situational: e.situational.map((f) => ({ ...f })) });
    } else if (ownIds.has(e.targetId) && !ownIds.has(e.attackerId)) {
      const contactId = seenDuringTurn(e.attackerId) ? (entries[e.attackerId]?.contactId ?? null) : null;
      engagements.push({ dir: "in", ownId: e.targetId, contactId, strength: e.strength, morale: e.morale, aspect: e.aspect });
    }
  }
  const strikes: SideStrike[] = [];
  for (const r of result.strikes ?? []) {
    const mine = r.side === side;
    const ownHits = r.hits.filter((h) => ownIds.has(h.unitId)).map((h) => ({ ...h }));
    if (!mine && ownHits.length === 0) continue;
    const enemy = mine ? r.hits.filter((h) => !ownIds.has(h.unitId)) : [];
    strikes.push({
      own: mine,
      kind: r.kind,
      target: { ...r.target },
      ...(mine && r.unitId ? { unitId: r.unitId } : {}),
      effect: mine ? r.effect.map((f) => ({ ...f })) : [],
      ownHits,
      enemyHits: enemy.filter((h) => entries[h.unitId]).map((h) => ({ contactId: entries[h.unitId]!.contactId, dealt: lossBand(h.strength) })),
      unobservedHits: enemy.some((h) => !entries[h.unitId]),
    });
  }
  // 航空司令部の編隊:自陣営は全部、敵は見えていた刻みだけ
  const flights: ReplayFlight[] = [];
  let enemyNo = 0;
  for (const [fid, tr] of Object.entries(result.flightTracks ?? {})) {
    const own = tr.side === side;
    const pts = tr.points.filter((p) => own || p.seen.includes(side));
    if (!pts.length) continue;
    const seenAt = (t: number) => own || tr.points.some((p) => p.t === t && p.seen.includes(side));
    const fx: ReplayFlight["fx"] = [];
    // 失った機は端数で来るので、足し上げて1機を越えた所で落ちる機を出す
    let lostSum = 0;
    for (const e of result.hqEvents) {
      if (!("flight" in e) || e.flight !== fid || !seenAt(e.t)) continue;
      if (e.type === "airAttack") fx.push({ t: e.t, kind: "attack" });
      else if (e.type === "airLoss") {
        const whole = Math.floor(lostSum + e.lost + 1e-9) - Math.floor(lostSum + 1e-9);
        lostSum += e.lost;
        fx.push({ t: e.t, kind: e.cause === "flak" ? "flak" : "dogfight", ...(whole > 0 ? { lost: whole } : {}) });
      }
      else if (e.type === "airSupplied") fx.push({ t: e.t, kind: "drop" });
      else if (e.type === "airAbort") fx.push({ t: e.t, kind: "abort" });
    }
    flights.push({ id: own ? fid : `e${++enemyNo}`, own, mission: tr.mission, points: pts.map(({ t, x, y, aircraft, phase }) => ({ t, x, y, aircraft, phase })), fx });
  }
  return { own, contacts, events: result.events.filter((e) => ownIds.has(e.unitId)),
    ...(flights.length ? { flights } : {}),
    engagements,
    strikes,
    publicEvents: [...result.publicEvents],
    hqEvents: result.hqEvents.filter((e) => e.side === side),
    shots,
    ...(seaSights.length ? { seaSights } : {}),
    ...(ownSunk.length ? { ownSunk } : {}),
    ...(hitMarks.length ? { hitMarks } : {}),
    impacts,
  };
}

/** 自陣営の戦隊。交戦の目標は、陣営の霧の情報の接触 ID に替える(見えなくなった目標は外す) */
function ownSquadrons(state: GameState, side: string): Squadrons {
  const out: Squadrons = {};
  for (const [id, sq] of Object.entries(state.squadrons ?? {})) {
    if (sq.side !== side) continue;
    const copy = structuredClone(sq);
    if (copy.engage) {
      const contact = state.intel[side]?.entries[copy.engage.target]?.contactId;
      if (contact) copy.engage.target = contact;
      else delete copy.engage;
    }
    out[id] = copy;
  }
  return out;
}

/** 自陣営の航空司令部の様子。判読中の写真と、編隊が持ち帰る途中の戦果(敵の本当の ID)は見せない */
function ownAirForceView(f: AirForceState): AirForceState {
  const { photos, ...rest } = structuredClone(f);
  return {
    ...rest,
    ...(photos ? { photos: photos.map((p) => ({ ...p, units: [] })) } : {}),
    ...(rest.flights ? { flights: rest.flights.map(({ hit, photo, dealt, kills, ...x }) => x) } : {}),
  };
}

/** 自軍の部隊の段列と偵察の要素(どちらかを持つ部隊だけ。なければ省く) */
function supportOf(units: readonly Unit[], ctx: SimContext): { support?: NonNullable<SideView["support"]> } {
  const out: NonNullable<SideView["support"]> = {};
  for (const u of units) {
    const toe = ctx.toes.toes[u.toe];
    if (!toe) continue;
    const recon = toe.elements.find((e) => e.recon)?.recon;
    const comms = activeComms(ctx) && !toe.naval && !toe.ship && !toe.air ? { ...(hasRadio(u.toe, ctx) ? { radio: true } : {}), gapM: Math.round(commsGapM(u, units, ctx)), delayMin: Math.round(commsDelayMinutes(u, units, ctx)) } : undefined;
    if (toe.trains || recon || comms) out[u.id] = { ...(toe.trains ? { trains: toe.trains } : {}), ...(recon ? { recon } : {}), ...(comms ? { comms } : {}) };
  }
  return Object.keys(out).length ? { support: out } : {};
}
