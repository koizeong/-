import { canBreakThrough, ZONE_EPSILON_M, zoneDistance, type HoldingZone } from "./breakthrough.js";
import type { SimContext } from "./context.js";
import type { Vec2 } from "./geometry.js";
import { terrainSpeed } from "./pathfinding.js";
import { mobilityOf } from "./supply.js";
import type { Unit } from "./unit.js";

/**
 * 包囲の判定:部隊から全方位(directions 方向)へ escapeDistanceM の脱出路を直線でたどり、
 * どの方向も「突破できない敵の阻止圏」「通れない地形(道路=橋・峠の上は通れる)」で止まるなら包囲。
 * マップの外へ出られる方向は脱出できるものとする。
 * 突破判定は阻止圏のものをそのまま使う(強い部隊は弱い包囲網を破れるので、包囲扱いにならない)
 */
export function isEncircled(u: Unit, zones: readonly HoldingZone[], ctx: SimContext): boolean {
  const e = ctx.rules.encirclement;
  for (let k = 0; k < e.directions; k++) {
    const rad = (2 * Math.PI * k) / e.directions;
    if (escapeRay(u, { x: Math.sin(rad), y: Math.cos(rad) }, zones, ctx) === null) return false;
  }
  return true;
}

/** 包囲の判定の1方向:逃げ道が開いていれば null、ふさがれていればその距離(m)とふさいだもの(画面に描く用) */
export interface EncircleRay {
  /** 向き(度)。x = sin・y = cos の向きにたどる */
  bearing: number;
  blockedAtM: number | null;
  by?: "enemy" | "terrain";
}

/** 全方向の逃げ道(isEncircled と同じたどり方。画面の「逃げ道」の線に使う) */
export function encirclementRays(u: Unit, zones: readonly HoldingZone[], ctx: SimContext): EncircleRay[] {
  const e = ctx.rules.encirclement;
  const out: EncircleRay[] = [];
  for (let k = 0; k < e.directions; k++) {
    const rad = (2 * Math.PI * k) / e.directions;
    const hit = escapeRay(u, { x: Math.sin(rad), y: Math.cos(rad) }, zones, ctx);
    out.push({ bearing: (360 * k) / e.directions, blockedAtM: hit ? Math.round(hit.atM) : null, ...(hit ? { by: hit.by } : {}) });
  }
  return out;
}

/** 1方向の脱出路をたどる。抜けられれば null、止まればその距離と理由 */
function escapeRay(u: Unit, dir: Vec2, zones: readonly HoldingZone[], ctx: SimContext): { atM: number; by: "enemy" | "terrain" } | null {
  const e = ctx.rules.encirclement;
  const r = ctx.rules.breakthrough.zoneRadiusM;
  const stepM = r / 10;
  const mobility = mobilityOf(u, ctx);
  // 海から補給を受ける陣営(シナリオの seaLifeline)は、艦の通れる水へ出られれば逃げ道が開いている
  const bySea = (ctx.scenario.seaLifeline ?? []).includes(u.side);
  let cur = u.pos;
  for (let d = stepM; d <= e.escapeDistanceM + 1e-9; d += stepM) {
    const next = { x: u.pos.x + dir.x * d, y: u.pos.y + dir.y * d };
    // マップの外へ出られれば脱出できたとみなす(マップの端は壁ではない)
    if (next.x < 0 || next.y < 0 || next.x > ctx.terrain.widthM || next.y > ctx.terrain.heightM) return null;
    if (terrainSpeed(ctx.terrain.terrainAt(next), mobility, ctx) <= 0 && ctx.roads.distanceToRoad(next) > stepM) {
      if (bySea && ctx.rules.terrain[ctx.terrain.terrainAt(next)]?.navigable) return null;
      return { atM: d, by: "terrain" };
    }
    for (const z of zones) {
      if (z.unit.side === u.side || z.unit.strength <= 0) continue;
      const dTo = zoneDistance(z, next);
      if (dTo < r - ZONE_EPSILON_M && dTo < zoneDistance(z, cur) - ZONE_EPSILON_M && !canBreakThrough(u, z, ctx, cur)) return { atM: d, by: "enemy" };
    }
    cur = next;
  }
  return null;
}
