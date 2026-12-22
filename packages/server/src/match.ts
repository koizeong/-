import { gameVersion } from "./version.js";
import { aiConfigFor, decide, type AiConfig } from "@brigade/ai";
import { DebriefTracker } from "./debrief.js";
import { withAirPrelude } from "./air-prelude.js";
import type { AirPreludeOutcome, AirPreludeStart, AttachmentInfo, CustomStart, DevelopmentInfo, GameRecord, TaskOrg, ModifiersByUnit, MovePreview, ScenarioDetail, ScenarioInfo, ScenarioSummary, TurnOutcome, UnitSymbols } from "@brigade/protocol";
import {
  aircraftOf,
  fireObservationRules,
  sideCommands,
  unitCommand,
  cycleMinutes,
  inRange,
  sortiesPerAircraftPerDay,
  loadoutToeId,
  toeOrdnanceKind,
  nightCapable,
  diveCapable,
  hasDiveBrakes,
  airMissiles,
  hasAntiRadiation,
  missionAvailable,
  airSectorGrid,
  autoCompose,
  activeComms,
  buildScenario,
  presetScenario,
  customizeScenario,
  customizeScenarioSides,
  customizableUnits,
  findBridges,
  stateContext,
  isGameOver,
  isNightTurn,
  previewMove,
  replayForSide,
  resolveTurn,
  toeDirectMaxRange,
  toeIndirectMaxRange,
  antiAirReachOf,
  toeIndirectAmmoPerMin,
  toeShellCapacityT,
  trainsFactors,
  unitModifiers,
  viewForSide,
  zoneWarnings,
  type GameState,
  type Unit,
  type HqCommand,
  type LoadedScenario,
  type SimContext,
  type PackSet,
  type SideCustomization,
  type ParseResult,
  type RejectedHqCommand,
  type RejectedOrder,
  type SideView,
  type SideVictory,
  type UnitOrder,
  type SeaOrder,
  ownVictory,
  publicVictory,
  seededCommanders,
  seaOrderSide,
  organizeTaskForces,
  firstMismatch,
  stateChecksum,
  stanceRequirementError,
  ambushTeamCapable,
  airAssaultCapable,
  ambushCoverTerrains,
  ambushStanceId,
} from "@brigade/sim-core";

/**
 * 人間1人 対 AI の戦闘。サーバー権威:人間の命令とAIの命令を集めて sim-core で同時に解決し、
 * 人間には自陣営のビューと再生データだけを返す。WebSocket から切り離した純粋なクラス。
 */
export class Match {
  private state: GameState;
  /** 戦闘詳報の材料(勝敗がついたら全部隊を明かす) */
  private debrief!: DebriefTracker;
  readonly aiSides: string[];
  /** 解決したターンごとの人間の命令(セーブデータ) */
  private readonly turns: GameRecord["turns"] = [];
  /** 解決したターンごとの状態のチェックサム(記録に残し、続きからで照らし合わせる) */
  private readonly checksums: string[] = [];

  private readonly how: StartOptions;
  private readonly ai: AiConfig;

  constructor(
    private readonly scenario: LoadedScenario,
    readonly humanSide: string,
    private readonly seed: number,
    ai: AiConfig | undefined = undefined,
    /** 始め方(編成の選択・装備編成・AIの陣営のおまかせ編成・AI の難易度)。scenario はすでにそれを当てたもの。記録に残す */
    how: StartOptions = {},
  ) {
    this.how = how;
    // AI の性格:渡されたものか、始め方の難易度から
    this.ai = ai ?? aiConfigFor(how.aiLevel);
    const sides = scenario.def.sides.map((s) => s.id);
    if (!sides.includes(humanSide)) throw new Error(`陣営 "${humanSide}" はこの作戦にありません`);
    this.aiSides = sides.filter((s) => s !== humanSide);
    this.state = scenario.start(seed);
    // 出撃前の任務部隊の編成(作戦命令)
    if (how.taskOrg) {
      const errors = organizeTaskForces(this.state, humanSide, how.taskOrg, scenario.ctx);
      if (errors.length) throw new Error(`任務部隊の編成:${errors.join(" / ")}`);
    }
    this.debrief = new DebriefTracker(this.state);
  }

  get turn(): number {
    return this.state.turn;
  }

  get over(): boolean {
    return isGameOver(this.state, this.scenario.ctx);
  }

  /** 戦闘の記録(セーブデータ) */
  record(): GameRecord {
    return {
      version: 1,
      scenarioId: this.scenario.def.id,
      side: this.humanSide,
      seed: this.seed,
      scenarioHash: this.scenario.hash,
      turns: structuredClone(this.turns),
      checksums: [...this.checksums],
      ...(gameVersion() ? { build: gameVersion()! } : {}),
      ...(this.how.preset ? { preset: this.how.preset } : {}),
      ...(this.how.custom ? { custom: structuredClone(this.how.custom) } : {}),
      ...(this.how.aiAuto ? { aiAuto: this.how.aiAuto } : {}),
      ...(this.how.taskOrg ? { taskOrg: structuredClone(this.how.taskOrg) } : {}),
      ...(this.how.aiLevel && this.how.aiLevel !== "normal" ? { aiLevel: this.how.aiLevel } : {}),
      ...(this.how.comms ? { comms: true } : {}),
      ...(this.how.airPrelude ? { airPrelude: structuredClone(this.how.airPrelude) } : {}),
    };
  }

  /**
   * 記録から戦闘を作り直す(続きから)。記録の命令でターンを解決し直すので、データが同じなら保存したときと同じ状態になる。
   * 最後に解決したターンの結果も返す。装備編成の記録なら、scenario は記録の差し替えで読み込んだもの(startScenario)を渡す
   */
  static resume(scenario: LoadedScenario, record: GameRecord, ai?: AiConfig): { match: Match; last: TurnOutcome | null; sameData: boolean; diverged: number | null; sameProgram: boolean | null } {
    if (record.scenarioId !== scenario.def.id) throw new Error(`記録の作戦(${record.scenarioId})が違います`);
    const match = new Match(scenario, record.side, record.seed, ai, startOptionsOf(record));
    let last: TurnOutcome | null = null;
    for (const t of record.turns) {
      if (match.over) break;
      last = match.submit(match.turn, t.orders, t.hqCommands, t.seaOrders ?? []);
    }
    // 状態のチェックサムを照らし合わせる:データ・プログラムが変わったか、記録が書き換えられていれば食い違う
    // 版のチェックサム:記録を作ったプログラムと今のプログラムが同じか(記録か今の版が分からなければ null)
    const now = gameVersion();
    const sameProgram = record.build && now ? record.build.program === now.program : null;
    return { match, last, sameData: record.scenarioHash === scenario.hash, diverged: firstMismatch(record.checksums, match.checksums), sameProgram };
  }

