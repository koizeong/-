import { programForRoom } from "./version.js";
import { airShowEndMs, buildAirShow } from "./flavor.js";
import type { ClientMessage, GameRecord, GameVersion, ModifiersByUnit, MovePreview, OnlineRecord, RoomStatus, ScenarioInfo, ServerMessage, Tutorial, TutorialUntil, TurnOutcome } from "@brigade/protocol";
import { bearing, estimateEnemyLoss, lineUpOrders, supportCost, type HqCommand, type SeaOrder, type SideReplay, type SideView, type UnitOrder, type Vec2 } from "@brigade/sim-core";
import { useCallback, useEffect, useRef, useState } from "react";
import { Connection } from "./net.js";
import { playSfx } from "./audio.js";
import { getPref } from "./prefs.js";
import { setUnitNames } from "./names.js";
import { putRoom, putSave } from "./saves.js";

export type Phase = "menu" | "connecting" | "lobby" | "planning" | "waiting" | "replay" | "over";

/** 開始画面のうち、どの画面を見せるか(タイトル・作戦選択・続きから・オンライン対戦・手引き) */
export type MenuScreen = "title" | "scenarios" | "generate" | "campaign" | "catalog" | "continue" | "online" | "tutorials" | "packs" | "war" | "credits" | "settings";

/** 戦闘の始め方:新しく始める(作戦・陣営・シード)か、記録から続ける */
export type JoinRequest = Omit<Extract<ClientMessage, { type: "join" }>, "type">;

/** オンライン対戦の始め方:部屋を作る・合言葉で入る・鍵で戻る */
export type RoomRequest = Extract<ClientMessage, { type: "createRoom" | "joinRoom" | "rejoinRoom" }>;

/** オンライン対戦の部屋(座った陣営・戻るための鍵・部屋の様子・終わった戦闘の記録) */
export interface OnlineState {
  code: string;
  token: string;
  side: string;
  /** 座席(p1〜p4)と受け持つ指揮区分(陣営を何人かで受け持つとき) */
  seat?: string;
  commands?: string[];
  scenarioName: string;
  status: RoomStatus | null;
  record: OnlineRecord | null;
}

/**
 * 自分が命令を出せる部隊か(オンライン対戦で陣営を何人かで受け持つとき、自分の受け持つ指揮区分の部隊だけ)。
 * 受け持ちの分からない部隊(分遣した航空隊など)は元の部隊の ID で決め、それでも分からなければ出せる(サーバーが確かめる)
 */
export function controls(p: Pick<GameState, "online" | "info">, unitId: string): boolean {
  // 伏撃班は命令を受けない(着けば伏撃し、撃ち合いの後に元の部隊へ戻る)
  if (isAmbushTeam(unitId)) return false;
  const mine = p.online?.commands;
  const map = p.info?.unitCommands;
  if (!mine || !map) return true;
  const c = map[unitId] ?? map[unitId.split("~")[0]!];
  return c === undefined || mine.includes(c);
}

/** 連隊・旅団から分けて出した伏撃班か(ID は 元の部隊~ambush) */
export function isAmbushTeam(unitId: string): boolean {
  return unitId.endsWith("~ambush");
}

/** 部隊の指揮区分の名前(仲間の受け持ちを見せる) */
export function commandName(p: Pick<GameState, "info">, unitId: string): string | null {
  const map = p.info?.unitCommands;
  const id = map?.[unitId] ?? map?.[unitId.split("~")[0]!];
  return id ? (p.info?.commands?.find((c) => c.id === id)?.name ?? id) : null;
}

/** 司令部コマンドの照準(地図を押すと地点が決まる) */
export type Targeting =
  | { kind: "fireMission"; unitId: string }
  | { kind: "airborneDrop"; unitId: string }
  | { kind: "navalGunfire" }
  | { kind: "airRecon" }
  | { kind: "patrol"; unitId: string }
  /** 伏撃班:連隊・旅団から、地図で押した森・町へ戦力の一部を出す */
  | { kind: "ambushTeam"; unitId: string }
  | { kind: "airAssault"; unitId: string }
  | { kind: "airStrike"; escort: number }
  | { kind: "interdiction"; escort: number }
  | { kind: "airSuperiority" }
  | { kind: "airDrop" }
  | { kind: "demolishBridge" }
  | { kind: "repairBridge" }
  /** 工兵:線(地雷原・鉄条網・対戦車壕)か浮橋の両端を、地図で2回押して決める。from は1回目に押した所 */
  | { kind: "engineerLine"; unitId: string; work: "mines" | "wire" | "ditch" | "bridge"; mines?: "at" | "ap" | "mixed"; density?: "light" | "standard" | "dense"; from?: { x: number; y: number } }
  /** 工兵:知っている敵の障害物の上を押して、通路を開ける地点を決める */
  | { kind: "breachObstacle"; unitId: string }
  | { kind: "airRequest"; force: string; request: "support" | "onCall" | "recon" | "airlift"; turn?: number; unitId?: string }
  | null;

/** 1ターン前の自軍のゲージ(このターンの変化を見せるため) */
export type Gauges = { strength: number; morale: number; suppression: number; indirectAmmo?: number };

