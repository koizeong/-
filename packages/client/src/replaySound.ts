import { useEffect, useMemo, useRef } from "react";
import type { SideReplay } from "@brigade/sim-core";
import { playSfx, type Sfx } from "./audio.js";
import { airShowEndMs, buildAirShow, h01, killU, type AirShow } from "./flavor.js";
import { FLIGHT_MIN, FLIGHT_PER_M } from "./seafx.js";
import { groundReplayMs, type Game } from "./game.js";

/**
 * 再生に合わせて鳴らす効果音(ユーザー判断 2026-12)。霧を通した再生(この陣営に見えたもの)だけから作るので、
 * 見えない敵の撃ち合いは鳴らない。地上の再生はゲーム内の秒、航空の場面は場面の時計(ミリ秒)で鳴らす。
 */

export interface Cue {
  /** ゲーム内の秒(地上)か、場面の時計のミリ秒(航空) */
  at: number;
  kind: Sfx;
  gain: number;
  /** 地図の上の位置(左右の振り分けに使う) */
  x?: number;
}

/** 1つの小ステップに鳴らす撃ち合いの音の数の上限(たくさんの撃ち合いが重なっても団子にしない) */
const SHOTS_PER_STEP = 3;

/** 再生の時計:軌跡の最初と最後の時刻 */
export function replaySpan(rp: SideReplay): { t0: number; t1: number; step: number } | null {
  const tr = Object.values(rp.own).find((x) => x.length > 0) ?? Object.values(rp.contacts).find((x) => x.length > 0);
  if (!tr?.length) return null;
  return { t0: tr[0]!.t, t1: tr[tr.length - 1]!.t, step: tr.length > 1 ? tr[1]!.t - tr[0]!.t : 60 };
}

/** 陸の撃ち合いの音:距離で 小銃・機関銃・砲 を分ける(武器は霧の外なので分からない) */
function landShotKind(range: number, n: number): Sfx {
  if (range > 1600) return "cannon";
  return h01(n * 13 + 5) < 0.5 ? "mg" : "rifle";
}

export function groundCues(rp: SideReplay, impacts: SideReplay["impacts"] = rp.impacts): Cue[] {
  const span = replaySpan(rp);
  if (!span) return [];
  const { step } = span;
  const cues: Cue[] = [];
  // 撃ち合い:小ステップごとに、自軍の撃つ音を先に、数を絞って時間の中に散らす
  const byT = new Map<number, typeof rp.shots>();
  for (const sh of rp.shots) {
    const l = byT.get(sh.t) ?? [];
    l.push(sh);
    byT.set(sh.t, l);
  }
  let n = 0;
  for (const [t, list] of byT) {
    const sorted = [...list].sort((a, b) => (a.dir === b.dir ? 0 : a.dir === "out" ? -1 : 1));
    const k = Math.min(SHOTS_PER_STEP, sorted.length);
    // 多いほど少し大きく(数の対数)
    const loud = Math.min(1, 0.55 + Math.log10(sorted.length) * 0.25);
    for (let i = 0; i < k; i++) {
      const sh = sorted[Math.floor((i * sorted.length) / k)]!;
      const at = t + h01(++n) * step * 0.9;
      const range = Math.hypot(sh.to.x - sh.from.x, sh.to.y - sh.from.y);
      if (sh.hits !== undefined) {
        // 艦砲:発砲と、飛んだ後の着弾(当たれば炸裂、外れは水柱。描くのと同じ飛ぶ時間)
        cues.push({ at: sh.t, kind: "naval", gain: loud, x: sh.from.x });
        const flight = Math.max(FLIGHT_MIN, range * FLIGHT_PER_M);
        cues.push({ at: sh.t + flight, kind: sh.hits > 0 ? "shellHit" : "splash", gain: 0.7, x: sh.to.x });
        continue;
      }
      const kind: Sfx = sh.style === "first" || sh.style === "volley" ? "volley" : sh.style === "atWill" ? "musket" : sh.style === "gun" ? "cannon" : landShotKind(range, n);
      cues.push({ at, kind, gain: loud * (sh.dir === "out" ? 1 : 0.8), x: sh.from.x });
    }
  }
  for (const im of impacts) cues.push({ at: im.t, kind: im.kind === "artillery" ? "artillery" : "explosion", gain: im.own ? 0.9 : 1, x: im.x });
  for (const e of rp.events) {
    if (e.type === "torpedoHit") cues.push({ at: e.t, kind: "torpedo", gain: 1 });
    else if (e.type === "shipDamage" && e.kind === "magazine") cues.push({ at: e.t, kind: "bigExplosion", gain: 1 });
    else if (e.type === "destroyed") cues.push({ at: e.t, kind: "explosion", gain: 0.9 });
    else if (e.type === "routed" || e.type === "encircled") cues.push({ at: e.t, kind: "alert", gain: 0.6 });
  }
  // 陸・空の命中の印:敵の撃破・大損害に着弾の音を重ねる(撃ち合いの音は撃った側で鳴っている)
  for (const m of rp.hitMarks ?? []) if (m.dir === "out" && (m.kind !== "hit" || (m.loss ?? 0) >= 0.04)) cues.push({ at: m.t, kind: m.kind === "hit" ? "shellHit" : "explosion", gain: 0.6, x: m.x });
  for (const s of rp.seaSights ?? []) cues.push({ at: s.t, kind: s.kind === "torpedoHit" ? "torpedo" : "bigExplosion", gain: 0.9, x: s.x });
  for (const e of rp.publicEvents) if (e.type === "objectiveCaptured" || e.type === "bridgeDestroyed") cues.push({ at: e.t, kind: e.type === "bridgeDestroyed" ? "explosion" : "alert", gain: 0.8 });
  return cues.sort((a, b) => a.at - b.at);
}

