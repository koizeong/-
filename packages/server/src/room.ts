import { gameVersion } from "./version.js";
import { decide, DEFAULT_AI, type AiConfig } from "@brigade/ai";
import { DebriefTracker } from "./debrief.js";
import type { CustomStart, OnlineRecord, RoomStatus, TaskOrg, TurnOutcome } from "@brigade/protocol";
import {
  customizeScenarioSides,
  isGameOver,
  replayForSide,
  resolveTurn,
  type GameState,
  type HqCommand,
  type LoadedScenario,
  type PackSet,
  type ParseResult,
  type RejectedHqCommand,
  type RejectedOrder,
  type SideCustomization,
  type UnitOrder,
  type SeaOrder,
  viewForSide,
  seaOrderSide,
  organizeTaskForces,
  sideCommands,
  unitCommand,
  stateChecksum,
} from "@brigade/sim-core";

/**
 * オンライン対戦の部屋(人間2〜4人、同時入力)。サーバー権威:人間の命令が揃ったら(または制限時間が来たら)sim-core で同時に解決し、
 * それぞれに自陣営のビューと再生データだけを返す(霧。同じ陣営の人は同じものを見る)。
 * 1つの陣営を何人かで分けて受け持てる(ユーザー判断:2対2のチーム戦・4人で AI と戦う)。分け方はシナリオの指揮区分 commands。
 * 人は自分の受け持つ指揮区分の部隊にだけ命令でき、指揮ポイントと司令部コマンドは陣営で共有する。
 * 人のいない陣営・受け持つ人のいない指揮区分・切断が長引いた人の指揮区分は AI が受け持つ。
 * 時計は外から渡す(テストで時間を進められるように)。WebSocket から切り離した純粋なクラス
 */

/** 切断した人を、この時間戻らなければ AI が引き継ぐ */
export const DISCONNECT_GRACE_MS = 5 * 60 * 1000;
/** 部屋を作るときに選べる1ターンの制限時間(秒。0は制限なし) */
export const TIME_LIMITS = [0, 180, 300] as const;
/** 部屋の人数の上限 */
export const MAX_PLAYERS = 4;

export interface Seat {
  /** 座席の ID(p1〜p4) */
  id: string;
  side: string;
  /** 受け持つ指揮区分 */
  commands: string[];
  /** 戻るための鍵(部屋を作った・入ったときに渡す) */
  token: string;
  connected: boolean;
  /** 切断した時刻(つながっていれば null) */
  disconnectedAt: number | null;
  /** AI が受け持っている(切断が長引いた) */
  ai: boolean;
  /** 装備編成と出撃前の任務部隊の編成(陣営ごと。その陣営の最初に持ってきた人のもの) */
  custom?: CustomStart;
  taskOrg?: TaskOrg;
}

export interface RoomEvents {
  /** ある座席へ、解決したターンの結果を送る */
  resolved(seat: string, outcome: TurnOutcome): void;
  /** 部屋の状態が変わった(命令済み・切断・AI の引き継ぎ・締め切り) */
  status(): void;
}

type Submitted = { orders: UnitOrder[]; hqCommands: HqCommand[]; seaOrders?: SeaOrder[] };

export class Room {
  /** 座った人(座席の ID → 座席) */
  readonly seats = new Map<string, Seat>();
  private state: GameState | null = null;
  private scenario: LoadedScenario | null = null;
  /** 戦闘詳報の材料(勝敗がついたら全員に全部隊を明かす) */
  private debrief: DebriefTracker | null = null;
  /** このターンに命令を出し終えた座席と、その命令 */
  private submitted = new Map<string, Submitted>();
  /** このターンの締め切り(制限時間がなければ null) */
  private deadline: number | null = null;
  private readonly turns: OnlineRecord["turns"] = [];
  /** 解決したターンごとの状態のチェックサム(記録に残す) */
  private readonly checksums: string[] = [];
  /** 部屋の人数(揃ったら始まる) */
  readonly players: number;

  constructor(
    readonly code: string,
    private readonly base: LoadedScenario,
    private readonly packs: PackSet | undefined,
    readonly seed: number,
    readonly timeLimitSec: number,
    private readonly events: RoomEvents,
    private readonly ai: AiConfig = DEFAULT_AI,
    /** 編成の選択(base はすでにそれを当てたもの。記録に残す) */
    readonly preset?: string,
    players = 2,
  ) {
    this.players = Math.max(2, Math.min(MAX_PLAYERS, Math.floor(players)));
  }

