import { applySplitLoss, armorNow } from "./armor.js";
import type { SimContext } from "./context.js";
import { distance, type Vec2 } from "./geometry.js";
import type { Toe } from "./toe.js";
import type { Unit } from "./unit.js";

/**
 * 工兵の作業と障害物(地雷原・鉄条網・対戦車壕)。docs/research/engineers.md。
 * 作業は工兵の要素のある部隊が、司令部コマンドで地点を指して行う(指揮ポイントは使わない。動けば作業が止まる)。
 * 地雷・鉄条網の資材は工兵資材(部隊の携行と集積所の備蓄。補給路で運ぶ)。数値はルールパックの engineering(仮置き)
 */

export { MINE_TYPES, OBSTACLE_KINDS, DENSITIES, ENGINEER_TASKS, EngineeringRulesSchema, ScenarioObstacleSchema, type EngineerTask } from "./engineering-rules.js";
export type { MineType, ObstacleKind, Density, EngineeringRules, ScenarioObstacle } from "./engineering-rules.js";
import type { MineType, ObstacleKind, Density, EngineeringRules, EngineerTask, ScenarioObstacle, WorkSpec } from "./engineering-rules.js";

/** 障害物。a から b へ向かって builtM まで出来ている(出来た分だけ効く) */
export interface Obstacle {
  id: string;
  /** 作った陣営(自陣営の障害物では損害を受けない=通り道を知っている) */
  side: string;
  kind: ObstacleKind;
  mines?: MineType;
  density: Density;
  a: Vec2;
  b: Vec2;
  builtM: number;
  /** 啓開した通路の真ん中 */
  lanes: Vec2[];
  /** 知っている敵の陣営(作った陣営は書かない) */
  knownBy: string[];
}

/**
 * 工兵の架けた浮橋。a(作業する部隊の側の岸)から b(向こう岸)へ。出来上がる(done)と道路の区間になり、
 * 行軍の道路・補給路に使え、ほかの橋と同じく爆破・空襲で落ちる(withPontoons)
 */
export interface Pontoon {
  id: string;
  side: string;
  a: Vec2;
  b: Vec2;
  /** 進んだ人時 */
  doneManHours: number;
  done: boolean;
}

/** 工兵の作業(ターンをまたいで進む) */
export interface EngineerWork {
  side: string;
  unitId: string;
  /** build=障害物を作る、breach=通路を開ける、bridge=浮橋を架ける */
  kind: "build" | "breach" | "bridge";
  /** 障害物の ID(架橋は浮橋の ID) */
  obstacleId: string;
  /** 啓開の地点 */
  at?: Vec2;
  /** 啓開で進んだ人時 */
  doneManHours?: number;
}

/** 司令部コマンドから受けた作業の命令(ターンの終わりに作業として加える) */
export type EngineerOrder =
  | { side: string; unitId: string; kind: "build"; obstacle: ObstacleKind; mines?: MineType; density: Density; from: Vec2; to: Vec2 }
  | { side: string; unitId: string; kind: "continue"; obstacleId: string }
  | { side: string; unitId: string; kind: "breach"; obstacleId: string; at: Vec2 }
  | { side: string; unitId: string; kind: "bridge"; from: Vec2; to: Vec2 };

/** 作業の出来事(作業した陣営にだけ伝える。found は気づいた陣営) */
export type EngineerEvent =
  | { side: string; type: "engineerProgress"; unitId: string; obstacleId: string; kind: EngineerWork["kind"]; share: number }
  | { side: string; type: "engineerDone"; unitId: string; obstacleId: string; kind: EngineerWork["kind"] }
  | { side: string; type: "engineerStopped"; unitId: string; obstacleId: string; reason: string }
  | { side: string; type: "obstacleFound"; obstacleId: string };

const engineerCache = new WeakMap<Toe, { full: number; organic: number }>();
/**
 * 編制表の工兵の人員を、工兵の部隊の人員 full(工兵の兵科の編制表のすべての要素と、工兵の部隊から配属された中隊)と、
 * 常設の工兵小隊 organic(ほかの兵科の編制表の、要素の engineer)に分ける。人員 personnel を書いた要素だけ数える
 */