/** 戦況の推移(作戦フェイズごと):自軍の損耗率(正確)と、敵の損耗率の見積もり(霧の内側から) */
export interface ProgressPoint {
  turn: number;
  ownLoss: number;
  enemyLoss: number;
}

/** 戦闘の経過(結果の画面に出す主な出来事):目標の持ち主の変化、自軍の部隊を失った、敵の撃破を確かめた */
export interface ChronicleEntry {
  /** 出来事のあったターンの終わりの時刻(戦闘の始めからの秒) */
  time: number;
  kind: "taken" | "lost" | "unitLost" | "kill";
  text: string;
}

/** 前のターンのビューと新しいビューを比べて、戦闘の経過に足す出来事 */
export function chronicleOf(prev: SideView, next: SideView, info: ScenarioInfo): ChronicleEntry[] {
  const out: ChronicleEntry[] = [];
  const time = next.time;
  const sideName = (id: string) => info.sides.find((x) => x.id === id)?.name ?? id;
  for (const o of info.objectives) {
    const a = prev.objectives[o.id] ?? null;
    const b = next.objectives[o.id] ?? null;
    if (a === b) continue;
    if (b === info.mySide) out.push({ time, kind: "taken", text: `${o.name}を確保した` });
    else if (a === info.mySide) out.push({ time, kind: "lost", text: `${o.name}を${b ? `${sideName(b)}に` : ""}奪われた` });
    else if (b) out.push({ time, kind: "lost", text: `${sideName(b)}が${o.name}を確保した` });
  }
  const still = new Set(next.own.map((u) => u.id));
  for (const u of prev.own) if (!still.has(u.id)) out.push({ time, kind: "unitLost", text: `${u.id.replace(/^[a-z]+-/, "")}(${info.toeNames[u.toe] ?? u.toe})を失った` });
  const killed = new Set(prev.contacts.filter((c) => c.destroyed).map((c) => c.contactId));
  for (const c of next.contacts) {
    if (!c.destroyed || killed.has(c.contactId)) continue;
    out.push({ time, kind: "kill", text: `敵${c.branch ? (info.branchNames[c.branch] ?? "") : ""}の部隊の撃破を確かめた` });
  }
  return out;
}

function progressOf(v: SideView): ProgressPoint {
  return { turn: v.turn, ownLoss: v.ownLoss, enemyLoss: estimateEnemyLoss(v.contacts) };
}

export interface GameState {
  phase: Phase;
  /** 開始画面に戻ったときに見せる画面 */
  menuScreen: MenuScreen;
  info: ScenarioInfo | null;
  view: SideView | null;
  /** 下書き中の命令(部隊ID → 命令) */
  orders: Record<string, UnitOrder>;
  /** 下書き中の海戦の戦隊の命令(戦隊の ID → 命令) */
  seaOrders: Record<string, SeaOrder>;
  /**
   * 編成中の攻撃隊(PKG。命令を受ける先頭の隊・編入する隊・経由点・交戦規定)。主目標を決めると、先頭の隊の命令(kind "package")になる。
   * ターンが進むと消える
   */
  pkgDraft: PackageDraft | null;
  hq: HqCommand[];
  selected: string | null;
  /** まとめて選んだ部隊(2つ以上のとき、地図を押すとまとめた命令になる。selected はその中で欄に出す1つ) */
  group: string[];
  /** 上級部隊から隷下をまとめて選んだときの上級部隊ID */
  groupFormation: string | null;
  targeting: Targeting;
  /** 直前のターンの結果(再生と出来事の記録に使う) */
  last: TurnOutcome | null;
  /** 再生の進み具合(0〜1) */
  replayProgress: number;
  /** 再生の速さ(1 が普通。遅くすると編隊・砲弾の動きを目で追える)と一時停止 */
  replaySpeed: number;
  replayPaused: boolean;
  /** 再生を始めてからのミリ秒(速さ1のとき)。航空の場面はこの時計で流す(地上の再生とは別) */
  replayElapsedMs: number;
  /** 自軍部隊にいま効いている補正 */
  modifiers: ModifiersByUnit;
  /** 直前のターンを始めたときの自軍のゲージ(部隊ID → ゲージ) */
  before: Record<string, Gauges>;
  /** 戦況の推移 */
  history: ProgressPoint[];
  /** 戦闘の経過(主な出来事。結果の画面に出す) */
  chronicle: ChronicleEntry[];
  /** 戦闘を始めた(続きからなら再開した)ときの自軍の部隊(結果の画面で、失った部隊を数える) */
  startOwn: { id: string; toe: string }[];
  /** 戦闘の記録(セーブデータ) */
  record: GameRecord | null;
  /** 移動の命令の下書きの、経路の見積もり(部隊ID → 見積もりと、その元になった下書きのキー) */
  previews: Record<string, { key: string; preview: MovePreview }>;
  /** 手引き(チュートリアル)と、いま見ている段 */
  tutorial: { def: Tutorial; step: number } | null;
  /** 続きから始めたときの知らせ(再生したターンの数と、データが保存したときと同じか) */
  resumed: { turns: number; sameData: boolean; diverged?: number; sameProgram?: boolean; recordBuild?: GameVersion } | null;
  /** オンライン対戦の部屋(人間1人 対 AI なら null) */
  online: OnlineState | null;
  error: string | null;
}

