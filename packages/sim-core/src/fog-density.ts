import type { SimContext } from "./context.js";
import type { IntelState } from "./intel.js";
import type { Unit } from "./unit.js";

/** 今の戦闘の霧の濃度の設定 */
export function fogLevel(ctx: SimContext) {
  const fog = ctx.rules.fog;
  return fog.levels[ctx.fogDensity ?? fog.default]!;
}

/**
 * 古くなったゴースト(見失った敵)を忘れる(intel を書き換える)。今見えている敵は忘れない。
 * 忘れると、その敵について分かっていた兵種などの情報も消える。
 * 動かない施設(編制表の fixedSite。飛行場・電探の局など)は場所が変わらないので忘れない(BOB3。夜を越えても爆撃の目標にできる)。
 */
export function forgetStaleGhosts(intel: IntelState, now: number, ctx: SimContext, units: readonly Unit[] = []): void {
  const hours = fogLevel(ctx).ghostHours;
  if (hours === null) return;
  const fixed = new Set(units.filter((u) => u.strength > 0 && ctx.toes.toes[u.toe]?.fixedSite).map((u) => u.id));
  for (const si of Object.values(intel)) {
    for (const [id, e] of Object.entries(si.entries)) {
      if (fixed.has(id)) continue;
      if (e.currentLevel === 0 && now - e.lastSeenTime > hours * 3600) delete si.entries[id];
    }
  }
}
