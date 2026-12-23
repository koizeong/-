import { airCoverMultiplier, antiAirAt } from "../antiair.js";
import { crowdingIndirectDamageTaken } from "../crowding.js";
import { armorNow, armoredDamageFraction } from "../armor.js";
import { formationDamageTaken, moraleStateDamageTaken, type FireResult } from "../combat.js";
import type { SimContext } from "../context.js";
import { frontCoverage, frontOf } from "../frontage.js";
import { bearing, distance, type Vec2 } from "../geometry.js";
import { recordSighting, type IntelState } from "../intel.js";
import type { Rng } from "../rng.js";
import { reconSignature, stanceOf } from "../stance.js";
import { platesPenetrationFactor, toeArmorPlates, toeHitPoints, type Toe } from "../toe.js";
import { addAmmoT, ammoNeedT } from "../supply.js";
import { trainingOf } from "../training.js";
import type { Unit } from "../unit.js";
import { weaponPowerAt } from "../weapon.js";
import { availableAircraft, cycleMinutes, fighterUseOf, freeAircraft, pickSquadron, sortiesLeftToday, sortiesPerAircraftPerDay, squadronSpec, type AirForceState, type AirOpsState, type AirPhoto, type AirTask } from "./plan.js";
import { makeSortie } from "./requests.js";
import type { AirForce, AirMissionKind } from "./rules.js";
import { baseFlyable } from "./weather.js";

/**
 * 盤上の飛行(docs/air-design.md の4)。出撃(要請・護衛・迎撃)は、戦場の上に着く時刻に合わせて地図の端から入る編隊になる。
 * 編隊は陸の部隊(Unit)ではなく、航空司令部の状態に持つ(勝敗・損耗の分母・探知に入らない)。
 * 攻撃の編隊は要請の地点を叩き(対空砲に撃たれる)、戦闘機は護衛する編隊に付いて飛ぶか、迎え撃つ敵の編隊を追う。
 * 偵察機は見つけた敵を写真に撮り、輸送機は空輸を落とし、時間がたてば帰る
 */
export interface Flight {
  id: string;
  force: string;
  side: string;
  squadron: string;
  toe: string;
  mission: AirMissionKind;
  aircraft: number;
  pos: Vec2;
  entry: Vec2;
  station: Vec2;
  phase: "inbound" | "station" | "outbound";
  onStationSec: number;
  offStationSec: number;
  /** 攻撃を始めた時刻(攻撃は strikeMinutes で終わる)と、爆弾を捨てて帰ったか */
  strikeFromSec?: number;
  aborted?: boolean;
  /** 空戦をした秒(弾と燃料で、1回の出撃で空戦できる時間には限りがある。flight.combatMinutes) */
  combatSec?: number;
  /** 応えている要請と、空輸を受け取る部隊 */
  requestId?: string;
  unitId?: string;
  /** 護衛している攻撃の編隊・追っている敵の編隊 */
  escortOf?: string;
  chase?: string;
  /** 空輸を落としたか */
  dropped?: boolean;
  /** 帰って報告する分:敵に与えた損害(戦力の割合の合計)・損害を与えた敵の部隊・空戦で落とした機数(端数込み) */
  dealt?: number;
  hit?: string[];
  kills?: number;
  /** 武装偵察:目標の敵を見つけて、そこへ向かっている・叩いている */
  acquired?: boolean;
  /** 撮った写真(持ち帰って判読するまで陣営の情報に入らない。落とされれば失う) */
  photo?: AirPhoto["units"];
  photoAt?: number;
}

export type FlightEvent =
  | { side: string; type: "airArrived"; flight: string; mission: AirMissionKind; at: Vec2 }
  | { side: string; type: "airAttack"; flight: string; mission: AirMissionKind; at: Vec2; aircraft: number }
  | { side: string; type: "airLoss"; flight: string; lost: number; cause: "airCombat" | "flak" }
  | { side: string; type: "airAbort"; flight: string }
  | { side: string; type: "airPhoto"; flight: string; found: number; takenAt: number; wholeMap?: boolean }
  /** 帰った編隊の報告(誇張を含む。本当の戦果ではない) */
  | { side: string; type: "airClaim"; flight: string; mission: AirMissionKind; claimedHits: number; claimedDamage: number; claimedKills: number }
  /** 空輸を受け取った部隊(弾薬・燃料のトン) */
  | { side: string; type: "airSupplied"; flight: string; at: Vec2; deliveries: { unitId: string; ammoT: number; fuelT: number }[] }
  /** 敵の編隊を迎え撃つ戦闘機が飛び立った */
  | { side: string; type: "airScramble"; flight: string; chase: string };

/** 対空砲火の飽和(ルールパックの airOps.flight.flakSaturation。docs/research/divisional-troops.md の2.3) */
export function saturatedFlak(sum: number, saturation?: number): number {
  return saturation ? saturation * (1 - Math.exp(-sum / saturation)) : sum;
}

const STRIKE: readonly AirMissionKind[] = ["support", "armedRecon"];
const FIGHTER_WORK: readonly AirMissionKind[] = ["escort", "intercept", "patrol"];
/** 戦闘機が迎え撃つ敵の任務 */
const INTERCEPTED: readonly AirMissionKind[] = ["support", "recon", "airlift", "armedRecon"];

/** 地図の真ん中から方位 deg へ進んで、地図の縁にぶつかる点 */
function edgePoint(deg: number, ctx: SimContext): Vec2 {
  const cx = ctx.terrain.widthM / 2;
  const cy = ctx.terrain.heightM / 2;
  const dx = Math.sin((deg * Math.PI) / 180);
  const dy = Math.cos((deg * Math.PI) / 180);
  const kx = dx === 0 ? Infinity : (dx > 0 ? ctx.terrain.widthM - cx : -cx) / dx;
  const ky = dy === 0 ? Infinity : (dy > 0 ? ctx.terrain.heightM - cy : -cy) / dy;
  const k = Math.min(kx, ky);
  return { x: cx + dx * k, y: cy + dy * k };
}