  view(): SideView {
    return viewForSide(this.state, this.humanSide, this.scenario.ctx);
  }

  /** 霧のかかっていない今の状態(サーバーの中だけで使う。戦役で、戦闘の結果を持ち越すのに) */
  fullState(): GameState {
    return this.state;
  }

  /**
   * 移動の命令の下書きから経路を見積もる(人間の陣営の部隊だけ)。阻止圏は、人間の陣営が知っている敵だけから示す(霧)
   */
  preview(unitId: string, waypoints: readonly { x: number; y: number }[], moveMode?: "march" | "combat"): MovePreview | null {
    return sidePreview(this.scenario, this.state, this.humanSide, unitId, waypoints, moveMode);
  }

  /** 人間の陣営の部隊にいま効いている補正(自軍のことなので霧はかからない) */
  modifiers(): ModifiersByUnit {
    return sideModifiers(this.scenario, this.state, this.humanSide);
  }

  /** 両陣営に公開してよい静的な情報 */
  info(): ScenarioInfo {
    return sideInfo(this.scenario, this.state, this.humanSide);
  }
  /**
   * 人間の命令を受け取り、AIの命令と合わせて1ターンを解決する。
   * 人間が出せるのは自陣営の部隊への命令と、自陣営の司令部コマンドだけ(ほかは弾く)。
   */
  submit(turn: number, orders: readonly UnitOrder[], hqCommands: readonly HqCommand[], seaOrders: readonly SeaOrder[] = []): TurnOutcome {
    if (this.over) throw new Error("戦闘は終わっています");
    if (turn !== this.state.turn) throw new Error(`今は ${this.state.turn} ターン目です(${turn} ターン目の命令は受け付けません)`);
    this.turns.push({
      orders: structuredClone([...orders]),
      hqCommands: structuredClone([...hqCommands]),
      ...(seaOrders.length ? { seaOrders: structuredClone([...seaOrders]) } : {}),
    });

    const own = new Set(this.state.units.filter((u) => u.side === this.humanSide).map((u) => u.id));
    const forbiddenOrders: RejectedOrder[] = [];
    const humanOrders = orders.filter((o) => {
      if (own.has(o.unitId)) return true;
      forbiddenOrders.push({
        unitId: o.unitId,
        reason: "自陣営の部隊ではありません",
      });
      return false;
    });
    const forbiddenHq: RejectedHqCommand[] = [];
    const humanHq = hqCommands.filter((c) => {
      if (c.side === this.humanSide) return true;
      forbiddenHq.push({
        command: c,
        reason: "自陣営の司令部コマンドではありません",
      });
      return false;
    });

    // 海戦の戦隊の命令も、自陣営の戦隊にだけ
    const humanSea = seaOrders.filter((o) => seaOrderSide(this.state, o.squadron) === this.humanSide);
    const started = Date.now();
    const aiDecisions = this.aiSides.map((side) => decide(viewForSide(this.state, side), this.scenario.ctx, this.ai, this.seed));
    const r = resolveTurn(
      this.state,
      [...humanOrders, ...aiDecisions.flatMap((d) => d.orders)],
      this.scenario.ctx,
      [...humanHq, ...aiDecisions.flatMap((d) => d.hqCommands)],
      [...humanSea, ...aiDecisions.flatMap((d) => d.seaOrders ?? [])],
    );
    this.state = r.state;
    this.checksums.push(stateChecksum(this.state));
    this.debrief.observe(r);
    const took = Date.now() - started;
    if (took >= 3000) console.log(`[遅い] ${this.scenario.def.id} のターン ${turn} の解決に ${(took / 1000).toFixed(1)} 秒かかりました(その間ほかの返事は止まります)`);
    // 人間に返すのは、人間の命令・司令部コマンドへの結果だけ(AIの命令の結果は見せない)
    return {
      turn,
      replay: replayForSide(r, this.humanSide),
      rejectedOrders: [...forbiddenOrders, ...r.rejectedOrders.filter((x) => own.has(x.unitId))],
      rejectedHqCommands: [...forbiddenHq, ...r.rejectedHqCommands.filter((x) => x.command.side === this.humanSide)],
      result: r.result,
      ...(r.result ? { debrief: this.debrief.build(this.scenario, this.state) } : {}),
    };
  }
}

/** ある陣営の補正(自軍のことなので霧はかからない) */
export function sideModifiers(scenario: LoadedScenario, state: GameState, side: string): ModifiersByUnit {
  return Object.fromEntries(state.units.filter((u) => u.side === side).map((u) => [u.id, unitModifiers(u, scenario.ctx)]));
}

/**
 * 移動の命令の下書きから経路を見積もる(その陣営の部隊だけ)。阻止圏は、その陣営が知っている敵だけから示す(霧)
 */
export function sidePreview(
  scenario: LoadedScenario,
  state: GameState,
  side: string,
  unitId: string,
  waypoints: readonly { x: number; y: number }[],
  moveMode?: "march" | "combat",
): MovePreview | null {
  const u = state.units.find((x) => x.id === unitId && x.side === side && x.strength > 0);
  if (!u) return null;
  // 壊れた橋は通れない(実際の解決と同じ道路網で見積もる)
  const ctx = stateContext(scenario.ctx, state);
  const p = previewMove(u, { waypoints, ...(moveMode ? { moveMode } : {}) }, state.turn, ctx);
  return {
    ...p,
    zones: zoneWarnings(p, viewForSide(state, side).contacts, ctx),
  };
}