  get scenarioId(): string {
    return this.base.def.id;
  }

  get started(): boolean {
    return this.state !== null;
  }

  get over(): boolean {
    return !!this.state && !!this.scenario && isGameOver(this.state, this.scenario.ctx);
  }

  /** 人間が座れる陣営(シナリオの陣営のうち最初の2つ) */
  get humanSides(): string[] {
    return this.base.def.sides.slice(0, 2).map((s) => s.id);
  }

  /** 陣営の、まだ受け持つ人のいない指揮区分 */
  freeCommands(side: string): string[] {
    const taken = new Set([...this.seats.values()].filter((x) => x.side === side).flatMap((x) => x.commands));
    return sideCommands(this.base.def, side)
      .map((c) => c.id)
      .filter((c) => !taken.has(c));
  }

  /** 人が受け持てる陣営と空いている指揮区分(始まる前だけ) */
  get openSeats(): { side: string; commands: string[] }[] {
    if (this.started || this.seats.size >= this.players) return [];
    return this.humanSides.map((side) => ({ side, commands: this.freeCommands(side) })).filter((x) => x.commands.length > 0);
  }

  /** 入る人の既定の席:人のいない陣営の指揮区分すべて。なければ空いている指揮区分のある陣営の、空いているものすべて */
  defaultSeat(): { side: string; commands: string[] } | null {
    const open = this.openSeats;
    const empty = open.find((o) => ![...this.seats.values()].some((x) => x.side === o.side));
    return empty ?? open[0] ?? null;
  }

  /**
   * 座る(陣営と受け持つ指揮区分。commands を省けば、その陣営の空いている指揮区分すべて)。座席の ID を返す。
   * 人数が揃ったら戦闘を始める(装備編成があれば陣営ごとの分を入れて読み込み直す)
   */
  sit(side: string, token: string, now: number, custom?: CustomStart, taskOrg?: TaskOrg, commands?: readonly string[]): ParseResult<string> {
    if (this.started) return { ok: false, errors: ["戦闘はもう始まっています"] };
    if (this.seats.size >= this.players) return { ok: false, errors: ["この部屋は満員です"] };
    if (!this.humanSides.includes(side)) return { ok: false, errors: [`陣営 "${side}" には座れません`] };
    const free = this.freeCommands(side);
    const others = this.players - this.seats.size - 1;
    const freeElsewhere = this.humanSides.filter((sd) => sd !== side).reduce((n, sd) => n + this.freeCommands(sd).length, 0);
    // 省いたら空いている指揮区分すべて。ただし残りの人の受け持つ分は残す
    const mine = commands && commands.length ? [...new Set(commands)] : free.slice(0, Math.max(1, free.length - Math.max(0, others - freeElsewhere)));
    if (mine.length === 0) return { ok: false, errors: [`陣営 "${side}" に空いている指揮区分がありません`] };
    const bad = mine.filter((c) => !free.includes(c));
    if (bad.length) return { ok: false, errors: [`指揮区分 ${bad.map((c) => `"${c}"`).join("・")} は空いていません`] };
    // 席を全部埋めるには、残りの人の分の指揮区分が要る(2対2なら、最初の人が1つの陣営を独り占めしない)
    const left = this.humanSides.reduce((n, sd) => n + this.freeCommands(sd).filter((c) => !(sd === side && mine.includes(c))).length, 0);
    if (left < others) return { ok: false, errors: [`ほかの ${others} 人の受け持つ指揮区分が残りません(この作戦の指揮区分は ${this.humanSides.map((sd) => sideCommands(this.base.def, sd).length).join("・")} つ)`] };
    const sameSide = [...this.seats.values()].filter((x) => x.side === side);
    if (custom && sameSide.some((x) => x.custom)) return { ok: false, errors: ["この陣営の装備編成は、もう仲間が選んでいます"] };
    if (taskOrg && sameSide.some((x) => x.taskOrg)) return { ok: false, errors: ["この陣営の任務部隊の編成は、もう仲間が決めています"] };
    // 任務部隊の編成は、座るときに確かめる(誤った編成の陣営を座らせない)
    if (taskOrg) {
      const errors = organizeTaskForces(this.base.start(this.seed), side, taskOrg, this.base.ctx);
      if (errors.length) return { ok: false, errors: errors.map((e) => `任務部隊の編成:${e}`) };
    }
    let n = 1;
    while (this.seats.has(`p${n}`)) n++;
    const id = `p${n}`;
    this.seats.set(id, { id, side, commands: mine, token, connected: true, disconnectedAt: null, ai: false, ...(custom ? { custom } : {}), ...(taskOrg ? { taskOrg } : {}) });
    if (this.seats.size < this.players) return { ok: true, value: id };
    const perSide: Record<string, SideCustomization> = {};
    for (const seat of this.seats.values()) if (seat.custom) perSide[seat.side] = { bundle: seat.custom.bundle, subs: seat.custom.substitutions, attachments: seat.custom.attachments ?? [] };
    let scenario = this.base;
    if (Object.keys(perSide).length > 0) {
      if (!this.packs) return this.unsit(id, ["このサーバーは装備編成を受け付けていません"]);
      const r = customizeScenarioSides(this.base.def, this.packs, perSide);
      if (!r.ok) return this.unsit(id, r.errors);
      scenario = r.value.scenario;
    }
    const state = scenario.start(this.seed);
    // 陣営ごとの出撃前の任務部隊の編成
    for (const seat of this.seats.values()) {
      if (!seat.taskOrg) continue;
      const errors = organizeTaskForces(state, seat.side, seat.taskOrg, scenario.ctx);
      if (errors.length) return this.unsit(id, errors.map((e) => `任務部隊の編成(${seat.side}):${e}`));
    }
    this.scenario = scenario;
    this.state = state;
    this.debrief = new DebriefTracker(state);
    this.startTurn(now);
    return { ok: true, value: id };
  }

