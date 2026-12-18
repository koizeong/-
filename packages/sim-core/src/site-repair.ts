import type { SimContext } from "./context.js";
import type { Unit } from "./unit.js";

/**
 * 飛行場・電探の局の夜の直し(BOB2。docs/research/battle-of-britain-1940.md の5):夜間フェイズの終わりに、
 * 動かない施設(編制表の fixedSite)は戦力を airGroups.siteNightRepair だけ取り戻す(1まで)。戦力0の施設は戻らない。
 * 盤上の航空隊は、シナリオの airNightRepair(陣営ごとの割合)だけ取り戻す(傷んだ機の夜の修理と補充。全滅した隊は戻らない)。
 * 戻した部隊と戻した戦力を返す
 */
export function repairSitesAtNight(units: readonly Unit[], ctx: Pick<SimContext, "rules" | "toes"> & { scenario?: Pick<SimContext["scenario"], "airNightRepair"> }): { unitId: string; strength: number }[] {
  const repair = ctx.rules.airGroups?.siteNightRepair ?? 0;
  const air = ctx.scenario?.airNightRepair ?? {};
  const out: { unitId: string; strength: number }[] = [];
  for (const u of units) {
    if (u.strength <= 0 || u.strength >= 1) continue;
    const toe = ctx.toes.toes[u.toe];
    // 盤上の航空隊(地上にいるもの):シナリオの airNightRepair(陣営ごと。傷んだ機の修理と補充。BOB3)
    const add = toe?.fixedSite ? repair : toe?.air && u.air && !u.air.merged ? (air[u.side] ?? 0) : 0;
    if (add <= 0) continue;
    const before = u.strength;
    u.strength = Math.min(1, u.strength + add);
    out.push({ unitId: u.id, strength: u.strength - before });
  }
  return out;
}