/** 戦闘の静的な情報(ある陣営から見たもの。射程などはその陣営の部隊だけ) */
export function sideInfo(scenario: LoadedScenario, state: GameState, side: string): ScenarioInfo {
  const { def, ctx } = scenario;
  const rules = ctx.rules;
  const air = ctx.scenario.air[side];
  const artilleryRanges: Record<string, number> = {};
  const directRanges: Record<string, number> = {};
  const antiAirRanges: Record<string, number> = {};
  const shells: NonNullable<ScenarioInfo["shells"]> = {};
  // 盤上の部隊に加えて、後から来る増援と、マップの外で待つ空挺部隊も(降りた・着いた後に砲撃の要請や射程の表示に使う)
  const toeOf = new Map<string, string>();
  for (const r of [...ctx.scenario.reinforcements, ...ctx.scenario.airborne]) if (r.side === side) toeOf.set(r.id, r.toe);
  for (const u of state.units) if (u.side === side) toeOf.set(u.id, u.toe);
  for (const [id, toe] of toeOf) {
    const u = { id, toe };
    const r = toeIndirectMaxRange(ctx.toes.toes[u.toe]!, ctx.weapons);
    if (r > 0) artilleryRanges[u.id] = r;
    const dr = toeDirectMaxRange(ctx.toes.toes[u.toe]!, ctx.weapons);
    if (dr > 0) directRanges[u.id] = dr;
    // 防空の半径(高射砲・機関砲を持つ部隊だけ。歩兵の機関銃は数えない。ルールパックの antiAir がなければ出さない)
    if (rules.antiAir) {
      const ar = antiAirReachOf(u, ctx, rules.airOps?.flight.flakRadiusM ?? rules.air.flak.radiusM, 0.1);
      if (ar > 0) antiAirRanges[u.id] = ar;
    }
    // 砲弾の目安(部隊の欄・司令部の欄に「1門あたり何発・あと何時間撃てるか・1日に戻る量」を出す)
    const sh = rules.supply.shells;
    const t = ctx.toes.toes[u.toe]!;
    const cap = toeShellCapacityT(t, ctx.weapons, sh);
    if (sh && cap > 0) {
      let guns = 0;
      let rounds = 0;
      for (const e of t.elements) for (const ref of e.weapons) {
        const w = ctx.weapons.weapons[ref.weapon];
        if (!w?.indirect || w.ammoPerMin <= 0) continue;
        guns += e.count * ref.count;
        rounds += e.count * ref.count * (w.basicLoadRounds ?? sh.basicLoadRounds);
      }
      // 撃つ速さは砲撃の計算と同じ(supply.shells.fireRateMultiplier)。観測の試射・姿勢の倍率は入れない目安
      const perHour = (toeIndirectAmmoPerMin(t, ctx.weapons, 0) * (sh.fireRateMultiplier ?? 1) * 60) / cap;
      const full = rules.supply.resupply?.indirectHoursToFull;
      const rate = trainsFactors(t.trains, ctx).rate;
      shells[u.id] = {
        guns,
        roundsPerGun: guns > 0 ? rounds / guns : 0,
        sharePerHour: perHour,
        ...(full !== undefined ? { refillPerDay: Math.min(1, (24 * rate) / full) } : {}),
      };
    }
  }
  return {
    id: def.id,
    name: def.name,
    ...(def.description !== undefined ? { description: def.description } : {}),
    mySide: side,
    sides: def.sides,
    ...(def.historicalOutcome ? { historicalOutcome: def.historicalOutcome } : {}),
    map: def.map,
    roads: def.roads,
    objectives: ctx.scenario.objectives,
    victory: Object.fromEntries(Object.entries(ctx.scenario.victory).map(([s, v]) => [s, hideEnemyUnits(s === side ? ownVictory(v, state.secrets?.[s]) : publicVictory(v), sideUnitIds(scenario, side))])),
    terrainNames: Object.fromEntries(Object.entries(rules.terrain).map(([id, t]) => [id, t.name])),
    stances: Object.entries(rules.stances).map(([id, s]) => ({
      id,
      name: s.name,
      lastStand: s.lastStand,
      immobile: s.immobile,
      ...(s.effectTurns !== undefined ? { effectTurns: s.effectTurns } : {}),
      ...(s.branches ? { branches: s.branches } : {}),
      shape: s.shape,
      frontageMultiplier: s.frontageMultiplier,
      ...(s.notes ? { notes: s.notes } : {}),
      ...(s.releaseImmediate ? { releaseImmediate: true } : {}),
      // 条件のある姿勢(浸透):取れる自陣営の部隊だけ
      ...(s.requires
        ? { units: [...def.units, ...def.rules.reinforcements, ...def.rules.airborne].filter((u) => u.side === side && (!s.branches || s.branches.includes(ctx.toes.toes[u.toe]?.branch ?? "")) && !stanceRequirementError(u, id, ctx)).map((u) => u.id) }
        : {}),
      ...(s.whenEncircled
        ? {
            whenEncircled: {
              ...(s.whenEncircled.shape ? { shape: s.whenEncircled.shape } : {}),
              ...(s.whenEncircled.frontageMultiplier !== undefined ? { frontageMultiplier: s.whenEncircled.frontageMultiplier } : {}),
            },
          }
        : {}),
    })),
    defaultStance: rules.defaultStance,
    branchNames: Object.fromEntries(Object.entries(ctx.branches.branches).map(([id, b]) => [id, b.name])),
    toeNames: Object.fromEntries(Object.entries(ctx.toes.toes).map(([id, t]) => [id, t.name])),
    ...(navalInfo(ctx, [...def.units, ...def.rules.reinforcements].map((u) => u.toe)) ? { fleet: navalInfo(ctx, [...def.units, ...def.rules.reinforcements].map((u) => u.toe))! } : {}),
    attachments: attachmentsOf(ctx, toeOf.values()),
    commanders: commanderInfo(seededCommanders(ctx, state.commanderSeed), side),
    unitNames: Object.fromEntries(
      [...def.units, ...def.rules.reinforcements, ...def.rules.airborne].filter((u) => u.side === side && u.name).map((u) => [u.id, u.name!]),
    ),
    ...(def.commands.some((c) => c.side === side)
      ? {
          commands: sideCommands(def, side).map((c) => ({ id: c.id, name: c.name })),
          unitCommands: Object.fromEntries([...toeOf.keys()].map((id) => [id, unitCommand(def, id, side)])),
        }
      : {}),
    formations: Object.fromEntries(
      Object.entries(def.formations)
        .filter(([, f]) => f.side === side)
        .map(([id, f]) => [id, { name: f.name, ...(f.parent !== undefined ? { parent: f.parent } : {}), units: f.units }]),
    ),
    symbols: unitSymbols(ctx),
    darkTurns: ctx.scenario.darkTurns,
    escape: { routes: ctx.scenario.escapeRoutes.filter((e) => e.side === side).map(({ x, y, fromTurn, edge, depthM }) => ({ x, y, fromTurn, ...(edge ? { edge } : {}), ...(depthM !== undefined ? { depthM } : {}) })), radiusM: rules.escape.radiusM, enemyClearM: rules.escape.enemyClearM },
    ...(ctx.scenario.squalls.length ? { squalls: ctx.scenario.squalls } : {}),
    ...(rules.naval?.smoke ? { smokeRadiusM: rules.naval.smoke.radiusM } : {}),
    fogDensity: ctx.fogDensity ?? rules.fog.default,
    fogDensityName: rules.fog.levels[ctx.fogDensity ?? rules.fog.default]?.name ?? ctx.fogDensity ?? rules.fog.default,
    commandPoints: ctx.scenario.commandPoints[side] ?? null,
    ...(ctx.scenario.supportPointsStart?.[side] ? { supportPointsStart: ctx.scenario.supportPointsStart[side] } : {}),
    maxTurns: ctx.scenario.maxTurns,
    night: ctx.scenario.night,
    turnSeconds: ctx.turnSeconds,
    startHour: def.time.startHour ?? 0,
    ...(def.time.startDate ? { startDate: def.time.startDate } : {}),
    weatherNames: Object.fromEntries(Object.entries(rules.weather.types).map(([id, w]) => [id, w.name])),
    noFlyWeather: Object.entries(rules.weather.types).filter(([, w]) => !w.airAllowed).map(([id]) => id),
    air: {
      strike: !!air?.strike,
      airlift: !!air?.airlift,
      fighters: !!air?.fighters,
    },
    airSectors: airSectorGrid(ctx),
    airForces: ctx.scenario.airForces
      .filter((f) => f.side === side)
      .map((f) => ({
        id: f.id,
        name: f.name,
        ...(f.requestsPerDay !== undefined ? { requestsPerDay: f.requestsPerDay } : {}),
        bases: f.bases.map((b) => ({ id: b.id, name: b.name, distanceM: b.distanceM })),
        squadrons: f.squadrons.map((q) => {
          const c = cycleMinutes(f, q.id, ctx);
          const per = sortiesPerAircraftPerDay(f, q.id, ctx);
          return {
            id: q.id,
            name: q.name,
            toeName: ctx.toes.toes[q.toe]?.name ?? q.toe,
            role: ctx.toes.toes[q.toe]?.air?.role ?? "",
            base: q.base,
            inRange: inRange(f, q.id, ctx),
            transitMinutes: Math.round(c.transit),
            stationMinutes: Math.round(c.station),
            ...(Number.isFinite(per) ? { sortiesPerDay: Math.round(per * 10) / 10 } : {}),
          };
        }),
      })),
    airOpsRules: rules.airOps ? { preplanLeadTurns: rules.airOps.requests.preplanLeadTurns, strikeRadiusM: rules.airOps.flight.strikeRadiusM, leadTurns: rules.airOps.forecast.leadTurns } : null,
    naval: ctx.scenario.naval[side] ? { rangeFromSeaM: ctx.scenario.naval[side]!.gunfire.rangeFromSeaM } : null,
    ranges: {
      indirectImpactRadiusM: rules.combat.indirectImpactRadiusM,
      strikeRadiusM: rules.air.strikeRadiusM,
      dropRadiusM: rules.air.dropRadiusM,
      zoneRadiusM: rules.breakthrough.zoneRadiusM,
      closeSupportRadiusM: rules.air.closeSupport.radiusM,
      airborneScatterM: rules.air.airborne.scatterM,
      airReconRadiusM: rules.air.recon.radiusM,
      patrolRangeM: rules.patrol.maxRangeM,
      patrolHalfAngleDeg: rules.patrol.halfAngleDeg,
      interdictionRadiusM: rules.air.interdiction.radiusM,
      encirclementEscapeM: rules.encirclement.escapeDistanceM,
    },
    frontage: {
      byToe: Object.fromEntries(Object.entries(ctx.toes.toes).map(([id, t]) => [id, t.frontageM])),
      reducedBelowStrength: rules.frontage.reducedBelowStrength,
      reducedMultiplier: rules.frontage.reducedMultiplier,
    },
    patrolsPerDay: rules.patrol.perDay,
    ...(rules.combat.ambush?.team && ambushCoverTerrains(rules).length
      ? {
          ambushTeam: {
            rangeM: rules.combat.ambush.team.rangeM,
            killZoneM: rules.stances[ambushStanceId(rules) ?? ""]?.holdFireBeyondM ?? 0,
            share: rules.combat.ambush.team.share,
            returnAfterMinutes: rules.combat.ambush.team.returnAfterMinutes,
            leashM: rules.combat.ambush.team.leashM,
            recallMergeM: rules.combat.ambush.team.recallMergeM,
            coverTerrains: ambushCoverTerrains(rules),
            units: [...def.units, ...def.rules.reinforcements, ...def.rules.airborne]
              .filter((u) => u.side === side && ambushTeamCapable(u.toe, u.branch ?? ctx.toes.toes[u.toe]?.branch ?? "", ctx))
              .map((u) => u.id),
          },
        }
      : {}),
    ...(() => {
      const ids = rules.airAssault
        ? [...def.units, ...def.rules.reinforcements, ...def.rules.airborne].filter((u) => u.side === side && airAssaultCapable(u.toe, ctx)).map((u) => u.id)
        : [];
      return rules.airAssault && ids.length ? { airAssault: { rangeM: rules.airAssault.rangeM, enemyNearM: rules.airAssault.enemyNearM, units: ids } } : {};
    })(),
    artilleryRanges,
    ...(Object.keys(antiAirRanges).length ? { antiAirRanges } : {}),
    ...(rules.supply.shells ? { shellsSeparate: true, shells } : {}),
    fireBlockedUnderFire: rules.combat.counterBattery?.blockWhenUnderFire ?? false,
    ...(rules.combat.observation && rules.combat.observedFireDelayMinutes !== undefined ? { fireSameTurn: true } : {}),
    ...(rules.combat.observation ? { fireObservation: fireObservationRules(side, ctx)! } : {}),
    ...(activeComms(ctx) ? { comms: { trial: activeComms(ctx)!.optIn } } : {}),
    ...(def.airPreludeOutcome ? { airPrelude: preludeForLand(def) } : {}),
    directRanges,
    shakenBelow: rules.morale.shakenBelow,
    bridges: findBridges(ctx).map((b) => ({
      id: b.id,
      x: b.pos.x,
      y: b.pos.y,
    })),
    bridgeRules: {
      workRangeM: rules.bridges.workRangeM,
      repairHours: rules.bridges.repairHours,
      repairClearM: rules.bridges.repairClearM,
      demolitionSuccess: rules.bridges.demolitionSuccess,
      ...(rules.bridges.engineerDemolitionSuccess !== undefined ? { engineerDemolitionSuccess: rules.bridges.engineerDemolitionSuccess } : {}),
      ...(rules.bridges.engineerRepairMultiplier !== undefined ? { engineerRepairMultiplier: rules.bridges.engineerRepairMultiplier } : {}),
    },
    ...(rules.engineering
      ? {
          engineering: {
            workRangeM: rules.engineering.workRangeM,
            minLengthM: rules.engineering.minLengthM,
            maxLengthM: rules.engineering.maxLengthM,
            laneRadiusM: rules.engineering.breach.laneRadiusM,
            ...(rules.engineering.bridging ? { bridgingMaxM: rules.engineering.bridging.maxLengthM, bridgingManHoursPer100m: rules.engineering.bridging.manHoursPer100m, bridgingStoresPer100mT: rules.engineering.bridging.storesPer100mT } : {}),
          },
        }
      : {}),
    airborne: ctx.scenario.airborne
      .filter((a) => a.side === side)
      .map((a) => ({
        id: a.id,
        toeName: ctx.toes.toes[a.toe]!.name,
        availableFromTurn: a.availableFromTurn,
      })),
    lastStand: {
      gaugePerOrder: rules.lastStand.gaugePerOrder,
      moraleRecoveryPenaltyPerPoint: rules.lastStand.moraleRecoveryPenaltyPerPoint,
      moraleRecoveryFloor: rules.lastStand.moraleRecoveryFloor,
      decayPerTurn: rules.lastStand.decayPerTurn,
    },
  };
}

