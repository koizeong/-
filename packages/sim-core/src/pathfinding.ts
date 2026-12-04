import type { SimContext } from "./context.js";
import { builtEnd, crossingParam } from "./engineering.js";
import { distance, type Vec2 } from "./geometry.js";
import type { Mobility } from "./supply.js";
import { groundSpeedMultiplier } from "./weather.js";
import type { MoveMode } from "./unit.js";

/** 経路上の点。onRoad はこの点へ向かう区間が道路であることを示す */
export interface RoutePoint {
  x: number;
  y: number;
  onRoad?: boolean;
}

/** 経路で避ける障害物(知っている敵の障害物の出来た分)。越えると penaltyM の遠回りとみなす。通路の内(半径 laneRadiusM)は0 */
interface RouteHazard {
  a: Vec2;
  b: Vec2;
  lanes: readonly Vec2[];
  laneRadiusM: number;
  penaltyM: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/** その陣営が知っている敵の障害物(ctx.obstacles)を、経路で避けるものにする */
function routeHazards(ctx: SimContext, side: string | undefined): RouteHazard[] {
  const rules = ctx.rules.engineering;
  if (!side || !rules || !ctx.obstacles?.length) return [];
  const out: RouteHazard[] = [];
  for (const o of ctx.obstacles) {
    if (o.side === side || o.builtM <= 0 || !o.knownBy.includes(side)) continue;
    const penaltyM = rules.routeAvoidM[o.kind] ?? 0;
    if (penaltyM <= 0) continue;
    const b = builtEnd(o);
    out.push({ a: o.a, b, lanes: o.lanes, laneRadiusM: rules.breach.laneRadiusM, penaltyM, minX: Math.min(o.a.x, b.x), maxX: Math.max(o.a.x, b.x), minY: Math.min(o.a.y, b.y), maxY: Math.max(o.a.y, b.y) });
  }
  return out;
}

/** p から q へ進むと越える障害物の遠回りの分(m) */
function hazardPenalty(p: Vec2, q: Vec2, hazards: readonly RouteHazard[]): number {
  let pen = 0;
  for (const h of hazards) {
    if (Math.max(p.x, q.x) < h.minX || Math.min(p.x, q.x) > h.maxX || Math.max(p.y, q.y) < h.minY || Math.min(p.y, q.y) > h.maxY) continue;
    const t = crossingParam(p, q, h.a, h.b);
    if (t === null) continue;
    const at = { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t };
    if (h.lanes.some((l) => distance(l, at) <= h.laneRadiusM)) continue;
    pen += h.penaltyM;
  }
  return pen;
}

/** 経路がその陣営の知っている敵の障害物を(通路の外で)越えるか */
export function routeCrossesKnownObstacle(from: Vec2, route: readonly Vec2[], side: string, ctx: SimContext): boolean {
  const hazards = routeHazards(ctx, side);
  if (hazards.length === 0) return false;
  let prev = from;
  for (const p of route) {
    if (hazardPenalty(prev, p, hazards) > 0) return true;
    prev = p;
  }
  return false;
}

/** 地形の移動速度倍率(0なら入れない) */
export function terrainSpeed(terrainId: string, mobility: Mobility, ctx: SimContext): number {
  const t = ctx.rules.terrain[terrainId]!;
  if (mobility === "air") return 1;
  if (mobility === "naval") return t.navalSpeedMultiplier ?? (t.navigable ? 1 : 0);
  if (mobility === "amphibious") return t.amphibiousSpeedMultiplier ?? t.vehicleSpeedMultiplier ?? t.speedMultiplier;
  return mobility === "vehicle" ? (t.vehicleSpeedMultiplier ?? t.speedMultiplier) : t.speedMultiplier;
}

function terrainMult(p: Vec2, ctx: SimContext, mobility: Mobility): number {
  return terrainSpeed(ctx.terrain.terrainAt(p), mobility, ctx);
}

/**
 * 原野を直線で進むときの所要時間(倍率1で進んだときの距離に換算した値、m)。
 * セルの1/4ごとに地形を見て積み上げる。
 */
export function offRoadCost(a: Vec2, b: Vec2, ctx: SimContext, mobility: Mobility = "foot"): number {
  const d = distance(a, b);
  if (d === 0) return 0;
  const n = Math.max(1, Math.ceil(d / (ctx.terrain.cellSizeM / 4)));
  let cost = 0;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    // 入れない地形を通る直線は Infinity
    cost += d / n / terrainMult({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }, ctx, mobility);
  }
  return cost;
}

