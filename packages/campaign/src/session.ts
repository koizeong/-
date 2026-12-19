import { buildScenario, contentHash, type LoadedScenario } from "@brigade/sim-core";
import { campaignAirOrders, campaignOrders } from "./ai.js";
import { assignAir, checkAirOrders, distanceKm, wingDef, type CampaignAirOrder } from "./air.js";
import {
  railMoves,
  battleScenarioFile,
  campaignToes,
  checkOrders,
  inPort,
  planStage,
  resolveStage,
  stageDate,
  unitPower,
  campaignWeapons,
  shipFirepower,
  startCampaign,
  suppliedRegions,
  type BattleOutcome,
  type CampaignBattle,
  type CampaignEnv,
  type CampaignOrder,
  type CampaignState,
  type StagePlan,
  type StageReport, campaignRulesId, regionBiome, regionFrontage, stageFlyable, stageSeason, stageWeather,
  battleLineup,
  type Echelon } from "./campaign.js";
import type { CampaignDef } from "./schema.js";
import { checkSubOrder, subActive, subReachRegions, type SubOrder } from "./submarines.js";
import { fogBattles, fogFormations, visibleRegions, type IntelReport } from "./intel.js";

/**
 * 人間1人 対 作戦の AI の戦役の進み具合(セーブデータ)。サーバーは持たず、画面がブラウザに残して毎回送る。
 * orders:この段階に確定した人間の命令(確定したら変えられない)。battleId:この段階に指揮すると選んだ戦闘(1段階に1つ)
 */
export interface CampaignSnapshot {
  version: 1;
  campaignId: string;
  side: string;
  state: CampaignState;
  orders?: CampaignOrder[];
  /** この段階に確定した人間の航空の命令(命令の後、戦闘を選ぶ前に確定する。航空隊のない戦役では要らない) */
  air?: CampaignAirOrder[];
  battleId?: string;
}

type Result<T> = { ok: true; value: T } | { ok: false; errors: string[] };

export function newSnapshot(def: CampaignDef, env: CampaignEnv, side: string, seed: number): Result<CampaignSnapshot> {
  if (!def.sides.some((s) => s.id === side)) return { ok: false, errors: [`陣営 "${side}" はこの戦役にありません`] };
  return { ok: true, value: { version: 1, campaignId: def.id, side, state: startCampaign(def, env, seed) } };
}

/** 送られてきた進み具合を確かめる(戦役・陣営・確定した命令と選んだ戦闘がこの状態に合うか) */
export function checkSnapshot(def: CampaignDef, env: CampaignEnv, snap: CampaignSnapshot): string[] {
  if (snap.version !== 1) return ["戦役の記録の版が違います"];
  if (snap.campaignId !== def.id) return [`戦役 "${snap.campaignId}" の記録ではありません`];
  if (!def.sides.some((s) => s.id === snap.side)) return [`陣営 "${snap.side}" はこの戦役にありません`];
  if (snap.orders) {
    const errors = checkOrders(def, snap.state, snap.side, snap.orders);
    if (errors.length) return errors;
  }
  if (snap.air) {
    if (!snap.orders) return ["航空の命令の前に、師団・旅団の命令を確定してください"];
    const errors = checkAirOrders(def, snap.state, snap.side, snap.air, movePlan(def, snap, env));
    if (errors.length) return errors;
  }
  if (snap.battleId && !playableBattles(def, snap, env).some((b) => b.id === snap.battleId)) return [`戦闘 "${snap.battleId}" はこの段階で指揮できません`];
  return [];
}

/** 人間でない陣営の命令(作戦の AI。状態だけから決まるので、何度割り出しても同じ) */
export function aiOrders(def: CampaignDef, state: CampaignState, human: string, env: CampaignEnv): Record<string, CampaignOrder[]> {
  return Object.fromEntries(def.sides.filter((s) => s.id !== human).map((s) => [s.id, campaignOrders(def, state, s.id, env)]));
}

/** 確定した命令での動きと戦闘(航空の命令を当てる前) */
function movePlan(def: CampaignDef, snap: CampaignSnapshot, env: CampaignEnv): StagePlan | null {
  if (!snap.orders || snap.state.result) return null;
  return planStage(def, snap.state, { ...aiOrders(def, snap.state, snap.side, env), [snap.side]: snap.orders });
}