/** 戦闘の始め方(編成の選択・装備編成・AIの陣営のおまかせ編成の方針) */
export interface StartOptions {
  preset?: string;
  custom?: CustomStart;
  aiAuto?: string;
  /** 出撃前の任務部隊の編成(人間の陣営) */
  taskOrg?: TaskOrg;
  /** AI の難易度(easy・normal・hard。省略は標準) */
  aiLevel?: string;
  /** 連絡の決まり(試し)を入れる:ルールパックの試しの comms(optIn)を効かせる(docs/research/command-comms.md) */
  comms?: boolean;
  /** 前段の航空戦(BVR4):AI 同士で解く種か、遊んだ前段の記録(air-prelude.ts) */
  airPrelude?: AirPreludeStart;
}

/** 記録から始め方を取り出す */
export function startOptionsOf(r: { preset?: string; custom?: CustomStart; aiAuto?: string; taskOrg?: TaskOrg; aiLevel?: string; comms?: boolean; airPrelude?: AirPreludeStart }): StartOptions {
  return { ...(r.preset ? { preset: r.preset } : {}), ...(r.custom ? { custom: r.custom } : {}), ...(r.aiAuto ? { aiAuto: r.aiAuto } : {}), ...(r.taskOrg ? { taskOrg: r.taskOrg } : {}), ...(r.aiLevel && r.aiLevel !== "normal" ? { aiLevel: r.aiLevel } : {}), ...(r.comms ? { comms: true } : {}), ...(r.airPrelude ? { airPrelude: r.airPrelude } : {}) };
}

