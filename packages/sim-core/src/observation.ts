import { isAirGroup } from "./air-groups.js";
import { commsDelayMinutes } from "./comms.js";
import type { SimContext } from "./context.js";
import { detectionLevel } from "./detection.js";
import { distance, type Vec2 } from "./geometry.js";
import type { FireMission } from "./hq.js";
import { isNaval } from "./naval.js";
import type { Rng } from "./rng.js";
import type { SideView } from "./fog.js";
import type { Unit } from "./unit.js";

/**
 * 弾着観測(docs/research/observed-fire.md、ルールパックの combat.observation)。
 * このターンに撃つ砲撃を、標定した地点・観測射撃・地図射撃(観測なし)に分け、
 * 着弾の中心(aim)・試射の終わり(effectFromMinute)・効き目の倍率を決める。
 */
export type FireObservation = "registered" | "ground" | "air" | "unobserved";

/** 陣営ごとの標定した地点(新しいものが後ろ) */
export type Registrations = Record<string, Vec2[]>;

export function prepareFireMissions(
  missions: readonly FireMission[],
  units: readonly Unit[],
  registrations: Registrations,
  /** 観測機が飛べるか(昼で、飛べる天候) */
  airFlyable: boolean,
  ctx: SimContext,
  rng: Rng,
): FireMission[] {
  const obs = ctx.rules.combat.observation;
  if (!obs) return [...missions];
  const radius = ctx.rules.combat.indirectImpactRadiusM;
  const airSides = new Set(ctx.scenario.airObservers ?? []);
  return missions.map((m) => {
    const from = m.fromMinute ?? 0;
    const registered = (registrations[m.side] ?? []).some((p) => distance(p, m.target) <= obs.registrationRadiusM);
    if (registered) return { ...m, observation: "registered" as const, aim: { ...m.target }, effectFromMinute: from };
    // 陸の観測者:着弾範囲の内の敵を見ている味方の部隊。いちばん試射の速い兵科を使う
    const enemies = units.filter((e) => e.side !== m.side && e.strength > 0 && !isAirGroup(e, ctx) && distance(e.pos, m.target) <= radius);
    // 試射にかかる分(兵科の試射の速さ)に、連絡の遅れ(仮実装の comms:無線のない部隊が電話線から離れていれば伝令の分)を足し、いちばん早い観測者を使う
    let best: number | null = null;
    for (const o of units) {
      if (o.side !== m.side || o.strength <= 0 || isAirGroup(o, ctx) || isNaval(o, ctx)) continue;
      if (!enemies.some((e) => detectionLevel(o, e, ctx) > 0)) continue;
      const k = ctx.branches.branches[o.branch]?.fireObserverMultiplier ?? 1;
      const minutes = obs.adjustMinutes * k + commsDelayMinutes(o, units, ctx);
      if (best === null || minutes < best) best = minutes;
    }
    const air = best === null && airFlyable && airSides.has(m.side) ? obs.adjustMinutes * obs.airAdjustMultiplier : null;
    const minutes = best ?? air;
    if (minutes !== null) {
      return { ...m, observation: best !== null ? ("ground" as const) : ("air" as const), aim: { ...m.target }, effectFromMinute: from + minutes };
    }
    // 地図射撃:着弾の中心がずれる(向きは一様、距離はレイリー分布)
    if (obs.unobservedScatterM <= 0) return { ...m, observation: "unobserved" as const, aim: { ...m.target }, effectFromMinute: from };
    const angle = rng.next() * 2 * Math.PI;
    const r = obs.unobservedScatterM * Math.sqrt(-2 * Math.log(1 - rng.next() * 0.999999));
    return { ...m, observation: "unobserved" as const, aim: { x: m.target.x + Math.cos(angle) * r, y: m.target.y + Math.sin(angle) * r }, effectFromMinute: from };
  });
}

/** 要請する前の見込みに使う決まりの要約(試合の情報で画面へ渡す) */
export interface FireObservationRules {
  registrationRadiusM: number;
  impactRadiusM: number;
  /** この陣営に観測機があるか(シナリオの rules.airObservers) */
  airObserver: boolean;
  /** 航空機が飛べる天候 */
  airWeathers: string[];
}