const REPLAY_MS = 6000;
/** 地上の再生の長さ(ミリ秒。速さ1のとき):艦砲の撃ち合い・艦の大きな出来事のあるターンは、追えるように長めに */
export function groundReplayMs(rp: SideReplay): number {
  return rp.shots.some((x) => x.hits !== undefined) || rp.seaSights?.length ? NAVAL_REPLAY_MS : REPLAY_MS;
}
/** 選べる再生の速さ */
export const REPLAY_SPEEDS = [0.25, 0.5, 1, 2] as const;
function savedReplaySpeed(): number {
  try {
    const v = Number(localStorage.getItem("brigade.replaySpeed"));
    return (REPLAY_SPEEDS as readonly number[]).includes(v) ? v : 1;
  } catch {
    return 1;
  }
}
const NAVAL_REPLAY_MS = 10000;

/**
 * 移動のしかた(画面では隊形で選ぶ)。このターンにボタンで選んでいればそれ、なければ今の隊形から決める:
 * 縦隊なら縦隊のまま速く動く(行軍)、展開済み・展開中なら展開のまま動く(戦闘移動)。
 * 前のターンの移動モードは引き継がない(展開している部隊が、目的地を出しただけで縦隊になる誤操作を防ぐ)
 */
/** 艦艇の戦隊・航空隊の編制表(戦闘の情報から。艦艇は縦隊・展開がなく、移動モードは全速/巡航) */
let fleetToes: { ships: Set<string>; single: Set<string>; air: Set<string> } = { ships: new Set(), single: new Set(), air: new Set() };
export function setFleet(fleet: ScenarioInfo["fleet"]): void {
  fleetToes = {
    ships: new Set(Object.keys(fleet?.shipToes ?? {})),
    single: new Set(Object.entries(fleet?.shipToes ?? {}).flatMap(([id, t]) => (t.single ? [id] : []))),
    air: new Set(Object.keys(fleet?.airToes ?? {})),
  };
}
export function isShip(u: { toe: string }): boolean {
  return fleetToes.ships.has(u.toe);
}
/**
 * 1隻ずつの艦の戦隊:艦を選ぶと、その戦隊の旗艦(上級部隊の並びで最初の生きている艦)を選ぶ(命令は旗艦に出し、ほかの艦は持ち場につく。サーバーと同じ決め方)
 */
export function flagshipFor(id: string, info: ScenarioInfo | null, view: SideView | null): string {
  if (!info || !view) return id;
  // 海戦の戦隊(サーバーが持つ戦隊)があれば、その先導の艦
  const sqId = squadronIdOf(id, view);
  if (sqId) return view.squadrons![sqId]!.ships.find((x) => view.own.some((u) => u.id === x && u.strength > 0)) ?? id;
  const own = new Map(view.own.map((u) => [u.id, u]));
  const u = own.get(id);
  if (!u || !fleetToes.single.has(u.toe)) return id;
  if (u.detached) return id;
  const sq = Object.entries(info.formations ?? {}).find(([, f]) => f.units.includes(id));
  if (!sq) return id;
  const first = sq[1].units.find((x) => {
    const m = own.get(x);
    return m && m.strength > 0 && !m.detached && fleetToes.single.has(m.toe) && Object.entries(info.formations ?? {}).find(([, f]) => f.units.includes(x))?.[0] === sq[0];
  });
  return first ?? id;
}

/** 艦の属する海戦の戦隊の ID(戦隊がなければ undefined) */
export function squadronIdOf(id: string, view: SideView | null): string | undefined {
  for (const [sq, x] of Object.entries(view?.squadrons ?? {})) if (x.ships.includes(id)) return sq;
  return undefined;
}

/**
 * 地図で押した艦の代わりに選ぶ艦:任務部隊の隷下の戦隊の艦なら、基準の戦隊の旗艦(地図からは任務部隊の基準の戦隊だけを触る。
 * 隷下の戦隊は右の一覧から選ぶ)。それ以外はそのまま
 */
export function mapPickOf(id: string, view: SideView | null, side: string): string {
  const sq = squadronIdOf(id, view);
  if (!sq || !view?.taskForces) return id;
  const tf = Object.values(view.taskForces).find((t) => t.side === side && t.squadrons.includes(sq));
  if (!tf || tf.guide === sq || tf.squadrons.length < 2) return id;
  return view.squadrons?.[tf.guide]?.ships[0] ?? id;
}

/** 戦隊を離れた艦の、元の戦隊の今の旗艦(戦隊に戻すときの行き先) */
export function squadronFlagshipOf(id: string, info: ScenarioInfo | null, view: SideView | null): SideView["own"][number] | undefined {
  if (!info || !view) return undefined;
  const sq = Object.entries(info.formations ?? {}).find(([, f]) => f.units.includes(id));
  if (!sq) return undefined;
  const own = new Map(view.own.map((u) => [u.id, u]));
  const first = sq[1].units.find((x) => {
    const m = own.get(x);
    return x !== id && m && m.strength > 0 && !m.detached && fleetToes.single.has(m.toe);
  });
  return first ? own.get(first) : undefined;
}

