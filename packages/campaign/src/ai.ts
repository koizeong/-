import { distanceKm, inRange, wingDef, type CampaignAirOrder } from "./air.js";
import { bombardable, campaignRulesId, campaignToes, campaignWeapons, inPort, isSea, moves, railMoves, suppliedRegions, unitPower, stageRng, type CampaignEnv, type CampaignOrder, type CampaignState, type StagePlan } from "./campaign.js";
import type { CampaignDef } from "./schema.js";

/** 攻めに出るのに要る、攻める戦力 ÷ 相手の地域の戦力(始め)。終わりに近づくほど下がり、最後は ATTACK_RATIO_LATE */
const ATTACK_RATIO = 1.3;
const ATTACK_RATIO_LATE = 0.8;
/** 勝利点で負けているときに、攻めに出る閾値に掛ける倍率(追い込まれた側は危険を冒す) */
const BEHIND_FACTOR = 0.8;
/** 敵が隣にいる地域に残しておく戦力(隣の敵のいちばん大きな戦力に対する割合) */
const HOLD_SHARE = 0.7;
/** この勝利点以上の地域には、隣に敵がいなくても師団・旅団を1つ残す */
const KEY_POINTS = 5;
/** いくつかの地域から合わせて攻めるときの点の割引(1つの地域から勝てる攻めを先に選ぶ) */
const COMBINED_SCORE = 0.9;
/**
 * 敵の築いた築城の地域(地域の fortified)を攻めるときに、要る戦力比に掛ける倍率。守る側は陣地4(塹壕線)・5(坑道陣地)から戦う。
 * 期限が迫るほど薄れ、最後の段階では1(築城を攻め落とすのが目的の戦役で、攻める側がいつまでも待たないように)。仮置き
 */
const FORTIFIED_RATIO: Record<"trench" | "cave", number> = { trench: 1.5, cave: 2 };
/**
 * 攻めて勝てなかった地域へ、もう一度攻めるときに要る戦力比に掛ける倍率。直近 REPULSED_MEMORY 段階に勝てなかった回数だけ重ねる
 * (負けた攻めを同じ戦力で繰り返さない。続けて負ければ、もっと多く集めるまで待つ。仮置き)
 */
const REPULSED_RATIO = 1.5;
const REPULSED_MEMORY = 3;

/**
 * 作戦の層の AI:師団・旅団ごとに、地域を守るか、隣の地域へ攻めるか、前線へ寄せるかを決める。
 * 隣に敵がいる地域には、敵の7割ほどの戦力を残して守り、残りで勝てそうな隣の地域を攻める。1つの地域では足りなくても、
 * 同じ敵の地域に隣り合ういくつかの地域の手の空いた戦力を合わせて勝てそうなら、一斉に攻める(包囲・陣地の線への攻め)。攻めに出る戦力比は、
 * 始めは1.3倍、戦役の終わりに近づくほど下げ(期限が迫れば危険を冒す)、勝利点で負けていればさらに下げる。
 * 敵の築いた築城の地域(塹壕線1.5倍・坑道陣地2倍。期限が迫るほど薄れる)と、直近3段階に攻めて勝てなかった地域(1回ごとに1.5倍)は、要る戦力比を上げる。
 * 価値の高い地域(勝利条件の地域)を先に狙う。前線にいない師団・旅団は、いちばん近い前線の地域へ寄せる。
 * 今は相手の師団・旅団の居場所が見えている前提(作戦の層の霧はまだない)
 */
