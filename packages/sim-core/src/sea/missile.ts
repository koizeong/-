import type { SimContext } from "../context.js";
import { detectionLevel } from "../detection.js";
import { bearing, distance, type Vec2 } from "../geometry.js";
import { isShip } from "../naval.js";
import type { Rng } from "../rng.js";
import type { Unit } from "../unit.js";
import type { Weapon } from "../weapon.js";
import { gunsLeft } from "./damage.js";
import { submerged } from "./submarine.js";

/**
 * 対艦誘導弾(CW6。docs/research/cold-war.md の12)。決まりはルールパックの naval.missiles、武器の missile、艦の誘導弾への備えは編制表の ship.missileDefense。
 *
 * 1. 撃つ:陣営の誰か(艦・航空隊)が見ている敵の艦か、触接の続く艦(シナリオの shadowed)が射程に入れば、艦は撃つ(水平線の向こうへも撃てる)
 * 2. 飛ぶ:撃ったときの目標の未来位置へまっすぐ飛び、その近く(seekerRangeM)で探知の円錐の内のいちばん大きな艦を捉える(敵味方を見分けない。撃った陣営の艦は除く)
 * 3. 撃ち落とす:飛ぶ間に、艦隊の防空(area。ほかの艦へ向かう誘導弾も)と自艦の防空(point。自艦へ向かう誘導弾だけ)が1分ごとの数だけ撃つ
 * 4. 着く:チャフでそれる見込み、残りは当たる見込み × 信頼性で当たる
 *
 * 飛んでいる誘導弾は状態の missiles に持つ(相手には見えない。撃った・落とした・当たったの出来事だけ)
 */
export interface MissileSalvo {
  id: string;
  side: string;
  launchedBy: string;
  weapon: string;
  pos: Vec2;
  heading: number;
  speedMps: number;
  /** 残りの飛べる距離(m) */
  leftM: number;
  count: number;
  /** 撃ったときに狙った点と艦 */
  aim: Vec2;
  intended: string;
  /** 探知して追っている艦 */
  target?: string;
}

export type MissileMode = "free" | "hold";

export interface MissileLaunch {
  unitId: string;
  targetId: string;
  weapon: string;
  count: number;
  aim: Vec2;
}

export interface MissileOutcome {
  hits: { salvo: MissileSalvo; targetId: string; hits: number }[];
  intercepted: { defenderId: string; layer: string; salvo: MissileSalvo; count: number }[];
  decoyed: { targetId: string; salvo: MissileSalvo; count: number }[];
  /** 何も捉えられずに燃料が尽きた・落ちた */
  lost: { salvo: MissileSalvo; count: number }[];
}

export function missileOf(w: Weapon | undefined, ctx: Pick<SimContext, "rules">): NonNullable<Weapon["missile"]> | undefined {
  return ctx.rules.naval?.missiles && w?.missile ? w.missile : undefined;
}

/** 艦の誘導弾の発射機(編制表の batteries で武器に missile のあるもの) */
export function missileBatteries(u: Unit, ctx: SimContext): { weapon: string; guns: number }[] {
  const toe = ctx.toes.toes[u.toe];
  return (toe?.ship?.batteries ?? []).filter((b) => b.guns > 0 && !!missileOf(ctx.weapons.weapons[b.weapon], ctx)).map((b) => ({ weapon: b.weapon, guns: b.guns }));
}

/** 艦の誘導弾の残り(撃っていなければ 発射機 ×(1 + 予備)) */
export function missileLoadOf(u: Unit, ctx: SimContext): { left: Record<string, number>; readyAt: number } {
  if (u.missileLoad) return u.missileLoad;
  const reloads = ctx.toes.toes[u.toe]?.ship?.missileReloads ?? 0;
  return { left: Object.fromEntries(missileBatteries(u, ctx).map((b) => [b.weapon, b.guns * (1 + reloads)])), readyAt: 0 };
}

