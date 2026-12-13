/**
 * 地形の絵(試作。ユーザー判断 2026-12:単色のセルを、森は森らしく・町は町らしく)。
 * 1セルを px ピクセルの升に描き、地形ごとに決まった種の飾り(木の冠・家並み・波・陰影の線など)を置く。
 * 飾りの数と大きさはセルの大きさ(m)で変える:飾り1つが表す地上の大きさをおおよそ保ち(木の冠 約40m・家 約25m)、
 * 1升に入りきらない分は大きさを下限で止めて数を減らす(遠くから見たときに塗りつぶしにならないように)。
 * ルールには関わらない。描くのは試合の始めに1回だけ(useMemo)。
 */
import { TERRAIN_COLORS } from "./MapView.js";

/** 決まった値から 0〜1 の擬似乱数 */
function h01(a: number, b: number, k: number): number {
  let x = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1) ^ Math.imul(k | 0, 0x9e3779b1);
  x = Math.imul(x ^ (x >>> 15), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

/** なめらかなゆらぎ(span セルごとの格子の値を線形に補間。セルの格子模様を出さないため) */
function smooth(x: number, y: number, span: number, k: number): number {
  const gx = x / span;
  const gy = y / span;
  const ix = Math.floor(gx);
  const iy = Math.floor(gy);
  const fx = gx - ix;
  const fy = gy - iy;
  const a = h01(ix, iy, k);
  const b = h01(ix + 1, iy, k);
  const c = h01(ix, iy + 1, k);
  const d = h01(ix + 1, iy + 1, k);
  return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
}

function shade(hex: string, f: number): string {
  const n = parseInt(hex.slice(1, 7), 16);
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(f >= 0 ? v + (255 - v) * f : v * (1 + f))));
  return `rgb(${ch((n >> 16) & 255)},${ch((n >> 8) & 255)},${ch(n & 255)})`;
}

/** 1セルのピクセル数:地図の長い辺が maxPx を超えないように(大地図 240×200 では 16) */
export function artCellPx(cols: number, rows: number, maxPx = 4096): number {
  return Math.max(4, Math.min(32, Math.floor(maxPx / Math.max(cols, rows))));
}