  private unsit(seat: string, errors: string[]): ParseResult<string> {
    this.seats.delete(seat);
    return { ok: false, errors };
  }

  /** 鍵の合う座席(戻るとき) */
  seatOf(token: string): Seat | null {
    for (const seat of this.seats.values()) if (seat.token === token) return seat;
    return null;
  }

  /** 戻った。AI が引き継いでいても、人間の操作に戻す */
  reconnect(seatId: string): void {
    const seat = this.seats.get(seatId);
    if (!seat) return;
    seat.connected = true;
    seat.disconnectedAt = null;
    seat.ai = false;
    this.events.status();
  }

  disconnect(seatId: string, now: number): void {
    const seat = this.seats.get(seatId);
    if (!seat) return;
    seat.connected = false;
    seat.disconnectedAt = now;
    this.events.status();
  }

  /** 時間を進める(サーバーが毎秒呼ぶ):切断が長引いた人を AI に引き継ぎ、締め切りが来たら命令のない人は命令なしで解決する */
  tick(now: number): void {
    if (!this.started || this.over) return;
    let changed = false;
    for (const seat of this.seats.values()) {
      if (!seat.connected && !seat.ai && seat.disconnectedAt !== null && now - seat.disconnectedAt >= DISCONNECT_GRACE_MS) {
        seat.ai = true;
        changed = true;
      }
    }
    if (changed) this.events.status();
    if (this.deadline !== null && now >= this.deadline) this.resolve(now);
    else if (changed && this.ready()) this.resolve(now);
  }

  /** 命令を出す(ターン終了)。人間がみな揃えば解決する */
  submit(seatId: string, turn: number, orders: readonly UnitOrder[], hqCommands: readonly HqCommand[], now: number, seaOrders: readonly SeaOrder[] = []): void {
    if (!this.state) throw new Error("戦闘はまだ始まっていません(ほかの人を待っています)");
    if (this.over) throw new Error("戦闘は終わっています");
    if (!this.seats.has(seatId)) throw new Error("この部屋に座っていません");
    if (turn !== this.state.turn) throw new Error(`今は ${this.state.turn} ターン目です(${turn} ターン目の命令は受け付けません)`);
    if (this.submitted.has(seatId)) throw new Error("このターンの命令はもう出しています");
    this.submitted.set(seatId, { orders: structuredClone([...orders]), hqCommands: structuredClone([...hqCommands]), ...(seaOrders.length ? { seaOrders: structuredClone([...seaOrders]) } : {}) });
    if (this.ready()) this.resolve(now);
    else this.events.status();
  }

