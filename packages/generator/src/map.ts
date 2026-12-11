import { Rng } from "@brigade/sim-core";
import { z } from "zod";
import type { Biome } from "./biome.js";
import { quantileAbove, valueNoise } from "./noise.js";

/**
 * 自動生成の地図:起伏 → 川 → 森 → 町 → 道路の順に作る。シードが同じなら同じ地図になる(設計ルール1)。
 * 地図はシナリオファイルの map(rows[0] が北端)と roads の形で返す。橋は道路が川を横切る所に、sim-core が自動で見つける
 */

/**
 * 史実の地形の寄せ(ユーザー判断 2026-12):戦役の地域に書くと、その地域の戦闘の地図に、ゆらぎを残したまま足す。
 * river=両軍の間を横切る川(守る側の陣地の手前。big で大河)、ridge=両軍の間を横切る尾根(高地の帯)、
 * heights=守る側の陣地の中の高地の塊(名前を書くと目標の名前)、city=守る側の陣地の中の大きな町(名前を書くと町の名前)、
 * pass=両翼の峻険な高地と真ん中の隘路、forest=深い森(森を増やす)。攻める側の分からない戦い(遭遇戦)は地図の真ん中に置く
 */
const placement = {
  /** 攻める側の端から測った奥行きの割合(0〜1)。省略は種類ごとの既定(川 0.52・尾根 0.6・高地と町 0.68・峠の真ん中 0.55) */
  at: z.number().min(0).max(1).optional(),
  /** 横の位置の割合(0〜1、高地・町だけ)。省略は真ん中の近くをゆらす */
  across: z.number().min(0).max(1).optional(),
  /** 大きさの倍率(高地の半径・町の広さ・尾根の幅・峠の長さ) */
  size: z.number().min(0.3).max(4).optional(),
  name: z.string().min(1).optional(),
};
export const TerrainFeatureSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("river"), big: z.boolean().optional(), ...placement }),
  z.object({ kind: z.literal("ridge"), ...placement }),
  z.object({ kind: z.literal("heights"), ...placement }),
  z.object({ kind: z.literal("city"), ...placement }),
  z.object({ kind: z.literal("pass"), ...placement }),
  z.object({ kind: z.literal("forest"), ...placement }),
]);
export type TerrainFeature = z.infer<typeof TerrainFeatureSchema>;

export type Role = "open" | "wood" | "wood2" | "town" | "hill" | "peak" | "river" | "bigRiver";

export interface MapParams {
  seed: number;
  widthM: number;
  heightM: number;
  cellSizeM: number;
  biome: Biome;
  /** 両軍の向き合う軸。ew:西と東の端に配置帯、ns:南と北。省略はシードで決める */
  axis?: "ew" | "ns";
  /** 史実の地形の寄せ */
  features?: TerrainFeature[];
  /** 寄せる地形を置く守る側(0 = 西・南、1 = 東・北)。省略は地図の真ん中 */
  featureSide?: 0 | 1;
}

/** 寄せた地形の目印(高地・町。目標の候補) */
export interface Landmark {
  kind: "heights" | "city" | "ridge";
  name?: string;
  x: number;
  y: number;
}

export interface Town {
  id: string;
  name: string;
  x: number;
  y: number;
  /** 町のマスの数 */
  cells: number;
  /** 道路のノード(町の真ん中) */
  nodeId: string;
}

export interface GeneratedMap {
  map: { cellSizeM: number; legend: Record<string, string>; rows: string[] };
  roads: { nodes: Record<string, { x: number; y: number; name?: string }>; edges: { from: string; to: string; capacityTPerHour: number }[] };
  towns: Town[];
  axis: "ew" | "ns";
  /** 配置帯の端の道路の入口(side 0 = 西・南、1 = 東・北) */
  entries: { side: 0 | 1; nodeId: string; x: number; y: number }[];
  /** 役割ごとのマス(行ごと)。公平さの判定などに使う */
  roles: Role[][];
  /** 史実の地形の寄せで置いた目印 */
  landmarks: Landmark[];
}

const LEGEND_CHAR: Record<Role, string> = { open: ".", wood: "F", wood2: "P", town: "T", hill: "H", peak: "X", river: "~", bigRiver: "W" };
/** 道路を引くときの、地形ごとの手間(大きいほど避ける)。水は橋になる */
const ROAD_COST: Record<Role, number> = { open: 1, wood: 2.2, wood2: 1.5, town: 0.8, hill: 3, peak: Infinity, river: 7, bigRiver: 14 };

