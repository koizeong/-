/**
 * 防空の半径・庇護と、高射砲の対地戦闘(ユーザー判断 2026-12、docs/research/anti-aircraft.md)。
 * 決まりはルールパックの antiAir(省略は前の決まり=部隊の対空の力が呼び出し側の半径の内で全部効き、高射砲は地上を満の火力で撃つ)
 */
import { distance, type Vec2 } from "./geometry.js";
import type { SimContext } from "./context.js";
import type { Unit } from "./unit.js";
import type { Weapon } from "./weapon.js";

/** 武器の対空の届く半径(m)。ルールパックの antiAir がなければ fallbackM */
export function antiAirRadiusOf(w: Weapon, ctx: SimContext, fallbackM: number): number {
  const r = ctx.rules.antiAir;
  if (!r) return fallbackM;
  if (w.antiAirRadiusM !== undefined) return w.antiAirRadiusM;
  return r.radiusClasses.find((c) => w.antiAir >= c.minPerGun)?.radiusM ?? fallbackM;
}

/** 部隊の対空の届く最大の半径(m)。1門あたりの対空の力が minPerGun 以上の武器だけ(歩兵の機関銃を外すとき)。なければ0 */
export function antiAirReachOf(u: Pick<Unit, "toe">, ctx: SimContext, fallbackM: number, minPerGun = 0): number {
  const toe = ctx.toes.toes[u.toe];
  if (!toe) return 0;
  let m = 0;
  for (const e of toe.elements)
    for (const ref of e.weapons) {
      const w = ctx.weapons.weapons[ref.weapon];
      if (w && w.antiAir > 0 && w.antiAir >= minPerGun) m = Math.max(m, antiAirRadiusOf(w, ctx, fallbackM));
    }
  return m;
}

/** 機の飛ぶ高さ(編制表の air.altitude。省略は medium) */
export type FlightAltitude = "low" | "medium" | "high";

/** 武器の狙える高さの帯と機の飛ぶ高さの組の倍率(ルールパックの antiAir.altitude。書かなければ1) */
export function altitudeMultiplier(w: Weapon, alt: FlightAltitude, ctx: SimContext): number {
  const row = ctx.rules.antiAir?.altitude?.[w.antiAirAltitude ?? "both"];
  return row?.[alt] ?? 1;
}

/** 構えによる対空の倍率(近くの敵を地上で撃っている高射砲は落ちる) */
function roleMultiplier(u: Unit, ctx: SimContext): number {
  return u.aaRole === "ground" ? (ctx.rules.antiAir?.groundFire?.engagedAntiAirMultiplier ?? 1) : 1;
}

/**
 * 部隊 u が地点 at に届かせる対空の力(武器ごとに届く半径の内の分だけ × 戦力 × 構え)。
 * ルールパックの antiAir がなければ、fallbackM の内なら部隊の対空の力の全部(前の決まり)
 */
export function antiAirAt(u: Unit, at: Vec2, ctx: SimContext, fallbackM: number, alt: FlightAltitude = "medium"): number {
  const toe = ctx.toes.toes[u.toe];
  if (!toe) return 0;
  const d = distance(u.pos, at);
  let s = 0;
  for (const e of toe.elements)
    for (const ref of e.weapons) {
      const w = ctx.weapons.weapons[ref.weapon];
      if (!w || w.antiAir <= 0) continue;
      if (d <= antiAirRadiusOf(w, ctx, fallbackM)) s += e.count * ref.count * w.antiAir * altitudeMultiplier(w, alt, ctx);
    }
  return s * u.strength * roleMultiplier(u, ctx);
}

/**
 * 庇護:航空司令部の攻撃で、目標の部隊が受ける損害の倍率。目標の陣営の対空の届く範囲の内にいるほど下がる
 * (1 − maxReduction × (1 − e^(−F/saturation)))。ルールパックの antiAir.cover がなければ1
 */
export function airCoverMultiplier(target: Unit, units: readonly Unit[], ctx: SimContext, fallbackM: number): number {
  const c = ctx.rules.antiAir?.cover;
  if (!c) return 1;
  let f = 0;
  for (const u of units) if (u.side === target.side && u.strength > 0 && !ctx.toes.toes[u.toe]?.air) f += antiAirAt(u, target.pos, ctx, fallbackM);
  return 1 - c.maxReduction * (1 - Math.exp(-f / c.saturation));
}

/** 陣営が飛べる航空戦力を持つか(航空司令部・前の rules.air・盤上の航空隊) */
export function sideHasAir(side: string, units: readonly Unit[], ctx: SimContext): boolean {
  if (ctx.scenario.airForces.some((f) => f.side === side)) return true;
  const a = ctx.scenario.air[side];
  if (a && (a.strike || Object.keys(a).length > 0)) return true;
  return units.some((u) => u.side === side && u.strength > 0 && !!ctx.toes.toes[u.toe]?.air);
}

/** 高射砲か(ルールパックの antiAir.groundFire の兵科) */
export function isGroundFireLimited(u: Unit, ctx: SimContext): boolean {
  const g = ctx.rules.antiAir?.groundFire;
  return !!g && g.branches.includes(u.branch);
}

/**
 * 高射砲の構えを決める(小ステップごと)。敵の陸の部隊が fullWithinM の内にいれば ground、
 * 相手の陣営のどれも飛べる航空戦力を持たなければ free、ほかは air
 */
export function updateAntiAirRoles(units: Unit[], ctx: SimContext): void {
  const g = ctx.rules.antiAir?.groundFire;
  if (!g) return;
  const airBySide = new Map<string, boolean>();
  const enemyHasAir = (side: string) => {
    if (!airBySide.has(side)) {
      const enemies = new Set(units.filter((u) => u.side !== side).map((u) => u.side));
      airBySide.set(side, [...enemies].some((s) => sideHasAir(s, units, ctx)));
    }
    return airBySide.get(side)!;
  };
  for (const u of units) {
    if (!g.branches.includes(u.branch) || u.strength <= 0) continue;
    const close = units.some((x) => x.side !== u.side && x.strength > 0 && !ctx.toes.toes[x.toe]?.air && !ctx.toes.toes[x.toe]?.ship && distance(x.pos, u.pos) <= g.fullWithinM);
    u.aaRole = close ? "ground" : enemyHasAir(u.side) ? "air" : "free";
  }
}

/** 高射砲の地上への火力の倍率(防空を主に配置している間) */
export function antiAirGroundFireMultiplier(u: Unit, ctx: SimContext): number {
  const g = ctx.rules.antiAir?.groundFire;
  if (!g || !g.branches.includes(u.branch)) return 1;
  return u.aaRole === "air" ? g.multiplier : 1;
}