/**
 * 経由点を順にたどる経路を作る(設計:目的地をタップすると経路は道路・地形から自動生成)。
 * 行軍は道路を使え、戦闘移動は原野だけを進む。入れない地形(大河・峻険な高地など)は避ける。
 * どうやっても届かない経由点があれば null。
 * side を渡すと、その陣営の知っている敵の障害物(ctx.obstacles)を越える所に遠回りの分(ルールパックの engineering.routeAvoidM)を足して避ける。
 */
export function planRoute(
  from: Vec2,
  waypoints: readonly Vec2[],
  mode: MoveMode,
  ctx: SimContext,
  mobility: Mobility = "foot",
  side?: string,
): RoutePoint[] | null {
  const route: RoutePoint[] = [];
  const hazards = routeHazards(ctx, side);
  let cur = from;
  for (const w of waypoints) {
    const leg = planLeg(cur, w, mode, ctx, mobility, hazards);
    if (!leg) return null;
    route.push(...leg);
    cur = w;
  }
  return route;
}

/** セルごとの「1mあたりの時間」(速度倍率の逆数)。地形とルールパックの組ごとに1回だけ計算する */
const inverseSpeedCache = new WeakMap<object, WeakMap<object, Map<Mobility, Float64Array>>>();
function inverseSpeedGrid(ctx: SimContext, mobility: Mobility): Float64Array {
  const byRules = inverseSpeedCache.get(ctx.terrain) ?? inverseSpeedCache.set(ctx.terrain, new WeakMap()).get(ctx.terrain)!;
  const byMobility = byRules.get(ctx.rules) ?? byRules.set(ctx.rules, new Map()).get(ctx.rules)!;
  let inv = byMobility.get(mobility);
  if (!inv) {
    const { cols, rows } = ctx.terrain;
    inv = new Float64Array(cols * rows);
    // 入れないセルは Infinity(1/0)
    for (let i = 0; i < inv.length; i++) inv[i] = 1 / terrainMult(ctx.terrain.cellCenter(i % cols, Math.floor(i / cols)), ctx, mobility);
    byMobility.set(mobility, inv);
  }
  return inv;
}

/** 二分ヒープ(コストが同じなら比較用のキー、さらに番号の小さい方を先に出す:決定論) */
class Heap {
  private items: [number, number, number][] = [];
  get size() {
    return this.items.length;
  }
  push(cost: number, id: number, key = id) {
    const a = this.items;
    a.push([cost, key, id]);
    for (let i = a.length - 1; i > 0; ) {
      const p = (i - 1) >> 1;
      if (!less(a[i]!, a[p]!)) break;
      [a[i], a[p]] = [a[p]!, a[i]!];
      i = p;
    }
  }
  pop(): [number, number] {
    const a = this.items;
    const top = a[0]!;
    const last = a.pop()!;
    if (a.length > 0) {
      a[0] = last;
      for (let i = 0; ; ) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && less(a[l]!, a[m]!)) m = l;
        if (r < a.length && less(a[r]!, a[m]!)) m = r;
        if (m === i) break;
        [a[i], a[m]] = [a[m]!, a[i]!];
        i = m;
      }
    }
    return [top[0], top[2]];
  }
}
function less(x: [number, number, number], y: [number, number, number]): boolean {
  return x[0] < y[0] || (x[0] === y[0] && (x[1] < y[1] || (x[1] === y[1] && x[2] < y[2])));
}

const NEIGHBORS: [number, number][] = [
  [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1],
];

/**
 * 1区間の経路。地形セルの中心と道路ノードをつないだグラフで、所要時間が最短の経路を探し(A*)、
 * 直線で行っても遅くならない区間は直線にまとめる。
 */