export function generateMap(p: MapParams): GeneratedMap {
  const rng = Rng.fromSeed(p.seed);
  const b = p.biome;
  const cols = Math.max(8, Math.round(p.widthM / p.cellSizeM));
  const rows = Math.max(8, Math.round(p.heightM / p.cellSizeM));
  const axis: "ew" | "ns" = p.axis ?? (rng.next() < 0.5 ? "ew" : "ns");
  const scale = b.noiseScaleM / p.cellSizeM;
  const cell = p.cellSizeM;
  const center = (c: number, r: number) => ({ x: (c + 0.5) * cell, y: (rows - r - 0.5) * cell });
  const inside = (c: number, r: number) => c >= 0 && r >= 0 && c < cols && r < rows;

  // 起伏と森
  const elevation = valueNoise(cols, rows, scale, rng);
  const woods = valueNoise(cols, rows, scale * 0.7, rng);
  const woods2 = valueNoise(cols, rows, scale * 0.6, rng);
  const peakAt = quantileAbove(elevation, b.peak);
  const hillAt = quantileAbove(elevation, b.hill + b.peak);
  const woodAt = quantileAbove(woods, b.wood);
  const wood2At = b.terrain.wood2 ? quantileAbove(woods2, b.wood2) : Infinity;
  const roles: Role[][] = elevation.map((row, r) =>
    row.map((e, c) => (e >= peakAt ? "peak" : e >= hillAt ? "hill" : woods[r]![c]! >= woodAt ? "wood" : woods2[r]![c]! >= wood2At ? "wood2" : "open")),
  );

  // 川:端から反対の端へ、ゆらぎのある線で引く。前線に沿う向き(両軍の間を横切る)を多めに
  const riverCount = intBetween(rng, b.rivers[0], b.rivers[1]);
  for (let i = 0; i < riverCount; i++) {
    const across = rng.next() < 0.65; // 両軍の間を横切る(配置帯と平行に流れる)
    const alongX = (axis === "ew") !== across; // 川が西から東へ流れるか
    const big = rng.next() < b.bigRiverChance;
    const pts = alongX
      ? meander({ x: 0, y: rng.range(0.2, 0.8) * rows }, { x: cols - 1, y: rng.range(0.2, 0.8) * rows }, rng)
      : meander({ x: rng.range(0.2, 0.8) * cols, y: 0 }, { x: rng.range(0.2, 0.8) * cols, y: rows - 1 }, rng);
    for (const [c, r] of rasterize(pts)) {
      if (!inside(c, r)) continue;
      roles[r]![c] = big ? "bigRiver" : "river";
      if (big) {
        const [dc, dr] = alongX ? [0, 1] : [1, 0];
        if (inside(c + dc, r + dr)) roles[r + dr]![c + dc] = "bigRiver";
      }
    }
  }

  // 史実の地形の寄せ(川・尾根・高地・峠・森。大きな町は町の前に置く)
  const fx = p.features?.length ? applyFeatures(p, roles, woods, cols, rows, axis) : { landmarks: [] as Landmark[], cities: [] as { c: number; r: number; size: number; name?: string }[] };

  // 町:平地を中心に、互いに離して置く。川のそばを少し好む
  const area = (p.widthM * p.heightM) / 1e8;
  const townCount = Math.max(2, Math.round(rng.range(b.townsPer100km2[0], b.townsPer100km2[1]) * area));
  const minGap = Math.max(1500, Math.sqrt((p.widthM * p.heightM) / townCount) * 0.6);
  const candidates: { c: number; r: number; score: number }[] = [];
  for (let r = 1; r < rows - 1; r++) {
    for (let c = 1; c < cols - 1; c++) {
      const role = roles[r]![c]!;
      if (role === "peak" || role === "river" || role === "bigRiver") continue;
      const nearWater = neighbors(c, r, 2).some(([x, y]) => inside(x, y) && (roles[y]![x] === "river" || roles[y]![x] === "bigRiver"));
      candidates.push({ c, r, score: rng.next() + (role === "open" ? 0.4 : 0) + (nearWater ? 0.3 : 0) });
    }
  }
  candidates.sort((a, b2) => b2.score - a.score);
  const towns: Town[] = [];
  // 寄せた大きな町:地形の傾向の町の広さの3倍(12マスより小さくしない)。名前があればその名前
  for (const city of fx.cities) {
    const size = Math.round(Math.max(12, b.townCells[1] * 3) * city.size);
    const grown: [number, number][] = [[city.c, city.r]];
    roles[city.r]![city.c] = "town";
    const crng = Rng.fromSeed((p.seed * 31 + 977) >>> 0);
    for (let tries = 0; grown.length < size && tries < size * 10; tries++) {
      const [gc, gr] = grown[Math.floor(crng.next() * grown.length)]!;
      const [nc, nr] = neighbors(gc, gr, 1)[Math.floor(crng.next() * 8)]!;
      if (!inside(nc, nr) || ["town", "river", "bigRiver", "peak"].includes(roles[nr]![nc]!)) continue;
      roles[nr]![nc] = "town";
      grown.push([nc, nr]);
    }
    const n = towns.length;
    const pos = center(city.c, city.r);
    towns.push({ id: `town${n + 1}`, name: city.name ?? b.townNames[n] ?? `町${n + 1}`, ...pos, cells: grown.length, nodeId: nodeKey(city.c, city.r) });
    fx.landmarks.push({ kind: "city", ...(city.name ? { name: city.name } : {}), ...pos });
  }
  for (const cand of candidates) {
    if (towns.length >= townCount) break;
    const pos = center(cand.c, cand.r);
    if (towns.some((t) => Math.hypot(t.x - pos.x, t.y - pos.y) < minGap)) continue;
    const size = intBetween(rng, b.townCells[0], b.townCells[1]);
    // 町の広がり:真ん中から隣のマスへ広げる(水・峻険な高地には広げない)
    const grown: [number, number][] = [[cand.c, cand.r]];
    roles[cand.r]![cand.c] = "town";
    for (let tries = 0; grown.length < size && tries < size * 8; tries++) {
      const [gc, gr] = grown[Math.floor(rng.next() * grown.length)]!;
      const [nc, nr] = neighbors(gc, gr, 1)[Math.floor(rng.next() * 8)]!;
      if (!inside(nc, nr) || ["town", "river", "bigRiver", "peak"].includes(roles[nr]![nc]!)) continue;
      roles[nr]![nc] = "town";
      grown.push([nc, nr]);
    }
    const n = towns.length;
    const used = new Set(towns.map((t) => t.name));
    const name = b.townNames.find((nm, i) => i >= n && !used.has(nm)) ?? b.townNames[n] ?? `町${n + 1}`;
    towns.push({ id: `town${n + 1}`, name, ...pos, cells: grown.length, nodeId: nodeKey(cand.c, cand.r) });
  }

  // 道路:町と、配置帯の端の入口を結ぶ。最小全域木に近道を足し、地形の手間の少ない経路を引く(前に引いた道路は安く、合流しやすい)
  const nodes: GeneratedMap["roads"]["nodes"] = {};
  const edges: GeneratedMap["roads"]["edges"] = [];
  const edgeSet = new Set<string>();
  const roadCells = new Set<string>();
  const entries: GeneratedMap["entries"] = [];
  const dry = (c: number, r: number) => inside(c, r) && !["river", "bigRiver", "peak"].includes(roles[r]![c]!);
  for (const side of [0, 1] as const) {
    const n = intBetween(rng, 1, 2);
    for (let k = 0; k < n; k++) {
      // 端のマスで、水・峻険な高地でない所を探す
      for (let tries = 0; tries < 20; tries++) {
        const t = rng.range(0.15, 0.85);
        const [c, r] = axis === "ew" ? [side === 0 ? 0 : cols - 1, Math.floor(t * rows)] : [Math.floor(t * cols), side === 0 ? rows - 1 : 0];
        if (!dry(c, r) || entries.some((e) => e.nodeId === nodeKey(c, r))) continue;
        entries.push({ side, nodeId: nodeKey(c, r), ...center(c, r) });
        break;
      }
    }
  }
  const sites = [...towns.map((t) => ({ key: t.nodeId, ...t })), ...entries.map((e) => ({ key: e.nodeId, ...e }))];
  for (const s of sites) nodes[s.key] = { x: s.x, y: s.y, ...("name" in s ? { name: s.name } : {}) };
  const links = spanningLinks(sites, rng, b.extraRoads);
  for (const link of links) {
    const from = cellOf(sites[link.a]!, cell, rows);
    const to = cellOf(sites[link.b]!, cell, rows);
    const path = cheapestPath(from, to, cols, rows, (c, r) => (roadCells.has(nodeKey(c, r)) ? 0.5 : ROAD_COST[roles[r]![c]!]));
    if (!path) continue;
    for (const [c, r] of path) roadCells.add(nodeKey(c, r));
    const kept = roadNodes(path, dry);
    for (let i = 0; i + 1 < kept.length; i++) {
      const [c1, r1] = kept[i]!;
      const [c2, r2] = kept[i + 1]!;
      const k1 = nodeKey(c1, r1);
      const k2 = nodeKey(c2, r2);
      nodes[k1] ??= center(c1, r1);
      nodes[k2] ??= center(c2, r2);
      const id = k1 < k2 ? `${k1}|${k2}` : `${k2}|${k1}`;
      if (edgeSet.has(id)) continue;
      edgeSet.add(id);
      edges.push({ from: k1, to: k2, capacityTPerHour: link.main ? b.roadCapacity.main : b.roadCapacity.minor });
    }
  }

  // 地形の文字と legend(使った役割だけ)
  const used = new Set(roles.flat());
  const legend: Record<string, string> = {};
  for (const role of used) legend[LEGEND_CHAR[role]] = role === "wood2" ? b.terrain.wood2! : b.terrain[role];
  return {
    map: { cellSizeM: cell, legend, rows: roles.map((row) => row.map((role) => LEGEND_CHAR[role]).join("")) },
    roads: { nodes, edges },
    towns,
    axis,
    entries,
    roles,
    landmarks: fx.landmarks,
  };
}

