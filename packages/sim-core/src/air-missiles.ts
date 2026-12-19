import { aircraftNow, aircraftOf, altitudeBand, altitudeOf, isAirborne, isAirGroup } from "./air-groups.js";
import type { SimContext } from "./context.js";
import { detectionLevel, inAirSearchArc } from "./detection.js";
import { distance, type Vec2 } from "./geometry.js";
import type { Rng } from "./rng.js";
import type { Unit } from "./unit.js";
import type { Weapon } from "./weapon.js";

/**
 * 空対空の誘導弾(BVR2。docs/research/bvr.md の3)。決まりはルールパックの airGroups.aam、武器の aam、交戦規則はシナリオの airRoe。
 *
 * 1. 識別:敵の航空隊は、目で確かめる距離(vidRangeM)の内か、早期警戒機・地上・艦の対空捜索電探で捉え続けて識別の見込みに当たると「敵」と分かる(陣営ごと)
 * 2. 撃つ:飛んでいる航空隊は、交戦規則が許し、自分の電探(赤外線は目でも)で捉えた敵の隊が射程の内なら撃つ。当たる見込みは撃った距離で決まる
 * 3. 着く:飛ぶ時間の後に着く。セミアクティブは撃った隊が電探で照らし続けていなければ外れる。当たった1発は1機を落とす
 *
 * 飛んでいる誘導弾は状態の aams に持つ(相手には見えない。撃った・当たった・外れたの出来事だけ)
 *
 * 地上の地対空誘導弾の陣地(BVR3):武器に aam を持つ地上の部隊も同じ仕組みで撃つ(通り過ぎる機も撃つ防空帯)。
 * 目標を捉えるのは自分の対空の捜索電探(編制表の airSearchRadarM。低く飛ぶ機は lowAltitudeRadarShare 倍、airSearchLookDown なら見下ろせる)、
 * 1度に撃つのは airGroups.aam.samSalvo 発。低い所だけの武器(antiAirAltitude low)は高く飛ぶ機を、高い所だけの武器(high)は低く飛ぶ機を撃たない
 */
export interface AamSalvo {
  id: string;
  side: string;
  launchedBy: string;
  targetId: string;
  weapon: string;
  guidance: NonNullable<Weapon["aam"]>["guidance"];
  count: number;
  /** 1発の当たる見込み(撃ったときに決まる) */
  pk: number;
  from: Vec2;
  arriveAt: number;
}

export interface AamOutcome {
  hits: { salvo: AamSalvo; hits: number }[];
  /** 外れた(当たらなかった・照射が切れた・目標がもう飛んでいない) */
  missed: { salvo: AamSalvo; reason: "miss" | "guidance" | "gone" }[];
}

export type AirRoe = "vid" | "bvr" | "free";

export function aamOf(w: Weapon | undefined, ctx: Pick<SimContext, "rules">): NonNullable<Weapon["aam"]> | undefined {
  return ctx.rules.airGroups?.aam && w?.aam ? w.aam : undefined;
}

/** 隊に残っている空対空の誘導弾(武器ごと。編制表の数 × 戦力 − この出撃で撃った数) */
export function aamsLeft(u: Unit, ctx: Pick<SimContext, "toes" | "weapons" | "rules">): { weapon: string; aam: NonNullable<Weapon["aam"]>; left: number }[] {
  const out: { weapon: string; aam: NonNullable<Weapon["aam"]>; left: number }[] = [];
  for (const e of ctx.toes.toes[u.toe]?.elements ?? []) {
    for (const ref of e.weapons) {
      const aam = aamOf(ctx.weapons.weapons[ref.weapon], ctx);
      if (!aam) continue;
      const left = Math.round(e.count * ref.count * u.strength) - (firing(u)?.aamFired?.[ref.weapon] ?? 0);
      if (left > 0) out.push({ weapon: ref.weapon, aam, left });
    }
  }
  return out;
}

export function roeOf(side: string, ctx: Pick<SimContext, "scenario">): AirRoe {
  return ctx.scenario.airRoe?.[side] ?? "bvr";
}

/** 撃った数を持つ所(航空隊は air、地上の陣地は sam) */
function firing(u: Unit): { aamFired?: Record<string, number>; aamReadyAt?: number } | undefined {
  return u.air ?? u.sam;
}