/** 陣営ごとの、誘導弾で狙える敵の艦(陣営の誰かが見ている、か触接が続く)。潜っている潜水艦は除く */
export function missileTargetsBySide(units: readonly Unit[], ctx: SimContext): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  const alive = units.filter((u) => u.strength > 0);
  const sides = [...new Set(alive.map((u) => u.side))];
  const shadowed = ctx.scenario.shadowed ?? [];
  for (const side of sides) {
    const known = new Set<string>();
    const own = alive.filter((u) => u.side === side);
    for (const e of alive) {
      if (e.side === side || !isShip(e, ctx) || submerged(e)) continue;
      if (shadowed.some((k) => k.side === side && k.unitId === e.id) || own.some((o) => detectionLevel(o, e, ctx) > 0)) known.add(e.id);
    }
    out.set(side, known);
  }
  return out;
}

const rad = (deg: number) => (deg * Math.PI) / 180;
const ahead = (p: Vec2, heading: number, m: number): Vec2 => ({ x: p.x + Math.sin(rad(heading)) * m, y: p.y + Math.cos(rad(heading)) * m });

/** 目標の未来位置(誘導弾が着くころ。艦の今の速さと針路で3回詰める) */
function leadPoint(from: Vec2, target: Unit, speedMps: number): Vec2 {
  const v = target.speedMps ?? 0;
  let aim = { ...target.pos };
  for (let i = 0; i < 3; i++) aim = ahead(target.pos, target.facing, v * (distance(from, aim) / speedMps));
  return aim;
}

const displacement = (u: Unit, ctx: SimContext) => ctx.toes.toes[u.toe]?.ship?.displacementT ?? 3000;

/**
 * 撃てる艦は撃つ。inFlight は飛んでいる誘導弾(同じ目標へ飛んでいる数を数える)。mode は戦隊の命令(待てなら撃たない)
 */
export function launchMissiles(units: readonly Unit[], inFlight: readonly MissileSalvo[], t: number, ctx: SimContext, mode: (u: Unit) => MissileMode = () => "free"): { salvos: MissileSalvo[]; launched: MissileLaunch[] } {
  const r = ctx.rules.naval?.missiles;
  const salvos: MissileSalvo[] = [];
  const launched: MissileLaunch[] = [];
  if (!r) return { salvos, launched };
  const ships = units.filter((u) => u.strength > 0 && isShip(u, ctx) && missileBatteries(u, ctx).length > 0).sort((a, b) => (a.id < b.id ? -1 : 1));
  if (ships.length === 0) return { salvos, launched };
  const known = missileTargetsBySide(units, ctx);
  const byId = new Map(units.map((u) => [u.id, u]));
  const flying = new Map<string, number>();
  for (const s of inFlight) flying.set(s.target ?? s.intended, (flying.get(s.target ?? s.intended) ?? 0) + s.count);
  for (const a of ships) {
    if (a.routed || a.unready || submerged(a) || (a.hull?.powerOutSec ?? 0) > 0 || mode(a) === "hold") continue;
    const load = missileLoadOf(a, ctx);
    if (t < load.readyAt) continue;
    const toe = ctx.toes.toes[a.toe]!;
    const targets = [...(known.get(a.side) ?? [])].map((id) => byId.get(id)!).filter((e) => e && e.strength > 0);
    let fired = false;
    for (const b of missileBatteries(a, ctx)) {
      const m = missileOf(ctx.weapons.weapons[b.weapon], ctx)!;
      const left = Math.floor((load.left[b.weapon] ?? 0) * Math.min(1, gunsLeft(a, toe, b.weapon) + 1e-9));
      if (left <= 0) continue;
      const worth = (e: Unit) => Math.pow(displacement(e, ctx) / 10000, r.targetSizeExponent) / (1 + distance(a.pos, e.pos) / 50000);
      const reach = targets
        .filter((e) => distance(a.pos, leadPoint(a.pos, e, m.speedMps)) <= m.rangeM * r.launchRangeShare && (flying.get(e.id) ?? 0) < r.maxInFlightPerTarget)
        .sort((p, q) => worth(q) - worth(p) || (p.id < q.id ? -1 : 1));
      const target = reach[0];
      if (!target) continue;
      const count = Math.min(left, r.salvoPerShip, r.maxInFlightPerTarget - (flying.get(target.id) ?? 0));
      if (count <= 0) continue;
      const aim = leadPoint(a.pos, target, m.speedMps);
      salvos.push({ id: `${a.id}@${t}:${b.weapon}`, side: a.side, launchedBy: a.id, weapon: b.weapon, pos: { ...a.pos }, heading: bearing(a.pos, aim), speedMps: m.speedMps, leftM: m.rangeM, count, aim, intended: target.id });
      launched.push({ unitId: a.id, targetId: target.id, weapon: b.weapon, count, aim });
      flying.set(target.id, (flying.get(target.id) ?? 0) + count);
      load.left[b.weapon] = (load.left[b.weapon] ?? 0) - count;
      fired = true;
      break;
    }
    if (fired) a.missileLoad = { left: { ...load.left }, readyAt: t + r.reloadMinutes * 60 };
  }
  return { salvos, launched };
}