/**
 * 史実の地形の寄せを地図に足す(地図の乱数とは別の流れ。寄せのない地図は前と同じになる)。
 * 位置は「攻める側から見た軸の割合」で決める:既定は 川 0.52(守る側の帯 0.6〜0.9 の手前)・尾根 0.6・高地と町 0.68、峠は 0.3〜0.8。
 * 地形の at・across・size で場所ごとの並びを書ける(シンガポール=水道・高地・奥に市街)。遭遇戦は真ん中へ寄せて縮める
 */
function applyFeatures(
  p: MapParams,
  roles: Role[][],
  woods: number[][],
  cols: number,
  rows: number,
  axis: "ew" | "ns",
): { landmarks: Landmark[]; cities: { c: number; r: number; size: number; name?: string }[] } {
  const rng = Rng.fromSeed((p.seed * 2246822519 + 3266489917) >>> 0);
  const cell = p.cellSizeM;
  const inside = (c: number, r: number) => c >= 0 && r >= 0 && c < cols && r < rows;
  // 攻める側から見た割合 f → 軸の割合 a(0 = 陣営0の端)。守る側が分からなければ真ん中
  const toA = (f: number) => (p.featureSide === undefined ? 0.5 + (f - 0.5) * 0.4 : p.featureSide === 1 ? f : 1 - f);
  // 軸の割合 a・横の割合 t → マス
  const cellAt = (a: number, t: number): [number, number] =>
    axis === "ew" ? [clampI(Math.floor(a * cols), cols), clampI(Math.floor(t * rows), rows)] : [clampI(Math.floor(t * cols), cols), clampI(Math.floor((1 - a) * rows), rows)];
  // マス → 軸の割合・横の割合
  const aOf = (c: number, r: number) => (axis === "ew" ? (c + 0.5) / cols : 1 - (r + 0.5) / rows);
  const tOf = (c: number, r: number) => (axis === "ew" ? (r + 0.5) / rows : (c + 0.5) / cols);
  const L = (axis === "ew" ? cols : rows) * cell;
  const P = (axis === "ew" ? rows : cols) * cell;
  const keep = (role: Role) => role === "river" || role === "bigRiver";
  const landmarks: Landmark[] = [];
  const cities: { c: number; r: number; size: number; name?: string }[] = [];
  const centerOf = (c: number, r: number) => ({ x: (c + 0.5) * cell, y: (rows - r - 0.5) * cell });
  for (const f of p.features ?? []) {
    if (f.kind === "river") {
      // 横の端から端へ、軸の位置を少しゆらして流す
      const a0 = toA(f.at ?? 0.52) + (rng.next() - 0.5) * 0.06;
      const a1 = toA(f.at ?? 0.52) + (rng.next() - 0.5) * 0.06;
      const [c0, r0] = cellAt(a0, 0);
      const [c1, r1] = cellAt(a1, 0.999);
      const pts = meander({ x: c0, y: r0 }, { x: c1, y: r1 }, rng, 5, 0.08);
      for (const [c, r] of rasterize(pts)) {
        if (!inside(c, r)) continue;
        roles[r]![c] = f.big ? "bigRiver" : "river";
        if (f.big) {
          const [dc, dr] = axis === "ew" ? [1, 0] : [0, 1];
          if (inside(c + dc, r + dr)) roles[r + dr]![c + dc] = "bigRiver";
        }
      }
    } else if (f.kind === "ridge") {
      // 横いっぱいの高地の帯(幅 700m ほど)。軸の位置は横へ進むにつれてゆるく波打つ
      const a0 = toA(f.at ?? 0.6);
      const half = Math.max(1, Math.round((350 * (f.size ?? 1)) / cell)) / (L / cell);
      const phase = rng.next() * Math.PI * 2;
      const wave = 0.03 + rng.next() * 0.02;
      for (let r = 0; r < rows; r++)
        for (let c = 0; c < cols; c++) {
          const mid = a0 + Math.sin(phase + tOf(c, r) * Math.PI * 2) * wave;
          if (Math.abs(aOf(c, r) - mid) <= half && !keep(roles[r]![c]!)) roles[r]![c] = "hill";
        }
      const [lc, lr] = cellAt(a0, 0.5);
      landmarks.push({ kind: "ridge", ...(f.name ? { name: f.name } : {}), ...centerOf(lc, lr) });
    } else if (f.kind === "heights") {
      // 守る側の帯の中の高地の塊(半径 0.75〜2km。縁は少し欠ける)
      const a0 = toA(f.at ?? 0.68);
      const t0 = f.across ?? 0.5 + (rng.next() - 0.5) * 0.3;
      const [hc, hr] = cellAt(a0, t0);
      const R = (Math.min(2000, Math.max(750, 0.12 * Math.min(L, P))) * (f.size ?? 1)) / cell;
      for (let r = Math.floor(hr - R - 1); r <= hr + R + 1; r++)
        for (let c = Math.floor(hc - R - 1); c <= hc + R + 1; c++) {
          if (!inside(c, r) || keep(roles[r]![c]!)) continue;
          const d = Math.hypot(c - hc, r - hr) / R;
          if (d <= 0.7 || (d <= 1 && rng.next() < 0.6)) roles[r]![c] = "hill";
        }
      landmarks.push({ kind: "heights", ...(f.name ? { name: f.name } : {}), ...centerOf(hc, hr) });
    } else if (f.kind === "city") {
      // 町は後で置く(町の広げ方は町の作りと同じ)。真ん中は水・峻険な高地を避ける
      const at = f.at ?? 0.68;
      const t0 = f.across ?? 0.5 + (rng.next() - 0.5) * 0.2;
      let [cc, cr] = cellAt(toA(at), t0);
      for (let k = 0; k < 30 && (keep(roles[cr]![cc]!) || roles[cr]![cc] === "peak"); k++) [cc, cr] = cellAt(toA(at - 0.04 + rng.next() * 0.08), t0 - 0.15 + rng.next() * 0.3);
      if (roles[cr]![cc] === "peak") roles[cr]![cc] = "open";
      cities.push({ c: cc, r: cr, size: f.size ?? 1, ...(f.name ? { name: f.name } : {}) });
    } else if (f.kind === "pass") {
      // 両翼の峻険な高地(横の外側 25% ほど。縁は高地)と、真ん中の隘路
      const edgeT = 0.22 + rng.next() * 0.06;
      const mid = p.featureSide === undefined ? 0.5 : (f.at ?? 0.55);
      const halfLen = 0.25 * (f.size ?? 1);
      for (let r = 0; r < rows; r++)
        for (let c = 0; c < cols; c++) {
          const a = aOf(c, r);
          const fa = p.featureSide === 1 || p.featureSide === undefined ? a : 1 - a;
          if (Math.abs(fa - mid) > halfLen || keep(roles[r]![c]!)) continue;
          const t = tOf(c, r);
          const side = Math.min(t, 1 - t);
          const wob = Math.sin(fa * 18 + (t < 0.5 ? 0 : 2)) * 0.03;
          if (side < edgeT + wob) roles[r]![c] = "peak";
          else if (side < edgeT + wob + 0.08 && roles[r]![c] !== "town") roles[r]![c] = "hill";
        }
    } else if (f.kind === "forest") {
      // 森を増やす:森の濃さの上位(今の森の割合 + 25%)の平地を森に
      const flat = woods.flat().sort((x, y) => y - x);
      const at = flat[Math.min(flat.length - 1, Math.floor(flat.length * Math.min(0.8, p.biome.wood + 0.25)))]!;
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (roles[r]![c] === "open" && woods[r]![c]! >= at) roles[r]![c] = "wood";
    }
  }
  return { landmarks, cities };
}