/** 地上の地対空誘導弾の陣地(航空隊でない、誘導弾を持つ部隊) */
function isSamSite(u: Unit, ctx: Pick<SimContext, "toes">): boolean {
  return !ctx.toes.toes[u.toe]?.air;
}

/** 機上の電探(地上の陣地は対空の捜索電探)で目標を捉えられる距離(見上げ・見下ろし。電探がなければ0) */
export function onboardRadarM(shooter: Unit, target: Unit, ctx: Pick<SimContext, "toes" | "rules">): number {
  const toe = ctx.toes.toes[shooter.toe];
  if (toe && !toe.air) {
    const m = inAirSearchArc(shooter, target, ctx) ? (toe.airSearchRadarM ?? 0) : 0;
    const low = ctx.toes.toes[target.toe]?.air?.altitude === "low" && !toe.airSearchLookDown;
    return (low ? m * (ctx.rules.airGroups?.lowAltitudeRadarShare ?? 0.15) : m) * altitudeBand(target, "radarMultiplier", ctx) * (target.air?.jam ?? 1);
  }
  const radar = toe?.air?.radar;
  if (!radar) return 0;
  // 味方の電子妨害の機に守られている目標は、捉えられる距離が縮む(AIR3)
  return (altitudeOf(target, ctx) === "low" ? radar.lookDownM : radar.lookUpM) * altitudeBand(target, "radarMultiplier", ctx) * (target.air?.jam ?? 1);
}

const airborneGroups = (units: readonly Unit[], ctx: SimContext) => units.filter((u) => u.strength > 0 && isAirGroup(u, ctx) && isAirborne(u));

/**
 * 識別(ステップごと):目で確かめる距離の内に陣営の部隊がいれば識別、対空捜索電探を持つ部隊が捉えていれば1分ごとの見込みで識別。
 * 陣営の誰も捉えていなければ識別を失う
 */
export function updateAirIdentification(units: readonly Unit[], dtSec: number, ctx: SimContext, rng: Rng): void {
  const r = ctx.rules.airGroups?.aam;
  if (!r) return;
  const flying = airborneGroups(units, ctx);
  if (flying.length === 0) return;
  const alive = units.filter((u) => u.strength > 0);
  const sides = [...new Set(alive.map((u) => u.side))].sort();
  const chance = 1 - Math.pow(1 - r.identifyChancePerMin, dtSec / 60);
  for (const tg of flying.sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const a = tg.air!;
    const ids = new Set(a.idBy ?? []);
    for (const side of sides) {
      if (side === tg.side) continue;
      const own = alive.filter((o) => o.side === side);
      if (own.some((o) => distance(o.pos, tg.pos) <= r.vidRangeM && (isAirborne(o) || !isAirGroup(o, ctx)))) {
        ids.add(side);
        continue;
      }
      const tracked = own.some((o) => !!ctx.toes.toes[o.toe]?.airSearchRadarM && (!isAirGroup(o, ctx) || isAirborne(o)) && detectionLevel(o, tg, ctx) > 0);
      if (!tracked) {
        // 自分の電探で追っている隊がいれば、それまでの識別は残す
        if (!own.some((o) => isAirborne(o) && onboardRadarM(o, tg, ctx) >= distance(o.pos, tg.pos))) ids.delete(side);
        continue;
      }
      if (!ids.has(side) && rng.next() < chance) ids.add(side);
    }
    if (ids.size) a.idBy = [...ids].sort();
    else delete a.idBy;
  }
}

/** 撃ってよいか(交戦規則) */
function roeAllows(shooter: Unit, target: Unit, d: number, ctx: SimContext): boolean {
  const roe = roeOf(shooter.side, ctx);
  const vid = ctx.rules.airGroups!.aam!.vidRangeM;
  if (d <= vid) return true;
  if (roe === "vid") return false;
  if (roe === "free") return true;
  return !!target.air?.idBy?.includes(shooter.side);
}