/** 人間の陣営に航空隊があるか(あれば、戦闘を選ぶ前に航空の命令を確定する) */
export function hasWings(snap: CampaignSnapshot): boolean {
  return Object.values(snap.state.wings ?? {}).some((w) => w.side === snap.side);
}

/** 確定した命令での段階の割り出し(命令を確定する前は null)。航空の命令(作戦の AI と、確定していれば人間の)を当てたもの */
export function snapshotPlan(def: CampaignDef, snap: CampaignSnapshot, env: CampaignEnv): StagePlan | null {
  const plan = movePlan(def, snap, env);
  if (!plan) return null;
  if (!snap.state.wings) return plan;
  const air = Object.fromEntries(def.sides.filter((s) => s.id !== snap.side).map((s) => [s.id, campaignAirOrders(def, snap.state, s.id, plan, env)]));
  return assignAir(plan, { ...air, [snap.side]: snap.air ?? [] }, def, snap.state);
}

/** この段階の航空の命令を確定する(師団・旅団の命令の後、戦闘を選ぶ前。もう確定していれば誤り) */
export function commitAir(def: CampaignDef, env: CampaignEnv, snap: CampaignSnapshot, orders: CampaignAirOrder[]): Result<CampaignSnapshot> {
  if (snap.state.result) return { ok: false, errors: ["戦役は終わっています"] };
  if (!snap.orders) return { ok: false, errors: ["先に師団・旅団の命令を確定してください"] };
  if (snap.air) return { ok: false, errors: ["この段階の航空の命令はもう確定しています"] };
  if (snap.battleId) return { ok: false, errors: ["戦闘を選んだ後は、航空の命令を変えられません"] };
  const errors = checkAirOrders(def, snap.state, snap.side, orders, movePlan(def, snap, env));
  if (errors.length) return { ok: false, errors };
  return { ok: true, value: { ...snap, air: structuredClone(orders) } };
}

/** 人間の陣営が出る戦闘(指揮できる戦闘) */
export function playableBattles(def: CampaignDef, snap: CampaignSnapshot, env: CampaignEnv): CampaignBattle[] {
  // 艦隊への空襲は、航空隊だけで出る側も指揮できる
  return (snapshotPlan(def, snap, env)?.battles ?? []).filter((b) => (b.sides[snap.side]?.units.length ?? 0) > 0 || (b.airRaid && (b.air?.[snap.side]?.length ?? 0) > 0));
}

/** この段階の命令を確定する(もう確定していれば誤り) */
export function commitOrders(def: CampaignDef, env: CampaignEnv, snap: CampaignSnapshot, orders: CampaignOrder[]): Result<CampaignSnapshot> {
  if (snap.state.result) return { ok: false, errors: ["戦役は終わっています"] };
  if (snap.orders) return { ok: false, errors: ["この段階の命令はもう確定しています"] };
  const seen = new Set<string>();
  for (const o of orders) {
    if (seen.has(o.formation)) return { ok: false, errors: [`"${o.formation}" に命令が2つあります`] };
    seen.add(o.formation);
  }
  const errors = checkOrders(def, snap.state, snap.side, orders);
  if (errors.length) return { ok: false, errors };
  return { ok: true, value: { ...snap, orders: structuredClone(orders) } };
}

/**
 * この段階の戦闘での自陣営の部隊の梯団を決める(ユーザー判断 2026-11。命令の確定の後、指揮する戦闘を選ぶ前)。
 * 書いた部隊だけを上書きし、null は自動に戻す。この段階の陸の戦闘に出る自陣営の部隊だけ。1つの戦闘の全部を「加わらない」にはできない
 */