/** 航空の場面の音:通り抜けは唸り・攻撃は投弾(真ん中)・対空砲火、空戦は唸りと機銃 */
export function airCues(show: AirShow): Cue[] {
  const cues: Cue[] = [];
  for (const v of show.vignettes) {
    cues.push({ at: v.start, kind: "plane", gain: Math.min(1, 0.6 + v.aircraft * 0.03), x: v.at.x });
    if (v.kind === "dogfight") {
      // 入り乱れる間の機銃、撃墜ごとの爆発(場面の段取りは flavor.ts の drawDogfight と同じ)
      for (const k of [0.22, 0.34, 0.46, 0.6, 0.72]) cues.push({ at: v.start + v.dur * k, kind: "mg", gain: 0.55, x: v.at.x });
      const kills = Math.min(4, Math.round(v.ownLost)) + Math.min(4, Math.round(v.enemyLost));
      for (let i = 0; i < kills; i++) cues.push({ at: v.start + v.dur * killU(i, kills), kind: "explosion", gain: 0.6, x: v.at.x });
      continue;
    }
    if (v.flak) cues.push({ at: v.start + v.dur * 0.3, kind: "flak", gain: 0.7, x: v.at.x });
    if (v.strafe) cues.push({ at: v.start + v.dur * 0.45, kind: "mg", gain: 0.7, x: v.at.x });
    else if (!v.drop && v.plane === "attack") cues.push({ at: v.start + v.dur * 0.5, kind: "explosion", gain: 1, x: v.at.x });
  }
  return cues.sort((a, b) => a.at - b.at);
}

/** 再生の間、進みに合わせて鳴らす(勝敗の音は鳴らさない) */
export function useReplaySound(game: Game): void {
  const { s } = game;
  const rp = s.phase === "replay" ? s.last?.replay : undefined;
  const widthM = s.info ? [...(s.info.map.rows[0] ?? "")].length * s.info.map.cellSizeM : 0;
  const plan = useMemo(() => {
    if (!rp) return null;
    const ms = groundReplayMs(rp);
    const show = rp.flights?.length ? buildAirShow(rp, ms, () => "") : null;
    return { span: replaySpan(rp), ground: groundCues(rp), air: show ? airCues(show) : [], airEnd: show ? airShowEndMs(show) : 0 };
  }, [rp]);
  const done = useRef({ ground: 0, air: 0 });
  useEffect(() => {
    done.current = { ground: 0, air: 0 };
  }, [plan]);
  useEffect(() => {
    if (!plan || s.phase !== "replay") return;
    const pan = (x?: number) => (x === undefined || !widthM ? 0 : ((x / widthM) * 2 - 1) * 0.6);
    if (plan.span) {
      const now = plan.span.t0 + (plan.span.t1 - plan.span.t0) * s.replayProgress;
      const g = plan.ground;
      while (done.current.ground < g.length && g[done.current.ground]!.at <= now) {
        const c = g[done.current.ground++]!;
        // 遅れて追いつくとき(タブが裏にあった等)は、古い音は鳴らさない
        if (now - c.at <= plan.span.step * 2) playSfx(c.kind, { gain: c.gain, pan: pan(c.x) });
      }
    }
    const a = plan.air;
    while (done.current.air < a.length && a[done.current.air]!.at <= s.replayElapsedMs) {
      const c = a[done.current.air++]!;
      if (s.replayElapsedMs - c.at <= 1500) playSfx(c.kind, { gain: c.gain, pan: pan(c.x) });
    }
  }, [plan, s.phase, s.replayProgress, s.replayElapsedMs, widthM]);
  // 勝敗が出たときの音は鳴らさない(ユーザー判断 2026-12。結果の画面は BGM の「戦闘詳報」に任せる)
}