/**
 * 戦闘を始めるシナリオ。装備編成があれば、持ち込みと差し替えを入れて読み込み直す(サーバーが検証する。上限・兵科・参照)
 */
export function startScenario(
  original: LoadedScenario,
  packs: PackSet,
  side: string,
  how: StartOptions = {},
  find?: (id: string) => LoadedScenario | undefined,
): ParseResult<LoadedScenario> {
  let r = composeScenario(original, packs, side, how);
  // 前段の航空戦:解いた結果で航空司令部の機数を変えて読み込み直す
  if (r.ok && how.airPrelude) r = find ? withAirPrelude(r.value, packs, how.airPrelude, find) : { ok: false, errors: ["前段の航空戦を解けません"] };
  if (!r.ok || !how.comms) return r;
  // 連絡の決まり(試し):シナリオの rules.comms を立てて読み込み直す(ルールパックの試しの comms が効く)
  const { def } = r.value;
  return buildScenario({ ...def, rules: { ...def.rules, comms: true } }, packs);
}

function composeScenario(original: LoadedScenario, packs: PackSet, side: string, how: StartOptions): ParseResult<LoadedScenario> {
  const { custom, aiAuto, preset } = how;
  // 編成の選択(史実の編成など):部隊の編制表とパックを替えて読み込み直し、それを元にする
  let scenario = original;
  if (preset) {
    const p = presetScenario(original.def, preset);
    const b = p.ok ? buildScenario(p.value, packs) : p;
    if (!b.ok) return b;
    scenario = b.value;
  }
  if (aiAuto) {
    // AIの陣営(差し替えてよい陣営のうち人間でないもの)をおまかせ編成にする。同じデータ・同じ方針なら同じ編成になる
    const { def, ctx } = scenario;
    const dev = ctx.rules.development;
    if (!dev?.autoStyles[aiAuto]) return { ok: false, errors: [`おまかせ編成の方針 "${aiAuto}" がありません`] };
    const perSide: Record<string, SideCustomization> = {};
    if (custom) perSide[side] = { bundle: custom.bundle, subs: custom.substitutions, attachments: custom.attachments ?? [] };
    const toeOf = new Map([...def.units.map((u) => [u.id, u.toe] as const), ...def.rules.reinforcements.map((r) => [r.id, r.toe] as const)]);
    for (const s of Object.keys(def.customization)) {
      if (s === side) continue;
      const units = customizableUnits(def, s).map((id) => ({ id, toe: toeOf.get(id)! }));
      const a = autoCompose(dev, ctx.weapons, ctx.toes, ctx.branches, units, def.customization[s]!.budgetMultiplier, aiAuto)!;
      perSide[s] = { bundle: a.bundle, subs: a.substitutions };
    }
    const r = customizeScenarioSides(def, packs, perSide);
    return r.ok ? { ok: true, value: r.value.scenario } : r;
  }
  if (!custom) return { ok: true, value: scenario };
  const r = customizeScenario(scenario.def, packs, side, custom.bundle, custom.substitutions, custom.attachments ?? []);
  return r.ok ? { ok: true, value: r.value.scenario } : r;
}

/** 前段の航空戦の結果を、この作戦の陣営に読み替える(航空戦の陣営 → この作戦の陣営) */
function preludeForLand(def: LoadedScenario["def"]): AirPreludeOutcome {
  const o = def.airPreludeOutcome!;
  const back = new Map(Object.entries(def.airPrelude?.sides ?? {}).map(([land, air]) => [air, land]));
  return {
    mode: o.mode,
    winner: o.winner === null ? null : (back.get(o.winner) ?? o.winner),
    level: o.level,
    sides: Object.fromEntries(Object.entries(o.sides).map(([air, v]) => [back.get(air) ?? air, v])),
  };
}