export function fireObservationRules(side: string, ctx: SimContext): FireObservationRules | null {
  const obs = ctx.rules.combat.observation;
  if (!obs) return null;
  return {
    registrationRadiusM: obs.registrationRadiusM,
    impactRadiusM: ctx.rules.combat.indirectImpactRadiusM,
    airObserver: (ctx.scenario.airObservers ?? []).includes(side),
    airWeathers: Object.entries(ctx.rules.weather.types).filter(([, w]) => w.airAllowed).map(([k]) => k),
  };
}

/**
 * 要請する前の見込み:この地点への砲撃が、標定した地点・観測射撃・観測機・地図射撃のどれになりそうか。
 * 霧の内側(自陣営の見えている敵と標定した地点)だけで見積もる。実際の分け方はターンの始めに prepareFireMissions が決める
 */
export function previewFireObservation(
  view: Pick<SideView, "contacts" | "registrations" | "phase" | "dark" | "weather">,
  target: Vec2,
  r: FireObservationRules,
): FireObservation {
  if ((view.registrations ?? []).some((p) => distance(p, target) <= r.registrationRadiusM)) return "registered";
  if (view.contacts.some((c) => c.currentLevel > 0 && !c.destroyed && distance(c.pos, target) <= r.impactRadiusM)) return "ground";
  const flyable = view.phase === "day" && !view.dark && r.airWeathers.includes(view.weather);
  if (flyable && r.airObserver) return "air";
  return "unobserved";
}

/**
 * 要請する前の見込み:観測射撃になるとき、修正が連絡(伝令)で何分遅れそうか。
 * 見えている敵を見つけた部隊は霧の内では分からないので、目標にいちばん近い自軍の陸の部隊の遅れで見積もる(連絡の決まりがなければ null)
 */
export function previewCommsDelay(view: Pick<SideView, "own" | "support">, target: Vec2): { unitId: string; delayMin: number } | null {
  let best: { unitId: string; d: number; delayMin: number } | null = null;
  for (const u of view.own) {
    const c = view.support?.[u.id]?.comms;
    if (!c || u.strength <= 0) continue;
    const d = distance(u.pos, target);
    if (!best || d < best.d) best = { unitId: u.id, d, delayMin: c.delayMin };
  }
  return best ? { unitId: best.unitId, delayMin: best.delayMin } : null;
}

/** 観測して撃った地点を標定した地点に加える(近くに前からあれば置き換える) */
export function registerFired(registrations: Registrations, fired: readonly FireMission[], ctx: SimContext): Registrations {
  const obs = ctx.rules.combat.observation;
  if (!obs) return registrations;
  const out: Registrations = structuredClone(registrations);
  for (const m of fired) {
    if (m.observation !== "ground" && m.observation !== "air") continue;
    const list = (out[m.side] ?? []).filter((p) => distance(p, m.target) > obs.registrationRadiusM);
    list.push({ x: Math.round(m.target.x), y: Math.round(m.target.y) });
    out[m.side] = list.slice(-obs.registrationMax);
  }
  return out;
}

/**
 * この小ステップの、観測による効き目の倍率と、撃ち始めの効き(openingFire)の上乗せに掛ける割合。
 * 試射の間は効き目も砲弾の消費も adjustEffect 倍
 */
export function observationFactors(m: FireMission, elapsedMinutes: number, ctx: SimContext): { effect: number; ammo: number; openingShare: number; adjusting: boolean } {
  const obs = ctx.rules.combat.observation;
  if (!obs || !m.observation) return { effect: 1, ammo: 1, openingShare: 1, adjusting: false };
  if (m.observation === "unobserved") return { effect: obs.unobservedEffect, ammo: 1, openingShare: 1, adjusting: false };
  if (m.observation === "registered") return { effect: 1, ammo: 1, openingShare: 1, adjusting: false };
  const adjusting = elapsedMinutes < (m.effectFromMinute ?? 0);
  return adjusting
    ? { effect: obs.adjustEffect, ammo: obs.adjustEffect, openingShare: 0, adjusting: true }
    : { effect: 1, ammo: 1, openingShare: obs.adjustedOpeningShare, adjusting: false };
}

export const OBSERVATION_LABELS: Record<FireObservation, string> = {
  registered: "標定した地点",
  ground: "観測射撃",
  air: "観測機の弾着観測",
  unobserved: "地図射撃(観測なし)",
};
