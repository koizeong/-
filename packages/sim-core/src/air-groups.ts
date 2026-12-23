import { applyBomb, applyShell, applyTorpedo } from "./sea/damage.js";
import { loadoutToeId } from "./loadouts.js";
import { commanderEffect } from "./commanders.js";
import { antiAirOf } from "./air.js";
import { detectionLevel, type DetectionLevel } from "./detection.js";
import { armorNow } from "./armor.js";
import { damageTakenFactors, factorProduct, type FireResult } from "./combat.js";
import type { SimContext } from "./context.js";
import { bearing, distance, type Vec2 } from "./geometry.js";
import type { IntelState } from "./intel.js";
import { rollPowerLoss, type GunneryResult } from "./gunnery.js";
import { isNaval, isShip, navalFormationOf } from "./naval.js";
import { trainingOf } from "./training.js";
import type { Rng } from "./rng.js";
import { toeFire, toeHitPoints } from "./toe.js";
import { cloneUnit, type AirState, type Unit } from "./unit.js";
import { refreshSubContacts, subKnownTo, type AswEvent } from "./sea/submarine.js";
import { formationMembers } from "./orders.js";
import { searchPlan, type SearchPlan } from "./air-search.js";

/**
 * 盤上の航空隊(編制表の air)。母艦(空母の戦隊)か陸の飛行場を基地にし、目標を指すと飛んで行って攻撃し、
 * 帰って積み直してから、また出られる。往復は自動(プレイヤーが決めるのは行き先だけ)。
 * 地上・艦上の撃ち合い(直接射撃)には加わらず、撃たれもしない。損害を受けるのは空戦と対空射撃だけ。
 * 目標の保持・阻止圏・包囲には数えない
 */

/**
 * 航空隊への命令。strike=敵の部隊(その陣営から見た contactId)を攻撃 / cap=味方の部隊か戦隊・任務部隊(上級部隊の ID)の上空を守る /
 * search=地点を索敵 / return=帰投。aircraft:出す機数(省略は全部。待機中の隊から分けて出し、残りは待機を続ける。分けた隊は帰って積み直すと元の隊に戻る)
 */
export type AirOrder =
  /**
   * approach:進入の向き(beam=舷側へ回り込む)・sync:協同攻撃(同じ目標の協同の隊とそろえる)・
   * capShare:戦闘機の隊の一部(割合)を母艦・飛行場の上空直衛に残す(AIR2)
   */
  | ({ kind: "strike"; target: string; aircraft?: number; approach?: "beam" | "direct"; sync?: boolean; capShare?: number; pkg?: PackageTag } & AirMissionFields)
  /**
   * 攻撃隊(PKG1):命令を受けた隊を含む members を1つの攻撃隊に編入して target を攻める。母艦・飛行場の上で集まり、
   * いちばん遅い隊の速さで route(経由点)をたどり、目標の手前で役割ごとに分かれる。役割は兵装から自動で決まり、
   * members の mission・altitude で隊ごとに変えられる(「詳しく」)。roe=交戦規定
   */
  | { kind: "package"; target: string; members: PackageMember[]; route?: Vec2[]; roe?: PackageRoe }
  /** pursuitM:迎え撃つ敵を追う距離(守るものから。省略はルールパック・シナリオの決まり) */
  | ({ kind: "cap"; over: string; aircraft?: number; pursuitM?: number } & AirMissionFields)
  /** 即時待機(AIR2):母艦・飛行場で待ち、守るものから radiusM の内に敵の攻撃機・索敵機が来たら aircraft 機ずつ上げて迎え撃つ */
  | ({ kind: "alert"; over: string; radiusM: number; aircraft?: number } & AirMissionFields)
  /** sector:扇の索敵(point の向きと距離を真ん中に、開き arcDeg を線の数で割って1本ずつ分遣を出す。docs/air-missions.md の5) */
  /**
   * route:経由点(この順にたどってから point へ)・area:point を真ん中・radiusM の円を掃く区域の索敵(線ごとに切れ目を受け持つ)。
   * 往復の道のりが行動半径の2倍を超える経由点は弾き、円は届く所で打ち切る(air-search.ts。docs/air-missions.md の18)
   */
  | ({ kind: "search"; point: Vec2; aircraft?: number; sector?: { arcDeg: number; lines?: number }; route?: Vec2[]; area?: { radiusM: number } } & AirMissionFields)
  /** 区域の哨戒:地図に描いた円の上で待ち、入った敵の機を迎え撃つ(戦闘機・早期警戒機) */
  | ({ kind: "patrol"; area: Vec2; radiusM: number; aircraft?: number; pursuitM?: number } & AirMissionFields)
  | { kind: "return" }
  /** 兵装の積み替え(母艦・飛行場にいる隊だけ。隊まるごと。編制表の air.loadouts の id。積み替えの間は出られない) */
  | { kind: "rearm"; loadout: string };

/** 攻撃隊に編入する隊(aircraft:出す機数。省略は全部) */
export interface PackageMember {
  id: string;
  aircraft?: number;
  mission?: string;
  altitude?: AirAltitude;
}

/**
 * 攻撃隊の交戦規定。targets:primary=主目標だけ / nearby=主目標が見つからなければ近くの艦 / largest=見つけたいちばん大きな艦。
 * fighters:escort=近接護衛 / sweep=前方掃討。abort:half=始めの機数の半分(airGroups.package.abortBelow)を割ったら引き返す
 */
export interface PackageRoe {
  targets?: "primary" | "nearby" | "largest";
  fighters?: "escort" | "sweep";
  abort?: "none" | "half";
}

/** 攻撃隊の札(隊ごとの AirState.pkg。同じ id の隊が1つの攻撃隊) */
export interface PackageTag {
  id: string;
  /** 集合の点(命令のときの先頭の隊の基地) */
  rally: Vec2;
  route: Vec2[];
  roe: Required<PackageRoe>;
  /** 始めの機数の合計(引き返す条件に使う) */
  startAircraft: number;
  /** 次に向かう経由点の番号 */
  leg?: number;
  /** 集合の点で待った秒 */
  waitSec?: number;
  /** 集合を終えて目標へ出た(と、その刻み) */
  departed?: boolean;
  departedAt?: number;
  /** 目標の手前で分かれた */
  split?: boolean;
  /** 集合に間に合わず、出た後から1隊で追った(協同攻撃で待たない・待たせない) */
  late?: boolean;
  /**
   * 離れた基地の隊(基地が集合の点から joinRadiusM より遠い。ユーザー判断 2026-12 で協同攻撃を攻撃隊へ組み込んだ):
   * 集合せず自分の基地からまっすぐ目標へ向かい、分かれる距離で本隊が分かれるのを待ってから一緒に攻撃に入る
   */
  remote?: boolean;
  /** 主目標の部隊の ID */
  primary?: string;
  /** 交戦規定で選び直した目標(分かれた後、攻撃に入るまで選び直す。攻撃隊の隊は同じ目標へ) */
  retarget?: string;
}

/** 飛ぶ高さの帯 */
export type AirAltitude = "low" | "medium" | "high";

/**
 * 任務プリセット(ルールパックの airGroups.missions の id)と、「詳しく」で変えた高さ。どちらも省略できる(前の命令のまま動く)。
 * docs/air-missions.md
 */
export interface AirMissionFields {
  mission?: string;
  altitude?: AirAltitude;
}

/** 隊の飛ぶ高さ:命令で決めた高さ、なければ編制表の air.altitude、なければ中 */
export function altitudeOf(u: Unit, ctx: Pick<SimContext, "toes">): AirAltitude {
  return u.air?.altitude ?? ctx.toes.toes[u.toe]?.air?.altitude ?? "medium";
}

/**
 * 高さの帯の効き目(ルールパックの airGroups.altitude.bands)。命令で高さを決めた隊(u.air.altitude)だけに効く
 * (編制表の高さ=ヘリコプターの低空などは前からの決まりで効いている)。書かない帯・ルールパックは1
 */
export function altitudeBand(u: Unit, key: "radarMultiplier" | "antiAirTakenMultiplier" | "bombHitMoving" | "bombHitStationary" | "airCombatTakenMultiplier", ctx: Pick<SimContext, "rules">): number {
  const alt = u.air?.altitude;
  if (!alt) return 1;
  return ctx.rules.airGroups?.altitude?.bands[alt]?.[key] ?? 1;
}

/** 命令の任務プリセット(なければ undefined) */
export function missionOf(o: AirOrder, ctx: Pick<SimContext, "rules">) {
  if (o.kind === "return" || o.kind === "rearm" || o.kind === "package" || o.mission === undefined) return undefined;
  return ctx.rules.airGroups?.missions?.[o.mission];
}

/** 命令の高さ:「詳しく」で決めた高さ、なければプリセットの高さ */
export function orderAltitude(o: AirOrder, ctx: Pick<SimContext, "rules">): AirAltitude | undefined {
  if (o.kind === "return" || o.kind === "rearm" || o.kind === "package") return undefined;
  return o.altitude ?? missionOf(o, ctx)?.altitude;
}

/** 航空隊の機数(編制表の機数の合計) */
export function aircraftOf(toe: { elements: readonly { count: number }[] }): number {
  return toe.elements.reduce((n, e) => n + e.count, 0);
}

/**
 * 航空隊の対艦誘導弾(CW6。武器の missile。ルールパックの naval.missiles がなければ持たない):
 * 誘導弾ごとの機数 × 1機の発数、いちばん遠く届く射程
 */
export function airMissiles(u: Unit, ctx: Pick<SimContext, "toes" | "weapons" | "rules">): { weapon: string; count: number; rangeM: number }[] {
  if (!ctx.rules.naval?.missiles) return [];
  const out: { weapon: string; count: number; rangeM: number }[] = [];
  for (const e of ctx.toes.toes[u.toe]?.elements ?? []) {
    for (const ref of e.weapons) {
      const m = ctx.weapons.weapons[ref.weapon]?.missile;
      if (!m) continue;
      const count = Math.round(e.count * ref.count * u.strength);
      if (count > 0) out.push({ weapon: ref.weapon, count, rangeM: m.rangeM });
    }
  }
  return out;
}

/** 今の機数(編制表の機数 × 戦力) */
export function aircraftNow(u: Unit, ctx: Pick<SimContext, "toes">): number {
  return Math.round(aircraftOf(ctx.toes.toes[u.toe]!) * u.strength);
}

/**
 * 上空直衛で守るもの:味方の部隊か、戦隊・任務部隊(上級部隊)。上級部隊なら、隷下の生きている空母(いなければ最初の生きている艦)の上を守る
 */
export function capAnchor(over: string, side: string, units: Iterable<Unit>, ctx: Pick<SimContext, "formations" | "toes">): Unit | undefined {
  const list = [...units];
  const direct = list.find((x) => x.id === over && x.side === side && x.strength > 0);
  if (direct) return direct;
  const f = ctx.formations?.[over];
  if (!f) return undefined;
  const members = formationMembers(over, ctx);
  const ships = list.filter((x) => members.has(x.id) && x.side === side && x.strength > 0 && !ctx.toes.toes[x.toe]?.air && !x.detached);
  return ships.find((x) => ctx.toes.toes[x.toe]?.carrier) ?? ships[0];
}

/**
 * 出撃の見込み(画面で、どこまで行き、いつ帰ってくるかを見せる)。直線で行き帰りし、基地は今の位置のままとみる。
 * cap は来るまでの時間 + capMinutes 上にいて帰る。strike は着いてから strikeMinutes 攻撃して帰る。search は着いたら帰る
 */
export function airSortieTimes(p: {
  now: number;
  /** 発艦までの待ち(秒) */
  launchWaitSec: number;
  kind: "strike" | "cap" | "search";
  from: Vec2;
  to: Vec2;
  home: Vec2;
  speedMpm: number;
  strikeMinutes: number;
  capMinutes: number;
  turnaroundMinutes: number;
  /** 直衛ですでに上にいる刻限(飛んでいる隊) */
  untilSec?: number;
}): { launchAt: number; arriveAt: number; leaveAt: number; homeAt: number; readyAt: number } {
  const v = p.speedMpm / 60;
  const launchAt = p.now + p.launchWaitSec;
  const arriveAt = launchAt + distance(p.from, p.to) / v;
  const leaveAt = p.kind === "strike" ? arriveAt + p.strikeMinutes * 60 : p.kind === "cap" ? (p.untilSec ?? arriveAt + p.capMinutes * 60) : arriveAt;
  const homeAt = Math.max(leaveAt, arriveAt) + distance(p.to, p.home) / v;
  return { launchAt, arriveAt, leaveAt, homeAt, readyAt: homeAt + p.turnaroundMinutes * 60 };
}

export function isAirGroup(u: Pick<Unit, "toe">, ctx: Pick<SimContext, "toes">): boolean {
  return !!ctx.toes.toes[u.toe]?.air;
}

/** 飛んでいる(地上・艦上で待っていない) */
/** 急降下爆撃の装備(ダイブブレーキ)のある機種か(編制表の air.diveCapable が true) */
export function hasDiveBrakes(toe: string, ctx: Pick<SimContext, "toes">): boolean {
  return ctx.toes.toes[toe]?.air?.diveCapable === true;
}

/** 急降下爆撃のできる機種か(編制表の air.diveCapable。攻撃機は装備のある true だけ、戦闘機は省略で出せる=装備がなく当たりにくい) */
export function diveCapable(toe: string, ctx: Pick<SimContext, "toes">): boolean {
  const air = ctx.toes.toes[toe]?.air;
  if (!air) return false;
  return air.diveCapable ?? air.role !== "strike";
}

/** 夜に飛べる隊か(編制表の air.nightCapable、ルールパックの airGroups.night.radarAllWeather なら機上の電探を持つ機も。AIR3) */
export function nightCapable(u: Pick<Unit, "toe">, ctx: Pick<SimContext, "toes" | "rules">): boolean {
  const night = ctx.rules.airGroups?.night;
  const air = ctx.toes.toes[u.toe]?.air;
  if (!night || !air) return false;
  return !!air.nightCapable || (night.radarAllWeather && !!air.radar);
}

/** 夜・暗い間か(盤上の航空隊の決まりでの) */
export function airDark(ctx: Pick<SimContext, "phase" | "dark">): boolean {
  return ctx.phase === "night" || !!ctx.dark;
}

/** 今この隊が飛べるか:飛べない天候は誰も、夜・暗い間は夜に飛べる隊だけ(AIR3) */
export function canFlyNow(u: Pick<Unit, "toe">, ctx: SimContext): boolean {
  if (ctx.noFly) return false;
  return !airDark(ctx) || nightCapable(u, ctx);
}

/** 夜の攻撃の命中の倍率(airGroups.night。吊光弾を落とす隊は flareHitMultiplier) */
export function nightHitMultiplier(g: Unit, ctx: SimContext): number {
  const n = ctx.rules.airGroups?.night;
  if (!n || !airDark(ctx)) return 1;
  return g.air?.flares ? n.flareHitMultiplier : n.hitMultiplier;
}

/** 任務プリセットがこのシナリオの年に使えるか(fromYear) */
export function missionAvailable(p: { fromYear?: number | undefined }, ctx: Pick<SimContext, "year">): boolean {
  return p.fromYear === undefined || ctx.year === undefined || ctx.year >= p.fromYear;
}

/** 対電波放射源の誘導弾を積んでいるか(SEAD の任務。AIR3) */
export function hasAntiRadiation(u: Pick<Unit, "toe">, ctx: Pick<SimContext, "toes" | "weapons">): boolean {
  return (ctx.toes.toes[u.toe]?.elements ?? []).some((e) => e.weapons.some((w) => ctx.weapons.weapons[w.weapon]?.antiRadiation));
}

