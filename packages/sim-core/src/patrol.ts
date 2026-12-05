import type { SimContext } from "./context.js";
import { angleBetween, bearing, distance, type Vec2 } from "./geometry.js";
import { recordSighting, type IntelState } from "./intel.js";
import type { Rng } from "./rng.js";
import { reconSignature, stanceOf } from "./stance.js";
import { mobilityOf } from "./supply.js";
import type { Unit } from "./unit.js";

/**
 * 斥候(docs/research/patrols.md、ユーザー判断 2026-12):
 * - 進出距離は出す部隊で変わる(徒歩の戦う部隊・偵察の兵科・車両の偵察部隊。ルールパックの patrol.rangeM)
 * - 選んだ地点まで行って見る時刻と、報告が届く時刻を、実際の距離と足の速さで出す。無線のない徒歩の斥候は帰ってくるまで届かない(往復)
 * - そのターンに戻らない斥候は、次のターン以降に結果が出る(状態の patrols)
 * - 失敗は距離・夜・地形・敵の警戒の幕で変わる。幕に当たった斥候は、その向こうは見えずに戻る
 * - 誤報(位置のずれ・兵種の取り違え・いない部隊の報告)を混ぜる
 */

/** 行って見ている途中・報告を待っている斥候 */
export interface PendingPatrol {
  side: string;
  unitId: string;
  /** 出した時点の部隊の位置 */
  from: Vec2;
  /** 選んだ地点 */
  target: Vec2;
  /** 探る方向(出した時点の位置から選んだ地点への方位) */
  bearing: number;
  /** 進む距離(m。選んだ地点までの距離を進出距離で切り詰めたもの) */
  reachM: number;
  /** 探る時刻・報告が届く時刻(秒) */
  observeAt: number;
  reportAt: number;
  /** 探った結果(探った後に入る) */
  result?: PatrolResult;
}

/** 斥候が見たもの(報告として届く。位置のずれ・取り違え・いない部隊を含む) */
export interface PatrolSighting {
  id: string;
  pos: Vec2;
  branch: string;
  routed: boolean;
  movedLastTurn: boolean;
}

export interface PatrolResult {
  observedAt: number;
  sightings: PatrolSighting[];
  failed: boolean;
  caught: boolean;
  /** 敵の警戒の幕に当たって手前で引き返した(その先は見ていない) */
  screened: boolean;
  /** 実際に探った深さ(m) */
  depthM: number;
}

/** いない部隊の報告(斥候の)の ID の頭。写真偵察の phantom: と同じ扱い */
export const PATROL_PHANTOM = "phantom:p:";

/** 偵察の兵科・偵察重視の姿勢の部隊か(見つけやすい・遠くまで出せる・無線で報告する) */
export function isScoutUnit(u: Unit, ctx: SimContext): boolean {
  return (ctx.branches.branches[u.branch]?.visionMultiplier ?? 1) > 1 || stanceOf(u, ctx.rules).visionMultiplier > 1;
}

/** 斥候の足:車両の偵察部隊だけが車両で出る(車両の戦う部隊も斥候は徒歩で出す) */
function mounted(u: Unit, ctx: SimContext): boolean {
  return isScoutUnit(u, ctx) && mobilityOf(u, ctx) === "vehicle";
}

/** 斥候の足(進出距離・1km の時間・無線・見つける力の倍率) */
interface PatrolLeg {
  rangeM: number;
  minutesPerKm: number;
  radio: boolean;
  detectMultiplier: number;
}

/** 兵科で決まる足(偵察の兵科・車両の偵察部隊・徒歩の戦う部隊) */
function branchLeg(u: Unit, ctx: SimContext): PatrolLeg {
  const pr = ctx.rules.patrol;
  const scout = isScoutUnit(u, ctx);
  const rangeM = !pr.rangeM ? pr.maxRangeM : mounted(u, ctx) ? pr.rangeM.vehicle : scout ? pr.rangeM.recon : pr.rangeM.foot;
  const minutesPerKm = mounted(u, ctx) ? (pr.vehicleMinutesPerKm ?? pr.minutesPerKm) : pr.minutesPerKm;
  return { rangeM, minutesPerKm, radio: scout || !pr.roundTrip, detectMultiplier: scout ? pr.reconBonus : 1 };
}

/** 部隊の中の偵察の要素(編制表の要素の recon)で決まる足。いちばん遠くまで出せるもの */
export function organicReconLeg(u: Unit, ctx: SimContext): PatrolLeg | null {
  const table = ctx.rules.patrol.organicRecon;
  if (!table || !ctx.rules.patrol.rangeM) return null;
  let best: PatrolLeg | null = null;
  for (const e of ctx.toes.toes[u.toe]?.elements ?? []) {
    const r = e.recon ? table[e.recon] : undefined;
    if (!r || (best && best.rangeM >= r.rangeM)) continue;
    best = { rangeM: r.rangeM, minutesPerKm: r.minutesPerKm, radio: r.radio ?? false, detectMultiplier: r.detectMultiplier ?? 1 };
  }
  return best;
}

