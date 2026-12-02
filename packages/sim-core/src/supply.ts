import { toeShellCapacityT } from "./toe.js";
import { openFireRangeM } from "./linear.js";
import type { SimContext } from "./context.js";
import { distance } from "./geometry.js";
import { effectiveStance, stanceOf } from "./stance.js";
import type { Unit } from "./unit.js";
import { weaponMaxRange } from "./weapon.js";

/** 移動の種別:燃料を使う編成は車両、使わない編成は徒歩、揚陸能力のある編成は揚陸(川・海も渡れる) */
export type Mobility = "foot" | "vehicle" | "amphibious" | "naval" | "air";

export function mobilityOf(u: Unit, ctx: SimContext): Mobility {
  if (ctx.toes.toes[u.toe]!.air) return "air";
  if (ctx.toes.toes[u.toe]!.naval) return "naval";
  if (ctx.toes.toes[u.toe]!.amphibious) return "amphibious";
  return usesFuel(u, ctx) ? "vehicle" : "foot";
}

/** 燃料を使う部隊か(徒歩なら false) */
export function usesFuel(u: Unit, ctx: SimContext): boolean {
  return ctx.toes.toes[u.toe]!.supply.fuelPerKmT > 0;
}

/** 移動1mあたりの燃料消費(トン) */
function fuelPerMeterT(u: Unit, ctx: SimContext): number {
  const perKm = ctx.toes.toes[u.toe]!.supply.fuelPerKmT;
  const mode = u.moveMode === "combat" ? ctx.rules.supply.combatMoveFuelMultiplier : 1;
  return (perKm / 1000) * mode;
}

/** 今の燃料で進める距離(m)。燃料を使わない部隊は無制限 */
export function fuelRangeM(u: Unit, ctx: SimContext): number {
  const rate = fuelPerMeterT(u, ctx);
  if (rate === 0) return Infinity;
  return (u.fuel * ctx.toes.toes[u.toe]!.supply.fuelCapacityT) / rate;
}

/** d メートル進んだ分の燃料を減らす */
export function consumeFuel(u: Unit, d: number, ctx: SimContext): void {
  const rate = fuelPerMeterT(u, ctx);
  if (rate === 0 || d <= 0) return;
  const cap = ctx.toes.toes[u.toe]!.supply.fuelCapacityT;
  u.fuel = Math.max(0, u.fuel - (d * rate) / cap);
}

/**
 * このステップに撃った分の弾薬を減らす。
 * 目標が射程内にある武器だけが撃つ(直接射撃のみ)。弾薬が切れていれば何もしない。
 */
export function consumeAmmo(a: Unit, targets: readonly Unit[], moved: boolean, ctx: SimContext): void {
  if (a.ammo <= 0 || targets.length === 0) return;
  const toe = ctx.toes.toes[a.toe]!;
  // 1隻ずつの艦は陸の携行備蓄の弾薬を使わない(主砲の弾は砲の群れの数で数える。naval.gunnery.ammo)
  if (toe.ship && ctx.rules.naval?.gunnery) return;
  const cap = toe.supply.ammoCapacityT;
  if (cap === 0) return;
  const nearest = Math.min(...targets.map((t) => distance(a.pos, t.pos)));
  let perMin = 0;
  for (const e of toe.elements) {
    for (const ref of e.weapons) {
      const w = ctx.weapons.weapons[ref.weapon]!;
      // 斉射の武器は、撃ち始める距離(combat.volley.openFireM)より遠ければ撃たない
      if (w.indirect || (w.volley && nearest > openFireRangeM(a, ctx)) || weaponMaxRange(w) < nearest) continue;
      perMin += e.count * ref.count * w.ammoPerMin;
    }
  }
  const { rules } = ctx;
  const used =
    perMin *
    (ctx.stepSeconds / 60) *
    stanceOf(a, rules).ammoConsumptionMultiplier *
    (moved ? rules.supply.combatMoveAmmoMultiplier : 1);
  a.ammo = Math.max(0, a.ammo - used / cap);
}

/** 砲弾の携行の量(トン)。ルールパックに supply.shells がない時代・間接射撃の武器のない部隊は0 */
export function indirectCapacityT(u: Unit, ctx: SimContext): number {
  return toeShellCapacityT(ctx.toes.toes[u.toe]!, ctx.weapons, ctx.rules.supply.shells);
}

/** 弾薬(直接射撃)と砲弾の足りない分の合計(トン)。投下・空輸の弾薬の量を分けるのに使う */
export function ammoNeedT(u: Unit, ctx: SimContext): number {
  return (1 - u.ammo) * ctx.toes.toes[u.toe]!.supply.ammoCapacityT + (1 - u.indirectAmmo) * indirectCapacityT(u, ctx);
}

/** 弾薬 t トンを、弾薬と砲弾の足りない分の割合で分けて積む */
export function addAmmoT(u: Unit, t: number, ctx: SimContext): void {
  const cap = ctx.toes.toes[u.toe]!.supply.ammoCapacityT;
  const shellCap = indirectCapacityT(u, ctx);
  const needA = (1 - u.ammo) * cap;
  const needS = (1 - u.indirectAmmo) * shellCap;
  const need = needA + needS;
  if (need <= 0 || t <= 0) return;
  const k = Math.min(1, t / need);
  if (cap > 0) u.ammo = Math.min(1, u.ammo + (needA * k) / cap);
  if (shellCap > 0) u.indirectAmmo = Math.min(1, u.indirectAmmo + (needS * k) / shellCap);
}

/** 携行備蓄が切れているか(弾薬、または燃料を使う部隊の燃料) */
export function isOutOfStock(u: Unit, ctx: SimContext): boolean {
  return u.ammo <= 0 || (usesFuel(u, ctx) && u.fuel <= 0);
}