/** 周回している味方の給油機(AIR3。区域の哨戒の上にいる、編制表の air.tanker の隊) */
export function tankersOnStation(side: string, units: readonly Unit[], ctx: Pick<SimContext, "toes">): Unit[] {
  return units.filter((x) => x.side === side && x.strength > 0 && x.air?.status === "cap" && !!x.air.area && !!ctx.toes.toes[x.toe]?.air?.tanker);
}

/** 行動半径(給油機が周回していれば airGroups.tanker.rangeShare だけ延びる。AIR3) */
export function effectiveRadiusM(u: Unit, units: readonly Unit[], ctx: SimContext): number {
  const radius = ctx.toes.toes[u.toe]!.air!.radiusM;
  const t = ctx.rules.airGroups?.tanker;
  if (!t || ctx.toes.toes[u.toe]?.air?.tanker) return radius;
  return tankersOnStation(u.side, units, ctx).length > 0 ? radius * (1 + t.rangeShare) : radius;
}

/**
 * 電子妨害(AIR3):飛んでいる妨害の機(編制表の air.jammer)の radiusM の内の味方の飛んでいる航空隊に、いちばん強い妨害の倍率を付ける
 * (敵の電探の距離・電波誘導の誘導弾の当たる見込み。ステップごとに付け直す)
 */
export function updateJamming(units: readonly Unit[], ctx: Pick<SimContext, "toes">): void {
  const jammers = units.filter((x) => x.strength > 0 && x.air && isAirborne(x) && ctx.toes.toes[x.toe]?.air?.jammer);
  for (const u of units) {
    if (!u.air) continue;
    let m = 1;
    if (isAirborne(u)) {
      for (const j of jammers) {
        const jm = ctx.toes.toes[j.toe]!.air!.jammer!;
        if (j.side === u.side && distance(j.pos, u.pos) <= jm.radiusM) m = Math.min(m, jm.multiplier);
      }
    }
    if (m < 1) u.air.jam = m;
    else delete u.air.jam;
  }
}

export function isAirborne(u: Unit): boolean {
  const s = u.air?.status;
  return s === "outbound" || s === "attacking" || s === "returning" || s === "cap" || s === "searching";
}

/** 基地の位置(母艦が沈んでいれば undefined) */
export function airBasePos(u: Unit, units: readonly Unit[]): Vec2 | undefined {
  const a = u.air;
  if (!a) return undefined;
  if (a.baseId !== undefined) {
    const base = units.find((x) => x.id === a.baseId && x.strength > 0);
    return base?.pos;
  }
  return a.basePos;
}

/** 発着艦できる基地か(陸の飛行場はいつも。母艦は戦力が carrierOpsMinStrength 以上) */
export function baseOperational(u: Unit, units: readonly Unit[], ctx: SimContext): boolean {
  const a = u.air;
  if (!a) return false;
  if (a.baseId === undefined) return a.basePos !== undefined;
  const base = units.find((x) => x.id === a.baseId);
  if (base && deckClosed(base, ctx)) return false;
  return !!base && base.strength >= (ctx.rules.airGroups?.carrierOpsMinStrength ?? 0);
}

/**
 * 母艦の甲板がしばらく使えない(火災が大きい・飛行甲板の穴をふさぎ終えていない)。戦力が残っていれば、時間がたてば戻る
 */
export function deckClosed(base: Unit, ctx: SimContext): boolean {
  const maxFire = ctx.rules.airGroups?.carrierOpsMaxFire;
  // 火災の大きい母艦は発着艦できない
  if (maxFire !== undefined && (base.hull?.fire ?? base.shipDamage?.fire ?? 0) > maxFire) return true;
  // 飛行甲板の穴(naval.damage.flightDeck)
  const fd = ctx.rules.naval?.damage?.flightDeck;
  return !!fd && (base.hull?.flightDeck ?? 0) > fd.opsMax;
}

/** 命令を確かめる(弾く理由。よければ null)。目標の敵は intel で探す */
export function validateAirOrder(u: Unit, o: AirOrder, units: ReadonlyMap<string, Unit>, ctx: SimContext, intel: IntelState): string | null {
  const toe = ctx.toes.toes[u.toe]!;
  if (!toe.air || !u.air) return "航空隊ではありません";
  if (!ctx.rules.airGroups) return "このルールパックでは航空隊を使えません";
  if (o.kind === "return") return isAirborne(u) || u.air.status === "spotting" || u.air.standing || u.air.alert ? null : "飛んでいません";
  if (o.kind === "rearm") {
    const lo = toe.air.loadouts?.find((l) => l.id === o.loadout);
    if (!lo) return "その兵装は選べません";
    if (u.air.status !== "ready" && u.air.status !== "rearming") return "積み替えられるのは、母艦・飛行場で待機・積み直し中の隊だけです";
    const target = loadoutToeId(toe.air.baseToe ?? u.toe, toe, lo.id);
    if ((u.air.convertTo ?? u.toe) === target) return "もうその兵装です";
    return null;
  }
  if (o.kind === "package") return validatePackage(u, o, units, ctx, intel);
  // 任務プリセット(docs/air-missions.md)
  const preset = missionOf(o, ctx);
  if (o.mission !== undefined) {
    if (!preset) return "その任務はありません";
    if (preset.kind !== o.kind) return "その任務には使えない命令です";
    if (preset.roles && !preset.roles.includes(toe.air.role)) return `この隊は「${preset.name}」に出せません`;
    if (!missionAvailable(preset, ctx)) return `「${preset.name}」は ${preset.fromYear}年からです`;
    if (preset.night && !nightCapable(u, ctx)) return "この隊は夜に飛べません";
    if (preset.dive && !diveCapable(u.air?.convertTo ?? u.toe, ctx)) return "この機種は急降下爆撃ができません(水平爆撃だけ)";
    if (preset.missile && airMissiles(u, ctx).length === 0) return "この隊は誘導弾を積んでいません";
    if (preset.sead && !hasAntiRadiation(u, ctx)) return "この隊は対電波放射源の誘導弾を積んでいません";
    if (preset.jam && !toe.air.jammer) return "この隊は電子妨害の機ではありません";
    if (preset.tanker && !toe.air.tanker) return "この隊は給油機ではありません";
  }
  if (o.kind === "patrol" && (!Number.isFinite(o.area.x) || !Number.isFinite(o.area.y) || !(o.radiusM > 0))) return "哨戒の区域が不正です";
  if (o.kind === "search" && o.sector && (!(o.sector.arcDeg > 0) || o.sector.arcDeg > 360 || (o.sector.lines !== undefined && !(o.sector.lines >= 1)))) return "索敵の扇が不正です";
  if (o.kind === "search" && o.sector && (o.route?.length || o.area)) return "扇の索敵には経由点・区域を付けられません";
  if (o.kind === "search" && o.route && (o.route.length > (ctx.rules.airGroups.searchMaxWaypoints ?? 8) || o.route.some((p) => !Number.isFinite(p.x) || !Number.isFinite(p.y)))) return "索敵の経由点が多すぎるか不正です";
  if (o.kind === "search" && o.area && !(o.area.radiusM > 0)) return "索敵の区域が不正です";
  // 兵装:プリセットの兵装を今積んでいなければ、積み替えられる隊だけ(積み替えてから出る)
  const swap = preset?.loadout ? loadoutSwap(u, preset.loadout, ctx) : null;
  if (swap === undefined) return preset!.loadout === "torpedo" ? "この隊は魚雷を積めません" : "この隊は爆弾を積めません";
  const alt = orderAltitude(o, ctx);
  const kindAfter = swap ? preset!.loadout : ordnanceKind(u, ctx);
  if (alt !== undefined && alt !== "low" && kindAfter === "torpedo" && o.kind === "strike" && ctx.rules.airGroups.altitude?.torpedoNeedsLow) return "魚雷は低空でしか落とせません";
  if ((o.kind === "cap" || o.kind === "patrol") && o.pursuitM !== undefined && !(o.pursuitM > 0)) return "追う距離が不正です";
  if (o.kind === "strike" && o.capShare !== undefined) {
    if (!(o.capShare > 0 && o.capShare < 1)) return "直衛に残す割合が不正です";
    if (toe.air.role !== "fighter") return "直衛に残せるのは戦闘機の隊だけです";
    if (u.air.baseId === undefined) return "直衛に残せるのは、母艦・飛行場の部隊から出る隊だけです";
  }
  // 即時待機:母艦・飛行場で待つ(夜も置いておける。上げるのは昼だけ)
  if (o.kind === "alert") {
    if (toe.air.role !== "fighter") return "即時待機は戦闘機だけです";
    if (!(o.radiusM > 0)) return "迎え撃つ半径が不正です";
    if (u.air.status !== "ready" && u.air.status !== "rearming") return "即時待機に置けるのは、母艦・飛行場にいる隊だけです";
    if (!capAnchor(o.over, u.side, units.values(), ctx)) return "守る味方が見つかりません";
    if (o.aircraft !== undefined && !(o.aircraft >= 1 && o.aircraft <= aircraftNow(u, ctx))) return "そんなに多くの機はいません";
    return null;
  }
  if (u.air.status === "spotting") return "発艦の準備中です(取りやめは帰投の命令で)";
  if (ctx.noFly) return "飛べない天候です";
  if (airDark(ctx) && !nightCapable(u, ctx)) return "夜・暗い間は発進できません";
  if (u.air.status === "rearming") return "積み直しの途中です";
  if (u.air.status === "outbound" || u.air.status === "attacking" || u.air.status === "returning") return "飛行中は行き先を変えられません(帰投だけできます)";
  const all = [...units.values()];
  if (u.air.status === "ready" && !baseOperational(u, all, ctx)) return "基地から発進できません(母艦の損傷)";
  const from = isAirborne(u) ? u.pos : airBasePos(u, all);
  if (!from) return "基地がありません";
  let at: Vec2;
  if (o.kind === "strike") {
    if (toe.air.role === "scout") return "索敵機は攻撃に出せません";
    const found = Object.entries(intel[u.side]?.entries ?? {}).find(([, e]) => e.contactId === o.target);
    if (!found || found[1].confirmedDestroyed) return "攻撃する敵が見つかりません";
    if (ctx.toes.toes[units.get(found[0])?.toe ?? ""]?.air) return "航空隊は攻撃の目標にできません(戦闘機の空戦で落とします)";
    at = found[1].lastSeenPos;
    const tUnit = units.get(found[0]);
    if (preset?.targets && tUnit && !preset.targets.some((k) => missionTargetFits(k, tUnit, ctx))) return `「${preset.name}」の目標になりません`;
  } else if (o.kind === "patrol") {
    if (preset?.armedRecon && toe.air.role === "scout") return "索敵機は戦闘哨戒に出せません";
    if (!preset?.asw && !preset?.armedRecon && !preset?.sead && !preset?.jam && !preset?.tanker && toe.air.role !== "fighter" && !(toe.air.role === "scout" && toe.airSearchRadarM)) return "区域の哨戒は戦闘機だけです(早期警戒機は周回できます)";
    at = o.area;
  } else if (o.kind === "cap") {
    // 早期警戒機(対空の捜索電探を持つ索敵機)も、守るものの上を周回できる(BVR3)
    if (toe.air.role !== "fighter" && !(toe.air.role === "scout" && toe.airSearchRadarM)) return "上空直衛は戦闘機だけです(早期警戒機は周回できます)";
    const over = capAnchor(o.over, u.side, units.values(), ctx);
    if (!over) return "守る味方が見つかりません";
    at = over.pos;
  } else {
    if (!Number.isFinite(o.point.x) || !Number.isFinite(o.point.y)) return "索敵の地点が不正です";
    at = o.point;
  }
  if (o.kind === "search" && (o.route?.length || o.area)) {
    const plan = searchPlanFor(u, o, from, all, ctx);
    if (plan.routeTooLong) return "経由点が遠すぎます(往復で行動半径の2倍を超えます)";
    if (!plan.reachable) return "索敵の区域まで届きません";
  } else if (distance(from, at) > effectiveRadiusM(u, all, ctx)) return "行動半径の外です";
  if (o.aircraft !== undefined) {
    if (u.air.status !== "ready") return "機数を分けて出せるのは、待機中の隊だけです";
    if (o.aircraft > aircraftNow(u, ctx)) return "そんなに多くの機はいません";
  }
  if (o.kind === "search" && o.sector && u.air.status !== "ready") return "扇の索敵に出せるのは、待機中の隊だけです";
  if (swap && u.air.status !== "ready") return "兵装を積み替えて出せるのは、待機中の隊だけです";
  return null;
}

/** 交戦規定の省略を埋める */
export function packageRoe(roe: PackageRoe | undefined): Required<PackageRoe> {
  return { targets: roe?.targets ?? "primary", fighters: roe?.fighters ?? "escort", abort: roe?.abort ?? "none" };
}

/**
 * 攻撃隊の隊の役割から決まる任務プリセット(「詳しく」で決めていなければ):戦闘機は近接護衛なら護衛、
 * 攻撃機は艦へは対艦誘導弾 → 魚雷=雷撃 → 爆弾=急降下爆撃、動かない施設へは爆弾=飛行場への攻撃。合うものがなければ任務なし
 */
export function packageMemberMission(g: Unit, target: Unit | undefined, roe: Required<PackageRoe>, ctx: SimContext): string | undefined {
  const spec = ctx.toes.toes[g.toe]?.air;
  const ms = ctx.rules.airGroups?.missions ?? {};
  const has = (id: string) => (ms[id] && missionAvailable(ms[id]!, ctx) ? id : undefined);
  if (!spec) return undefined;
  if (spec.role === "fighter") return roe.fighters === "escort" ? has("escort") : undefined;
  if (spec.role !== "strike" || !target) return undefined;
  const tt = ctx.toes.toes[target.toe];
  if (isShip(target, ctx)) {
    if (airMissiles(g, ctx).length > 0) return has("missile");
    const k = toeOrdnanceKind(g.air?.convertTo ?? g.toe, ctx);
    if (k === "torpedo") return has("torpedo");
    if (k === "bomb") return diveCapable(g.air?.convertTo ?? g.toe, ctx) ? has("dive") : undefined;
    return undefined;
  }
  if ((tt?.fixedSite || tt?.airbase) && toeOrdnanceKind(g.air?.convertTo ?? g.toe, ctx) === "bomb") return has("airfield");
  return undefined;
}

/** 攻撃隊の1つの隊への攻撃の命令 */
function packageStrikeOrder(m: PackageMember, g: Unit, target: Unit | undefined, roe: Required<PackageRoe>, ctx: SimContext, targetContact: string, pkg?: PackageTag): AirOrder {
  const mission = m.mission ?? packageMemberMission(g, target, roe, ctx);
  const strike = ctx.toes.toes[g.toe]?.air?.role === "strike";
  return {
    kind: "strike",
    target: targetContact,
    ...(m.aircraft !== undefined ? { aircraft: m.aircraft } : {}),
    ...(mission !== undefined ? { mission } : {}),
    ...(m.altitude !== undefined ? { altitude: m.altitude } : {}),
    ...(strike ? { sync: true } : {}),
    ...(pkg ? { pkg } : {}),
  };
}

/** 攻撃隊の目標の部隊(その陣営から見た contactId から) */
function packageTarget(side: string, contact: string, units: ReadonlyMap<string, Unit>, intel: IntelState): Unit | undefined {
  const found = Object.entries(intel[side]?.entries ?? {}).find(([, e]) => e.contactId === contact);
  return found ? units.get(found[0]) : undefined;
}

