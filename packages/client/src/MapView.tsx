import { builtEnd, nearestOnSegment, obstacleLength, previewCommsDelay, previewFireObservation, type ContactView, type FireObservation, type OwnUnitView, type Vec2 } from "@brigade/sim-core";
import { AIR_MISSION_NAME } from "./AirOps.js";
import { useEffect, useMemo, useRef, useState } from "react";
import { usePref } from "./prefs.js";
import { controls, groundReplayMs, intendedMode, isAir, isShip, mapPickOf, REPLAY_SPEEDS, squadronIdOf, type Game } from "./game.js";
import { bearingDeg, clockOf, fitCamera, toScreen, toWorld, type Camera } from "./geo.js";
import { drawPreview } from "./preview.js";
import { BAND, minus, pairingBalance, pairings } from "./Report.js";
import { drawSymbol, largestShipAbbr, specOf, symbolTop } from "./symbols.js";
import { buildSorties, drawDarkness, drawFlak, drawGround, drawImpactSmoke, drawMuzzleFlashes, drawVolleys, drawHaze, drawPrecipitation, buildAirShow, drawAirShow, retimeAirImpacts, retimeAirHitMarks, drawSorties, drawWreck, h01 } from "./flavor.js";
import { unitLabel } from "./names.js";
import { bigSeaEvents, drawBigSeaEvents, drawMissileTrails, drawShellFire, drawTorpedoWakes } from "./seafx.js";
import { drawAirShowHits, drawHitMarks } from "./hitfx.js";
import { describe } from "./eventText.js";
import { addSearchWaypoint, aircraftOf, airMissionDraft, capAnchorPos, airOrderAt, airSendDraft, ALTITUDE_NAME, areaSearchOrderWithRadius, capOrderWithRadius, coverageText, coverageThicknessOf, onStationAircraft, patrolMissionChosen, patrolOrderWithRadius, searchShapeChosen, sortiePlan } from "./FleetList.js";
import { packageLeadOf, packagePlan } from "./AirPackage.js";
import { mapLook, terrainArtImage } from "./terrainArt.js";
import { ambushTeamPointError } from "./ambushTeam.js";

/** 艦種の表示名(敵の報告に使う) */
const SHIP_TYPE_NAMES: Record<string, string> = {
  battleship: "戦艦",
  battlecruiser: "巡洋戦艦",
  heavy_cruiser: "重巡",
  light_cruiser: "軽巡",
  destroyer: "駆逐艦",
  carrier: "空母",
  light_carrier: "軽空母",
  escort: "護衛艦",
  auxiliary: "補助艦",
};

export const TERRAIN_COLORS: Record<string, string> = {
  plain: "#e3e7c9",
  forest: "#7aa262",
  town: "#b8a48c",
  hill: "#cdb88e",
  river: "#8fb6d9",
  large_river: "#5d8fc4",
  sea: "#4f7fb3",
  tidal_flat: "#a9b7a0",
  jungle: "#3f7a3a",
  plantation: "#9cbf7a",
  volcanic_sand: "#9a9488",
  fortified_slope: "#8a7560",
  // 築城:塹壕線は土色の濃い黄土、坑道陣地は暗い岩の色
  trench: "#a8915f",
  cave: "#5f4c3c",
  impassable_high: "#8a7a6a",
  // 無人地帯(砲弾穴の地帯):掘り返された泥の色。外洋は海より濃く
  cratered: "#a39578",
  open_ocean: "#3f6fa3",
};
export const SIDE_COLORS: Record<number, string> = { 0: "#2f6db5", 1: "#c0392b" };

/** 出来上がった浮橋を、橋の印として(ID は道路の区間と同じ「浮橋の ID:a~浮橋の ID:b」、位置は真ん中) */
export function pontoonBridges(pontoons: readonly { id: string; a: Vec2; b: Vec2; done: boolean }[] | undefined): { id: string; x: number; y: number }[] {
  return (pontoons ?? []).filter((p) => p.done).map((p) => ({ id: `${p.id}:a~${p.id}:b`, x: (p.a.x + p.b.x) / 2, y: (p.a.y + p.b.y) / 2 }));
}

const OBSTACLE_NAME: Record<string, string> = { minefield: "地雷原", wire: "鉄条網", ditch: "対戦車壕" };
const MINE_NAME: Record<string, string> = { at: "対戦車", ap: "対人", mixed: "混合" };
/**
 * 指揮区分ごとの色(ユーザー判断:何人かで受け持つとき、担当の部隊を陣営の色と同じ系統の違う色で塗り分ける)。
 * 先頭は陣営の色。経路の下書きの橙(#e67e22)・選択の黄とぶつからない色にした
 */
export const COMMAND_SHADES: Record<number, string[]> = {
  0: ["#2f6db5", "#0e8fa8", "#5b4bc4", "#1b3f7a"],
  1: ["#c0392b", "#8e1f4a", "#d4572a", "#a8326e"],
};

/**
 * 部隊の色:陣営に指揮区分が2つ以上あれば、指揮区分の色。自分が受け持っている(mine)ときは、自分の受け持ちが
 * 陣営の色(先頭)になるよう並べ替える。区分がなければ陣営の色
 */
export function commandColor(
  info: { commands?: { id: string }[] | undefined; unitCommands?: Record<string, string> | undefined },
  unitId: string,
  side: number,
  mine?: string[] | undefined,
): string {
  const base = SIDE_COLORS[side] ?? "#333";
  const cmds = info.commands;
  if (!cmds || cmds.length < 2) return base;
  const id = info.unitCommands?.[unitId] ?? info.unitCommands?.[unitId.split("~")[0]!];
  if (!id) return base;
  const order = mine?.length ? [...cmds.filter((c) => mine.includes(c.id)), ...cmds.filter((c) => !mine.includes(c.id))] : cmds;
  const mineCount = mine?.length ? cmds.filter((c) => mine.includes(c.id)).length : 0;
  const i = order.findIndex((c) => c.id === id);
  const shades = COMMAND_SHADES[side] ?? [base];
  // 自分の受け持ちはどれも陣営の色、仲間は残りの色を順に
  const k = mine?.length ? (i < mineCount ? 0 : 1 + ((i - mineCount) % (shades.length - 1))) : i % shades.length;
  return shades[k] ?? base;
}
/** 地図の倍率の範囲(1m あたりのピクセル)と、ボタン・キー1回の拡大率 */
const MIN_SCALE = 0.005;
const MAX_SCALE = 0.5;
const ZOOM_STEP = 1.25;

/** 地形の画像(1セル = 1ピクセル)。拡大して描く */
/** 見つけた敵の艦を、近いもの(5km の内)どうしでまとめる。代表は空母(なければ ID の若いもの) */
function shipClusters(contacts: readonly ContactView[]): Map<string, { rep: string; size: number; carriers: number }> {
  const ships = contacts.filter((c) => !c.destroyed && c.shipType !== undefined).sort((a, b) => Number(!!b.carrier) - Number(!!a.carrier) || (a.contactId < b.contactId ? -1 : 1));
  const out = new Map<string, { rep: string; size: number; carriers: number }>();
  for (const c of ships) {
    if (out.has(c.contactId)) continue;
    const members = ships.filter((x) => !out.has(x.contactId) && Math.hypot(x.pos.x - c.pos.x, x.pos.y - c.pos.y) <= 5000);
    const g = { rep: c.contactId, size: members.length, carriers: members.filter((x) => x.carrier).length };
    for (const m of members) out.set(m.contactId, g);
  }
  return out;
}

export function terrainImage(rows: string[], legend: Record<string, string>): HTMLCanvasElement {
  const h = rows.length;
  const w = [...(rows[0] ?? "")].length;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  rows.forEach((row, r) =>
    [...row].forEach((ch, col) => {
      g.fillStyle = TERRAIN_COLORS[legend[ch] ?? ""] ?? "#ddd";
      g.fillRect(col, r, 1, 1);
    }),
  );
  return c;
}