/**
 * 航空隊の誘導弾:誘導弾の届く所まで来た隊(air.missileAt。air-groups.ts の stepAirGroups が決める)は、積んだ誘導弾をみな撃つ。
 * 1隊の誘導弾は一度に撃ち、同じ目標へ飛んでいる数の上限 maxInFlightPerTarget はかけない(飽和攻撃)
 */
export function launchAirMissiles(units: readonly Unit[], t: number, ctx: SimContext, missilesOf: (u: Unit) => { weapon: string; count: number }[]): { salvos: MissileSalvo[]; launched: MissileLaunch[] } {
  const salvos: MissileSalvo[] = [];
  const launched: MissileLaunch[] = [];
  if (!ctx.rules.naval?.missiles) return { salvos, launched };
  const byId = new Map(units.map((u) => [u.id, u]));
  for (const g of [...units].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const targetId = g.air?.missileAt;
    if (!targetId) continue;
    delete g.air!.missileAt;
    const target = byId.get(targetId);
    if (g.strength <= 0 || !target || target.strength <= 0) continue;
    for (const x of missilesOf(g)) {
      const m = missileOf(ctx.weapons.weapons[x.weapon], ctx);
      if (!m) continue;
      const aim = leadPoint(g.pos, target, m.speedMps);
      salvos.push({ id: `${g.id}@${t}:${x.weapon}`, side: g.side, launchedBy: g.id, weapon: x.weapon, pos: { ...g.pos }, heading: bearing(g.pos, aim), speedMps: m.speedMps, leftM: m.rangeM, count: x.count, aim, intended: target.id });
      launched.push({ unitId: g.id, targetId: target.id, weapon: x.weapon, count: x.count, aim });
    }
    g.air!.delivered = true;
  }
  return { salvos, launched };
}

/** 線分 a→b と点 p のいちばん近い距離 */
function segmentDistance(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const k = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return distance(p, { x: a.x + dx * k, y: a.y + dy * k });
}

const angleDiff = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

/**
 * 飛んでいる誘導弾を1ステップ進める:探知・撃ち落とし・チャフ・命中。salvos は書き換える(着いた・尽きた斉射は取り除く)
 */