/** 攻撃隊の命令を確かめる:隊ごとに攻撃の命令として確かめ、基地の近さ・経路の長さも見る */
function validatePackage(u: Unit, o: Extract<AirOrder, { kind: "package" }>, units: ReadonlyMap<string, Unit>, ctx: SimContext, intel: IntelState): string | null {
  const pr = ctx.rules.airGroups?.package;
  if (!pr) return "このルールパックでは攻撃隊を組めません";
  if (o.members.length === 0) return "攻撃隊に隊がいません";
  if (!o.members.some((m) => m.id === u.id)) return "命令を受けた隊を攻撃隊に入れてください";
  const route = o.route ?? [];
  if (route.length > pr.maxWaypoints) return `経由点は${pr.maxWaypoints}までです`;
  if (route.some((p) => !Number.isFinite(p.x) || !Number.isFinite(p.y))) return "経由点が不正です";
  const all = [...units.values()];
  if (u.air?.status !== "ready") return "攻撃隊に入れられるのは、母艦・飛行場で待機中の隊だけです";
  const rally = airBasePos(u, all);
  if (!rally) return "基地がありません";
  const roe = packageRoe(o.roe);
  const target = packageTarget(u.side, o.target, units, intel);
  const seen = new Set<string>();
  for (const m of o.members) {
    if (seen.has(m.id)) return `${m.id} を2度入れています`;
    seen.add(m.id);
    const g = units.get(m.id);
    if (!g || g.side !== u.side || g.strength <= 0 || !isAirGroup(g, ctx) || !g.air) return `${m.id} は攻撃隊に入れられません`;
    const role = ctx.toes.toes[g.toe]!.air!.role;
    if (role !== "strike" && role !== "fighter") return `${m.id}:攻撃隊に入れられるのは攻撃機と戦闘機だけです`;
    if (g.air.status !== "ready") return `${m.id}:攻撃隊に入れられるのは、母艦・飛行場で待機中の隊だけです`;
    const base = airBasePos(g, all);
    if (!base) return `${m.id}:基地がありません`;
    const why = validateAirOrder(g, packageStrikeOrder(m, g, target, roe, ctx, o.target), units, ctx, intel);
    if (why) return `${m.id}:${why}`;
    // 離れた基地の隊は集合も経由点も使わず、まっすぐ目標へ(行動半径は攻撃の命令として確かめた)
    if (distance(base, rally) > pr.joinRadiusM) continue;
    // 経路:基地 → 集合の点 → 経由点 → 目標 → 基地 の長さが行動半径の2倍の内、経由点は行動半径の内
    const radius = effectiveRadiusM(g, all, ctx);
    const at = target?.pos ?? rally;
    let len = distance(base, rally);
    let prev = rally;
    for (const p of route) {
      if (distance(base, p) > radius) return `${m.id}:経由点が行動半径の外です`;
      len += distance(prev, p);
      prev = p;
    }
    len += distance(prev, at) + distance(at, base);
    if (len > radius * 2) return `${m.id}:経路が長すぎて帰れません`;
  }
  return null;
}

/** 攻撃隊の命令を受ける:札を作り、隊ごとに攻撃の命令として出す(発艦・積み替え・分遣はいつもの決まり) */
function applyPackage(u0: Unit, o: Extract<AirOrder, { kind: "package" }>, intel: IntelState, units: Map<string, Unit>, ctx: SimContext): void {
  const all = [...units.values()];
  const rally = airBasePos(u0, all) ?? u0.pos;
  const roe = packageRoe(o.roe);
  const target = packageTarget(u0.side, o.target, units, intel);
  const used = new Set(all.flatMap((x) => [x.air?.pkg?.id, x.air?.queued?.kind === "strike" ? x.air.queued.pkg?.id : undefined]));
  let k = 1;
  while (used.has(`${u0.id}#${k}`)) k++;
  const tag: PackageTag = {
    id: `${u0.id}#${k}`,
    rally: { ...rally },
    route: (o.route ?? []).map((p) => ({ ...p })),
    roe,
    ...(target ? { primary: target.id } : {}),
    startAircraft: o.members.reduce((n, m) => {
      const g = units.get(m.id);
      return n + (g ? Math.min(m.aircraft ?? aircraftNow(g, ctx), aircraftNow(g, ctx)) : 0);
    }, 0),
  };
  const pr = ctx.rules.airGroups!.package!;
  for (const m of o.members) {
    const g = units.get(m.id);
    if (!g) continue;
    const base = airBasePos(g, all);
    const remote = !!base && distance(base, rally) > pr.joinRadiusM;
    const t: PackageTag = remote ? { ...tag, route: [], remote: true } : tag;
    applyAirOrder(g, packageStrikeOrder(m, g, target, roe, ctx, o.target, t), intel, units, ctx);
  }
}

/**
 * 任務の兵装(torpedo・bomb)にするための積み替え:今その兵装なら null、積み替えられれば兵装の id、積めなければ undefined
 */
export function loadoutSwap(u: Unit, kind: "torpedo" | "bomb", ctx: SimContext): string | null | undefined {
  const toe = ctx.toes.toes[u.toe]!;
  if (toeOrdnanceKind(u.air?.convertTo ?? u.toe, ctx) === kind) return null;
  for (const lo of toe.air?.loadouts ?? []) {
    const id = loadoutToeId(toe.air!.baseToe ?? u.toe, toe, lo.id);
    if (toeOrdnanceKind(id, ctx) === kind) return lo.id;
  }
  return undefined;
}

/** 任務プリセットの目標の種類に合うか(ship=艦 / stationaryShip=止まった艦 / site=動かない施設・飛行場 / ground=陸の部隊) */
function missionTargetFits(k: "ship" | "stationaryShip" | "site" | "ground", t: Unit, ctx: SimContext): boolean {
  const tt = ctx.toes.toes[t.toe];
  if (k === "ship") return isShip(t, ctx);
  if (k === "stationaryShip") return isShip(t, ctx) && (t.speedMps ?? 0) <= ((ctx.rules.airGroups?.altitude?.stationaryKn ?? 2) * 1852) / 3600;
  if (k === "site") return !!tt?.fixedSite || !!tt?.airbase;
  return !isNaval(t, ctx) && !tt?.fixedSite && !tt?.airbase;
}

/**
 * 待機中の隊から n 機を分けて、新しい隊(分遣)にする。耐久 × 戦力の合計は変わらない(損耗の数え方を乱さない)。
 * 分遣の ID は「元の ID~番号」
 */
export function detachAirGroup(u: Unit, n: number, units: Map<string, Unit>, ctx: Pick<SimContext, "toes">): Unit {
  const total = aircraftOf(ctx.toes.toes[u.toe]!);
  const share = n / total;
  let k = 1;
  while (units.has(`${u.id}~${k}`)) k++;
  const d = cloneUnit({ ...u, id: `${u.id}~${k}` } as Unit);
  d.strength = share;
  u.strength = Math.max(0, u.strength - share);
  d.air = { ...structuredClone(u.air!), status: "ready", detachOf: u.id };
  delete d.air.standing;
  delete d.air.queued;
  delete d.air.relief;
  units.set(d.id, d);
  return d;
}

/**
 * 命令を受ける(確かめた後)。飛行甲板の決まり(airGroups.deck)があり、母艦から出る隊は、甲板が空くまで発艦の準備(spotting)で待ち、
 * 1隊ずつ launchMinutes かけて飛び立つ(同じ母艦の隊は順番に並ぶ)
 */
export function applyAirOrder(u0: Unit, o0: AirOrder, intel: IntelState, units?: Map<string, Unit>, ctx?: SimContext): void {
  // 新しい命令は持ち場の任務(自動の交代)をやめさせる(積み替えは続ける)
  let o = o0;
  if (o.kind !== "rearm" && u0.air) {
    delete u0.air.standing;
    delete u0.air.alert;
  }
  if (o.kind === "package") {
    if (units && ctx) applyPackage(u0, o, intel, units, ctx);
    return;
  }
  const preset = ctx ? missionOf(o, ctx) : undefined;
  // 即時待機:母艦・飛行場で待ち、敵が来たら上げる(stepAirGroups)
  if (o.kind === "alert") {
    if (!u0.air) return;
    const all = ctx ? aircraftNow(u0, ctx) : 1;
    u0.air.alert = { over: o.over, radiusM: o.radiusM, aircraft: Math.min(all, o.aircraft ?? Math.max(1, Math.ceil(all / 2))) };
    return;
  }
  if (o.kind !== "return" && o.kind !== "rearm" && ctx && u0.air) {
    // 任務の兵装に積み替えてから出る(済んだら queued の命令で出る)
    const swap = preset?.loadout ? loadoutSwap(u0, preset.loadout, ctx) : null;
    if (swap) {
      applyAirOrder(u0, { kind: "rearm", loadout: swap }, intel, units, ctx);
      u0.air.queued = o;
      return;
    }
    // 自動の交代:待機中の元の隊は持ち場の任務を持ち、割合 rotate の機ずつ分遣を出し続ける
    if (preset?.rotate !== undefined && (o.kind === "patrol" || o.kind === "cap") && o.aircraft === undefined && units && u0.air.status === "ready" && !u0.air.relief) {
      const all = aircraftNow(u0, ctx);
      const n = Math.max(1, Math.ceil(all * preset.rotate));
      if (n < all) {
        const d = detachAirGroup(u0, n, units, ctx);
        d.air!.relief = true;
        launchAir(d, o, intel, units, ctx);
        u0.air.standing = { order: o, aircraft: n };
        return;
      }
    }
    // 扇の索敵:開きを線の数で割り、1本ずつ分遣を出す
    if (o.kind === "search" && o.sector && units && u0.air.status === "ready") {
      const base = airBasePos(u0, [...units.values()]);
      const n = Math.min(o.aircraft ?? aircraftNow(u0, ctx), aircraftNow(u0, ctx));
      const lines = Math.max(1, Math.min(Math.floor(o.sector.lines ?? n), ctx.rules.airGroups?.searchMaxLines ?? 6, n));
      if (base && lines > 1) {
        const per = Math.floor(n / lines);
        const dir = bearing(base, o.point);
        const range = distance(base, o.point);
        for (let i = 0; i < lines; i++) {
          const deg = dir - o.sector.arcDeg / 2 + (o.sector.arcDeg * (i + 0.5)) / lines;
          const rad = (deg * Math.PI) / 180;
          const point = { x: base.x + Math.sin(rad) * range, y: base.y + Math.cos(rad) * range };
          const last = i === lines - 1 && aircraftNow(u0, ctx) <= per;
          const g = last ? u0 : detachAirGroup(u0, per, units, ctx);
          launchAir(g, { kind: "search", point, ...(o.mission !== undefined ? { mission: o.mission } : {}), ...(o.altitude !== undefined ? { altitude: o.altitude } : {}) }, intel, units, ctx);
        }
        return;
      }
    }
  }
  // 経由点・区域の索敵:道筋を作り、区域を線で分けるなら1本ずつ分遣を出す(経由点の点ごとに命令を作り直す)
  if (o.kind === "search" && (o.route?.length || o.area) && units && ctx && u0.air) {
    const all = [...units.values()];
    const from = isAirborne(u0) ? u0.pos : airBasePos(u0, all);
    if (from) {
      const plan = searchPlanFor(u0, o, from, all, ctx);
      const n = Math.min(o.aircraft ?? aircraftNow(u0, ctx), aircraftNow(u0, ctx));
      const k = u0.air.status === "ready" ? plan.lanes.length : 1;
      const per = Math.max(1, Math.floor(n / k));
      const base: { mission?: string; altitude?: AirAltitude } = { ...(o.mission !== undefined ? { mission: o.mission } : {}), ...(o.altitude !== undefined ? { altitude: o.altitude } : {}) };
      for (let i = 0; i < k; i++) {
        const lane = plan.lanes[i]!;
        const lo: AirOrder = { kind: "search", point: lane[lane.length - 1]!, ...(lane.length > 1 ? { route: lane.slice(0, -1) } : {}), ...base };
        const left = aircraftNow(u0, ctx);
        const want = i === k - 1 ? n - per * (k - 1) : per;
        const g = u0.air.status === "ready" && want < left ? detachAirGroup(u0, want, units, ctx) : u0;
        launchAir(g, lo, intel, units, ctx);
      }
      return;
    }
  }
  // 主任務の一部を直衛へ:戦闘機の隊の capShare を母艦・飛行場の上空直衛に残し、残りで攻撃に出る
  if (o.kind === "strike" && o.capShare !== undefined && units && ctx && u0.air?.status === "ready" && u0.air.baseId !== undefined) {
    const all = aircraftNow(u0, ctx);
    const n = Math.min(o.aircraft ?? all, all);
    const k = Math.ceil(n * o.capShare);
    if (k >= 1 && k < n) {
      const d = detachAirGroup(u0, k, units, ctx);
      launchAir(d, { kind: "cap", over: u0.air.baseId }, intel, units, ctx);
      const { capShare: _drop, ...rest } = o;
      o = { ...rest, aircraft: n - k };
    }
  }
  // 一部の機だけを出す:分遣を作り、そちらに命令する(元の隊は待機のまま)
  const u = o.kind !== "return" && o.kind !== "rearm" && o.aircraft !== undefined && units && ctx && u0.air?.status === "ready" && o.aircraft < aircraftNow(u0, ctx) ? detachAirGroup(u0, o.aircraft, units, ctx) : u0;
  launchAir(u, o, intel, units, ctx);
}

function setOrDelete<K extends keyof AirState>(a: AirState, k: K, v: AirState[K] | undefined): void {
  if (v === undefined) delete a[k];
  else a[k] = v;
}

/** 命令を受けた隊(分遣を分けた後)を発艦の準備・飛ぶ状態にする */
function launchAir(u: Unit, o: AirOrder, intel: IntelState, units?: Map<string, Unit>, ctx?: SimContext): void {
  const a = u.air!;
  if (o.kind === "rearm") {
    const toe = ctx?.toes.toes[u.toe];
    const lo = toe?.air?.loadouts?.find((l) => l.id === o.loadout);
    if (!toe || !lo) return;
    const target = loadoutToeId(toe.air!.baseToe ?? u.toe, toe, lo.id);
    delete a.queued;
    // 今の兵装に戻すなら積み替えをやめる(積み直しの残りはそのまま)
    if (target === u.toe) {
      delete a.convertTo;
      delete a.convertSec;
      return;
    }
    a.status = "rearming";
    a.convertTo = target;
    a.convertSec = lo.minutes * 60;
    return;
  }
  if (o.kind === "return") {
    delete a.queued;
    // 発艦の準備の取りやめ
    if (a.status === "spotting") {
      a.status = "ready";
      delete a.pending;
      delete a.launchInSec;
      delete a.pkg;
      return;
    }
    // 持ち場の任務をやめただけの、待機中の隊
    if (!isAirborne(u)) return;
    a.status = "returning";
    delete a.targetId;
    delete a.overId;
    delete a.area;
    return;
  }
  if (o.kind === "package") return;
  // 高さと任務(帰って積み直すと消える)
  const alt = ctx ? orderAltitude(o, ctx) : o.altitude;
  if (alt !== undefined) a.altitude = alt;
  else delete a.altitude;
  if (o.mission !== undefined) a.mission = o.mission;
  else delete a.mission;
  if (o.kind === "alert") return;
  // 攻撃隊の札(PKG1)
  setOrDelete(a, "pkg", o.kind === "strike" && o.pkg ? structuredClone(o.pkg) : undefined);
  // AIR2 の任務の決まり(帰って積み直すと消える)
  const preset = ctx ? missionOf(o, ctx) : undefined;
  const approach = o.kind === "strike" ? (o.approach ?? preset?.approach) : undefined;
  setOrDelete(a, "approach", approach === "beam" ? "beam" : undefined);
  delete a.approached;
  setOrDelete(a, "sync", o.kind === "strike" && (o.sync ?? preset?.sync) ? true : undefined);
  delete a.syncWaitSec;
  setOrDelete(a, "escort", o.kind === "strike" && preset?.escort ? true : undefined);
  setOrDelete(a, "sweep", (o.kind === "patrol" || o.kind === "cap") && preset?.pursue === "all" ? true : undefined);
  setOrDelete(a, "pursuitM", (o.kind === "patrol" || o.kind === "cap") && o.pursuitM !== undefined ? o.pursuitM : undefined);
  delete a.chaseId;
  delete a.spotMin;
  setOrDelete(a, "asw", o.kind === "patrol" && preset?.asw ? true : undefined);
  // AIR3 の任務の決まり
  setOrDelete(a, "skip", o.kind === "strike" && preset?.skip ? true : undefined);
  setOrDelete(a, "dive", o.kind === "strike" && preset?.dive ? true : undefined);
  setOrDelete(a, "armedRecon", o.kind === "patrol" && preset?.armedRecon ? true : undefined);
  setOrDelete(a, "flares", o.kind === "strike" && preset?.flares ? true : undefined);
  setOrDelete(a, "sead", o.kind === "patrol" && preset?.sead ? true : undefined);
  delete a.refueled;
  delete a.route;
  delete a.probe;
  const deck = ctx?.rules.airGroups?.deck;
  const carrier = a.baseId !== undefined ? units?.get(a.baseId) : undefined;
  if (deck && carrier && a.status === "ready") {
    const wait = (carrier.deckBusySec ?? 0) + deck.launchMinutes * 60 * deckSquallMultiplier(carrier, ctx);
    carrier.deckBusySec = wait;
    a.status = "spotting";
    a.launchInSec = wait;
    if (o.kind === "strike") {
      const [id, e] = Object.entries(intel[u.side]?.entries ?? {}).find(([, x]) => x.contactId === o.target)!;
      a.pending = { kind: "strike", targetId: id, point: { ...e.lastSeenPos } };
    } else if (o.kind === "cap") a.pending = { kind: "cap", over: o.over };
    else if (o.kind === "patrol") a.pending = { kind: "patrol", area: { ...o.area }, radiusM: o.radiusM };
    else a.pending = { kind: "search", point: { ...o.point }, ...(o.kind === "search" && o.route?.length ? { route: o.route.map((p) => ({ ...p })) } : {}) };
    return;
  }
  if (o.kind === "strike") {
    const [id, e] = Object.entries(intel[u.side]?.entries ?? {}).find(([, x]) => x.contactId === o.target)!;
    a.status = "outbound";
    a.targetId = id;
    a.point = { ...e.lastSeenPos };
    delete a.overId;
    delete a.area;
  } else if (o.kind === "cap") {
    a.status = "cap";
    a.overId = o.over;
    delete a.targetId;
    delete a.area;
  } else if (o.kind === "patrol") {
    a.status = "cap";
    a.area = { center: { ...o.area }, radiusM: o.radiusM };
    delete a.overId;
    delete a.targetId;
  } else {
    a.status = "searching";
    setSearchPath(a, o.point, o.kind === "search" ? o.route : undefined);
    delete a.targetId;
    delete a.overId;
    delete a.area;
  }
}