function planLeg(a: Vec2, b: Vec2, mode: MoveMode, ctx: SimContext, mobility: Mobility, hazards: readonly RouteHazard[] = []): RoutePoint[] | null {
  const { terrain, roads, rules } = ctx;
  // 艦艇は道路を使わない
  const useRoads = mode === "march" && mobility !== "naval";
  const cols = terrain.cols;
  const rows = terrain.rows;
  const size = terrain.cellSizeM;
  const nCells = cols * rows;
  const roadIds = useRoads ? roads.nodeIds : [];
  const START = nCells + roadIds.length;
  const GOAL = START + 1;
  const N = GOAL + 1;
  const roadIndex = new Map(roadIds.map((id, i) => [id, nCells + i]));

  const inv = inverseSpeedGrid(ctx, mobility);
  // 地面の状態(ぬかるみ・積雪)による遅れ:道路以外と道路で別々。悪いほど道路の価値が上がる
  const offF = 1 / groundSpeedMultiplier(ctx, mobility, false);
  const roadF = 1 / groundSpeedMultiplier(ctx, mobility, true);

  const px = new Float64Array(N);
  const py = new Float64Array(N);
  for (let i = 0; i < nCells; i++) {
    px[i] = ((i % cols) + 0.5) * size;
    py[i] = (Math.floor(i / cols) + 0.5) * size;
  }
  roadIds.forEach((id, k) => {
    const p = roads.pos(id);
    px[nCells + k] = p.x;
    py[nCells + k] = p.y;
  });
  px[START] = a.x;
  py[START] = a.y;
  px[GOAL] = b.x;
  py[GOAL] = b.y;
  const posOf = (n: number): Vec2 => ({ x: px[n]!, y: py[n]! });
  const cellIndex = (p: Vec2) => {
    const c = terrain.cellOf(p);
    return c.row * cols + c.col;
  };
  const startCell = cellIndex(a);
  const goalCell = cellIndex(b);

  // 道路ノードは、それを含むセルとつながる
  const roadsInCell = new Map<number, number[]>();
  for (const id of roadIds) {
    const c = cellIndex(roads.pos(id));
    (roadsInCell.get(c) ?? roadsInCell.set(c, []).get(c)!).push(roadIndex.get(id)!);
  }

  const maxMult = Math.max(
    ...Object.keys(rules.terrain).map((id) => terrainSpeed(id, mobility, ctx)),
    useRoads ? rules.roadSpeedMultiplier : 0,
    1e-9,
  );
  const hScale = 1 / maxMult;

  const g = new Float64Array(N).fill(Infinity);
  const prevNode = new Int32Array(N).fill(-1);
  const prevRoad = new Uint8Array(N);
  const closed = new Uint8Array(N);
  const heap = new Heap();
  // 同じ所要時間の経路が複数あるときの選び方は、左右を入れ替えても同じ結果になるようにする
  // (セルの番号は左右で順序が逆になるので、行と、地図の左右の中心からの距離で比べる)。
  // 所要時間は足し算の順序で末尾の桁がずれるので、ごく小さな差は同じとみなす
  const tieKey = (n: number) => (n < nCells ? Math.floor(n / cols) * cols + Math.abs(2 * (n % cols) - (cols - 1)) : n);
  const EPS = 1e-6;
  const relax = (from: number, to: number, cost: number, road: boolean) => {
    if (closed[to]) return;
    const ng = g[from]! + cost + (hazards.length ? hazardPenalty(posOf(from), posOf(to), hazards) : 0);
    // 入れないセル(所要時間が無限)へはつながない
    if (!Number.isFinite(ng)) return;
    const better = ng < g[to]! - EPS || (Math.abs(ng - g[to]!) <= EPS && prevNode[to] !== -1 && tieKey(from) < tieKey(prevNode[to]!));
    if (better || g[to] === Infinity) {
      g[to] = ng;
      prevNode[to] = from;
      prevRoad[to] = road ? 1 : 0;
      heap.push(Math.round((ng + Math.hypot(px[to]! - b.x, py[to]! - b.y) * hScale) / EPS) * EPS, to, tieKey(to));
    }
  };
  const link = (from: number, to: number) => relax(from, to, offRoadCost(posOf(from), posOf(to), ctx, mobility) * offF, false);

  g[START] = 0;
  heap.push(0, START);
  while (heap.size > 0) {
    const [, n] = heap.pop();
    if (closed[n]) continue;
    if (n === GOAL) break;
    closed[n] = 1;
    if (n === START) {
      link(n, startCell);
      if (startCell === goalCell) link(n, GOAL);
      // 入れないセル(大河の橋の上など)にいる部隊は、そばの道路の区間(橋)に沿って両端へ降りられる
      // (渡河中に止まった部隊が、行軍でも戦闘移動でも動き出せるように)
      if (!Number.isFinite(inv[startCell]!)) {
        for (const [id, q] of bridgeExits(a, ctx)) {
          const d = distance(a, q);
          relax(n, cellIndex(q), d * offF, false);
          const rn = roadIndex.get(id);
          if (rn !== undefined) relax(n, rn, (d / rules.roadSpeedMultiplier) * roadF, true);
        }
      }
    } else if (n >= nCells) {
      // 道路ノード:含むセルへ降りる + 道路でつながるノードへ
      const id = roadIds[n - nCells]!;
      link(n, cellIndex(posOf(n)));
      for (const e of roads.edgesOf(id)) {
        relax(n, roadIndex.get(e.a === id ? e.b : e.a)!, (e.lengthM / rules.roadSpeedMultiplier) * roadF, true);
      }
    } else {
      const col = n % cols;
      const row = (n - col) / cols;
      for (const [dc, dr] of NEIGHBORS) {
        const c = col + dc;
        const r = row + dr;
        if (c < 0 || r < 0 || c >= cols || r >= rows) continue;
        const to = r * cols + c;
        // 斜めの移動は、角を挟む2つのセルがどちらも入れないなら通さない(幅1セルの川・運河の斜めの継ぎ目をすり抜けないように)
        if (dc !== 0 && dr !== 0 && !Number.isFinite(inv[row * cols + c]!) && !Number.isFinite(inv[r * cols + col]!)) continue;
        const d = dc !== 0 && dr !== 0 ? size * Math.SQRT2 : size;
        relax(n, to, d * 0.5 * (inv[n]! + inv[to]!) * offF, false);
      }
      for (const rn of roadsInCell.get(n) ?? []) link(n, rn);
      if (n === goalCell) link(n, GOAL);
    }
  }

  // 届かなければ null
  if (prevNode[GOAL] === -1) return null;
  // GOAL から START までたどる
  const pts: RoutePoint[] = [];
  for (let n = GOAL; n !== START; n = prevNode[n]!) {
    pts.unshift(prevRoad[n] ? { x: px[n]!, y: py[n]!, onRoad: true } : { x: px[n]!, y: py[n]! });
  }
  return smooth(a, pts, ctx, mobility, hazards);
}