const clampI = (v: number, n: number) => Math.min(n - 1, Math.max(0, v));

const nodeKey = (c: number, r: number) => `n${c}_${r}`;
const intBetween = (rng: Rng, lo: number, hi: number) => lo + Math.floor(rng.next() * (hi - lo + 1));
const cellOf = (p: { x: number; y: number }, cell: number, rows: number): [number, number] => [Math.floor(p.x / cell), rows - 1 - Math.floor(p.y / cell)];

function neighbors(c: number, r: number, d: number): [number, number][] {
  const out: [number, number][] = [];
  for (let dr = -d; dr <= d; dr++) for (let dc = -d; dc <= d; dc++) if (dc || dr) out.push([c + dc, r + dr]);
  return out;
}

/** 2点の間のゆらぎのある線(中点を横へずらすことを繰り返す) */
function meander(a: { x: number; y: number }, b: { x: number; y: number }, rng: Rng, depth = 5, amp0 = 0.22): { x: number; y: number }[] {
  let pts = [a, b];
  let amp = amp0;
  for (let d = 0; d < depth; d++) {
    const next = [pts[0]!];
    for (let i = 0; i + 1 < pts.length; i++) {
      const p = pts[i]!;
      const q = pts[i + 1]!;
      const len = Math.hypot(q.x - p.x, q.y - p.y);
      const off = (rng.next() - 0.5) * 2 * amp * len;
      next.push({ x: (p.x + q.x) / 2 + (-(q.y - p.y) / (len || 1)) * off, y: (p.y + q.y) / 2 + ((q.x - p.x) / (len || 1)) * off }, q);
    }
    pts = next;
    amp *= 0.8;
  }
  return pts;
}