  /** 人間が操作している座席がすべて命令を出した */
  private ready(): boolean {
    for (const [id, seat] of this.seats) if (!seat.ai && !this.submitted.has(id)) return false;
    return true;
  }

  private startTurn(now: number): void {
    this.submitted.clear();
    this.deadline = this.timeLimitSec > 0 ? now + this.timeLimitSec * 1000 : null;
    this.events.status();
  }

  /** 海戦の命令(戦隊・任務部隊)の先頭の艦(受け持ちを決める) */
  private seaOrderUnit(state: GameState, id: string): string | undefined {
    const sq = state.squadrons?.[id] ?? state.squadrons?.[state.taskForces?.[id]?.squadrons[0] ?? ""];
    return sq?.ships[0];
  }

  /**
   * 1ターンを解決する。人間の命令は自分の受け持つ指揮区分の部隊だけを通し、司令部コマンドは自陣営のものを通す(陣営で共有)。
   * 人のいない陣営と、受け持つ人のいない(・AI に引き継いだ)指揮区分の部隊は AI が決める
   */
  private resolve(now: number): void {
    const state = this.state!;
    const ctx = this.scenario!.ctx;
    const def = this.scenario!.def;
    const turn = state.turn;
    const allOrders: UnitOrder[] = [];
    const allHq: HqCommand[] = [];
    const allSea: SeaOrder[] = [];
    const forbidden = new Map<string, { orders: RejectedOrder[]; hq: RejectedHqCommand[] }>();
    const record: OnlineRecord["turns"][number] = {};
    for (const side of def.sides.map((s) => s.id)) {
      const humans = [...this.seats.values()].filter((x) => x.side === side && !x.ai);
      const used: Submitted = { orders: [], hqCommands: [] };
      const human = new Set(humans.flatMap((x) => x.commands));
      const isHuman = (unitId: string | undefined) => unitId !== undefined && human.has(unitCommand(def, unitId, side));
      // AI:人のいない陣営はまるごと、人のいる陣営は受け持つ人のいない指揮区分の部隊だけ(司令部コマンドは人に任せる)
      const aiUnits = state.units.filter((u) => u.side === side && !isHuman(u.id));
      if (aiUnits.length > 0 || humans.length === 0) {
        const d = decide(viewForSide(state, side), ctx, this.ai, this.seed);
        used.orders.push(...d.orders.filter((o) => !isHuman(o.unitId)));
        if (humans.length === 0) used.hqCommands.push(...d.hqCommands);
        const sea = (d.seaOrders ?? []).filter((o) => !isHuman(this.seaOrderUnit(state, o.squadron)));
        if (sea.length) (used.seaOrders ??= []).push(...sea);
      }
      for (const seat of humans) {
        const sent = this.submitted.get(seat.id) ?? { orders: [], hqCommands: [] };
        const mine = new Set(seat.commands);
        const f = { orders: [] as RejectedOrder[], hq: [] as RejectedHqCommand[] };
        for (const o of sent.orders) {
          const u = state.units.find((x) => x.id === o.unitId);
          if (!u || u.side !== side) f.orders.push({ unitId: o.unitId, reason: "自陣営の部隊ではありません" });
          else if (!mine.has(unitCommand(def, u.id, side))) f.orders.push({ unitId: o.unitId, reason: "自分の受け持ちの部隊ではありません" });
          else used.orders.push(o);
        }
        for (const c of sent.hqCommands) {
          if (c.side === side) used.hqCommands.push(c);
          else f.hq.push({ command: c, reason: "自陣営の司令部コマンドではありません" });
        }
        for (const o of sent.seaOrders ?? []) {
          const lead = this.seaOrderUnit(state, o.squadron);
          if (seaOrderSide(state, o.squadron) === side && lead !== undefined && mine.has(unitCommand(def, lead, side))) (used.seaOrders ??= []).push(o);
        }
        forbidden.set(seat.id, f);
      }
      allOrders.push(...used.orders);
      allHq.push(...used.hqCommands);
      allSea.push(...(used.seaOrders ?? []));
      // 記録は陣営ごとに、実際に使った命令(人と AI の分)。記録だけで同じ戦闘を作り直せる
      if (humans.length > 0 || [...this.seats.values()].some((x) => x.side === side)) record[side] = structuredClone(used);
    }
    this.turns.push(record);
    const r = resolveTurn(state, allOrders, ctx, allHq, allSea);
    this.state = r.state;
    this.checksums.push(stateChecksum(r.state));
    this.debrief?.observe(r);
    const debrief = r.result && this.debrief ? this.debrief.build(this.scenario!, r.state) : undefined;
    for (const seat of this.seats.values()) {
      const side = seat.side;
      const own = new Set(state.units.filter((u) => u.side === side).map((u) => u.id));
      const f = forbidden.get(seat.id) ?? { orders: [], hq: [] };
      this.events.resolved(seat.id, {
        turn,
        replay: replayForSide(r, side),
        rejectedOrders: [...f.orders, ...r.rejectedOrders.filter((x) => own.has(x.unitId))],
        rejectedHqCommands: [...f.hq, ...r.rejectedHqCommands.filter((x) => x.command.side === side)],
        result: r.result,
        ...(debrief ? { debrief } : {}),
      });
    }
    if (this.over) {
      this.submitted.clear();
      this.deadline = null;
      this.events.status();
    } else this.startTurn(now);
  }