/** 1発の当たる見込み(撃った距離・練度・回避・電波妨害) */
export function aamPk(shooter: Unit, target: Unit, aam: NonNullable<Weapon["aam"]>, d: number, ctx: SimContext): number {
  const r = ctx.rules.airGroups!.aam!;
  const range = Math.max(0, 1 - r.rangeFalloff * Math.pow(Math.min(1, d / aam.rangeM), 2));
  const training = r.training[shooter.training ?? "standard"] ?? 1;
  const evade = r.evade[aam.guidance] ?? 1;
  const ecm = aam.guidance === "ir" ? 1 : (ctx.toes.toes[target.toe]?.air?.ecm ?? 1) * (target.air?.jam ?? 1);
  return Math.max(0, Math.min(1, aam.pk * aam.reliability * range * training * evade * ecm));
}

/** 撃てる隊は撃つ。inFlight は飛んでいる誘導弾(同じ目標へ飛んでいる数を数え、目標の機数の inFlightPerAircraft 倍までにする) */
export function launchAams(units: readonly Unit[], inFlight: readonly AamSalvo[], t: number, ctx: SimContext): { salvos: AamSalvo[] } {
  const r = ctx.rules.airGroups?.aam;
  const salvos: AamSalvo[] = [];
  if (!r) return { salvos };
  const flying = airborneGroups(units, ctx).sort((a, b) => (a.id < b.id ? -1 : 1));
  const sites = units.filter((u) => u.strength > 0 && !u.routed && isSamSite(u, ctx)).sort((a, b) => (a.id < b.id ? -1 : 1));
  // SEAD に撃たれて電探を止めている陣地は撃てない(AIR3)
  const shooters = [...flying, ...sites].filter((u) => aamsLeft(u, ctx).length > 0 && t >= (firing(u)?.aamReadyAt ?? 0) && t >= (u.sam?.suppressedUntil ?? 0));
  if (shooters.length === 0) return { salvos };
  const onTarget = new Map<string, number>();
  for (const s of inFlight) onTarget.set(s.targetId, (onTarget.get(s.targetId) ?? 0) + s.count);
  for (const a of shooters) {
    let best: { target: Unit; weapon: string; aam: NonNullable<Weapon["aam"]>; left: number; d: number } | undefined;
    for (const e of flying) {
      if (e.side === a.side) continue;
      const d = distance(a.pos, e.pos);
      if ((onTarget.get(e.id) ?? 0) >= aircraftNow(e, ctx) * r.inFlightPerAircraft) continue;
      if (!roeAllows(a, e, d, ctx)) continue;
      const radar = onboardRadarM(a, e, ctx);
      const alt = altitudeOf(e, ctx);
      for (const w of aamsLeft(a, ctx)) {
        // 高さの帯(武器の antiAirAltitude):低い所だけの武器は高く飛ぶ機を、高い所だけの武器は低く飛ぶ機を撃たない
        const band = ctx.weapons.weapons[w.weapon]?.antiAirAltitude;
        if ((alt === "high" && band === "low") || (alt === "low" && band === "high")) continue;
        // 電波誘導は自分の電探で捉えていること、赤外線は電探か目で見えること
        const seen = w.aam.guidance === "ir" ? Math.max(radar, r.vidRangeM) : radar;
        if (d > seen || d > w.aam.rangeM * r.launchRangeShare || d < w.aam.minRangeM) continue;
        // 近い敵を先に、同じなら射程の長い誘導弾から
        if (!best || d < best.d - 1 || (Math.abs(d - best.d) <= 1 && w.aam.rangeM > best.aam.rangeM)) best = { target: e, weapon: w.weapon, aam: w.aam, left: w.left, d };
      }
    }
    if (!best) continue;
    const site = isSamSite(a, ctx);
    const salvo = site ? r.samSalvo : Math.max(1, aircraftNow(a, ctx)) * r.salvoPerAircraft;
    const count = Math.min(best.left, salvo, Math.floor(aircraftNow(best.target, ctx) * r.inFlightPerAircraft) - (onTarget.get(best.target.id) ?? 0));
    if (count <= 0) continue;
    const air = site ? (a.sam ??= {}) : a.air!;
    air.aamFired = { ...(air.aamFired ?? {}), [best.weapon]: (air.aamFired?.[best.weapon] ?? 0) + count };
    air.aamReadyAt = t + r.relaunchMinutes * 60;
    onTarget.set(best.target.id, (onTarget.get(best.target.id) ?? 0) + count);
    salvos.push({
      id: `${a.id}@${t}:${best.weapon}`,
      side: a.side,
      launchedBy: a.id,
      targetId: best.target.id,
      weapon: best.weapon,
      guidance: best.aam.guidance,
      count,
      pk: aamPk(a, best.target, best.aam, best.d, ctx),
      from: { ...a.pos },
      arriveAt: t + best.d / best.aam.speedMps,
    });
  }
  return { salvos };
}