/** 線をマスに直す。斜めに進むときは間のマスも埋める(川が斜めに途切れないように) */
function rasterize(pts: { x: number; y: number }[]): [number, number][] {
  const out: [number, number][] = [];
  let last: [number, number] | null = null;
  const push = (c: number, r: number) => {
    if (last && last[0] === c && last[1] === r) return;
    if (last && last[0] !== c && last[1] !== r) out.push([c, last[1]]);
    out.push([c, r]);
    last = [c, r];
  };
  for (let i = 0; i + 1 < pts.length; i++) {
    const p = pts[i]!;
    const q = pts[i + 1]!;
    const n = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) * 2));
    for (let k = 0; k <= n; k++) push(Math.floor(p.x + ((q.x - p.x) * k) / n), Math.floor(p.y + ((q.y - p.y) * k) / n));
  }
  return out;
}

/** 結ぶ組:最小全域木(幹線)と、近い組を extra の割合で足したもの(脇道) */
function spanningLinks(sites: { x: number; y: number }[], rng: Rng, extra: number): { a: number; b: number; main: boolean }[] {
  const n = sites.length;
  if (n < 2) return [];
  const d = (i: number, j: number) => Math.hypot(sites[i]!.x - sites[j]!.x, sites[i]!.y - sites[j]!.y);
  const inTree = new Set([0]);
  const links: { a: number; b: number; main: boolean }[] = [];
  while (inTree.size < n) {
    let best: [number, number, number] | null = null;
    for (const i of inTree) for (let j = 0; j < n; j++) if (!inTree.has(j) && (!best || d(i, j) < best[2])) best = [i, j, d(i, j)];
    inTree.add(best![1]);
    links.push({ a: best![0], b: best![1], main: true });
  }
  const has = (i: number, j: number) => links.some((l) => (l.a === i && l.b === j) || (l.a === j && l.b === i));
  for (let i = 0; i < n; i++) {
    const nearest = [...Array(n).keys()].filter((j) => j !== i && !has(i, j)).sort((x, y) => d(i, x) - d(i, y))[0];
    if (nearest !== undefined && rng.next() < extra) links.push({ a: i, b: nearest, main: false });
  }
  return links;
}

