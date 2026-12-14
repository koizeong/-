import type { ReplayHitMark } from "@brigade/sim-core";
import { bombMs, h01, type AirShow, type DrawCtx } from "./flavor.js";

/**
 * 陸・空の戦いの命中の演出(海戦の「命中」と同じ見せ方。ルールには関わらない)。
 * 霧を通した再生の命中の印 `SideReplay.hitMarks` から:
 * - 敵に当たった(自軍の戦果):橙の炸裂と黄の文字「命中!」「有効弾!」「大損害!」、撃破・潰走・投降・蹂躙は大きな文字と爆発
 * - 自軍が受けた:赤い炸裂と「被弾 −n%」、壊滅・潰走・投降・蹂躙は赤い大きな文字と爆発
 * 長さはターンの長さに合わせる(陸の1時間のターンも、ナポレオン戦争の15分のターンも、再生の画面では同じくらいの間だけ見える)
 */

/** 炸裂・文字の残る長さ(ターンの長さに対する割合) */
const HIT_SHARE = 0.12;
const BIG_SHARE = 0.2;

const BIG_OUT: Record<Exclude<ReplayHitMark["kind"], "hit">, string> = {
  destroyed: "撃破!",
  routed: "敵潰走!",
  surrendered: "敵投降!",
  overrun: "蹂躙!",
  ambushed: "伏撃!",
};

const BIG_IN: Record<Exclude<ReplayHitMark["kind"], "hit">, string> = {
  destroyed: "壊滅!",
  routed: "潰走!",
  surrendered: "投降!",
  overrun: "蹂躙された!",
  ambushed: "伏撃された!",
};

/** 敵に与えた損害の文字(戦力の割合で3段階) */
export function hitLabel(m: ReplayHitMark): string {
  // 盤上の航空隊:撃ち落とした・落とされた
  if (m.air) {
    if (m.dir === "in") return m.kind === "hit" ? `被撃墜 −${Math.max(1, Math.round((m.loss ?? 0) * 100))}%` : "全機喪失";
    return m.kind === "hit" ? "撃墜!" : "全機撃墜!";
  }
  if (m.dir === "in" && m.kind !== "hit") return BIG_IN[m.kind];
  if (m.dir === "in") return `被弾 −${Math.max(1, Math.round((m.loss ?? 0) * 100))}%`;
  if (m.kind !== "hit") return BIG_OUT[m.kind];
  const loss = m.loss ?? 0;
  return loss >= 0.04 ? "大損害!" : loss >= 0.015 ? "有効弾!" : "命中!";
}

function outline(g: CanvasRenderingContext2D, text: string, x: number, y: number, px: number, color: string) {
  g.font = `bold ${px}px sans-serif`;
  g.lineWidth = px >= 16 ? 4 : 3;
  g.strokeStyle = "rgba(0,0,0,0.78)";
  g.strokeText(text, x, y);
  g.fillStyle = color;
  g.fillText(text, x, y);
  g.font = "12px sans-serif";
}

/** 命中の炸裂と文字。turnSpan はこのターンの長さ(秒) */
export function drawHitMarks(d: DrawCtx, marks: readonly ReplayHitMark[] | undefined, turnSpan: number) {
  if (!marks?.length) return;
  const { t } = d;
  const hitSec = Math.max(60, turnSpan * HIT_SHARE);
  const bigSec = Math.max(90, turnSpan * BIG_SHARE);
  marks.forEach((m, n) => {
    const dur = m.kind !== "hit" ? bigSec : hitSec;
    const age = t - m.t;
    if (age < 0 || age > dur) return;
    drawHitMark(d, m, age / dur, n);
  });
}

/** 印を1つ描く(k:0〜1 の進み、n:ずらしの種) */
export function drawHitMark(d: DrawCtx, m: ReplayHitMark, k: number, n: number) {
  const { g, S } = d;
  {
    const big = m.kind !== "hit";
    const p = S(m);
    // 同じ所に重ならないよう、印ごとに少しずらす
    const ox = (h01(n * 31 + 7) - 0.5) * 10;
    const oy = (h01(n * 37 + 3) - 0.5) * 10;
    const x = p.x + ox;
    const y = p.y + oy;
    const out = m.dir === "out";
    if (big) {
      // 撃破など:火の玉と黒い煙、広がる輪
      const r = 10 + 24 * Math.min(1, k * 2);
      g.fillStyle = `rgba(40, 35, 30, ${0.55 * (1 - k)})`;
      g.beginPath();
      g.arc(x, y - 14 * k, r * 1.15, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = out ? `rgba(255, 120, 20, ${0.9 * (1 - k)})` : `rgba(220, 50, 40, ${0.85 * (1 - k)})`;
      g.beginPath();
      g.arc(x, y, r * (1 - k * 0.5), 0, Math.PI * 2);
      g.fill();
      g.fillStyle = `rgba(255, 235, 140, ${0.95 * (1 - k)})`;
      g.beginPath();
      g.arc(x, y, r * 0.45 * (1 - k * 0.5), 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = `rgba(255, 240, 200, ${0.7 * (1 - k)})`;
      g.lineWidth = 2;
      g.beginPath();
      g.arc(x, y, 8 + 34 * k, 0, Math.PI * 2);
      g.stroke();
      if (k < 0.85) outline(g, hitLabel(m), x + 12, y - 26 - 18 * k, 20, out ? "#ffe066" : "#ff6b6b");
      return;
    }
    // 命中:炸裂(損害が大きいほど大きく)と、浮かぶ文字
    const loss = m.loss ?? 0;
    const size = loss >= 0.04 ? 1.6 : loss >= 0.015 ? 1.25 : 1;
    const r = (6 + 10 * k) * size;
    g.fillStyle = out ? `rgba(255, 150, 40, ${0.9 * (1 - k)})` : `rgba(230, 60, 50, ${0.85 * (1 - k)})`;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = `rgba(255, 240, 180, ${0.9 * (1 - k)})`;
    g.beginPath();
    g.arc(x, y, r * 0.45, 0, Math.PI * 2);
    g.fill();
    // 飛び散る火の粉
    for (let i = 0; i < 5; i++) {
      const a = h01(n * 11 + i) * Math.PI * 2;
      const dd = r * (1.1 + 0.8 * k);
      g.fillStyle = `rgba(255, 210, 120, ${0.8 * (1 - k)})`;
      g.fillRect(x + Math.cos(a) * dd, y + Math.sin(a) * dd, 2, 2);
    }
    if (k < 0.75) outline(g, hitLabel(m), x + 9 * size, y - 9 - 12 * k, loss >= 0.04 ? 17 : 14, out ? "#ffe066" : "#ff6b6b");
  }
}

/** 航空司令部の攻撃の場面の命中の長さ(実際のミリ秒) */
const AIR_HIT_MS = 1800;
const AIR_BIG_MS = 2600;

/**
 * 航空司令部の攻撃の場面に合わせた命中(場面は地上の再生と別の時計で流れるので、
 * 攻撃で当たった印は地上の再生の時刻ではなく、場面の投弾の時刻から少しずつずらして出す)
 */
export function drawAirShowHits(d: DrawCtx, show: AirShow, nowMs: number) {
  let n = 0;
  for (const v of show.vignettes) {
    if (!v.hits?.length) continue;
    const t0 = bombMs(v);
    v.hits.forEach((m, i) => {
      const age = nowMs - (t0 + 150 + i * 220);
      const dur = m.kind !== "hit" ? AIR_BIG_MS : AIR_HIT_MS;
      if (age >= 0 && age <= dur) drawHitMark(d, m, age / dur, 500 + n);
      n++;
    });
  }
}