export type AirEvent =
  | { t: number; unitId: string; type: "airLaunched" }
  | { t: number; unitId: string; type: "airStrikeBegan"; targetId: string }
  | { t: number; unitId: string; type: "airReturned" }
  | { t: number; unitId: string; type: "airReady" }
  | { t: number; unitId: string; type: "airLost"; reason: "noBase" }
  | { t: number; unitId: string; type: "airMissed" }
  /** 帰り道に見つけた敵の艦へ向かい直した(会敵しなかった攻撃隊の臨機の攻撃) */
  | { t: number; unitId: string; type: "airDiverted"; targetId: string }
  /** 分けて出した隊が、帰って元の隊に戻った */
  | { t: number; unitId: string; type: "airMerged"; into: string }
  /** 兵装の積み替えが済んだ(新しい兵装の id) */
  | { t: number; unitId: string; type: "airLoadout"; loadout: string }
  /** 給油機から給油を受けた(AIR3) */
  | { t: number; unitId: string; type: "airRefueled"; by: string }
  /** 攻撃隊が集合を終えて目標へ出た(出た隊の数と機数) */
  | { t: number; unitId: string; type: "airPackageDeparted"; pkg: string; groups: number; aircraft: number }
  /** 攻撃隊が交戦規定の損害で引き返した */
  | { t: number; unitId: string; type: "airPackageAborted"; pkg: string };

/**
 * 航空隊を1ステップ進める:発進待ち・積み直しは基地に乗ったまま、飛んでいれば行き先へまっすぐ飛ぶ。
 * 攻撃の時間が終われば帰投し、着けば積み直す。夜になれば、飛んでいる航空隊は帰投する。
 * 帰る母艦がなくなっていれば、ほかの発着艦できる母艦へ向かい、なければ失う
 */
export function stepAirGroups(units: Unit[], tEnd: number, dt: number, ctx: SimContext, intel: IntelState, emit: (e: AirEvent) => void): void {
  const r = ctx.rules.airGroups;
  if (!r) return;
  // 飛行甲板の順番待ちを進める
  for (const u of units) if (u.deckBusySec !== undefined) u.deckBusySec = Math.max(0, u.deckBusySec - dt);
  // 陣営ごとの、見えている敵の飛んでいる航空隊(迎え撃ちに使う。要るときだけ数える)
  const seenAir = new Map<string, Set<string>>();
  // このステップに出した分遣(ループの後で盤に足す)
  const created: Unit[] = [];
  const order = (u: Unit, o: AirOrder): boolean => {
    const m = new Map([...units, ...created].map((x) => [x.id, x]));
    const before = new Set(m.keys());
    if (validateAirOrder(u, o, m, ctx, intel) !== null) return false;
    applyAirOrder(u, o, intel, m, ctx);
    for (const [id, x] of m) if (!before.has(id)) created.push(x);
    return true;
  };
  for (const u of units) {
    const a = u.air;
    const spec = ctx.toes.toes[u.toe]!.air;
    if (!a || !spec || u.strength <= 0) continue;
    // 発艦の準備:順番が来たら飛び立つ(母艦が発着艦できなければ待つ)
    if (a.status === "spotting") {
      const base = airBasePos(u, units);
      if (base) u.pos = { ...base };
      a.launchInSec = Math.max(0, (a.launchInSec ?? 0) - dt);
      if (a.launchInSec > 0 || !baseOperational(u, units, ctx) || !canFlyNow(u, ctx)) continue;
      const p = a.pending;
      delete a.pending;
      delete a.launchInSec;
      if (!p) {
        a.status = "ready";
        continue;
      }
      if (p.kind === "strike") {
        a.status = "outbound";
        a.targetId = p.targetId;
        a.point = { ...p.point };
      } else if (p.kind === "cap") {
        a.status = "cap";
        a.overId = p.over;
      } else if (p.kind === "patrol") {
        a.status = "cap";
        a.area = { center: { ...p.area }, radiusM: p.radiusM };
      } else {
        a.status = "searching";
        setSearchPath(a, p.point, p.route);
      }
      emit({ t: tEnd, unitId: u.id, type: "airLaunched" });
      continue;
    }
    if (!canFlyNow(u, ctx) && isAirborne(u) && a.status !== "returning") a.status = "returning";
    // 帰る母艦が沈んだ・発着艦できなくなった:ほかの母艦(飛行場の隊はほかの飛行場も)へ
    if (isAirborne(u) && a.baseId !== undefined && !baseOperational(u, units, ctx)) {
      const alt = units
        .filter((x) => x.side === u.side && x.strength >= r.carrierOpsMinStrength && (ctx.toes.toes[x.toe]?.carrier || ctx.toes.toes[x.toe]?.airbase) && !deckClosed(x, ctx) && distance(x.pos, u.pos) <= spec.radiusM)
        .sort((p, q) => distance(p.pos, u.pos) - distance(q.pos, u.pos) || (p.id < q.id ? -1 : 1))[0];
      if (alt) a.baseId = alt.id;
    }
    const base = airBasePos(u, units);
    if (a.status === "ready" || a.status === "rearming") {
      if (base) u.pos = { ...base };
      // 兵装の積み替えの始まり:今の積み直しの終わり(なければ今)から積み替えの時間
      if (a.status === "rearming" && a.convertSec !== undefined) {
        a.readyAt = Math.max(a.readyAt ?? tEnd - dt, tEnd - dt + a.convertSec);
        delete a.convertSec;
      }
      if (a.status === "rearming" && a.readyAt !== undefined && tEnd >= a.readyAt) {
        a.status = "ready";
        delete a.readyAt;
        if (a.convertTo !== undefined) {
          u.toe = a.convertTo;
          delete a.convertTo;
          emit({ t: tEnd, unitId: u.id, type: "airLoadout", loadout: ctx.toes.toes[u.toe]?.air?.loadout ?? "" });
        }
        u.ammo = 1;
        u.fuel = 1;
        emit({ t: tEnd, unitId: u.id, type: "airReady" });
        // 任務の兵装に積み替え終えたら、その任務で出る(出られなければやめる)
        const q = a.queued;
        delete a.queued;
        if (q && canFlyNow(u, ctx)) order(u, q);
        if (a.status !== "ready") continue;
      }
      // 即時待機:守るものから半径の内に、陣営の誰かが見ている敵の攻撃機・索敵機が来れば、上がっている隊がいなければ上げる(迎撃管制)
      if (a.status === "ready" && a.alert && canFlyNow(u, ctx) && baseOperational(u, units, ctx)) {
        const al = a.alert;
        const anchor = capAnchor(al.over, u.side, units, ctx);
        const up = [...units, ...created].some((x) => x.strength > 0 && x.air?.scramble && (x.id === u.id || x.air.detachOf === u.id) && (x.air.status === "spotting" || isAirborne(x)));
        if (anchor && !up && pursuitTarget(u, anchor.pos, al.radiusM, units, ctx, seenAir)) {
          const now = aircraftNow(u, ctx);
          const k = Math.min(al.aircraft, now);
          const before = created.length;
          const ok = order(u, { kind: "cap", over: al.over, pursuitM: al.radiusM, ...(k < now ? { aircraft: k } : {}) });
          if (ok) {
            for (const x of created.slice(before)) if (x.air) x.air.scramble = true;
            if (k >= now) a.scramble = true;
            a.alert = al;
          }
          if (a.status !== "ready") continue;
        }
      }
      // 持ち場の任務(自動の交代):持ち場の分遣が交代の時刻を過ぎていれば、次の分遣を出す
      if (a.status === "ready" && a.standing && canFlyNow(u, ctx) && baseOperational(u, units, ctx)) {
        if (needsRelief(u, units, [...units, ...created], tEnd, ctx)) {
          const k = Math.min(a.standing.aircraft, aircraftNow(u, ctx) - 1);
          const st = a.standing;
          if (k >= 1) {
            const before = created.length;
            const ok = order(u, { ...st.order, aircraft: k } as AirOrder);
            // 命令で standing が消えるので戻す。出せなくなった(守るものがない・半径の外)ならやめる
            if (ok) {
              a.standing = st;
              for (const x of created.slice(before)) if (x.air) x.air.relief = true;
            }
          }
        }
      }
      // 分けて出した隊は、積み直しが済み、元の隊が同じ基地で待機・積み直し中なら元の隊に戻る
      if (a.status === "ready" && a.detachOf !== undefined) {
        const parent = units.find((x) => x.id === a.detachOf && x.strength > 0 && !x.air?.merged);
        if (parent?.air && parent.air.baseId === a.baseId && (parent.air.status === "ready" || parent.air.status === "rearming") && (parent.air.convertTo ?? parent.toe) === u.toe) {
          parent.strength = Math.min(1, parent.strength + u.strength);
          u.strength = 0;
          a.merged = true;
          emit({ t: tEnd, unitId: u.id, type: "airMerged", into: parent.id });
        }
      }
      continue;
    }
    const step0 = (spec.speedMpm / 60) * dt;
    const fly = (to: Vec2, step = step0) => {
      const d = distance(u.pos, to);
      if (d > 0) u.facing = bearing(u.pos, to);
      u.pos = d <= step ? { ...to } : { x: u.pos.x + ((to.x - u.pos.x) * step) / d, y: u.pos.y + ((to.y - u.pos.y) * step) / d };
      return d <= step;
    };
    if (a.status === "returning") {
      if (!base || !baseOperational(u, units, ctx)) {
        // 母艦が浮いていて甲板がしばらく使えないだけなら、上で待つ(燃料の続く deckClosedHoldMinutes まで。過ぎれば不時着水)
        const carrier = a.baseId !== undefined ? units.find((x) => x.id === a.baseId && x.strength > 0) : undefined;
        const hold = r.deckClosedHoldMinutes;
        if (base && carrier && hold !== undefined && deckClosed(carrier, ctx) && carrier.strength >= r.carrierOpsMinStrength) {
          if (fly(base)) {
            a.holdSec = (a.holdSec ?? 0) + dt;
            if (a.holdSec <= hold * 60) continue;
          } else continue;
        }
        // 降りる所がない
        u.strength = 0;
        emit({ t: tEnd, unitId: u.id, type: "airLost", reason: "noBase" });
        continue;
      }
      // 臨機の攻撃:会敵しなかった攻撃隊が、帰り道に自分の目で敵の艦を見つけたら向かい直す(この出撃で一度だけ)
      const opp = airDark(ctx) || ctx.noFly ? undefined : opportunityTarget(u, base, units, ctx);
      if (opp) {
        a.status = "outbound";
        a.targetId = opp.id;
        a.point = { ...opp.pos };
        a.diverted = true;
        emit({ t: tEnd, unitId: u.id, type: "airDiverted", targetId: opp.id });
        fly(opp.pos);
        continue;
      }
      if (fly(base)) {
        a.status = "rearming";
        // 着艦も1隊ずつ甲板を使う(後の発艦が待たされる)
        const carrier = a.baseId !== undefined ? units.find((x) => x.id === a.baseId) : undefined;
        if (r.deck && carrier) carrier.deckBusySec = (carrier.deckBusySec ?? 0) + r.deck.recoverMinutes * 60 * deckSquallMultiplier(carrier, ctx);
        delete a.delivered;
        delete a.aamFired;
        delete a.aamReadyAt;
        delete a.idBy;
        delete a.holdSec;
        delete a.struck;
        delete a.diverted;
        delete a.escorting;
        delete a.untilSec;
        delete a.altitude;
        delete a.mission;
        delete a.area;
        for (const k of ["approach", "approached", "sync", "syncWaitSec", "escort", "sweep", "pursuitM", "asw", "aswAttacked", "scramble", "skip", "dive", "armedRecon", "flares", "sead", "refueled", "pkg", "chaseId", "spotMin"] as const) delete a[k];
        a.readyAt = tEnd + (spec.turnaroundMinutes ?? r.turnaroundMinutes) * 60;
        delete a.targetId;
        delete a.point;
        emit({ t: tEnd, unitId: u.id, type: "airReturned" });
      }
      continue;
    }
    // 行動半径を越えて追うことはしない(基地から半径の外へ出そうなら引き返す)
    if (base && distance(base, u.pos) > effectiveRadiusM(u, units, ctx)) {
      a.status = "returning";
      continue;
    }
    if (a.status === "cap") {
      // 守るもの:区域の哨戒は円の真ん中、上空直衛は味方の部隊・戦隊
      const over = a.area ? undefined : a.overId !== undefined ? capAnchor(a.overId, u.side, units, ctx) : undefined;
      const anchor = a.area ? a.area.center : over?.pos;
      // 上にいられる刻限:来るまでの時間 + capMinutes(燃料の限り)
      if (anchor && a.untilSec === undefined) a.untilSec = tEnd + distance(u.pos, anchor) / (spec.speedMpm / 60) + (spec.capMinutes ?? r.capMinutes) * 60;
      // 空中給油:刻限の少し前に、周回する味方の給油機の近くにいれば1度だけ給油を受け、上にいられる時間が延びる
      const tk = r.tanker;
      if (tk && !a.refueled && !spec.tanker && a.untilSec !== undefined && tEnd >= a.untilSec - tk.beforeMinutes * 60) {
        const near = tankersOnStation(u.side, units, ctx).find((x) => distance(x.pos, u.pos) <= ctx.toes.toes[x.toe]!.air!.tanker!.radiusM);
        if (near) {
          a.untilSec += (spec.capMinutes ?? r.capMinutes) * 60 * tk.extendShare;
          a.refueled = true;
          emit({ t: tEnd, unitId: u.id, type: "airRefueled", by: near.id });
        }
      }
      if (!anchor || (a.untilSec !== undefined && tEnd >= a.untilSec)) {
        a.status = "returning";
        delete a.untilSec;
      } else if (a.area) {
        // 区域の哨戒:円の内に入った、陣営の誰かが見ている敵の攻撃機・索敵機の隊を迎え撃つ(円の外までは追わない。掃討は戦闘機も)
        const prey = spec.role === "fighter" ? coveredPrey(u, a.area.center, a.area.radiusM, a.pursuitM ?? a.area.radiusM, units, ctx, seenAir, dt) : undefined;
        // 武装偵察・阻止の区域:区域の内に見えた敵(動く敵を先に)を、この出撃で1度叩く
        const quarry = a.armedRecon && !a.struck ? armedReconTarget(u, a.area, units, ctx, intel) : undefined;
        if (quarry) {
          a.status = "outbound";
          a.targetId = quarry.id;
          a.point = { ...quarry.pos };
          delete a.untilSec;
          fly(quarry.pos);
        } else if (prey) fly(prey.pos);
        else if (a.asw) {
          // 対潜哨戒:円の内を1時間で1周する(円の 0.6 の半径)
          const deg = ((tEnd / 3600) * 360) % 360;
          const rad = (deg * Math.PI) / 180;
          const rr = a.area.radiusM * 0.6;
          fly({ x: a.area.center.x + Math.sin(rad) * rr, y: a.area.center.y + Math.cos(rad) * rr });
        } else fly(r.coverage ? orbitPoint(u, a.area, r.coverage.orbitShare, tEnd, spec.speedMpm) : a.area.center);
      } else {
        // 迎え撃ち(airGroups.capPursuitM):陣営の誰かが見ている敵の攻撃機・索敵機の隊が守るものの近くにいれば、いちばん近い隊へ向かう
        const pursuitM = a.pursuitM ?? ctx.scenario.airCap?.pursuitM ?? r.capPursuitM;
        const stationM = ctx.scenario.airCap?.stationM ?? r.capStationM;
        // 守る範囲を決めた直衛(命令の pursuitM)は、制空の厚さ(airGroups.coverage)で向かい始める
        const prey =
          pursuitM === undefined || spec.role !== "fighter"
            ? undefined
            : a.pursuitM !== undefined
              ? coveredPrey(u, anchor, a.pursuitM, a.pursuitM, units, ctx, seenAir, dt)
              : pursuitTarget(u, anchor, pursuitM, units, ctx, seenAir, a.sweep);
        // 即時待機から上がった隊は、追う敵がいなくなり守るものの上に戻れば降りる
        if (a.scramble && !prey && distance(u.pos, anchor) <= r.attackRadiusM) {
          a.status = "returning";
          delete a.untilSec;
        } else fly(prey ? prey.pos : stationM !== undefined && spec.role === "fighter" && !a.scramble ? capStation(u, anchor, stationM, units, ctx, intel) : anchor);
      }
      continue;
    }
    if (a.status === "searching") {
      // 索敵機の触接:空母を見分けたら引き返す(報告して、敵の上空直衛に飛び込まない)。
      // 艦種の分からない艦がぼんやり見えたら、近づいて確かめる(護衛の艦だけ見て帰らないように)
      if (spec.role === "scout") {
        const seen = units.filter((e) => e.side !== u.side && e.strength > 0 && isNaval(e, ctx)).map((e) => ({ e, level: detectionLevel(u, e, ctx) })).filter((x) => x.level > 0);
        if (seen.some((x) => x.level >= 2 && ctx.toes.toes[x.e.toe]?.carrier)) {
          a.status = "returning";
          continue;
        }
        // 艦種まで分かった艦(空母ではない)を見つけたら、その上で触接を続けて位置を報せる(上空直衛と同じ長さ capMinutes まで)
        const sure = seen.filter((x) => x.level >= 2).sort((p, q) => distance(p.e.pos, u.pos) - distance(q.e.pos, u.pos) || (p.e.id < q.e.id ? -1 : 1))[0];
        if (sure) {
          a.untilSec ??= tEnd + r.capMinutes * 60;
          if (tEnd >= a.untilSec) {
            a.status = "returning";
            delete a.untilSec;
          } else fly(sure.e.pos);
          continue;
        }
        const vague = seen.filter((x) => x.level === 1).sort((p, q) => distance(p.e.pos, u.pos) - distance(q.e.pos, u.pos) || (p.e.id < q.e.id ? -1 : 1))[0];
        if (vague) a.probe = { ...vague.e.pos };
      }
      // ぼんやり見えた艦を確かめに寄ってから、道筋(経由点 → 最後の点)へ戻る
      if (a.probe) {
        if (fly(a.probe)) delete a.probe;
        continue;
      }
      if (fly(a.point!)) {
        const next = a.route?.shift();
        if (a.route && a.route.length === 0) delete a.route;
        if (next) a.point = next;
        else a.status = "returning";
      }
      continue;
    }
    if (a.status === "outbound") {
      const target = units.find((x) => x.id === a.targetId);
      const known = intel[u.side]?.entries[a.targetId ?? ""];
      // 陣営の誰か(または自分の目)に見えていれば今の位置へ、見えていなければ最後に知った位置へ
      if (target && target.strength > 0 && ((known && known.currentLevel > 0) || detectionLevel(u, target, ctx) > 0)) a.point = { ...target.pos };
      // 攻撃隊(PKG1):集合 → 編隊で経路をたどる → 目標の手前で分かれる(分かれた後は1隊ずつのいつもの攻撃)
      if (a.pkg && !a.pkg.split && r.package) {
        const go = stepPackage(u, a.pkg, [...units, ...created], tEnd, dt, ctx, intel, fly, emit);
        if (go === "return") {
          a.status = "returning";
          continue;
        }
        if (go === "hold") continue;
      }
      // 分かれた後、攻撃に入るまで:交戦規定で目標を選び直す(見えてくるにつれて選び直す。攻撃隊の隊は同じ目標へ)
      if (a.pkg?.split && a.pkg.roe.targets !== "primary") {
        const pick = packageRetarget(u, a.pkg, a.point!, [...units, ...created], ctx, intel);
        if (pick && pick.id !== a.targetId) {
          a.targetId = pick.id;
          a.point = { ...pick.pos };
          a.approached = false;
        }
      }
      // 護衛(シナリオの airEscort):同じ目標へ向かう味方の攻撃隊より前に出た戦闘機は、いちばん近い攻撃隊のところへ戻る
      const charge = spec.role === "fighter" && (ctx.scenario.airEscort || a.escort) ? escortCharge(u, units, ctx) : undefined;
      if (charge) a.escorting = true;
      if (charge && distance(u.pos, a.point!) < distance(charge.pos, a.point!) - ESCORT_LEAD_M) {
        fly(charge.pos);
        continue;
      }
      // 協同攻撃:同じ目標へ向かう協同の隊のうち、いちばん遅く着く隊に合わせて待つ(syncMaxWaitMinutes まで)
      if (a.sync && !a.pkg?.late && (a.syncWaitSec ?? 0) < r.syncMaxWaitMinutes * 60) {
        const eta = (x: Unit) => (x.air!.status === "spotting" ? (x.air!.launchInSec ?? 0) : 0) + distance(x.pos, x.air!.point ?? (x.air!.pending && "point" in x.air!.pending ? x.air!.pending.point : x.pos)) / (ctx.toes.toes[x.toe]!.air!.speedMpm / 60);
        const mine = eta(u);
        const latest = Math.max(
          mine,
          ...units
            .filter((x) => x !== u && !u.air!.pkg?.late && !x.air?.pkg?.late && x.side === u.side && x.strength > 0 && x.air?.sync && (x.air.targetId ?? (x.air.pending?.kind === "strike" ? x.air.pending.targetId : undefined)) === a.targetId && (x.air.status === "outbound" || x.air.status === "spotting"))
            .map(eta),
        );
        if (latest - mine > dt) {
          a.syncWaitSec = (a.syncWaitSec ?? 0) + dt;
          continue;
        }
      }
      // 進入の向き:目標の艦に近づいたら、舷側の側の点(offsetM 横)へ回り込んでから攻める
      const ap = r.approach;
      if (ap && a.approach === "beam" && !a.approached && target && target.strength > 0 && isShip(target, ctx) && distance(u.pos, target.pos) <= ap.offsetM * 1.5) {
        const sides = [90, -90].map((dd) => {
          const rad = ((target.facing + dd) * Math.PI) / 180;
          return { x: target.pos.x + Math.sin(rad) * ap.offsetM, y: target.pos.y + Math.cos(rad) * ap.offsetM };
        });
        const bp = distance(sides[0]!, u.pos) <= distance(sides[1]!, u.pos) ? sides[0]! : sides[1]!;
        fly(bp);
        if (distance(u.pos, bp) <= ap.reachedM) a.approached = true;
        continue;
      }
      const arrived = fly(a.point!);
      // 対艦誘導弾を積んだ隊は、見えている艦が誘導弾の届く所(射程 × launchRangeShare)に入れば撃って帰る(対空砲火の内へ入らない)
      const missiles = target && target.strength > 0 && isShip(target, ctx) ? airMissiles(u, ctx) : [];
      const reach = Math.max(0, ...missiles.map((m) => m.rangeM)) * (ctx.rules.naval?.missiles?.launchRangeShare ?? 1);
      if (missiles.length > 0 && target && ((known && known.currentLevel > 0) || detectionLevel(u, target, ctx) > 0) && distance(u.pos, target.pos) <= reach) {
        a.struck = true;
        a.missileAt = target.id;
        a.status = "returning";
        emit({ t: tEnd, unitId: u.id, type: "airStrikeBegan", targetId: target.id });
        continue;
      }
      if (target && target.strength > 0 && distance(u.pos, target.pos) <= r.attackRadiusM) {
        a.status = "attacking";
        a.struck = true;
        a.attackLeftSec = r.strikeMinutes * 60;
        // 続けて来た攻撃隊の対空の飽和に使う(いつ・どこを攻めたか)
        a.attackStartSec = tEnd;
        a.attackPos = { ...target.pos };
        emit({ t: tEnd, unitId: u.id, type: "airStrikeBegan", targetId: target.id });
      } else if (arrived) {
        // 最後に知った位置に来ても目標がいない
        a.status = "returning";
        emit({ t: tEnd, unitId: u.id, type: "airMissed" });
      }
      continue;
    }
    if (a.status === "attacking") {
      const target = units.find((x) => x.id === a.targetId);
      if (target && target.strength > 0) fly(target.pos);
      a.attackLeftSec = (a.attackLeftSec ?? 0) - dt;
      if (!target || target.strength <= 0 || a.attackLeftSec <= 0) {
        a.status = "returning";
        delete a.attackLeftSec;
      }
    }
  }
  units.push(...created);
}