/** 基地の方位(書いていなければ、陣営の部隊の重心の方) */
function baseBearing(force: AirForce, baseId: string, units: readonly Unit[], ctx: SimContext): number {
  const b = force.bases.find((x) => x.id === baseId)!;
  if (b.bearingDeg !== undefined) return b.bearingDeg;
  const own = units.filter((u) => u.side === force.side && u.strength > 0);
  const c = { x: ctx.terrain.widthM / 2, y: ctx.terrain.heightM / 2 };
  if (own.length === 0) return 0;
  const g = { x: own.reduce((t, u) => t + u.pos.x, 0) / own.length, y: own.reduce((t, u) => t + u.pos.y, 0) / own.length };
  return distance(g, c) < 1 ? 0 : bearing(c, g);
}

function speedMps(toe: Toe): number {
  return (toe.air?.speedMpm ?? 3000) / 60;
}

function moveToward(p: Vec2, to: Vec2, dist: number): Vec2 {
  const d = distance(p, to);
  if (d <= dist || d < 1e-6) return { ...to };
  return { x: p.x + ((to.x - p.x) * dist) / d, y: p.y + ((to.y - p.y) * dist) / d };
}

/** 編隊の行き先(戦場の上の点):追う敵の編隊・護衛する編隊が飛んでいればその位置、なければ目標の地点、それもなければ地図の真ん中 */
function stationOf(task: AirTask, all: readonly Flight[], ctx: SimContext): Vec2 {
  const other = all.find((f) => f.id === (task.chase ?? task.escortOf));
  if (other) return { ...other.pos };
  if (task.target) return { ...task.target };
  return { x: ctx.terrain.widthM / 2, y: ctx.terrain.heightM / 2 };
}

/** 出撃が地図の端から入る時刻 */
function entryTime(task: AirTask, force: AirForce, all: readonly Flight[], units: readonly Unit[], ctx: SimContext): number {
  const sq = force.squadrons.find((s) => s.id === task.squadron)!;
  const entry = edgePoint(baseBearing(force, sq.base, units, ctx), ctx);
  return task.onStationSec - distance(entry, stationOf(task, all, ctx)) / speedMps(ctx.toes.toes[sq.toe]!);
}

/** 上空を張る地点:自陣営の地上の部隊の重心から、陣営が少し前(1時間)までに見た敵の重心へ6割寄った所(敵を知らなければ自陣営の重心) */
function patrolPoint(side: string, units: readonly Unit[], intel: IntelState, t: number, ctx: SimContext): Vec2 {
  const center = { x: ctx.terrain.widthM / 2, y: ctx.terrain.heightM / 2 };
  const own = units.filter((u) => u.side === side && u.strength > 0 && !ctx.toes.toes[u.toe]?.air && !ctx.toes.toes[u.toe]?.naval);
  const c = own.length ? { x: own.reduce((s, u) => s + u.pos.x, 0) / own.length, y: own.reduce((s, u) => s + u.pos.y, 0) / own.length } : center;
  const seen = Object.entries(intel[side]?.entries ?? {})
    .filter(([id, e]) => !e.confirmedDestroyed && !id.startsWith(PHANTOM) && t - e.lastSeenTime <= 3600)
    .map(([, e]) => e.lastSeenPos);
  if (!seen.length) return c;
  const e = { x: seen.reduce((s, p) => s + p.x, 0) / seen.length, y: seen.reduce((s, p) => s + p.y, 0) / seen.length };
  return { x: c.x + (e.x - c.x) * 0.6, y: c.y + (e.y - c.y) * 0.6 };
}

/** 1機の耐久(編制表は1機あたり) */
function aircraftHp(toe: Toe): number {
  return Math.max(0.1, toeHitPoints(toe));
}

/** 1機の対空の力(機銃・機関砲の antiAir) */
function aircraftAntiAir(toe: Toe, ctx: SimContext): number {
  let s = 0;
  for (const e of toe.elements) for (const ref of e.weapons) s += e.count * ref.count * (ctx.weapons.weapons[ref.weapon]?.antiAir ?? 0);
  return s;
}

export interface FlightStepResult {
  fire: FireResult[];
  events: FlightEvent[];
}

/**
 * 1小ステップの飛行:新しい編隊を地図の端に出し、動かし、空戦・対空砲・攻撃・偵察を解く。
 * 失った機は飛行隊の機数から引く(次の日の計画が小さくなる)。flyable が false(夜・暗い時間・天候)なら新しい編隊は出ない
 */
