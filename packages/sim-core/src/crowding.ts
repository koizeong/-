import type { SimContext } from "./context.js";
import { frontageOf } from "./frontage.js";
import type { Unit } from "./unit.js";

/**
 * 密集(ユーザー判断 2026-12。ルールパックの combat.crowding):同じ陣営の陸の部隊が重なり合ったまま居座ると不利になる。
 * 前衛と後衛の入れ替えで一瞬重なるだけなら、猶予(graceMinutes)のうちに抜けるので効かない。
 */

/** 密集を数える部隊か(艦・航空隊・倒れた部隊は数えない) */
export function crowdingCounts(u: Unit, ctx: SimContext): boolean {
  if (u.strength <= 0) return false;
  const toe = ctx.toes.toes[u.toe];
  return !!toe && !toe.naval && !toe.ship && !toe.air;
}

/** 帯の幅(展開していない部隊は点なので pointWidthM) */
function widthOf(u: Unit, ctx: SimContext, pointWidthM: number): number {
  const w = frontageOf(u, ctx);
  return w > 0 ? w : pointWidthM;
}

/** 帯(位置・正面の向き(度)・幅) */
export interface Band {
  pos: { x: number; y: number };
  facing: number;
  width: number;
}

/**
 * 帯 a にかぶる帯 b の割合。b を a の横の向きに写して重なる長さを、2つの帯の広いほうの幅で割る
 * (大きな部隊の帯の中の小さな部隊は、部隊1つ分の重なりにならない)。a の正面から前後 depthM より離れた b は0(縦深の第2梯団)
 */
export function bandOverlap(a: Band, b: Band, depthM: number): number {
  const r = (a.facing * Math.PI) / 180;
  const dx = b.pos.x - a.pos.x;
  const dy = b.pos.y - a.pos.y;
  // 前の向きに写した距離(frontage.ts と同じ向き)
  if (Math.abs(dx * Math.sin(r) + dy * Math.cos(r)) > depthM) return 0;
  // 帯の横の向き(正面に対して右)
  const lx = Math.cos(r);
  const ly = -Math.sin(r);
  const along = dx * lx + dy * ly;
  const vr = (b.facing * Math.PI) / 180;
  // b の帯を a の横の向きに写した長さの半分(向きがずれているほど短い)
  const half = (Math.abs(Math.cos(vr) * lx - Math.sin(vr) * ly) * b.width) / 2;
  const lo = Math.max(-a.width / 2, along - half);
  const hi = Math.min(a.width / 2, along + half);
  return hi > lo ? (hi - lo) / Math.max(a.width, 2 * half) : 0;
}

/** 部隊の帯(展開していない部隊は pointWidthM の点) */
export function bandOf(u: Unit, ctx: SimContext): Band {
  return { pos: u.pos, facing: u.facing, width: widthOf(u, ctx, ctx.rules.combat.crowding?.pointWidthM ?? 0) };
}

/**
 * 部隊 u の帯にどれだけ味方が詰まっているか(0〜。同じ幅の2つの部隊がぴったり重なれば1、3つなら2)
 */
export function overlapOf(u: Unit, units: readonly Unit[], ctx: SimContext): number {
  const c = ctx.rules.combat.crowding;
  if (!c || !crowdingCounts(u, ctx)) return 0;
  const a = bandOf(u, ctx);
  let sum = 0;
  for (const v of units) {
    if (v === u || v.side !== u.side || !crowdingCounts(v, ctx)) continue;
    sum += bandOverlap(a, bandOf(v, ctx), c.depthM);
  }
  // 丸める:鏡写しの配置で三角関数の誤差が閾値の境をまたがないように(東西で同じ結果にする)
  return Math.round(sum * 1e6) / 1e6;
}

/** 効きの強さ(0〜1):ためた時間が猶予を超えた分と、かぶる割合で決まる */
export function crowdingSeverity(u: Unit, ctx: SimContext): number {
  const c = ctx.rules.combat.crowding;
  if (!c || !u.crowding) return 0;
  const time = Math.min(1, Math.max(0, (u.crowding.sec - c.graceMinutes * 60) / (c.rampMinutes * 60)));
  if (time <= 0) return 0;
  return time * Math.min(1, u.crowding.overlap / c.saturateOverlap);
}

const lerp = (full: number, k: number) => 1 + (full - 1) * k;

/** 砲撃・空襲・艦砲で受ける損害の倍率 */
export function crowdingIndirectDamageTaken(u: Unit, ctx: SimContext): number {
  const c = ctx.rules.combat.crowding;
  return c ? lerp(c.indirectDamageTaken, crowdingSeverity(u, ctx)) : 1;
}

/** 直接射撃の倍率(味方が射線をふさぐ) */
export function crowdingFirepower(u: Unit, ctx: SimContext): number {
  const c = ctx.rules.combat.crowding;
  return c ? lerp(c.firepower, crowdingSeverity(u, ctx)) : 1;
}

/** 移動の速さの倍率(渋滞) */
export function crowdingSpeed(u: Unit, ctx: SimContext): number {
  const c = ctx.rules.combat.crowding;
  return c ? lerp(c.speed, crowdingSeverity(u, ctx)) : 1;
}

/**
 * 小ステップごとに、重なりの時間をため(かぶる割合が閾値以上)、外れれば clearRate 倍の速さで減らす。
 * 効いている部隊は士気が下がる(混乱)。重ならず時間が0になった部隊からは記録を消す
 */
export function updateCrowding(units: readonly Unit[], dtSec: number, ctx: SimContext): void {
  const c = ctx.rules.combat.crowding;
  if (!c) return;
  const overlaps = new Map<Unit, number>();
  for (const u of units) if (crowdingCounts(u, ctx)) overlaps.set(u, overlapOf(u, units, ctx));
  for (const [u, overlap] of overlaps) {
    const prev = u.crowding?.sec ?? 0;
    const sec = overlap >= c.overlapThreshold ? prev + dtSec : Math.max(0, prev - dtSec * c.clearRate);
    if (sec <= 0 && overlap < c.overlapThreshold) {
      delete u.crowding;
      continue;
    }
    u.crowding = { sec, overlap };
    const k = crowdingSeverity(u, ctx);
    // 混乱だけでは潰走させない:士気は moraleFloor より下げない(それより低い部隊はそのまま)
    if (k > 0 && u.morale > c.moraleFloor) u.morale = Math.max(c.moraleFloor, u.morale - c.moraleLossPerMin * k * (dtSec / 60));
  }
}