/** この部隊から出す斥候の足:兵科の足と、部隊の中の偵察の要素の足の、遠くまで出せるほう */
function patrolLeg(u: Unit, ctx: SimContext): PatrolLeg {
  const b = branchLeg(u, ctx);
  const o = organicReconLeg(u, ctx);
  if (!o || o.rangeM <= b.rangeM) return b;
  return { rangeM: o.rangeM, minutesPerKm: o.minutesPerKm, radio: o.radio || b.radio, detectMultiplier: Math.max(o.detectMultiplier, b.detectMultiplier) };
}

/** この部隊から出す斥候の進出距離(m) */
export function patrolRangeOf(u: Unit, ctx: SimContext): number {
  return patrolLeg(u, ctx).rangeM;
}

/** 斥候を出す:探る時刻と報告が届く時刻を決める */
export function planPatrol(p: { side: string; unitId: string; target: Vec2 }, src: Unit, now: number, dark: boolean, ctx: SimContext): PendingPatrol {
  const pr = ctx.rules.patrol;
  const leg = patrolLeg(src, ctx);
  const reachM = Math.max(1, Math.min(distance(src.pos, p.target), leg.rangeM));
  const perKm = leg.minutesPerKm * (dark ? (pr.nightTimeMultiplier ?? 1) : 1);
  const legSec = (reachM / 1000) * perKm * 60;
  // 前の決まり:扇形の半分の距離の分だけ遅れて、そのときに結果が出る(進出距離をルールパックに書いていないとき)
  if (!pr.rangeM) {
    const half = ((pr.maxRangeM / 2 / 1000) * pr.minutesPerKm * 60);
    return { side: p.side, unitId: p.unitId, from: { ...src.pos }, target: { ...p.target }, bearing: bearing(src.pos, p.target), reachM: pr.maxRangeM, observeAt: now + half, reportAt: now + half };
  }
  const radio = leg.radio;
  const observeAt = now + legSec + (pr.lookMinutes ?? 0) * 60;
  return { side: p.side, unitId: p.unitId, from: { ...src.pos }, target: { ...p.target }, bearing: bearing(src.pos, p.target), reachM, observeAt, reportAt: radio ? observeAt : observeAt + legSec };
}

/** 失敗の見込み:基本 + 距離 + 夜 + 探る先の地形の隠れやすさ(道に迷う・見通しが利かない) */
export function patrolFailChance(pp: PendingPatrol, dark: boolean, ctx: SimContext): number {
  const pr = ctx.rules.patrol;
  const f = pr.fail;
  if (!f) return pr.failChance;
  const end = { x: pp.from.x + Math.sin((pp.bearing * Math.PI) / 180) * pp.reachM, y: pp.from.y + Math.cos((pp.bearing * Math.PI) / 180) * pp.reachM };
  const conceal = ctx.rules.terrain[ctx.terrain.terrainAt(end)]?.concealment ?? 1;
  return Math.min(f.max, pr.failChance + (f.perKm * pp.reachM) / 1000 + (dark ? f.night : 0) + f.cover * Math.max(0, 1 - conceal));
}