export function campaignOrders(def: CampaignDef, state: CampaignState, side: string, env: CampaignEnv): CampaignOrder[] {
  const toes = campaignToes(def, env);
  const weapons = campaignWeapons(def, env);
  const rng = stageRng(state, side);
  const power = (f: string) =>
    Object.values(state.units)
      .filter((u) => u.formation === f)
      .reduce((t, u) => t + unitPower(env, toes, u, weapons), 0);
  const formationsIn = (region: string, s: string) =>
    Object.entries(state.formations)
      .filter(([, f]) => f.region === region && f.side === s)
      .map(([id]) => id)
      .sort();
  const enemySides = def.sides.map((s) => s.id).filter((s) => s !== side);
  const enemyPower = (region: string) => enemySides.reduce((t, s) => t + formationsIn(region, s).reduce((u, f) => u + power(f), 0), 0);
  // 海域は、港の補給の源や海を渡る増援が通るなら、それだけ値打ちがある
  const seaLane = (region: string) => (Object.values(def.regions).some((g) => g.supplyVia === region) || def.formations.some((f) => f.via === region) ? 2 : 0);
  const value = (region: string) =>
    1 + seaLane(region) + Object.values(def.victory).reduce((t, v) => t + v.conditions.reduce((u, c) => u + (c.type === "region" && c.region === region ? c.points : 0), 0), 0);
  const hostile = (region: string) => state.control[region] !== side || enemyPower(region) > 0;
  // 攻めに出る戦力比:期限が迫るほど、勝利点で負けているほど低い
  const progress = Math.min(1, (state.stage - 1) / Math.max(1, def.calendar.stages - 1));
  const points = (s: string) => (def.victory[s]?.conditions ?? []).reduce((t, c) => t + (c.type === "region" && state.control[c.region] === s ? c.points : 0), 0);
  const behind = enemySides.some((e) => points(e) > points(side));
  // 時代の守りの固さ:ルールパックの campaign.attackRatioMultiplier(第一次大戦は高い)
  const eraRatio = env.packs.rules[campaignRulesId(def, env)]?.campaign?.attackRatioMultiplier ?? 1;
  const needRatio = (ATTACK_RATIO + (ATTACK_RATIO_LATE - ATTACK_RATIO) * progress) * (behind ? BEHIND_FACTOR : 1) * eraRatio;
  const front = new Set(Object.keys(def.regions).filter((r) => state.control[r] === side && moves(def, r).some(hostile)));
  // 攻める先ごとに要る戦力比:敵の築城の地域は守りが固く、前の段階に攻めて勝てなかった地域は同じ戦力では勝てない
  const repulsed = new Map<string, number>();
  for (const report of state.history.slice(-REPULSED_MEMORY))
    for (const b of report.battles ?? []) if (b.attacker === side && b.winner !== side) repulsed.set(b.region, (repulsed.get(b.region) ?? 0) + 1);
  const needFor = (r: string) => {
    const fort = def.regions[r]?.fortified;
    const holder = state.control[r];
    const enemyWorks = fort && holder && holder !== side && (!fort.side || fort.side === holder) ? FORTIFIED_RATIO[fort.works] ** (1 - progress) : 1;
    return needRatio * enemyWorks * REPULSED_RATIO ** (repulsed.get(r) ?? 0);
  };

  const orders: CampaignOrder[] = [];
  // 傷ついた艦隊(艦の戦力の平均が navalRetireBelow 未満)は、港にいなければいちばん近い港の海域へ下がる(港では修理を受ける)
  const reach = suppliedRegions(def, state, side);
  const retiring = new Set<string>();
  for (const [id, f] of Object.entries(state.formations).sort(([a], [b]) => (a < b ? -1 : 1))) {
    if (f.side !== side || !isSea(def, f.region)) continue;
    const ships = Object.values(state.units).filter((u) => u.formation === id);
    const avg = ships.reduce((t, u) => t + u.strength, 0) / Math.max(1, ships.length);
    if (avg >= def.rules.navalRetireBelow) continue;
    retiring.add(id);
    if (inPort(def, state, side, f.region, reach)) continue;
    const step = towardPort(def, state, side, f.region, reach);
    if (step) orders.push({ formation: id, to: step });
  }
  // 予定の撤退:撤退の段階の WITHDRAW_LEAD 段階前から、出口の地域へ向かう(着いていればとどまる)。ほかの命令の勘定から外す
  for (const f of def.formations) {
    const at = state.formations[f.id];
    if (!f.withdraw || !at || at.side !== side || state.stage < f.withdraw.stage - WITHDRAW_LEAD) continue;
    retiring.add(f.id);
    if (f.withdraw.from.includes(at.region)) continue;
    const step = towardExit(def, state, side, at.region, new Set(f.withdraw.from));
    if (step) orders.push({ formation: f.id, to: step });
  }
  const regions = [...new Set(Object.values(state.formations).filter((f) => f.side === side).map((f) => f.region))].sort();
  /** 地域ごとの「except を攻めるときに手の空く師団・旅団」(守りに残す分を除く) */
  const splitOf = (region: string) => {
    const mine = formationsIn(region, side)
      .filter((f) => !retiring.has(f))
      .sort((a, b) => power(b) - power(a) || (a < b ? -1 : 1));
    // 守りに残す:攻める先を除いた隣の敵のうち、いちばん大きな戦力の7割まで(隣に敵がいれば最低1つ)。残りが手の空いた戦力
    // 勝利点の大きい地域(KEY_POINTS 以上)は、隣に敵がいなくても1つは残す(空けて戦わずに取られないように)
    const key = (def.victory[side]?.conditions ?? []).some((c) => c.type === "region" && c.region === region && c.points >= KEY_POINTS);
    return (except: string | null) => {
      const threat = Math.max(0, ...moves(def, region).filter((r) => r !== except).map(enemyPower));
      let kept = 0;
      const free: string[] = [];
      for (const f of mine) {
        if ((threat > 0 || key) && (kept < threat * HOLD_SHARE || kept === 0)) kept += power(f);
        else free.push(f);
      }
      return free;
    };
  };
  const splits = new Map(regions.map((r) => [r, splitOf(r)] as const));
  const freePower = (fs: string[]) => fs.reduce((t, f) => t + power(f), 0);
  // 攻める先の候補:自軍のいる地域の隣の敵の地域(攻める先の敵は、攻めれば足止めできるので守りの勘定から外す)。
  // 揺らぎは地域の組ごとに決まった順で1回だけ引く(同じ種なら同じ命令)
  const jitter = new Map<string, number>();
  for (const region of regions) for (const r of moves(def, region).filter(hostile)) jitter.set(`${region}>${r}`, 0.9 + 0.2 * rng.next());
  const targetsOf = [...new Set(regions.flatMap((region) => moves(def, region).filter(hostile)))].sort();
  const used = new Set<string>();
  // 攻める:価値 × 戦力比のいちばん大きな攻めから順に決める。1つの地域から勝てそうなら1つから(単独の攻め)、
  // 1つでは足りなくても、隣り合う自軍の地域の手の空いた戦力を合わせて勝てそうなら、いくつかの地域から一斉に攻める(合わせた攻め)。
  // 合わせた攻めは、手の空いた戦力の大きい地域から足りるまで加え、加えた地域はほかの攻めに使わない
  for (;;) {
    let best: { r: string; parts: { region: string; free: string[] }[]; score: number } | null = null;
    for (const r of targetsOf) {
      const enemy = Math.max(1, enemyPower(r));
      const need = needFor(r);
      const contrib = regions
        .filter((region) => !used.has(region) && moves(def, region).includes(r))
        .map((region) => ({ region, free: splits.get(region)!(r) }))
        .filter((c) => c.free.length > 0)
        .sort((a, b) => freePower(b.free) - freePower(a.free) || (a.region < b.region ? -1 : 1));
      for (const c of contrib) {
        const ratio = freePower(c.free) / enemy;
        if (ratio < need) continue;
        const score = value(r) * Math.min(3, ratio) * jitter.get(`${c.region}>${r}`)!;
        if (!best || score > best.score) best = { r, parts: [c], score };
      }
      if (contrib.length < 2 || freePower(contrib[0]!.free) / enemy >= need) continue;
      const parts: typeof contrib = [];
      let sum = 0;
      for (const c of contrib) {
        parts.push(c);
        sum += freePower(c.free);
        if (sum / enemy >= need) break;
      }
      if (parts.length < 2 || sum / enemy < need) continue;
      // 合わせた攻めは、ばらばらの方向から来て足並みがそろいにくいので、点を少し割り引く
      const score = value(r) * Math.min(3, sum / enemy) * COMBINED_SCORE * jitter.get(`${parts[0]!.region}>${r}`)!;
      if (!best || score > best.score) best = { r, parts, score };
    }
    if (!best) break;
    for (const part of best.parts) {
      used.add(part.region);
      for (const f of part.free) orders.push({ formation: f, to: best.r });
    }
  }
  // 攻めに出なかった地域:前線にいなければ、手の空いた戦力をいちばん近い前線の地域へ寄せる(自陣営の地域をたどる)
  for (const region of regions) {
    if (used.has(region) || front.has(region)) continue;
    const free = splits.get(region)!(null);
    if (!free.length) continue;
    const step = towardFront(def, state, side, region, front);
    if (step) for (const f of free) orders.push({ formation: f, to: step });
  }
  // 飛行場への艦砲射撃:戦艦・巡洋艦のある艦隊は、動く先(とどまるなら今の海域)に面した敵の飛行場を撃つ。
  // 手の空いた艦隊は、敵の艦隊のいない隣の海域に敵の飛行場が面していれば、そこへ出て撃つ
  const weight = (f: string) =>
    Object.values(state.units)
      .filter((u) => u.formation === f)
      .reduce((t, u) => t + (def.rules.bombardment.weights[toes[u.toe]?.ship?.type ?? ""] ?? 0) * u.strength, 0);
  const enemyFleetIn = (r: string) => enemySides.some((e) => formationsIn(r, e).length > 0);
  for (const [id, f] of Object.entries(state.formations).sort(([a], [b]) => (a < b ? -1 : 1))) {
    // 空母のある艦隊は砲撃に出さない(陸の近くへ寄せず、航空隊で叩く)
    const hasCarrier = Object.values(state.units).some((u) => u.formation === id && toes[u.toe]?.carrier);
    if (f.side !== side || !isSea(def, f.region) || retiring.has(id) || hasCarrier || weight(id) < BOMBARD_MIN_WEIGHT) continue;
    let o = orders.find((x) => x.formation === id);
    // 今の海域に面した敵の飛行場があり、敵の艦隊を攻めに行くのでなければ、とどまって撃つ
    if (o && !enemyFleetIn(o.to) && bombardable(def, state, side, f.region).length > 0) {
      orders.splice(orders.indexOf(o), 1);
      o = undefined;
    }
    let to = o?.to ?? f.region;
    if (!o && bombardable(def, state, side, to).length === 0) {
      const near = moves(def, f.region).filter((r) => isSea(def, r) && !enemyFleetIn(r) && bombardable(def, state, side, r).length > 0).sort()[0];
      if (near) to = near;
    }
    const target = bombardable(def, state, side, to)[0];
    if (!target) continue;
    if (o) o.bombard = target;
    else orders.push({ formation: id, to, bombard: target });
  }
  return orders;
}