export function advanceMissiles(salvos: MissileSalvo[], units: readonly Unit[], ctx: SimContext, rng: Rng): MissileOutcome {
  const r = ctx.rules.naval?.missiles;
  const out: MissileOutcome = { hits: [], intercepted: [], decoyed: [], lost: [] };
  if (!r || salvos.length === 0) return out;
  const dt = ctx.stepSeconds;
  const byId = new Map(units.map((u) => [u.id, u]));
  const ships = units.filter((u) => u.strength > 0 && isShip(u, ctx) && !submerged(u));
  // 誘導弾への備えの、このステップに撃てる残り(艦と層ごと)
  const shots = new Map<string, number>();
  const shotsLeft = (d: Unit, layer: { name: string; perMin: number }) => {
    const k = `${d.id}|${layer.name}`;
    if (!shots.has(k)) shots.set(k, (layer.perMin * dt) / 60);
    return k;
  };
  salvos.sort((a, b) => (a.id < b.id ? -1 : 1));
  const done = new Set<MissileSalvo>();
  for (const s of salvos) {
    const m = missileOf(ctx.weapons.weapons[s.weapon], ctx);
    if (!m) {
      done.add(s);
      continue;
    }
    const from = { ...s.pos };
    const step = s.speedMps * dt;
    // 探知:狙った点の近くに来たら、円錐の内のいちばん大きな艦を捉える
    const seek = () => {
      const cands = ships
        .filter((e) => e.side !== s.side && e.strength > 0 && distance(s.pos, e.pos) <= m.seekerRangeM && angleDiff(bearing(s.pos, e.pos), s.heading) <= r.seekerConeDeg / 2)
        .sort((p, q) => Math.pow(displacement(q, ctx), r.targetSizeExponent) / (1 + distance(s.pos, q.pos) / 2000) - Math.pow(displacement(p, ctx), r.targetSizeExponent) / (1 + distance(s.pos, p.pos) / 2000) || (p.id < q.id ? -1 : 1));
      if (cands[0]) s.target = cands[0].id;
    };
    let target = s.target ? byId.get(s.target) : undefined;
    if (target && target.strength <= 0) {
      delete s.target;
      target = undefined;
    }
    let arrived = false;
    if (target) {
      const d = distance(s.pos, target.pos);
      s.heading = bearing(s.pos, target.pos);
      if (d <= step) {
        s.pos = { ...target.pos };
        arrived = true;
      } else s.pos = ahead(s.pos, s.heading, step);
      s.leftM -= Math.min(d, step);
    } else {
      const toAim = distance(s.pos, s.aim);
      if (toAim > m.seekerRangeM) s.heading = bearing(s.pos, s.aim);
      s.pos = ahead(s.pos, s.heading, step);
      s.leftM -= step;
      if (distance(s.pos, s.aim) <= m.seekerRangeM || toAim <= m.seekerRangeM) {
        seek();
        const tg = s.target ? byId.get(s.target) : undefined;
        if (tg && distance(s.pos, tg.pos) <= step / 2) {
          s.pos = { ...tg.pos };
          arrived = true;
        }
      }
    }
    // 撃ち落とす:このステップに飛んだ線の近くの、撃った陣営でない艦の誘導弾への備え
    for (const d of ships) {
      if (s.count <= 0) break;
      if (d.side === s.side || (d.hull?.powerOutSec ?? 0) > 0) continue;
      const layers = ctx.toes.toes[d.toe]?.ship?.missileDefense ?? [];
      for (const layer of layers) {
        if (s.count <= 0) break;
        if (layer.kind === "point" && s.target !== d.id) continue;
        const reach = layer.kind === "area" && m.seaSkimming ? Math.min(layer.rangeM, r.seaSkimmerHorizonM) : layer.rangeM;
        if (segmentDistance(d.pos, from, s.pos) > reach) continue;
        const k = shotsLeft(d, layer);
        const pk = layer.pk * (layer.kind === "area" && m.seaSkimming ? r.seaSkimmerAreaMultiplier : 1);
        let killed = 0;
        while (s.count - killed > 0 && shots.get(k)! >= 1) {
          shots.set(k, shots.get(k)! - 1);
          if (rng.next() < pk) killed++;
        }
        // 端数の撃てる数は見込みで1発
        if (s.count - killed > 0 && shots.get(k)! > 0) {
          if (rng.next() < shots.get(k)!) {
            if (rng.next() < pk) killed++;
          }
          shots.set(k, 0);
        }
        if (killed > 0) {
          s.count -= killed;
          out.intercepted.push({ defenderId: d.id, layer: layer.name, salvo: s, count: killed });
        }
      }
    }
    if (s.count <= 0) {
      done.add(s);
      continue;
    }
    if (arrived && s.target) {
      const tg = byId.get(s.target)!;
      let left = s.count;
      if (ctx.toes.toes[tg.toe]?.ship?.chaff) {
        let decoyed = 0;
        for (let i = 0; i < s.count; i++) if (rng.next() < r.chaffDecoy) decoyed++;
        if (decoyed > 0) out.decoyed.push({ targetId: tg.id, salvo: s, count: decoyed });
        left -= decoyed;
      }
      let hits = 0;
      for (let i = 0; i < left; i++) if (rng.next() < r.terminalHit * m.reliability) hits++;
      if (hits > 0) out.hits.push({ salvo: s, targetId: tg.id, hits });
      if (left - hits > 0) out.lost.push({ salvo: s, count: left - hits });
      done.add(s);
      continue;
    }
    if (s.leftM <= 0) {
      out.lost.push({ salvo: s, count: s.count });
      done.add(s);
    }
  }
  for (let i = salvos.length - 1; i >= 0; i--) if (done.has(salvos[i]!)) salvos.splice(i, 1);
  return out;
}
