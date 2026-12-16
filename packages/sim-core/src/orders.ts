import { moveModeFor } from "./branch.js";
import { applyAirOrder, isAirGroup, validateAirOrder, type AirOrder } from "./air-groups.js";
import type { Vec2 } from "./geometry.js";
import type { SimContext } from "./context.js";
import { planRoute, type RoutePoint } from "./pathfinding.js";
import { mobilityOf } from "./supply.js";
import type { RulePack } from "./rulepack.js";
import { stanceOf, stanceRequirementError } from "./stance.js";
import type { IntelState } from "./intel.js";
import type { MoveMode, Unit } from "./unit.js";
import { isNaval, orderNavalFormation, flagshipOf } from "./naval.js";

/** 命令の中身。省略した項目は前ターンの値を保持する */
export interface OrderBody {
  /** 経由点(最後が目的地)。空配列なら停止。省略すると残りの経由点を保持 */
  waypoints?: Vec2[];
  /**
   * 目的地として敵の部隊を選ぶ(追撃)。値はその陣営から見た敵の contactId。選んだ敵の今の位置(見えていなければ
   * 最後に見た位置)へ、ターンの途中も経路を引き直して追う。null で取りやめ。waypoints と同時には使えない
   */
  pursue?: string | null;
  /** 到着後の正面方向(度)。null で「進行方向のまま」。目的地と組で指定するもので、waypoints だけを送ると null になる */
  facingOnArrival?: number | null;
  moveMode?: MoveMode;
  /** 姿勢。変更には1ターンかかる */
  stance?: string;
  deployAfterStop?: boolean;
  /** 艦艇の戦隊の陣形(ルールパックの naval.formations のキー)。変えるのに naval.changeSeconds かかる。艦艇の戦隊だけ */
  navalFormation?: string;
  /**
   * 雷撃して反転(艦の発射管のある戦隊。主に条件付き命令の「敵を見つけたら」に使う):見えている敵の艦が魚雷の射程の内に入れば
   * (ふだんの launchRangeShare より遠くても)撃ち、撃ったら敵から離れる向きへ naval.torpedoes.turnAwayM 走る
   */
  torpedoTurnAway?: boolean;
}

export type Condition =
  /** 自陣営が探知している敵が、この部隊から withinM 以内にいる(branches を書けば、その兵科の敵だけ。例:騎兵が来たら方陣) */
  | { type: "enemyDetected"; withinM: number; branches?: string[] }
  /** 戦力ゲージが threshold を下回った */
  | { type: "strengthBelow"; threshold: number }
  /** このターンに撃たれた(直接射撃・砲撃・空襲で損害を受けた) */
  | { type: "underFire" }
  /** 航空隊:自陣営が探知している敵の飛んでいる航空隊が、基地(母艦)から withinM 以内に来た */
  | { type: "enemyAirNear"; withinM: number }
  /** 航空隊:自陣営が敵の空母を見分けた(行動半径の内) */
  | { type: "enemyCarrierSeen" };

/** 航空隊だけの条件 */
export const AIR_CONDITIONS: readonly Condition["type"][] = ["enemyAirNear", "enemyCarrierSeen"];

/**
 * 条件付き命令。条件を満たした瞬間に then を1回だけ実行し、消える。
 * 航空隊は then に航空隊の命令 air を書く(攻撃の target "auto" は見つけた空母)。航空隊が出られないうちは待ち、出られるようになってから出る
 */
export interface ConditionalOrder {
  when: Condition;
  /**
   * counterattack:逆襲(陸)。発動したら、条件の距離の内のいちばん近い見えている敵を追撃の目的地にして戦闘移動で出る
   * (「敵を探知したら」とだけ組める。動けない姿勢なら標準に戻して出る)
   */
  then: OrderBody & { air?: AirOrder; counterattack?: boolean };
}