/** 予定の撤退の何段階前から出口へ向かうか */
const WITHDRAW_LEAD = 2;

/**
 * たどった道(prev)の上で、この段階に行けるいちばん先の地域:隣の地域か、鉄道で行ける地域(自陣営の地域どうしを鉄道でつなぐ所)
 */
function farthestStep(def: CampaignDef, state: CampaignState, side: string, from: string, prev: Map<string, string>, to: string): string {
  const path: string[] = [];
  for (let r = to; r !== from; r = prev.get(r)!) path.unshift(r);
  const rail = new Set(railMoves(def, state, side, from));
  for (let i = path.length - 1; i > 0; i--) if (rail.has(path[i]!)) return path[i]!;
  return path[0]!;
}

/** 自陣営の地域(敵のいない所)をたどって、出口の地域へ向かう最初の一歩(鉄道で行ければその先まで)。なければ null */
function towardExit(def: CampaignDef, state: CampaignState, side: string, from: string, exits: Set<string>): string | null {
  const enemyIn = (r: string) => Object.values(state.formations).some((f) => f.region === r && f.side !== side);
  const prev = new Map<string, string>([[from, from]]);
  const queue = [from];
  while (queue.length) {
    const r = queue.shift()!;
    if (exits.has(r) && r !== from) return farthestStep(def, state, side, from, prev, r);
    for (const n of moves(def, r).sort()) {
      if (prev.has(n) || isSea(def, n) || state.control[n] !== side || enemyIn(n)) continue;
      prev.set(n, r);
      queue.push(n);
    }
  }
  return null;
}