  /** 部屋の様子(全員に送る。命令の中身は見せず、出し終えたかだけ) */
  status(now: number): RoomStatus {
    const name = (side: string, id: string) => sideCommands(this.base.def, side).find((c) => c.id === id)?.name ?? id;
    return {
      code: this.code,
      scenarioId: this.scenarioId,
      started: this.started,
      over: this.over,
      turn: this.state?.turn ?? 0,
      timeLimitSec: this.timeLimitSec,
      remainingSec: this.deadline === null ? null : Math.max(0, Math.ceil((this.deadline - now) / 1000)),
      players: this.players,
      seats: [...this.seats.values()].map((seat) => ({
        seat: seat.id,
        side: seat.side,
        commands: [...seat.commands],
        connected: seat.connected,
        ai: seat.ai,
        submitted: this.submitted.has(seat.id),
      })),
      open: this.openSeats.map((o) => ({ side: o.side, commands: o.commands.map((id) => ({ id, name: name(o.side, id) })) })),
      names: Object.fromEntries([...this.base.def.sides.map((x) => [x.id, x.name] as const), ...this.humanSides.flatMap((sd) => sideCommands(this.base.def, sd).map((c) => [c.id, c.name] as const))]),
    };
  }

  /** 戦闘の記録(陣営ごとの命令)。命令の中身は相手に見せないので、戦闘が終わってからだけ渡す */
  record(): OnlineRecord | null {
    if (!this.over) return null;
    const custom: Record<string, CustomStart> = {};
    for (const seat of this.seats.values()) if (seat.custom) custom[seat.side] = seat.custom;
    const taskOrg: Record<string, TaskOrg> = {};
    for (const seat of this.seats.values()) if (seat.taskOrg) taskOrg[seat.side] = seat.taskOrg;
    return {
      version: 1,
      kind: "online",
      scenarioId: this.scenarioId,
      seed: this.seed,
      scenarioHash: this.scenario!.hash,
      turns: structuredClone(this.turns),
      checksums: [...this.checksums],
      ...(gameVersion() ? { build: gameVersion()! } : {}),
      custom,
      ...(this.preset ? { preset: this.preset } : {}),
      ...(Object.keys(taskOrg).length ? { taskOrg } : {}),
    };
  }

  get loaded(): LoadedScenario | null {
    return this.scenario;
  }

  get current(): GameState | null {
    return this.state;
  }

  view(side: string) {
    return this.state ? viewForSide(this.state, side, this.scenario?.ctx) : null;
  }
}

/** 部屋の合言葉(紛らわしい文字を除いた6文字)。乱数は外から渡す(サーバーの乱数。sim-core の決定論とは関係ない) */
export function roomCode(random: () => number): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < 6; i++) s += chars[Math.floor(random() * chars.length)];
  return s;
}