export function stepFlights(airOps: AirOpsState, units: readonly Unit[], intel: IntelState, t: number, dt: number, flyable: boolean, ctx: SimContext, rng: Rng): FlightStepResult {
  const r = ctx.rules.airOps!.flight;
  const out: FlightStepResult = { fire: [], events: [] };
  const minutes = dt / 60;
  const forces = ctx.scenario.airForces;
  const fx = ctx.rules.airOps!.effects;
  // 0の前:いない部隊の報告は、時間が経つか、自陣営の部隊がその位置まで来れば消える
  const pr = ctx.rules.airOps!.photoRecon;
  if (pr) {
    for (const [side, si] of Object.entries(intel)) {
      const own = units.filter((u) => u.side === side && u.strength > 0 && !ctx.toes.toes[u.toe]?.air);
      for (const [id, e] of Object.entries(si.entries)) {
        if (!id.startsWith(PHANTOM)) continue;
        if (t - e.lastSeenTime > pr.phantomMinutes * 60 || own.some((u) => distance(u.pos, e.lastSeenPos) <= pr.phantomClearM)) delete si.entries[id];
      }
    }
  }
  // 0:判読の済んだ写真を陣営の情報へ(地上や別の写真がもっと新しく見ていれば、そちらを残す)
  for (const force of forces) {
    const st = airOps[force.id];
    if (!st?.photos?.length) continue;
    for (const ph of st.photos.filter((p) => p.readyAt <= t)) {
      for (const u of ph.units) {
        const e = intel[force.side]?.entries[u.id];
        if (e && e.lastSeenTime >= ph.takenAt) continue;
        recordSighting(intel, force.side, u as unknown as Unit, ph.takenAt);
      }
      out.events.push({ side: force.side, type: "airPhoto", flight: ph.flight, found: ph.units.length, takenAt: ph.takenAt, ...(ph.wholeMap ? { wholeMap: true } : {}) });
    }
    st.photos = st.photos.filter((p) => p.readyAt > t);
  }
  // 1:迎え撃つ:見えている敵の攻撃・偵察・輸送の編隊と、警戒の網(電探・監視哨)にかかった、地図の端に warningMinutes の内に入ってくる敵の出撃ごとに、
  //   まだ追う出撃がなければ、出せる戦闘機を1編隊出す(自動)
  if (flyable) {
    const flying = forces.flatMap((f) => airOps[f.id]?.flights ?? []);
    for (const force of forces) {
      const st = airOps[force.id];
      if (!st) continue;
      st.launched ??= [];
      const seen = visibleFlights(airOps, force.side, units, ctx)
        .filter((e) => e.side !== force.side && INTERCEPTED.includes(e.mission) && e.phase !== "outbound" && e.aircraft > 0)
        .map((e) => ({ id: e.id, target: e.station, leaves: e.offStationSec }));
      // 警戒の網の知らせ(航空司令部ごとに書き換えられる。監視哨の多い島・電探の基地)
      const warning = (force.warningMinutes ?? r.warningMinutes) * 60;
      const coming = forces
        .filter((f) => f.side !== force.side)
        .flatMap((f) => (airOps[f.id]?.sorties ?? []).filter((x) => INTERCEPTED.includes(x.mission) && entryTime(x, f, flying, units, ctx) <= t + warning).map((x) => ({ id: x.id, target: x.target, leaves: x.offStationSec })));
      for (const e of [...seen, ...coming].sort((x, y) => (x.id < y.id ? -1 : 1))) {
        const id = `${force.id}:i:${e.id}`;
        if (st.launched.includes(id) || st.sorties.some((x) => x.id === id)) continue;
        // 敵の編隊が戦場を離れる前に着ける飛行隊だけが迎え撃つ(遠い基地の戦闘機は間に合わない。ユーザー判断:行動半径・距離を効かせる)
        const pick = pickSquadron(force, st, "intercept", t, ctx, (sq) => t + cycleMinutes(force, sq, ctx).transit * 60 < e.leaves);
        if (!pick) continue;
        if (!baseFlyable(airOps, force.id, squadronSpec(force, pick.id, ctx).sq.base, ctx)) continue;
        const size = squadronSpec(force, pick.id, ctx).role?.flightSize ?? 4;
        makeSortie(force, st, "intercept", pick.id, Math.min(pick.free, size), t + cycleMinutes(force, pick.id, ctx).transit * 60, id, ctx, { chase: e.id, ...(e.target ? { target: { ...e.target } } : {}) });
        out.events.push({ side: force.side, type: "airScramble", flight: id, chase: e.id });
      }
    }
  }
  // 1の2:武装偵察(ルールパックの airOps.armedRecon):要請に取っておく分を残した攻撃機を、陣営が知っている敵のあたりへ自動で出す
  const ar = ctx.rules.airOps!.armedRecon;
  if (flyable && ar) {
    for (const force of forces) {
      const st = airOps[force.id];
      if (!st) continue;
      // 陣営が少し前(1時間)までに見た敵の地上の部隊(なければ地図の真ん中)
      const known = Object.entries(intel[force.side]?.entries ?? {})
        .filter(([id, e]) => !e.confirmedDestroyed && t - e.lastSeenTime <= 3600 && !ctx.toes.toes[units.find((u) => u.id === id)?.toe ?? ""]?.air)
        .sort(([a], [b]) => (a < b ? -1 : 1))
        .map(([, e]) => e.lastSeenPos);
      let k = st.sorties.length + (st.launched?.length ?? 0);
      for (const sq of force.squadrons) {
        const spec = squadronSpec(force, sq.id, ctx);
        // 機銃掃射の戦闘機(戦闘機の使い方。ユーザー判断 2026-12)も、迎撃に取っておく分を残して武装偵察に出る
        const strafe = fighterUseOf(force, st, sq.id, ctx) === "strafe";
        if (!spec.role || (!spec.role.missions.includes("armedRecon") && !strafe)) continue;
        if (!baseFlyable(airOps, force.id, sq.base, ctx)) continue;
        const size = spec.role.flightSize;
        const reserve = Math.ceil((st.squadrons[sq.id]?.aircraft ?? 0) * (strafe ? ctx.rules.airOps!.fighterUse.strafeReserveShare : ar.reserveShare));
        // 1日に散らす:その日の武装偵察の出撃の数を、飛べる昼の経った割合までにとどめる(朝にまとめて飛び立たない)
        let paceLeft = Infinity;
        const dayMin = ctx.rules.airOps!.flyingDayMinutes;
        if (ar.paced && dayMin) {
          const per = sortiesPerAircraftPerDay(force, sq.id, ctx);
          const quota = Number.isFinite(per) ? ((st.squadrons[sq.id]?.aircraft ?? 0) - reserve) * per : Infinity;
          // このターンの終わりまでに経つ割合で、編隊の数に切り上げる(1日に数編隊でも、朝のターンに1つ目は出る)
          const elapsed = Math.min(1, Math.max(0, (t - (st.dayStartSec ?? 0) + ctx.turnSeconds) / (dayMin * 60)));
          paceLeft = Math.ceil((quota / size) * elapsed) * size - (st.squadrons[sq.id]?.todayRecon ?? 0) - st.sorties.filter((x) => x.squadron === sq.id && x.mission === "armedRecon").reduce((n, x) => n + x.aircraft, 0);
        }
        while (availableAircraft(force, st, sq.id, t, ctx) - reserve >= size && paceLeft >= size) {
          paceLeft -= size;
          const target = known.length ? known[k % known.length]! : { x: ctx.terrain.widthM / 2, y: ctx.terrain.heightM / 2 };
          makeSortie(force, st, "armedRecon", sq.id, size, t + cycleMinutes(force, sq.id, ctx).transit * 60, `${force.id}:ar:${t}:${sq.id}:${k}`, ctx, { target: { ...target } });
          k++;
        }
      }
    }
  }
  // 1の3:上空を張る(戦闘機の使い方。ユーザー判断 2026-12):その飛行隊の張る編隊が、今の編隊の帰る前に次が着くよう交代で出す。
  //   迎撃に取っておく分(patrolReserveShare)は残す。張る地点は、自陣営の地上の部隊の重心から、知っている敵の重心へ6割寄った所
  if (flyable) {
    const fu = ctx.rules.airOps!.fighterUse;
    for (const force of forces) {
      const st = airOps[force.id];
      if (!st) continue;
      const point = patrolPoint(force.side, units, intel, t, ctx);
      for (const sq of force.squadrons) {
        if (fighterUseOf(force, st, sq.id, ctx) !== "patrol") continue;
        if (!baseFlyable(airOps, force.id, sq.base, ctx)) continue;
        const spec = squadronSpec(force, sq.id, ctx);
        const size = spec.role?.flightSize ?? 4;
        const { transit } = cycleMinutes(force, sq.id, ctx);
        // 交代の時刻:今張っている・張りに行く編隊のうち、いちばん遅く離れる時刻(なければ今すぐ着く時刻)
        const mine = [...(st.flights ?? []).filter((x) => x.mission === "patrol" && x.squadron === sq.id && x.phase !== "outbound"), ...st.sorties.filter((x) => x.mission === "patrol" && x.squadron === sq.id)];
        const until = mine.reduce((m, x) => Math.max(m, x.offStationSec), 0);
        const arrive = t + transit * 60;
        if (until > arrive) continue;
        const reserve = Math.ceil((st.squadrons[sq.id]?.aircraft ?? 0) * fu.patrolReserveShare);
        const free = availableAircraft(force, st, sq.id, t, ctx) - reserve;
        if (free < Math.min(size, 2)) continue;
        makeSortie(force, st, "patrol", sq.id, Math.min(free, size), Math.max(arrive, until), `${force.id}:p:${t}:${sq.id}`, ctx, { target: { ...point } });
      }
    }
  }
  // 2:新しい編隊を出す(戦場の上に着く時刻に合わせて地図の端から。遅れて出す編隊は、地図の中の道のりを先に済ませておく)
  for (const force of forces) {
    const st = airOps[force.id];
    if (!st) continue;
    st.flights ??= [];
    st.launched ??= [];
    const flying = forces.flatMap((f) => airOps[f.id]?.flights ?? []);
    for (const task of [...st.sorties]) {
      if (st.launched.includes(task.id)) continue;
      const sq = force.squadrons.find((s) => s.id === task.squadron)!;
      const toe = ctx.toes.toes[sq.toe]!;
      const station = stationOf(task, flying, ctx);
      const entry = edgePoint(baseBearing(force, sq.base, units, ctx), ctx);
      const inMap = distance(entry, station) / speedMps(toe);
      if (t < task.onStationSec - inMap) continue;
      st.launched.push(task.id);
      st.sorties = st.sorties.filter((x) => x.id !== task.id);
      // 戦場か基地の天候が悪ければ飛ばない(AIR5)。空の時間が過ぎた出撃も
      if (!flyable || !baseFlyable(airOps, force.id, sq.base, ctx) || task.offStationSec <= t) continue;
      const aircraft = Math.min(task.aircraft, freeAircraft(st, task.squadron, t), sortiesLeftToday(force, st, task.squadron, ctx));
      if (aircraft <= 0) continue;
      const sqState = st.squadrons[task.squadron];
      if (sqState) {
        sqState.sorties = (sqState.sorties ?? 0) + aircraft;
        sqState.today = (sqState.today ?? 0) + aircraft;
        if (task.mission === "armedRecon") sqState.todayRecon = (sqState.todayRecon ?? 0) + aircraft;
      }
      const late = Math.max(0, t - (task.onStationSec - inMap));
      st.flights.push({
        id: task.id,
        force: force.id,
        side: force.side,
        squadron: task.squadron,
        toe: sq.toe,
        mission: task.mission,
        aircraft,
        pos: moveToward(entry, station, late * speedMps(toe)),
        entry,
        station,
        phase: "inbound",
        onStationSec: task.onStationSec,
        offStationSec: task.offStationSec,
        ...(task.requestId ? { requestId: task.requestId } : {}),
        ...(task.unitId ? { unitId: task.unitId } : {}),
        ...(task.escortOf ? { escortOf: task.escortOf } : {}),
        ...(task.chase ? { chase: task.chase } : {}),
      });
    }
  }
  const all = forces.flatMap((f) => airOps[f.id]?.flights ?? []).sort((a, b) => (a.id < b.id ? -1 : 1));
  // 3:動かす(戦場の天候が崩れたら、飛んでいる編隊は帰る)
  for (const f of all) {
    if (!flyable && f.phase !== "outbound") f.phase = "outbound";
    const toe = ctx.toes.toes[f.toe]!;
    const step = speedMps(toe) * dt;
    // 護衛:護衛する攻撃の編隊に付いて飛ぶ。その編隊が帰るか落ちれば、護衛も帰る(まだ飛び立っていなければ、目標の地点へ先に向かう)
    // 迎撃:追う敵の編隊へ向かう。その編隊が帰るか落ちれば帰る
    const otherId = f.phase === "outbound" ? undefined : (f.escortOf ?? f.chase);
    if (otherId) {
      const other = all.find((x) => x.id === otherId);
      const started = forces.some((x) => (airOps[x.id]?.launched ?? []).includes(otherId));
      if (!other || other.aircraft <= 0 || other.phase === "outbound") {
        if (started) f.phase = "outbound";
      } else {
        f.station = { ...other.pos };
        f.pos = moveToward(f.pos, other.pos, step);
        if (f.phase === "inbound" && distance(f.pos, other.pos) < 1) f.phase = "station";
        if (t >= f.offStationSec) f.phase = "outbound";
        continue;
      }
    }
    if (f.phase === "inbound") {
      f.pos = moveToward(f.pos, f.station, step);
      if (distance(f.pos, f.station) < 1) {
        f.phase = "station";
        out.events.push({ side: f.side, type: "airArrived", flight: f.id, mission: f.mission, at: { ...f.pos } });
      }
    } else if (f.phase === "station" && f.mission === "patrol") {
      // 上空を張る:見えた敵の編隊(patrolChaseM の内)へ向かい、いなければ張る地点へ戻る
      const chaseM = ctx.rules.airOps!.fighterUse.patrolChaseM;
      const prey = all
        .filter((e) => e.side !== f.side && e.aircraft > 0 && e.phase !== "outbound" && distance(e.pos, f.pos) <= chaseM)
        .sort((a, b) => distance(a.pos, f.pos) - distance(b.pos, f.pos) || (a.id < b.id ? -1 : 1))[0];
      f.pos = moveToward(f.pos, prey ? prey.pos : f.station, step);
      if (t >= f.offStationSec || (f.combatSec ?? 0) >= r.combatMinutes * 60) f.phase = "outbound";
    } else if (f.phase === "station") {
      const strikeDone = f.strikeFromSec !== undefined && t - f.strikeFromSec >= strikeMinutesOf(f, ctx) * 60;
      if (t >= f.offStationSec || f.aborted || strikeDone || f.dropped) f.phase = "outbound";
    } else {
      f.pos = moveToward(f.pos, f.entry, step);
    }
  }
  // 4:空戦(戦闘機の仕事の編隊は、近くの敵の編隊に襲いかかる。襲われた側も撃ち返す)
  const losses = new Map<string, number>();
  // うち対空砲の分(落ちた機の原因を、空戦と対空砲の大きいほうにする)
  const flakLosses = new Map<string, number>();
  // 誰が落としたか(実際に落ちた機を、撃った編隊に割り振って戦果にする)
  const shooters = new Map<string, Map<string, number>>();
  const credit = (target: string, by: string, amount: number) => {
    const m = shooters.get(target) ?? new Map<string, number>();
    m.set(by, (m.get(by) ?? 0) + amount);
    shooters.set(target, m);
  };
  // 機の質(機種の世代。飛行隊の quality、省略は1)
  const qualityOf = (x: Flight) => ctx.scenario.airForces.find((a) => a.id === x.force)?.squadrons.find((s) => s.id === x.squadron)?.quality ?? 1;
  // 練度(飛行隊の training)。撃ち返しにもかける
  const skillOf = (x: Flight) => trainingOf({ training: ctx.scenario.airForces.find((a) => a.id === x.force)?.squadrons.find((s) => s.id === x.squadron)?.training ?? "regular" } as Unit, ctx.rules).firepowerMultiplier;
  for (const f of all) {
    if (f.aircraft <= 0 || !FIGHTER_WORK.includes(f.mission) || f.phase === "outbound" || (f.combatSec ?? 0) >= r.combatMinutes * 60) continue;
    const toe = ctx.toes.toes[f.toe]!;
    const near = all.filter((e) => e.side !== f.side && e.aircraft > 0 && distance(e.pos, f.pos) <= r.interceptRadiusM);
    // 迎撃の編隊は、追う編隊とその護衛にだけ襲いかかる(追う編隊が近くにいるとき。ほかの編隊との乱戦に力を散らさない)
    const prey = f.mission === "intercept" && f.chase ? near.filter((e) => e.id === f.chase || e.escortOf === f.chase) : [];
    const enemy = prey.some((e) => e.id === f.chase) ? prey : near;
    if (enemy.length === 0) continue;
    f.combatSec = (f.combatSec ?? 0) + dt;
    const sq = ctx.scenario.airForces.find((x) => x.id === f.force)?.squadrons.find((s) => s.id === f.squadron);
    const q = qualityOf(f);
    const power = f.aircraft * aircraftAntiAir(toe, ctx) * q * skillOf(f);
    // 力を相手の編隊に分ける:戦闘機の仕事の編隊(護衛・迎撃・上空を張る)は機数 × escortDraw、ほかは機数の重みで引きつける
    // (厚い護衛ほど、敵の戦闘機の力が攻撃の編隊に向かわない。戦闘機の使い方。ユーザー判断 2026-12)
    const draw = ctx.rules.airOps!.fighterUse.escortDraw;
    const weight = (e: Flight) => e.aircraft * (FIGHTER_WORK.includes(e.mission) ? draw : 1);
    const totalWeight = enemy.reduce((t, e) => t + weight(e), 0);
    for (const e of enemy) {
      const eToe = ctx.toes.toes[e.toe]!;
      const vs = FIGHTER_WORK.includes(e.mission) ? 1 : (r.vsBomberMultiplier ?? 1);
      // 低く飛ぶ機(ヘリコプター)は戦闘機に撃ちにくい(flight.altitudeAirCombatTaken。CW3b)
      const low = r.altitudeAirCombatTaken?.[eToe.air?.altitude ?? "medium"] ?? 1;
      const lost = (((power * weight(e)) / Math.max(1e-9, totalWeight)) * vs * low * r.airCombatScale * minutes * rng.spread(ctx.rules.combat.damageSpread)) / aircraftHp(eToe);
      losses.set(e.id, (losses.get(e.id) ?? 0) + lost);
      credit(e.id, f.id, lost);
      // 襲われた側も撃ち返す(攻撃機の旋回機銃・戦闘機どうし)
      const back = (e.aircraft * aircraftAntiAir(eToe, ctx) * qualityOf(e) * skillOf(e) * r.airCombatScale * minutes * rng.spread(ctx.rules.combat.damageSpread)) / aircraftHp(toe) / Math.max(1, enemy.length);
      losses.set(f.id, (losses.get(f.id) ?? 0) + back);
      credit(f.id, e.id, back);
      // 攻撃の編隊は、襲われると爆弾を捨てて帰ることがある
      // (護衛が敵の戦闘機を引きつけた分だけ、捨てる見込みは下がる:相手の力のうちこの編隊に向いた割合を掛ける)
      if (STRIKE.includes(e.mission) && e.phase !== "outbound" && e.strikeFromSec === undefined && rng.next() < r.abortChance * minutes * (q / qualityOf(e)) * (weight(e) / Math.max(1e-9, totalWeight)) * enemy.filter((x) => STRIKE.includes(x.mission)).length) {
        e.aborted = true;
        out.events.push({ side: e.side, type: "airAbort", flight: e.id });
      }
    }
  }
  // 5:攻撃・偵察・空輸と対空砲
  for (const f of all) {
    if (f.aircraft <= 0 || f.phase !== "station" || f.aborted) continue;
    const toe = ctx.toes.toes[f.toe]!;
    const force = forces.find((x) => x.id === f.force)!;
    if (f.mission === "recon") {
      // 写真に撮る(持ち帰って判読するまで、陣営の情報には入らない)
      const pr = ctx.rules.airOps!.photoRecon;
      if (pr?.wholeMap) {
        // 地図全体を1回撮る(誤りを含む。ユーザー判断)
        if (f.photo) continue;
        f.photo = photographWholeMap(f.side, units, f.id, pr, ctx, rng);
        f.photoAt = t;
        continue;
      }
      const vision = toe.air?.visionM ?? r.visionM;
      for (const u of units) {
        if (u.side === f.side || u.strength <= 0 || distance(u.pos, f.pos) > vision) continue;
        f.photo ??= [];
        const snap = { id: u.id, pos: { ...u.pos }, branch: u.branch, routed: u.routed, movedLastTurn: u.movedLastTurn };
        const i = f.photo.findIndex((x) => x.id === u.id);
        if (i >= 0) f.photo[i] = snap;
        else f.photo.push(snap);
        f.photoAt = t;
      }
      continue;
    }
    if (f.mission === "airlift") {
      if (f.dropped) continue;
      f.dropped = true;
      const deliveries = dropSupplies(f, units, ctx);
      out.events.push({ side: f.side, type: "airSupplied", flight: f.id, at: { ...f.station }, deliveries });
      continue;
    }
    // 武装偵察:空域で自分の目で敵の地上の部隊を探し、見つけたらそこへ向かって叩く(道路を縦隊で動く部隊・動いている部隊を先に、それから近い順)
    if (f.mission === "armedRecon" && !f.acquired) {
      const vision = toe.air?.visionM ?? r.visionM;
      const seen = units
        .filter((u) => u.side !== f.side && u.strength > 0 && !ctx.toes.toes[u.toe]?.air && !ctx.toes.toes[u.toe]?.naval && distance(u.pos, f.pos) <= vision)
        .map((u) => ({ u, score: (u.formation === "column" ? 2 : 0) + (u.movedLastTurn ? 1 : 0) }))
        .sort((a, b) => b.score - a.score || distance(a.u.pos, f.pos) - distance(b.u.pos, f.pos) || (a.u.id < b.u.id ? -1 : 1));
      const pick = seen[0]?.u;
      if (pick) {
        f.acquired = true;
        f.station = { ...pick.pos };
        f.phase = "inbound";
      }
      continue;
    }
    if (!STRIKE.includes(f.mission)) continue;
    if (f.strikeFromSec === undefined) {
      f.strikeFromSec = t;
      out.events.push({ side: f.side, type: "airAttack", flight: f.id, mission: f.mission, at: { ...f.station }, aircraft: f.aircraft });
    }
    if (t - f.strikeFromSec >= strikeMinutesOf(f, ctx) * 60) continue;
    // 対空砲:攻撃している間、まわりの敵の対空の力に撃たれる
    // 武器ごとの届く半径の内の分だけ(ルールパックの antiAir。なければ flakRadiusM の内の全部)
    const alt = toe.air?.altitude ?? "medium";
    const flakSum = units.filter((u) => u.side !== f.side && u.strength > 0).reduce((s, u) => s + antiAirAt(u, f.station, ctx, r.flakRadiusM, alt), 0);
    const flak = saturatedFlak(flakSum, r.flakSaturation);
    if (flak > 0) {
      const l = (flak * r.flakScale * minutes * rng.spread(ctx.rules.combat.damageSpread)) / aircraftHp(toe);
      losses.set(f.id, (losses.get(f.id) ?? 0) + l);
      flakLosses.set(f.id, (flakLosses.get(f.id) ?? 0) + l);
    }
    // 攻撃:範囲の敵の部隊(味方撃ちは表さない。ユーザー判断)
    const fire = flightStrike(f, toe, units, ctx, rng, force, minutes);
    for (const x of fire) {
      f.dealt = (f.dealt ?? 0) + x.damage;
      f.hit ??= [];
      if (!f.hit.includes(x.targetId)) f.hit.push(x.targetId);
    }
    out.fire.push(...fire);
  }
  // 6:損害を機数に(端数は確率で)。失った機は飛行隊から引く
  for (const f of all) {
    const l = losses.get(f.id);
    if (!l) continue;
    const whole = Math.floor(l) + (rng.next() < l - Math.floor(l) ? 1 : 0);
    const lost = Math.min(f.aircraft, whole);
    if (lost <= 0) continue;
    f.aircraft -= lost;
    // 空戦で落ちた分を、撃った編隊に割り振る(対空砲の分は割り振らない)
    const by = shooters.get(f.id);
    if (by) {
      const total = l;
      const air = [...by.values()].reduce((a, b) => a + b, 0);
      for (const [id, amount] of by) {
        const g = all.find((x) => x.id === id);
        if (g) g.kills = (g.kills ?? 0) + (lost * amount) / Math.max(total, air);
      }
    }
    const sq = airOps[f.force]!.squadrons[f.squadron]!;
    sq.aircraft = Math.max(0, sq.aircraft - lost);
    sq.lost += lost;
    out.events.push({ side: f.side, type: "airLoss", flight: f.id, lost, cause: (flakLosses.get(f.id) ?? 0) * 2 > l ? "flak" : "airCombat" });
  }
  // 7:帰り着いた・全機を失った編隊を消す。帰り着いた編隊は戦果を報告し(誇張する)、写真を判読に回し、基地へ戻って積み直す(行き + 積み直しの分は出せない)
  for (const force of forces) {
    const st = airOps[force.id];
    if (!st?.flights) continue;
    for (const f of st.flights) {
      const gone = f.aircraft <= 0;
      const home = !gone && f.phase === "outbound" && distance(f.pos, f.entry) < 1;
      if (!gone && !home) continue;
      if (!home) continue;
      const { transit, turnaround } = cycleMinutes(force, f.squadron, ctx);
      const sq = st.squadrons[f.squadron];
      if (sq) {
        sq.recovering = [...(sq.recovering ?? []).filter((x) => x.until > t), { n: f.aircraft, until: t + (transit + turnaround) * 60 }];
      }
      if ((f.hit?.length ?? 0) > 0 || (f.kills ?? 0) >= 0.5) {
        const k = fx.claimInflation.min + (fx.claimInflation.max - fx.claimInflation.min) * rng.next();
        out.events.push({
          side: f.side,
          type: "airClaim",
          flight: f.id,
          mission: f.mission,
          claimedHits: Math.round((f.hit?.length ?? 0) * k),
          claimedDamage: Math.round((f.dealt ?? 0) * k * 100) / 100,
          claimedKills: Math.round((f.kills ?? 0) * k),
        });
      }
      if (f.photo?.length) (st.photos ??= []).push({ flight: f.id, takenAt: f.photoAt!, readyAt: t + fx.photoDelayMinutes * 60, units: f.photo, ...(ctx.rules.airOps!.photoRecon?.wholeMap ? { wholeMap: true } : {}) });
    }
    st.flights = st.flights.filter((f) => f.aircraft > 0 && !(f.phase === "outbound" && distance(f.pos, f.entry) < 1));
  }
  return out;
}