export function setEchelons(def: CampaignDef, env: CampaignEnv, snap: CampaignSnapshot, echelons: Record<string, Echelon | null>): Result<CampaignSnapshot> {
  if (!snap.orders) return { ok: false, errors: ["先に命令を確定してください"] };
  if (snap.battleId) return { ok: false, errors: ["戦闘を選んだ後は、梯団を変えられません"] };
  const battles = (snapshotPlan(def, snap, env)?.battles ?? []).filter((b) => b.mission !== "naval" && (b.sides[snap.side]?.units.length ?? 0) > 0);
  const mine = new Map(battles.flatMap((b) => b.sides[snap.side]!.units.map((id) => [id, b] as const)));
  const next: Record<string, Echelon> = { ...(snap.state.echelons ?? {}) };
  for (const [id, e] of Object.entries(echelons)) {
    if (!mine.has(id)) return { ok: false, errors: [`部隊 "${id}" はこの段階の戦闘に出ません`] };
    if (e === null) delete next[id];
    else if (e === "first" || e === "second" || e === "none") next[id] = e;
    else return { ok: false, errors: [`梯団 "${String(e)}" はありません`] };
  }
  for (const b of battles) {
    if (b.sides[snap.side]!.units.every((id) => next[id] === "none")) return { ok: false, errors: [`${def.regions[b.region]?.name ?? b.region}の戦闘には、少なくとも1つの部隊を出してください`] };
  }
  return { ok: true, value: { ...snap, state: { ...snap.state, echelons: next } } };
}

/**
 * 自陣営の潜水艦の群れへの命令(ユーザー判断 2026-12。哨戒する海域と狙うもの)。書いた群れだけを上書きし、null は自動に戻す。
 * 命令は次に変えるまで続き、段階の解決(段階を進める)で効く。戦役が終わった後は変えられない
 */
export function setSubOrders(def: CampaignDef, _env: CampaignEnv, snap: CampaignSnapshot, orders: Record<string, SubOrder | null>): Result<CampaignSnapshot> {
  if (snap.state.result) return { ok: false, errors: ["戦役は終わっています"] };
  const subs = { ...(snap.state.subs ?? {}) };
  for (const [id, o] of Object.entries(orders)) {
    const g = subs[id];
    if (!g || g.side !== snap.side) return { ok: false, errors: [`潜水艦の群れ "${id}" は自陣営にありません`] };
    if (o === null) {
      const { order: _drop, ...rest } = g;
      subs[id] = rest;
      continue;
    }
    const errors = checkSubOrder(def, snap.state, snap.side, id, o);
    if (errors.length) return { ok: false, errors };
    subs[id] = { ...g, order: { target: o.target, ...(o.region !== undefined ? { region: o.region } : {}) } };
  }
  return { ok: true, value: { ...snap, state: { ...snap.state, subs } } };
}

/** 指揮する戦闘を選ぶ(1段階に1つ。選び直しはできない) */
export function chooseBattle(def: CampaignDef, env: CampaignEnv, snap: CampaignSnapshot, battleId: string): Result<CampaignSnapshot> {
  if (!snap.orders) return { ok: false, errors: ["先に命令を確定してください"] };
  if (hasWings(snap) && !snap.air) return { ok: false, errors: ["先に航空の命令を確定してください"] };
  if (snap.battleId && snap.battleId !== battleId) return { ok: false, errors: ["この段階で指揮する戦闘はもう選んであります"] };
  if (!playableBattles(def, snap, env).some((b) => b.id === battleId)) return { ok: false, errors: [`戦闘 "${battleId}" はこの段階で指揮できません`] };
  return { ok: true, value: { ...snap, battleId } };
}

/**
 * 指揮する戦闘の戦術シナリオ。ID は camp:戦役:段階:地域:中身のハッシュ
 * (戦役の状態ごとに違う戦場になるので、記録・続きからが別の戦いと取り違えないように)
 */
export function playedScenario(def: CampaignDef, env: CampaignEnv, snap: CampaignSnapshot): LoadedScenario | null {
  const battle = playableBattles(def, snap, env).find((b) => b.id === snap.battleId);
  if (!battle) return null;
  const file = battleScenarioFile(def, snap.state, battle, env);
  const units = Object.values(battle.sides).flatMap((x) => x.units.map((id) => [id, snap.state.units[id]]));
  file.id = `${String(file.id)}:${contentHash({ seed: snap.state.seed, battle, units }).slice(0, 12)}`;
  const r = buildScenario(file, env.packs);
  if (!r.ok) throw new Error(`戦闘 ${battle.id} の戦場が作れません:\n${r.errors.join("\n")}`);
  return r.value;
}

/**
 * 段階を進める:指揮した戦闘は played の決着(終わっていなければ AI 同士で解く)、残りは AI 同士で解いて、次の段階へ
 */