/** マスの格子の上の、手間の合計がいちばん小さい道(8方向。斜めは √2 倍) */
function cheapestPath(from: [number, number], to: [number, number], cols: number, rows: number, cost: (c: number, r: number) => number): [number, number][] | null {
  const idx = (c: number, r: number) => r * cols + c;
  const dist = new Float64Array(cols * rows).fill(Infinity);
  const prev = new Int32Array(cols * rows).fill(-1);
  const open = new MinHeap();
  dist[idx(...from)] = 0;
  open.push(0, idx(...from));
  const goal = idx(...to);
  const h = (c: number, r: number) => Math.hypot(c - to[0], r - to[1]) * 0.5;
  while (open.size > 0) {
    const cur = open.pop()!;
    if (cur === goal) break;
    const c = cur % cols;
    const r = Math.floor(cur / cols);
    for (const [nc, nr] of neighbors(c, r, 1)) {
      if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
      const k = cost(nc, nr);
      if (!Number.isFinite(k)) continue;
      const nd = dist[cur]! + k * (nc !== c && nr !== r ? Math.SQRT2 : 1);
      const ni = idx(nc, nr);
      if (nd < dist[ni]!) {
        dist[ni] = nd;
        prev[ni] = cur;
        open.push(nd + h(nc, nr), ni);
      }
    }
  }
  if (!Number.isFinite(dist[goal]!)) return null;
  const path: [number, number][] = [];
  for (let i = goal; i >= 0; i = prev[i]!) path.push([i % cols, Math.floor(i / cols)]);
  return path.reverse();
}