/** 開始画面に出すシナリオの概要 */
export function scenarioSummary(scenario: LoadedScenario, preludeName?: string): ScenarioSummary {
  const { def, ctx } = scenario;
  let nights = 0;
  for (let t = 1; t <= ctx.scenario.maxTurns; t++) if (isNightTurn(ctx.scenario, t)) nights++;
  return {
    id: def.id,
    name: def.name,
    ...(def.description ? { description: def.description } : {}),
    sides: def.sides.map((s) => ({
      id: s.id,
      name: s.name,
      units: scenario.units.filter((u) => u.side === s.id).length,
    })),
    maxTurns: ctx.scenario.maxTurns,
    days: nights + 1,
    ...(def.time.startDate ? { startDate: def.time.startDate } : {}),
    objectives: ctx.scenario.objectives.map((o) => ({
      id: o.id,
      name: o.name,
    })),
    // 一覧は戦闘の前の作戦命令の情報(どちらの陣営にも同じ)なので、護送する部隊の ID はそのまま(戦闘の中では相手の ID を隠す)
    victory: Object.fromEntries(Object.entries(ctx.scenario.victory).map(([s, v]) => [s, publicVictory(v)])),
    hash: scenario.hash,
    customizableSides: ctx.rules.development ? Object.keys(def.customization) : [],
    ...(def.commands.length ? { commands: Object.fromEntries(def.sides.map((s) => [s.id, sideCommands(def, s.id).map((c) => ({ id: c.id, name: c.name }))])) } : {}),
    presets: Object.entries(def.presets).map(([id, p]) => ({ id, name: p.name, ...(p.description ? { description: p.description } : {}) })),
    ...(ctx.rules.tuning ? { tuning: ctx.rules.tuning } : {}),
    ...(ctx.rules.comms?.optIn && ctx.scenario.comms !== false ? { commsTrial: true } : {}),
    ...(def.airPrelude && preludeName ? { airPrelude: { scenario: def.airPrelude.scenario, name: preludeName, sides: def.airPrelude.sides } } : {}),
  };
}

/** シナリオ選択・部隊編成の画面に渡す、1つのシナリオの詳しい情報。部隊は選んだ陣営のものだけ(霧) */
export function scenarioDetail(scenario: LoadedScenario, side: string): ScenarioDetail {
  const { def, ctx } = scenario;
  const describe = (toe: string) => {
    const t = ctx.toes.toes[toe]!;
    return { toe, toeName: t.name, branch: t.branch, branchName: ctx.branches.branches[t.branch]?.name ?? t.branch };
  };
  // 表示名(シナリオに書いたものだけ)
  const names = new Map([...def.units, ...def.rules.reinforcements, ...def.rules.airborne].filter((u) => u.name).map((u) => [u.id, u.name!]));
  const nameOf = (id: string) => (names.has(id) ? { name: names.get(id)! } : {});
  return {
    id: def.id,
    name: def.name,
    side,
    map: def.map,
    roads: def.roads,
    objectives: ctx.scenario.objectives,
    terrainNames: Object.fromEntries(Object.entries(ctx.rules.terrain).map(([id, t]) => [id, t.name])),
    units: [
      ...scenario.units.filter((u) => u.side === side).map((u) => ({ id: u.id, ...nameOf(u.id), ...describe(u.toe), x: u.pos.x, y: u.pos.y, facing: u.facing })),
      ...ctx.scenario.reinforcements.filter((r) => r.side === side).map((r) => ({ id: r.id, ...nameOf(r.id), ...describe(r.toe), x: r.x, y: r.y, facing: r.facing, reinforcementTurn: r.turn })),
      ...ctx.scenario.airborne.filter((r) => r.side === side).map((r) => ({ id: r.id, ...nameOf(r.id), ...describe(r.toe), airborneFromTurn: r.availableFromTurn })),
    ],
    formations: Object.fromEntries(
      Object.entries(def.formations)
        .filter(([, f]) => f.side === side)
        .map(([id, f]) => [id, { name: f.name, ...(f.parent !== undefined ? { parent: f.parent } : {}), units: f.units }]),
    ),
    symbols: unitSymbols(ctx),
    // 架空の指揮官は戦闘の種で決まるので、出撃前はシナリオに書いた人だけ
    commanders: commanderInfo({ ...ctx, commanders: (ctx.commanders ?? []).filter((c) => !c.id.startsWith("auto:")) }, side),
    ...fleetDetail(scenario, side),
  };
}

/** 出撃前の任務部隊の編成に使う、陣営の戦隊と初めの任務部隊 */
function fleetDetail(scenario: LoadedScenario, side: string): { fleet?: NonNullable<ScenarioDetail["fleet"]> } {
  const { def, ctx } = scenario;
  if (!ctx.rules.naval?.taskForces) return {};
  const st = scenario.start(0);
  const sqs = Object.entries(st.squadrons ?? {}).filter(([, q]) => q.side === side);
  if (sqs.length < 2) return {};
  const byId = new Map(st.units.map((u) => [u.id, u] as const));
  const name = (id: string) => def.formations[id]?.name ?? def.units.find((u) => u.id === id)?.name ?? id;
  return {
    fleet: {
      squadrons: sqs.map(([id, q]) => ({ id, name: name(id), ships: q.ships.length, carrier: q.ships.some((x) => !!ctx.toes.toes[byId.get(x)?.toe ?? ""]?.carrier) })),
      taskForces: Object.entries(st.taskForces ?? {})
        .filter(([, t]) => t.side === side)
        .map(([id, t]) => ({ id, name: name(id), squadrons: [...t.squadrons] })),
    },
  };
}

/** 陣営の指揮官(表示用。特性の名前と説明つき) */
function commanderInfo(ctx: SimContext, side: string): ScenarioInfo["commanders"] {
  const traits = ctx.rules.commanders?.traits ?? {};
  return (ctx.commanders ?? [])
    .filter((c) => c.side === side)
    .map((c) => ({
      id: c.id,
      name: c.name,
      ...(c.rank ? { rank: c.rank } : {}),
      ...(c.unitId ? { unitId: c.unitId } : {}),
      ...(c.formationId ? { formationId: c.formationId } : {}),
      traits: c.traits.map((t) => ({ id: t, name: traits[t]?.name ?? t, description: traits[t]?.description ?? "" })),
      fictional: c.fictional,
      ...(c.note ? { note: c.note } : {}),
    }));
}