export function advanceSnapshot(def: CampaignDef, env: CampaignEnv, snap: CampaignSnapshot, played?: BattleOutcome): Result<{ snapshot: CampaignSnapshot; report: StageReport }> {
  const plan = snapshotPlan(def, snap, env);
  if (!plan) return { ok: false, errors: [snap.state.result ? "戦役は終わっています" : "先に命令を確定してください"] };
  const next = resolveStage(def, snap.state, plan, env, played && snap.battleId ? { [snap.battleId]: played } : {});
  return { ok: true, value: { snapshot: { version: 1, campaignId: def.id, side: snap.side, state: next }, report: next.history[next.history.length - 1]! } };
}

/** 画面に出す、師団・旅団の様子 */
export interface FormationView {
  id: string;
  name: string;
  side: string;
  region: string;
  /** 艦隊(海域にいる)と、港にいるか(港では段階ごとに修理と補給を受ける) */
  naval: boolean;
  inPort?: boolean;
  /** 戦力の目安(編制表の耐久 × 戦力 × 士気の半分 × 練度。艦は排水量あたりの火力の倍率も) */
  power: number;
  /** 艦隊の火力の目安(砲を10分・魚雷を1斉射。射撃用の電探の倍率込み。千で割った値) */
  firepower?: number;
  supplied: boolean;
  /** 自陣営の予定の撤退(この段階から、出口の地域にいれば戦場を去る) */
  withdraw?: { stage: number; date: string; from: string[] };
  /** 自陣営の師団・旅団だけ:鉄道で行ける離れた地域(自陣営の地域どうしを鉄道でつなぐ所。隣の地域は含まない) */
  rail?: string[];
  units: { id: string; toe: string; toeName: string; strength: number; morale: number; ammo: number; fuel: number; training: string; xp: number }[];
  /** 敵の師団・旅団だけ:報告の確からしさ(今見えているか・古い情報か、戦力・火力の幅)。power・firepower は報告の値 */
  intel?: IntelReport;
}

/** 画面に出す段階の戦闘(陣営ごとの師団・旅団と戦力) */
export interface BattleView {
  id: string;
  region: string;
  mission: CampaignBattle["mission"];
  attacker: string | null;
  sides: Record<string, { formations: string[]; units: number; power: number; firepower?: number; powerRange?: [number, number] }>;
  /** 陣営ごとの、戦闘に出る航空隊 */
  air: Record<string, string[]>;
  playable: boolean;
  /** 艦隊への空襲(陸の航空隊が海域の艦隊を叩く) */
  airRaid?: boolean;
  /** 戦闘正面幅(1陣営が始めから展開できる部隊の数。陸の戦闘だけ) */
  frontage?: number;
  /** 自陣営の部隊の顔ぶれ(梯団。陸の戦闘で、自陣営の部隊が出るときだけ) */
  lineup?: { id: string; formation: string; toeName: string; strength: number; echelon: Echelon; chosen: boolean }[];
}

/** 画面に出す航空隊(相手の航空隊も見える。作戦の層の霧はまだない) */
export interface WingView {
  id: string;
  name: string;
  side: string;
  base: string;
  rangeKm: number;
  fighters: number;
  strike: number;
  maxFighters: number;
  maxStrike: number;
  /** 戦闘機の質(機種の世代。1=ふつう) */
  fighterQuality: number;
  supplied: boolean;
  /** 基地から届く地域 */
  reach: string[];
}

/** 戦役の総括の部隊1つ(戦闘詳報の部隊と同じ形に、出た戦闘の数を足したもの) */
export interface SummaryUnit {
  id: string;
  side: string;
  name: string;
  toeName: string;
  kind: "land" | "sea" | "air";
  start: number;
  end: number;
  fate: "active" | "destroyed";
  dealt: number;
  kills: number;
  battles: number;
}