/** 1部隊への命令(設計ルール9) */
export interface UnitOrder extends OrderBody {
  unitId: string;
  /** 条件付き命令(1部隊1つ)。null で取り消し、省略で保持 */
  conditional?: ConditionalOrder | null;
  /**
   * 上級部隊単位のまとめた命令:上級部隊(ctx.formations)のID。その部隊がこの上級部隊(下の上級部隊を含む)の隷下なら、
   * 同じ group の命令は合わせて指揮ポイント1つ(上級部隊の司令部に1つ命令を出す扱い)。隷下でなければ、ふつうに1つ使う
   */
  group?: string;
  /** 航空隊への命令(攻撃・上空直衛・索敵・帰投)。往復は自動。航空隊だけ */
  air?: AirOrder;
}

/** 上級部隊 formationId の隷下(下の上級部隊の隷下も含む)の部隊ID */
export function formationMembers(formationId: string, ctx: Pick<SimContext, "formations">): Set<string> {
  const fs = ctx.formations ?? {};
  const out = new Set<string>();
  const visit = (id: string, depth: number) => {
    const f = fs[id];
    if (!f || depth > 16) return;
    for (const u of f.units) out.add(u);
    for (const [cid, c] of Object.entries(fs)) if (c.parent === id) visit(cid, depth + 1);
  };
  visit(formationId, 0);
  return out;
}

export interface RejectedOrder {
  unitId: string;
  reason: string;
}

/** 命令を検証して部隊に反映する(units は書き換える)。 */
/** 中身のある命令か(unitId 以外の項目を1つでも持つ)。中身のない命令は指揮ポイントを使わず、何もしない */
export function hasContent(o: UnitOrder): boolean {
  return Object.keys(o).some((k) => k !== "unitId" && k !== "group" && (o as unknown as Record<string, unknown>)[k] !== undefined);
}

/**
 * 命令を検証して部隊に反映する(units は書き換える)。
 * spend は陣営の指揮ポイントを1使う関数で、足りなければ false を返す(その命令は弾く)。
 */