/** 配属された中隊の内訳(自陣営の部隊の編制表だけ。敵の配属は見せない) */
function attachmentsOf(ctx: LoadedScenario["ctx"], toeIds: Iterable<string>): Record<string, AttachmentInfo[]> {
  const out: Record<string, AttachmentInfo[]> = {};
  for (const id of new Set(toeIds)) {
    const t = ctx.toes.toes[id];
    if (!t) continue;
    const total = t.elements.reduce((s, e) => s + e.count * e.hitPoints, 0);
    const list = t.elements
      .filter((e) => e.attachedFrom)
      .map((e) => ({
        name: e.name.replace(/[(（][^()（）]*から配属[)）]$/, ""),
        count: e.count,
        from: e.attachedFrom!.unit,
        branch: e.attachedFrom!.branch,
        fromToeName: ctx.toes.toes[e.attachedFrom!.toe]?.name ?? e.attachedFrom!.toe,
        armored: !!e.armored,
        share: total > 0 ? (e.count * e.hitPoints) / total : 0,
      }));
    if (list.length) out[id] = list;
  }
  return out;
}

/** 兵科記号の材料(兵科パックの symbol と、編制表の symbol) */
function unitSymbols(ctx: LoadedScenario["ctx"]): UnitSymbols {
  return {
    branches: Object.fromEntries(Object.entries(ctx.branches.branches).map(([id, b]) => [id, b.symbol])),
    toes: Object.fromEntries(
      Object.entries(ctx.toes.toes).map(([id, t]) => [id, { ...(t.symbol?.echelon ? { echelon: t.symbol.echelon } : {}), modifiers: t.symbol?.modifiers ?? [] }]),
    ),
  };
}

/** 装備編成の画面に渡す情報。ルールパックに開発の決まりがなければ null */
export function developmentInfo(scenario: LoadedScenario): DevelopmentInfo | null {
  const { def, ctx } = scenario;
  if (!ctx.rules.development) return null;
  const sides: DevelopmentInfo["sides"] = {};
  for (const s of def.sides) {
    const c = def.customization[s.id];
    if (!c) continue;
    const ids = new Set(customizableUnits(def, s.id));
    sides[s.id] = {
      name: s.name,
      budgetMultiplier: c.budgetMultiplier,
      units: [
        ...def.units.filter((u) => ids.has(u.id)).map((u) => ({ id: u.id, toe: u.toe })),
        ...def.rules.reinforcements.filter((r) => ids.has(r.id)).map((r) => ({ id: r.id, toe: r.toe, reinforcementTurn: r.turn })),
      ],
    };
  }
  return {
    scenarioId: def.id,
    scenarioName: def.name,
    development: ctx.rules.development,
    weapons: ctx.weapons,
    toes: ctx.toes,
    branchNames: Object.fromEntries(Object.entries(ctx.branches.branches).map(([id, b]) => [id, b.name])),
    sides,
    formations: def.formations,
    ...(ctx.rules.engineering?.attachment
      ? {
          engineer: {
            ...ctx.rules.engineering.attachment,
            units: Object.fromEntries(def.sides.map((s) => [s.id, def.units.filter((u) => u.side === s.id).map((u) => ({ id: u.id, toe: u.toe }))])),
          },
        }
      : {}),
  };
}

/** 陣営の部隊の ID(初めからいる部隊と増援・空挺) */
function sideUnitIds(scenario: LoadedScenario, side: string): Set<string> {
  const { ctx } = scenario;
  return new Set([
    ...scenario.units.filter((u) => u.side === side).map((u) => u.id),
    ...ctx.scenario.reinforcements.filter((r) => r.side === side).map((r) => r.id),
    ...ctx.scenario.airborne.filter((r) => r.side === side).map((r) => r.id),
  ]);
}

/** 霧:勝利条件に書かれた相手の部隊の ID を "enemy" に置き換える(敵の本当の ID は送らない) */
function hideEnemyUnits(v: SideVictory, own: Set<string>): SideVictory {
  return {
    ...v,
    conditions: v.conditions.map((c) => ((c.type === "unitReach" || c.type === "unitLoss") && !own.has(c.unit) ? { ...c, unit: "enemy" } : c)),
  };
}