export interface CampaignView {
  /** 終わったときだけ:戦闘に出た敵味方の全部隊の損耗・戦果と、陣営・部門ごとの MVP(敵に失わせた戦力がいちばん大きい部隊) */
  summary?: { units: SummaryUnit[]; mvp: { side: string; kind: "land" | "sea" | "air"; unitId: string }[] };
  stage: number;
  stages: number;
  date: string;
  /** この段階の天候(戦役の天候の予定があるときだけ)と、航空機が飛べるか */
  weather?: { name: string; flyable: boolean };
  /** 今の季節の名前(季節の予定のある戦役だけ) */
  season?: string;
  /** 陸の地域ごとの、今の段階の戦闘正面幅と地形の傾向(季節の置き換えの後。戦役地図に出す。ユーザー判断 2026-12) */
  regions: Record<string, { frontage: number; biome: string; biomeName: string }>;
  formations: FormationView[];
  /** 陣営ごとの補給の届く地域 */
  supplied: Record<string, string[]>;
  /** 陣営ごとの勝利点(今の地域の持ち主での見込み)と損耗率 */
  score: Record<string, { points: number; lossRatio: number }>;
  /** 人間の陣営に、これから着く増援(段階・日付・着く地域の予定。via は通る海域、delayed は海域を押さえられて遅れている) */
  reinforcements: { id: string; name: string; stage: number; date: string; region: string; via?: string; delayed?: boolean }[];
  wings: WingView[];
  /** 自陣営の潜水艦の群れ(隻数・働いているか・命令・届く海域) */
  subs: { id: string; name: string; base: string; boats: number; active: boolean; order?: SubOrder; reach: string[] }[];
  /** 人間の陣営の航空の命令を確定する番か(航空隊があり、師団・旅団の命令を確定して、まだ航空の命令を確定していない) */
  airPending: boolean;
  /** 確定した命令での段階の割り出し(相手の動きと、起きる戦闘・無血の奪取) */
  plan: { positions: Record<string, string>; air: Record<string, CampaignAirOrder[]>; battles: BattleView[]; captures: StagePlan["captures"] } | null;
}

/** 陸の地域ごとの戦闘正面幅と地形の傾向(海域は除く) */
function regionInfo(def: CampaignDef, env: CampaignEnv, stage: number): CampaignView["regions"] {
  const out: CampaignView["regions"] = {};
  for (const [id, r] of Object.entries(def.regions)) {
    if (r.sea) continue;
    const biome = regionBiome(def, id, stage);
    out[id] = { frontage: regionFrontage(def, id, stage), biome, biomeName: env.biomes[biome]?.name ?? biome };
  }
  return out;
}