/** 攻撃の1小ステップの損害(機数 × 1機の武器の威力。範囲 strikeRadiusM に帯がかかった部隊) */
/** 編隊が攻撃にかける分(機種の役割の strikeMinutes、なければ flight.strikeMinutes) */
function strikeMinutesOf(f: Flight, ctx: SimContext): number {
  const a = ctx.rules.airOps!;
  const role = ctx.toes.toes[f.toe]?.air?.role;
  return (role ? a.roles[role]?.strikeMinutes : undefined) ?? a.flight.strikeMinutes;
}

/** 爆弾の落とし方:急降下爆撃の装備のある機は急降下、爆撃機は水平、ほかは装備のない降下・低空の爆撃 */
export function deliveryOf(toe: Toe): "dive" | "glide" | "level" {
  if (toe.air?.diveCapable === true) return "dive";
  return toe.air?.role === "bomber" ? "level" : "glide";
}

function flightStrike(f: Flight, toe: Toe, units: readonly Unit[], ctx: SimContext, rng: Rng, force: AirForce, minutes: number): FireResult[] {
  const r = ctx.rules.airOps!.flight;
  const c = ctx.rules.combat;
  const out: FireResult[] = [];
  const skill = trainingOf({ training: force.squadrons.find((s) => s.id === f.squadron)?.training ?? "regular" } as Unit, ctx.rules).firepowerMultiplier;
  const kinds = ctx.rules.airOps!.effects.delivery;
  const delivery = kinds ? kinds[deliveryOf(toe)] : undefined;
  const weapons = toe.elements.flatMap((e) => e.weapons.map((ref) => ({ w: ctx.weapons.weapons[ref.weapon]!, n: e.count * ref.count }))).filter((x) => x.w && weaponPowerAt(x.w, 0) > 0);
  for (const t of [...units].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    if (t.side === f.side || t.strength <= 0 || ctx.toes.toes[t.toe]?.air) continue;
    const covered = frontCoverage(frontOf(t, ctx), f.station, r.strikeRadiusM);
    if (covered <= 0) continue;
    const tToe = ctx.toes.toes[t.toe]!;
    const armor = armorNow(t, ctx);
    const plates = c.penetration ? toeArmorPlates(tToe) : null;
    let fp = 0;
    let supp = 0;
    let soft = 0;
    let armored = 0;
    for (const { w, n } of weapons) {
      // 爆弾は落とし方で、機関砲・ロケット弾は貫通力 ÷ 装甲で装甲の部分への効き目が変わる(上から撃つので、いちばん薄い背後の厚さで比べる)
      const d = w.airBomb ? delivery : undefined;
      const pen = w.bands[0]?.penetrationMm;
      const penK = pen !== undefined && plates ? platesPenetrationFactor(pen, plates, "rear", c.penetration!, w.heat) : 1;
      const p = n * weaponPowerAt(w, 0) * (w.effectiveness.soft * (d?.soft ?? 1) * (1 - armor) + w.effectiveness.armored * (d?.armored ?? 1) * penK * armor);
      fp += p;
      supp += p * w.suppression;
      soft += p * w.effectiveness.soft;
      armored += p * w.effectiveness.armored;
    }
    if (fp <= 0) continue;
    const taken =
      c.entrenchmentDamageTaken[t.entrenchment - ctx.rules.entrenchment.minLevel]! *
      (c.indirectEntrenchmentDamageTaken?.[t.entrenchment - ctx.rules.entrenchment.minLevel] ?? 1) *
      formationDamageTaken(t, ctx) *
      ctx.rules.terrain[ctx.terrain.terrainAt(t.pos)]!.damageTakenMultiplier *
      stanceOf(t, ctx.rules).damageTakenMultiplier *
      moraleStateDamageTaken(t, ctx) *
      crowdingIndirectDamageTaken(t, ctx);
    const fx = ctx.rules.airOps!.effects;
    // 庇護:目標の陣営の対空の届く範囲の内では照準が乱れる(antiair.ts)
    const cover = airCoverMultiplier(t, units, ctx, r.flakRadiusM);
    const points = f.aircraft * fp * skill * covered * minutes * c.damageScale * fx.strikeScale * taken * cover * rng.spread(c.damageSpread);
    const frac = armoredDamageFraction(t, ctx, soft / fp, armored / fp);
    out.push({
      attackerId: `air:${f.side}`,
      targetId: t.id,
      aspect: "indirect",
      damage: points / toeHitPoints(tToe),
      suppressionMultiplier: supp / fp,
      ...(fx.moraleMultiplier !== 1 ? { moraleMultiplier: fx.moraleMultiplier } : {}),
      ...(frac !== undefined ? { armoredFraction: frac } : {}),
    });
    // 足止め:攻撃を受けた部隊は散って身を隠し、しばらく足が鈍る
    if (fx.pin) (t as Unit).airPinnedSec = Math.max(t.airPinnedSec ?? 0, fx.pin.minutes * 60);
  }
  return out;
}