export function toeEngineerSplit(toe: Toe): { full: number; organic: number } {
  const hit = engineerCache.get(toe);
  if (hit) return hit;
  const all = toe.branch === "engineer";
  let full = 0;
  let organic = 0;
  for (const e of toe.elements) {
    const n = (e.personnel ?? 0) * e.count;
    if (all || e.attachedFrom?.branch === "engineer") full += n;
    else if (e.engineer) organic += n;
  }
  const r = { full, organic };
  engineerCache.set(toe, r);
  return r;
}

/** 編制表の工兵の人員(工兵の部隊と常設の小隊の合計。携行する工兵資材の上限に使う) */
export function toeEngineers(toe: Toe): number {
  const s = toeEngineerSplit(toe);
  return s.full + s.organic;
}

/**
 * 作業の人手(工兵の人員 × 戦力)。task を渡せば、その作業に使える人手:常設の工兵小隊は、ルールパックの engineering.organic の
 * tasks にない作業には使えず、使えるときも workMultiplier を掛ける。task を省けば、できる作業のある人手。工兵のいない部隊・艦・航空隊は0
 */
export function engineerManpower(u: Unit, ctx: SimContext, task?: EngineerTask): number {
  const toe = ctx.toes.toes[u.toe];
  if (!toe || toe.naval || toe.air || toe.ship) return 0;
  const { full, organic } = toeEngineerSplit(toe);
  const o = ctx.rules.engineering?.organic;
  const org = !o ? organic : task && !o.tasks.includes(task) ? 0 : organic * o.workMultiplier;
  return (full + org) * Math.max(0, u.strength);
}

/** 工兵の部隊の人員がなく、常設の工兵小隊だけの部隊か(できる作業・線の長さが限られる) */
export function onlyOrganicEngineers(u: Unit, ctx: SimContext): boolean {
  const toe = ctx.toes.toes[u.toe];
  if (!toe || !ctx.rules.engineering?.organic) return false;
  const { full, organic } = toeEngineerSplit(toe);
  return full <= 0 && organic > 0;
}

/** 工兵資材の携行の上限(トン) */
export function engineerCapacityT(u: Unit, ctx: SimContext): number {
  const rules = ctx.rules.engineering;
  const toe = ctx.toes.toes[u.toe];
  if (!rules || !toe) return 0;
  return toeEngineers(toe) * rules.storesPerEngineerT;
}

/** 工兵資材の残り(0〜1。書いていなければ満タン) */
export function engineerStoresOf(u: Unit): number {
  return u.engineerStores ?? 1;
}

/** 作るものの決まり */
export function workSpec(kind: ObstacleKind, mines: MineType | undefined, rules: EngineeringRules): WorkSpec | undefined {
  return rules.build[kind === "minefield" ? `minefield:${mines ?? "mixed"}` : kind];
}

/** 障害物の全長(m) */
export function obstacleLength(o: Pick<Obstacle, "a" | "b">): number {
  return distance(o.a, o.b);
}

/** 出来ている部分の終わりの点 */
export function builtEnd(o: Obstacle): Vec2 {
  const len = obstacleLength(o);
  const k = len > 0 ? Math.min(1, o.builtM / len) : 1;
  return { x: o.a.x + (o.b.x - o.a.x) * k, y: o.a.y + (o.b.y - o.a.y) * k };
}

/** 点から線分までの距離と、いちばん近い点 */
export function nearestOnSegment(p: Vec2, a: Vec2, b: Vec2): { point: Vec2; dist: number } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const k = len2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2)) : 0;
  const point = { x: a.x + dx * k, y: a.y + dy * k };
  return { point, dist: distance(p, point) };
}

/** 線分 p→q が線分 a→b を横切るなら、p→q の上の割合(0〜1)。横切らなければ null */
export function crossingParam(p: Vec2, q: Vec2, a: Vec2, b: Vec2): number | null {
  const rx = q.x - p.x;
  const ry = q.y - p.y;
  const sx = b.x - a.x;
  const sy = b.y - a.y;
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((a.x - p.x) * sy - (a.y - p.y) * sx) / den;
  const u = ((a.x - p.x) * ry - (a.y - p.y) * rx) / den;
  // 出発点がちょうど線の上(前の刻みに渡った所)なら、もう渡ったものとする
  return t > 1e-9 && t <= 1 && u >= 0 && u <= 1 ? t : null;
}