export function terrainArtImage(rows: string[], legend: Record<string, string>, cellSizeM: number): HTMLCanvasElement {
  const h = rows.length;
  const grid = rows.map((r) => [...r].map((ch) => legend[ch] ?? ""));
  const w = grid[0]?.length ?? 0;
  const px = artCellPx(w, h);
  const c = document.createElement("canvas");
  c.width = w * px;
  c.height = h * px;
  const g = c.getContext("2d")!;
  const at = (r: number, col: number) => grid[r]?.[col];
  /** 地上 m を升のピクセルへ(下限 minPx) */
  const mpx = px / cellSizeM;
  const size = (m: number, minPx: number) => Math.max(minPx, m * mpx);
  /** 1升に置く飾りの数:地上の間隔 spacingM で敷き詰めた数、ただし飾りの大きさ sz ピクセルで入る数まで */
  const count = (spacingM: number, sz: number, max: number) => Math.max(1, Math.min(max, Math.round((cellSizeM / spacingM) ** 2), Math.round((px / sz) ** 2 * 1.6)));

  // 1. 地の色(セルごとに少しゆらぐ)
  for (let r = 0; r < h; r++)
    for (let col = 0; col < w; col++) {
      const t = grid[r]![col]!;
      const base = TERRAIN_COLORS[t] ?? "#dddddd";
      const sub = px >= 8 ? 4 : 1;
      const q = px / sub;
      for (let i = 0; i < sub; i++)
        for (let j = 0; j < sub; j++) {
          g.fillStyle = shade(base, (smooth(col + (i + 0.5) / sub, r + (j + 0.5) / sub, 3, 1) - 0.5) * 0.12);
          g.fillRect(col * px + i * q, r * px + j * q, Math.ceil(q), Math.ceil(q));
        }
    }

  // 2. 平地の畑の区画(地の色の上に薄く)・水の縁
  for (let r = 0; r < h; r++)
    for (let col = 0; col < w; col++) {
      const t = grid[r]![col]!;
      const x0 = col * px;
      const y0 = r * px;
      if (t === "plain") {
        // 畑は 2×2 セル(または 1 セル)の区画ごとに色と畝の向き
        const bx = Math.floor(col / 2);
        const by = Math.floor(r / 2);
        const tint = h01(bx, by, 7);
        g.fillStyle = tint < 0.33 ? "rgba(200,180,90,0.18)" : tint < 0.66 ? "rgba(120,150,70,0.14)" : "rgba(255,255,255,0.10)";
        g.fillRect(x0, y0, px, px);
        if (px >= 8) {
          g.strokeStyle = "rgba(110,120,70,0.18)";
          g.lineWidth = 1;
          g.beginPath();
          const vertical = h01(bx, by, 9) < 0.5;
          const step = Math.max(3, Math.round(px / 4));
          for (let k = step / 2; k < px; k += step) {
            if (vertical) {
              g.moveTo(x0 + k, y0);
              g.lineTo(x0 + k, y0 + px);
            } else {
              g.moveTo(x0, y0 + k);
              g.lineTo(x0 + px, y0 + k);
            }
          }
          g.stroke();
        }
        // 区画の境の生け垣
        if (col % 2 === 0 && h01(bx, by, 11) < 0.5 && at(r, col - 1) === "plain") {
          g.strokeStyle = "rgba(80,110,60,0.45)";
          g.lineWidth = Math.max(1, px / 10);
          g.beginPath();
          g.moveTo(x0, y0);
          g.lineTo(x0, y0 + px);
          g.stroke();
        }
      }
      if (t === "river" || t === "large_river" || t === "sea") {
        // 岸に近い所は明るく、波の印
        const shore = [at(r - 1, col), at(r + 1, col), at(r, col - 1), at(r, col + 1)].some((n) => n !== undefined && n !== "river" && n !== "large_river" && n !== "sea");
        if (shore) {
          g.fillStyle = "rgba(255,255,255,0.12)";
          g.fillRect(x0, y0, px, px);
        }
        if (px >= 8 && h01(r, col, 3) < (t === "sea" ? 0.5 : 0.3)) {
          g.strokeStyle = "rgba(255,255,255,0.45)";
          g.lineWidth = Math.max(1, px / 14);
          const cx = x0 + px * (0.25 + h01(r, col, 4) * 0.5);
          const cy = y0 + px * (0.3 + h01(r, col, 5) * 0.4);
          const s = px * 0.18;
          g.beginPath();
          g.moveTo(cx - 2 * s, cy);
          g.quadraticCurveTo(cx - s, cy - s, cx, cy);
          g.quadraticCurveTo(cx + s, cy + s, cx + 2 * s, cy);
          g.stroke();
        }
      }
      if (t === "tidal_flat" || t === "volcanic_sand") {
        g.fillStyle = t === "tidal_flat" ? "rgba(70,90,80,0.35)" : "rgba(60,55,50,0.35)";
        const n = Math.max(2, Math.round(px / 3));
        for (let k = 0; k < n; k++) g.fillRect(x0 + h01(r, col, 20 + k) * px, y0 + h01(r, col, 40 + k) * px, Math.max(1, px / 12), Math.max(1, px / 12));
      }
    }

  // 3. 高地の陰影(南東の縁に影、北西の縁に光)と山の印
  for (let r = 0; r < h; r++)
    for (let col = 0; col < w; col++) {
      const t = grid[r]![col]!;
      if (t !== "hill" && t !== "fortified_slope" && t !== "impassable_high" && t !== "cave") continue;
      const x0 = col * px;
      const y0 = r * px;
      const high = (n: string | undefined) => n === "hill" || n === "fortified_slope" || n === "impassable_high" || n === "cave";
      const e = Math.max(1, px / 4);
      if (!high(at(r + 1, col))) {
        g.fillStyle = "rgba(90,60,30,0.25)";
        g.fillRect(x0, y0 + px - e, px, e);
      }
      if (!high(at(r, col + 1))) {
        g.fillStyle = "rgba(90,60,30,0.18)";
        g.fillRect(x0 + px - e, y0, e, px);
      }
      if (!high(at(r - 1, col))) {
        g.fillStyle = "rgba(255,250,230,0.25)";
        g.fillRect(x0, y0, px, e);
      }
      if (px >= 8) {
        // 毛羽(ケバ):短い線を斜面の下る向きに
        g.strokeStyle = t === "impassable_high" ? "rgba(70,60,50,0.55)" : "rgba(120,90,50,0.40)";
        g.lineWidth = 1;
        g.beginPath();
        const n = t === "impassable_high" ? 4 : 2;
        for (let k = 0; k < n; k++) {
          const cx = x0 + px * (0.2 + h01(r, col, 60 + k) * 0.6);
          const cy = y0 + px * (0.2 + h01(r, col, 70 + k) * 0.6);
          const s = px * (t === "impassable_high" ? 0.22 : 0.15);
          g.moveTo(cx - s, cy + s * 0.6);
          g.lineTo(cx, cy - s * 0.6);
          g.lineTo(cx + s, cy + s * 0.6);
        }
        g.stroke();
        if (t === "impassable_high" && h01(r, col, 80) < 0.4) {
          g.fillStyle = "rgba(255,255,255,0.6)";
          const cx = x0 + px / 2;
          const cy = y0 + px * 0.35;
          g.beginPath();
          g.moveTo(cx - px * 0.1, cy + px * 0.08);
          g.lineTo(cx, cy - px * 0.08);
          g.lineTo(cx + px * 0.1, cy + px * 0.08);
          g.fill();
        }
      }
      if (t === "cave" && px >= 8) {
        g.fillStyle = "rgba(20,15,10,0.8)";
        g.beginPath();
        g.arc(x0 + px * 0.5, y0 + px * 0.6, px * 0.12, Math.PI, 0);
        g.fill();
      }
      if (t === "fortified_slope" && px >= 8) {
        g.fillStyle = "rgba(40,35,30,0.75)";
        g.fillRect(x0 + px * 0.55, y0 + px * 0.55, px * 0.18, px * 0.1);
      }
    }

  // 4. 塹壕線:ジグザグ
  for (let r = 0; r < h; r++)
    for (let col = 0; col < w; col++) {
      if (grid[r]![col] !== "trench") continue;
      const x0 = col * px;
      const y0 = r * px;
      g.strokeStyle = "rgba(60,40,20,0.8)";
      g.lineWidth = Math.max(1, px / 10);
      g.beginPath();
      const z = 4;
      for (let k = 0; k <= z; k++) {
        const x = x0 + (k / z) * px;
        const y = y0 + px * (k % 2 === 0 ? 0.35 : 0.65);
        if (k === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.stroke();
    }

  // 5. 町:道で区切った街区と家(屋根の色)。地上 約25m の家を、入るだけ
  {
    const houseM = 25;
    // 家も縮尺どおりでは 250m のセルで点になるので、升の 0.14 を下限に
    const hs = size(houseM, Math.max(2, px * 0.14));
    const n = count(55, hs * 1.4, 64);
    const side = Math.max(1, Math.round(Math.sqrt(n)));
    for (let r = 0; r < h; r++)
      for (let col = 0; col < w; col++) {
        if (grid[r]![col] !== "town") continue;
        const x0 = col * px;
        const y0 = r * px;
        // 通り:2セルごとの大通りと、ところどころの小道(全部の升の縁に引くと壁紙のように同じ模様が並ぶ)
        g.fillStyle = "rgba(235,228,210,0.9)";
        const road = Math.max(1, px / 10);
        if (r % 2 === 0 || h01(r, col, 94) < 0.35) g.fillRect(x0, y0, px, road);
        if (col % 2 === 0 || h01(r, col, 95) < 0.35) g.fillRect(x0, y0, road, px);
        // 広場・公園
        if (h01(r, col, 96) < 0.07) {
          g.fillStyle = "rgba(150,170,110,0.55)";
          g.fillRect(x0 + road * 1.5, y0 + road * 1.5, px - road * 2.5, px - road * 2.5);
          continue;
        }
        const cellW = (px - road) / side;
        for (let i = 0; i < side; i++)
          for (let j = 0; j < side; j++) {
            const k = (r * 131 + col) * 64 + i * 8 + j;
            if (h01(k, 0, 90) < 0.28) continue; // 空き地・庭
            const roof = h01(k, 0, 91);
            const bw = Math.min(cellW * 0.95, hs * (0.6 + h01(k, 0, 92) * 0.9));
            const bh = Math.min(cellW * 0.95, hs * (0.5 + h01(k, 0, 93) * 0.8));
            const bx = x0 + road + i * cellW + (cellW - bw) * h01(k, 0, 97);
            const by = y0 + road + j * cellW + (cellW - bh) * h01(k, 0, 98);
            g.fillStyle = "rgba(70,60,50,0.35)"; // 影
            g.fillRect(bx + 1, by + 1, bw, bh);
            g.fillStyle = roof < 0.4 ? "#a65a46" : roof < 0.6 ? "#b5715a" : roof < 0.85 ? "#8b7d70" : "#c9a27a";
            g.fillRect(bx, by, bw, bh);
            if (bw >= 4) {
              g.fillStyle = "rgba(255,255,255,0.18)"; // 棟の明るい側
              g.fillRect(bx, by, bw, bh / 2);
            }
          }
      }
  }

  // 6. 木:森(冠 約40m)・密林(重なる大きな冠)・農園(並木)。上から順に描いて手前の冠が重なる
  const tree = (cx: number, cy: number, rad: number, base: string) => {
    g.fillStyle = "rgba(30,45,25,0.35)";
    g.beginPath();
    g.arc(cx + rad * 0.3, cy + rad * 0.35, rad, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = base;
    g.beginPath();
    g.arc(cx, cy, rad, 0, Math.PI * 2);
    g.fill();
    if (rad >= 2.5) {
      g.fillStyle = "rgba(255,255,220,0.22)";
      g.beginPath();
      g.arc(cx - rad * 0.3, cy - rad * 0.3, rad * 0.5, 0, Math.PI * 2);
      g.fill();
    }
  };
  for (let r = 0; r < h; r++)
    for (let col = 0; col < w; col++) {
      const t = grid[r]![col]!;
      if (t !== "forest" && t !== "jungle" && t !== "plantation") continue;
      const x0 = col * px;
      const y0 = r * px;
      if (t === "plantation") {
        const rad = size(4, 1.2);
        const k = Math.max(2, Math.min(5, Math.round(px / (rad * 3))));
        for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) tree(x0 + ((i + 0.5) / k) * px, y0 + ((j + 0.5) / k) * px, rad, "#5f8f45");
        continue;
      }
      const jungle = t === "jungle";
      // 縮尺どおり(冠 約20〜28m)だと 250m のセルでは点になるので、升の 0.12〜0.15 を下限にした(試作で見比べた)
      const rad = size(jungle ? 14 : 10, Math.max(jungle ? 2.6 : 2, px * (jungle ? 0.15 : 0.12)));
      const n = count(jungle ? 22 : 28, rad * 2, jungle ? 14 : 10);
      // 森の縁(隣が森でない側)は冠をまばらにして、縁がぎざぎざに見えるように
      for (let k = 0; k < n; k++) {
        const fx = h01(r, col, 100 + k);
        const fy = h01(r, col, 200 + k);
        // 冠の中心は升の内、端の冠は升から少しはみ出して森の縁がぎざぎざになる
        const cx = x0 + (0.05 + fx * 0.9) * px;
        const cy = y0 + (0.05 + fy * 0.9) * px;
        const tone = h01(r, col, 300 + k);
        const base = jungle ? (tone < 0.5 ? "#2f6a2c" : "#3c7d35") : tone < 0.4 ? "#4e7d3f" : tone < 0.8 ? "#5b8c48" : "#6d9a52";
        tree(cx, cy, rad * (0.8 + tone * 0.45), base);
      }
    }
  return c;
}