/** 攻撃隊の隊(同じ札の、生きている隊。積み替えを済ませてから出る隊も) */
function packageMates(id: string, all: readonly Unit[]): Unit[] {
  return all.filter((x) => x.strength > 0 && !x.air?.merged && (x.air?.pkg?.id === id || (x.air?.queued?.kind === "strike" && x.air.queued.pkg?.id === id)));
}

/**
 * 攻撃隊の1隊を1ステップ進める(分かれる前)。"hold"=このステップはこれで終わり / "return"=引き返す / "split"=分かれた(いつもの攻撃へ)。
 * 集合:集合の点で、ほかの隊が上がって集まるのを待つ。甲板で発艦を待つ隊は待ち、積み替え中などの隊は formUpMaxMinutes まで
 * (過ぎたら集まった隊だけで出て、遅れた隊は1隊で追う)。
 * 進撃:いちばん遅い隊の速さで経由点をたどる。前方掃討の戦闘機は自分の速さで、編隊より sweepLeadM 前まで出る。
 * 分かれる:経由点を終えて目標から splitM(対艦誘導弾は誘導弾の届く所)に来たら分かれる(この後、交戦規定で目標を選び直す)
 */
function stepPackage(
  u: Unit,
  tag: PackageTag,
  all: readonly Unit[],
  tEnd: number,
  dt: number,
  ctx: SimContext,
  intel: IntelState,
  fly: (to: Vec2, step?: number) => boolean,
  emit: (e: AirEvent) => void,
): "hold" | "return" | "split" {
  const pr = ctx.rules.airGroups!.package!;
  const a = u.air!;
  const allMates = packageMates(tag.id, all);
  // 集合・編隊は同じ基地のあたりの隊だけ(離れた基地の隊は別に飛ぶ)
  const mates = allMates.filter((x) => !(x.air?.pkg ?? (x.air?.queued?.kind === "strike" ? x.air.queued.pkg : undefined))?.remote);
  const speedOf = (x: Unit) => ctx.toes.toes[x.toe]!.air!.speedMpm / 60;
  if (tag.remote) {
    const point = a.point!;
    if (distance(u.pos, point) > pr.splitM) {
      fly(point);
      return "hold";
    }
    // 分かれる距離で、本隊(離れた基地でない隊)が分かれるか、いなくなるのを待つ(待つのは formUpMaxMinutes + syncMaxWaitMinutes まで)
    const body = mates.filter((x) => (x.air?.status === "outbound" || x.air?.status === "spotting") && !x.air.pkg?.split);
    tag.waitSec = (tag.waitSec ?? 0) + dt;
    if (body.length > 0 && tag.waitSec < (pr.formUpMaxMinutes + ctx.rules.airGroups!.syncMaxWaitMinutes) * 60) return "hold";
    tag.split = true;
    return "split";
  }
  if (!tag.departed) {
    // ほかの隊がもう出ていれば、遅れた隊として1隊で追う
    if (mates.some((x) => x.air?.pkg?.departed)) {
      tag.departed = true;
      tag.late = true;
    } else {
      fly(tag.rally);
      if (distance(u.pos, tag.rally) > pr.rallyRadiusM) return "hold";
      // 甲板で発艦を待っている隊は待つ。待ちの上限を数えるのは、それ以外(積み替え中・甲板が使えない)の隊だけを待つ間
      if (!mates.some((x) => x.air?.status === "spotting" && (x.air.launchInSec ?? 0) > 0)) tag.waitSec = (tag.waitSec ?? 0) + dt;
      const here = (x: Unit) => x.air?.status === "outbound" && !!x.air.pkg && distance(x.pos, tag.rally) <= pr.rallyRadiusM;
      if (!mates.every(here) && (tag.waitSec ?? 0) < pr.formUpMaxMinutes * 60) return "hold";
      const going = mates.filter(here);
      // 出るのは次の刻みから(同じ刻みに先に動いた隊とずれないように)
      for (const x of going) Object.assign(x.air!.pkg!, { departed: true, departedAt: tEnd });
      Object.assign(tag, { departed: true, departedAt: tEnd });
      emit({ t: tEnd, unitId: u.id, type: "airPackageDeparted", pkg: tag.id, groups: going.length, aircraft: going.reduce((n, x) => n + aircraftNow(x, ctx), 0) });
    }
  }
  if (tag.departedAt === tEnd) return "hold";
  // 引き返す条件:始めの機数の abortBelow を割った
  if (tag.roe.abort === "half" && tag.startAircraft > 0) {
    const now = allMates.reduce((n, x) => n + aircraftNow(x, ctx), 0);
    if (now < tag.startAircraft * pr.abortBelow) {
      for (const x of allMates) if (x.air?.pkg && x.air.status === "outbound" && !x.air.pkg.split) x.air.status = "returning";
      emit({ t: tEnd, unitId: u.id, type: "airPackageAborted", pkg: tag.id });
      return "return";
    }
  }
  // 残りの道のり(経由点をたどって目標まで)
  const point = a.point!;
  const remaining = (x: Unit) => {
    const t = x.air?.pkg;
    if (!t) return distance(x.pos, point);
    let d = 0;
    let prev = x.pos;
    for (let i = t.leg ?? 0; i < t.route.length; i++) {
      d += distance(prev, t.route[i]!);
      prev = t.route[i]!;
    }
    return d + distance(prev, point);
  };
  const flying = mates.filter((x) => x.air?.status === "outbound" && x.air.pkg?.departed && !x.air.pkg.late && !x.air.pkg.split);
  const sweep = ctx.toes.toes[u.toe]!.air!.role === "fighter" && tag.roe.fighters === "sweep" && !tag.late;
  const body = flying.filter((x) => !(ctx.toes.toes[x.toe]!.air!.role === "fighter" && tag.roe.fighters === "sweep"));
  if (sweep && body.length > 0 && remaining(u) < Math.min(...body.map(remaining)) - pr.sweepLeadM) return "hold";
  const speed = sweep || tag.late || body.length === 0 ? speedOf(u) : Math.min(...body.map(speedOf));
  const step = speed * dt;
  const leg = tag.leg ?? 0;
  if (leg < tag.route.length) {
    if (fly(tag.route[leg]!, step)) tag.leg = leg + 1;
    return "hold";
  }
  // 分かれる距離:対艦誘導弾の隊は誘導弾の届く所
  const reach = Math.max(0, ...airMissiles(u, ctx).map((m) => m.rangeM)) * (ctx.rules.naval?.missiles?.launchRangeShare ?? 1);
  if (distance(u.pos, point) > Math.max(pr.splitM, reach)) {
    fly(point, step);
    if (distance(u.pos, point) > Math.max(pr.splitM, reach)) return "hold";
  }
  tag.split = true;
  return "split";
}