export function applyOrders(
  units: Map<string, Unit>,
  orders: readonly UnitOrder[],
  ctx: SimContext,
  spend: (side: string) => boolean = () => true,
  accepted: UnitOrder[] = [],
  /** 追撃の相手(contactId)が、その陣営の知っている敵かを確かめるのに使う */
  intel: IntelState = {},
  /** 命令を遅れて効かせる部隊か(練度による命令の遅れ)。true なら検証と指揮ポイントの支払いだけして deferred に入れる */
  defer: (u: Unit) => boolean = () => false,
  deferred: UnitOrder[] = [],
): RejectedOrder[] {
  const { rules } = ctx;
  const rejected: RejectedOrder[] = [];
  const seen = new Set<string>();
  const paidGroups = new Set<string>();
  const members = new Map<string, Set<string>>();
  const membersOf = (g: string) => members.get(g) ?? members.set(g, formationMembers(g, ctx)).get(g)!;
  for (const o of orders) {
    if (!hasContent(o)) continue;
    const reason = validate(o, units, rules, seen) ?? validatePursuit(o, units, intel) ?? validateNaval(o, units.get(o.unitId)!, ctx) ?? validateRequires(o, units.get(o.unitId)!, ctx);
    if (reason) {
      rejected.push({ unitId: o.unitId, reason });
      continue;
    }
    const u = units.get(o.unitId)!;
    // 戦闘配置についていない艦は、自分で敵を見つけるまで(撃たれるまで)哨戒を続け、命令を受けない(naval.battleStations)
    if (u.unready && !u.unready.alarmed) {
      rejected.push({ unitId: o.unitId, reason: "警戒配備の艦は、敵を見つけるまで命令を受けません(哨戒を続けます)" });
      continue;
    }
    // 1隻ずつの艦:戦隊の旗艦でない艦に命令すると、その艦は戦隊を離れて単独で動く(切り離し)。
    // 陣形は戦隊のものなので、離れる艦への陣形の命令は弾く
    const flag = flagshipOf(u, units, ctx);
    if (flag.id !== u.id) {
      if (o.navalFormation !== undefined) {
        rejected.push({ unitId: o.unitId, reason: `陣形は戦隊の旗艦(${flag.id})に命令してください` });
        continue;
      }
      u.detached = true;
      u.route = [];
    }
    const airReason = isAirGroup(u, ctx)
      ? o.waypoints !== undefined || o.pursue != null || o.stance !== undefined || o.navalFormation !== undefined || (o.conditional && !validAirConditional(o.conditional))
        ? "航空隊には、攻撃・上空直衛・索敵・帰投の命令と、反応(敵機が来たら迎撃・敵空母を見つけたら攻撃)だけを出せます"
        : o.air
          ? validateAirOrder(u, o.air, units, ctx, intel)
          : null
      : o.air || (o.conditional && AIR_CONDITIONS.includes(o.conditional.when.type)) || o.conditional?.then.air
        ? "航空隊ではありません"
        : null;
    if (airReason) {
      rejected.push({ unitId: o.unitId, reason: airReason });
      continue;
    }
    // 経路を先に作り、届かない地点への命令は弾く(指揮ポイントは使わない)
    let route: RoutePoint[] | undefined;
    if (o.waypoints && o.waypoints.length > 0) {
      const planned = planRoute(u.pos, o.waypoints, moveModeFor(u.branch, o.moveMode ?? u.moveMode, ctx), ctx, mobilityOf(u, ctx), u.side);
      if (!planned) {
        rejected.push({ unitId: o.unitId, reason: "到達できない地点です" });
        continue;
      }
      route = planned;
    }
    // 上級部隊単位のまとめた命令は、上級部隊ごとに1度だけ払う
    const group = o.group !== undefined && ctx.formations?.[o.group]?.side === u.side && membersOf(o.group).has(u.id) ? o.group : null;
    if (!(group !== null && paidGroups.has(group)) && !spend(u.side)) {
      rejected.push({ unitId: o.unitId, reason: "指揮ポイントが足りません" });
      continue;
    }
    if (group !== null) paidGroups.add(group);
    seen.add(o.unitId);
    accepted.push(o);
    // 航空隊の命令は遅れなしで効かせる(発進の準備は積み直しの時間に含める)
    if (isAirGroup(u, ctx)) {
      if (o.air) applyAirOrder(u, o.air, intel, units, ctx);
      if (o.conditional !== undefined) u.conditional = o.conditional === null ? null : structuredClone(o.conditional);
      continue;
    }
    // 命令を受けた艦は哨戒をやめる
    delete u.patrol;
    if (defer(u)) {
      deferred.push(o);
      continue;
    }
    applyOrderBody(u, o, ctx, route);
    if (o.conditional !== undefined) u.conditional = o.conditional === null ? null : structuredClone(o.conditional);
  }
  return rejected;
}

/** 航空隊の条件付き命令の形:敵機が来たら直衛(迎撃)、敵空母を見つけたら攻撃 */
function validAirConditional(c: ConditionalOrder): boolean {
  const a = c.then.air;
  const others = Object.keys(c.then).filter((k) => k !== "air");
  if (!a || others.length > 0) return false;
  if (c.when.type === "enemyAirNear") return a.kind === "cap";
  if (c.when.type === "enemyCarrierSeen") return a.kind === "strike";
  return false;
}

/** 命令の中身を部隊に反映する。経由点の間の経路は、その時点の位置と移動モードから作る */
/** 遅れて効く命令を、その時点の位置から経路を引き直して効かせる */
export function applyDeferredOrder(u: Unit, o: UnitOrder, ctx: SimContext): void {
  applyOrderBody(u, o, ctx);
  if (o.conditional !== undefined) u.conditional = o.conditional === null ? null : structuredClone(o.conditional);
}