/** 部隊が p から q へ動いたときに越えた、敵の障害物(出来ている部分。通路の内は除く)。いちばん手前のもの */
export function obstacleCrossed(p: Vec2, q: Vec2, side: string, obstacles: readonly Obstacle[], rules: EngineeringRules): { obstacle: Obstacle; at: Vec2 } | null {
  let best: { obstacle: Obstacle; at: Vec2; t: number } | null = null;
  for (const o of obstacles) {
    if (o.side === side || o.builtM <= 0) continue;
    const t = crossingParam(p, q, o.a, builtEnd(o));
    if (t === null) continue;
    const at = { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t };
    if (o.lanes.some((l) => distance(l, at) <= rules.breach.laneRadiusM)) continue;
    if (!best || t < best.t) best = { obstacle: o, at, t };
  }
  return best ? { obstacle: best.obstacle, at: best.at } : null;
}

/**
 * 障害物を越えた部隊の損害と足止め(u を書き換える)。失った戦力を返す。
 * 地雷原は対戦車地雷が装甲の部分を、対人地雷が非装甲の部分を削り、制圧・士気を打ち、止める。鉄条網・壕は止めるだけ
 */
export function strikeObstacle(u: Unit, o: Obstacle, vehicle: boolean, ctx: SimContext): number {
  const rules = ctx.rules.engineering!;
  if (!o.knownBy.includes(u.side)) o.knownBy.push(u.side);
  if (o.kind !== "minefield") {
    const h = rules.obstacles[o.kind];
    const min = h ? (vehicle ? h.vehicleHaltMinutes : h.footHaltMinutes) : 0;
    if (min > 0) u.obstacleHaltSec = Math.max(u.obstacleHaltSec ?? 0, min * 60);
    return 0;
  }
  const d = rules.densities[o.density];
  const m = rules.mines;
  const at = o.mines !== "ap" ? m.atLoss * d : 0;
  const ap = o.mines !== "at" ? m.apLoss * d : 0;
  const r = armorNow(u, ctx);
  const armoredPart = at * r;
  const softPart = ap * (1 - r);
  const total = armoredPart + softPart;
  const lost = total > 0 ? applySplitLoss(u, ctx, total, u.armoredShare !== undefined || armoredPart > 0 ? armoredPart / total : undefined) : 0;
  u.suppression = Math.min(1, u.suppression + m.suppression * d);
  u.morale = Math.max(0, u.morale - m.morale * d);
  if (m.haltMinutes > 0) u.obstacleHaltSec = Math.max(u.obstacleHaltSec ?? 0, m.haltMinutes * 60);
  return lost;
}

/** シナリオの障害物から始めの状態を作る */
export function initialObstacles(defs: readonly ScenarioObstacle[], sides: readonly string[]): Obstacle[] {
  return defs.map((o) => ({
    id: o.id,
    side: o.side,
    kind: o.kind,
    ...(o.kind === "minefield" ? { mines: o.mines ?? "mixed" } : {}),
    density: o.density,
    a: { ...o.from },
    b: { ...o.to },
    builtM: distance(o.from, o.to),
    lanes: [],
    knownBy: o.known ? sides.filter((s) => s !== o.side) : [],
  }));
}

/** 浮橋を架けるのにかかる人時 */
export function pontoonManHours(p: Pick<Pontoon, "a" | "b">, rules: EngineeringRules): number {
  return rules.bridging ? (distance(p.a, p.b) / 100) * rules.bridging.manHoursPer100m : Infinity;
}

export function clonePontoon(p: Pontoon): Pontoon {
  return { ...p, a: { ...p.a }, b: { ...p.b } };
}

export function cloneObstacle(o: Obstacle): Obstacle {
  return { ...o, a: { ...o.a }, b: { ...o.b }, lanes: o.lanes.map((l) => ({ ...l })), knownBy: [...o.knownBy] };
}

/** 作業の地点から部隊までの距離(作る作業は線のいちばん近い所、啓開は通路の地点) */
export function workDistance(u: Unit, w: EngineerWork, o: Obstacle): number {
  return w.kind === "breach" && w.at ? distance(u.pos, w.at) : nearestOnSegment(u.pos, o.a, o.b).dist;
}

/**
 * ターンの終わりの工兵の作業(obstacles・works・units を書き換える)。
 * 新しい命令を作業に加え(同じ部隊の前の作業は止める)、動かなかった部隊の作業を人手 × 時間で進め、
 * 地雷・鉄条網は工兵資材を使う。それから、敵の障害物の近くにいる部隊が障害物に気づく
 */