/**
 * 攻撃隊の交戦規定の目標:largest=見えている、いちばん大きな艦(耐久 × 戦力) / nearby=主目標が見えなければ、いちばん近い見えている艦。
 * 探すのは分かれる点の目標の位置から retargetRadiusM の内。主目標が艦でなければ選び直さない。選んだ目標は攻撃隊の札に書く
 */
function packageRetarget(u: Unit, tag: PackageTag, point: Vec2, all: readonly Unit[], ctx: SimContext, intel: IntelState): Unit | undefined {
  const pr = ctx.rules.airGroups!.package!;
  const seen = (x: Unit) => (intel[u.side]?.entries[x.id]?.currentLevel ?? 0) > 0 || detectionLevel(u, x, ctx) > 0;
  const mates = packageMates(tag.id, all);
  const prior = tag.retarget !== undefined ? all.find((x) => x.id === tag.retarget && x.strength > 0) : undefined;
  const primary = tag.primary !== undefined ? all.find((x) => x.id === tag.primary) : undefined;
  if (primary && !isShip(primary, ctx)) return undefined;
  const cands = all.filter((x) => x.side !== u.side && x.strength > 0 && isShip(x, ctx) && distance(x.pos, point) <= pr.retargetRadiusM && seen(x));
  let pick: Unit | undefined;
  if (tag.roe.targets === "largest") {
    const size = (x: Unit) => toeHitPoints(ctx.toes.toes[x.toe]!) * x.strength;
    pick = [...cands, ...(prior ? [prior] : [])].sort((p, q) => size(q) - size(p) || (p.id < q.id ? -1 : 1))[0];
  } else {
    if (primary && primary.strength > 0 && seen(primary)) pick = primary;
    else pick = prior ?? cands.sort((p, q) => distance(p.pos, u.pos) - distance(q.pos, u.pos) || (p.id < q.id ? -1 : 1))[0];
  }
  if (pick) for (const x of mates) if (x.air?.pkg) x.air.pkg.retarget = pick.id;
  return pick;
}

/**
 * 武装偵察の獲物:区域の内にいて陣営の誰か(か自分の目)に見えている敵の艦・陸の部隊・施設(航空隊は除く)。
 * 任務プリセットの目標の種類に合うものだけ。動いているものを先に、次に近いもの
 */
function armedReconTarget(u: Unit, area: { center: Vec2; radiusM: number }, units: readonly Unit[], ctx: SimContext, intel: IntelState): Unit | undefined {
  const kinds = u.air?.mission !== undefined ? ctx.rules.airGroups?.missions?.[u.air.mission]?.targets : undefined;
  const moving = (x: Unit) => ((x.speedMps ?? 0) > 0.5 || x.movedLastTurn ? 0 : 1);
  return units
    .filter(
      (x) =>
        x.side !== u.side &&
        x.strength > 0 &&
        !x.air &&
        distance(x.pos, area.center) <= area.radiusM &&
        ((intel[u.side]?.entries[x.id]?.currentLevel ?? 0) > 0 || detectionLevel(u, x, ctx) > 0) &&
        (!kinds || kinds.some((k) => missionTargetFits(k, x, ctx))),
    )
    .sort((p, q) => moving(p) - moving(q) || distance(p.pos, u.pos) - distance(q.pos, u.pos) || (p.id < q.id ? -1 : 1))[0];
}

/**
 * 持ち場の任務の次の分遣が要るか:持ち場の分遣(飛んでいる・発艦を待つ)がいないか、
 * いちばん長くいられる分遣の刻限までに、今出しても間に合わない(行くまでの時間 + 発艦の待ち)
 */
function needsRelief(u: Unit, units: readonly Unit[], all: readonly Unit[], tEnd: number, ctx: SimContext): boolean {
  const a = u.air!;
  const st = a.standing!;
  const spec = ctx.toes.toes[u.toe]!.air!;
  const base = airBasePos(u, units);
  if (!base) return false;
  const o = st.order;
  const anchor = o.kind === "patrol" ? o.area : o.kind === "cap" ? capAnchor(o.over, u.side, units, ctx)?.pos : undefined;
  if (!anchor) return true;
  const carrier = a.baseId !== undefined ? units.find((x) => x.id === a.baseId) : undefined;
  const deck = ctx.rules.airGroups?.deck;
  const wait = carrier && deck ? (carrier.deckBusySec ?? 0) + deck.launchMinutes * 60 : 0;
  const lead = distance(base, anchor) / (spec.speedMpm / 60) + wait;
  const cover = all
    .filter((x) => x.air?.detachOf === u.id && x.air.relief && x.strength > 0 && !x.air.merged && (x.air.status === "spotting" || x.air.status === "outbound" || x.air.status === "cap"))
    .map((x) => x.air!.untilSec ?? Infinity);
  if (cover.length === 0) return true;
  return Math.max(...cover) - tEnd <= lead;
}

/** 護衛の戦闘機が攻撃隊より前に出てよい距離(m) */
const ESCORT_LEAD_M = 2000;

/** 護衛する攻撃隊:同じ目標へ向かっている(まだ攻撃に入っていない)味方の攻撃機の隊のうち、いちばん近いもの */
function escortCharge(f: Unit, units: readonly Unit[], ctx: SimContext): Unit | undefined {
  return units
    .filter((x) => x.side === f.side && x.strength > 0 && x.air?.status === "outbound" && x.air.targetId === f.air!.targetId && ctx.toes.toes[x.toe]?.air?.role === "strike")
    .sort((p, q) => distance(p.pos, f.pos) - distance(q.pos, f.pos) || (p.id < q.id ? -1 : 1))[0];
}

/** 前に出した上空直衛の持ち場(airGroups.capStationM):守るものから、敵の来る向きへ stationM */
function capStation(f: Unit, anchor: Vec2, stationM: number, units: readonly Unit[], ctx: SimContext, intel: IntelState): Vec2 {
  const entries = Object.entries(intel[f.side]?.entries ?? {});
  const byId = new Map(units.map((x) => [x.id, x]));
  const air = entries
    .filter(([id]) => {
      const e = byId.get(id);
      return !!e && e.side !== f.side && !!ctx.toes.toes[e.toe]?.air && ctx.toes.toes[e.toe]!.air!.role !== "fighter";
    })
    .sort((p, q) => q[1].lastSeenTime - p[1].lastSeenTime || (p[0] < q[0] ? -1 : 1))[0];
  const ship = air
    ? undefined
    : entries
        .filter(([id]) => {
          const e = byId.get(id);
          return !!e && e.side !== f.side && isShip(e, ctx) && e.strength > 0;
        })
        .sort((p, q) => distance(p[1].lastSeenPos, anchor) - distance(q[1].lastSeenPos, anchor) || (p[0] < q[0] ? -1 : 1))[0];
  const toward = (air ?? ship)?.[1].lastSeenPos;
  if (!toward || distance(toward, anchor) < 1) return anchor;
  const d = Math.min(stationM, distance(toward, anchor) * 0.5);
  const k = d / distance(toward, anchor);
  return { x: anchor.x + (toward.x - anchor.x) * k, y: anchor.y + (toward.y - anchor.y) * k };
}

/** 上空直衛の戦闘機が迎え撃つ敵の隊:守るものから withinM の内の、陣営の誰かが見ている敵の飛んでいる攻撃機・索敵機の隊のうち、戦闘機にいちばん近いもの */
function pursuitTarget(f: Unit, anchor: Vec2, withinM: number, units: readonly Unit[], ctx: SimContext, cache: Map<string, Set<string>>, fighters = false): Unit | undefined {
  const seen = seenAirOf(f.side, units, ctx, cache);
  return units
    .filter((e) => seen.has(e.id) && e.strength > 0 && isAirborne(e) && (fighters || ctx.toes.toes[e.toe]!.air!.role !== "fighter") && distance(e.pos, anchor) <= withinM)
    .sort((p, q) => distance(p.pos, f.pos) - distance(q.pos, f.pos) || (p.id < q.id ? -1 : 1))[0];
}

/** 陣営の誰かが見ている、敵の飛んでいる航空隊(ステップごとに陣営1回だけ数える) */
function seenAirOf(side: string, units: readonly Unit[], ctx: SimContext, cache: Map<string, Set<string>>): Set<string> {
  let seen = cache.get(side);
  if (!seen) {
    const own = units.filter((x) => x.side === side && x.strength > 0);
    seen = new Set(units.filter((e) => e.side !== side && e.strength > 0 && isAirborne(e) && own.some((o) => detectionLevel(o, e, ctx) > 0)).map((e) => e.id));
    cache.set(side, seen);
  }
  return seen;
}

/** 制空の円のかぎ(同じ区域・同じ守るものの隊をまとめる) */
function coverageKey(u: Unit): string | undefined {
  const a = u.air;
  if (!a || a.status !== "cap") return undefined;
  if (a.area) return `a:${Math.round(a.area.center.x / 1000)},${Math.round(a.area.center.y / 1000)}:${Math.round(a.area.radiusM / 1000)}`;
  if (a.overId !== undefined && a.pursuitM !== undefined) return `o:${a.overId}:${Math.round(a.pursuitM / 1000)}`;
  return undefined;
}

/**
 * 制空の厚さ(CAP1。airGroups.coverage):同じ円の上にいる味方の戦闘機の機数 ÷ refAircraft × (refRadiusM ÷ 半径)²。
 * 区域の哨戒・制空の円と、守る範囲を決めた直衛の円で使う
 */
export function coverageThickness(u: Unit, radiusM: number, units: readonly Unit[], ctx: SimContext): number {
  const cv = ctx.rules.airGroups?.coverage;
  if (!cv) return 1;
  const key = coverageKey(u);
  const n = key
    ? units.filter((x) => x.side === u.side && x.strength > 0 && ctx.toes.toes[x.toe]?.air?.role === "fighter" && coverageKey(x) === key).reduce((t, x) => t + aircraftNow(x, ctx), 0)
    : aircraftNow(u, ctx);
  return (n / cv.refAircraft) * (cv.refRadiusM / Math.max(1, radiusM)) ** 2;
}

/** 厚さの見かけの段(画面と出来事の文):厚い・普通・薄い */
export function coverageGrade(thickness: number): "thick" | "normal" | "thin" {
  return thickness >= 1.5 ? "thick" : thickness >= 0.5 ? "normal" : "thin";
}

/**
 * 制空の円の内の敵の機へ向かうか(CAP1)。決まりがなければ前のまま(見えたらすぐ向かう)。
 * 向かい始めた敵は、生きて見えていて追う距離の内にいる間は追い続ける。まだ向かっていなければ、円の内に敵がいる間に
 * 気づき(厚さ × 分)がたまり、reactMinutes に達したら向かう。円の内に敵がいなくなれば気づきは消える
 */
function coveredPrey(f: Unit, anchor: Vec2, radiusM: number, pursuitM: number, units: readonly Unit[], ctx: SimContext, cache: Map<string, Set<string>>, dtSec: number): Unit | undefined {
  const a = f.air!;
  const cv = ctx.rules.airGroups?.coverage;
  if (!cv) return pursuitTarget(f, anchor, pursuitM, units, ctx, cache, a.sweep);
  if (a.chaseId !== undefined) {
    const t = units.find((x) => x.id === a.chaseId);
    if (t && t.strength > 0 && isAirborne(t) && seenAirOf(f.side, units, ctx, cache).has(t.id) && distance(t.pos, anchor) <= pursuitM) return t;
    delete a.chaseId;
  }
  const cand = pursuitTarget(f, anchor, pursuitM, units, ctx, cache, a.sweep);
  if (!cand) {
    delete a.spotMin;
    return undefined;
  }
  a.spotMin = (a.spotMin ?? 0) + coverageThickness(f, radiusM, units, ctx) * (dtSec / 60);
  if (a.spotMin < cv.reactMinutes) return undefined;
  delete a.spotMin;
  a.chaseId = cand.id;
  return cand;
}

/** 区域の上で待つ戦闘機の回る点(半径の share の輪を、巡航の速さで回る。隊ごとに始めの向きをずらす) */
function orbitPoint(u: Unit, area: { center: Vec2; radiusM: number }, share: number, t: number, speedMpm: number): Vec2 {
  const rr = area.radiusM * share;
  if (rr < 1) return area.center;
  let h = 0;
  for (const ch of u.id) h = (h * 31 + ch.charCodeAt(0)) % 360;
  const period = (2 * Math.PI * rr) / Math.max(1, speedMpm / 60);
  // 少し先の点へ向かわせる(今の点を追うと、輪の上で止まって見える)
  const deg = h + ((t + 120) / period) * 360;
  const rad = (deg * Math.PI) / 180;
  return { x: area.center.x + Math.sin(rad) * rr, y: area.center.y + Math.cos(rad) * rr };
}

/**
 * 臨機の攻撃の目標(ルールパックの airGroups.opportunity。省略なら向かい直さない)。
 * 攻撃機の隊:この出撃でまだ攻撃に入っておらず、爆弾・魚雷を落としておらず、まだ向かい直していない隊が、
 * 自分の目で見えている敵の艦(maxDivertM 以内で、基地から行動半径の内にいるもの)を見つけたら、空母と見分けた艦を先に、ほかは近い艦から狙う。
 * 戦闘機の隊:同じ条件で、空戦の距離の内に向かい直した味方の攻撃機の隊がいれば、その目標へついて行く(護衛)
 */