/** 艦砲射撃に出す艦隊の重みの下限(重巡4隻か戦艦1隻ほど) */
const BOMBARD_MIN_WEIGHT = 0.2;

/** 海域をたどって(敵の艦隊のいない所を)、いちばん近い港の海域へ向かう最初の一歩。なければ null */
function towardPort(def: CampaignDef, state: CampaignState, side: string, from: string, reach: Set<string>): string | null {
  const enemyIn = (r: string) => Object.values(state.formations).some((f) => f.region === r && f.side !== side);
  const prev = new Map<string, string>([[from, from]]);
  const queue = [from];
  while (queue.length) {
    const r = queue.shift()!;
    if (r !== from && inPort(def, state, side, r, reach)) {
      let step = r;
      while (prev.get(step) !== from) step = prev.get(step)!;
      return step;
    }
    for (const n of moves(def, r).sort()) {
      if (prev.has(n) || enemyIn(n)) continue;
      prev.set(n, r);
      queue.push(n);
    }
  }
  return null;
}

/** 自陣営の地域をたどって、いちばん近い前線の地域へ向かう最初の一歩(鉄道で行ければその先まで) */
function towardFront(def: CampaignDef, state: CampaignState, side: string, from: string, front: Set<string>): string | null {
  const prev = new Map<string, string>([[from, from]]);
  const queue = [from];
  while (queue.length) {
    const r = queue.shift()!;
    if (front.has(r) && r !== from) return farthestStep(def, state, side, from, prev, r);
    for (const n of moves(def, r).sort()) {
      if (prev.has(n) || (isSea(def, n) ? state.control[n] != null && state.control[n] !== side : state.control[n] !== side)) continue;
      prev.set(n, r);
      queue.push(n);
    }
  }
  return null;
}