/**
 * 空輸を落とす(units を書き換える)。受け取る部隊を先に、落とした地点の近く(rules.air.dropRadiusM)の自軍の部隊へ、近い順に不足分を配る。
 * 1機で運ぶ量は機種の air.payloadT(なければ flight.airliftPayloadT)。弾薬と燃料に半分ずつ。余りは失われる
 */
function dropSupplies(f: Flight, units: readonly Unit[], ctx: SimContext): { unitId: string; ammoT: number; fuelT: number }[] {
  // 爆撃のように、落とした地点のまわり(dropRadiusM)の自陣営の部隊みなへ、足りない分に応じて分ける(ユーザー判断)
  const toe = ctx.toes.toes[f.toe]!;
  const total = f.aircraft * (toe.air?.payloadT ?? ctx.rules.airOps!.flight.airliftPayloadT);
  const near = units
    .filter((u) => u.side === f.side && u.strength > 0 && !ctx.toes.toes[u.toe]?.air && !ctx.toes.toes[u.toe]?.ship && distance(u.pos, f.station) <= ctx.rules.air.dropRadiusM)
    .sort((a, b) => (a.id < b.id ? -1 : 1));
  const need = near.map((u) => {
    const cap = ctx.toes.toes[u.toe]!.supply;
    return { u, cap, ammo: ammoNeedT(u, ctx), fuel: (1 - u.fuel) * cap.fuelCapacityT };
  });
  const ammoNeed = need.reduce((n, x) => n + x.ammo, 0);
  const fuelNeed = need.reduce((n, x) => n + x.fuel, 0);
  // 半分ずつを弾薬と燃料に。片方が要らなければもう片方へ回す
  let ammoTotal = total / 2;
  let fuelTotal = total / 2;
  if (ammoNeed < ammoTotal) fuelTotal += ammoTotal - ammoNeed;
  if (fuelNeed < fuelTotal) ammoTotal += fuelTotal - fuelNeed;
  const ka = ammoNeed > 0 ? Math.min(1, ammoTotal / ammoNeed) : 0;
  const kf = fuelNeed > 0 ? Math.min(1, fuelTotal / fuelNeed) : 0;
  const out: { unitId: string; ammoT: number; fuelT: number }[] = [];
  for (const { u, cap, ammo, fuel } of need) {
    const ammoT = ammo * ka;
    const fuelT = fuel * kf;
    addAmmoT(u, ammoT, ctx);
    if (cap.fuelCapacityT > 0) u.fuel = Math.min(1, u.fuel + fuelT / cap.fuelCapacityT);
    if (ammoT > 0 || fuelT > 0) out.push({ unitId: u.id, ammoT, fuelT });
  }
  return out;
}