/** 決まった値から 0〜1 の擬似乱数を作る(描画のゆらぎ用。毎フレーム同じ形になるように) */
function hash01(n: number): number {
  const x = Math.sin(n * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

/** 爆発の印(着弾のエフェクト)。k は 0〜1 の強さ */
function burst(g: CanvasRenderingContext2D, x: number, y: number, r: number, seed: number, k: number) {
  for (let i = 0; i < 9; i++) {
    const a = hash01(seed + i) * Math.PI * 2;
    const d = Math.sqrt(hash01(seed + i * 7 + 3)) * r;
    const s = 2 + hash01(seed + i * 13) * 4 * k;
    g.beginPath();
    g.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, s, 0, Math.PI * 2);
    g.fill();
  }
}

/** 命中の印(hitfx.ts)が大きな文字で出す出来事 */
const BIG_MARKED = new Set(["destroyed", "routed", "surrendered", "overrun"]);

/** 地図に重ねて出す出来事の短い文字(再生中) */
const EVENT_POPUPS: Partial<Record<string, string>> = {
  contact: "接敵",
  blocked: "阻止された",
  breakthrough: "突破!",
  breached: "突破された",
  assault: "肉薄",
  stormed: "肉薄された",
  encircled: "包囲",
  landed: "上陸",
  surrendered: "投降",
  routed: "潰走",
  rallied: "立ち直り",
  overrun: "蹂躙された",
  destroyed: "壊滅",
  outOfFuel: "燃料切れ",
  fireHalted: "砲撃中止",
  torpedoHit: "被雷",
  missileHit: "誘導弾命中",
  shipDetached: "落伍",
  shipBrokeOff: "戦列離脱",
  tfSortie: "突撃",
  tfReturn: "持ち場へ",
};

/** 離陸前の航空隊の様子(地図に出さない) */
const GROUNDED = new Set(["ready", "spotting", "rearming"]);

/** 再生中に、その航空隊が飛んでいるか:このターンの発進・帰投の出来事から(なければ、ターンの終わりの様子) */
function airborneAt(id: string, endStatus: string, events: readonly { t: number; unitId: string; type: string }[], t: number): boolean {
  let last: string | undefined;
  for (const e of events) {
    if (e.unitId !== id || e.t > t) continue;
    if (e.type === "airLaunched") last = "up";
    else if (e.type === "airReturned") last = "down";
  }
  if (last) return last === "up";
  // t までに発進・帰投していない:この後の最初の出来事が発進なら今は地上、帰投なら今は空。どちらもなければターンの終わりの様子
  const next = events.find((e) => e.unitId === id && e.t > t && (e.type === "airLaunched" || e.type === "airReturned"));
  if (next) return next.type === "airReturned";
  return !GROUNDED.has(endStatus);
}

/** 再生中の速報に流す出来事 */
const TICKER = new Set([
  "torpedoHit",
  "torpedoLaunched",
  "missileLaunched",
  "missileIntercepted",
  "missileDecoyed",
  "missileHit",
  "shipDamage",
  "destroyed",
  "shipDetached",
  "shipBrokeOff",
  "shipScuttled",
  "flagshipChanged",
  "tfSortie",
  "tfSeparated",
  "tfMerged",
  "tfMergeFailed",
  "seaReaction",
  "airStrikeBegan",
  "contact",
  "breakthrough",
  "breached",
  "routed",
  "surrendered",
  "encircled",
  "overrun",
]);
const TICKER_BAD = new Set(["torpedoHit", "missileHit", "shipDamage", "destroyed", "shipDetached", "shipBrokeOff", "shipScuttled", "breached", "routed", "surrendered", "encircled", "overrun"]);

/** 再生中の位置(軌跡を時刻で補間) */
/** 帯(正面幅)の両端(世界座標)。正面(facing)に対して横に伸びる */
function frontEnds(pos: Vec2, facing: number, width: number): [Vec2, Vec2] {
  const r = (facing * Math.PI) / 180;
  const lx = Math.cos(r) * (width / 2);
  const ly = -Math.sin(r) * (width / 2);
  return [
    { x: pos.x - lx, y: pos.y - ly },
    { x: pos.x + lx, y: pos.y + ly },
  ];
}

/** 縮尺バーの長さ(m):画面で maxPx 以下に収まる、1・2・5 × 10^n の最大値 */
function scaleBarM(scale: number, maxPx: number): number {
  const maxM = maxPx / scale;
  const p = Math.pow(10, Math.floor(Math.log10(maxM)));
  return [5, 2, 1].map((k) => k * p).find((m) => m <= maxM) ?? p;
}

function along(track: { t: number; x: number; y: number; facing?: number }[], t: number) {
  if (track.length === 0) return null;
  if (t <= track[0]!.t) return track[0]!;
  for (let i = 1; i < track.length; i++) {
    const a = track[i - 1]!;
    const b = track[i]!;
    if (t <= b.t) {
      const k = (t - a.t) / (b.t - a.t || 1);
      // 向きは近い回り方で補間する(展開した連隊の旋回が滑らかに見えるように)
      const facing = a.facing === undefined || b.facing === undefined ? (b.facing ?? a.facing) : a.facing + ((((b.facing - a.facing) % 360) + 540) % 360 - 180) * k;
      return { t, x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, facing };
    }
  }
  return track[track.length - 1]!;
}

/** 砲撃の観測の見込みの色と文(弾着観測。docs/research/observed-fire.md) */
const OBS_COLOR: Record<FireObservation, string> = { registered: "#2e7d32", ground: "#1565c0", air: "#1565c0", unobserved: "#c0392b" };
const OBS_PREVIEW: Record<FireObservation, string> = {
  registered: "標定した地点(試射なしで当たる)",
  ground: "観測射撃(味方が見ている。数分の試射のあと効力射)",
  air: "観測機の弾着観測(数分の試射のあと効力射)",
  unobserved: "地図射撃(観測なし。着弾が散り、効き目が落ちる)",
};

/** ドラッグで引いた制空の円の半径(1km 単位、3km〜600km) */
function coverRadius(m: number): number {
  return Math.min(600000, Math.max(3000, Math.round(m / 1000) * 1000));
}

export function MapView({ game }: { game: Game }) {
  const { s } = game;
  const info = s.info!;
  const view = s.view!;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 800, h: 600 });
  const widthM = [...(info.map.rows[0] ?? "")].length * info.map.cellSizeM;
  const heightM = info.map.rows.length * info.map.cellSizeM;
  const [cam, setCam] = useState<Camera>(() => fitCamera(widthM, heightM, 800, 600));
  const fitted = useRef(false);
  const [art] = usePref("terrainArt");
  const terrain = useMemo(
    () => (art ? terrainArtImage(info.map.rows, info.map.legend, info.map.cellSizeM, mapLook(info.id, info.map.look)) : terrainImage(info.map.rows, info.map.legend)),
    [info, art],
  );
  const sideIndex = (side: string) => Math.max(0, info.sides.findIndex((x) => x.id === side));
  const enemyColor = SIDE_COLORS[sideIndex(info.mySide) === 0 ? 1 : 0]!;
  const myColor = SIDE_COLORS[sideIndex(info.mySide)]!;
  const unitColorOf = (unitId: string) => commandColor(info, unitId, sideIndex(info.mySide), s.online?.commands);
  // 操作中の状態(押した位置、ドラッグ中の向き、パン、ピンチ)
  const drag = useRef<{ kind: "pan" | "order" | "box" | "face" | "cover"; start: Vec2; sx: number; sy: number; cam: Camera; shift: boolean; air?: string; over?: string; tap?: string } | null>(null);
  /** 制空の円をドラッグで引いている間(CAP2):真ん中・半径・厚さを地図に出す */
  const [coverDrag, setCoverDrag] = useState<{ center: Vec2; radiusM: number; text: string } | null>(null);
  // 索敵の経由点の下書きは、そのターンだけ(次のターンに持ち越さない)
  useEffect(() => {
    for (const [k, d] of airMissionDraft) if (d.route) airMissionDraft.set(k, { ...d, route: undefined });
  }, [view.turn]);
  /** 索敵の経由点を足せなかった理由などの短い知らせ(数秒で消える) */
  const [airNote, setAirNote] = useState<string | null>(null);
  useEffect(() => {
    if (!airNote) return;
    const t = setTimeout(() => setAirNote(null), 3500);
    return () => clearTimeout(t);
  }, [airNote]);
  /** 範囲選択の枠(画面の座標) */
  const [box, setBox] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const [dragFacing, setDragFacing] = useState<{ at: Vec2; facing: number | null } | null>(null);
  /** 砲撃の地点を選んでいる間の、指している地点(観測の見込みを出す) */
  const [fireHover, setFireHover] = useState<Vec2 | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ d: number; scale: number } | null>(null);
  const [showSupply, setShowSupply] = useState(true);
  // 演出(航空機・煙・天候・夜の暗さ・残骸の炎)。ブラウザに覚えておく
  const [flavor, setFlavor] = usePref("flavor");
  const [, setTick] = useState(0);
  const sizeRef = useRef(size);
  sizeRef.current = size;

  /** 地図の中心がマップの外へ出ていかないようにする */
  const clampCam = (c: Camera): Camera => ({
    scale: Math.min(MAX_SCALE, Math.max(MIN_SCALE, c.scale)),
    cx: Math.min(widthM, Math.max(0, c.cx)),
    cy: Math.min(heightM, Math.max(0, c.cy)),
  });
  /** 画面上の点 (px, py) の下の地点を動かさずに、倍率を factor 倍にする */
  const zoomAt = (c: Camera, factor: number, px: number, py: number): Camera => {
    const { w, h } = sizeRef.current;
    const before = toWorld(c, px, py, w, h);
    const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, c.scale * factor));
    return clampCam({ scale, cx: before.x - (px - w / 2) / scale, cy: before.y + (py - h / 2) / scale });
  };
  /** 画面のピクセルで (dx, dy) だけ見る範囲を動かす(右・下が正) */
  const panBy = (c: Camera, dx: number, dy: number): Camera => clampCam({ ...c, cx: c.cx + dx / c.scale, cy: c.cy - dy / c.scale });

  // ホイール:そのままならスクロール(パン)、Ctrl/⌘ を押しながら(トラックパッドのピンチも)なら拡大縮小。
  // ブラウザ自体の拡大やページのスクロールを止めるため、passive でない native のリスナーで受ける
  useEffect(() => {
    const el = canvasRef.current!;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? sizeRef.current.h : 1;
      const dx = e.deltaX * unit;
      const dy = e.deltaY * unit;
      if (e.ctrlKey || e.metaKey) {
        const r = el.getBoundingClientRect();
        // マウスのホイール1目盛り(約100)で 1.25 倍ほど。トラックパッドのピンチは小さな値が続けて来る
        setCam((c) => zoomAt(c, Math.exp(-Math.max(-50, Math.min(50, dy)) * 0.0045), e.clientX - r.left, e.clientY - r.top));
      } else if (e.shiftKey && dx === 0) {
        setCam((c) => panBy(c, dy, 0));
      } else {
        setCam((c) => panBy(c, dx, dy));
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [widthM, heightM]);

  // 矢印キー・WASD でスクロール、+ / - で拡大縮小(入力欄にいるときは効かない)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "SELECT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const { w, h } = sizeRef.current;
      const step = e.shiftKey ? 0.5 : 0.2;
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      const move: Record<string, [number, number]> = {
        ArrowLeft: [-w * step, 0], a: [-w * step, 0],
        ArrowRight: [w * step, 0], d: [w * step, 0],
        ArrowUp: [0, -h * step], w: [0, -h * step],
        ArrowDown: [0, h * step], s: [0, h * step],
      };
      if (move[k]) {
        e.preventDefault();
        const [dx, dy] = move[k]!;
        setCam((c) => panBy(c, dx, dy));
      } else if (k === "+" || k === "=" || k === ";") {
        setCam((c) => zoomAt(c, ZOOM_STEP, w / 2, h / 2));
      } else if (k === "-") {
        setCam((c) => zoomAt(c, 1 / ZOOM_STEP, w / 2, h / 2));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [widthM, heightM]);

  useEffect(() => {
    const el = wrapRef.current!;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      setSize({ w: Math.max(100, r.width), h: Math.max(100, r.height) });
      if (!fitted.current) {
        setCam(fitCamera(widthM, heightM, r.width, r.height));
        fitted.current = true;
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [widthM, heightM]);

  // 再生で飛ばす編隊(ターンごとに1回組み立てる)。自軍の機は自軍の後方(敵から離れる向き)から来る
  const sorties = useMemo(() => {
    const rp = s.last?.replay;
    if (!rp) return [];
    const anyTrack = Object.values(rp.own)[0];
    const tStart = anyTrack?.[0]?.t ?? 0;
    const tEnd = anyTrack?.[anyTrack.length - 1]?.t ?? tStart;
    const mean = (ps: Vec2[]) => (ps.length ? { x: ps.reduce((a, p) => a + p.x, 0) / ps.length, y: ps.reduce((a, p) => a + p.y, 0) / ps.length } : null);
    const mine = mean(view.own.filter((u) => !u.air).map((u) => u.pos)) ?? { x: widthM / 2, y: heightM / 2 };
    const theirs = mean(view.contacts.filter((c) => !c.destroyed).map((c) => c.pos)) ?? { x: widthM / 2, y: heightM / 2 };
    let home = { x: mine.x - theirs.x, y: mine.y - theirs.y };
    const l = Math.hypot(home.x, home.y);
    home = l > 1 ? { x: home.x / l, y: home.y / l } : { x: 0, y: -1 };
    const { cols, rows } = info.airSectors;
    const sector = (key: string) => {
      const [c, r] = key.split(",").map(Number) as [number, number];
      const w0 = widthM / cols;
      const h0 = heightM / rows;
      return { c: { x: (c + 0.5) * w0, y: (r + 0.5) * h0 }, w: w0, h: h0 };
    };
    return buildSorties({ rp, tStart, tEnd, home, widthM, heightM, sector });
  }, [s.last]);
  // 航空司令部の編隊の場面(出来事ごとの通り抜け・空戦。ターンごとに1回組み立てる)
  const airShow = useMemo(() => {
    const rp = s.last?.replay;
    if (!rp?.flights?.length) return null;
    return buildAirShow(rp, groundReplayMs(rp), (own, mission, n) => (own ? `${AIR_MISSION_NAME[mission] ?? ""} ${n}機` : `${n}機`));
  }, [s.last]);
  const airShown = useMemo(() => {
    const rp = s.last?.replay;
    return rp && airShow ? { ...rp, impacts: retimeAirImpacts(rp, airShow), hitMarks: retimeAirHitMarks(rp, airShow) } : null;
  }, [s.last, airShow]);

  // 作戦フェイズでも、降るもの・霧・燃える残骸があれば少しずつ動かす(1秒に12回ほど描き直す)
  const ambient = flavor && s.phase !== "replay" && (["rain", "snow", "fog"].includes(view.weather) || view.contacts.some((c) => c.destroyed) || (s.last?.replay.events.some((e) => e.type === "destroyed") ?? false));
  useEffect(() => {
    if (!ambient) return;
    const id = window.setInterval(() => setTick((n) => n + 1), 80);
    return () => window.clearInterval(id);
  }, [ambient]);

  // ---- 描画 ----
  useEffect(() => {
    const c = canvasRef.current!;
    const dpr = window.devicePixelRatio || 1;
    c.width = size.w * dpr;
    c.height = size.h * dpr;
    const g = c.getContext("2d")!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const { w, h } = size;
    const S = (p: Vec2) => toScreen(cam, p, w, h);
    // 自軍部隊の正面幅(展開済みのときだけ。戦力がしきい値を割ると縮む)
    const fr = info.frontage;
    /** 効果の出ている姿勢(切替中は標準) */
    const stanceNow = (u: OwnUnitView) => {
      const st = info.stances.find((x) => x.id === (u.pendingStance !== null ? info.defaultStance : u.stance));
      // 包囲されている間の形(死守は輪になる)
      return st?.whenEncircled && u.encircledTurns > 0 ? { ...st, ...st.whenEncircled } : st;
    };
    const ownFrontage = (u: OwnUnitView) =>
      u.formation !== "deployed"
        ? 0
        : (fr.byToe[u.toe] ?? 0) * (u.strength < fr.reducedBelowStrength ? fr.reducedMultiplier : 1) * (stanceNow(u)?.frontageMultiplier ?? 1);
    /** 空域の四角(世界座標)。キーは "列,行"(西・南から0) */
    const sectorRect = (key: string) => {
      const [c, r] = key.split(",").map(Number) as [number, number];
      const { cols, rows } = info.airSectors;
      const w0 = widthM / cols;
      const h0 = heightM / rows;
      const a = S({ x: c * w0, y: (r + 1) * h0 });
      const b = S({ x: (c + 1) * w0, y: r * h0 });
      return { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y };
    };
    const sectorKeyOf = (p: Vec2) => {
      const { cols, rows } = info.airSectors;
      const c = Math.min(cols - 1, Math.max(0, Math.floor((p.x / widthM) * cols)));
      const r = Math.min(rows - 1, Math.max(0, Math.floor((p.y / heightM) * rows)));
      return `${c},${r}`;
    };
    /** 帯(正面幅)を描く。shape が wedge なら正面へ尖った小さな三角形(突撃隊形)、ring なら円(全周防御) */
    const drawFront = (pos: Vec2, facing: number, width: number, color: string, alpha: number, shape: "line" | "wedge" | "ring" = "line") => {
      if (width <= 0) return;
      if (shape !== "line") {
        // 塗りつぶして描く(縁は細く濃く)
        g.globalAlpha = alpha * 0.75;
        g.fillStyle = color;
        g.strokeStyle = color;
        g.lineWidth = 1.5;
        g.beginPath();
        if (shape === "ring") {
          const c = S(pos);
          g.arc(c.x, c.y, Math.max(6, (width / 2) * cam.scale), 0, Math.PI * 2);
        } else {
          const r = (facing * Math.PI) / 180;
          const ahead = { x: Math.sin(r), y: Math.cos(r) };
          const side = { x: Math.cos(r), y: -Math.sin(r) };
          const len = width * 0.9;
          const tip = S({ x: pos.x + ahead.x * len * 0.6, y: pos.y + ahead.y * len * 0.6 });
          const l = S({ x: pos.x - ahead.x * len * 0.4 - side.x * width / 2, y: pos.y - ahead.y * len * 0.4 - side.y * width / 2 });
          const rr = S({ x: pos.x - ahead.x * len * 0.4 + side.x * width / 2, y: pos.y - ahead.y * len * 0.4 + side.y * width / 2 });
          g.moveTo(tip.x, tip.y);
          g.lineTo(l.x, l.y);
          g.lineTo(rr.x, rr.y);
          g.closePath();
        }
        g.fill();
        g.globalAlpha = Math.min(1, alpha * 1.4);
        g.stroke();
        g.globalAlpha = 1;
        return;
      }
      const [a, b] = frontEnds(pos, facing, width).map(S) as [Vec2, Vec2];
      g.globalAlpha = alpha;
      g.strokeStyle = color;
      g.lineWidth = Math.max(4, 120 * cam.scale);
      g.lineCap = "butt";
      g.beginPath();
      g.moveTo(a.x, a.y);
      g.lineTo(b.x, b.y);
      g.stroke();
      g.globalAlpha = 1;
    };
    g.fillStyle = "#cfd6dc";
    g.fillRect(0, 0, w, h);

    const replaying = s.phase === "replay" && s.last;
    // 盤上の機の攻撃の着弾は、航空の場面の投弾の時刻に合わせ直したもの(airShown)
    const rp = airShown ?? s.last?.replay;
    const anyTrack = rp ? Object.values(rp.own)[0] : undefined;
    const tStart = anyTrack?.[0]?.t ?? 0;
    const tEnd = anyTrack?.[anyTrack.length - 1]?.t ?? tStart;
    /** 小ステップの長さ(秒)。昼は1分、夜は5分 */
    const stepSec = anyTrack && anyTrack.length > 1 ? anyTrack[1]!.t - anyTrack[0]!.t : 60;
    const replayT = replaying ? tStart + (tEnd - tStart) * s.replayProgress : 0;
    /** 演出の時計(ミリ秒) */
    const now = performance.now();
    const fx = { g, S, t: replayT, ownColor: myColor, enemyColor };

    // 地形
    const tl = S({ x: 0, y: heightM });
    g.imageSmoothingEnabled = art;
    g.drawImage(terrain, tl.x, tl.y, widthM * cam.scale, heightM * cam.scale);
    // 地図の外の自軍の飛行場:地図の真ん中から飛行場へ向かう線が地図の縁と交わる所に印と名前・距離
    {
      const fields = new Map<string, { name: string; distanceM: number; pos: Vec2 }>();
      for (const u of view.own) if (u.air?.airfield && u.air.basePos && u.strength > 0) fields.set(u.air.airfield.name, { name: u.air.airfield.name, distanceM: u.air.airfield.distanceM, pos: u.air.basePos });
      const placed: { x: number; y: number; w: number }[] = [];
      for (const f of fields.values()) {
        const cx = widthM / 2;
        const cy = heightM / 2;
        const dx = f.pos.x - cx;
        const dy = f.pos.y - cy;
        const k = Math.min(dx !== 0 ? Math.abs(cx / dx) : Infinity, dy !== 0 ? Math.abs(cy / dy) : Infinity, 1);
        const p = S({ x: cx + dx * k, y: cy + dy * k });
        const toward = Math.atan2(-(dy), dx);
        g.save();
        g.translate(p.x, p.y);
        g.rotate(toward);
        g.fillStyle = myColor;
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(-14, -8);
        g.lineTo(-14, 8);
        g.closePath();
        g.fill();
        g.restore();
        g.fillStyle = "#fff";
        g.strokeStyle = "rgba(0,0,0,0.7)";
        g.lineWidth = 3;
        g.font = "12px sans-serif";
        const text = `✈ ${f.name} ${Math.round(f.distanceM / 1000)}km`;
        const tw = g.measureText(text).width;
        const tx = Math.min(w - tw - 4, Math.max(4, p.x - tw / 2));
        let ty = Math.min(h - 6, Math.max(14, p.y + (dy > 0 ? 30 : -20)));
        // ほかの飛行場の名前と重なれば、内側へずらす
        while (placed.some((b) => Math.abs(b.y - ty) < 15 && tx < b.x + b.w && b.x < tx + tw)) ty += dy > 0 ? 15 : -15;
        placed.push({ x: tx, y: ty, w: tw });
        g.strokeText(text, tx, ty);
        g.fillText(text, tx, ty);
      }
    }
    // 地面の積雪・ぬかるみ
    if (flavor) drawGround(g, tl.x, tl.y, widthM * cam.scale, heightM * cam.scale, view.ground);
    // 霧・曇り・雨のかすみ(地形の上だけ。部隊と印は読めるままに)
    if (flavor) drawHaze(g, w, h, view.weather, now);
    // 夜・暗い時間の暗さ(地形の上だけ)。再生中は、発砲・着弾・照明弾の光で周りが明るく見える
    const dark = view.phase === "night" ? 0.45 : info.darkTurns.some((d) => view.turn >= d.from && view.turn <= d.to) ? 0.35 : 0;
    if (flavor && dark > 0) {
      const lights: { x: number; y: number; r: number; k: number }[] = [];
      if (rp && replaying) {
        for (const sh of rp.shots) {
          const age = replayT - sh.t;
          if (age < 0 || age > stepSec * 0.6) continue;
          const k = 1 - age / (stepSec * 0.6);
          lights.push({ ...S(sh.from), r: 26, k: 0.6 * k });
          // 照明弾:撃ち合いのところどころで打ち上がり、しばらく広く照らす
          if (h01(sh.t * 0.37 + sh.from.x) < 0.06) lights.push({ ...S(sh.to), r: Math.max(40, 600 * cam.scale), k: 0.9 * k });
        }
        for (const im of rp.impacts) {
          const age = replayT - im.t;
          if (age < 0 || age > stepSec) continue;
          lights.push({ ...S(im), r: Math.max(30, im.radiusM * cam.scale * 1.8), k: 1 - age / stepSec });
        }
      }
      drawDarkness(g, w, h, dark, lights);
    }


    // 道路
    g.strokeStyle = "#6b5a45";
    g.lineWidth = Math.max(1.5, 30 * cam.scale);
    for (const e of info.roads.edges) {
      const a = S(info.roads.nodes[e.from]!);
      const b = S(info.roads.nodes[e.to]!);
      g.beginPath();
      g.moveTo(a.x, a.y);
      g.lineTo(b.x, b.y);
      g.stroke();
    }

    // 橋:無事は茶の欄干、壊れた橋は赤い×、自陣営が修理中なら進み具合。爆破・修理の要請中は橙の丸
    const pendingBridge = new Map(s.hq.filter((c) => c.type === "demolishBridge" || c.type === "repairBridge").map((c) => [(c as { bridgeId: string }).bridgeId, c.type]));
    // 浮橋:出来上がったものは道路の太さの茶の板、作りかけ(自陣営だけ見える)は点線と進み具合
    for (const p of view.pontoons ?? []) {
      const a = S(p.a);
      const b = S(p.b);
      g.strokeStyle = p.done ? "#6d4c2f" : "#a1887f";
      g.lineWidth = Math.max(3, 60 * cam.scale);
      if (!p.done) g.setLineDash([6, 4]);
      g.beginPath();
      g.moveTo(a.x, a.y);
      g.lineTo(b.x, b.y);
      g.stroke();
      g.setLineDash([]);
      g.fillStyle = "#4e342e";
      g.font = "11px sans-serif";
      const work = (view.engineerWorks ?? []).find((w) => w.obstacleId === p.id);
      const need = info.engineering?.bridgingManHoursPer100m ? (Math.hypot(p.b.x - p.a.x, p.b.y - p.a.y) / 100) * info.engineering.bridgingManHoursPer100m : 0;
      const pct = need > 0 ? ` ${Math.min(99, Math.floor((p.doneManHours / need) * 100))}%` : "";
      const label = p.done ? "浮橋" : `浮橋(架橋中${pct}${work ? "" : "・止まっている"})`;
      g.fillText(label, (a.x + b.x) / 2 + 6, (a.y + b.y) / 2 - 6);
    }
    for (const b of [...info.bridges, ...pontoonBridges(view.pontoons)]) {
      const p = S(b);
      const st = view.bridges[b.id];
      const r = Math.max(5, 90 * cam.scale);
      g.lineWidth = 2;
      if (st?.destroyed) {
        g.strokeStyle = "#c0392b";
        g.beginPath();
        g.moveTo(p.x - r, p.y - r);
        g.lineTo(p.x + r, p.y + r);
        g.moveTo(p.x + r, p.y - r);
        g.lineTo(p.x - r, p.y + r);
        g.stroke();
        if (st.repairSec !== undefined) {
          g.fillStyle = "#d35400";
          g.font = "11px sans-serif";
          g.fillText(`修理 ${Math.round((st.repairSec / (info.bridgeRules.repairHours * 3600)) * 100)}%`, p.x + r + 3, p.y + 4);
        }
      } else {
        g.strokeStyle = "#3e2f1f";
        g.strokeRect(p.x - r, p.y - r * 0.6, r * 2, r * 1.2);
      }
      const pend = pendingBridge.get(b.id);
      if (pend) {
        g.strokeStyle = "#e67e22";
        g.setLineDash([3, 2]);
        g.beginPath();
        g.arc(p.x, p.y, r + 6, 0, Math.PI * 2);
        g.stroke();
        g.setLineDash([]);
        g.fillStyle = "#e67e22";
        g.font = "11px sans-serif";
        g.fillText(pend === "demolishBridge" ? "爆破(要請中)" : "修理(要請中)", p.x + r + 8, p.y - r - 2);
      }
    }

    // 障害物:自陣営のもの(陣営の色)と、知っている敵のもの(敵の色)。出来た所は実線、まだの所は薄い点線。
    // 地雷原は線に沿った小さな×、鉄条網はぎざぎざ、対戦車壕は太い線。啓開した通路は緑の切れ目
    for (const o of view.obstacles ?? []) {
      const mine = o.side === info.mySide;
      const color = mine ? myColor : enemyColor;
      const a = S(o.a);
      const end = S(builtEnd(o));
      const b = S(o.b);
      const len = obstacleLength(o);
      if (mine && o.builtM < len - 1) {
        g.strokeStyle = color;
        g.globalAlpha = 0.4;
        g.lineWidth = 1;
        g.setLineDash([4, 4]);
        g.beginPath();
        g.moveTo(end.x, end.y);
        g.lineTo(b.x, b.y);
        g.stroke();
        g.setLineDash([]);
        g.globalAlpha = 1;
      }
      if (o.builtM <= 0) continue;
      g.strokeStyle = color;
      g.lineWidth = o.kind === "ditch" ? Math.max(3, 40 * cam.scale) : 1.5;
      g.beginPath();
      g.moveTo(a.x, a.y);
      g.lineTo(end.x, end.y);
      g.stroke();
      const dx = end.x - a.x;
      const dy = end.y - a.y;
      const L = Math.hypot(dx, dy);
      if (L > 1 && o.kind !== "ditch") {
        const ux = dx / L;
        const uy = dy / L;
        const step = 10;
        g.lineWidth = 1.2;
        g.beginPath();
        for (let t = step / 2; t < L; t += step) {
          const x = a.x + ux * t;
          const y = a.y + uy * t;
          if (o.kind === "minefield") {
            g.moveTo(x - 2.5, y - 2.5);
            g.lineTo(x + 2.5, y + 2.5);
            g.moveTo(x + 2.5, y - 2.5);
            g.lineTo(x - 2.5, y + 2.5);
          } else {
            g.moveTo(x - uy * 4, y + ux * 4);
            g.lineTo(x + uy * 4, y - ux * 4);
          }
        }
        g.stroke();
      }
      for (const l of o.lanes) {
        const q = S(l);
        g.fillStyle = "#2e7d32";
        g.beginPath();
        g.arc(q.x, q.y, Math.max(4, (info.engineering?.laneRadiusM ?? 60) * cam.scale), 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = color;
      g.font = "11px sans-serif";
      const name = `${o.kind === "minefield" && o.mines ? MINE_NAME[o.mines] : ""}${OBSTACLE_NAME[o.kind] ?? o.kind}`;
      g.fillText(mine && o.builtM < len - 1 ? `${name} ${Math.round((o.builtM / len) * 100)}%` : name, (a.x + end.x) / 2 + 6, (a.y + end.y) / 2 + 14);
    }
    // 工兵の作業:作業中の部隊から作業の地点へ細い線
    for (const w of view.engineerWorks ?? []) {
      const u = view.own.find((x) => x.id === w.unitId);
      const o = (view.obstacles ?? []).find((x) => x.id === w.obstacleId);
      const p = (view.pontoons ?? []).find((x) => x.id === w.obstacleId);
      const at = w.at ?? (o ? nearestOnSegment(u?.pos ?? o.a, o.a, o.b).point : p?.a);
      if (!u || !at) continue;
      const q = S(u.pos);
      const r = S(at);
      g.strokeStyle = "#795548";
      g.lineWidth = 1;
      g.setLineDash([2, 3]);
      g.beginPath();
      g.moveTo(q.x, q.y);
      g.lineTo(r.x, r.y);
      g.stroke();
      g.setLineDash([]);
      // 浮橋は橋の側に進み具合を書くので、ここには書かない
      if (w.kind === "bridge") continue;
      g.fillStyle = "#795548";
      g.font = "11px sans-serif";
      g.fillText(w.kind === "breach" ? "啓開中" : "作業中", r.x + 5, r.y - 5);
    }
    // 頼んだ工兵の作業(このターン):橙の点線
    for (const c of s.hq) {
      if (c.type !== "layMines" && c.type !== "buildObstacle" && c.type !== "bridgeRiver" && c.type !== "breachObstacle") continue;
      g.strokeStyle = "#e67e22";
      g.lineWidth = 2;
      g.setLineDash([5, 3]);
      g.beginPath();
      if (c.type === "breachObstacle") {
        const q = S(c.at);
        g.arc(q.x, q.y, 8, 0, Math.PI * 2);
      } else {
        const a = S(c.from);
        const b = S(c.to);
        g.moveTo(a.x, a.y);
        g.lineTo(b.x, b.y);
      }
      g.stroke();
      g.setLineDash([]);
    }
    // 工兵の線を引いている間:作業する部隊の届く範囲と、1回目に押した点
    if (s.targeting?.kind === "engineerLine" || s.targeting?.kind === "breachObstacle") {
      const t = s.targeting;
      const src = view.own.find((x) => x.id === t.unitId);
      if (src && info.engineering) {
        const p = S(src.pos);
        g.strokeStyle = "#795548";
        g.setLineDash([6, 4]);
        g.beginPath();
        g.arc(p.x, p.y, info.engineering.workRangeM * cam.scale, 0, Math.PI * 2);
        g.stroke();
        g.setLineDash([]);
      }
      if (t.kind === "engineerLine" && t.from) {
        const q = S(t.from);
        g.fillStyle = "#e67e22";
        g.beginPath();
        g.arc(q.x, q.y, 5, 0, Math.PI * 2);
        g.fill();
        // 引いている線と長さ(長すぎ・短すぎは赤。障害物は上限で切る)
        if (fireHover && info.engineering) {
          const { end, len, ok } = engineerLineEnd(t, fireHover, info.engineering);
          const r = S(end);
          g.strokeStyle = ok ? "#e67e22" : "#c0392b";
          g.lineWidth = 2;
          g.setLineDash([8, 4]);
          g.beginPath();
          g.moveTo(q.x, q.y);
          g.lineTo(r.x, r.y);
          g.stroke();
          g.setLineDash([]);
          g.lineWidth = 1;
          g.font = "12px sans-serif";
          g.fillStyle = ok ? "#6d4c41" : "#c0392b";
          g.fillText(`${Math.round(len)}m`, r.x + 8, r.y - 6);
        }
      }
    }

    // 空域ごとの制空権(航空戦力があり、空が争われているときだけ):自陣営の割合を、空域の隅に。劣勢の空域は赤く薄く塗る。
    // どの空域も自陣営が握っている(100%)あいだは、区切りも数字も出さない(地図が見づらくなるため。平均は上の帯に出る)
    const contestedAir = view.airControl.some((ctl) => ctl < 0.995);
    if ((info.air.fighters || info.air.strike) && contestedAir) {
      const { cols, rows } = info.airSectors;
      g.font = "11px sans-serif";
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const q = sectorRect(`${c},${r}`);
          const ctl = view.airControl[r * cols + c] ?? 0;
          if (ctl < 0.5) {
            g.fillStyle = `rgba(192,57,43,${(0.5 - ctl) * 0.25})`;
            g.fillRect(q.x, q.y, q.w, q.h);
          }
          g.strokeStyle = "#0002";
          g.lineWidth = 1;
          g.setLineDash([4, 6]);
          g.strokeRect(q.x, q.y, q.w, q.h);
          g.setLineDash([]);
          if (ctl < 0.995) {
            g.fillStyle = ctl >= 0.5 ? "#1565c0" : "#c0392b";
            g.fillText(`制空 ${Math.round(ctl * 100)}%`, q.x + 6, q.y + 15);
          }
        }
      }
    }

    // 補給路(自軍だけ):集積所から道路をたどって、各部隊が道路に出るノードまで(緑)。
    // 道路から部隊までは細い点線。選んだ部隊の補給路は太く。補給路を断たれた部隊は赤い破線の円
    if (showSupply && s.phase !== "replay" && view.depots.length > 0) {
      const usage = new Map<number, number>();
      for (const r of Object.values(view.supplyRoutes)) for (const i of r.edges) usage.set(i, (usage.get(i) ?? 0) + 1);
      const selRoute = s.selected ? view.supplyRoutes[s.selected] : undefined;
      g.lineCap = "round";
      for (const [i, n] of usage) {
        const e = info.roads.edges[i];
        if (!e) continue;
        const a = S(info.roads.nodes[e.from]!);
        const b = S(info.roads.nodes[e.to]!);
        const sel = selRoute?.edges.includes(i);
        g.strokeStyle = sel ? "#1b8a3a" : "#2ecc71aa";
        g.lineWidth = (sel ? 7 : 3) + Math.min(4, n - 1);
        g.beginPath();
        g.moveTo(a.x, a.y);
        g.lineTo(b.x, b.y);
        g.stroke();
      }
      g.lineCap = "butt";
      for (const u of view.own) {
        const r = view.supplyRoutes[u.id];
        const p = S(u.pos);
        if (r) {
          const q = S(info.roads.nodes[r.accessNodeId]!);
          g.strokeStyle = s.selected === u.id ? "#1b8a3a" : "#2ecc71aa";
          g.lineWidth = s.selected === u.id ? 2 : 1.5;
          g.setLineDash([2, 3]);
          g.beginPath();
          g.moveTo(q.x, q.y);
          g.lineTo(p.x, p.y);
          g.stroke();
          g.setLineDash([]);
        } else if (u.strength > 0 && !isShip(u) && !isAir(u)) {
          g.strokeStyle = "#c0392b";
          g.lineWidth = 2;
          g.setLineDash([4, 3]);
          g.beginPath();
          g.arc(p.x, p.y, 22, 0, Math.PI * 2);
          g.stroke();
          g.setLineDash([]);
        }
      }
    }
    // 自軍の脱出路(開いているものだけ)
    for (const e of info.escape.routes) {
      if (view.turn < e.fromTurn) continue;
      // 地図の端の脱出路(海戦:自陣営の後ろの端):端に沿った帯
      if (e.edge) {
        const d = e.depthM ?? info.escape.radiusM;
        const [a, b] =
          e.edge === "west" ? [{ x: 0, y: heightM }, { x: d, y: 0 }] : e.edge === "east" ? [{ x: widthM - d, y: heightM }, { x: widthM, y: 0 }] : e.edge === "south" ? [{ x: 0, y: d }, { x: widthM, y: 0 }] : [{ x: 0, y: heightM }, { x: widthM, y: heightM - d }];
        const pa = S(a);
        const pb = S(b);
        g.save();
        g.fillStyle = "rgba(46, 204, 113, 0.18)";
        g.strokeStyle = "#1b8a3a";
        g.lineWidth = 2;
        g.setLineDash([8, 5]);
        g.fillRect(pa.x, pa.y, pb.x - pa.x, pb.y - pa.y);
        g.strokeRect(pa.x, pa.y, pb.x - pa.x, pb.y - pa.y);
        g.setLineDash([]);
        g.font = "bold 12px sans-serif";
        g.fillStyle = "#0b4d1f";
        const mid = S({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
        g.fillText("脱出路", mid.x - 18, mid.y);
        g.restore();
        continue;
      }
      const p = S(e);
      const r = info.escape.radiusM * cam.scale;
      g.save();
      g.strokeStyle = "#1b8a3a";
      g.fillStyle = "rgba(46, 204, 113, 0.15)";
      g.lineWidth = 2.5;
      g.setLineDash([8, 5]);
      g.beginPath();
      g.arc(p.x, p.y, Math.max(10, r), 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.setLineDash([]);
      g.font = "bold 12px sans-serif";
      g.fillStyle = "#0b4d1f";
      g.fillText("脱出路", p.x - 18, p.y - Math.max(10, r) - 4);
      g.restore();
    }
    // 自軍の集積所(在庫つき)
    for (const d of view.depots) {
      const node = info.roads.nodes[d.nodeId];
      if (!node) continue;
      const p = S(node);
      const empty = d.ammoT <= 0 && d.fuelT <= 0;
      g.fillStyle = empty ? "#999" : "#1b8a3a";
      g.strokeStyle = "#111";
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(p.x, p.y - 9);
      g.lineTo(p.x + 9, p.y);
      g.lineTo(p.x, p.y + 9);
      g.lineTo(p.x - 9, p.y);
      g.closePath();
      g.fill();
      g.stroke();
      g.font = "11px sans-serif";
      g.fillStyle = "#0b4d1f";
      // 1日に入ってくる量があれば添える(後方からの補給。ユーザー判断 2026-12)
      // 弾薬と砲弾は同じ在庫から出す(resupply.ts)
      const inflow = d.ammoPerDayT || d.fuelPerDayT ? ` (1日に +${Math.round(d.ammoPerDayT ?? 0)}t・+${Math.round(d.fuelPerDayT ?? 0)}t)` : "";
      g.fillText(`集積所 弾薬・砲弾${Math.round(d.ammoT)}t 燃料${Math.round(d.fuelT)}t${inflow}`, p.x + 11, p.y + 4);
    }

    // スコールと煙幕(目で見るのをさえぎる雲)
    for (const q of info.squalls ?? []) {
      const p = S(q);
      g.beginPath();
      g.arc(p.x, p.y, q.radiusM * cam.scale, 0, Math.PI * 2);
      g.fillStyle = "rgba(90, 110, 140, 0.22)";
      g.fill();
    }
    for (const c of view.smoke ?? []) {
      const p = S(c);
      g.beginPath();
      g.arc(p.x, p.y, Math.max(3, (info.smokeRadiusM ?? 600) * cam.scale), 0, Math.PI * 2);
      g.fillStyle = "rgba(120, 120, 120, 0.28)";
      g.fill();
    }

    // 地名(戦役の海戦の近くの陸の地域など。表示だけ)
    if (info.map.places?.length) {
      g.font = "bold 13px sans-serif";
      g.textAlign = "center";
      g.lineWidth = 3;
      g.strokeStyle = "rgba(255,250,235,0.85)";
      g.fillStyle = "#3b2f1c";
      for (const pl of info.map.places) {
        const p = S(pl);
        g.strokeText(pl.name, p.x, p.y + 4);
        g.fillText(pl.name, p.x, p.y + 4);
      }
      g.textAlign = "left";
    }

    // 目標(保持陣営の色)
    g.font = "12px sans-serif";
    for (const o of info.objectives) {
      const p = S(o);
      const holder = view.objectives[o.id];
      g.beginPath();
      g.arc(p.x, p.y, Math.max(6, o.radiusM * cam.scale), 0, Math.PI * 2);
      g.strokeStyle = holder ? SIDE_COLORS[sideIndex(holder)]! : "#555";
      g.lineWidth = 2;
      g.setLineDash([4, 3]);
      g.stroke();
      g.setLineDash([]);
      g.fillStyle = "#222";
      g.fillText(`${o.name}${o.weight > 1 ? `(${o.weight})` : ""}`, p.x + 8, p.y - 8);
    }

    // 予約済み・下書きの司令部コマンド
    // 同じ地点に印が重なったら、文字を1行ずつ上にずらす
    const labelRows = new Map<string, number>();
    const ring = (p: Vec2, r: number, color: string, label: string) => {
      const q = S(p);
      g.beginPath();
      g.arc(q.x, q.y, Math.max(5, r * cam.scale), 0, Math.PI * 2);
      g.fillStyle = color + "33";
      g.fill();
      g.strokeStyle = color;
      g.stroke();
      // 文字は円の上に出す(着弾した地点の文字は円の下、再生中の着弾は右に出して重ならないようにする)
      g.fillStyle = color;
      const key = `${Math.round(q.x / 8)}:${Math.round(q.y / 8)}`;
      const row = labelRows.get(key) ?? 0;
      labelRows.set(key, row + 1);
      g.fillText(label, q.x - g.measureText(label).width / 2, q.y - Math.max(5, r * cam.scale) - 10 - row * 14);
    };
    /** 部隊ごとの斥候の進出距離(サーバーが部隊ごとに出す。古い試合はルールパックの一律の長さ) */
    const patrolRangeOfUnit = (id: string) => view.patrolRanges?.[id] ?? info.ranges.patrolRangeM;
    /** 斥候の進む距離:選んだ地点までを進出距離で切り詰める */
    const patrolReach = (id: string, from: Vec2, to: Vec2) => (view.patrolRanges ? Math.min(patrolRangeOfUnit(id), Math.hypot(to.x - from.x, to.y - from.y)) : info.ranges.patrolRangeM);
    /** 斥候の扇形:部隊を要に、選んだ地点の方向へ(長さは選んだ地点まで・進出距離まで、半角はルールパック) */
    const sector = (from: Vec2, toward: Vec2, color: string, label: string, reachM = info.ranges.patrolRangeM) => {
      const q = S(from);
      const b = Math.atan2(toward.x - from.x, toward.y - from.y);
      const half = (info.ranges.patrolHalfAngleDeg * Math.PI) / 180;
      const r = reachM * cam.scale;
      // 画面の角度は東が0で時計回り(北の方位0は −90度)
      const mid = b - Math.PI / 2;
      g.beginPath();
      g.moveTo(q.x, q.y);
      g.arc(q.x, q.y, r, mid - half, mid + half);
      g.closePath();
      g.fillStyle = color + "22";
      g.fill();
      g.strokeStyle = color;
      g.stroke();
      g.fillStyle = color;
      g.fillText(label, q.x + Math.cos(mid) * r * 0.6, q.y + Math.sin(mid) * r * 0.6);
    };
    /** 照準の印(砲撃・空襲の着弾予定地) */
    const crosshair = (p: Vec2, r: number, color: string) => {
      const q = S(p);
      const rr = Math.max(8, r * cam.scale);
      g.strokeStyle = color;
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(q.x - rr - 6, q.y);
      g.lineTo(q.x - rr * 0.4, q.y);
      g.moveTo(q.x + rr * 0.4, q.y);
      g.lineTo(q.x + rr + 6, q.y);
      g.moveTo(q.x, q.y - rr - 6);
      g.lineTo(q.x, q.y - rr * 0.4);
      g.moveTo(q.x, q.y + rr * 0.4);
      g.lineTo(q.x, q.y + rr + 6);
      g.stroke();
    };
    for (const m of view.fireMissions) {
      ring(m.target, info.ranges.indirectImpactRadiusM, "#a35200", "砲撃(このターンに着弾)");
      crosshair(m.target, info.ranges.indirectImpactRadiusM, "#a35200");
    }
    // 弾着観測:砲撃の地点を選んでいる間は、標定した地点と、指している地点の観測の見込みを出す
    const fo = info.fireObservation;
    if (fo && !replaying && s.targeting?.kind === "fireMission") {
      for (const p of view.registrations ?? []) {
        const q = S(p);
        const rr = Math.max(4, fo.registrationRadiusM * cam.scale);
        g.strokeStyle = OBS_COLOR.registered;
        g.setLineDash([3, 3]);
        g.beginPath();
        g.arc(q.x, q.y, rr, 0, Math.PI * 2);
        g.stroke();
        g.setLineDash([]);
        g.beginPath();
        g.arc(q.x, q.y, 3, 0, Math.PI * 2);
        g.fillStyle = OBS_COLOR.registered;
        g.fill();
      }
      if (fireHover) {
        const kind = previewFireObservation(view, fireHover, fo);
        // 連絡の決まり:観測射撃なら、目標にいちばん近い自軍の部隊からの修正の遅れ(伝令)の見込みを添える
        const late = kind === "ground" ? previewCommsDelay(view, fireHover) : null;
        ring(fireHover, fo.impactRadiusM, OBS_COLOR[kind], OBS_PREVIEW[kind] + (late && late.delayMin > 0 ? `・伝令で修正が+${late.delayMin}分` : ""));
        crosshair(fireHover, fo.impactRadiusM, OBS_COLOR[kind]);
      }
    }
    for (const m of view.navalMissions) {
      ring(m.target, info.ranges.indirectImpactRadiusM, "#1f4e79", "艦砲射撃(このターンに着弾)");
      crosshair(m.target, info.ranges.indirectImpactRadiusM, "#1f4e79");
    }
    const markSector = (p: Vec2, color: string, label: string) => {
      const q = sectorRect(sectorKeyOf(p));
      g.strokeStyle = color;
      g.lineWidth = 3;
      g.setLineDash([10, 6]);
      g.strokeRect(q.x + 3, q.y + 3, q.w - 6, q.h - 6);
      g.setLineDash([]);
      g.fillStyle = color;
      g.fillText(label, q.x + 8, q.y + q.h - 10);
    };
    for (const it of view.interdictions) ring(it.target, info.ranges.interdictionRadiusM, "#6d4c41", "補給線への攻撃(効果が続いている)");
    for (const m of view.airMissions) {
      if (m.kind === "airSuperiority") {
        markSector(m.target, "#1565c0", "制空任務(このターン)");
        continue;
      }
      if (m.kind === "interdiction") {
        ring(m.target, info.ranges.interdictionRadiusM, "#5a3ea8", "補給線への攻撃(このターン)");
        continue;
      }
      if (m.kind === "airRecon") {
        ring(m.target, info.ranges.airReconRadiusM, "#00838f", "航空偵察(このターン)");
        continue;
      }
      if (m.kind === "airborneDrop") {
        ring(m.target, info.ranges.airborneScatterM, "#2e7d32", `空挺降下 ${m.unitId ?? ""}(このターンの始め)`);
        continue;
      }
      const r = m.kind === "airStrike" ? info.ranges.strikeRadiusM : info.ranges.dropRadiusM;
      ring(m.target, r, "#5a3ea8", m.kind === "airStrike" ? "空襲(このターン)" : "空輸(このターン)");
      if (m.kind === "airStrike") crosshair(m.target, r, "#5a3ea8");
    }
    for (const c of s.hq) {
      // 橋の爆破・修理は橋の印のところに描いた
      if (c.type === "demolishBridge" || c.type === "repairBridge") continue;
      // 工兵の作業は障害物の線と一緒に描く
      if (c.type === "layMines" || c.type === "buildObstacle" || c.type === "continueObstacle" || c.type === "breachObstacle" || c.type === "bridgeRiver") continue;
      // 撤退は撤退する部隊のまわりに
      if (c.type === "retreat") {
        const u = view.own.find((x) => x.id === c.unitId);
        if (u) ring(u.pos, info.escape.radiusM, "#1b8a3a", "撤退(このターンの終わり)");
        continue;
      }
      // 近接航空支援は支援する味方のまわりに、制空任務は地図には出さない
      if (c.type === "closeAirSupport") {
        const u = view.own.find((x) => x.id === c.unitId);
        if (u) ring(u.pos, info.ranges.closeSupportRadiusM, "#5a3ea8", "近接航空支援(要請中・このターン)");
        continue;
      }
      if (c.type === "airSuperiority") {
        markSector(c.target, "#e67e22", "制空任務(要請中・次ターン)");
        continue;
      }
      if (c.type === "interdiction") {
        ring(c.target, info.ranges.interdictionRadiusM, "#e67e22", "補給線への攻撃(要請中・次ターン)");
        continue;
      }
      if (c.type === "airAssault") {
        // 運ぶ空中機動の部隊:部隊から降着地点への点線と、熱い降着地点の輪
        const u = view.own.find((x) => x.id === c.unitId);
        if (u) {
          const a = S(u.pos);
          const b = S(c.target);
          g.strokeStyle = "#6a1b9a";
          g.setLineDash([6, 3]);
          g.beginPath();
          g.moveTo(a.x, a.y);
          g.lineTo(b.x, b.y);
          g.stroke();
          g.setLineDash([]);
        }
        ring(c.target, info.airAssault?.enemyNearM ?? 0, "#6a1b9a", "空中機動の降着地点(このターンの始め)");
        continue;
      }
      if (c.type === "ambushTeam") {
        // 出す伏撃班:部隊から地点への点線と、殺傷地帯の輪
        const u = view.own.find((x) => x.id === c.unitId);
        if (u) {
          const a = S(u.pos);
          const b = S(c.target);
          g.strokeStyle = "#2e7d32";
          g.setLineDash([2, 3]);
          g.beginPath();
          g.moveTo(a.x, a.y);
          g.lineTo(b.x, b.y);
          g.stroke();
          g.setLineDash([]);
        }
        ring(c.target, info.ambushTeam?.killZoneM ?? 0, "#2e7d32", "伏撃班(このターン)");
        continue;
      }
      if (c.type === "patrol") {
        const u = view.own.find((x) => x.id === c.unitId);
        if (u) {
          const a = S(u.pos);
          const b = S(c.target);
          g.strokeStyle = "#00838f";
          g.setLineDash([2, 3]);
          g.beginPath();
          g.moveTo(a.x, a.y);
          g.lineTo(b.x, b.y);
          g.stroke();
          g.setLineDash([]);
        }
        if (u) sector(u.pos, c.target, "#00838f", "斥候(このターン)", patrolReach(u.id, u.pos, c.target));
        continue;
      }
      if (c.type === "airRecon") {
        ring(c.target, info.ranges.airReconRadiusM, "#e67e22", "航空偵察(要請中・次ターン)");
        continue;
      }
      if (c.type === "navalGunfire") {
        ring(c.target, info.ranges.indirectImpactRadiusM, "#e67e22", "艦砲射撃(要請中・次ターン)");
        crosshair(c.target, info.ranges.indirectImpactRadiusM, "#e67e22");
        continue;
      }
      if (c.type === "airborneDrop") {
        ring(c.target, info.ranges.airborneScatterM, "#2e7d32", `空挺降下 ${c.unitId}(要請中・次ターン)`);
        continue;
      }
      if (c.type === "airFighterUse" || c.type === "recallAmbushTeam") continue;
      if (c.type === "airRequest") {
        const kinds: Record<string, string> = { support: "攻撃", onCall: "攻撃", recon: "偵察", airlift: "空輸" };
        if (c.kind === "recon") continue; // 偵察は地点を決めない(戦場全体を撮る)
        ring(c.target, c.kind === "airlift" ? info.ranges.dropRadiusM : (info.airOpsRules?.strikeRadiusM ?? info.ranges.strikeRadiusM), c.kind === "airlift" ? "#2e7d32" : "#e67e22", `航空の要請:${kinds[c.kind]}(今すぐ)`);
        if (c.kind !== "airlift") crosshair(c.target, info.airOpsRules?.strikeRadiusM ?? info.ranges.strikeRadiusM, "#e67e22");
        continue;
      }
      const r = c.type === "fireMission" ? info.ranges.indirectImpactRadiusM : c.type === "airStrike" ? info.ranges.strikeRadiusM : info.ranges.dropRadiusM;
      const fireLabel = info.fireObservation
        ? `砲撃(要請中・このターン):${OBS_PREVIEW[previewFireObservation(view, c.target, info.fireObservation)]}`
        : "砲撃(要請中:見えている敵の近くならこのターン、ほかは次ターン)";
      ring(c.target, r, "#e67e22", c.type === "fireMission" ? fireLabel : c.type === "airStrike" ? "空襲(要請中・次ターン)" : "空輸(要請中・次ターン)");
      if (c.type !== "airDrop") crosshair(c.target, r, "#e67e22");
    }


    // 航空司令部の編隊(ターンの終わりに飛んでいたもの。自軍は青、見えた敵は赤)
    if (!replaying) {
      const flights = [
        ...Object.values(view.airOps ?? {}).flatMap((st) => (st.flights ?? []).map((f) => ({ pos: f.pos, mission: f.mission, aircraft: f.aircraft, own: true }))),
        ...(view.enemyFlights ?? []).map((f) => ({ ...f, own: false })),
      ];
      for (const f of flights) {
        const q = S(f.pos);
        const color = f.own ? "#1f5fa8" : "#b03a2e";
        g.save();
        g.translate(q.x, q.y);
        g.fillStyle = color;
        g.strokeStyle = "#fff";
        g.lineWidth = 1;
        // 小さな機の形(胴・主翼・尾翼)
        g.beginPath();
        g.moveTo(0, -7);
        g.lineTo(1.5, -2);
        g.lineTo(8, 1);
        g.lineTo(1.5, 1);
        g.lineTo(1, 5);
        g.lineTo(3.5, 7);
        g.lineTo(-3.5, 7);
        g.lineTo(-1, 5);
        g.lineTo(-1.5, 1);
        g.lineTo(-8, 1);
        g.lineTo(-1.5, -2);
        g.closePath();
        g.fill();
        g.stroke();
        g.font = "10px sans-serif";
        g.fillStyle = color;
        g.fillText(`${f.aircraft}${f.own ? ` ${AIR_MISSION_NAME[f.mission] ?? ""}` : ""}`, 9, -3);
        g.restore();
      }
    }

    // 着弾(再生中:今まさに落ちているもの。作戦フェイズ:前のターンに落ちた地点を薄く)
    if (rp) {
      const seen = new Set<string>();
      for (const im of rp.impacts) {
        const color = im.own ? "#e67e22" : "#b03a2e";
        const q = S(im);
        const r = Math.max(6, im.radiusM * cam.scale);
        if (replaying) {
          const age = replayT - im.t;
          if (age < -stepSec || age > stepSec) continue;
          const k = 1 - Math.abs(age) / stepSec;
          g.globalAlpha = 0.25 + 0.35 * k;
          g.fillStyle = color;
          g.beginPath();
          g.arc(q.x, q.y, r, 0, Math.PI * 2);
          g.fill();
          g.globalAlpha = 0.9;
          g.fillStyle = "#fff2b0";
          burst(g, q.x, q.y, r, Math.floor(replayT / 7) + im.x, k);
          g.globalAlpha = 1;
          g.fillStyle = color;
          g.font = "bold 12px sans-serif";
          g.fillText(`${im.kind === "artillery" ? "砲撃" : "空襲"}${im.own ? "" : "(敵)"}`, q.x + r + 4, q.y - 4);
          g.font = "12px sans-serif";
        } else {
          const key = `${im.kind}:${Math.round(im.x)}:${Math.round(im.y)}:${im.own}`;
          if (seen.has(key)) continue;
          seen.add(key);
          g.globalAlpha = 0.18;
          g.fillStyle = color;
          g.beginPath();
          g.arc(q.x, q.y, r, 0, Math.PI * 2);
          g.fill();
          g.globalAlpha = 0.7;
          g.strokeStyle = color;
          g.setLineDash([3, 3]);
          g.stroke();
          g.setLineDash([]);
          g.fillStyle = color;
          const label = `${im.kind === "artillery" ? "砲撃" : "空襲"}の着弾(前のターン・${im.own ? "味方" : "敵"})`;
          g.fillText(label, q.x - g.measureText(label).width / 2, q.y + r + 16);
          g.globalAlpha = 1;
        }
      }
    }

    // 敵(見えているもの・ゴースト)
    // 敵の記号:兵種まで見えていれば菱形の枠に兵科の印、反応だけなら四つ葉の枠に「?」。撃破を確認したら × をかぶせる
    const drawContact = (c: ContactView, pos: Vec2, alpha: number) => {
      const p = S(pos);
      if (!c.destroyed && c.facing !== undefined && c.frontageM) drawFront(pos, c.facing, c.frontageM, enemyColor, alpha * 0.55);
      g.globalAlpha = alpha;
      const known = c.bestLevel > 1 && c.branch !== undefined;
      const aff = known ? "hostile" : "unknown";
      // 艦種まで報告された敵の艦は、艦種の略号を印にする(取り違えていることもある)
      const cAbbr = known && c.shipType ? largestShipAbbr([c.shipType]) : undefined;
      const cSpec = specOf(info.symbols, known ? c.branch : undefined, undefined, aff);
      drawSymbol(g, p.x, p.y, cAbbr ? { ...cSpec, label: cAbbr } : cSpec, { color: enemyColor, muted: !!c.routed || !!c.destroyed, destroyed: !!c.destroyed }, known ? 1 : 0.85);
      if (!c.destroyed && c.estimatedStrength !== undefined) {
        g.fillStyle = "#111";
        g.fillText(`${Math.round(c.estimatedStrength * 100)}%`, p.x + 17, p.y + 4);
      }
      // 報告された艦種(規模まで見えるまでは取り違えていることがある)
      if (c.shipType && !c.destroyed) {
        g.fillStyle = "#111";
        g.fillText(`${SHIP_TYPE_NAMES[c.shipType] ?? c.shipType}${c.currentLevel >= 3 ? "" : "?"}`, p.x + 17, p.y - 8);
      }
      // 潰走している敵(兵種まで見えているときだけ分かる)
      if (c.routed && !c.destroyed) {
        const top = p.y - symbolTop(aff) - 16;
        g.fillStyle = "#555";
        g.fillRect(p.x - 14, top, 28, 13);
        g.fillStyle = "#fff";
        g.fillText("潰走", p.x - 12, top + 11);
      }
      g.globalAlpha = 1;
    };
    if (replaying) {
      for (const [id, track] of Object.entries(s.last!.replay.contacts)) {
        const seen = track.filter((pt) => pt.t <= replayT);
        const last = seen[seen.length - 1];
        // 兵種は、前から知っている敵ならその兵種で描く(軌跡の点は見えた段階だけを持つ)
        const known = view.contacts.find((c) => c.contactId === id);
        const branch = last && last.level > 1 ? known?.branch : undefined;
        if (last) drawContact({ contactId: id, currentLevel: last.level, bestLevel: last.level, pos: last, lastSeenTime: last.t, ...(branch ? { branch } : {}) }, last, 1);
      }
    } else {
      // 見つけた敵の艦は、近くのものを1つの印にまとめる(艦隊ごと)。まとめた印は空母を先に描き、ほかの艦は小さな点
      const groups = shipClusters(view.contacts);
      for (const c of view.contacts) {
        const age = (view.time - c.lastSeenTime) / 3600;
        const alpha = c.currentLevel > 0 ? 1 : Math.max(0.2, 0.7 - age * 0.15);
        const gr = groups.get(c.contactId);
        if (gr && gr.rep !== c.contactId) {
          const q = S(c.pos);
          g.globalAlpha = alpha;
          g.fillStyle = "#c0392b";
          g.beginPath();
          g.arc(q.x, q.y, 2.5, 0, Math.PI * 2);
          g.fill();
          g.globalAlpha = 1;
          continue;
        }
        drawContact(c, c.pos, alpha);
        if (gr && gr.size > 1) {
          const q = S(c.pos);
          g.fillStyle = "#c0392b";
          g.font = "bold 11px sans-serif";
          g.fillText(`敵艦×${gr.size}${gr.carriers ? `(空母${gr.carriers})` : ""}`, q.x + 16, q.y + 22);
          g.font = "12px sans-serif";
        }
      }
    }

    // 撃ち合いの線
    if (rp && replaying) {
      // 再生中:撃った瞬間の曳光(自軍が撃った=黄、撃たれた=赤)
      const window = stepSec * 1.5;
      for (const sh of rp.shots) {
        const age = replayT - sh.t;
        if (age < 0 || age > window) continue;
        const k = 1 - age / window;
        const a = S(sh.from);
        const b = S(sh.to);
        g.globalAlpha = 0.25 + 0.6 * k;
        g.strokeStyle = sh.dir === "out" ? "#ffd400" : "#ff4d4d";
        g.lineWidth = 1.5;
        g.beginPath();
        g.moveTo(a.x, a.y);
        g.lineTo(b.x, b.y);
        g.stroke();
        g.fillStyle = g.strokeStyle;
        g.beginPath();
        g.arc(b.x, b.y, 2 + 3 * k, 0, Math.PI * 2);
        g.fill();
      }
      g.globalAlpha = 1;
    } else if (rp) {
      // 作戦フェイズ:前のターンに撃ち合った相手との線。色はどちらが押していたか(緑=押した・赤=押された・橙=互角)、
      // 太さは激しさ。線の上に「与えた損害の段階 / 受けた損害」を出す。終わりまで撃ち合っていた相手は破線(交戦中)
      const engagedNow = new Set<string>();
      for (const sh of rp.shots) if (sh.t >= tEnd - stepSec * 2 && sh.contactId) engagedNow.add(`${sh.ownId}|${sh.contactId}`);
      for (const p of pairings(rp.engagements ?? [])) {
        if (!p.contactId) continue;
        const u = view.own.find((x) => x.id === p.ownId);
        const c = view.contacts.find((x) => x.contactId === p.contactId);
        if (!u || !c || c.destroyed) continue;
        const { balance, intensity } = pairingBalance(p);
        const color = balance > 0.2 ? "#2e8b57" : balance < -0.2 ? "#c0392b" : "#d35400";
        const a = S(u.pos);
        const b = S(c.pos);
        g.strokeStyle = color;
        g.lineWidth = 1.5 + Math.min(5, intensity * 60);
        g.setLineDash(engagedNow.has(`${p.ownId}|${p.contactId}`) ? [8, 5] : [2, 4]);
        g.globalAlpha = 0.85;
        g.beginPath();
        g.moveTo(a.x, a.y);
        g.lineTo(b.x, b.y);
        g.stroke();
        g.setLineDash([]);
        g.globalAlpha = 1;
        // 数字は、目立つ撃ち合い(与えた損害が「小」以上か、受けた損害が0.3%以上)と、選んでいる部隊のものだけ(地図が文字で埋まらないように)
        const notable = (p.dealt !== undefined && BAND[p.dealt].rank >= 1) || p.received >= 0.003;
        if (!notable && s.selected !== p.ownId) continue;
        const text = `与${p.dealt ? BAND[p.dealt].name : "—"} / 受${p.received > 0 ? minus(p.received) : "—"}`;
        g.font = "bold 11px sans-serif";
        const tw = g.measureText(text).width + 8;
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        g.fillStyle = "#fffffff0";
        g.fillRect(mx - tw / 2, my - 8, tw, 15);
        g.strokeStyle = color;
        g.lineWidth = 1;
        g.strokeRect(mx - tw / 2, my - 8, tw, 15);
        g.fillStyle = color;
        g.fillText(text, mx - tw / 2 + 4, my + 3);
        g.font = "12px sans-serif";
      }
    }

    // 再生中の演出:着弾の煙、発砲の閃光、対空砲火
    if (flavor && rp && replaying) {
      drawImpactSmoke(fx, rp, cam.scale, 900);
      drawMuzzleFlashes(fx, rp, stepSec);
      drawVolleys(fx, rp, stepSec, cam.scale);
      drawFlak(fx, rp, tStart, tEnd);
    }
    // 燃える残骸:撃破を確認した敵と、前のターンに失った自軍の部隊(最後にいた所)
    if (flavor) {
      for (const c of view.contacts) {
        if (!c.destroyed) continue;
        const p = S(c.pos);
        drawWreck(g, p.x + 10, p.y + 6, now, c.pos.x);
      }
      for (const e of rp?.events ?? []) {
        if (e.type !== "destroyed" || (replaying && replayT < e.t)) continue;
        const tr = rp!.own[e.unitId];
        const last = tr?.[tr.length - 1];
        if (!last) continue;
        const p = S(last);
        drawWreck(g, p.x, p.y, now, last.x);
      }
    }

    // 作戦フェイズ:前のターンの自軍の砲撃・空襲の結果を、着弾の中心に札で(いちばん大きく与えた損害の段階。誤射があれば赤)
    if (rp && !replaying) {
      const NAME: Record<string, string> = { artillery: "砲撃", airStrike: "空襲", interdiction: "補給線攻撃", closeAirSupport: "近接支援", naval: "艦砲" };
      for (const x of rp.strikes ?? []) {
        if (!x.own) continue;
        const best = x.enemyHits.reduce<string | null>((b, h) => (!b || BAND[h.dealt].rank > BAND[b as keyof typeof BAND].rank ? h.dealt : b), null);
        const text = `${NAME[x.kind] ?? x.kind}:${best ? BAND[best as keyof typeof BAND].name : x.unobservedHits ? "命中(見えず)" : "効果なし"}${x.ownHits.length ? "・誤射" : ""}`;
        const q = S(x.target);
        g.font = "bold 11px sans-serif";
        const tw = g.measureText(text).width + 8;
        g.fillStyle = x.ownHits.length ? "#c0392bdd" : best ? "#2e8b57dd" : "#555d";
        g.fillRect(q.x - tw / 2, q.y - 22, tw, 15);
        g.fillStyle = "#fff";
        g.fillText(text, q.x - tw / 2 + 4, q.y - 11);
        g.font = "12px sans-serif";
      }
    }

    // 伏撃班の地点を選んでいる間は、出せる範囲を示す
    if (s.targeting?.kind === "ambushTeam" && info.ambushTeam) {
      const src = view.own.find((x) => x.id === (s.targeting as { unitId: string }).unitId);
      if (src) {
        const p = S(src.pos);
        g.strokeStyle = "#2e7d32";
        g.setLineDash([6, 4]);
        g.beginPath();
        g.arc(p.x, p.y, info.ambushTeam.rangeM * cam.scale, 0, Math.PI * 2);
        g.stroke();
        g.setLineDash([]);
      }
    }
    // 空中機動の降着地点を選んでいる間は、運べる範囲を示す
    if (s.targeting?.kind === "airAssault" && info.airAssault) {
      const src = view.own.find((x) => x.id === (s.targeting as { unitId: string }).unitId);
      if (src) {
        const p = S(src.pos);
        g.strokeStyle = "#6a1b9a";
        g.setLineDash([6, 4]);
        g.beginPath();
        g.arc(p.x, p.y, info.airAssault.rangeM * cam.scale, 0, Math.PI * 2);
        g.stroke();
        g.setLineDash([]);
      }
    }
    // 斥候の地点を選んでいる間は、出す部隊から届く範囲を示す
    if (s.targeting?.kind === "patrol") {
      const src = view.own.find((x) => x.id === (s.targeting as { unitId: string }).unitId);
      if (src) {
        const p = S(src.pos);
        g.strokeStyle = "#00838f";
        g.setLineDash([6, 4]);
        g.beginPath();
        g.arc(p.x, p.y, patrolRangeOfUnit(src.id) * cam.scale, 0, Math.PI * 2);
        g.stroke();
        g.setLineDash([]);
      }
    }
    // 出ていて、まだ報告の届かない斥候(前のターンに出したもの)
    for (const po of view.patrolsOut ?? []) {
      const u = view.own.find((x) => x.id === po.unitId);
      if (u) sector(u.pos, po.target, "#00838f", "斥候(報告待ち)", po.reachM);
    }

    // 砲兵の射程(間接射撃の最大射程):選んでいる砲兵と、砲撃の地点を選んでいる砲兵
    const artIds = new Set<string>();
    if (!replaying && s.selected && info.artilleryRanges[s.selected]) artIds.add(s.selected);
    if (!replaying && s.targeting?.kind === "fireMission") artIds.add(s.targeting.unitId);
    for (const id of artIds) {
      const u = view.own.find((x) => x.id === id);
      const r = info.artilleryRanges[id];
      if (!u || !r) continue;
      const p = S(u.pos);
      const rr = r * cam.scale;
      g.save();
      g.fillStyle = "#a3520010";
      g.strokeStyle = "#a35200";
      g.globalAlpha = 0.85;
      g.lineWidth = 1.5;
      g.setLineDash([8, 5]);
      g.beginPath();
      g.arc(p.x, p.y, rr, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.setLineDash([]);
      g.fillStyle = "#a35200";
      g.font = "12px sans-serif";
      g.fillText(`砲撃の射程 ${(r / 1000).toFixed(1)}km`, p.x + rr * 0.72 + 4, p.y + rr * 0.72);
      g.restore();
    }

    // 防空の半径:選んでいる部隊が対空の部隊なら、その輪と構え(防空が主・地上を撃っている・相手に空がない)
    {
      const id = !replaying ? s.selected : undefined;
      const u = id ? view.own.find((x) => x.id === id) : undefined;
      const r = id ? info.antiAirRanges?.[id] : undefined;
      if (u && r) {
        const p = S(u.pos);
        const rr = r * cam.scale;
        g.save();
        g.fillStyle = "#1e88e510";
        g.strokeStyle = "#1e88e5";
        g.globalAlpha = 0.85;
        g.lineWidth = 1.5;
        g.setLineDash([2, 4]);
        g.beginPath();
        g.arc(p.x, p.y, rr, 0, Math.PI * 2);
        g.fill();
        g.stroke();
        g.setLineDash([]);
        g.fillStyle = "#1565c0";
        g.font = "12px sans-serif";
        const role = u.aaRole === "ground" ? "・地上の敵を撃っている" : u.aaRole === "free" ? "・相手に空なし" : u.aaRole === "air" ? "・防空が主" : "";
        g.fillText(`防空の半径 ${(r / 1000).toFixed(1)}km${role}`, p.x - rr * 0.72, p.y - rr * 0.72 - 4);
        g.restore();
      }
    }

    // 選んでいる部隊の阻止圏と射程(作戦フェイズ)
    const sel = !replaying && s.selected ? view.own.find((u) => u.id === s.selected) : undefined;
    if (sel) {
      const p = S(sel.pos);
      const range = info.directRanges[sel.id];
      if (range) {
        g.strokeStyle = myColor;
        g.globalAlpha = 0.6;
        g.lineWidth = 1;
        g.setLineDash([2, 4]);
        g.beginPath();
        g.arc(p.x, p.y, range * cam.scale, 0, Math.PI * 2);
        g.stroke();
        g.setLineDash([]);
        g.fillStyle = myColor;
        g.fillText(`${info.artilleryRanges[sel.id] ? "直射の射程" : "射程"} ${(range / 1000).toFixed(1)}km`, p.x + range * cam.scale * 0.72, p.y - range * cam.scale * 0.72);
        g.globalAlpha = 1;
      }
      if (sel.formation === "deployed" && !sel.routed && !isShip(sel) && !isAir(sel)) {
        // 阻止圏:帯(正面幅)から zoneRadiusM の範囲(幅0なら円)
        const zr = info.ranges.zoneRadiusM * cam.scale;
        const [a, b] = frontEnds(sel.pos, sel.facing, ownFrontage(sel)).map(S) as [Vec2, Vec2];
        const ang = Math.atan2(b.y - a.y, b.x - a.x);
        g.fillStyle = myColor + "22";
        g.strokeStyle = myColor;
        g.lineWidth = 1.5;
        g.beginPath();
        g.arc(b.x, b.y, zr, ang - Math.PI / 2, ang + Math.PI / 2);
        g.arc(a.x, a.y, zr, ang + Math.PI / 2, ang + (Math.PI * 3) / 2);
        g.closePath();
        g.fill();
        g.stroke();
        g.fillStyle = myColor;
        g.fillText("阻止圏", p.x - 16, Math.min(a.y, b.y) - zr - 4);
      }
      // 包囲の判定の逃げ道:16方向に伸ばした線。開いた向きは緑、敵の阻止圏・通れない地形でふさがれた向きは赤
      if (sel.encircle?.rays && !isShip(sel) && !isAir(sel)) {
        const reach = info.ranges.encirclementEscapeM;
        g.lineWidth = 2;
        for (const r of sel.encircle.rays) {
          const rad = (r.bearing * Math.PI) / 180;
          const len = r.blockedAtM ?? reach;
          const q = S({ x: sel.pos.x + Math.sin(rad) * len, y: sel.pos.y + Math.cos(rad) * len });
          g.strokeStyle = r.blockedAtM === null ? "#2e8b57cc" : r.by === "terrain" ? "#8a5a2bcc" : "#c0392bcc";
          g.setLineDash(r.blockedAtM === null ? [6, 4] : []);
          g.beginPath();
          g.moveTo(p.x, p.y);
          g.lineTo(q.x, q.y);
          g.stroke();
          if (r.blockedAtM !== null) {
            g.fillStyle = g.strokeStyle;
            g.beginPath();
            g.arc(q.x, q.y, 3, 0, Math.PI * 2);
            g.fill();
          }
        }
        g.setLineDash([]);
        const open = sel.encircle.rays.filter((r) => r.blockedAtM === null).length;
        g.fillStyle = open ? "#2e8b57" : "#c0392b";
        g.fillText(open ? `逃げ道 ${open}/${sel.encircle.rays.length}方向` : "逃げ道なし(包囲)", p.x + 10, p.y + 24);
      }
    }

    // 自軍部隊。名前と戦力の文字は、先に描いた記号・文字と重なるなら出さない(選んだ部隊は必ず出す)
    const labelBoxes: { x: number; y: number; w: number; h: number }[] = [];
    const overlaps = (a: { x: number; y: number; w: number; h: number }) =>
      labelBoxes.some((b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h);
    const retiringPts: Vec2[] = [];
    // 再生中の隊形:地図の部隊はターンの始めの様子のまま再生するので、隊形はこのターンの「隊形が変わった」出来事を
    // 再生の時刻まで当てて決める(展開した部隊が縦隊になって行軍するとき、展開したまま動いて見えないように)
    const formationChanges = new Map<string, { t: number; from: OwnUnitView["formation"]; to: OwnUnitView["formation"] }[]>();
    if (replaying) {
      for (const e of s.last!.replay.events) {
        if (e.type !== "formationChanged") continue;
        const list = formationChanges.get(e.unitId) ?? [];
        list.push({ t: e.t, from: e.from, to: e.to });
        formationChanges.set(e.unitId, list);
      }
    }
    const formationAt = (u0: OwnUnitView): OwnUnitView => {
      const list = formationChanges.get(u0.id);
      if (!list?.length) return u0;
      let f = list[0]!.from;
      for (const c of list) if (c.t <= replayT) f = c.to;
      return f === u0.formation ? u0 : { ...u0, formation: f };
    };
    for (const u0 of view.own) {
      const u = replaying ? formationAt(u0) : u0;
      // 離陸前(母艦・飛行場で待っている・発艦待ち・積み直し)の航空隊は地図に出さない(部隊の欄から選ぶ)。
      // 下書きの出撃の命令があれば、行き先の線だけを描く。再生中は、このターンに飛び立ってから降りるまでだけ出す
      const grounded = !!u.air && (replaying ? !airborneAt(u.id, u.air.status, s.last!.replay.events, replayT) : GROUNDED.has(u.air.status));
      if (grounded && (replaying || (!s.orders[u.id]?.air && s.pkgDraft?.lead !== u.id))) continue;
      let pos: Vec2 = u.pos;
      let facing = u.facing;
      if (replaying) {
        const tr = s.last!.replay.own[u.id];
        const q = tr ? along(tr, replayT) : null;
        if (q) {
          pos = q;
          facing = q.facing ?? facing;
        }
      }
      const p = S(pos);
      // 何人かで受け持つとき、指揮区分ごとに同じ系統の違う色で塗り分ける(自分の受け持ちは陣営の色)
      const uColor = unitColorOf(u.id);
      const order = s.orders[u.id];
      const sea = isShip(u) || isAir(u);
      // 艦は戦隊ごとに1つの印(先導の艦の位置)。ほかの艦は小さな点で、列の形だけ見せる
      const fleetId = view.squadrons && isShip(u) ? squadronIdOf(u.id, view) : undefined;
      const fleetShips = fleetId ? view.squadrons![fleetId]!.ships.map((x) => view.own.find((o) => o.id === x && o.strength > 0)).filter((x): x is OwnUnitView => !!x) : [];
      // 退避群(落伍艦の心得で自動で退く艦)は、選んでいなければ薄い小さな印だけ(名前は群れでまとめて1つ)
      if (fleetId && view.squadrons![fleetId]!.retiring && !fleetShips.some((x) => x.id === s.selected)) {
        g.globalAlpha = 0.45;
        g.fillStyle = uColor;
        g.strokeStyle = "#333";
        g.lineWidth = 1;
        g.beginPath();
        g.arc(p.x, p.y, fleetShips[0]?.id === u.id ? 5 : 3, 0, Math.PI * 2);
        g.fill();
        if (fleetShips[0]?.id === u.id) g.stroke();
        g.globalAlpha = 1;
        retiringPts.push(p);
        continue;
      }
      if (fleetId && fleetShips[0] && fleetShips[0].id !== u.id) {
        // 戦隊の印(先頭の艦)の内側に入る点は描かない(艦種の略号を隠さないように)
        const lp = S(replaying ? (along(s.last!.replay.own[fleetShips[0].id] ?? [], replayT) ?? fleetShips[0].pos) : fleetShips[0].pos);
        if (Math.abs(lp.x - p.x) < 18 && Math.abs(lp.y - p.y) < 14) continue;
        g.fillStyle = uColor;
        g.globalAlpha = s.selected && fleetShips.some((x) => x.id === s.selected) ? 0.9 : 0.55;
        g.beginPath();
        g.arc(p.x, p.y, 3, 0, Math.PI * 2);
        g.fill();
        g.globalAlpha = 1;
        continue;
      }
      // 正面幅(陸の部隊の展開した横の広がり)は艦・航空隊にはない
      if (!sea) drawFront(pos, facing, ownFrontage(u), u.routed ? "#888" : uColor, 0.55, stanceNow(u)?.shape ?? "line");
      // 航空隊の行き先と帰り(下書きの命令か、飛んでいる今の任務):基地 → 行き先 → 基地の線と、着く・引き返す・帰着の時刻
      const plan = !replaying && isAir(u) ? sortiePlan(u, order, view, info) : null;
      if (plan) {
        const a0 = S(plan.from);
        const b0 = S(plan.to);
        const h0 = S(plan.home);
        const clock = (sec: number) => clockOf(info.startHour, sec, info.startDate).replace(/^.*?(\d+:\d+)$/, "$1");
        g.strokeStyle = order?.air ? "#e67e22" : myColor;
        g.lineWidth = 2;
        g.setLineDash(order?.air ? [] : [6, 4]);
        if (plan.path) {
          // 経路・区域の索敵:線ごとの道筋(経由点に小さな印)と、それぞれの終わりから基地への帰り
          for (const lane of plan.path) {
            g.setLineDash(order?.air ? [] : [6, 4]);
            g.beginPath();
            g.moveTo(a0.x, a0.y);
            for (const q of lane) {
              const q0 = S(q);
              g.lineTo(q0.x, q0.y);
            }
            g.stroke();
            if (plan.path.length === 1)
              for (const q of lane.slice(0, -1)) {
                const q0 = S(q);
                g.strokeRect(q0.x - 3, q0.y - 3, 6, 6);
              }
            const e0 = S(lane[lane.length - 1]!);
            g.setLineDash([3, 5]);
            g.beginPath();
            g.moveTo(e0.x, e0.y);
            g.lineTo(h0.x, h0.y);
            g.stroke();
          }
        } else {
          g.beginPath();
          g.moveTo(a0.x, a0.y);
          g.lineTo(b0.x, b0.y);
          g.stroke();
          g.setLineDash([3, 5]);
          g.beginPath();
          g.moveTo(b0.x, b0.y);
          g.lineTo(h0.x, h0.y);
          g.stroke();
        }
        g.setLineDash([]);
        g.beginPath();
        g.arc(b0.x, b0.y, plan.kind === "cap" ? 10 : 6, 0, Math.PI * 2);
        g.stroke();
        // 区域の哨戒の円(守る範囲を決めた直衛の円も)と、扇の索敵の線。制空の厚さを円の上に
        const coverR = plan.areaM ?? plan.coverM;
        if (coverR !== undefined) {
          const c0 = plan.areaCenter ? S(plan.areaCenter) : b0;
          g.setLineDash([10, 5]);
          g.fillStyle = (order?.air ? "#e67e22" : myColor) + "1a";
          g.beginPath();
          g.arc(c0.x, c0.y, coverR * cam.scale, 0, Math.PI * 2);
          g.fill();
          g.stroke();
          g.setLineDash([]);
          if (plan.thickness !== undefined) {
            g.fillStyle = "#111";
            g.fillText(`${Math.round(coverR / 1000)}km・${coverageText(plan.thickness)}`, b0.x + 8, b0.y - coverR * cam.scale - 4);
          }
        }
        if (plan.fan) {
          g.setLineDash([4, 4]);
          for (const q of plan.fan) {
            const f0 = S(q);
            g.beginPath();
            g.moveTo(a0.x, a0.y);
            g.lineTo(f0.x, f0.y);
            g.stroke();
            g.beginPath();
            g.arc(f0.x, f0.y, 4, 0, Math.PI * 2);
            g.stroke();
          }
          g.setLineDash([]);
        }
        g.fillStyle = plan.outOfRange ? "#c0392b" : "#111";
        const what = plan.mission ?? (plan.kind === "strike" ? "攻撃" : plan.kind === "cap" ? (plan.areaM !== undefined ? "哨戒" : "直衛") : "索敵");
        g.fillText(`${what}${plan.altitude ? `・${ALTITUDE_NAME[plan.altitude]}` : ""} ${clock(plan.arriveAt)}〜${clock(plan.leaveAt)}${plan.outOfRange ? "(半径の外)" : ""}`, b0.x + 8, b0.y - 6);
        g.fillText(`帰着 ${clock(plan.homeAt)}`, h0.x + 8, h0.y + 22);
        // 選んだ航空隊は、基地からの行動半径も
        if (s.selected === u.id) {
          const rr = (info.fleet?.airToes[u.toe]?.radiusM ?? 0) * cam.scale;
          g.strokeStyle = "#e67e2266";
          g.setLineDash([2, 6]);
          g.beginPath();
          g.arc(h0.x, h0.y, rr, 0, Math.PI * 2);
          g.stroke();
          g.setLineDash([]);
        }
      }
      // 攻撃隊の編成中:基地 → 経由点 → 主目標の線(紫)と、着く時刻
      const pp = !replaying && s.pkgDraft?.lead === u.id ? packagePlan(s.pkgDraft, view, info) : null;
      if (pp) {
        const pts = pp.path.map(S);
        g.strokeStyle = "#8e44ad";
        g.lineWidth = 2.5;
        g.setLineDash(s.pkgDraft!.target !== undefined ? [] : [8, 5]);
        g.beginPath();
        pts.forEach((q, i) => (i === 0 ? g.moveTo(q.x, q.y) : g.lineTo(q.x, q.y)));
        g.stroke();
        g.setLineDash([]);
        g.fillStyle = "#8e44ad";
        for (let i = 1; i < pts.length; i++) {
          const q = pts[i]!;
          g.beginPath();
          g.arc(q.x, q.y, i === pts.length - 1 && s.pkgDraft!.target !== undefined ? 7 : 4, 0, Math.PI * 2);
          g.fill();
        }
        const clock = (sec: number) => clockOf(info.startHour, sec, info.startDate).replace(/^.*?(\d+:\d+)$/, "$1");
        const end = pts[pts.length - 1]!;
        g.fillText(s.pkgDraft!.target !== undefined ? `攻撃隊 着 ${clock(pp.arriveAt)}${pp.outOfRange.length ? "(帰れない隊あり)" : ""}` : "攻撃隊(敵の印を押して主目標)", end.x + 9, end.y - 8);
      }
      if (grounded) continue;
      // 追撃の相手への線(下書きの追撃、なければ今の追撃)
      const chase = order?.pursue !== undefined ? order.pursue : (u.pursuing ?? null);
      const chased = !replaying && chase !== null && !order?.waypoints ? view.contacts.find((c) => c.contactId === chase) : undefined;
      if (chased) {
        const q = S(chased.pos);
        g.strokeStyle = "#c0392b";
        g.setLineDash([8, 4]);
        g.lineWidth = 2.5;
        g.beginPath();
        g.moveTo(p.x, p.y);
        g.lineTo(q.x, q.y);
        g.stroke();
        g.setLineDash([]);
        g.fillStyle = "#c0392b";
        g.fillText("追撃", (p.x + q.x) / 2 + 4, (p.y + q.y) / 2 - 4);
      }
      // 海戦の戦隊の先導の艦:向かう点(橙・下書き、点線・今の命令)と交戦の目標(赤)への線
      const sqId = view.squadrons ? squadronIdOf(u.id, view) : undefined;
      const sqLead = sqId && view.squadrons![sqId]!.ships.find((x) => view.own.some((o) => o.id === x && o.strength > 0)) === u.id;
      if (!replaying && sqId && sqLead) {
        const sq = view.squadrons![sqId]!;
        const draft = s.seaOrders[sqId];
        const toward = draft?.toward ?? (draft?.course !== undefined || draft?.follow ? undefined : sq.toward);
        if (toward) {
          // 向かう点と経由点の道筋(下書きは橙の実線、今の命令は点線)。点には順の番号
          const route = draft?.toward ? (draft.route ?? []) : (sq.route ?? []);
          const pts = [toward, ...route].map(S);
          g.strokeStyle = draft?.toward ? "#e67e22" : myColor;
          g.setLineDash(draft?.toward ? [] : [6, 4]);
          g.lineWidth = 2;
          g.beginPath();
          g.moveTo(p.x, p.y);
          for (const q of pts) g.lineTo(q.x, q.y);
          g.stroke();
          g.setLineDash([]);
          g.fillStyle = draft?.toward ? "#e67e22" : myColor;
          pts.forEach((q, i) => {
            g.beginPath();
            g.arc(q.x, q.y, 4, 0, Math.PI * 2);
            g.fill();
            if (pts.length > 1) g.fillText(String(i + 1), q.x + 6, q.y - 6);
          });
        }
        const engage = draft?.engage === null ? undefined : (draft?.engage ?? sq.engage);
        const target = engage ? view.contacts.find((c) => c.contactId === engage.target) : undefined;
        if (target) {
          const q = S(target.pos);
          g.strokeStyle = "#c0392b";
          g.setLineDash([8, 4]);
          g.lineWidth = 2;
          g.beginPath();
          g.moveTo(p.x, p.y);
          g.lineTo(q.x, q.y);
          g.stroke();
          g.setLineDash([]);
          g.fillStyle = "#c0392b";
          const bandName = typeof engage!.band === "string" ? { close: "詰める", hold: "保つ", open: "開く" }[engage!.band] : "帯";
          g.fillText(`交戦(${bandName})`, (p.x + q.x) / 2 + 4, (p.y + q.y) / 2 - 4);
        }
        // 任務部隊の持ち場:基準の戦隊の先導の艦と隷下が合わせている針路から、持ち場の位置に小さな輪と細い点線
        if (sq.station) {
          const tf = view.taskForces?.[sq.station.taskForce];
          const gl = tf ? view.squadrons?.[tf.guide]?.ships.map((x) => view.own.find((o) => o.id === x && o.strength > 0)).find((x) => !!x) : undefined;
          if (tf && gl) {
            const rad = ((tf.refCourse + sq.station.bearingDeg) * Math.PI) / 180;
            const q = S({ x: gl.pos.x + Math.sin(rad) * sq.station.distM, y: gl.pos.y + Math.cos(rad) * sq.station.distM });
            g.strokeStyle = myColor;
            g.globalAlpha = 0.5;
            g.lineWidth = 1;
            g.setLineDash([2, 4]);
            g.beginPath();
            g.moveTo(p.x, p.y);
            g.lineTo(q.x, q.y);
            g.stroke();
            g.setLineDash([]);
            g.beginPath();
            g.arc(q.x, q.y, 5, 0, Math.PI * 2);
            g.stroke();
            g.globalAlpha = 1;
          }
        }
      }
      // 経路(今の経路と下書きの行き先)
      const preview = !replaying && order?.waypoints?.length ? s.previews[u.id]?.preview : undefined;
      if (preview) {
        drawPreview(g, S, preview, "#e67e22", (sec) => clockOf(info.startHour, view.time + sec, info.startDate), s.selected === u.id);
      } else if (!replaying) {
        const route: Vec2[] = order?.waypoints ?? u.route;
        if (route.length > 0) {
          g.strokeStyle = order?.waypoints ? "#e67e22" : myColor;
          g.setLineDash(order?.waypoints ? [] : [6, 4]);
          g.lineWidth = 2;
          g.beginPath();
          g.moveTo(p.x, p.y);
          for (const w of route) {
            const q = S(w);
            g.lineTo(q.x, q.y);
          }
          g.stroke();
          g.setLineDash([]);
        }
      }
      const selected = s.selected === u.id || s.group.includes(u.id);
      const column = u.formation === "column";
      // 縦隊は少し小さく描き、後ろに薄い枠を2つ連ねる(道を連なって進む形)
      const k = column ? 0.8 : 1;
      const bw = 30 * k;
      const bh = symbolTop("friend", k) * 2;
      // 艦の戦隊は、戦隊でいちばん大きな艦の艦種の略号(CV・BB・CA…)を印にする
      const typeOf = (toe: string) => info.fleet?.shipToes[toe];
      const abbr = isShip(u) ? largestShipAbbr((fleetId ? fleetShips : [u]).map((x) => typeOf(x.toe)?.type), (fleetId ? fleetShips : [u]).map((x) => typeOf(x.toe)?.abbr)) : undefined;
      const spec = abbr ? { ...specOf(info.symbols, u.branch, u.toe, "friend"), label: abbr } : specOf(info.symbols, u.branch, u.toe, "friend");
      const rad = (facing * Math.PI) / 180;
      if (column) {
        for (const i of [2, 1]) {
          g.globalAlpha = 0.3 + 0.15 * (2 - i);
          drawSymbol(g, p.x - Math.sin(rad) * 8 * i, p.y + Math.cos(rad) * 8 * i, { ...spec, echelon: undefined }, { color: uColor, muted: u.routed }, k);
        }
        g.globalAlpha = 1;
      }
      // 向き(記号の縁から外へ)
      g.strokeStyle = "#111";
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(p.x + Math.sin(rad) * 10, p.y - Math.cos(rad) * 10);
      g.lineTo(p.x + Math.sin(rad) * 26, p.y - Math.cos(rad) * 26);
      g.stroke();
      drawSymbol(g, p.x, p.y, spec, { color: uColor, muted: u.routed, dashed: u.formation === "deploying", highlight: selected ? "#ffd400" : undefined }, k);
      // 配属された中隊(歩兵直協の戦車・突撃砲など):記号の右上に小さな記号を重ね、数を添える
      const att = info.attachments[u.toe];
      if (att) {
        att.forEach((a, i) => {
          const ax = p.x + bw / 2 - 2 - i * 13 * k;
          const ay = p.y - bh / 2 - 3 * k;
          drawSymbol(g, ax, ay, { affiliation: "friend", icon: info.symbols.branches[a.branch] ?? "armor", modifiers: [] }, { color: uColor, muted: u.routed }, 0.42 * k);
          if (a.count > 1) {
            g.fillStyle = "#111";
            g.font = "bold 9px sans-serif";
            g.fillText(`×${a.count}`, ax + 7 * k, ay - 3 * k);
            g.font = "12px sans-serif";
          }
        });
      }
      // 名前と戦力(重なるなら出さない)
      const nameText = fleetId ? (info.formations[fleetId]?.name ?? unitLabel(fleetId)) : unitLabel(u.id);
      const hurt = fleetShips.filter((x) => x.strength < 0.7).length;
      const strengthText = fleetId
        ? `${fleetShips.length}隻${hurt ? `・損傷${hurt}` : ""}`
        : isAir(u) ? `${aircraftOf(u, info)}機` : `${Math.round(u.strength * 100)}%${!sea && u.entrenchment > 0 ? ` 陣${u.entrenchment}` : ""}`;
      const labelBox = { x: p.x + bw / 2 + 2, y: p.y - 14, w: Math.max(g.measureText(nameText).width, g.measureText(strengthText).width) + 6, h: 28 };
      const showLabel = selected || !overlaps(labelBox);
      labelBoxes.push({ x: p.x - bw / 2, y: p.y - bh / 2, w: bw, h: bh });
      if (showLabel) {
        labelBoxes.push(labelBox);
        g.fillStyle = "#111";
        g.fillText(nameText, p.x + bw / 2 + 4, p.y - 2);
        g.fillStyle = u.strength < 0.5 ? "#c0392b" : "#333";
        g.fillText(strengthText, p.x + bw / 2 + 4, p.y + 11);
      }
      // 前のターンに失った戦力(作戦フェイズ)
      const before = !replaying ? s.before[u.id] : undefined;
      if (showLabel && before && before.strength - u.strength >= 0.005) {
        const x = p.x + bw / 2 + 8 + g.measureText(strengthText).width;
        g.fillStyle = "#c0392b";
        g.font = "bold 12px sans-serif";
        g.fillText(`▼${Math.round((before.strength - u.strength) * 100) || "<1"}`, x, p.y + 11);
        g.font = "12px sans-serif";
      }
      // 3つのゲージ(戦力・制圧・士気)を小さな棒で
      // 艦・航空隊は制圧がないので、戦力(浮力・機数)と士気だけ
      const bars: [number, string][] = sea
        ? [
            [u.strength, "#2e8b57"],
            [u.morale, "#2f6db5"],
          ]
        : [
            [u.strength, "#2e8b57"],
            [u.suppression, "#e67e22"],
            [u.morale, "#2f6db5"],
          ];
      bars.forEach(([v, color], i) => {
        const y = p.y + bh / 2 + 3 + i * 4;
        g.fillStyle = "#0006";
        g.fillRect(p.x - 13, y, 26, 3);
        g.fillStyle = color;
        g.fillRect(p.x - 13, y, 26 * Math.max(0, Math.min(1, v)), 3);
      });
      // 状態の札(潰走・動揺・補給切れ・弾薬切れ・燃料切れ・密集)
      const tags: [string, string][] = [];
      if (u.routed) tags.push(["潰走", "#555"]);
      else if (u.morale < info.shakenBelow) tags.push(["動揺", "#c79100"]);
      if (u.suppression >= 0.5 && !sea) tags.push(["制圧", "#e67e22"]);
      if (!u.supplied && !sea && view.depots.length > 0) tags.push(["補給×", "#c0392b"]);
      if (u.ammo <= 0 && !sea) tags.push(["弾切", "#c0392b"]);
      if (u.fuel <= 0 && !sea) tags.push(["燃切", "#c0392b"]);
      // 密集:味方と重なり合っている(居座ると砲撃の的・射撃と足が落ち・士気が下がる。combat.crowding)
      if ("crowding" in u && u.crowding && u.crowding.sec > 0) tags.push(["密集", "#b9770e"]);
      if (info.fireBlockedUnderFire && u.underFire && info.artilleryRanges[u.id]) tags.push(["砲撃不可", "#8e44ad"]);
      // 砲弾:尽きた・残りわずか(自軍の砲兵だけ。続けて撃てるのが1時間を切ったら)
      if (info.shellsSeparate && info.artilleryRanges[u.id] && "indirectAmmo" in u && typeof u.indirectAmmo === "number") {
        const sh = info.shells?.[u.id];
        if (u.indirectAmmo <= 0) tags.push(["砲弾なし", "#c0392b"]);
        else if (sh && u.indirectAmmo < sh.sharePerHour) tags.push(["砲弾少", "#b9770e"]);
      }
      let tx = p.x - 13;
      for (const [label, color] of tags) {
        const tw = g.measureText(label).width + 6;
        g.fillStyle = color;
        g.fillRect(tx, p.y - bh / 2 - 26, tw, 13);
        g.fillStyle = "#fff";
        g.fillText(label, tx + 3, p.y - bh / 2 - 15);
        tx += tw + 2;
      }
      // 再生中:撃たれた瞬間に赤く光らせる
      if (replaying && rp) {
        const hit = rp.events.some((e) => e.unitId === u.id && e.type === "hit" && replayT - e.t >= 0 && replayT - e.t < stepSec);
        if (hit) {
          g.strokeStyle = "#ff3b30";
          g.lineWidth = 3;
          g.strokeRect(p.x - bw / 2 - 4, p.y - bh / 2 - 4, bw + 8, bh + 8);
        }
        // 出来事を短い文字で浮かべる(ゲーム内で10分間)
        // 壊滅・潰走・投降・蹂躙は命中の印の大きな文字(hitfx.ts)で出すので、ここでは出さない
        const ev = [...rp.events].reverse().find((e) => e.unitId === u.id && EVENT_POPUPS[e.type] && !BIG_MARKED.has(e.type) && replayT - e.t >= 0 && replayT - e.t < 600);
        if (ev) {
          const label = EVENT_POPUPS[ev.type]!;
          const rise = ((replayT - ev.t) / 600) * 14;
          g.font = "bold 13px sans-serif";
          const tw = g.measureText(label).width + 8;
          g.fillStyle = "#000a";
          g.fillRect(p.x - tw / 2, p.y - bh / 2 - 46 - rise, tw, 17);
          g.fillStyle = ev.type === "breakthrough" || ev.type === "rallied" ? "#7dff9a" : "#ffd27d";
          g.fillText(label, p.x - tw / 2 + 4, p.y - bh / 2 - 33 - rise);
          g.font = "12px sans-serif";
        }
      }
    }
    // 退避群の名前は群れで1つ(重なって画面を埋めないように)
    if (retiringPts.length) {
      const c = { x: retiringPts.reduce((t, q) => t + q.x, 0) / retiringPts.length, y: retiringPts.reduce((t, q) => t + q.y, 0) / retiringPts.length };
      g.font = "11px sans-serif";
      g.fillStyle = "rgba(40, 40, 40, 0.75)";
      g.fillText(`退避中 ${retiringPts.length}隻`, c.x + 8, c.y - 8);
    }

    // 再生中の海戦:砲弾の飛翔と着弾(命中・水柱)、雷跡、被雷・誘爆・撃沈(何が起きたか分かるように、演出を切っても出す)
    if (rp && replaying) {
      drawTorpedoWakes(fx, rp);
      drawMissileTrails(fx, rp);
      drawShellFire(fx, rp);
      drawBigSeaEvents(fx, bigSeaEvents(rp));
      // 陸・空の命中・撃破(海戦の「命中」と同じ見せ方)
      drawHitMarks(fx, rp.hitMarks, tEnd - tStart);
    }
    // 再生中の航空機(部隊の上を飛ぶ)
    if (flavor && replaying) drawSorties(fx, sorties);
    // 再生中の航空司令部の編隊(飛んだことが分かるようにデフォルメ。演出を切っても機と道筋は出す)
    if (rp && replaying && airShow) {
      drawAirShow(fx, airShow, s.replayElapsedMs, Math.max(widthM, heightM) * 0.45, flavor);
      drawAirShowHits(fx, airShow, s.replayElapsedMs);
    }
    // 降るもの(雨・雪)
    if (flavor) drawPrecipitation(g, w, h, view.weather, now);
    // 再生中の速報:地図の左上に、直近の大きな出来事を時刻つきで(古いものから薄れて消える)
    if (rp && replaying) {
      const lines: { t: number; text: string; bad: boolean }[] = [];
      for (const e of rp.events) {
        if (e.t > replayT || !TICKER.has(e.type)) continue;
        const text = describe(e, info);
        if (text) lines.push({ t: e.t, text, bad: TICKER_BAD.has(e.type) });
      }
      const SIGHT: Record<string, string> = { torpedoHit: "敵艦に魚雷命中", magazine: "敵艦が誘爆", sunk: "敵艦を撃沈" };
      for (const x of rp.seaSights ?? []) if (x.t <= replayT) lines.push({ t: x.t, text: SIGHT[x.kind]!, bad: false });
      for (const x of airShow?.notes ?? []) if (x.t <= replayT) lines.push({ t: x.t, text: x.text, bad: false });
      lines.sort((a, b) => a.t - b.t);
      const recent = lines.filter((l) => replayT - l.t <= 600).slice(-5);
      if (recent.length) {
        g.font = "bold 13px sans-serif";
        const clock = (sec: number) => clockOf(info.startHour, sec, info.startDate).replace(/^.*?(\d+:\d+)$/, "$1");
        const rows = recent.map((l) => ({ ...l, s: `${clock(l.t)}  ${l.text}` }));
        const bw = Math.min(w - 24, Math.max(...rows.map((r) => g.measureText(r.s).width)) + 20);
        const bh = rows.length * 20 + 10;
        g.fillStyle = "rgba(10, 20, 35, 0.72)";
        g.fillRect(12, 12, bw, bh);
        rows.forEach((r, i) => {
          const fade = Math.max(0.35, 1 - (replayT - r.t) / 600);
          g.fillStyle = r.bad ? `rgba(255, 120, 110, ${fade})` : `rgba(255, 230, 150, ${fade})`;
          g.fillText(r.s, 22, 30 + i * 20);
        });
        g.font = "12px sans-serif";
      }
    }

    // 範囲選択の枠
    if (box) {
      g.save();
      g.strokeStyle = "#1b8a3a";
      g.fillStyle = "rgba(46, 204, 113, 0.12)";
      g.lineWidth = 1.5;
      g.setLineDash([5, 4]);
      const x = Math.min(box.x0, box.x1);
      const y = Math.min(box.y0, box.y1);
      g.fillRect(x, y, Math.abs(box.x1 - box.x0), Math.abs(box.y1 - box.y0));
      g.strokeRect(x, y, Math.abs(box.x1 - box.x0), Math.abs(box.y1 - box.y0));
      g.restore();
    }

    // 制空の円を引いている間(CAP2)
    if (coverDrag) {
      const c0 = S(coverDrag.center);
      g.save();
      g.strokeStyle = "#e67e22";
      g.fillStyle = "#e67e2222";
      g.lineWidth = 2;
      g.setLineDash([10, 5]);
      g.beginPath();
      g.arc(c0.x, c0.y, coverDrag.radiusM * cam.scale, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.setLineDash([]);
      g.font = "bold 12px sans-serif";
      g.fillStyle = "#111";
      g.fillText(coverDrag.text, c0.x + 8, c0.y - coverDrag.radiusM * cam.scale - 6);
      g.restore();
    }

    // ドラッグ中の向き
    if (dragFacing) {
      const p = S(dragFacing.at);
      g.fillStyle = "#e67e22";
      g.beginPath();
      g.arc(p.x, p.y, 5, 0, Math.PI * 2);
      g.fill();
      if (dragFacing.facing !== null) {
        const rad = (dragFacing.facing * Math.PI) / 180;
        g.strokeStyle = "#e67e22";
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(p.x, p.y);
        g.lineTo(p.x + Math.sin(rad) * 30, p.y - Math.cos(rad) * 30);
        g.stroke();
      }
    }

    // その場で回頭の下書き:部隊の位置から、新しい向きへ橙の矢印
    if (s.phase === "planning") {
      for (const o of Object.values(s.orders)) {
        if (!o.waypoints || o.waypoints.length > 0 || o.facingOnArrival == null) continue;
        const u = view.own.find((x) => x.id === o.unitId);
        if (!u || isShip(u) || isAir(u)) continue;
        const p = S(u.pos);
        const rad = (o.facingOnArrival * Math.PI) / 180;
        const tip = { x: p.x + Math.sin(rad) * 34, y: p.y - Math.cos(rad) * 34 };
        g.strokeStyle = "#e67e22";
        g.fillStyle = "#e67e22";
        g.lineWidth = 3;
        g.setLineDash([5, 3]);
        g.beginPath();
        g.moveTo(p.x + Math.sin(rad) * 12, p.y - Math.cos(rad) * 12);
        g.lineTo(tip.x, tip.y);
        g.stroke();
        g.setLineDash([]);
        g.beginPath();
        g.moveTo(tip.x + Math.sin(rad) * 7, tip.y - Math.cos(rad) * 7);
        g.lineTo(tip.x + Math.sin(rad + 2.4) * 8, tip.y - Math.cos(rad + 2.4) * 8);
        g.lineTo(tip.x + Math.sin(rad - 2.4) * 8, tip.y - Math.cos(rad - 2.4) * 8);
        g.closePath();
        g.fill();
      }
    }

    // 縮尺バー(右下。左下は凡例のボタン)
    {
      const m = scaleBarM(cam.scale, 140);
      const px = m * cam.scale;
      const x0 = w - px - 18;
      const y0 = h - 16;
      g.fillStyle = "#fffc";
      g.fillRect(x0 - 6, y0 - 18, px + 12, 26);
      g.strokeStyle = "#111";
      g.lineWidth = 2;
      g.lineCap = "butt";
      g.beginPath();
      g.moveTo(x0, y0 - 5);
      g.lineTo(x0, y0);
      g.lineTo(x0 + px, y0);
      g.lineTo(x0 + px, y0 - 5);
      g.stroke();
      g.fillStyle = "#111";
      g.fillText(m >= 1000 ? `${m / 1000}km` : `${m}m`, x0 + 2, y0 - 7);
    }

    // 手引きの印(いまの段が指す地点)
    const tut = s.tutorial;
    const mark = tut?.def.steps[tut.step]?.mark;
    if (mark) {
      const p = S(mark);
      g.save();
      g.strokeStyle = "#ffb300";
      g.lineWidth = 4;
      g.setLineDash([]);
      for (const r of [16, 26]) {
        g.globalAlpha = r === 16 ? 1 : 0.5;
        g.beginPath();
        g.arc(p.x, p.y, r, 0, Math.PI * 2);
        g.stroke();
      }
      g.globalAlpha = 1;
      if (mark.label) {
        g.font = "bold 13px sans-serif";
        const tw = g.measureText(mark.label).width + 10;
        g.fillStyle = "#ffb300";
        g.fillRect(p.x + 28, p.y - 34, tw, 18);
        g.fillStyle = "#111";
        g.fillText(mark.label, p.x + 33, p.y - 20);
      }
      g.restore();
    }
  });

  // ---- 操作 ----
  const unitAt = (sx: number, sy: number): OwnUnitView | null => {
    // 艦艇を先に(母艦の上の航空隊より、母艦を選びやすく)。待っている航空隊は地図からは選ばない
    const order = [...view.own].filter((u) => !(u.air && GROUNDED.has(u.air.status)));
    for (const u of order) {
      const p = toScreen(cam, u.pos, size.w, size.h);
      if (Math.abs(p.x - sx) < 15 && Math.abs(p.y - sy) < 13) {
        // 任務部隊の隷下の戦隊を押したら、基準の戦隊を選ぶ
        const pick = mapPickOf(u.id, view, info.mySide);
        return pick === u.id ? u : (view.own.find((x) => x.id === pick) ?? u);
      }
    }
    return null;
  };
  /** 押した位置にある敵の印(撃破を確かめたものは除く) */
  const contactAt = (sx: number, sy: number): ContactView | null => {
    // 重なっていれば、まとめた印の代表(空母が先)を選ぶ
    const groups = shipClusters(view.contacts);
    const hits = view.contacts.filter((c) => {
      if (c.destroyed) return false;
      const p = toScreen(cam, c.pos, size.w, size.h);
      return Math.abs(p.x - sx) < 14 && Math.abs(p.y - sy) < 12;
    });
    return hits.find((c) => groups.get(c.contactId)?.rep === c.contactId) ?? hits.find((c) => c.carrier) ?? hits[0] ?? null;
  };
  const local = (e: React.PointerEvent) => {
    const r = canvasRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const rightClick = useRef<{ x: number; y: number } | null>(null);
  const onPointerDown = (e: React.PointerEvent) => {
    (e.target as Element).setPointerCapture(e.pointerId);
    const p = local(e);
    // 右・中ボタンのドラッグは、部隊を選んでいても照準中でも、いつでもスクロール
    if (e.button === 1 || e.button === 2) {
      e.preventDefault();
      drag.current = { kind: "pan", start: toWorld(cam, p.x, p.y, size.w, size.h), sx: p.x, sy: p.y, cam, shift: false };
      // 照準中の右クリック(動かさずに離す)は取り消し
      rightClick.current = e.button === 2 ? p : null;
      return;
    }
    pointers.current.set(e.pointerId, p);
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { d: Math.hypot(a!.x - b!.x, a!.y - b!.y), scale: cam.scale };
      drag.current = null;
      setDragFacing(null);
      return;
    }
    const world = toWorld(cam, p.x, p.y, size.w, size.h);
    const planning = s.phase === "planning";
    if (planning && s.targeting) {
      const t = s.targeting;
      if (t.kind === "fireMission") game.addHq({ side: info.mySide, type: "fireMission", unitId: t.unitId, target: world });
      else if (t.kind === "airborneDrop") game.addHq({ side: info.mySide, type: "airborneDrop", unitId: t.unitId, target: world });
      else if (t.kind === "navalGunfire") game.addHq({ side: info.mySide, type: "navalGunfire", target: world });
      else if (t.kind === "airRecon") game.addHq({ side: info.mySide, type: "airRecon", target: world });
      else if (t.kind === "airSuperiority") game.addHq({ side: info.mySide, type: "airSuperiority", target: world });
      else if (t.kind === "airStrike" || t.kind === "interdiction") game.addHq({ side: info.mySide, type: t.kind, target: world, ...(t.escort ? { escort: t.escort } : {}) });
      else if (t.kind === "patrol") game.addHq({ side: info.mySide, type: "patrol", unitId: t.unitId, target: world });
      else if (t.kind === "ambushTeam") {
        // 隠れられない地形・遠すぎる地点は受け付けず、選び直してもらう
        const src = view.own.find((u) => u.id === t.unitId);
        if (src && !ambushTeamPointError(info, src.pos, world)) game.addHq({ side: info.mySide, type: "ambushTeam", unitId: t.unitId, target: world });
        else game.setTargeting(t);
      }
      else if (t.kind === "airAssault") {
        // 遠すぎる地点は受け付けず、選び直してもらう(地形はサーバーが確かめる)
        const src = view.own.find((u) => u.id === t.unitId);
        const r = info.airAssault?.rangeM ?? 0;
        if (src && Math.hypot(world.x - src.pos.x, world.y - src.pos.y) <= r) game.addHq({ side: info.mySide, type: "airAssault", unitId: t.unitId, target: world });
        else game.setTargeting(t);
      }
      else if (t.kind === "airRequest")
        game.addHq({ side: info.mySide, type: "airRequest", force: t.force, kind: t.request, target: world, ...(t.turn !== undefined ? { turn: t.turn } : {}), ...(t.unitId ? { unitId: t.unitId } : {}) });
      else if (t.kind === "engineerLine") {
        const fit = t.from && info.engineering ? engineerLineEnd(t, world, info.engineering) : null;
        if (!t.from) game.setTargeting({ ...t, from: world });
        else if (fit && !fit.ok) game.setTargeting(t);
        else if (t.work === "mines") game.addHq({ side: info.mySide, type: "layMines", unitId: t.unitId, from: t.from, to: fit?.end ?? world, mines: t.mines ?? "mixed", ...(t.density && t.density !== "standard" ? { density: t.density } : {}) });
        else if (t.work === "bridge") game.addHq({ side: info.mySide, type: "bridgeRiver", unitId: t.unitId, from: t.from, to: world });
        else game.addHq({ side: info.mySide, type: "buildObstacle", unitId: t.unitId, from: t.from, to: fit?.end ?? world, obstacle: t.work });
      } else if (t.kind === "breachObstacle") {
        // 押した所にいちばん近い、知っている敵の障害物(画面で 30px 以内)の上の点
        const near = (view.obstacles ?? [])
          .filter((o) => o.side !== info.mySide && o.builtM > 0)
          .map((o) => ({ o, hit: nearestOnSegment(world, o.a, builtEnd(o)) }))
          .filter((x) => x.hit.dist * cam.scale <= 30)
          .sort((p, q) => p.hit.dist - q.hit.dist)[0];
        if (near) game.addHq({ side: info.mySide, type: "breachObstacle", unitId: t.unitId, obstacleId: near.o.id, at: near.hit.point });
        else game.setTargeting(t);
      } else if (t.kind === "demolishBridge" || t.kind === "repairBridge") {
        // 押した所にいちばん近い橋(画面で 30px 以内。出来上がった浮橋も)
        const near = [...info.bridges, ...pontoonBridges(view.pontoons)]
          .map((b) => ({ b, d: Math.hypot(b.x - world.x, b.y - world.y) * cam.scale }))
          .filter((x) => x.d <= 30)
          .sort((p, q) => p.d - q.d)[0];
        if (near) game.addHq({ side: info.mySide, type: t.kind, bridgeId: near.b.id });
        else game.setTargeting(t);
      }
      else game.addHq({ side: info.mySide, type: t.kind, target: world });
      return;
    }
    const hit = unitAt(p.x, p.y);
    // Shift+クリックで、まとめた選択に加える・外す
    if (hit && e.button === 0 && e.shiftKey && planning) {
      game.toggleGroup(hit.id);
      return;
    }
    // 選んでいる自分の陸の部隊の印を押したままドラッグ:その場で回頭(動かずに向きだけ変える。目的地は消して止まる)
    const selUnit = planning && hit && hit.id === s.selected && s.group.length < 2 && e.button === 0 ? view.own.find((x) => x.id === hit.id) : undefined;
    if (selUnit && !isShip(selUnit) && !isAir(selUnit) && controls(s, selUnit.id)) {
      drag.current = { kind: "face", start: selUnit.pos, sx: p.x, sy: p.y, cam, shift: false };
      setDragFacing({ at: selUnit.pos, facing: null });
      return;
    }
    // 航空隊(戦闘機)を選んで味方の艦の印から押したまま引く:その戦隊の上空直衛を、引いた距離まで追う範囲で(CAP2)
    const coverAir = planning && s.selected && e.button === 0 ? view.own.find((x) => x.id === s.selected && isAir(x)) : undefined;
    if (hit && coverAir && coverAir.air?.status === "ready" && !packageLeadOf(coverAir.id, s) && info.fleet?.airToes[coverAir.toe]?.role === "fighter") {
      // 任務部隊の基準の戦隊に読み替えず、押した所にいちばん近い艦の戦隊を守る
      const ship = view.own
        .filter((x) => isShip(x) && x.strength > 0)
        .map((x) => ({ x, d: Math.hypot(toScreen(cam, x.pos, size.w, size.h).x - p.x, toScreen(cam, x.pos, size.w, size.h).y - p.y) }))
        .filter((q) => q.d < 15)
        .sort((q, r) => q.d - r.d)[0]?.x;
      const over = ship && view.squadrons ? squadronIdOf(ship.id, view) : undefined;
      // 守る範囲は、守る戦隊の真ん中(空母があれば空母)から測る
      const anchor = over ? capAnchorPos(over, view, info) : undefined;
      if (ship && over && anchor) {
        drag.current = { kind: "cover", start: anchor, sx: p.x, sy: p.y, cam, shift: false, air: coverAir.id, over, tap: hit.id };
        return;
      }
    }
    if (hit && e.button === 0) {
      game.select(hit.id);
      return;
    }
    const grouped = s.group.length >= 2;
    // 何も選んでいないか、まとめて選んでいるときの Shift+ドラッグは範囲選択
    if (planning && e.button === 0 && e.shiftKey && (!s.selected || grouped)) {
      drag.current = { kind: "box", start: world, sx: p.x, sy: p.y, cam, shift: true };
      setBox({ x0: p.x, y0: p.y, x1: p.x, y1: p.y });
      return;
    }
    if (planning && grouped && e.button === 0) {
      drag.current = { kind: "order", start: world, sx: p.x, sy: p.y, cam, shift: false };
      setDragFacing({ at: world, facing: null });
      return;
    }
    // 攻撃隊の編成中:先頭の隊を選んでいれば、敵の印を押すと主目標、Shift+クリックで経由点
    const pd = planning && e.button === 0 && s.pkgDraft && s.selected === s.pkgDraft.lead ? s.pkgDraft : undefined;
    if (pd) {
      const target = contactAt(p.x, p.y);
      if (target) game.setPkgDraft({ ...pd, target: target.contactId });
      else if (e.shiftKey && pd.route.length < (info.fleet?.airPackage?.maxWaypoints ?? 10)) game.setPkgDraft({ ...pd, route: [...pd.route, world] });
      return;
    }
    // 航空隊:敵の印を押すと攻撃、海・地図を押すとそこを索敵(往復は自動)
    const airSel = planning && s.selected && e.button === 0 ? view.own.find((x) => x.id === s.selected && isAir(x)) : undefined;
    // 攻撃隊に編入した隊は、1隊ずつの命令を出さない(攻撃隊の欄の先頭の隊で決める)
    if (airSel && packageLeadOf(airSel.id, s)) return;
    if (airSel) {
      const target = contactAt(p.x, p.y);
      const shape = searchShapeChosen(airSel, info);
      // 経路・区域の索敵:Shift+クリックで経由点を足す(往復が届く所まで)
      if (!target && e.shiftKey && (shape === "route" || shape === "area")) {
        const prev = s.orders[airSel.id]?.air;
        const res = addSearchWaypoint(airSel, world, view, info, prev);
        if ("error" in res) setAirNote(res.error);
        else if (prev?.kind === "search") game.setOrder(airSel.id, { air: { ...prev, route: res.route } as never });
        else setAirNote(`経由点 ${res.route.length}つ。最後に${shape === "area" ? "円を描いて" : "海を押して"}終わりを決めます`);
        return;
      }
      // 区域の哨戒・制空の任務・区域の索敵を選んでいれば、押した所を真ん中に、引いた距離を半径にする(離したときに決める。CAP2)
      if (!target && (patrolMissionChosen(airSel, info) || shape === "area")) {
        drag.current = { kind: "cover", start: world, sx: p.x, sy: p.y, cam, shift: false, air: airSel.id };
        return;
      }
      // 出す機数:下書きの命令にあればそれ、なければ欄で決めた機数
      const prev = s.orders[airSel.id]?.air;
      const n = prev && prev.kind !== "return" && prev.kind !== "rearm" && prev.kind !== "package" ? prev.aircraft : airSendDraft.get(airSel.id);
      // 選んだ任務プリセットと「詳しく」の値で命令を作る(区域の哨戒・扇の索敵は海を押した所が真ん中)
      game.setOrder(airSel.id, { air: airOrderAt(airSel, target?.contactId, world, info, n) as never });
      return;
    }
    // 海戦の戦隊:敵の印を押すと交戦(距離の帯は今のまま。なければ保つ)、海を押すとそこへ向かう
    const sqId = planning && s.selected && e.button === 0 && view.squadrons ? squadronIdOf(s.selected, view) : undefined;
    if (sqId) {
      const target = contactAt(p.x, p.y);
      const sq = view.squadrons![sqId]!;
      const draft = s.seaOrders[sqId];
      if (target) game.setSeaOrder(sqId, { engage: { target: target.contactId, band: draft?.engage?.band ?? sq.engage?.band ?? "hold" } });
      else if (e.shiftKey && (draft?.toward || (!draft?.course && !draft?.follow && sq.toward))) {
        // Shift+クリック:経由点を後ろに足す(今の命令の道筋に続ける)
        const toward = draft?.toward ?? sq.toward!;
        const route = [...(draft?.toward ? (draft.route ?? []) : (sq.route ?? [])), world].slice(0, 10);
        game.setSeaOrder(sqId, { toward, route, course: undefined, follow: undefined });
      } else game.setSeaOrder(sqId, { toward: world, route: undefined, course: undefined, follow: undefined });
      return;
    }
    // 敵の印を押すと追撃(目的地として敵の部隊を選ぶ。経由点・到着後の向きは使わない)
    const enemy = planning && s.selected && e.button === 0 ? contactAt(p.x, p.y) : null;
    if (enemy && s.selected) {
      const u = view.own.find((x) => x.id === s.selected);
      const moveMode = u ? intendedMode(u, s.orders[s.selected]) : undefined;
      game.setOrder(s.selected, { pursue: enemy.contactId, waypoints: undefined, facingOnArrival: undefined, ...(moveMode ? { moveMode } : {}) });
      return;
    }
    if (planning && s.selected && e.button === 0) {
      drag.current = { kind: "order", start: world, sx: p.x, sy: p.y, cam, shift: e.shiftKey };
      setDragFacing({ at: world, facing: null });
      return;
    }
    drag.current = { kind: "pan", start: world, sx: p.x, sy: p.y, cam, shift: false };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const p = local(e);
    if ((s.targeting?.kind === "fireMission" && info.fireObservation) || (s.targeting?.kind === "engineerLine" && s.targeting.from)) setFireHover(toWorld(cam, p.x, p.y, size.w, size.h));
    else if (fireHover) setFireHover(null);
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, p);
    if (pinch.current && pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const d = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      setCam((c) => clampCam({ ...c, scale: pinch.current!.scale * (d / pinch.current!.d) }));
      return;
    }
    const d = drag.current;
    if (!d) return;
    if (d.kind === "pan") {
      setCam(panBy(d.cam, -(p.x - d.sx), -(p.y - d.sy)));
    } else if (d.kind === "box") {
      setBox({ x0: d.sx, y0: d.sy, x1: p.x, y1: p.y });
    } else if (d.kind === "cover") {
      const u = view.own.find((x) => x.id === d.air);
      if (u && Math.hypot(p.x - d.sx, p.y - d.sy) > 10) {
        const w = toWorld(cam, p.x, p.y, size.w, size.h);
        const radiusM = coverRadius(Math.hypot(w.x - d.start.x, w.y - d.start.y));
        const prev = s.orders[u.id]?.air;
        const n = prev && prev.kind !== "return" && prev.kind !== "rearm" && prev.kind !== "package" ? prev.aircraft : airSendDraft.get(u.id);
        const mission = d.over ? info.fleet?.airMissions?.find((m) => m.kind === "cap")?.id : undefined;
        const searching = !d.over && searchShapeChosen(u, info) === "area";
        const t = searching ? undefined : coverageThicknessOf(info, d.over ? onStationAircraft(u, info, n, mission) : onStationAircraft(u, info, n, airMissionDraft.get(u.id)?.mission), radiusM);
        setCoverDrag({ center: d.start, radiusM, text: `${d.over ? "守る範囲" : searching ? "索敵の区域 半径" : "半径"} ${Math.round(radiusM / 1000)}km${t !== undefined ? `・${coverageText(t)}` : ""}` });
      } else setCoverDrag(null);
    } else if (Math.hypot(p.x - d.sx, p.y - d.sy) > 10) {
      setDragFacing({ at: d.start, facing: bearingDeg(d.start, toWorld(cam, p.x, p.y, size.w, size.h)) });
    }
  };

  const onPointerUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    const d = drag.current;
    drag.current = null;
    const rc = rightClick.current;
    rightClick.current = null;
    if (rc && e.button === 2 && s.targeting) {
      const p = local(e);
      if (Math.hypot(p.x - rc.x, p.y - rc.y) < 6) {
        game.setTargeting(null);
        setFireHover(null);
        return;
      }
    }
    // 右クリック(動かさずに離す)で移動命令を取り消す(ユーザー判断 2026-12):押した自分の陸の部隊、なければ選んでいる部隊。
    // このターンに出した移動の下書きがあればそれを消し(前のターンの経路は残る)、下書きがなく前のターンの経路で動いていれば止める
    if (rc && e.button === 2 && !s.targeting && s.phase === "planning") {
      const p = local(e);
      if (Math.hypot(p.x - rc.x, p.y - rc.y) < 6) {
        const hit = unitAt(p.x, p.y);
        const ids = hit ? [hit.id] : s.group.length >= 2 ? s.group : s.selected ? [s.selected] : [];
        for (const id of ids) {
          const u = view.own.find((x) => x.id === id);
          if (!u || isShip(u) || isAir(u) || !controls(s, id) || u.ambushTeam) continue;
          const o = s.orders[id];
          const drafted = !!o && (o.waypoints !== undefined || (o.pursue !== undefined && o.pursue !== null));
          if (drafted) game.setOrder(id, { waypoints: undefined, pursue: undefined, facingOnArrival: undefined });
          else if (u.route.length > 0 || u.pursuing) game.setOrder(id, { waypoints: [], pursue: null, facingOnArrival: null });
        }
        return;
      }
    }
    if (d?.kind === "box") {
      const p = local(e);
      const [x0, x1] = [Math.min(d.sx, p.x), Math.max(d.sx, p.x)];
      const [y0, y1] = [Math.min(d.sy, p.y), Math.max(d.sy, p.y)];
      const inside = view.own.filter((u) => {
        const q = toScreen(cam, u.pos, size.w, size.h);
        return q.x >= x0 && q.x <= x1 && q.y >= y0 && q.y <= y1;
      });
      game.setGroup(inside.map((u) => u.id));
      setBox(null);
      return;
    }
    if (d?.kind === "cover") {
      setCoverDrag(null);
      const u = view.own.find((x) => x.id === d.air);
      const p = local(e);
      const moved = Math.hypot(p.x - d.sx, p.y - d.sy) > 10;
      if (!u) return;
      if (d.over && !moved) {
        // 押しただけなら、今までどおり艦を選ぶ
        if (d.tap) game.select(d.tap);
        return;
      }
      const prev = s.orders[u.id]?.air;
      const n = prev && prev.kind !== "return" && prev.kind !== "rearm" && prev.kind !== "package" ? prev.aircraft : airSendDraft.get(u.id);
      const w = toWorld(cam, p.x, p.y, size.w, size.h);
      const r = coverRadius(Math.hypot(w.x - d.start.x, w.y - d.start.y));
      if (d.over) game.setOrder(u.id, { air: capOrderWithRadius(u, d.over, r, info, n) as never });
      else if (searchShapeChosen(u, info) === "area") game.setOrder(u.id, { air: (moved ? areaSearchOrderWithRadius(u, d.start, r, info, n) : airOrderAt(u, undefined, d.start, info, n)) as never });
      else game.setOrder(u.id, { air: (moved ? patrolOrderWithRadius(u, d.start, r, info, n) : airOrderAt(u, undefined, d.start, info, n)) as never });
      return;
    }
    if (d?.kind === "face" && s.selected) {
      // ドラッグしなければ(押しただけ)何もしない。ドラッグした向きへその場で回頭
      if (dragFacing?.facing != null) game.setOrder(s.selected, { waypoints: [], pursue: undefined, facingOnArrival: dragFacing.facing });
      setDragFacing(null);
      return;
    }
    if (d?.kind === "order" && s.group.length >= 2) {
      game.orderGroup(d.start, dragFacing?.facing ?? null);
    } else if (d?.kind === "order" && s.selected) {
      const existing = s.orders[s.selected]?.waypoints ?? [];
      const waypoints = d.shift ? [...existing, d.start] : [d.start];
      const u = view.own.find((x) => x.id === s.selected);
      // 移動のしかたは隊形から決めて、毎回はっきり送る(前のターンの移動モードを引き継がない)
      const moveMode = u ? intendedMode(u, s.orders[s.selected]) : undefined;
      game.setOrder(s.selected, { waypoints, pursue: undefined, facingOnArrival: dragFacing?.facing ?? null, ...(moveMode ? { moveMode } : {}) });
    }
    setDragFacing(null);
  };

  return (
    <div ref={wrapRef} className="map">
      <canvas
        ref={canvasRef}
        style={{ width: size.w, height: size.h, cursor: s.targeting ? "crosshair" : "default", touchAction: "none" }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onContextMenu={(e) => e.preventDefault()}
        data-testid="map"
      />
      {/* 飾り:地図の縁の額と、手描き風の方位盤(押せない。地図の北は上) */}
      <div className="map-frame" aria-hidden="true" />
      <svg className="compass" viewBox="-56 -60 112 112" aria-hidden="true">
        <circle r="34" fill="none" stroke="currentColor" strokeWidth="1" />
        <circle r="29" fill="none" stroke="currentColor" strokeWidth="0.5" strokeDasharray="2 2" />
        <path d="M0 -44 L7 0 L0 6 L-7 0 Z" fill="currentColor" />
        <path d="M0 44 L7 0 L0 -6 L-7 0 Z" fill="none" stroke="currentColor" strokeWidth="1" />
        <path d="M44 0 L0 5 L-6 0 L0 -5 Z M-44 0 L0 5 L6 0 L0 -5 Z" fill="none" stroke="currentColor" strokeWidth="0.8" />
        <text y="-47" textAnchor="middle" fontSize="13" fontWeight="bold" fill="currentColor">N</text>
      </svg>
      {airNote && !s.targeting && (
        <div className="hint" data-testid="air-note">
          {airNote}
        </div>
      )}
      {s.targeting && (
        <div className="hint">
          {s.targeting.kind === "demolishBridge" || s.targeting.kind === "repairBridge"
            ? "橋の印を押して指定"
            : s.targeting.kind === "engineerLine"
              ? s.targeting.from
                ? "終わりの点を押して指定"
                : s.targeting.work === "bridge"
                  ? "手前の岸を押し、次に向こう岸を押して指定"
                  : "線の始めの点を押し、次に終わりの点を押して指定"
              : s.targeting.kind === "breachObstacle"
                ? "知っている敵の障害物の上を押して、通路を開ける所を指定"
                : "地図を押して地点を指定"}(右クリックか Esc で取り消し)
          {s.targeting.kind === "fireMission" && info.fireObservation && fireHover && (
            <span data-testid="fire-preview"> ― {OBS_PREVIEW[previewFireObservation(view, fireHover, info.fireObservation)]}</span>
          )}
        </div>
      )}
      <div className="map-tools">
        <button title="拡大(+ キー / Ctrl+ホイール / ピンチ)" onClick={() => setCam((c) => zoomAt(c, ZOOM_STEP, size.w / 2, size.h / 2))}>
          ＋
        </button>
        <button title="縮小(- キー)" onClick={() => setCam((c) => zoomAt(c, 1 / ZOOM_STEP, size.w / 2, size.h / 2))}>
          －
        </button>
        <button title="マップ全体を表示" onClick={() => setCam(fitCamera(widthM, heightM, size.w, size.h))}>
          全体
        </button>
        {view.depots.length > 0 && (
          <label title="自軍の補給路(集積所から道路をたどって各部隊へ)を表示">
            <input type="checkbox" checked={showSupply} onChange={(e) => setShowSupply(e.target.checked)} />
            補給路
          </label>
        )}
        {s.phase === "replay" && (
          <span className="replay-ctl" data-testid="replay-ctl">
            再生
            {REPLAY_SPEEDS.map((v) => (
              <button key={v} className={s.replaySpeed === v ? "on" : ""} onClick={() => game.setReplaySpeed(v)} data-testid={`replay-speed-${v}`} title={`再生の速さ ${v}倍`}>
                {v === 0.25 ? "とても遅い" : v === 0.5 ? "遅い" : v === 1 ? "普通" : "速い"}
              </button>
            ))}
            <button onClick={game.toggleReplayPause} data-testid="replay-pause">
              {s.replayPaused ? "▶" : "❚❚"}
            </button>
          </span>
        )}
        <label title="演出(再生中の航空機・着弾の煙・発砲の閃光・天候・夜の暗さ・燃える残骸)。ルールには関わらない">
          <input
            type="checkbox"
            checked={flavor}
            onChange={(e) => setFlavor(e.target.checked)}
          />
          演出
        </label>
      </div>
      <details className="legend">
        <summary>凡例</summary>
        <ul>
          <li>兵科記号(NATO式):自軍=長方形・敵=菱形・正体不明=四つ葉の枠。中の印は 歩兵=× 機甲=楕円 対戦車=Λ 砲兵=● 偵察=/ 対空=弧、重ねる印は 機械化・装甲=楕円 空挺=翼(グライダーは点線) 水陸両用=波。枠の上は規模(I 中隊・II 大隊・III 連隊・X 旅団)。縦隊は小さく連なり、展開中は点線の枠</li>
          <li>記号の右上の小さな記号:戦いの前に配属された中隊(歩兵直協の戦車・突撃砲など。×2 は2個中隊)。中隊は部隊の一部として撃ち、撃たれる。装甲の中隊は近くの敵から歩兵が護衛する。内訳と残りは部隊の欄</li>
          <li><span className="sw" style={{ background: "#2e8b57" }} />戦力 <span className="sw" style={{ background: "#e67e22" }} />制圧 <span className="sw" style={{ background: "#2f6db5" }} />士気(部隊の下の棒)</li>
          <li><span className="line" style={{ borderColor: "#2e8b57" }} /><span className="line" style={{ borderColor: "#c0392b" }} />前のターンの撃ち合い(緑=押した・赤=押された・橙=互角。太いほど激しい。破線は終わりまで撃ち合っていた相手。数字は 与えた損害の段階 / 受けた損害)</li>
          <li>▼12:前のターンに失った戦力(%)</li>
          <li><span className="line solid" style={{ borderColor: "#ffd400" }} />自軍の射撃 <span className="line solid" style={{ borderColor: "#ff4d4d" }} />敵の射撃(再生中)</li>
          <li><span className="dot" style={{ background: "#e67e22" }} />味方の砲撃・空襲 <span className="dot" style={{ background: "#b03a2e" }} />敵の砲撃・空襲(見えたものだけ)</li>
          <li>⊕ 照準:このターンに着弾する砲撃・空襲(茶・紫)/要請中(橙)</li>
          <li><span className="line" style={{ borderColor: "#c0392b" }} />追撃(部隊を選んで敵の印を押す。見失えば最後に見た位置まで行って止まる)</li>
          <li>部隊の下の帯:正面幅(展開して受け持つ幅。戦力が5割を割ると縮む)。敵は規模まで見えていれば表示</li>
          <li>部隊を選ぶと、阻止圏(帯のまわりの塗り)と射程(点線)を表示</li>
          <li><span className="line solid" style={{ borderColor: "#2ecc71" }} />補給路(太いほど多くの部隊が使う。選んだ部隊の補給路は濃い緑)◆ 自軍の集積所</li>
          <li><span className="dot" style={{ background: "transparent", border: "2px dashed #c0392b" }} />補給路を断たれた部隊</li>
          <li>スクロール:ホイール/2本指・右ドラッグ・矢印キー/WASD 拡大縮小:Ctrl+ホイール/ピンチ・+/-</li>
          <li>移動命令の取り消し:部隊(または選んでいる部隊)を右クリック。このターンの下書きを消し、下書きがなければ前のターンからの移動を止める</li>
        </ul>
      </details>
    </div>
  );
}

/**
 * 工兵の線の終わりの点。障害物は上限の長さで切り、浮橋は切らずに長さの範囲外なら ok=false(押しても送らない)
 */
export function engineerLineEnd(
  t: { work: "mines" | "wire" | "ditch" | "bridge"; from?: Vec2 },
  to: Vec2,
  rules: { minLengthM: number; maxLengthM: number; bridgingMaxM?: number },
): { end: Vec2; len: number; ok: boolean } {
  const from = t.from ?? to;
  const d = Math.hypot(to.x - from.x, to.y - from.y);
  if (t.work === "bridge") return { end: to, len: d, ok: d > 0 && d <= (rules.bridgingMaxM ?? Infinity) };
  const k = d > rules.maxLengthM ? rules.maxLengthM / d : 1;
  const end = { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k };
  const len = d * k;
  return { end, len, ok: len >= rules.minLengthM };
}