/** 戦闘機の編隊が攻撃機の編隊のこの倍より多い航空隊は、上空を守る(cap) */
const FIGHTER_HEAVY = 1.5;
/** 届く戦闘があるときに、攻撃機の航空隊を戦略の任務に回す割合 */
const STRATEGIC_SHARE = 0.3;
/** 戦闘機の多い航空隊を、味方の攻撃機の出る戦闘の空の制空に回す見込み(敵の戦闘機が届く所だけ。残りは上空を守る) */
const SWEEP_SHARE = 0.5;
/** 航空基地を叩くのに要る、基地の敵の編隊の数 */
const AIRFIELD_MIN_GROUPS = 1;

/**
 * 作戦の層の AI の航空の命令(段階の割り出しの後で決める)。
 * 戦闘機の多い航空隊は上空を守る(味方の攻撃機の出る戦闘に敵の戦闘機が届けば、半分ほどはその空の制空へ)。攻撃機のある航空隊は、届く範囲に自陣営の出る戦闘があればいちばん大きな戦闘へ出る(戦闘ごとに順に振り分ける。
 * 3割ほどは戦略の任務へ)。戦闘がなければ、届く敵の航空基地に編隊が多ければそこを、なければ敵部隊のいちばん多い地域の部隊か補給を叩く
 */
