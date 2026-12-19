import type { SimContext } from "./context.js";
import { distance, type Vec2 } from "./geometry.js";
import type { AmbushTeamOrder } from "./hq.js";
import { ambushTeamId } from "./hq.js";
import { planRoute } from "./pathfinding.js";
import { ambushStanceId } from "./stance.js";
import { mobilityOf } from "./supply.js";
import { cloneUnit, type Unit } from "./unit.js";

/**
 * 伏撃班(ユーザー判断 2026-12、docs/research/ambush.md の7)。
 * 史実の伏撃は中隊1つほどが十数分撃つもので、連隊がまるごと隠れて待つものではない。そこで連隊・大隊の部隊から戦力の一部を
 * 分けて、前の森・町に出す。伏撃班は親と同じ編制表の駒で、戦力を分けただけ(損耗の数え方・火力はそのまま割合で合う)。
 * 命令は受けず、着くと伏撃の姿勢で待ち、撃ち合いを始めて returnAfterMinutes 経つか、親が離れる・潰走すると親に戻る。
 * 親が倒れた伏撃班は、独立した部隊として残る(命令を受けられる)
 */

export type AmbushTeamEvent =
  | { t: number; unitId: string; type: "ambushTeamOut"; of: string }
  | { t: number; unitId: string; type: "ambushTeamReturned"; into: string }
  | { t: number; unitId: string; type: "ambushTeamRecalled"; into: string };

/**
 * 伏撃班を親から分けて出す。親の戦力を share だけ減らし、同じ編制表で戦力 share の駒を親の位置に作る。
 * 地点まで展開したまま(戦闘移動)歩き、着くまでは標準の姿勢。地点へ道がなければ出さない(null)
 */
export function spawnAmbushTeam(o: AmbushTeamOrder, parent: Unit, ctx: SimContext, t: number): { team: Unit; event: AmbushTeamEvent } | null {
  const rule = ctx.rules.combat.ambush?.team;
  if (!rule || parent.strength <= 0) return null;
  const strength = parent.strength * rule.share;
  const base: Unit = { ...cloneUnit(parent), id: ambushTeamId(parent.id) };
  const team: Unit = {
    ...base,
    strength,
    stance: ctx.rules.defaultStance,
    pendingStance: null,
    stanceTurns: 0,
    formation: "deployed",
    deployProgressSec: ctx.deploySeconds ?? ctx.turnSeconds,
    moveMode: "combat",
    entrenchment: 0,
    route: [],
    conditional: null,
    facingOnArrival: parent.facing,
    deployAfterStop: false,
    inContactWith: [],
    revealed: false,
    ambushTeam: { of: parent.id, at: { ...o.target } },
  };
  for (const k of ["pursuing", "stanceChangeSec", "crowding", "encircle", "encircledTurns", "limberSec", "obstacleHaltSec", "releasedFrom", "wireEnd"] as const) delete (team as Partial<Unit>)[k];
  const route = planRoute(parent.pos, [o.target], "combat", ctx, mobilityOf(team, ctx), parent.side);
  if (!route) return null;
  team.route = route;
  parent.strength -= strength;
  return { team, event: { t, unitId: team.id, type: "ambushTeamOut", of: parent.id } };
}

/** 撃ち合い(撃った・撃たれた)に入った伏撃班の、撃ち合いを始めた時刻を覚える */
export function noteAmbushTeamFire(results: readonly { attackerId: string; targetId: string }[], byId: ReadonlyMap<string, Unit>, t: number): void {
  for (const r of results) {
    for (const id of [r.attackerId, r.targetId]) {
      const u = byId.get(id);
      if (u?.ambushTeam && !u.ambushTeam.merged && u.ambushTeam.firedSec === undefined) u.ambushTeam.firedSec = t;
    }
  }
}

/**
 * 小ステップの始めの伏撃班の世話:着いた班は伏撃の姿勢に入る(切替を待たない)。撃ち合いから returnAfterMinutes 経った・
 * 親が leashM より離れた・班か親が潰走した班は、親に戻る。親が倒れた班は独立した部隊になる
 */