function opportunityTarget(u: Unit, base: Vec2, units: readonly Unit[], ctx: SimContext): Unit | undefined {
  const r = ctx.rules.airGroups!;
  const op = r.opportunity;
  const a = u.air!;
  if (!op || a.struck || a.delivered || a.diverted) return undefined;
  const spec = ctx.toes.toes[u.toe]!.air!;
  if (spec.role === "fighter") {
    const lead = units
      .filter((x) => x.side === u.side && x.strength > 0 && x.air?.diverted && (x.air.status === "outbound" || x.air.status === "attacking") && distance(x.pos, u.pos) <= r.interceptRadiusM)
      .sort((p, q) => distance(p.pos, u.pos) - distance(q.pos, u.pos) || (p.id < q.id ? -1 : 1))[0];
    const t = lead ? units.find((x) => x.id === lead.air!.targetId && x.strength > 0) : undefined;
    return t && distance(base, t.pos) <= spec.radiusM ? t : undefined;
  }
  if (spec.role !== "strike") return undefined;
  const seen = units
    .filter((e) => e.side !== u.side && e.strength > 0 && isNaval(e, ctx) && distance(e.pos, u.pos) <= op.maxDivertM && distance(base, e.pos) <= spec.radiusM)
    .map((e) => ({ e, level: detectionLevel(u, e, ctx) }))
    .filter((x) => x.level > 0);
  const carrier = (x: { e: Unit; level: number }) => (x.level >= 2 && ctx.toes.toes[x.e.toe]?.carrier ? 0 : 1);
  return seen.sort((p, q) => carrier(p) - carrier(q) || distance(p.e.pos, u.pos) - distance(q.e.pos, u.pos) || (p.e.id < q.e.id ? -1 : 1))[0]?.e;
}

/** 発進:発進待ちから飛び立った航空隊の出来事(命令を受けたターンの始めに) */
export function launchEvents(before: ReadonlyMap<string, AirState["status"]>, units: readonly Unit[], t: number): AirEvent[] {
  return units.filter((u) => u.air && before.get(u.id) === "ready" && isAirborne(u)).map((u) => ({ t, unitId: u.id, type: "airLaunched" as const }));
}

/** 航空魚雷の雷速の命中の倍率(airGroups.ordnance.torpedoSpeed。爆弾・雷速のない魚雷は1) */
export function torpedoSpeedMultiplier(ord: { kind: "bomb" | "torpedo"; speedKn?: number | undefined }, ctx: SimContext): number {
  const ts = ctx.rules.airGroups?.ordnance?.torpedoSpeed;
  if (ord.kind !== "torpedo" || !ts || ord.speedKn === undefined) return 1;
  return Math.pow(ord.speedKn / ts.referenceKn, ts.exponent);
}

/** 雷撃の隊が対空砲火に撃たれる時間の倍率(airGroups.ordnance.torpedoRelease。投下の速さの上限が低いほど長い) */
export function torpedoExposureMultiplier(g: Unit, ctx: SimContext): number {
  const tr = ctx.rules.airGroups?.ordnance?.torpedoRelease;
  if (!tr) return 1;
  for (const e of ctx.toes.toes[g.toe]?.elements ?? []) for (const w of e.weapons) {
    const o = ctx.weapons.weapons[w.weapon]?.airOrdnance;
    if (o?.kind === "torpedo" && o.releaseKn !== undefined) return Math.pow(tr.referenceKn / o.releaseKn, tr.exponent);
  }
  return 1;
}

/** スコールの中の母艦の発艦・着艦の時間の倍率(airGroups.deck.squallMultiplier) */
export function deckSquallMultiplier(carrier: Unit, ctx: SimContext | undefined): number {
  const m = ctx?.rules.airGroups?.deck?.squallMultiplier;
  if (!ctx || m === undefined) return 1;
  return ctx.scenario.squalls.some((q) => distance(carrier.pos, { x: q.x, y: q.y }) <= q.radiusM) ? m : 1;
}

/** 高さの帯の爆弾の命中の倍率(airGroups.altitude。動く艦と止まった艦=stationaryKn 以下で分ける) */
export function bombAltitudeMultiplier(g: Unit, target: Unit, ctx: SimContext): number {
  const stopped = (target.speedMps ?? 0) <= ((ctx.rules.airGroups?.altitude?.stationaryKn ?? 2) * 1852) / 3600;
  return altitudeBand(g, stopped ? "bombHitStationary" : "bombHitMoving", ctx);
}

/** 爆弾の命中の倍率:反跳爆撃は airGroups.skip.hitMultiplier、ほかは高さの帯の倍率 */
export function bombHitMultiplier(g: Unit, target: Unit, ctx: SimContext): number {
  const skip = g.air?.skip ? ctx.rules.airGroups?.skip : undefined;
  // 装備(ダイブブレーキ)のない戦闘機の急降下爆撃は当たりにくい
  const noBrakes = g.air?.dive && !hasDiveBrakes(g.toe, ctx) ? (ctx.rules.airGroups?.ordnance?.diveWithoutBrakesMultiplier ?? 1) : 1;
  return (skip ? skip.hitMultiplier : bombAltitudeMultiplier(g, target, ctx)) * noBrakes;
}

/** 舷側へ回り込んだ雷撃の隊の魚雷の命中の倍率(airGroups.approach) */
export function beamMultiplier(g: Unit, ctx: SimContext): number {
  return g.air?.approached ? (ctx.rules.airGroups?.approach?.beamTorpedoMultiplier ?? 1) : 1;
}

/** 雲・スコールの下の艦への命中の倍率(airGroups.ordnance.cover。目標が円の内にいれば。重なれば小さいほう) */
export function coverMultiplier(target: Unit, kind: "bomb" | "torpedo", ctx: SimContext): number {
  const cover = ctx.rules.airGroups?.ordnance?.cover;
  if (!cover) return 1;
  const inside = (areas: readonly { x: number; y: number; radiusM: number }[]) =>
    areas.some((a) => distance(target.pos, { x: a.x, y: a.y }) <= a.radiusM);
  let m = 1;
  if (cover.cloud && inside(ctx.scenario.clouds ?? [])) m = Math.min(m, cover.cloud[kind]);
  if (cover.squall && inside(ctx.scenario.squalls ?? [])) m = Math.min(m, cover.squall[kind]);
  return m;
}

/**
 * 1隻ずつの艦への爆弾・魚雷(airGroups.ordnance)。機数は編制表の機数 × 戦力。1機ずつ命中を決め、爆弾は甲板を抜けるか、魚雷は爆発するかを見る。
 * aa はまわりの対空の力(照準を乱す)
 */
export function dropOrdnance(g: Unit, target: Unit, aa: number, units: readonly Unit[], ctx: SimContext, rng: Rng): GunneryResult {
  const o = ctx.rules.airGroups!.ordnance!;
  const out: GunneryResult = { hp: 0, hits: 0, penetrating: 0, fire: 0, flooding: 0, gunsLost: 0 };
  // 深深度に潜った潜水艦には当たらない
  if (target.sub?.depth === "deep") return out;
  const tToe = ctx.toes.toes[target.toe]!;
  const size = Math.pow((tToe.ship?.displacementT ?? 10000) / 10000, o.sizeExponent);
  const formation = navalFormationOf(target, ctx)?.airDamageTakenMultiplier ?? 1;
  const skill = trainingOf(g, ctx.rules).firepowerMultiplier * commanderEffect(g, "firepower", ctx);
  const disrupt = aaDisruptionOf(aa, o);
  // 兵装中・発艦待ちの隊を載せた空母(甲板と格納庫に燃料と爆弾・魚雷がある)
  const armed = tToe.carrier ? armedOnDeck(target, units, o.convertingDeckFireMultiplier) : 0;
  for (const e of ctx.toes.toes[g.toe]!.elements) {
    for (const ref of e.weapons) {
      const w = ctx.weapons.weapons[ref.weapon]!;
      const ord = w.airOrdnance;
      if (!ord) continue;
      const planes = Math.round(e.count * ref.count * g.strength);
      const p = Math.min(1, o.hitChance[ord.kind] * ord.accuracy * size * skill * formation * disrupt * coverMultiplier(target, ord.kind, ctx) * torpedoSpeedMultiplier(ord, ctx) * (ord.kind === "bomb" ? bombHitMultiplier(g, target, ctx) : beamMultiplier(g, ctx)) * nightHitMultiplier(g, ctx));
      for (let i = 0; i < planes; i++) {
        if (rng.next() >= p) continue;
        if (ord.kind === "torpedo") {
          if (rng.next() >= ord.reliability) continue;
          const t = ctx.rules.naval?.torpedoes;
          out.hp += (t?.damage.coefficient ?? o.bombDamage.coefficient) * Math.pow(ord.kg, t?.damage.exponent ?? o.bombDamage.exponent);
          out.flooding += o.torpedoFloodStep;
          out.penetrating++;
        } else {
          const skip = g.air?.skip ? ctx.rules.airGroups!.skip : undefined;
          const through = skip ? skip.beltPenetrationMm >= (tToe.ship?.beltMm ?? 0) : ord.deckPenetrationMm >= (tToe.ship?.deckMm ?? 0);
          out.hp += o.bombDamage.coefficient * Math.pow(ord.kg, o.bombDamage.exponent) * (through ? 1 : o.nonPenetratingDamage);
          // 甲板を抜けない爆弾は、上部構造の小さな火災だけ(兵装中の空母は、それでも甲板の上の機が燃える)
          out.fire += o.bombFireStep * (through ? 1 : o.nonPenetratingDamage) + o.armedDeckFireStep * armed;
          if (through) out.penetrating++;
        }
        out.hits++;
      }
    }
  }
  const torpedoes = out.flooding > 0 ? Math.round(out.flooding / o.torpedoFloodStep) : 0;
  const power = rollPowerLoss(target, { torpedoes, bombs: out.penetrating - torpedoes }, ctx, rng);
  if (power !== undefined) out.powerOutMin = power;
  return out;
}

/**
 * 爆弾・魚雷を1機1発落とし、当たれば艦の状態に足す(sea/damage.ts)。当たった数を返す。
 * 兵装中・発艦待ちの隊を載せた空母は、当たると甲板の上の機が燃える
 */
function dropOrdnanceSea(g: Unit, target: Unit, aa: number, units: readonly Unit[], ctx: SimContext, rng: Rng): number {
  if (target.sub?.depth === "deep") return 0;
  const o = ctx.rules.airGroups!.ordnance!;
  const tToe = ctx.toes.toes[target.toe]!;
  const size = Math.pow((tToe.ship?.displacementT ?? 10000) / 10000, o.sizeExponent);
  const formation = navalFormationOf(target, ctx)?.airDamageTakenMultiplier ?? 1;
  const skill = trainingOf(g, ctx.rules).firepowerMultiplier * commanderEffect(g, "firepower", ctx);
  const disrupt = aaDisruptionOf(aa, o);
  const armed = tToe.carrier ? armedOnDeck(target, units, o.convertingDeckFireMultiplier) : 0;
  let n = 0;
  for (const e of ctx.toes.toes[g.toe]!.elements) {
    for (const ref of e.weapons) {
      const w = ctx.weapons.weapons[ref.weapon]!;
      const ord = w.airOrdnance;
      if (!ord) continue;
      const planes = Math.round(e.count * ref.count * g.strength);
      const p = Math.min(1, o.hitChance[ord.kind] * ord.accuracy * size * skill * formation * disrupt * coverMultiplier(target, ord.kind, ctx) * torpedoSpeedMultiplier(ord, ctx) * (ord.kind === "bomb" ? bombHitMultiplier(g, target, ctx) : beamMultiplier(g, ctx)) * nightHitMultiplier(g, ctx));
      for (let i = 0; i < planes && target.strength > 0; i++) {
        if (rng.next() >= p) continue;
        if (ord.kind === "torpedo") {
          if (rng.next() >= ord.reliability) continue;
          applyTorpedo(target, ord.kg, 1, rng.next() < 0.5, 0, ctx, rng);
        } else {
          const skip = g.air?.skip ? ctx.rules.airGroups!.skip : undefined;
          // 反跳爆撃は舷側に当たる
          if (skip) applyShell(target, { weapon: "bomb", shellKg: ord.kg, beltPenMm: skip.beltPenetrationMm, deckPenMm: 0, he: false, deckShare: 0, starboard: rng.next() < 0.5, t: 0 }, ctx, rng);
          else applyBomb(target, ord.kg, ord.deckPenetrationMm, 0, ctx, rng);
          if (armed > 0) target.hull!.fire = Math.min(1, target.hull!.fire + o.armedDeckFireStep * armed);
        }
        n++;
      }
    }
  }
  return n;
}

/**
 * 兵装中・発艦待ちの隊を載せた空母の誘爆の重み(隊1つで1)。兵装を積み替えている隊は convertingMultiplier 倍
 * (外した爆弾・魚雷が格納庫に並ぶ。ミッドウェーの赤城・加賀)
 */
export function armedOnDeck(carrier: Unit, units: readonly Unit[], convertingMultiplier: number): number {
  return units
    .filter((x) => x.air?.baseId === carrier.id && x.strength > 0 && (x.air.status === "rearming" || x.air.status === "spotting" || x.air.status === "ready"))
    .reduce((t, x) => t + (x.air!.convertTo !== undefined ? convertingMultiplier : 1), 0);
}

/** 対空砲火による照準の乱れ(命中の倍率)。aaHalf があれば頭打ちの形 1 ÷(1 + 対空 ÷ aaHalf)、なければ exp(−対空 × aaDisruption) */
function aaDisruptionOf(aa: number, o: { aaDisruption: number; aaHalf?: number | undefined }): number {
  return o.aaHalf ? 1 / (1 + aa / o.aaHalf) : Math.exp(-aa * o.aaDisruption);
}

/**
 * 攻撃中の隊ごとの、まわりの敵の対空の力(aa。照準の乱れにも使う)と、このステップに対空射撃を受けるか(exposed)。
 * airGroups.antiAirExposureMinutes:攻撃に入ってからその分だけ撃たれる。antiAirSparesFighters:護衛の戦闘機は撃たれない。
 * antiAirSaturation:艦・部隊ごとの対空の力を、その射程の内で撃たれている敵の隊に機数の割合で分ける。
 * antiAirSaturationWindowMinutes:分ける相手は、今撃たれている隊に加えて、その分のうちに同じ所を攻めた隊(短い間に続けて来た攻撃隊)。
 * antiAirCoordinatedMultiplier:その中に雷撃(低空)と爆撃(高空)の隊がそろえば、艦・部隊の対空の力にこの倍率(対空砲が低空と高空に分かれる)
 */