/** 陣営から見える編隊:自陣営の編隊と、地上の部隊・自陣営の編隊から sightM の内の敵の編隊 */
export function visibleFlights(airOps: AirOpsState | undefined, side: string, units: readonly Unit[], ctx: SimContext): Flight[] {
  if (!airOps) return [];
  const sight = ctx.rules.airOps?.flight.sightM ?? 15000;
  const all = Object.values(airOps).flatMap((st) => st.flights ?? []);
  const eyes = [...units.filter((u) => u.side === side && u.strength > 0).map((u) => u.pos), ...all.filter((f) => f.side === side).map((f) => f.pos)];
  return all.filter((f) => f.side === side || eyes.some((p) => distance(p, f.pos) <= sight)).map((f) => structuredClone(f));
}

/** 陣営から見える敵の編隊の ID(再生の軌跡の霧に使う。visibleFlights と同じ決まりで、写しを作らない) */
export function visibleEnemyFlightIds(airOps: AirOpsState | undefined, side: string, units: readonly Unit[], ctx: SimContext): Set<string> {
  const out = new Set<string>();
  if (!airOps) return out;
  const sight = ctx.rules.airOps?.flight.sightM ?? 15000;
  const all = Object.values(airOps).flatMap((st) => st.flights ?? []);
  const eyes = [...units.filter((u) => u.side === side && u.strength > 0).map((u) => u.pos), ...all.filter((f) => f.side === side).map((f) => f.pos)];
  for (const f of all) if (f.side !== side && eyes.some((p) => distance(p, f.pos) <= sight)) out.add(f.id);
  return out;
}