export function applyOrderBody(u: Unit, o: OrderBody, ctx: SimContext, route?: RoutePoint[]): void {
  if (o.moveMode !== undefined) u.moveMode = moveModeFor(u.branch, o.moveMode, ctx);
  // 雷跡を避けている艦に新しい行き先を命じたら、避け終わっても前の命令には戻さない
  if (o.waypoints !== undefined) {
    // 届かない経由点(条件付き命令の発動時など)なら動かない
    u.route = route ?? planRoute(u.pos, o.waypoints, u.moveMode, ctx, mobilityOf(u, ctx), u.side) ?? [];
    u.facingOnArrival = o.facingOnArrival ?? null;
  } else if (o.facingOnArrival !== undefined) {
    u.facingOnArrival = o.facingOnArrival;
  }
  // 追撃:経由点の代わりに敵の部隊を目的地にする(経路は解決のたびに引き直す)。経由点を指示すれば追撃はやめる
  if (o.pursue !== undefined && o.pursue !== null) {
    u.pursuing = o.pursue;
    u.route = [];
    u.facingOnArrival = null;
  } else if (o.pursue === null || o.waypoints !== undefined) {
    delete u.pursuing;
  }
  if (o.deployAfterStop !== undefined) u.deployAfterStop = o.deployAfterStop;
  if (o.stance !== undefined) {
    // 今の姿勢に戻す命令は切替の取り消し。すぐ効く姿勢(艦の回避運動・煙幕)へ・からの切替は待たない
    if ((ctx.rules.stances[o.stance]?.immediate || ctx.rules.stances[u.stance]?.immediate) && o.stance !== u.stance) {
      u.stance = o.stance;
      u.pendingStance = null;
      u.stanceTurns = 0;
    } else if (ctx.rules.stances[u.stance]?.releaseImmediate && u.pendingStance === null && o.stance !== u.stance) {
      // 予備からはすぐ出られる(このターンは予備の反撃の力も持つ)
      u.releasedFrom = u.stance;
      u.stance = o.stance;
      u.pendingStance = null;
      u.stanceTurns = 0;
      if (ctx.rules.stances[o.stance]!.immobile && !u.routed) u.route = [];
    } else if (o.stance === u.stance) {
      u.pendingStance = null;
      delete u.stanceChangeSec;
    } else {
      u.pendingStance = o.stance;
      // 分単位で替わる姿勢(隊形):ターンの途中で替わる
      const mins = ctx.rules.stances[o.stance]?.changeMinutes ?? ctx.rules.stances[u.stance]?.changeMinutes;
      if (mins !== undefined) u.stanceChangeSec = mins * 60;
      else delete u.stanceChangeSec;
    }
  }
  if (o.navalFormation !== undefined && ctx.rules.naval && isNaval(u, ctx)) orderNavalFormation(u, o.navalFormation, ctx);
  if (o.torpedoTurnAway !== undefined) {
    if (o.torpedoTurnAway) u.torpedoTurnAway = true;
    else delete u.torpedoTurnAway;
  }
}

/** 条件のある姿勢(浸透):練度・装備品を満たす部隊だけ。条件付き命令の中の姿勢も確かめる */
function validateRequires(o: UnitOrder, u: Unit, ctx: SimContext): string | null {
  for (const [st, label] of [[o.stance, ""], [o.conditional?.then.stance, "条件付き命令:"]] as const) {
    if (st === undefined || st === u.stance) continue;
    const r = stanceRequirementError(u, st, ctx);
    if (r) return label + r;
  }
  return null;
}