/** 道路のノードにするマス:乾いたマスだけ(水の上にノードを置かない。水を横切る区間が橋になる)。曲がり角・水の手前と向こう・数マスおき */
function roadNodes(path: [number, number][], dry: (c: number, r: number) => boolean): [number, number][] {
  const out: [number, number][] = [];
  let since = 0;
  for (let i = 0; i < path.length; i++) {
    const [c, r] = path[i]!;
    if (!dry(c, r)) continue;
    const first = i === 0;
    const lastCell = i === path.length - 1;
    const prev = path[i - 1];
    const next = path[i + 1];
    const turn = prev && next && (next[0] - c !== c - prev[0] || next[1] - r !== r - prev[1]);
    const bank = (prev && !dry(...prev)) || (next && !dry(...next));
    since++;
    if (first || lastCell || bank || (turn && since >= 2) || since >= 5) {
      out.push([c, r]);
      since = 0;
    }
  }
  return out;
}

/** 小さな最小ヒープ(道を探すため) */
class MinHeap {
  private keys: number[] = [];
  private vals: number[] = [];
  get size() {
    return this.keys.length;
  }
  push(key: number, val: number) {
    this.keys.push(key);
    this.vals.push(val);
    let i = this.keys.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.keys[p]! <= this.keys[i]!) break;
      this.swap(i, p);
      i = p;
    }
  }
  pop(): number | undefined {
    if (this.keys.length === 0) return undefined;
    const top = this.vals[0];
    const lk = this.keys.pop()!;
    const lv = this.vals.pop()!;
    if (this.keys.length > 0) {
      this.keys[0] = lk;
      this.vals[0] = lv;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < this.keys.length && this.keys[l]! < this.keys[m]!) m = l;
        if (r < this.keys.length && this.keys[r]! < this.keys[m]!) m = r;
        if (m === i) break;
        this.swap(i, m);
        i = m;
      }
    }
    return top;
  }
  private swap(a: number, b: number) {
    [this.keys[a], this.keys[b]] = [this.keys[b]!, this.keys[a]!];
    [this.vals[a], this.vals[b]] = [this.vals[b]!, this.vals[a]!];
  }
}