export function progressEngineering(args: {
  obstacles: Obstacle[];
  works: EngineerWork[];
  orders: readonly EngineerOrder[];
  units: readonly Unit[];
  /** このターンに動いた部隊(作業が止まる) */
  moved: ReadonlySet<string>;
  /** このターンに撃たれた部隊(作業が遅い) */
  underFire: ReadonlySet<string>;
  hours: number;
  turn: number;
  ctx: SimContext;
  /** 浮橋(架橋の作業で書き換える) */
  pontoons?: Pontoon[];
}): EngineerEvent[] {
  const { obstacles, works, orders, units, moved, underFire, hours, turn, ctx } = args;
  const pontoons = args.pontoons ?? [];
  const rules = ctx.rules.engineering;
  const events: EngineerEvent[] = [];
  if (!rules) return events;
  const byId = new Map(units.map((u) => [u.id, u]));
  const obstacleOf = (id: string) => obstacles.find((o) => o.id === id);
  const dropEmpty = (id: string) => {
    const k = obstacles.findIndex((o) => o.id === id && o.builtM <= 0);
    if (k >= 0) obstacles.splice(k, 1);
  };
  const stop = (k: number, reason: string) => {
    const w = works[k]!;
    events.push({ side: w.side, type: "engineerStopped", unitId: w.unitId, obstacleId: w.obstacleId, reason });
    works.splice(k, 1);
    if (w.kind === "build") dropEmpty(w.obstacleId);
    // 手のついていない浮橋は消す(作りかけは残し、続けられないが渡れもしない)
    if (w.kind === "bridge") {
      const j = pontoons.findIndex((p) => p.id === w.obstacleId && !p.done && p.doneManHours <= 0);
      if (j >= 0) pontoons.splice(j, 1);
    }
  };

  // 新しい命令(同じ部隊の前の作業はやめる)
  let n = 0;
  for (const o of orders) {
    const k = works.findIndex((w) => w.unitId === o.unitId);
    if (k >= 0) stop(k, "新しい作業を命じた");
    if (o.kind === "build") {
      const id = `ob${turn}-${o.side}-${++n}`;
      obstacles.push({ id, side: o.side, kind: o.obstacle, ...(o.obstacle === "minefield" ? { mines: o.mines ?? "mixed" } : {}), density: o.density, a: { ...o.from }, b: { ...o.to }, builtM: 0, lanes: [], knownBy: [] });
      works.push({ side: o.side, unitId: o.unitId, kind: "build", obstacleId: id });
    } else if (o.kind === "bridge") {
      const id = `pt${turn}-${o.side}-${++n}`;
      pontoons.push({ id, side: o.side, a: { ...o.from }, b: { ...o.to }, doneManHours: 0, done: false });
      works.push({ side: o.side, unitId: o.unitId, kind: "bridge", obstacleId: id });
    } else if (o.kind === "continue") {
      works.push({ side: o.side, unitId: o.unitId, kind: pontoons.some((p) => p.id === o.obstacleId) ? "bridge" : "build", obstacleId: o.obstacleId });
    } else {
      works.push({ side: o.side, unitId: o.unitId, kind: "breach", obstacleId: o.obstacleId, at: { ...o.at }, doneManHours: 0 });
    }
  }

  // 作業を進める(部隊の ID 順)
  works.sort((p, q) => (p.unitId < q.unitId ? -1 : p.unitId > q.unitId ? 1 : 0));
  for (let k = works.length - 1; k >= 0; k--) {
    const w = works[k]!;
    const u = byId.get(w.unitId);
    if (w.kind === "bridge") {
      const p = pontoons.find((x) => x.id === w.obstacleId);
      if (!p || p.done || !rules.bridging) {
        works.splice(k, 1);
        continue;
      }
      const why = !u || u.strength <= 0 ? "作業する部隊がいなくなった" : u.routed ? "作業する部隊が潰走した" : moved.has(u.id) ? "作業する部隊が動いた" : distance(u.pos, p.a) > rules.workRangeM ? "作業の地点から離れている" : null;
      if (why) {
        stop(k, why);
        continue;
      }
      const fire = underFire.has(u!.id) ? rules.underFireMultiplier : 1;
      const need = pontoonManHours(p, rules);
      let step = Math.min(engineerManpower(u!, ctx, "bridge") * hours * fire, need - p.doneManHours);
      // 使い切る資材は、進んだ人時の割合で引く(足りなければその分しか進まない)
      const totalT = (rules.bridging.storesPer100mT * distance(p.a, p.b)) / 100;
      if (totalT > 0 && step > 0) {
        const cap = engineerCapacityT(u!, ctx);
        const haveT = engineerStoresOf(u!) * cap;
        const wantT = (totalT * step) / need;
        if (haveT < wantT) step *= haveT / wantT;
        if (cap > 0) u!.engineerStores = Math.max(0, engineerStoresOf(u!) - Math.min(haveT, wantT) / cap);
        if (step <= 1e-9) {
          stop(k, "工兵資材がない");
          continue;
        }
      }
      p.doneManHours += Math.max(0, step);
      if (p.doneManHours >= need - 1e-6) {
        p.done = true;
        p.doneManHours = need;
        events.push({ side: w.side, type: "engineerDone", unitId: u!.id, obstacleId: p.id, kind: "bridge" });
        works.splice(k, 1);
      } else events.push({ side: w.side, type: "engineerProgress", unitId: u!.id, obstacleId: p.id, kind: "bridge", share: p.doneManHours / need });
      continue;
    }
    const o = obstacleOf(w.obstacleId);
    if (!o) {
      works.splice(k, 1);
      continue;
    }
    if (!u || u.strength <= 0) {
      stop(k, "作業する部隊がいなくなった");
      continue;
    }
    if (u.routed) {
      stop(k, "作業する部隊が潰走した");
      continue;
    }
    if (moved.has(u.id)) {
      stop(k, "作業する部隊が動いた");
      continue;
    }
    if (workDistance(u, w, o) > rules.workRangeM) {
      stop(k, "作業の地点から離れている");
      continue;
    }
    const fire = underFire.has(u.id) ? rules.underFireMultiplier : 1;
    const d = rules.densities[o.density];
    if (w.kind === "breach") {
      const workers = Math.min(engineerManpower(u, ctx, "breach"), rules.breach.maxWorkers);
      w.doneManHours = (w.doneManHours ?? 0) + workers * hours * fire;
      const need = rules.breach.manHours * d;
      if (w.doneManHours >= need) {
        o.lanes.push({ ...w.at! });
        events.push({ side: w.side, type: "engineerDone", unitId: u.id, obstacleId: o.id, kind: "breach" });
        works.splice(k, 1);
      } else events.push({ side: w.side, type: "engineerProgress", unitId: u.id, obstacleId: o.id, kind: "breach", share: w.doneManHours / need });
      continue;
    }
    const spec = workSpec(o.kind, o.mines, rules);
    if (!spec) {
      stop(k, "この時代には作れない");
      continue;
    }
    const len = obstacleLength(o);
    let meters = ((engineerManpower(u, ctx, o.kind) * hours * fire) / (spec.manHoursPer100m * d)) * 100;
    meters = Math.min(meters, len - o.builtM);
    const perM = (spec.storesPer100mT * d) / 100;
    const cap = engineerCapacityT(u, ctx);
    if (perM > 0) {
      const haveT = engineerStoresOf(u) * cap;
      meters = Math.min(meters, haveT / perM);
      if (cap > 0) u.engineerStores = Math.max(0, engineerStoresOf(u) - (meters * perM) / cap);
    }
    o.builtM += Math.max(0, meters);
    if (o.builtM >= len - 1e-6) {
      o.builtM = len;
      events.push({ side: w.side, type: "engineerDone", unitId: u.id, obstacleId: o.id, kind: "build" });
      works.splice(k, 1);
    } else if (perM > 0 && meters <= 1e-9) {
      stop(k, "工兵資材がない");
    } else events.push({ side: w.side, type: "engineerProgress", unitId: u.id, obstacleId: o.id, kind: "build", share: o.builtM / len });
  }

  // 気づく:敵の障害物(出来ている部分)の近くにいる部隊
  for (const o of obstacles) {
    if (o.builtM <= 0) continue;
    const end = builtEnd(o);
    for (const u of units) {
      if (u.side === o.side || u.strength <= 0 || u.routed || o.knownBy.includes(u.side)) continue;
      const toe = ctx.toes.toes[u.toe];
      if (!toe || toe.naval || toe.air) continue;
      const range = toeEngineers(toe) > 0 ? rules.engineerDiscoverRangeM : rules.discoverRangeM;
      if (nearestOnSegment(u.pos, o.a, end).dist > range) continue;
      o.knownBy.push(u.side);
      events.push({ side: u.side, type: "obstacleFound", obstacleId: o.id });
    }
  }
  return events;
}