/** 陣形は艦艇の戦隊だけ。条件付き命令の中の陣形も確かめる */
function validateNaval(o: UnitOrder, u: Unit, ctx: SimContext): string | null {
  for (const body of [o, o.conditional?.then]) {
    if (body?.torpedoTurnAway && !(ctx.rules.naval?.torpedoes && (ctx.toes.toes[u.toe]?.ship?.batteries ?? []).some((b) => !!ctx.weapons.weapons[b.weapon]?.torpedoRun))) return "雷撃して反転は、発射管のある艦だけが取れます";
  }
  // 艦の取れる姿勢(陸の死守・伏撃などは取れない)
  const allowedShip = ctx.rules.naval?.stances;
  for (const st of [o.stance, o.conditional?.then.stance]) {
    if (st !== undefined && allowedShip && isNaval(u, ctx) && !allowedShip.includes(st)) return `艦は${ctx.rules.stances[st]?.name ?? st}を取れません`;
  }
  for (const [body, label] of [[o, ""], [o.conditional?.then, "条件付き命令:"]] as const) {
    const f = body?.navalFormation;
    if (f === undefined) continue;
    if (!ctx.rules.naval || !(f in ctx.rules.naval.formations)) return `${label}未定義の陣形です: ${f}`;
    if (!isNaval(u, ctx)) return `${label}陣形は艦艇の戦隊だけが取れます`;
  }
  return null;
}

function validate(o: UnitOrder, units: Map<string, Unit>, rules: RulePack, seen: Set<string>): string | null {
  if (!units.has(o.unitId)) return "存在しない部隊です";
  if (seen.has(o.unitId)) return "同じ部隊への命令が重複しています";
  const u = units.get(o.unitId)!;
  if (u.routed) return "潰走中のため命令を受け付けません";
  if (u.ambushTeam) return "伏撃班には命令できません(撃ち合いの後に元の部隊へ戻ります)";
  const body = validateBody(o, rules);
  if (body) return body;
  const allowed = o.stance !== undefined ? rules.stances[o.stance]!.branches : undefined;
  if (allowed && !allowed.includes(u.branch)) return `${rules.stances[o.stance!]!.name}はこの兵科では取れません`;
  // 死守・伏撃の間は動けない。動ける姿勢へ切り替える命令と一緒なら、切替中は標準扱いなので動ける
  const st = stanceOf(u, rules);
  const staysImmobile = o.stance === undefined || rules.stances[o.stance]!.immobile;
  if ((o.waypoints?.length ?? 0) > 0 && st.immobile && staysImmobile) return `${st.name}の間は移動できません(動ける姿勢に変える命令と一緒なら動けます)`;
  if (o.conditional) {
    const { when, then } = o.conditional;
    if (when.type === "enemyDetected" && !(Number.isFinite(when.withinM) && when.withinM > 0)) {
      return "条件付き命令:距離が不正です";
    }
    if (when.type === "strengthBelow" && !(when.threshold > 0 && when.threshold <= 1)) {
      return "条件付き命令:しきい値は0より大きく1以下にしてください";
    }
    if (then.pursue !== undefined) return "条件付き命令:追撃は使えません";
    if (then.counterattack && when.type !== "enemyDetected") return "条件付き命令:逆襲は「敵を探知したら」とだけ組めます";
    if (then.counterattack && then.waypoints !== undefined) return "条件付き命令:逆襲と経由点は同時に指定できません";
    const r = validateBody(then, rules);
    if (r) return `条件付き命令:${r}`;
  }
  return null;
}

/** 追撃の相手は、その陣営が知っている(撃破を確かめていない)敵でなければならない */
function validatePursuit(o: UnitOrder, units: Map<string, Unit>, intel: IntelState): string | null {
  if (o.pursue == null) return null;
  const side = units.get(o.unitId)!.side;
  const e = Object.values(intel[side]?.entries ?? {}).find((x) => x.contactId === o.pursue);
  if (!e || e.confirmedDestroyed) return "追撃する敵が見つかりません";
  return null;
}

function validateBody(o: OrderBody, rules: RulePack): string | null {
  if (o.pursue != null && o.waypoints !== undefined) return "追撃と経由点は同時に指定できません";
  if (o.waypoints?.some((p) => !Number.isFinite(p.x) || !Number.isFinite(p.y))) return "経由点の座標が不正です";
  if (o.facingOnArrival != null && !Number.isFinite(o.facingOnArrival)) return "正面方向が不正です";
  if (o.stance !== undefined && !(o.stance in rules.stances)) return `未定義の姿勢です: ${o.stance}`;
  return null;
}