/** 艦の戦隊の、旗艦でない艦(地図で旗艦と一緒に光らせる) */
export function squadronMates(flagship: string, info: ScenarioInfo | null, view: SideView | null): string[] {
  if (!info || !view) return [];
  return view.own.filter((u) => u.id !== flagship && flagshipFor(u.id, info, view) === flagship).map((u) => u.id);
}

export function isAir(u: { toe: string }): boolean {
  return fleetToes.air.has(u.toe);
}

export function intendedMode(u: { formation: string; toe?: string; moveMode?: "march" | "combat" }, order: { moveMode?: "march" | "combat" } | undefined): "march" | "combat" {
  // 艦艇は今の移動モード(全速/巡航)を引き継ぐ
  if (u.toe !== undefined && fleetToes.ships.has(u.toe)) return order?.moveMode ?? u.moveMode ?? "march";
  return order?.moveMode ?? (u.formation === "column" ? "march" : "combat");
}

/** 中身のある命令か(サーバーの数え方と同じ) */
export function hasContent(o: UnitOrder): boolean {
  return Object.keys(o).some((k) => k !== "unitId" && k !== "group" && (o as unknown as Record<string, unknown>)[k] !== undefined);
}

/** 使う支援ポイント:命令は使わず、司令部コマンド・航空の要請だけが使う(サーバーの数え方と同じ。sim-core の supportCost) */
export function supportPointsOf(hq: readonly HqCommand[]): number {
  return hq.reduce((n, c) => n + supportCost(c), 0);
}

/** このターンに使える支援ポイント(持ち越し + このターンの分)。null は無制限 */
export function supportPointsAvailable(info: Pick<ScenarioInfo, "commandPoints" | "supportPointsStart">, view: Pick<SideView, "supportBank">): number | null {
  if (info.commandPoints === null) return null;
  return (view.supportBank ?? info.supportPointsStart ?? 0) + info.commandPoints;
}

/** 上級部隊の隷下(下の上級部隊の隷下も含む)の部隊ID */
export function formationUnits(formations: ScenarioInfo["formations"], id: string): string[] {
  const out: string[] = [];
  const visit = (fid: string, depth: number) => {
    const f = formations[fid];
    if (!f || depth > 16) return;
    out.push(...f.units);
    for (const [cid, c] of Object.entries(formations)) if (c.parent === fid) visit(cid, depth + 1);
  };
  visit(id, 0);
  return [...new Set(out)];
}

/** URL に戦闘の指定(?scenario= / ?side=)があれば、開始画面を飛ばしてすぐ始める */
function joinFromUrl(): JoinRequest | null {
  const params = new URLSearchParams(location.search);
  if (!params.get("scenario") && !params.get("side")) return null;
  const seed = params.get("seed");
  return {
    ...(params.get("scenario") ? { scenarioId: params.get("scenario")! } : {}),
    ...(params.get("side") ? { side: params.get("side")! } : {}),
    ...(seed ? { seed: Number(seed) } : {}),
  };
}

/** URL の ?menu= で、開始画面のどの画面から始めるか(e2e と開発用。省略は表紙) */
function menuFromUrl(): MenuScreen {
  const m = new URLSearchParams(location.search).get("menu");
  return m === "scenarios" || m === "generate" || m === "campaign" || m === "catalog" || m === "continue" || m === "online" || m === "tutorials" || m === "packs" || m === "war" || m === "credits" || m === "settings" ? m : "title";
}

/** 戦闘の状態の初期値(開始画面に戻るときにも使う) */
const fresh = (phase: Phase, menuScreen: MenuScreen = "title"): GameState => ({
  phase,
  menuScreen,
  info: null,
  view: null,
  orders: {},
  seaOrders: {},
  pkgDraft: null,
  hq: [],
  selected: null,
  group: [],
  groupFormation: null,
  targeting: null,
  last: null,
  replayProgress: 1,
  replaySpeed: savedReplaySpeed(),
  replayPaused: false,
  replayElapsedMs: 0,
  modifiers: {},
  before: {},
  history: [],
  chronicle: [],
  startOwn: [],
  record: null,
  resumed: null,
  online: null,
  previews: {},
  tutorial: null,
  error: null,
});

/** 手引きの段の「次へ進む条件」を満たしたか */
export function tutorialDone(until: TutorialUntil, p: GameState): boolean {
  switch (until.type) {
    case "select":
      return p.selected === until.unitId;
    case "order": {
      const v = (p.orders[until.unitId] as Record<string, unknown> | undefined)?.[until.field];
      if (v === undefined || (Array.isArray(v) && v.length === 0)) return false;
      return until.value === undefined || v === until.value;
    }
    case "hq":
      return p.hq.some((c) => c.type === until.command && (until.kind === undefined || (c as { kind?: string }).kind === until.kind));
    case "sea":
      return Object.entries(p.seaOrders).some(([id, o]) => {
        if (until.squadron !== undefined && id !== until.squadron) return false;
        const v = (o as Record<string, unknown>)[until.field];
        if (v === undefined || v === null || (Array.isArray(v) && v.length === 0)) return false;
        return until.value === undefined || v === until.value;
      });
    case "turn":
      return p.phase === "planning" && !!p.view && p.view.turn >= until.atLeast;
    default:
      // 戦役の条件は戦役地図で確かめる(campaignTutorial.ts)
      return false;
  }
}