/** 画面に出す様子(今は作戦の層の霧はなく、相手の師団・旅団も見える) */
export function campaignView(def: CampaignDef, env: CampaignEnv, snap: CampaignSnapshot): CampaignView {
  const toes = campaignToes(def, env);
  const { state } = snap;
  const supplied = Object.fromEntries(def.sides.map((s) => [s.id, [...suppliedRegions(def, state, s.id)].sort()]));
  const unitsOf = (f: string) => Object.entries(state.units).filter(([, u]) => u.formation === f);
  const weapons = campaignWeapons(def, env);
  const power = (f: string) => unitsOf(f).reduce((t, [, u]) => t + unitPower(env, toes, u, weapons), 0);
  /** 艦隊の火力(艦でなければ undefined) */
  const firepower = (f: string) => {
    let sum = 0;
    let any = false;
    for (const [, u] of unitsOf(f)) {
      const fp = toes[u.toe] ? shipFirepower(env, weapons, toes[u.toe]!) : undefined;
      if (fp === undefined) continue;
      any = true;
      sum += fp * u.strength;
    }
    return any ? Math.round(sum / 1000) : undefined;
  };
  const formations = def.formations
    .filter((f) => state.formations[f.id])
    .map((f): FormationView => {
      const region = state.formations[f.id]!.region;
      return {
        id: f.id,
        name: f.name,
        side: f.side,
        region,
        naval: !!def.regions[region]?.sea,
        ...(def.regions[region]?.sea && inPort(def, state, f.side, region) ? { inPort: true } : {}),
        power: Math.round(power(f.id)),
        ...(firepower(f.id) !== undefined ? { firepower: firepower(f.id)! } : {}),
        supplied: supplied[f.side]!.includes(region),
        ...(f.side === snap.side && railMoves(def, state, f.side, region).length > 0 ? { rail: railMoves(def, state, f.side, region) } : {}),
        ...(f.withdraw && f.side === snap.side ? { withdraw: { stage: f.withdraw.stage, date: stageDate(def, f.withdraw.stage), from: f.withdraw.from } } : {}),
        units: unitsOf(f.id).map(([id, u]) => ({ id, toe: u.toe, toeName: toes[u.toe]?.name ?? u.toe, strength: u.strength, morale: u.morale, ammo: u.ammo, fuel: u.fuel, training: u.training, xp: u.xp })),
      };
    });
  const ratio = (s: string) => (state.forceTotals[s] ? Math.max(0, state.lost[s] ?? 0) / state.forceTotals[s]! : 0);
  const score = Object.fromEntries(
    def.sides.map((s) => [
      s.id,
      { points: (def.victory[s.id]?.conditions ?? []).reduce((t, c) => t + (c.type === "region" && state.control[c.region] === s.id ? c.points : 0), 0), lossRatio: ratio(s.id) },
    ]),
  );
  const plan = snapshotPlan(def, snap, env);
  const playable = new Set(playableBattles(def, snap, env).map((b) => b.id));
  const view: CampaignView = {
    ...(state.result ? { summary: campaignSummary(def, env, state) } : {}),
    stage: state.stage,
    stages: def.calendar.stages,
    date: stageDate(def, Math.min(state.stage, def.calendar.stages)),
    ...(stageSeason(def, state.stage) ? { season: stageSeason(def, state.stage)!.name } : {}),
    regions: regionInfo(def, env, Math.min(state.stage, def.calendar.stages)),
    ...(stageWeather(def, state.stage)
      ? { weather: { name: env.packs.rules[campaignRulesId(def, env)]?.weather.types[stageWeather(def, state.stage)!]?.name ?? stageWeather(def, state.stage)!, flyable: stageFlyable(def, state.stage, env) } }
      : {}),
    formations,
    supplied,
    score,
    wings: Object.entries(state.wings ?? {})
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([id, w]): WingView => {
        const d = wingDef(def, id)!;
        return {
          id,
          name: d.name,
          side: w.side,
          base: w.base,
          rangeKm: d.rangeKm,
          fighters: w.fighters,
          strike: w.strike,
          maxFighters: d.fighters,
          maxStrike: d.strike,
          fighterQuality: d.fighterQuality ?? 1,
          supplied: supplied[w.side]!.includes(w.base),
          reach: Object.keys(def.regions).filter((r) => distanceKm(def, w.base, r) <= d.rangeKm + 1e-9).sort(),
        };
      }),
    subs: Object.entries(state.subs ?? {})
      .filter(([, g]) => g.side === snap.side)
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([id, g]) => ({
        id,
        name: def.submarines.find((x) => x.id === id)?.name ?? id,
        base: g.base,
        boats: g.boats,
        active: subActive(state, g),
        ...(g.order ? { order: g.order } : {}),
        reach: subReachRegions(def, id),
      })),
    airPending: !!snap.orders && !snap.air && hasWings(snap) && !state.result,
    reinforcements: def.formations
      .filter((f) => f.side === snap.side && !state.formations[f.id] && (((f.arriveStage ?? 1) > state.stage && (f.arriveStage ?? 1) <= def.calendar.stages) || state.delayed?.includes(f.id)))
      .map((f) => {
        const delayed = !!state.delayed?.includes(f.id);
        const stage = delayed ? state.stage + 1 : f.arriveStage!;
        return { id: f.id, name: f.name, stage, date: stageDate(def, stage), region: f.region, ...(f.via ? { via: f.via } : {}), ...(delayed ? { delayed } : {}) };
      }),
    plan: plan && {
      positions: plan.positions,
      // 相手の航空の命令は、自陣営の航空の命令を確定するまで見せない
      air: Object.fromEntries(Object.entries(plan.air ?? {}).filter(([side]) => side === snap.side || !!snap.air || !hasWings(snap))),
      captures: plan.captures,
      battles: plan.battles.map((b) => ({
        id: b.id,
        region: b.region,
        mission: b.mission,
        attacker: b.attacker,
        playable: playable.has(b.id),
        ...(b.airRaid ? { airRaid: true } : {}),
        ...(b.mission !== "naval" ? { frontage: battleLineup(def, state, b, snap.side, env).frontage } : {}),
        ...(b.mission !== "naval" && (b.sides[snap.side]?.units.length ?? 0) > 0
          ? {
              lineup: (() => {
                const l = battleLineup(def, state, b, snap.side, env);
                return b.sides[snap.side]!.units.map((id) => {
                  const u = state.units[id]!;
                  return {
                    id,
                    formation: u.formation,
                    toeName: toes[u.toe]?.name ?? u.toe,
                    strength: u.strength,
                    echelon: (l.first.includes(id) ? "first" : l.out.includes(id) ? "none" : "second") as Echelon,
                    chosen: state.echelons?.[id] !== undefined,
                  };
                });
              })(),
            }
          : {}),
        air: Object.fromEntries(Object.entries(b.air ?? {}).filter(([side]) => side === snap.side || !!snap.air || !hasWings(snap))),
        sides: Object.fromEntries(
          Object.entries(b.sides).map(([s, x]) => {
            const fps = x.formations.map(firepower).filter((v): v is number => v !== undefined);
            return [s, { formations: x.formations, units: x.units.length, power: Math.round(x.formations.reduce((t, f) => t + power(f), 0)), ...(fps.length ? { firepower: fps.reduce((t, v) => t + v, 0) } : {}) }];
          }),
        ),
      })),
    },
  };
  return state.result ? view : fogView(def, env, snap, view);
}