/** 探る:扇形の中の敵を見つけ、見つかれば出した部隊が損害を受けて位置を知られる */
export function observePatrol(pp: PendingPatrol, src: Unit | undefined, units: readonly Unit[], t: number, dark: boolean, visibility: number, intel: IntelState, ctx: SimContext, rng: Rng): PatrolResult {
  const pr = ctx.rules.patrol;
  const scoutish = src ? patrolLeg(src, ctx).detectMultiplier : 1;
  const inFan = (e: Unit, depth: number) =>
    e.side !== pp.side && e.strength > 0 && !ctx.toes.toes[e.toe]?.air && distance(pp.from, e.pos) <= depth && angleBetween(bearing(pp.from, e.pos), pp.bearing) <= pr.halfAngleDeg;
  let depthM = pp.reachM;
  let screened = false;
  // 敵の警戒の幕:行く道筋(出した地点から探る深さまでの線)の近くにいる敵の、いちばん手前で引き返す
  const sc = pr.screen;
  if (sc) {
    const dir = { x: Math.sin((pp.bearing * Math.PI) / 180), y: Math.cos((pp.bearing * Math.PI) / 180) };
    let first = Infinity;
    for (const e of units) {
      if (e.side === pp.side || e.strength <= 0 || ctx.toes.toes[e.toe]?.air) continue;
      const along = (e.pos.x - pp.from.x) * dir.x + (e.pos.y - pp.from.y) * dir.y;
      if (along <= 0 || along > pp.reachM) continue;
      const off = Math.abs((e.pos.x - pp.from.x) * dir.y - (e.pos.y - pp.from.y) * dir.x);
      if (off <= sc.radiusM && along < first) first = along;
    }
    if (first < pp.reachM - sc.radiusM) {
      depthM = first + sc.radiusM;
      screened = true;
    }
  }
  const near = units.filter((e) => inFan(e, depthM));
  const failed = rng.next() < patrolFailChance(pp, dark, ctx);
  const sightings: PatrolSighting[] = [];
  const mis = pr.misreport;
  const branches = [...new Set(units.filter((e) => e.side !== pp.side).map((e) => e.branch))].sort();
  for (const e of failed ? [] : near) {
    const chance = Math.min(1, pr.detectChance * (ctx.rules.terrain[ctx.terrain.terrainAt(e.pos)]?.concealment ?? 1) * reconSignature(e, ctx.rules) * scoutish * visibility);
    if (rng.next() >= chance) continue;
    let pos = { ...e.pos };
    let branch = e.branch;
    if (mis) {
      // 位置のずれは遠いほど・夜ほど大きい
      const err = mis.positionErrorM * (distance(pp.from, e.pos) / 1000) * (dark ? mis.nightMultiplier : 1);
      const a = rng.next() * Math.PI * 2;
      const d = rng.next() * err;
      pos = clampToMap({ x: pos.x + Math.cos(a) * d, y: pos.y + Math.sin(a) * d }, ctx);
      if (rng.next() < mis.misidentifyChance * (dark ? mis.nightMultiplier : 1)) {
        const others = branches.filter((b) => b !== e.branch);
        if (others.length) branch = others[Math.floor(rng.next() * others.length)]!;
      }
    }
    sightings.push({ id: e.id, pos, branch, routed: e.routed, movedLastTurn: e.movedLastTurn });
  }
  // いない部隊の報告:何もない所に敵がいると報告する(物音・影・取り違え)
  if (mis && !failed && rng.next() < mis.falseReportChance * (dark ? mis.nightMultiplier : 1)) {
    const a = ((pp.bearing + (rng.next() * 2 - 1) * pr.halfAngleDeg) * Math.PI) / 180;
    const d = depthM * (0.4 + 0.6 * rng.next());
    const pos = clampToMap({ x: pp.from.x + Math.sin(a) * d, y: pp.from.y + Math.cos(a) * d }, ctx);
    sightings.push({ id: `${PATROL_PHANTOM}${pp.side}:${pp.unitId}:${Math.round(t)}`, pos, branch: branches[Math.floor(rng.next() * branches.length)] ?? "infantry", routed: false, movedLastTurn: rng.next() < 0.3 });
  }
  let caught = false;
  const catchChance = screened && sc ? sc.caughtChance : pr.caughtChance;
  if (near.length > 0 && rng.next() < catchChance) {
    caught = true;
    if (src && src.strength > 0) {
      src.strength = Math.max(0, src.strength - pr.caughtStrengthLoss);
      src.morale = Math.max(0, src.morale - pr.caughtMoraleLoss);
      for (const side of [...new Set(near.map((e) => e.side))].sort()) recordSighting(intel, side, src, t);
    }
  }
  return { observedAt: t, sightings, failed, caught, screened, depthM };
}

/** 斥候の報告を陣営の情報へ(地上から今もっと新しく見ていれば、そちらを残す) */
export function deliverPatrol(pp: PendingPatrol, intel: IntelState): void {
  const r = pp.result;
  if (!r) return;
  for (const s of r.sightings) {
    const e = intel[pp.side]?.entries[s.id];
    if (e && e.lastSeenTime >= r.observedAt) continue;
    recordSighting(intel, pp.side, s as unknown as Unit, r.observedAt);
  }
}

/** 斥候のいない部隊の報告を、時間が経つか自陣営の部隊がその位置まで来れば消す */
export function clearPatrolPhantoms(intel: IntelState, units: readonly Unit[], t: number, ctx: SimContext): void {
  const mis = ctx.rules.patrol.misreport;
  if (!mis) return;
  for (const [side, si] of Object.entries(intel)) {
    const own = units.filter((u) => u.side === side && u.strength > 0);
    for (const [id, e] of Object.entries(si.entries)) {
      if (!id.startsWith(PATROL_PHANTOM)) continue;
      if (t - e.lastSeenTime > mis.phantomMinutes * 60 || own.some((u) => distance(u.pos, e.lastSeenPos) <= mis.phantomClearM)) delete si.entries[id];
    }
  }
}

function clampToMap(p: Vec2, ctx: SimContext): Vec2 {
  return { x: Math.min(ctx.terrain.widthM - 1, Math.max(0, p.x)), y: Math.min(ctx.terrain.heightM - 1, Math.max(0, p.y)) };
}
