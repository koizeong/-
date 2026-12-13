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

/** 平地の見た目(地図の look)。畑の区画・草原・砂漠・水田・南方の草地・山の草地 */
export type MapLook = "farmland" | "steppe" | "desert" | "paddy" | "tropical" | "mountain";
const LOOKS: readonly MapLook[] = ["farmland", "steppe", "desert", "paddy", "tropical", "mountain"];
/** 平地の地の色 */
const PLAIN_BASE: Record<MapLook, string> = { farmland: "#e3e7c9", steppe: "#dcd8a2", desert: "#e8d5a6", paddy: "#cfe0ae", tropical: "#d3dca2", mountain: "#d6d4b0" };
/** 平地の地の色のゆらぎの相手(大きな斑でなめらかに混ぜる:麦畑と草原・砂と砂礫・草と灌木・草と岩) */
const PLAIN_ALT: Partial<Record<MapLook, string>> = { steppe: "#c9cf92", desert: "#d6bd8a", tropical: "#bfd08e", mountain: "#c4c2a6" };

function mixHex(a: string, b: string, t: number): string {
  const p = parseInt(a.slice(1, 7), 16);
  const q = parseInt(b.slice(1, 7), 16);
  const ch = (sh: number) => Math.round(((p >> sh) & 255) * (1 - t) + ((q >> sh) & 255) * t);
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, "0")}`;
}

/**
 * 同梱の作戦の平地の見た目(史実の土地柄。地図に look を書いた作戦・自動生成はそちらが先)。
 * 書いていない作戦は西欧の畑(farmland)
 */
const SCENARIO_LOOKS: Record<string, MapLook> = {
  "gazala-1942-05-27": "desert",
  "sidi-rezegh-1941-11-21": "desert",
  "kasserine-1943-02-19": "desert",
  "kasserine-1943-02-20": "desert",
  "dubno-1941-06-26": "steppe",
  "kharkov-1943-03-11": "steppe",
  "korsun-1944-02-16": "steppe",
  "kursk-south-1943-07-05": "steppe",
  "ponyri-1943-07-07": "steppe",
  "prokhorovka-1943-07-12": "steppe",
  "nomonhan-1939-07-03": "steppe",
  "chipyong-ni-1951-02-13": "paddy",
  "chongchon-1950-11-25": "paddy",
  "imjin-1951-04-22": "paddy",
  "inchon-1950-09-15": "paddy",
  "slim-river-1942-01-07": "paddy",
  "edson-ridge-1942-09-12": "tropical",
  "peleliu-1944-09-15": "tropical",
  "iwo-jima-1945-02-19": "tropical",
  "iwo-suribachi-1945-02-19": "tropical",
  "bataan-1942-04-03": "tropical",
  "tarawa-1943-11-20": "tropical",
  "kohima-1944-04-17": "mountain",
};

export function mapLook(scenarioId: string, look?: string): MapLook {
  if (look && (LOOKS as readonly string[]).includes(look)) return look as MapLook;
  return SCENARIO_LOOKS[scenarioId] ?? "farmland";
}

const WATER = new Set(["river", "large_river", "sea", "open_ocean"]);
const SEA = new Set(["sea", "open_ocean"]);
const HIGH = new Set(["hill", "fortified_slope", "impassable_high", "cave"]);

/** 1セルのピクセル数:地図の長い辺が maxPx を超えないように(大地図 240×200 では 16) */
export function artCellPx(cols: number, rows: number, maxPx = 4096): number {
  return Math.max(4, Math.min(32, Math.floor(maxPx / Math.max(cols, rows))));
}

export function terrainArtImage(rows: string[], legend: Record<string, string>, cellSizeM: number, look: MapLook = "farmland"): HTMLCanvasElement {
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
      const reef = t === "tidal_flat" && look === "tropical";
      const base = t === "plain" ? PLAIN_BASE[look] : t === "trench" ? "#c2ad7c" : reef ? "#7fbfba" : (TERRAIN_COLORS[t] ?? "#dddddd");
      const alt = t === "plain" ? PLAIN_ALT[look] : undefined;
      const sub = px >= 8 ? 4 : 1;
      const q = px / sub;
      for (let i = 0; i < sub; i++)
        for (let j = 0; j < sub; j++) {
          const sx = col + (i + 0.5) / sub;
          const sy = r + (j + 0.5) / sub;
          const b = alt ? mixHex(base, alt, Math.min(1, Math.max(0, (smooth(sx, sy, 6, 13) - 0.3) * 2.5))) : base;
          g.fillStyle = shade(b, (smooth(sx, sy, 3, 1) - 0.5) * 0.12);
          g.fillRect(col * px + i * q, r * px + j * q, Math.ceil(q), Math.ceil(q));
        }
    }

  // 2. 平地の畑の区画(地の色の上に薄く)・水の縁
  for (let r = 0; r < h; r++)
    for (let col = 0; col < w; col++) {
      const t = grid[r]![col]!;
      const x0 = col * px;
      const y0 = r * px;
      if (t === "plain" && look !== "farmland") {
        plainDeco(g, look, r, col, x0, y0, px);
      } else if (t === "plain") {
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
      if (WATER.has(t)) {
        // 岸に近い所は明るく、波の印
        const shore = [at(r - 1, col), at(r + 1, col), at(r, col - 1), at(r, col + 1)].some((n) => n !== undefined && !WATER.has(n));
        if (shore) {
          g.fillStyle = "rgba(255,255,255,0.12)";
          g.fillRect(x0, y0, px, px);
        }
        if (px >= 8 && h01(r, col, 3) < (SEA.has(t) ? 0.5 : 0.3)) {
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

  // 4. 無人地帯(砲弾穴の地帯)と塹壕線
  noMansLand(g, grid, px);
  trenches(g, grid, px);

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

  // 7. 海岸:海・礁に面した陸は砂浜、高地なら崖、町なら岸壁。海の側に寄せ波(木の冠の上に描いて縁をそろえる)
  coast(g, grid, px);
  return c;
}

/** 平地の飾り(西欧の畑のほか) */
function plainDeco(g: CanvasRenderingContext2D, look: MapLook, r: number, col: number, x0: number, y0: number, px: number): void {
  if (look === "steppe") {
    // 大きな麦畑と草原(4×4 セルの区画)。生け垣はない
    if (px >= 8) {
      g.strokeStyle = "rgba(120,125,70,0.35)";
      g.lineWidth = 1;
      g.beginPath();
      const n = 3;
      for (let k = 0; k < n; k++) {
        const cx = x0 + h01(r, col, 400 + k) * px;
        const cy = y0 + h01(r, col, 410 + k) * px;
        const s = px * 0.07;
        g.moveTo(cx - s, cy + s);
        g.lineTo(cx, cy - s);
        g.lineTo(cx + s, cy + s);
      }
      g.stroke();
    }
    return;
  }
  if (look === "desert") {
    // 砂礫の濃淡と、風の向きにそろった砂の波紋、まばらな灌木と小石
    if (px >= 8) {
      // 砂の波紋は砂の溜まった所(大きな斑)にだけ
      if (smooth(col, r, 6, 31) > 0.55) {
        g.strokeStyle = "rgba(170,130,80,0.28)";
        g.lineWidth = 1;
        g.beginPath();
        for (let k = 0; k < 2; k++) {
          const y = y0 + px * (0.3 + k * 0.4) + (h01(r, col, 420 + k) - 0.5) * px * 0.15;
          const x = x0 + h01(r, col, 425 + k) * px * 0.3;
          g.moveTo(x, y);
          g.quadraticCurveTo(x + px * 0.4, y - px * 0.12, x + px * 0.8, y);
        }
        g.stroke();
      }
      if (h01(r, col, 430) < 0.45) {
        g.fillStyle = "rgba(110,100,60,0.6)";
        g.beginPath();
        g.arc(x0 + h01(r, col, 431) * px, y0 + h01(r, col, 432) * px, Math.max(1, px * 0.05), 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = "rgba(120,100,80,0.45)";
      for (let k = 0; k < 2; k++) g.fillRect(x0 + h01(r, col, 440 + k) * px, y0 + h01(r, col, 450 + k) * px, Math.max(1, px / 16), Math.max(1, px / 16));
    }
    return;
  }
  if (look === "paddy") {
    // 水田:畦で区切った小さな田、水を張った田は青みがかる
    const n = px >= 12 ? (h01(col, r, 465) < 0.5 ? 2 : 3) : 2;
    const q = px / n;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const v = h01(col * 3 + i, r * 3 + j, 460);
        g.fillStyle = v < 0.35 ? "rgba(120,170,185,0.18)" : v < 0.7 ? "rgba(120,160,80,0.1)" : "rgba(200,190,120,0.1)";
        g.fillRect(x0 + i * q, y0 + j * q, q, q);
      }
    if (px >= 8) {
      g.strokeStyle = "rgba(245,240,205,0.5)";
      g.lineWidth = 1;
      g.beginPath();
      for (let k = 0; k <= n; k++) {
        g.moveTo(x0 + k * q, y0);
        g.lineTo(x0 + k * q, y0 + px);
        g.moveTo(x0, y0 + k * q);
        g.lineTo(x0 + px, y0 + k * q);
      }
      g.stroke();
    }
    return;
  }
  if (look === "tropical") {
    // 南方の草地(クナイ草)と灌木
    if (px >= 8) {
      g.strokeStyle = "rgba(110,130,60,0.4)";
      g.lineWidth = 1;
      g.beginPath();
      for (let k = 0; k < 4; k++) {
        const cx = x0 + h01(r, col, 470 + k) * px;
        const cy = y0 + h01(r, col, 480 + k) * px;
        g.moveTo(cx, cy);
        g.lineTo(cx - px * 0.05, cy - px * 0.1);
        g.moveTo(cx, cy);
        g.lineTo(cx + px * 0.05, cy - px * 0.1);
      }
      g.stroke();
      if (h01(r, col, 490) < 0.5) {
        g.fillStyle = "rgba(70,110,50,0.75)";
        g.beginPath();
        g.arc(x0 + h01(r, col, 491) * px, y0 + h01(r, col, 492) * px, Math.max(1.2, px * 0.08), 0, Math.PI * 2);
        g.fill();
      }
    }
    return;
  }
  // 山の草地:岩と短い草
  if (px >= 8)
    for (let k = 0; k < 3; k++) {
      if (h01(r, col, 500 + k) < 0.4) continue;
      const cx = x0 + h01(r, col, 510 + k) * px;
      const cy = y0 + h01(r, col, 520 + k) * px;
      const s = px * (0.04 + h01(r, col, 530 + k) * 0.05);
      g.fillStyle = "rgba(120,115,105,0.7)";
      g.beginPath();
      g.moveTo(cx - s, cy + s * 0.6);
      g.lineTo(cx - s * 0.3, cy - s);
      g.lineTo(cx + s, cy - s * 0.2);
      g.lineTo(cx + s * 0.6, cy + s * 0.7);
      g.fill();
    }
}

/** 無人地帯:砲弾穴の重なる泥の地、水のたまった穴、杭と鉄条網の切れ端 */
function noMansLand(g: CanvasRenderingContext2D, grid: string[][], px: number): void {
  const h = grid.length;
  const w = grid[0]?.length ?? 0;
  for (let r = 0; r < h; r++)
    for (let col = 0; col < w; col++) {
      const here = grid[r]![col]!;
      const x0 = col * px;
      const y0 = r * px;
      if (here !== "cratered") {
        // 無人地帯のすぐ外の陸にも、まばらな砲弾穴(縁をぼかす)
        if (WATER.has(here) || here === "town" || here === "trench") continue;
        if (!DIRS.some(([dx, dy]) => grid[r + dy]?.[col + dx] === "cratered")) continue;
        const k2 = Math.max(1, Math.round((px / 12) ** 2));
        for (let k = 0; k < k2; k++) {
          if (h01(r, col, 690 + k) < 0.4) continue;
          const rad = Math.max(1, px * (0.05 + h01(r, col, 695 + k) * 0.06));
          g.fillStyle = "rgba(80,62,42,0.6)";
          g.beginPath();
          g.arc(x0 + h01(r, col, 700 + k) * px, y0 + h01(r, col, 705 + k) * px, rad, 0, Math.PI * 2);
          g.fill();
        }
        continue;
      }
      // 掘り返された泥のむら
      g.fillStyle = smooth(col, r, 2, 29) < 0.5 ? "rgba(90,70,45,0.18)" : "rgba(160,150,120,0.12)";
      g.fillRect(x0, y0, px, px);
      const n = Math.max(2, Math.min(9, Math.round((px / 7) ** 2)));
      for (let k = 0; k < n; k++) {
        const cx = x0 + h01(r, col, 600 + k) * px;
        const cy = y0 + h01(r, col, 620 + k) * px;
        const rad = Math.max(1.2, px * (0.06 + h01(r, col, 640 + k) * 0.1));
        // 縁の盛り土(明るい)と穴(暗い)、ときどき水
        g.fillStyle = "rgba(190,175,140,0.55)";
        g.beginPath();
        g.arc(cx - rad * 0.15, cy - rad * 0.15, rad * 1.15, 0, Math.PI * 2);
        g.fill();
        const water = h01(r, col, 660 + k) < 0.25;
        g.fillStyle = water ? "rgba(105,120,120,0.85)" : "rgba(80,62,42,0.75)";
        g.beginPath();
        g.arc(cx, cy, rad, 0, Math.PI * 2);
        g.fill();
      }
      // 切れた鉄条網と杭
      if (px >= 10 && h01(r, col, 680) < 0.35) {
        const cx = x0 + px * (0.2 + h01(r, col, 681) * 0.6);
        const cy = y0 + px * (0.2 + h01(r, col, 682) * 0.6);
        const len = px * 0.35;
        const a = h01(r, col, 683) * Math.PI;
        g.strokeStyle = "rgba(50,45,40,0.6)";
        g.lineWidth = 1;
        g.beginPath();
        for (let k = 0; k <= 4; k++) {
          const x = cx + Math.cos(a) * len * (k / 4 - 0.5);
          const y = cy + Math.sin(a) * len * (k / 4 - 0.5);
          if (k === 0) g.moveTo(x, y);
          else g.lineTo(x, y + (k % 2 ? -1.5 : 1.5));
        }
        g.stroke();
      }
    }
}

const DIRS = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
  [1, -1],
  [1, 1],
  [-1, 1],
  [-1, -1],
] as const;

/**
 * 塹壕線:隣の塹壕のセルへ、射撃壕の凹凸(トラバース)をつけた溝を結ぶ。土手の明るい線、待避壕の口、
 * 無人地帯に面した側には鉄条網の帯
 */
function trenches(g: CanvasRenderingContext2D, grid: string[][], px: number): void {
  const h = grid.length;
  const w = grid[0]?.length ?? 0;
  const isT = (r: number, c: number) => grid[r]?.[c] === "trench";
  const trace = (ax: number, ay: number, bx: number, by: number, amp: number) => {
    const len = Math.hypot(bx - ax, by - ay);
    const n = Math.max(2, Math.round(len / Math.max(3, px * 0.18)));
    const ux = (bx - ax) / len;
    const uy = (by - ay) / len;
    const nx = -uy * amp;
    const ny = ux * amp;
    g.moveTo(ax, ay);
    for (let k = 0; k < n; k++) {
      const s0 = (k / n) * len;
      const s1 = ((k + 1) / n) * len;
      const off = k % 2 === 0 ? 1 : -1;
      g.lineTo(ax + ux * s0 + nx * off, ay + uy * s0 + ny * off);
      g.lineTo(ax + ux * s1 + nx * off, ay + uy * s1 + ny * off);
    }
    g.lineTo(bx, by);
  };
  for (let r = 0; r < h; r++)
    for (let col = 0; col < w; col++) {
      if (!isT(r, col)) continue;
      const x0 = col * px;
      const y0 = r * px;
      const cx = x0 + px / 2;
      const cy = y0 + px / 2;
      const links = DIRS.filter(([dx, dy], i) => isT(r + dy, col + dx) && (i < 4 || !(isT(r + dy, col) || isT(r, col + dx))));
      const segs = links.length ? links : [[1, 0] as const, [-1, 0] as const];
      for (const pass of [0, 1, 2]) {
        g.strokeStyle = pass === 0 ? "rgba(235,222,185,0.7)" : pass === 1 ? "rgba(70,50,30,0.85)" : "rgba(35,25,15,0.5)";
        g.lineWidth = pass === 0 ? Math.max(2, px / 5) : pass === 1 ? Math.max(1, px / 9) : Math.max(1, px / 20);
        g.beginPath();
        for (const [dx, dy] of segs) {
          const ex = cx + (dx * px) / 2;
          const ey = cy + (dy * px) / 2;
          // 土手は溝の手前(北西)に少しずらす
          const o = pass === 0 ? -Math.max(1, px / 14) : 0;
          trace(cx + o, cy + o, ex + o, ey + o, px * 0.08);
        }
        g.stroke();
      }
      // 待避壕の口
      if (px >= 10 && h01(r, col, 700) < 0.25) {
        g.fillStyle = "rgba(30,20,12,0.85)";
        g.fillRect(cx + px * 0.12, cy + px * 0.1, px * 0.12, px * 0.08);
      }
      // 無人地帯に面した側の鉄条網の帯
      for (const [dx, dy] of DIRS.slice(0, 4)) {
        if (grid[r + dy]?.[col + dx] !== "cratered") continue;
        const ax = dx === 0 ? x0 : cx + (dx * px) * 0.38;
        const ay = dy === 0 ? y0 : cy + (dy * px) * 0.38;
        const bx = dx === 0 ? x0 + px : ax;
        const by = dy === 0 ? y0 + px : ay;
        g.strokeStyle = "rgba(45,40,35,0.75)";
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(ax, ay);
        g.lineTo(bx, by);
        const n = Math.max(2, Math.round(px / 5));
        const s = Math.max(1, px * 0.05);
        for (let k = 0; k <= n; k++) {
          const x = ax + ((bx - ax) * k) / n;
          const y = ay + ((by - ay) * k) / n;
          g.moveTo(x - s, y - s);
          g.lineTo(x + s, y + s);
          g.moveTo(x + s, y - s);
          g.lineTo(x - s, y + s);
        }
        g.stroke();
      }
    }
}

/** 海岸:海に面した陸のセルの海側の縁に、砂浜(平地・森)・崖(高地)・岸壁(町)。海の側に寄せ波 */
function coast(g: CanvasRenderingContext2D, grid: string[][], px: number): void {
  const h = grid.length;
  const w = grid[0]?.length ?? 0;
  for (let r = 0; r < h; r++)
    for (let col = 0; col < w; col++) {
      const t = grid[r]![col]!;
      if (WATER.has(t) || t === "tidal_flat") continue;
      const x0 = col * px;
      const y0 = r * px;
      for (const [dx, dy] of DIRS.slice(0, 4)) {
        const n = grid[r + dy]?.[col + dx];
        if (n === undefined || !(SEA.has(n) || n === "tidal_flat")) continue;
        const flat = n === "tidal_flat";
        const cliff = HIGH.has(t);
        const quay = t === "town";
        const band = px * (cliff ? 0.3 : quay ? 0.1 : 0.4);
        // 海側の縁の帯の矩形
        const bx = dx === 1 ? x0 + px - band : x0;
        const by = dy === 1 ? y0 + px - band : y0;
        const bw = dx === 0 ? px : band;
        const bh = dy === 0 ? px : band;
        if (cliff) {
          g.fillStyle = "rgba(95,82,70,0.9)";
          g.fillRect(bx, by, bw, bh);
          // 崖の筋(海へ落ちる向き)
          g.strokeStyle = "rgba(40,32,26,0.7)";
          g.lineWidth = 1;
          g.beginPath();
          const k = Math.max(2, Math.round(px / 4));
          for (let i = 0; i < k; i++) {
            const f = (i + 0.5) / k;
            if (dx === 0) {
              g.moveTo(x0 + f * px, by);
              g.lineTo(x0 + f * px + 1, by + bh);
            } else {
              g.moveTo(bx, y0 + f * px);
              g.lineTo(bx + bw, y0 + f * px + 1);
            }
          }
          g.stroke();
          // 崖の上の縁(陸側)の明るい線
          g.fillStyle = "rgba(235,225,200,0.6)";
          if (dx === 0) g.fillRect(x0, dy === 1 ? by : by + bh - 1, px, 1);
          else g.fillRect(dx === 1 ? bx : bx + bw - 1, y0, 1, px);
        } else if (quay) {
          g.fillStyle = "rgba(150,145,140,0.95)";
          g.fillRect(bx, by, bw, bh);
        } else {
          g.fillStyle = "rgba(238,222,170,0.95)";
          g.fillRect(bx, by, bw, bh);
          // 波打ち際の濡れた砂
          g.fillStyle = "rgba(190,170,120,0.7)";
          const e = Math.max(1, band * 0.25);
          if (dx === 0) g.fillRect(x0, dy === 1 ? y0 + px - e : y0, px, e);
          else g.fillRect(dx === 1 ? x0 + px - e : x0, y0, e, px);
        }
        // 海の側の寄せ波(干潟・礁の側にはない)
        if (flat) continue;
        g.fillStyle = "rgba(255,255,255,0.55)";
        const sx = x0 + dx * px;
        const sy = y0 + dy * px;
        const e2 = Math.max(1, px / 10);
        if (dx === 0) g.fillRect(sx, dy === 1 ? sy + e2 * 0.6 : sy + px - e2 * 1.6, px, e2);
        else g.fillRect(dx === 1 ? sx + e2 * 0.6 : sx + px - e2 * 1.6, sy, e2, px);
      }
    }
}