/**
 * 戦役地図の霧(docs は CLAUDE.md の現状):人間の陣営に、見える地域の外の敵を古い情報で、敵の戦力を幅で、ときどき誤って見せる。
 * 確定した段階の割り出しでは、敵の動き先は見える地域(自軍の動いた先から見えるもの)と戦闘に出るものだけ。終わった後は全部明かす
 */
function fogView(def: CampaignDef, env: CampaignEnv, snap: CampaignSnapshot, view: CampaignView): CampaignView {
  if (!def.rules.intel.enabled) return view;
  const { state, side } = snap;
  const formations = fogFormations(def, state, side, env, view.formations);
  if (!view.plan) return { ...view, formations };
  const seen = visibleRegions(def, state, side, env, view.plan.positions);
  const fighting = new Set(view.plan.battles.flatMap((b) => Object.values(b.sides).flatMap((x) => x.formations)));
  return {
    ...view,
    formations,
    plan: {
      ...view.plan,
      positions: Object.fromEntries(Object.entries(view.plan.positions).filter(([f, r]) => state.formations[f]?.side === side || fighting.has(f) || seen.has(r))),
      battles: fogBattles(side, view.plan.battles, formations),
    },
  };
}

/** 戦役の総括:戦闘に出た全部隊(敵味方・陸海空)の、初めて出たときと今の戦力・戦果と、陣営・部門ごとの MVP */
export function campaignSummary(def: CampaignDef, env: CampaignEnv, state: CampaignState): NonNullable<CampaignView["summary"]> {
  const toes = campaignToes(def, env);
  const formationName = new Map(def.formations.map((f) => [f.id, f.name]));
  const units: SummaryUnit[] = Object.entries(state.record ?? {}).map(([id, r]) => {
    if (r.kind === "air" && !r.toe) {
      const w = state.wings?.[id];
      const alive = !!w && w.fighters + w.strike > 0;
      return { id, side: r.side, name: wingDef(def, id)?.name ?? id, toeName: "航空隊", kind: "air", start: r.start, end: alive ? 1 : 0, fate: alive ? "active" : "destroyed", dealt: Math.round(r.dealt * 10) / 10, kills: r.kills, battles: r.battles };
    }
    const u = state.units[id];
    const fname = r.formation ? (formationName.get(r.formation) ?? r.formation) : "";
    const tname = toes[r.toe ?? u?.toe ?? ""]?.name ?? r.toe ?? id;
    return {
      id,
      side: r.side,
      name: fname ? `${fname}・${tname}` : tname,
      toeName: tname,
      kind: r.kind,
      start: r.start,
      end: u ? u.strength : 0,
      fate: u && u.strength > 0 ? "active" : "destroyed",
      dealt: Math.round(r.dealt * 10) / 10,
      kills: r.kills,
      battles: r.battles,
    };
  });
  units.sort((a, b) => (a.side < b.side ? -1 : a.side > b.side ? 1 : b.dealt - a.dealt || (a.id < b.id ? -1 : 1)));
  const mvp: NonNullable<CampaignView["summary"]>["mvp"] = [];
  for (const side of def.sides.map((s) => s.id))
    for (const kind of ["land", "sea", "air"] as const) {
      const best = units.filter((u) => u.side === side && u.kind === kind && u.dealt > 0).sort((a, b) => b.dealt - a.dealt || b.kills - a.kills || (a.id < b.id ? -1 : 1))[0];
      if (best) mvp.push({ side, kind, unitId: best.id });
    }
  return { units, mvp };
}