/** いない部隊の報告の ID の頭 */
export const PHANTOM = "phantom:";

/**
 * 地図全体の写真偵察:敵の地上の部隊を、隠蔽・姿勢・動き・陣地に応じた見込みで写し、位置の誤り・兵種の取り違え・いない部隊の報告を混ぜる
 */
export function photographWholeMap(side: string, units: readonly Unit[], flightId: string, pr: NonNullable<NonNullable<SimContext["rules"]["airOps"]>["photoRecon"]>, ctx: SimContext, rng: Rng): AirPhoto["units"] {
  const enemies = [...units].filter((u) => u.side !== side && u.strength > 0 && !ctx.toes.toes[u.toe]?.air && !ctx.toes.toes[u.toe]?.ship).sort((a, b) => (a.id < b.id ? -1 : 1));
  const branches = [...new Set(enemies.map((u) => u.branch))].sort();
  const W = ctx.terrain.widthM;
  const H = ctx.terrain.heightM;
  const clampPos = (p: Vec2): Vec2 => ({ x: Math.min(W - 1, Math.max(0, p.x)), y: Math.min(H - 1, Math.max(0, p.y)) });
  const jitter = (p: Vec2): Vec2 => {
    const a = rng.next() * Math.PI * 2;
    const d = rng.next() * pr.positionErrorM;
    return clampPos({ x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d });
  };
  const otherBranch = (b: string) => {
    const others = branches.filter((x) => x !== b);
    return others.length ? others[Math.floor(rng.next() * others.length)]! : b;
  };
  const out: AirPhoto["units"] = [];
  for (const u of enemies) {
    const signature = reconSignature(u, ctx.rules);
    const chance = Math.min(0.98, pr.detectChance * ctx.rules.terrain[ctx.terrain.terrainAt(u.pos)]!.concealment * signature * (u.movedLastTurn ? pr.movingMultiplier : 1) * Math.max(0, 1 - u.entrenchment * pr.entrenchedPerLevel));
    if (rng.next() >= chance) continue;
    out.push({ id: u.id, pos: jitter(u.pos), branch: rng.next() < pr.misidentifyChance ? otherBranch(u.branch) : u.branch, routed: u.routed, movedLastTurn: u.movedLastTurn });
  }
  // いない部隊の報告(擬装・影の取り違え):平均 falseReports 個。本当の敵の近く 1〜4km に置く
  let n = Math.floor(pr.falseReports);
  if (rng.next() < pr.falseReports - n) n++;
  for (let k = 0; k < n && enemies.length; k++) {
    const near = enemies[Math.floor(rng.next() * enemies.length)]!;
    const a = rng.next() * Math.PI * 2;
    const d = 1000 + rng.next() * 3000;
    out.push({ id: `${PHANTOM}${flightId}:${k}`, pos: clampPos({ x: near.pos.x + Math.cos(a) * d, y: near.pos.y + Math.sin(a) * d }), branch: branches[Math.floor(rng.next() * branches.length)] ?? near.branch, routed: false, movedLastTurn: rng.next() < 0.3, phantom: true });
  }
  return out;
}

export type { AirForceState };