export function ambushTeamUpkeep(units: readonly Unit[], byId: ReadonlyMap<string, Unit>, t: number, ctx: SimContext): AmbushTeamEvent[] {
  const rule = ctx.rules.combat.ambush?.team;
  const ambushId = ambushStanceId(ctx.rules);
  const out: AmbushTeamEvent[] = [];
  for (const team of units) {
    const at = team.ambushTeam;
    if (!at || at.merged || team.strength <= 0) continue;
    const parent = byId.get(at.of);
    if (!rule || !ambushId || !parent || parent.strength <= 0) {
      delete team.ambushTeam;
      continue;
    }
    const due = at.firedSec !== undefined && t - at.firedSec >= rule.returnAfterMinutes * 60;
    const home = at.recalled === true && distance(parent.pos, team.pos) <= rule.recallMergeM;
    if (due || home || team.routed || parent.routed || distance(parent.pos, team.pos) > rule.leashM) {
      mergeAmbushTeam(team, parent);
      out.push({ t, unitId: team.id, type: "ambushTeamReturned", into: parent.id });
      continue;
    }
    if (at.recalled) {
      // 回収中:着いたのに親が動いていれば、今の親の位置へ引き直す
      if (team.route.length === 0) recallAmbushTeam(team, parent, ctx);
      continue;
    }
    if (team.route.length === 0 && team.stance !== ambushId) {
      team.stance = ambushId;
      team.pendingStance = null;
      team.stanceTurns = 0;
      if (team.facingOnArrival !== null) team.facing = team.facingOnArrival;
    }
  }
  return out;
}

/**
 * 伏撃班の回収(司令部コマンド recallAmbushTeam):伏撃の姿勢をやめ、親の今の位置へ展開したまま歩かせる。
 * 道がなければ回収の印だけ付ける(親が近づけば合流する)。出していない班なら false
 */
export function recallAmbushTeam(team: Unit, parent: Unit, ctx: SimContext): boolean {
  const at = team.ambushTeam;
  if (!at || at.merged || team.strength <= 0) return false;
  at.recalled = true;
  team.stance = ctx.rules.defaultStance;
  team.pendingStance = null;
  team.stanceTurns = 0;
  team.moveMode = "combat";
  team.route = planRoute(team.pos, [parent.pos], "combat", ctx, mobilityOf(team, ctx), team.side) ?? [];
  return true;
}

/** 伏撃班を親に戻す(戦力を足し戻し、士気・弾薬などは戦力の重みで混ぜる)。班は戦力0の merged になり、ターンの終わりに盤から除く */
export function mergeAmbushTeam(team: Unit, parent: Unit): void {
  const a = parent.strength;
  const b = team.strength;
  const total = a + b;
  if (total > 0) {
    const mix = (x: number, y: number) => (x * a + y * b) / total;
    parent.morale = mix(parent.morale, team.morale);
    parent.suppression = mix(parent.suppression, team.suppression);
    parent.ammo = mix(parent.ammo, team.ammo);
    parent.fuel = mix(parent.fuel, team.fuel);
    parent.fatigue = mix(parent.fatigue, team.fatigue);
  }
  parent.strength = Math.min(1, total);
  team.strength = 0;
  team.ambushTeam = { ...team.ambushTeam!, merged: true };
}

/** 試合の終わり:まだ出ている伏撃班を親に戻し、盤から除く(戦役へ持ち越すのは親の部隊だけ) */
export function foldAmbushTeams(units: Unit[]): Unit[] {
  const byId = new Map(units.map((u) => [u.id, u]));
  for (const u of units) {
    const parent = u.ambushTeam && !u.ambushTeam.merged ? byId.get(u.ambushTeam.of) : undefined;
    if (parent && parent.strength > 0 && u.strength > 0) mergeAmbushTeam(u, parent);
  }
  return units.filter((u) => !u.ambushTeam?.merged);
}

/** 伏撃班の行き先(地図の印・AI の見積もりに使う) */
export function ambushTeamTarget(u: Pick<Unit, "ambushTeam">): Vec2 | undefined {
  return u.ambushTeam && !u.ambushTeam.merged ? u.ambushTeam.at : undefined;
}