/** 海戦の情報(艦艇・航空隊を使うシナリオだけ) */
function navalInfo(ctx: SimContext, unitToes: readonly string[]): ScenarioInfo["fleet"] | undefined {
  const used = new Set(unitToes);
  // 兵装を選べる航空隊は、ほかの兵装の編制表も渡す(積み替えると隊の編制表が替わる)
  for (const id of [...used]) {
    const t = ctx.toes.toes[id];
    const base = t?.air?.baseToe ?? id;
    for (const lo of t?.air?.loadouts ?? []) used.add(loadoutToeId(base, ctx.toes.toes[base] ?? t!, lo.id));
  }
  const toes = Object.entries(ctx.toes.toes).filter(([id]) => used.has(id));
  const ships = toes.filter(([, t]) => t.naval);
  const air = toes.filter(([, t]) => t.air);
  if (ships.length === 0 && air.length === 0) return undefined;
  const n = ctx.rules.naval;
  return {
    formations: n ? Object.entries(n.formations).map(([id, f]) => ({ id, name: f.name })) : [],
    defaultFormation: n?.defaultFormation ?? "",
    changeSeconds: n?.changeSeconds ?? 0,
    shipToes: Object.fromEntries(ships.map(([id, t]) => [id, { carrier: !!t.carrier, ...(t.ship ? { single: true, type: t.ship.type, ...(t.ship.abbr ? { abbr: t.ship.abbr } : {}) } : {}), ...((t.ship?.batteries ?? []).some((b) => !!ctx.weapons.weapons[b.weapon]?.torpedoRun) ? { torpedoes: true } : {}), ...(ctx.rules.naval?.missiles && (t.ship?.batteries ?? []).some((b) => b.guns > 0 && !!ctx.weapons.weapons[b.weapon]?.missile) ? { missiles: true } : {}) }])),
    airToes: Object.fromEntries(
      air.map(([id, t]) => [
        id,
        {
          role: t.air!.role,
          radiusM: t.air!.radiusM,
          aircraft: aircraftOf(t),
          speedMpm: t.air!.speedMpm,
          ...(t.air!.visionM !== undefined ? { visionM: t.air!.visionM } : {}),
          ...(toeOrdnanceKind(id, ctx) ? { ordnance: toeOrdnanceKind(id, ctx)! } : {}),
          ...(nightCapable({ toe: id }, ctx) ? { night: true } : {}),
          ...(!diveCapable(id, ctx) ? { noDive: true } : {}),
          // ダイブブレーキのない戦闘機の急降下爆撃は当たりにくい(画面に倍率を出す)
          ...(diveCapable(id, ctx) && !hasDiveBrakes(id, ctx) && (ctx.rules.airGroups?.ordnance?.diveWithoutBrakesMultiplier ?? 1) < 1
            ? { diveHitMultiplier: ctx.rules.airGroups!.ordnance!.diveWithoutBrakesMultiplier! }
            : {}),
          ...(airMissiles({ toe: id, strength: 1 } as Unit, ctx).length > 0 ? { missiles: true } : {}),
          ...(hasAntiRadiation({ toe: id }, ctx) ? { antiRadiation: true } : {}),
          ...(t.air!.jammer ? { jammer: true } : {}),
          ...(t.air!.tanker ? { tanker: true } : {}),
          ...(t.air!.loadouts
            ? {
                loadout: t.air!.loadout ?? t.air!.loadouts[0]!.id,
                loadouts: t.air!.loadouts.map((l) => {
                  const toe = loadoutToeId(t.air!.baseToe ?? id, ctx.toes.toes[t.air!.baseToe ?? id] ?? t, l.id);
                  const kind = toeOrdnanceKind(toe, ctx);
                  return { id: l.id, name: l.name, minutes: l.minutes, toe, ...(kind ? { kind } : {}) };
                }),
              }
            : {}),
        },
      ]),
    ),
    turnaroundMinutes: ctx.rules.airGroups?.turnaroundMinutes ?? 0,
    // 任務プリセット(docs/air-missions.md)
    ...(ctx.rules.airGroups?.missions
      ? {
          // シナリオの年に使えない任務(fromYear)は出さない
          airMissions: Object.entries(ctx.rules.airGroups.missions).filter(([, m]) => missionAvailable(m, ctx)).map(([id, m]) => ({
            id,
            name: m.name,
            kind: m.kind,
            ...(m.shape ? { shape: m.shape } : {}),
            ...(m.method ? { method: true } : {}),
            ...(m.dive ? { dive: true } : {}),
            ...(m.roles ? { roles: m.roles } : {}),
            ...(m.loadout ? { loadout: m.loadout } : {}),
            ...(m.altitude ? { altitude: m.altitude } : {}),
            ...(m.rotate !== undefined ? { rotate: m.rotate } : {}),
            ...(m.approach ? { approach: m.approach } : {}),
            ...(m.sync ? { sync: true } : {}),
            ...(m.escort ? { escort: true } : {}),
            ...(m.pursue ? { pursue: m.pursue } : {}),
            ...(m.asw ? { asw: true } : {}),
            ...Object.fromEntries((["skip", "missile", "armedRecon", "night", "flares", "sead", "jam", "tanker"] as const).filter((k) => m[k]).map((k) => [k, true])),
            ...(m.notes ? { notes: m.notes } : {}),
          })),
          searchMaxLines: ctx.rules.airGroups.searchMaxLines,
          searchMaxWaypoints: ctx.rules.airGroups.searchMaxWaypoints,
          defaultVisionM: ctx.rules.airGroups.defaultVisionM,
          ...(ctx.rules.airGroups.package
            ? { airPackage: { joinRadiusM: ctx.rules.airGroups.package.joinRadiusM, maxWaypoints: ctx.rules.airGroups.package.maxWaypoints, formUpMaxMinutes: ctx.rules.airGroups.package.formUpMaxMinutes, splitM: ctx.rules.airGroups.package.splitM } }
            : {}),
          ...(ctx.rules.airGroups.coverage
            ? { coverage: { refAircraft: ctx.rules.airGroups.coverage.refAircraft, refRadiusM: ctx.rules.airGroups.coverage.refRadiusM, reactMinutes: ctx.rules.airGroups.coverage.reactMinutes } }
            : {}),
          ...(ctx.rules.airGroups.altitude ? { altitudes: true, torpedoNeedsLow: ctx.rules.airGroups.altitude.torpedoNeedsLow } : {}),
          deckLimits: {
            ...(ctx.rules.airGroups.carrierOpsMaxFire !== undefined ? { maxFire: ctx.rules.airGroups.carrierOpsMaxFire } : {}),
            ...(ctx.rules.naval?.damage?.flightDeck ? { flightDeckOpsMax: ctx.rules.naval.damage.flightDeck.opsMax } : {}),
            ...(ctx.rules.airGroups.carrierOpsMinStrength !== undefined ? { minStrength: ctx.rules.airGroups.carrierOpsMinStrength } : {}),
          },
        }
      : {}),
    scuttleBelow: n?.crew?.scuttleBelow ?? 0.25,
    ...(n?.torpedoes ? { torpedoClose: { launchM: n.torpedoes.closeLaunchM, leaders: n.torpedoes.closeAttackLeaders } } : {}),
    ...(n?.taskForces
      ? {
          taskForces: {
            dispositions: Object.entries(n.taskForces.dispositions).map(([id, d]) => ({ id, name: d.name, kind: d.kind })),
            roles: Object.entries(n.taskForces.roles).map(([id, r]) => ({ id, name: r.name, ...(r.torpedoAttackM ? { torpedoAttackM: r.torpedoAttackM } : {}) })),
            signals: { flagSec: n.taskForces.signals.flagSec, radioSec: n.taskForces.signals.radioSec, nightMultiplier: n.taskForces.signals.nightMultiplier, mixedMultiplier: n.taskForces.signals.mixedMultiplier },
            sideSignals: ctx.scenario.navalSignals ?? {},
          },
        }
      : {}),
    ...(ctx.rules.airGroups ? { strikeMinutes: ctx.rules.airGroups.strikeMinutes, capMinutes: ctx.rules.airGroups.capMinutes, launchMinutes: ctx.rules.airGroups.deck?.launchMinutes ?? 0 } : {}),
    ...(n?.stances ? { stances: n.stances.map((id) => ({ id, name: ctx.rules.stances[id]?.name ?? id, ...(ctx.rules.stances[id]?.notes ? { notes: ctx.rules.stances[id]!.notes! } : {}) })) } : {}),
    gunNames: Object.fromEntries(ships.flatMap(([, t]) => (t.ship?.batteries ?? []).map((b) => [b.weapon, ctx.weapons.weapons[b.weapon]?.name ?? b.weapon]))),
  };
}
