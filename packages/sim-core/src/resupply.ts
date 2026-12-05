import type { SimContext } from "./context.js";
import type { Depot } from "./depot.js";
import { distance, type Vec2 } from "./geometry.js";
import type { RoadEdge } from "./roads.js";
import type { Unit } from "./unit.js";
import { contestedObjectives } from "./scenario.js";
import type { Interdiction } from "./hq.js";
import { isNaval } from "./naval.js";
import { toeShellCapacityT } from "./toe.js";
import { engineerCapacityT } from "./engineering.js";

/** 陸の補給・道路の押さえに関わる部隊(艦艇と航空隊は陸の補給を受けず、道路も押さえない) */
function onLand(u: Unit, ctx: SimContext): boolean {
  return !ctx.toes.toes[u.toe]?.air && !isNaval(u, ctx);
}

function byId(a: { id: string }, b: { id: string }): number {
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** side から見て、その地点が敵に押さえられているか(敵だけが controlRangeM 以内にいる) */
export function isControlledByEnemy(p: Vec2, side: string, units: readonly Unit[], ctx: SimContext): boolean {
  const r = ctx.rules.supply.controlRangeM;
  let enemy = false;
  for (const u of units) {
    if (u.strength <= 0 || distance(u.pos, p) > r || !onLand(u, ctx)) continue;
    if (u.side === side) return false;
    enemy = true;
  }
  return enemy;
}

export interface DepotCapture {
  depotId: string;
  from: string;
  to: string;
  /** 奪った部隊(集積所に最も近い敵) */
  unitId: string;
}

/** 敵に押さえられた集積所を奪う(depots を書き換える)。残りの備蓄は奪った側のものになる */
export function captureDepots(depots: Depot[], units: readonly Unit[], ctx: SimContext): DepotCapture[] {
  const captures: DepotCapture[] = [];
  for (const d of [...depots].sort(byId)) {
    const p = ctx.roads.pos(d.nodeId);
    if (!isControlledByEnemy(p, d.side, units, ctx)) continue;
    const taker = units
      .filter((u) => u.side !== d.side && u.strength > 0 && onLand(u, ctx))
      .sort((a, b) => distance(a.pos, p) - distance(b.pos, p) || byId(a, b))[0]!;
    captures.push({ depotId: d.id, from: d.side, to: taker.side, unitId: taker.id });
    d.side = taker.side;
  }
  return captures;
}

/**
 * 段列の種類(編制表の trains)による補給の倍率。rate:携行備蓄が戻る速さ(地面のぬかるみ・積雪の割合で落ちる)、
 * distanceScale:補給路の長さの物差しの倍率。trains のない編制表・ルールパックに supply.trains のないときは 1
 */
export function trainsFactors(kind: "motor" | "horse" | "porter" | undefined, ctx: Pick<SimContext, "rules" | "ground">): { rate: number; distanceScale: number } {
  const t = kind ? ctx.rules.supply.trains?.[kind] : undefined;
  if (!t) return { rate: 1, distanceScale: 1 };
  const g = ctx.ground ?? { mud: 0, snow: 0 };
  const ground = (1 - g.mud * (1 - (t.mudMultiplier ?? 1))) * (1 - g.snow * (1 - (t.snowMultiplier ?? 1)));
  return { rate: t.rateMultiplier * ground, distanceScale: t.distanceScaleMultiplier };
}

/** 部隊への補給路(届けた集積所から、部隊の最寄りの道路ノードまで) */
export interface SupplyRoute {
  depotId: string;
  /** 通った道路(RoadNetwork のエッジの添字。集積所の側から順に) */
  edges: number[];
  /** 部隊が道路に出るノード */
  accessNodeId: string;
}

export interface SupplyDelivery {
  unitId: string;
  supplied: boolean;
  ammoT: number;
  fuelT: number;
  /** 補給路(つながっていなければ null) */
  route: SupplyRoute | null;
}

/**
 * ターン終了時の補給(units と depots を書き換える)。
 * 陣営ごとに、敵に押さえられていないノードだけを通る最短経路で、在庫のある味方の集積所から届ける。
 * 届く量は 経路上の残り輸送能力の最小値 × 距離による減衰 と、集積所の在庫で制限する。
 * 道路の輸送能力は陣営内で共有し、経路の短い部隊から順に使う(優先度はMVPでは扱わない)。
 */
export function distributeSupply(units: Unit[], depots: Depot[], ctx: SimContext, interdictions: readonly Interdiction[] = []): SupplyDelivery[] {
  const { roads } = ctx;
  const rules = ctx.rules.supply;
  const hours = ctx.turnSeconds / 3600;
  const deliveries: SupplyDelivery[] = [];
  // 集積所が1つもない海戦の戦場は、陸の補給の仕組みを使わない(島の守備隊などは備蓄を持っているものとし、補給切れにしない)
  if (depots.length === 0 && units.some((u) => isNaval(u, ctx))) return deliveries;
  // 集積所に後方から入ってくる分(1日の量 × このターンの時間)
  for (const d of depots) {
    if (d.ammoPerDayT) d.ammoT += (d.ammoPerDayT * hours) / 24;
    if (d.fuelPerDayT) d.fuelT += (d.fuelPerDayT * hours) / 24;
    if (d.engineerPerDayT) d.engineerT = (d.engineerT ?? 0) + (d.engineerPerDayT * hours) / 24;
  }
  const sides = [...new Set(units.map((u) => u.side))].sort();

  // 拮抗している目標(範囲内の両陣営の部隊が同数)の範囲内では、どちらも補給を受けられない。範囲内の道路も通れない
  const contested = contestedObjectives(units, ctx);
  const inContested = (p: Vec2) => contested.some((o) => distance(p, o) <= o.radiusM);
  for (const side of sides) {
    const blocked = new Set(roads.nodeIds.filter((id) => isControlledByEnemy(roads.pos(id), side, units, ctx) || inContested(roads.pos(id))));
    const open = (id: string) => !blocked.has(id);
    const remaining = new Map<number, number>();
    // 敵の補給線への攻撃を受けた道路(端のどちらかが範囲内)は、輸送力が下がる
    const it = ctx.rules.air.interdiction;
    const hitBy = interdictions.filter((x) => x.side !== side);
    const damaged = (e: RoadEdge) => hitBy.some((x) => distance(roads.pos(e.a), x.target) <= it.radiusM || distance(roads.pos(e.b), x.target) <= it.radiusM);
    const capLeft = (e: RoadEdge) => remaining.get(e.index) ?? e.capacityTPerHour * hours * (damaged(e) ? it.capacityMultiplier : 1);
    const ownDepots = () => depots.filter((d) => d.side === side).sort(byId);
    const stocked = () => ownDepots().filter((d) => d.ammoT > 0 || d.fuelT > 0 || (d.engineerT ?? 0) > 0);

    // 経路の短い順に並べる(在庫の有無に関わらず、味方の集積所とつながっているか)
    const candidates = units
      .filter((u) => u.side === side && u.strength > 0 && onLand(u, ctx))
      .map((u) => {
        const access = roads.nearestNode(u.pos, rules.accessRangeM, open);
        const path = access ? roads.shortestPath(stocked().map((d) => d.nodeId), access, open) : null;
        return { u, access, lengthM: path?.lengthM ?? Infinity };
      })
      .sort((a, b) => a.lengthM - b.lengthM || byId(a.u, b.u));

    for (const { u, access } of candidates) {
      // 前の部隊で在庫が尽きた集積所があり得るので、経路は毎回引き直す
      const path = access && !inContested(u.pos) ? roads.shortestPath(stocked().map((d) => d.nodeId), access, open) : null;
      if (!path) {
        deliveries.push({ unitId: u.id, supplied: false, ammoT: 0, fuelT: 0, route: null });
        continue;
      }
      const depot = stocked().find((d) => d.nodeId === path.source)!;
      const toe = ctx.toes.toes[u.toe]!;
      const cap = toe.supply;
      const shellCap = toeShellCapacityT(toe, ctx.weapons, rules.shells);
      // 段列の速さ:1ターンに戻るのは 時間 ÷ 満タンまでの時間 の割合まで(ルールパックの supply.resupply。省略は満タンまで)
      const rs = rules.resupply;
      // 段列の種類(編制表の trains):戻る速さ・地面の影響・補給路の長さによる落ち方
      const tr = trainsFactors(toe.trains, ctx);
      const share = (full: number | undefined) => (full === undefined ? 1 : Math.min(1, (hours * tr.rate) / full));
      let ammoT = Math.min((1 - u.ammo) * cap.ammoCapacityT, share(rs?.ammoHoursToFull) * cap.ammoCapacityT);
      let shellT = Math.min((1 - u.indirectAmmo) * shellCap, share(rs?.indirectHoursToFull) * shellCap);
      // 弾薬と砲弾は同じ集積所の弾薬の在庫から出す(足りなければ割合で分ける)
      // 在庫は丸めの誤差でわずかに負になりうるので0で止める(要らない部隊に 0×(−∞) の NaN を作らない)
      if (ammoT + shellT > 0 && ammoT + shellT > depot.ammoT) {
        const k = Math.max(0, depot.ammoT) / (ammoT + shellT);
        ammoT *= k;
        shellT *= k;
      }
      let fuelT = Math.min((1 - u.fuel) * cap.fuelCapacityT, share(rs?.fuelHoursToFull) * cap.fuelCapacityT, Math.max(0, depot.fuelT));
      // 工兵資材(地雷・鉄条網):弾薬と同じ段列の速さで、集積所の工兵資材から
      const engCap = engineerCapacityT(u, ctx);
      let engT = engCap > 0 ? Math.min((1 - (u.engineerStores ?? 1)) * engCap, share(rs?.ammoHoursToFull) * engCap, depot.engineerT ?? 0) : 0;

      const decay = 1 / (1 + path.lengthM / (rules.distanceScaleM * tr.distanceScale));
      const bottleneck = Math.min(Infinity, ...path.edges.map(capLeft));
      // 道路の輸送能力は使い切ると負になりうるので、0 で止める(要らない部隊に 0÷0 の NaN を作らない)
      const maxT = Math.max(0, bottleneck * decay);
      const sum = ammoT + shellT + fuelT + engT;
      if (sum > 0 && sum > maxT) {
        const k = maxT / sum;
        ammoT *= k;
        shellT *= k;
        fuelT *= k;
        engT *= k;
      }
      // 減衰で失われる分も道路の輸送能力を使う
      const used = (ammoT + shellT + fuelT + engT) / decay;
      for (const e of path.edges) remaining.set(e.index, capLeft(e) - used);
      depot.ammoT -= ammoT + shellT;
      depot.fuelT -= fuelT;
      if (engT > 0) {
        depot.engineerT = (depot.engineerT ?? 0) - engT;
        u.engineerStores = Math.min(1, (u.engineerStores ?? 1) + engT / engCap);
      }
      if (cap.ammoCapacityT > 0) u.ammo = Math.min(1, u.ammo + ammoT / cap.ammoCapacityT);
      if (shellCap > 0) u.indirectAmmo = Math.min(1, u.indirectAmmo + shellT / shellCap);
      if (cap.fuelCapacityT > 0) u.fuel = Math.min(1, u.fuel + fuelT / cap.fuelCapacityT);
      deliveries.push({ unitId: u.id, supplied: true, ammoT: ammoT + shellT, fuelT, route: { depotId: depot.id, edges: path.edges.map((e) => e.index), accessNodeId: access! } });
    }
  }
  return deliveries;
}

/** 今の状態での補給路(units と depots は書き換えない)。部隊ID → 補給路(つながっているものだけ) */
export function currentSupplyRoutes(units: readonly Unit[], depots: readonly Depot[], ctx: SimContext): Record<string, SupplyRoute> {
  const out: Record<string, SupplyRoute> = {};
  const copies = units.map((u) => ({ ...u, pos: { ...u.pos } }));
  for (const d of distributeSupply(copies, depots.map((x) => ({ ...x })), ctx)) if (d.route) out[d.unitId] = d.route;
  return out;
}
