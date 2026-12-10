import type { SimContext } from "./context.js";
import type { Unit } from "./unit.js";

/**
 * 部隊の特技(ユーザー判断 2026-12):海兵・陸戦隊は水ぎわに、山岳部隊は山地に強い。
 * 編制表の specialties に書いた名前を、ルールパックの specialties の効き目に引く
 */
function specialtiesOf(u: Unit, ctx: SimContext) {
  const names = ctx.toes.toes[u.toe]?.specialties;
  if (!names?.length) return [];
  return names.map((n) => ctx.rules.specialties?.[n]).filter((x) => x !== undefined);
}

/** 今いる地形での速さの倍率 */
export function specialtySpeedMultiplier(u: Unit, terrainId: string, ctx: SimContext): number {
  let k = 1;
  for (const s of specialtiesOf(u, ctx)) k *= s.terrainSpeedMultiplier[terrainId] ?? 1;
  return k;
}

/** 今いる地形を動いたときの疲れの倍率(地形そのものの倍率 × 特技の倍率) */
export function terrainFatigueMultiplier(u: Unit, ctx: SimContext): number {
  const id = ctx.terrain.terrainAt(u.pos);
  let k = ctx.rules.terrain[id]?.moveFatigueMultiplier ?? 1;
  for (const s of specialtiesOf(u, ctx)) k *= s.terrainFatigueMultiplier[id] ?? 1;
  return k;
}

/** 上陸の混乱の倍率 */
export function landingShockMultiplier(u: Unit, ctx: SimContext): number {
  let k = 1;
  for (const s of specialtiesOf(u, ctx)) k *= s.landingShockMultiplier;
  return k;
}

/** 徒歩では入れず、揚陸能力のある部隊だけが渡れる水(海・大河・干潟) */
export function isLandingWater(terrainId: string, ctx: SimContext): boolean {
  const t = ctx.rules.terrain[terrainId];
  return !!t && t.speedMultiplier === 0 && (t.amphibiousSpeedMultiplier ?? 0) > 0;
}
