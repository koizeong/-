import { bearing, distance, type Vec2 } from "./geometry.js";

/**
 * 経路の索敵・区域の索敵(ユーザー判断 2026-12。docs/air-missions.md の18):
 * 索敵の命令の経由点 route をたどってから point へ。区域 area があれば point を真ん中・radiusM の円を、
 * 分けた線(lanes)ごとに扇の切れ目を受け持ち、外の輪から内へ、行きつ戻りつ弧を描いて掃く(輪の間は見つけられる距離の2倍弱)。
 * 往復の道のり(基地 → 経由点 → … → 最後の点 → 基地)が maxPathM を超える分は、円の掃き方を打ち切る(経由点は打ち切らない=弾く)。
 * 画面の見込みと sim-core で同じ道筋を作るための純粋な関数
 */
export interface SearchPlan {
  /** 線ごとの道筋(基地は含まない。最後の点で引き返す) */
  lanes: Vec2[][];
  /** 経由点だけで往復が届かない */
  routeTooLong: boolean;
  /** 区域の円のどこかまで届く(区域のない索敵は、最後の点まで届けば true) */
  reachable: boolean;
}

/** 円の輪の間を、見つけられる距離のこの倍にする(2倍では切れ目に穴があくので少し重ねる) */
const LANE_SPACING = 1.6;
/** 弧を割る角度の上限(度) */
const ARC_STEP_DEG = 30;

function at(c: Vec2, deg: number, r: number): Vec2 {
  const a = (deg * Math.PI) / 180;
  return { x: c.x + Math.sin(a) * r, y: c.y + Math.cos(a) * r };
}

export function pathLength(from: Vec2, pts: readonly Vec2[]): number {
  let n = 0;
  let p = from;
  for (const q of pts) {
    n += distance(p, q);
    p = q;
  }
  return n;
}

/** 円の切れ目(扇)を外の輪から内へ、行きつ戻りつ掃く点 */
function sweepSlice(c: Vec2, radiusM: number, from: number, width: number, laneM: number): Vec2[] {
  const rings: number[] = [];
  for (let r = radiusM - laneM / 2; r > laneM / 4; r -= laneM) rings.push(r);
  if (rings.length === 0) rings.push(radiusM / 2);
  const steps = Math.max(1, Math.ceil(width / ARC_STEP_DEG));
  const out: Vec2[] = [];
  rings.forEach((r, j) => {
    for (let s = 0; s <= steps; s++) {
      const k = j % 2 === 0 ? s : steps - s;
      out.push(at(c, from + (width * k) / steps, r));
    }
  });
  return out;
}

/**
 * 索敵の道筋。from=基地(飛んでいればいまの位置)、visionM=空から見つけられる距離、lanes=分ける線の数、maxPathM=往復で飛べる道のり
 */
export function searchPlan(from: Vec2, point: Vec2, route: readonly Vec2[] | undefined, areaRadiusM: number | undefined, lanes: number, visionM: number, maxPathM: number): SearchPlan {
  const prefix = [...(route ?? [])];
  if (!areaRadiusM) {
    const pts = [...prefix, point];
    const tooLong = pathLength(from, pts) + distance(pts[pts.length - 1]!, from) > maxPathM;
    return { lanes: [pts], routeTooLong: tooLong, reachable: !tooLong };
  }
  const last = prefix.length > 0 ? prefix[prefix.length - 1]! : from;
  const pre = pathLength(from, prefix);
  const routeTooLong = pre + distance(last, from) > maxPathM;
  const k = Math.max(1, Math.floor(lanes));
  const laneM = Math.max(1000, visionM * LANE_SPACING);
  // 入ってくる側から切れ目を並べる(1本なら入ってくる側から一周)
  const start = bearing(point, last) - (k > 1 ? 180 / k : 0);
  const out: Vec2[][] = [];
  let swept = false;
  for (let i = 0; i < k; i++) {
    const sweep = sweepSlice(point, areaRadiusM, start + (360 * i) / k, 360 / k, laneM);
    const pts = [...prefix];
    let used = pre;
    let p = last;
    for (const q of sweep) {
      const seg = distance(p, q);
      if (used + seg + distance(q, from) > maxPathM) break;
      pts.push(q);
      swept = true;
      used += seg;
      p = q;
    }
    if (pts.length === 0) pts.push(point);
    out.push(pts);
  }
  return { lanes: out, routeTooLong, reachable: swept && !routeTooLong };
}