export function campaignAirOrders(def: CampaignDef, state: CampaignState, side: string, plan: StagePlan, env: CampaignEnv): CampaignAirOrder[] {
  const wings = state.wings ?? {};
  const toes = campaignToes(def, env);
  const weapons = campaignWeapons(def, env);
  const rng = stageRng(state, `${side}:air`);
  const enemyAt = (region: string) =>
    Object.entries(plan.positions)
      .filter(([f, r]) => r === region && state.formations[f] && state.formations[f]!.side !== side)
      .reduce((t, [f]) => t + Object.values(state.units).filter((u) => u.formation === f).reduce((x, u) => x + unitPower(env, toes, u, weapons), 0), 0);
  const battles = plan.battles
    .filter((b) => (b.sides[side]?.units.length ?? 0) > 0)
    .map((b) => ({ b, weight: enemyAt(b.region) }))
    .sort((x, y) => y.weight - x.weight || (x.b.id < y.b.id ? -1 : 1));
  const used = new Map<string, number>();
  const orders: CampaignAirOrder[] = [];
  const fighterHeavy: string[] = [];
  // 前の飛行場へ移る:今の基地から敵に届かず、敵に届く自陣営の飛行場(取った飛行場も)があれば、いちばん敵に近いそこへ
  const enemyRegions = Object.keys(def.regions).filter((r) => enemyAt(r) > 0);
  const enemyFormationIn = (r: string) => Object.values(state.formations).some((f) => f.region === r && f.side !== side);
  for (const id of Object.keys(wings).sort()) {
    const w = wings[id]!;
    if (w.side !== side) continue;
    const d = wingDef(def, id);
    if (!d || enemyRegions.some((r) => distanceKm(def, w.base, r) <= d.rangeKm)) continue;
    const nearest = (b: string) => Math.min(...enemyRegions.map((r) => distanceKm(def, b, r)));
    const to = Object.keys(def.regions)
      .filter((r) => r !== w.base && def.regions[r]!.airbase && state.control[r] === side && !enemyFormationIn(r) && nearest(r) <= d.rangeKm && distanceKm(def, w.base, r) <= d.rangeKm * def.rules.air.ferryFactor)
      .sort((a, b) => nearest(a) - nearest(b) || (a < b ? -1 : 1))[0];
    if (to) orders.push({ wing: id, mission: "rebase", region: to });
  }
  for (const id of Object.keys(wings).sort()) {
    const w = wings[id]!;
    if (w.side !== side || orders.some((o) => o.wing === id)) continue;
    // 特攻の航空隊:届く海域の敵の艦隊のうち、いちばん大きな所を狙う。なければ温存(増援への攻撃は自動)
    if (wingDef(def, id)?.kamikaze) {
      const fleet = Object.keys(def.regions)
        .filter((r) => def.regions[r]!.sea && inRange(def, state, id, r) && enemyAt(r) > 0)
        .sort((a, b) => enemyAt(b) - enemyAt(a) || (a < b ? -1 : 1))[0];
      orders.push(fleet && w.strike > 0 ? { wing: id, mission: "units", region: fleet } : { wing: id, mission: "cap" });
      continue;
    }
    if (w.strike <= 0 || w.fighters > w.strike * FIGHTER_HEAVY) {
      fighterHeavy.push(id);
      continue;
    }
    // 届く戦闘があっても、3割ほどは戦略の任務に回す(敵の部隊・補給・航空基地を削る)
    const reach = battles.filter((x) => inRange(def, state, id, x.b.region)).sort((x, y) => (used.get(x.b.id) ?? 0) - (used.get(y.b.id) ?? 0));
    if (reach[0] && rng.next() >= STRATEGIC_SHARE) {
      used.set(reach[0].b.id, (used.get(reach[0].b.id) ?? 0) + 1);
      orders.push({ wing: id, mission: "battle", region: reach[0].b.region });
      continue;
    }
    const airfield = Object.keys(def.regions)
      .filter((r) => def.regions[r]!.airbase && state.control[r] !== side && inRange(def, state, id, r))
      .map((r) => ({ r, groups: Object.values(wings).filter((x) => x.side !== side && x.base === r).reduce((t, x) => t + x.fighters + x.strike, 0) }))
      .filter((x) => x.groups >= AIRFIELD_MIN_GROUPS)
      .sort((a, b) => b.groups - a.groups || (a.r < b.r ? -1 : 1))[0];
    if (airfield && rng.next() < 0.5) {
      orders.push({ wing: id, mission: "airfield", region: airfield.r });
      continue;
    }
    const target = Object.keys(def.regions)
      .filter((r) => inRange(def, state, id, r) && enemyAt(r) > 0)
      .sort((a, b) => enemyAt(b) - enemyAt(a) || (a < b ? -1 : 1))[0];
    if (target) orders.push({ wing: id, mission: rng.next() < 0.6 ? "units" : "supply", region: target });
    else orders.push({ wing: id, mission: "cap" });
  }
  // 戦闘機の多い航空隊(ユーザー判断 2026-12):味方の攻撃機が出る戦闘のうち、敵の戦闘機が届く所があれば、半分ほどはそこの制空に。ほかは上空を守る
  const enemyFighters = (region: string) =>
    Object.entries(wings)
      .filter(([wid, x]) => x.side !== side && x.fighters > 0 && inRange(def, state, wid, region))
      .reduce((t, [, x]) => t + x.fighters, 0);
  const strikeBattles = [...new Set(orders.filter((o) => o.mission === "battle" && o.region).map((o) => o.region!))].sort();
  for (const id of fighterHeavy) {
    const w = wings[id]!;
    const target = strikeBattles
      .filter((r) => w.fighters > 0 && inRange(def, state, id, r) && enemyFighters(r) > 0)
      .sort((a, b) => enemyFighters(b) - enemyFighters(a) || (a < b ? -1 : 1))[0];
    orders.push(target && rng.next() < SWEEP_SHARE ? { wing: id, mission: "superiority", region: target } : { wing: id, mission: "cap" });
  }
  return orders;
}