/**
 * 入れないセルにいる部隊が降りられる道路の端:位置からセルの大きさ以内を通る道路の区間の、両端のノード。
 * 部隊が入れないセルにいるのは、道路(橋)を通っていたときだけ
 */
export function bridgeExits(p: Vec2, ctx: SimContext): [string, Vec2][] {
  const { roads, terrain } = ctx;
  const tol = terrain.cellSizeM;
  const out = new Map<string, Vec2>();
  for (const id of roads.nodeIds) {
    const a = roads.pos(id);
    for (const e of roads.edgesOf(id)) {
      const other = e.a === id ? e.b : e.a;
      if (other < id) continue;
      const b = roads.pos(other);
      if (segmentDistance(p, a, b) > tol) continue;
      out.set(id, a);
      out.set(other, b);
    }
  }
  return [...out.entries()];
}

function segmentDistance(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2)) : 0;
  return distance(p, { x: a.x + t * dx, y: a.y + t * dy });
}

/**
 * 直線で行っても遅くならない区間をまとめる(道路の区間はまとめない)。
 * 地形が一様なら、出発点から目的地への一直線になる。
 */
function smooth(start: Vec2, pts: RoutePoint[], ctx: SimContext, mobility: Mobility, hazards: readonly RouteHazard[] = []): RoutePoint[] {
  const all: RoutePoint[] = [{ x: start.x, y: start.y }, ...pts];
  const pen = (p: Vec2, q: Vec2) => (hazards.length ? hazardPenalty(p, q, hazards) : 0);
  const segCost = (i: number) =>
    (all[i + 1]!.onRoad ? distance(all[i]!, all[i + 1]!) / ctx.rules.roadSpeedMultiplier : offRoadCost(all[i]!, all[i + 1]!, ctx, mobility)) + pen(all[i]!, all[i + 1]!);
  const out: RoutePoint[] = [];
  let i = 0;
  while (i < all.length - 1) {
    let best = i + 1;
    let along = 0;
    for (let j = i + 1; j < all.length; j++) {
      if (all[j]!.onRoad) break;
      along += segCost(j - 1);
      const straight = offRoadCost(all[i]!, all[j]!, ctx, mobility) + pen(all[i]!, all[j]!);
      if (straight <= along + 1e-6) best = j;
      // 直線が明らかに遅くなったら、それより先もまとめられないとみなして打ち切る(計算量を抑える)
      else if (straight > along * 1.05) break;
    }
    if (all[i + 1]!.onRoad) best = i + 1;
    out.push({ ...all[best]! });
    i = best;
  }
  return out;
}