/** 経路の見積もりを頼む下書き:経由点つきの命令だけ。キーが変わったら頼み直す */
function previewRequests(p: GameState): Record<string, { key: string; waypoints: { x: number; y: number }[]; moveMode: "march" | "combat" }> {
  const out: ReturnType<typeof previewRequests> = {};
  for (const o of Object.values(p.orders)) {
    const u = p.view?.own.find((x) => x.id === o.unitId);
    if (!u || !o.waypoints || o.waypoints.length === 0) continue;
    const moveMode = intendedMode(u, o);
    out[o.unitId] = { key: JSON.stringify([o.waypoints, moveMode]), waypoints: o.waypoints, moveMode };
  }
  return out;
}

/** 下書きを変えてから見積もりを頼むまでの待ち(ドラッグ中に何度も頼まない) */
const PREVIEW_DEBOUNCE_MS = 120;

/** 自動保存(ターンを解決するたびに上書き) */
function autosave(record: GameRecord, info: ScenarioInfo, turn: number, finished: boolean) {
  putSave({
    record,
    scenarioName: info.name,
    sideName: info.sides.find((x) => x.id === info.mySide)?.name ?? info.mySide,
    turn,
    maxTurns: info.maxTurns,
    finished,
  });
}

export function useGame() {
  const [s, setS] = useState<GameState>(() => fresh(joinFromUrl() ? "connecting" : "menu", menuFromUrl()));
  const conn = useRef<Connection | null>(null);
  const pendingView = useRef<SideView | null>(null);
  const pendingModifiers = useRef<ModifiersByUnit | null>(null);
  /** 部隊ごとに最後に頼んだ見積もり */
  const previewSent = useRef(new Map<string, { requestId: number; key: string }>());
  const nextRequestId = useRef(1);
  // 最新の状態(送信など、副作用のある処理は状態更新関数の外で、ここから読む。
  // 開発モードの React は状態更新関数を2回呼ぶので、中で送信すると2回送ってしまう)
  const latest = useRef(s);
  latest.current = s;

  const onMessage = useCallback((m: ServerMessage) => {
    if (m.type === "welcome") {
      setUnitNames(m.info.unitNames);
      setFleet(m.info.fleet);
      if (m.record) autosave(m.record, m.info, m.view.turn, !!m.last?.result);
      setS((p) => ({
        ...p,
        phase: m.last?.result ? "over" : "planning",
        info: m.info,
        view: m.view,
        modifiers: m.modifiers,
        history: [progressOf(m.view)],
        chronicle: [],
        startOwn: m.view.own.map((u) => ({ id: u.id, toe: u.toe })),
        record: m.record ?? null,
        resumed: m.resumed ?? null,
        last: m.last ?? null,
        error: null,
      }));
    } else if (m.type === "turnResolved") {
      previewSent.current.clear();
      pendingView.current = m.view;
      pendingModifiers.current = m.modifiers;
      const info = latest.current.info;
      if (info && m.record) autosave(m.record, info, m.view.turn, !!m.outcome.result);
      setS((p) => ({
        ...p,
        record: m.record ?? null,
        chronicle: p.view && p.info ? [...p.chronicle, ...chronicleOf(p.view, m.view, p.info)] : p.chronicle,
        phase: "replay",
        last: m.outcome,
        replayProgress: 0,
        replayElapsedMs: 0,
        orders: {},
        seaOrders: {},
        pkgDraft: null,
        hq: [],
        targeting: null,
        previews: {},
        before: Object.fromEntries((p.view?.own ?? []).map((u) => [u.id, { strength: u.strength, morale: u.morale, suppression: u.suppression, indirectAmmo: u.indirectAmmo }])),
      }));
    } else if (m.type === "preview") {
      // 頼んだ後に下書きが変わっていたら、古い見積もりは捨てる
      const sent = previewSent.current.get(m.unitId);
      if (!sent || sent.requestId !== m.requestId || !m.preview) return;
      const preview = m.preview;
      setS((p) => ({ ...p, previews: { ...p.previews, [m.unitId]: { key: sent.key, preview } } }));
    } else if (m.type === "roomJoined") {
      // 戻るための鍵をブラウザに残す(切断しても開始画面の「部屋に戻る」で戻れる)
      putRoom({ code: m.code, token: m.token, side: m.side, scenarioName: m.scenarioName });
      setS((p) => ({ ...p, phase: p.phase === "connecting" ? "lobby" : p.phase, online: { code: m.code, token: m.token, side: m.side, ...(m.seat ? { seat: m.seat } : {}), ...(m.commands ? { commands: m.commands } : {}), scenarioName: m.scenarioName, status: null, record: null } }));
    } else if (m.type === "roomStatus") {
      setS((p) => (p.online ? { ...p, online: { ...p.online, status: m.status } } : p));
    } else if (m.type === "roomRecord") {
      setS((p) => (p.online ? { ...p, online: { ...p.online, record: m.record } } : p));
    } else {
      setS((p) => ({ ...p, error: m.message, phase: p.phase === "waiting" ? "planning" : p.phase === "connecting" && p.online === null && p.info === null ? p.phase : p.phase }));
    }
  }, []);

  /** 戦闘を始める(新しく、記録から、またはオンライン対戦の部屋)。前の接続は閉じる */
  const start = useCallback(
    (join: JoinRequest | RoomRequest, tutorial: Tutorial | null = null) => {
      const old = conn.current;
      conn.current = null;
      old?.close();
      const c = new Connection(onMessage, (st) => {
        // 自分で閉じた接続(開始画面へ戻る・別の戦闘を始める)は知らせない
        if (st === "closed" && conn.current === c)
          setS((p) => ({ ...p, error: p.online ? "サーバーとの接続が切れました。開始画面の「部屋に戻る」で戻れます" : "サーバーとの接続が切れました" }));
      });
      conn.current = c;
      // AI の難易度は設定のもの(続きからは記録の難易度)
      const level = getPref("aiLevel");
      // 連絡の決まり(試し):設定か URL の ?comms=1(サーバーは試しの決まりのないルールパックでは何もしない)
      const comms = !("type" in join) && !join.resume && (getPref("commsTrial") || new URLSearchParams(location.search).get("comms") === "1");
      c.send("type" in join ? { ...join, ...(programForRoom ? { program: programForRoom } : {}) } : { type: "join", ...join, ...(!join.resume && level !== "normal" ? { aiLevel: level } : {}), ...(comms ? { comms: true } : {}) });
      previewSent.current.clear();
      setS({ ...fresh("connecting"), tutorial: tutorial ? { def: tutorial, step: 0 } : null });
    },
    [onMessage],
  );

  // URL に戦闘の指定があれば、すぐ始める
  useEffect(() => {
    const join = joinFromUrl();
    if (join) start(join);
    return () => {
      const c = conn.current;
      conn.current = null;
      c?.close();
    };
  }, [start]);

  /** 開始画面へ戻る(戦闘は自動保存してある) */
  /** 開始画面へ戻る(screen:見せる画面。省略はタイトル) */
  const toMenu = useCallback((screen: MenuScreen = "title") => {
    const c = conn.current;
    conn.current = null;
    c?.close();
    previewSent.current.clear();
    setS(fresh("menu", screen));
  }, []);

  // 再生のアニメーション。終わったら新しいビューで次の作戦フェイズへ
  useEffect(() => {
    if (s.phase !== "replay") return;
    let raf = 0;
    const start = performance.now();
    const rp = s.last?.replay;
    // 地上の再生は元の長さ。航空の場面は別の時計で流し、地上の再生が終わっても残っていれば最後まで流す(ユーザー判断)
    const ms = rp ? groundReplayMs(rp) : REPLAY_MS;
    const endMs = Math.max(ms, rp?.flights?.length ? airShowEndMs(buildAirShow(rp, ms, () => "")) : 0);
    // 速さと一時停止は再生の途中でも変えられる(毎フレーム、いまの値で進める)
    let last = start;
    let el = 0;
    const tick = () => {
      const now = performance.now();
      const { replaySpeed, replayPaused } = latest.current;
      if (!replayPaused) el = Math.min(endMs, el + (now - last) * replaySpeed);
      last = now;
      const t = Math.min(1, el / ms);
      setS((p) => (p.phase === "replay" ? { ...p, replayProgress: t, replayElapsedMs: el } : p));
      if (el < endMs) raf = requestAnimationFrame(tick);
      else finishReplay();
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [s.phase]);

  const finishReplay = useCallback(() => {
    setS((p) => {
      if (p.phase !== "replay") return p;
      const view = pendingView.current ?? p.view;
      const history = view && !p.history.some((h) => h.turn === view.turn) ? [...p.history, progressOf(view)] : p.history;
      return { ...p, view, modifiers: pendingModifiers.current ?? p.modifiers, history, phase: p.last?.result ? "over" : "planning", replayProgress: 1 };
    });
  }, []);

  // 経路の見積もり:下書きが変わったら(少し待って)サーバーに頼む。下書きが消えた部隊の見積もりは消す
  useEffect(() => {
    if (s.phase !== "planning") return;
    const want = previewRequests(s);
    const stale = Object.keys(s.previews).filter((id) => want[id]?.key !== s.previews[id]!.key);
    if (stale.length) {
      setS((p) => {
        const previews = { ...p.previews };
        for (const id of stale) delete previews[id];
        return { ...p, previews };
      });
    }
    for (const id of [...previewSent.current.keys()]) if (!want[id]) previewSent.current.delete(id);
    const timer = setTimeout(() => {
      for (const [unitId, r] of Object.entries(want)) {
        if (previewSent.current.get(unitId)?.key === r.key) continue;
        const requestId = nextRequestId.current++;
        previewSent.current.set(unitId, { requestId, key: r.key });
        conn.current?.send({ type: "preview", requestId, unitId, waypoints: r.waypoints, moveMode: r.moveMode });
      }
    }, PREVIEW_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [s.phase, s.orders, s.view]);

  // 手引き:いまの段の条件を満たしたら、次の段へ進む
  useEffect(() => {
    const t = s.tutorial;
    const until = t?.def.steps[t.step]?.until;
    if (!t || !until || t.step >= t.def.steps.length - 1 || !tutorialDone(until, s)) return;
    setS((p) => (p.tutorial === t ? { ...p, tutorial: { ...t, step: t.step + 1 } } : p));
  }, [s]);

  const supportUsed = supportPointsOf(s.hq);
  const supportLeft = s.info && s.view ? supportPointsAvailable(s.info, s.view) : null;
  const patchOrder = (p: GameState, unitId: string, patch: { [K in keyof UnitOrder]?: UnitOrder[K] | undefined }): Record<string, UnitOrder> => {
    if (!controls(p, unitId)) return p.orders;
    const next = { ...(p.orders[unitId] ?? { unitId }), ...patch } as UnitOrder;
    for (const k of Object.keys(next) as (keyof UnitOrder)[]) if (next[k] === undefined) delete next[k];
    return { ...p.orders, [unitId]: next };
  };

  return {
    s,
    start,
    toMenu,
    /** 下書きの司令部コマンドが使う支援ポイント */
    supportUsed,
    /** このターンに使える支援ポイント(null は無制限) */
    supportLeft,
    select: (id: string | null) => setS((p) => ({ ...p, selected: id === null ? null : flagshipFor(id, p.info, p.view), group: [], groupFormation: null, targeting: null })),
    /** 戦隊の中の1隻だけを選ぶ(命令すると、その艦は戦隊を離れる) */
    selectExact: (id: string) => setS((p) => ({ ...p, selected: id, group: [], groupFormation: null, targeting: null })),
    /** まとめた選択に加える・外す(Shift+クリック)。上級部隊から選んだまとまりは崩れる */
    toggleGroup: (id: string) =>
      setS((p) => {
        const base = p.group.length > 0 ? p.group : p.selected ? [p.selected] : [];
        const group = base.includes(id) ? base.filter((x) => x !== id) : [...base, id];
        const selected = group.includes(id) ? id : (group[0] ?? null);
        return { ...p, group: group.length >= 2 ? group : [], groupFormation: null, selected, targeting: null };
      }),
    /** まとめて選ぶ(範囲選択・上級部隊の隷下)。formation を渡すと、上級部隊へのまとめた命令になる */
    setGroup: (ids: string[], formation: string | null = null) =>
      setS((p) => {
        const own = new Set(p.view?.own.filter((u) => !u.routed && controls(p, u.id)).map((u) => u.id) ?? []);
        const group = ids.filter((id) => own.has(id));
        if (group.length < 2) return { ...p, group: [], groupFormation: null, selected: group[0] ?? null, targeting: null };
        return { ...p, group, groupFormation: formation, selected: group[0]!, targeting: null };
      }),
    /** まとめた命令:選んだ部隊を target を中心に横一列に並べる。facing を省くと、部隊の重心から target を向く */
    orderGroup: (target: Vec2, facing: number | null) =>
      setS((p) => {
        const info = p.info;
        const members = p.view?.own.filter((u) => p.group.includes(u.id)) ?? [];
        if (!info || members.length === 0) return p;
        const c = { x: members.reduce((a, u) => a + u.pos.x, 0) / members.length, y: members.reduce((a, u) => a + u.pos.y, 0) / members.length };
        const f = info.frontage;
        const widthOf = (u: (typeof members)[number]) => {
          const base = f.byToe[u.toe] ?? 0;
          const st = info.stances.find((x) => x.id === (p.orders[u.id]?.stance ?? u.stance));
          return (u.strength < f.reducedBelowStrength ? base * f.reducedMultiplier : base) * (st?.frontageMultiplier ?? 1);
        };
        const planned = lineUpOrders(
          members.map((u) => ({ id: u.id, pos: u.pos, widthM: widthOf(u), artillery: (info.artilleryRanges[u.id] ?? 0) > 0 })),
          { target, facing: facing ?? bearing(c, target), ...(p.groupFormation ? { group: p.groupFormation } : {}) },
        );
        let orders = p.orders;
        for (const o of planned) {
          const u = members.find((x) => x.id === o.unitId)!;
          orders = patchOrder({ ...p, orders }, o.unitId, { ...o, pursue: undefined, moveMode: intendedMode(u, orders[o.unitId]) });
        }
        return { ...p, orders };
      }),
    /** まとめて選んだ部隊すべてに、同じ変更(隊形・姿勢・停止後に展開・停止)を入れる */
    setGroupOrder: (patch: (u: SideView["own"][number]) => { [K in keyof UnitOrder]?: UnitOrder[K] | undefined }) =>
      setS((p) => {
        let orders = p.orders;
        for (const u of p.view?.own.filter((x) => p.group.includes(x.id)) ?? []) {
          orders = patchOrder({ ...p, orders }, u.id, { ...patch(u), ...(p.groupFormation ? { group: p.groupFormation } : {}) });
        }
        return { ...p, orders };
      }),
    setOrder: (unitId: string, patch: { [K in keyof UnitOrder]?: UnitOrder[K] | undefined }) => setS((p) => ({ ...p, orders: patchOrder(p, unitId, patch) })),
    /** 海戦の戦隊の命令を下書きする(書いた項目だけ。undefined はその項目を下書きから外す) */
    setSeaOrder: (squadron: string, patch: { [K in keyof SeaOrder]?: SeaOrder[K] | undefined }) =>
      setS((p) => {
        const next: Record<string, unknown> = { ...(p.seaOrders[squadron] ?? { squadron }) };
        for (const [k, v] of Object.entries(patch)) {
          if (v === undefined) delete next[k];
          else next[k] = v;
        }
        return { ...p, seaOrders: { ...p.seaOrders, [squadron]: next as SeaOrder } };
      }),
    /** 攻撃隊の編成の下書きを変える(null でやめる)。主目標が決まっていれば、先頭の隊の命令も作り直す */
    setPkgDraft: (d: PackageDraft | null) =>
      setS((p) => {
        let orders = p.orders;
        const prev = p.pkgDraft;
        if (!d) {
          if (prev && p.orders[prev.lead]?.air?.kind === "package") orders = patchOrder(p, prev.lead, { air: undefined });
          return { ...p, pkgDraft: null, orders };
        }
        // 編入した隊の単独の命令は消す(攻撃隊の命令で出るので)
        for (const m of d.members) if (m.id !== d.lead && p.orders[m.id]?.air) orders = patchOrder({ ...p, orders }, m.id, { air: undefined });
        if (d.target !== undefined) orders = patchOrder({ ...p, orders }, d.lead, { air: packageOrderOf(d) as never });
        return { ...p, pkgDraft: d, orders };
      }),
    clearSeaOrder: (squadron: string) =>
      setS((p) => {
        const { [squadron]: _removed, ...rest } = p.seaOrders;
        return { ...p, seaOrders: rest };
      }),
    clearOrder: (unitId: string) =>
      setS((p) => {
        const { [unitId]: _removed, ...rest } = p.orders;
        return { ...p, orders: rest };
      }),
    setTargeting: (t: Targeting) => setS((p) => ({ ...p, targeting: t })),
    addHq: (c: HqCommand) =>
      setS((p) => ({
        ...p,
        targeting: null,
        // 同じ砲兵への砲撃・同じ部隊への近接航空支援は1つまで(置き換える)
        hq: [
          ...p.hq.filter(
            (x) =>
              !(c.type === "fireMission" && x.type === "fireMission" && x.unitId === c.unitId) &&
              !(c.type === "closeAirSupport" && x.type === "closeAirSupport" && x.unitId === c.unitId) &&
              !(c.type === "ambushTeam" && x.type === "ambushTeam" && x.unitId === c.unitId) &&
              !(c.type === "recallAmbushTeam" && x.type === "recallAmbushTeam" && x.unitId === c.unitId) &&
              !(c.type === "airAssault" && x.type === "airAssault" && x.unitId === c.unitId),
          ),
          c,
        ],
      })),
    removeHq: (i: number) => setS((p) => ({ ...p, hq: p.hq.filter((_, k) => k !== i) })),
    endTurn: () => {
      const p = latest.current;
      if (p.phase !== "planning" || !p.view) return;
      const seaOrders = Object.values(p.seaOrders).filter((o) => Object.keys(o).some((k) => k !== "squadron" && (o as Record<string, unknown>)[k] !== undefined));
      playSfx("turnEnd");
      conn.current?.send({ type: "submitTurn", turn: p.view.turn, orders: Object.values(p.orders).filter((o) => hasContent(o) && controls(p, o.unitId)), hqCommands: p.hq, ...(seaOrders.length ? { seaOrders } : {}) });
      setS((q) => ({ ...q, phase: "waiting", error: null, selected: null, group: [], groupFormation: null, targeting: null }));
    },
    skipReplay: finishReplay,
    setReplaySpeed: (v: number) => {
      try {
        localStorage.setItem("brigade.replaySpeed", String(v));
      } catch {}
      setS((p) => ({ ...p, replaySpeed: v, replayPaused: false }));
    },
    toggleReplayPause: () => setS((p) => ({ ...p, replayPaused: !p.replayPaused })),
    dismissError: () => setS((p) => ({ ...p, error: null })),
    tutorialStep: (delta: number) =>
      setS((p) => (p.tutorial ? { ...p, tutorial: { ...p.tutorial, step: Math.max(0, Math.min(p.tutorial.def.steps.length - 1, p.tutorial.step + delta)) } } : p)),
    closeTutorial: () => setS((p) => ({ ...p, tutorial: null })),
  };
}

export type Game = ReturnType<typeof useGame>;

/** 攻撃隊の編成の下書き */
export interface PackageDraft {
  lead: string;
  members: { id: string; aircraft?: number; mission?: string; altitude?: "low" | "medium" | "high" }[];
  route: { x: number; y: number }[];
  roe: { targets?: "primary" | "nearby" | "largest"; fighters?: "escort" | "sweep"; abort?: "none" | "half" };
  /** 主目標(その陣営から見た contactId) */
  target?: string;
}

/** 下書きから攻撃隊の命令を作る */
export function packageOrderOf(d: PackageDraft) {
  const roe = Object.fromEntries(Object.entries(d.roe).filter(([, v]) => v !== undefined));
  return {
    kind: "package" as const,
    target: d.target!,
    members: d.members,
    ...(d.route.length ? { route: d.route } : {}),
    ...(Object.keys(roe).length ? { roe } : {}),
  };
}