/**
 * SEAD(AIR3):このステップに誘導弾を撃った敵の地対空の陣地に、SEAD の任務の隊(区域の哨戒)が rangeM の内にいれば、
 * 対電波放射源の誘導弾で撃ち返す。陣地は suppressMinutes の間電探を止め、hitChance で戦力を damage 失う(隊ごとに1度ずつ)
 */
export function seadResponse(salvos: readonly AamSalvo[], units: readonly Unit[], t: number, ctx: SimContext, rng: Rng): { siteId: string; by: string; hit: boolean; damage: number }[] {
  const r = ctx.rules.airGroups?.sead;
  const out: { siteId: string; by: string; hit: boolean; damage: number }[] = [];
  if (!r) return out;
  const byId = new Map(units.map((u) => [u.id, u]));
  const done = new Set<string>();
  for (const sv of salvos) {
    const site = byId.get(sv.launchedBy);
    if (!site || done.has(site.id) || !isSamSite(site, ctx) || site.strength <= 0) continue;
    done.add(site.id);
    const hunters = units
      .filter((h) => h.side !== site.side && h.strength > 0 && h.air?.sead && isAirborne(h) && distance(h.pos, site.pos) <= r.rangeM)
      .sort((a, b) => distance(a.pos, site.pos) - distance(b.pos, site.pos) || (a.id < b.id ? -1 : 1));
    for (const h of hunters) {
      (site.sam ??= {}).suppressedUntil = Math.max(site.sam.suppressedUntil ?? 0, t + r.suppressMinutes * 60);
      const hit = rng.next() < r.hitChance;
      out.push({ siteId: site.id, by: h.id, hit, damage: hit ? r.damage : 0 });
    }
  }
  return out;
}

/** 着く時刻の来た誘導弾を解く(salvos から取り除く) */
export function resolveAams(salvos: AamSalvo[], units: readonly Unit[], t: number, ctx: SimContext, rng: Rng): AamOutcome {
  const out: AamOutcome = { hits: [], missed: [] };
  const byId = new Map(units.map((u) => [u.id, u]));
  const left: AamSalvo[] = [];
  const downed = new Map<string, number>();
  for (const s of salvos) {
    if (s.arriveAt > t) {
      left.push(s);
      continue;
    }
    const tg = byId.get(s.targetId);
    if (!tg || tg.strength <= 0 || !isAirborne(tg)) {
      out.missed.push({ salvo: s, reason: "gone" });
      continue;
    }
    if (s.guidance === "semiActive") {
      const sh = byId.get(s.launchedBy);
      if (!sh || sh.strength <= 0 || (!isAirborne(sh) && !isSamSite(sh, ctx)) || distance(sh.pos, tg.pos) > onboardRadarM(sh, tg, ctx)) {
        out.missed.push({ salvo: s, reason: "guidance" });
        continue;
      }
    }
    const room = aircraftNow(tg, ctx) - (downed.get(tg.id) ?? 0);
    let hits = 0;
    for (let i = 0; i < s.count && hits < room; i++) if (rng.next() < s.pk) hits++;
    if (hits > 0) {
      downed.set(tg.id, (downed.get(tg.id) ?? 0) + hits);
      out.hits.push({ salvo: s, hits });
    } else out.missed.push({ salvo: s, reason: "miss" });
  }
  salvos.splice(0, salvos.length, ...left);
  return out;
}

/** 当たった機数を、戦力の損害(1機 = 編制表の機数分の1)に直す */
export function aamDamage(target: Unit, hits: number, ctx: SimContext): number {
  const n = aircraftOf(ctx.toes.toes[target.toe]!);
  return n > 0 ? hits / n / ctx.rules.combat.gaugeWeights.strength : 0;
}