function antiAirShares(attacking: readonly Unit[], units: readonly Unit[], ctx: SimContext, t?: number): Map<string, { aa: number; exposed: boolean; gunner: string | undefined }> {
  const r = ctx.rules.airGroups!;
  const inRange = (g: Unit) => units.filter((x) => x.side !== g.side && x.strength > 0 && !isAirGroup(x, ctx) && distance(x.pos, g.pos) <= r.antiAirRadiusM);
  const power = (x: Unit) => antiAirOf(x, ctx) * (isNaval(x, ctx) ? (navalFormationOf(x, ctx)?.antiAirMultiplier ?? 1) : 1);
  const spared = (g: Unit) => !!r.antiAirSparesFighters && ctx.toes.toes[g.toe]!.air!.role === "fighter";
  const exposed = (g: Unit) => {
    if (spared(g)) return false;
    if (r.antiAirExposureMinutes === undefined) return true;
    const elapsed = r.strikeMinutes * 60 - (g.air!.attackLeftSec ?? r.strikeMinutes * 60);
    return elapsed < r.antiAirExposureMinutes * 60 * torpedoExposureMultiplier(g, ctx);
  };
  const gunnersOf = new Map(attacking.map((g) => [g.id, inRange(g)]));
  // 飽和:撃っている艦・部隊ごとに、分け合う隊(今撃たれている隊と、少し前に同じ所を攻めた隊)
  const sharers = new Map<string, Map<string, Unit>>();
  const addSharer = (x: Unit, g: Unit) => {
    const m = sharers.get(x.id) ?? new Map<string, Unit>();
    m.set(g.id, g);
    sharers.set(x.id, m);
  };
  if (r.antiAirSaturation) {
    for (const g of attacking) {
      if (!exposed(g)) continue;
      for (const x of gunnersOf.get(g.id)!) addSharer(x, g);
    }
    const window = (r.antiAirSaturationWindowMinutes ?? 0) * 60;
    if (window > 0 && t !== undefined) {
      const gunners = [...new Map([...gunnersOf.values()].flat().map((x) => [x.id, x])).values()];
      for (const g of units) {
        const a = g.air;
        if (!a || g.strength <= 0 || a.attackStartSec === undefined || !a.attackPos || spared(g)) continue;
        if (t - a.attackStartSec > window || t < a.attackStartSec) continue;
        for (const x of gunners) if (x.side !== g.side && distance(x.pos, a.attackPos) <= r.antiAirRadiusM) addSharer(x, g);
      }
    }
  }
  const coordinated = r.antiAirCoordinatedMultiplier ?? 1;
  const out = new Map<string, { aa: number; exposed: boolean; gunner: string | undefined }>();
  for (const g of attacking) {
    const gunners = gunnersOf.get(g.id)!;
    const planes = aircraftNow(g, ctx);
    const ex = exposed(g);
    const aa = gunners.reduce((s, x) => {
      const group = sharers.get(x.id);
      // 撃たれていない隊(護衛の戦闘機・離れた隊)の照準の乱れは、自分が加わったときの割合で見る
      const total = [...(group?.values() ?? [])].reduce((n, y) => n + aircraftNow(y, ctx), 0) + (group?.has(g.id) ? 0 : planes);
      const share = r.antiAirSaturation && total > 0 ? planes / total : 1;
      // 雷撃と爆撃がそろった攻撃(低空と高空に対空砲が分かれる)
      const kinds = new Set([...(group?.values() ?? []), g].map((y) => ordnanceKind(y, ctx)).filter((k) => k !== undefined));
      const split = kinds.has("torpedo") && kinds.has("bomb") ? coordinated : 1;
      return s + power(x) * share * split;
    }, 0);
    out.set(g.id, { aa, exposed: ex, gunner: gunners[0]?.id });
  }
  return out;
}

/** 隊の爆弾・魚雷の種類(雷撃か爆撃か。持たなければ undefined) */
function ordnanceKind(g: Unit, ctx: SimContext): "bomb" | "torpedo" | undefined {
  return toeOrdnanceKind(g.toe, ctx);
}

/** 編制表の爆弾・魚雷の種類 */
export function toeOrdnanceKind(toeId: string, ctx: Pick<SimContext, "toes" | "weapons">): "bomb" | "torpedo" | undefined {
  for (const e of ctx.toes.toes[toeId]?.elements ?? []) for (const w of e.weapons) {
    const o = ctx.weapons.weapons[w.weapon]?.airOrdnance;
    if (o) return o.kind;
  }
  return undefined;
}

/** 航空隊の空戦・対空射撃・攻撃の損害(1ステップ分)。結果は直接射撃と同じ形で返し、まとめて適用する */
/** t:このステップの終わりの時刻(続けて来た攻撃隊の飽和 antiAirSaturationWindowMinutes に使う。省略なら同じステップの隊だけで分ける) */
export function computeAirCombat(units: readonly Unit[], ctx: SimContext, rng: Rng, t?: number): FireResult[] {
  const r = ctx.rules.airGroups;
  if (!r) return [];
  const c = ctx.rules.combat;
  const minutes = ctx.stepSeconds / 60;
  const out: FireResult[] = [];
  const flying = units.filter((u) => u.strength > 0 && isAirborne(u)).sort((p, q) => (p.id < q.id ? -1 : 1));
  // 空戦:戦闘機は近くの敵の航空隊を撃つ(相手が多ければ火力を分ける)。攻撃機・索敵機は、自分を撃ってくる戦闘機に撃ち返す
  for (const g of flying) {
    const role = ctx.toes.toes[g.toe]!.air!.role;
    const near = flying.filter((e) => e.side !== g.side && distance(e.pos, g.pos) <= r.interceptRadiusM);
    const targets = role === "fighter" ? near : near.filter((e) => ctx.toes.toes[e.toe]!.air!.role === "fighter");
    if (targets.length === 0) continue;
    // 攻撃機・索敵機の旋回機銃の撃ち返しは gunnerScale 倍(戦闘機の機銃ほどは当たらない)
    // 攻撃隊に縛られた近接の護衛は、空戦の力が落ちる(シナリオの airEscort.combatMultiplier)
    const tied = g.air!.escorting && g.air!.status !== "returning" ? (ctx.scenario.airEscort?.combatMultiplier ?? 1) : 1;
    // 夜・暗い間は、機上の電探のない隊は撃つ力が落ちる(airGroups.night.airCombatMultiplier)
    const dark = r.night && airDark(ctx) && !ctx.toes.toes[g.toe]!.air!.radar ? r.night.airCombatMultiplier : 1;
    // 練度:操縦者の腕(ルールパックの training の firepowerMultiplier。ユーザー判断 2026-12)
    const skill = trainingOf(g, ctx.rules).firepowerMultiplier;
    const power = antiAirOf(g, ctx) * commanderEffect(g, "airCombat", ctx) * (role === "fighter" ? 1 : r.gunnerScale) * tied * dark * skill;
    for (const t of targets) {
      const points = (power / targets.length) * minutes * r.airCombatScale * rng.spread(c.damageSpread);
      // 高さの帯(airGroups.altitude):低空は上から狙われる
      const band = altitudeBand(t, "airCombatTakenMultiplier", ctx);
      out.push({ attackerId: g.id, targetId: t.id, aspect: "indirect", damage: (points * band) / toeHitPoints(ctx.toes.toes[t.toe]!), suppressionMultiplier: 0 });
    }
  }
  const attacking = flying.filter((x) => x.air!.status === "attacking");
  const aaOf = antiAirShares(attacking, units, ctx, t);
  for (const g of attacking) {
    const target = units.find((x) => x.id === g.air!.targetId);
    if (!target || target.strength <= 0) continue;
    // 対空射撃:攻撃中の航空隊は、まわりの敵の艦艇・部隊の対空の力で撃たれる(輪形陣は大きい。撃たれる時間・護衛の戦闘機・飽和は antiAirShares)
    const { aa, exposed, gunner } = aaOf.get(g.id)!;
    if (exposed && aa > 0 && gunner) {
      // 高さの帯:高空は届く砲が少なく、低空は機関砲・機銃に撃たれる
      const points = aa * minutes * r.antiAirScale * altitudeBand(g, "antiAirTakenMultiplier", ctx) * rng.spread(c.damageSpread);
      out.push({ attackerId: gunner, targetId: g.id, aspect: "indirect", damage: points / toeHitPoints(ctx.toes.toes[g.toe]!), suppressionMultiplier: 0 });
    }
    // 1隻ずつの艦への爆弾・魚雷:着いた最初のステップに1機1発を落とす(この出撃では一度だけ)
    const gToe = ctx.toes.toes[g.toe]!;
    if (r.ordnance && isShip(target, ctx) && gToe.elements.some((e) => e.weapons.some((w) => ctx.weapons.weapons[w.weapon]?.airOrdnance))) {
      if (g.air!.delivered) continue;
      g.air!.delivered = true;
      // 海戦の新しい損害(naval.damage):1発ごとに当たった場所を決め、艦の状態にその場で足す
      if (ctx.rules.naval?.damage) {
        const n = dropOrdnanceSea(g, target, aa, units, ctx, rng);
        if (n > 0) out.push({ attackerId: g.id, targetId: target.id, aspect: "indirect", damage: 0, suppressionMultiplier: 0, moraleMultiplier: 0 });
        continue;
      }
      const res = dropOrdnance(g, target, aa, units, ctx, rng);
      if (res.hits === 0) continue;
      const gw = ctx.rules.naval?.gunnery;
      out.push({
        attackerId: g.id,
        targetId: target.id,
        aspect: "indirect",
        damage: res.hp / toeHitPoints(ctx.toes.toes[target.toe]!) / c.gaugeWeights.strength,
        moraleMultiplier: gw?.moraleMultiplier ?? 1,
        suppressionMultiplier: gw?.suppressionMultiplier ?? 1,
        shipHits: res,
      });
      continue;
    }
    // 攻撃:爆弾・魚雷(魚雷は艦艇にだけ)。陣形の、航空攻撃で受ける損害の倍率(輪形陣は小さい)
    const tNaval = isNaval(target, ctx);
    const fire = toeFire(gToe, ctx.weapons, 0, armorNow(target, ctx), false, undefined, undefined, (w) => (!!w.torpedo && !tNaval) || (!!w.missile && !!ctx.rules.naval?.missiles));
    if (fire.firepower <= 0) continue;
    const formation = tNaval ? (navalFormationOf(target, ctx)?.airDamageTakenMultiplier ?? 1) : 1;
    // 陣地(島の守備隊の掩体など)は空からの攻撃の損害も減らす
    const dug = c.entrenchmentDamageTaken[target.entrenchment - ctx.rules.entrenchment.minLevel] ?? 1;
    const points = fire.firepower * g.strength * commanderEffect(g, "firepower", ctx) * minutes * c.damageScale * r.strikeScale * formation * dug * factorProduct(damageTakenFactors(target, ctx), { indirect: true }) * rng.spread(c.damageSpread);
    out.push({
      attackerId: g.id,
      targetId: target.id,
      aspect: "indirect",
      damage: points / toeHitPoints(ctx.toes.toes[target.toe]!),
      suppressionMultiplier: fire.suppression,
      ...(formation !== 1 ? { situational: [{ id: "navalAir", label: "陣形(航空攻撃)", value: formation }] } : {}),
    });
  }
  return out;
}

/**
 * 航空隊の反応(条件付き命令。ターンを止めずに、敵に反応する):敵の飛んでいる航空隊が基地から withinM に来たら直衛に上がる(迎撃)、
 * 敵の空母を見分けたら攻撃に出る。待機中でなければ(積み直し中など)出られるようになるまで待つ。発動したら条件の種類を返す
 */
export function tryAirReaction(u: Unit, byId: Map<string, Unit>, intel: IntelState, levels: Record<string, DetectionLevel>, ctx: SimContext): "enemyAirNear" | "enemyCarrierSeen" | null {
  const c = u.conditional;
  const a = u.air;
  const spec = ctx.toes.toes[u.toe]?.air;
  if (!c || !a || !spec || u.strength <= 0 || a.status !== "ready" || !c.then.air) return null;
  const all = [...byId.values()];
  const base = airBasePos(u, all);
  if (!base) return null;
  const enemies = all.filter((e) => e.side !== u.side && e.strength > 0 && (levels[e.id] ?? 0) > 0);
  let order: AirOrder | undefined;
  if (c.when.type === "enemyAirNear") {
    const w = c.when.withinM;
    if (!enemies.some((e) => isAirGroup(e, ctx) && isAirborne(e) && distance(e.pos, base) <= w)) return null;
    order = c.then.air;
  } else if (c.when.type === "enemyCarrierSeen") {
    const carrier = enemies
      .filter((e) => ctx.toes.toes[e.toe]?.carrier && (levels[e.id] ?? 0) >= 2 && distance(e.pos, base) <= spec.radiusM)
      .sort((p, q) => distance(p.pos, base) - distance(q.pos, base) || (p.id < q.id ? -1 : 1))[0];
    const contact = carrier ? intel[u.side]?.entries[carrier.id]?.contactId : undefined;
    if (!contact || c.then.air.kind !== "strike") return null;
    order = { ...c.then.air, target: contact };
  } else return null;
  if (!order || validateAirOrder(u, order, byId, ctx, intel) !== null) return null;
  applyAirOrder(u, order, intel, byId, ctx);
  u.conditional = null;
  return c.when.type;
}

/**
 * 航空機の対潜哨戒(airGroups.asw。AIR2):対潜哨戒の任務で区域の上にいる隊が、detectM の内の浮上・潜望鏡深度の敵の潜水艦を
 * 毎分の見込みで見つけ(位置が陣営に知られる)、爆弾・爆雷を積んだ隊は出撃に1度だけ攻める。攻められた潜水艦は深く潜る
 */
export function stepAirAsw(units: readonly Unit[], t: number, dt: number, ctx: SimContext, rng: Rng): AswEvent[] {
  const r = ctx.rules.airGroups?.asw;
  const sr = ctx.rules.naval?.submarines;
  if (!r || !sr) return [];
  const subs = units.filter((u) => u.sub && u.strength > 0 && u.sub.depth !== "deep");
  if (subs.length === 0) return [];
  const events: AswEvent[] = [];
  for (const g of units) {
    const a = g.air;
    if (!a?.asw || a.status !== "cap" || g.strength <= 0) continue;
    for (const sub of subs) {
      if (sub.side === g.side || sub.strength <= 0 || sub.sub!.depth === "deep") continue;
      if (distance(g.pos, sub.pos) > r.detectM) continue;
      const surfaced = sub.sub!.depth === "surface";
      if (!subKnownTo(sub, g.side, t)) {
        const p = surfaced ? r.chancePerMin.surface : r.chancePerMin.periscope;
        if (rng.next() >= 1 - (1 - p) ** (dt / 60)) continue;
        sub.sub!.contact[g.side] = t + r.contactMinutes * 60;
        refreshSubContacts([sub], t);
        events.push({ t, unitId: g.id, type: "sonarContact" });
      }
      if (a.aswAttacked || !ordnanceKind(g, ctx)) continue;
      a.aswAttacked = true;
      const k = surfaced ? 1 : r.periscopeMultiplier;
      const roll = rng.next();
      let result: "miss" | "damaged" | "sunk" | "forcedUp" = "miss";
      if (roll < r.kill * k) {
        sub.strength = 0;
        result = "sunk";
      } else if (roll < (r.kill + r.damage) * k) {
        sub.sub!.damage += 1;
        sub.strength = Math.max(0, sub.strength - r.damageStrength);
        result = sub.strength <= 0 ? "sunk" : "damaged";
        if (result === "damaged" && sub.sub!.damage >= sr.depthCharge.surfaceAfter) {
          sub.sub!.cannotDive = true;
          sub.sub!.target = "surface";
          sub.sub!.changeSec = 0;
          result = "forcedUp";
        }
      }
      // 攻められた潜水艦は(潜れれば)深く潜る
      if (sub.strength > 0 && !sub.sub!.cannotDive) sub.sub!.target = "deep";
      events.push({ t, unitId: g.id, type: "depthChargeAttack", sunk: result === "sunk" });
      events.push({ t, unitId: sub.id, type: "depthCharged", result });
    }
  }
  return events;
}

/** 索敵の道筋を飛ぶ隊に入れる:経由点から先にたどり、最後が point(経由点・区域の索敵。docs/air-missions.md の18) */
function setSearchPath(a: AirState, point: Vec2, route: readonly Vec2[] | undefined): void {
  const pts = [...(route ?? []), point].map((p) => ({ ...p }));
  a.point = pts[0]!;
  if (pts.length > 1) a.route = pts.slice(1);
  else delete a.route;
  delete a.probe;
}

/** 索敵の命令の道筋(往復で行動半径の2倍まで。区域は待機中の隊なら機数・線の上限で分ける) */
export function searchPlanFor(u: Unit, o: Extract<AirOrder, { kind: "search" }>, from: Vec2, all: readonly Unit[], ctx: SimContext): SearchPlan {
  const spec = ctx.toes.toes[u.toe]!.air!;
  const n = Math.min(o.aircraft ?? aircraftNow(u, ctx), aircraftNow(u, ctx));
  const lanes = o.area && u.air?.status === "ready" ? Math.max(1, Math.min(n, ctx.rules.airGroups?.searchMaxLines ?? 6)) : 1;
  const vision = spec.visionM ?? ctx.rules.airGroups?.defaultVisionM ?? 30000;
  return searchPlan(from, o.point, o.route, o.area?.radiusM, lanes, vision, 2 * effectiveRadiusM(u, all, ctx));
}
