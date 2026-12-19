import type { HqCommand } from "./hq.js";
import type { SimContext } from "./context.js";
import type { AirForce } from "./airops/rules.js";
import { inRange, sortiesPerAircraftPerDay, squadronSpec } from "./airops/plan.js";
import { toeIndirectMaxRange } from "./toe.js";

/**
 * 支援ポイント(ユーザー判断 2026-12。前の指揮ポイントの作り直し):
 * 部隊への命令はポイントを使わず、砲撃・航空の要請・近接航空支援・艦砲射撃・空挺降下・伏撃班・橋の爆破と修理などの
 * 支援だけが1つずつ使う。斥候・撤退・工兵の作業は使わない。
 * 陣営ごとに1ターンにシナリオの rules.commandPoints だけ増え、使わなかった分は上限なく持ち越す。
 * 特に優勢な陣営(艦砲射撃の厚い上陸など)は rules.supportPointsStart で始めの持ち点を多めにする。
 * rules.commandPoints に書かれていない陣営は無制限
 */
export function supportCost(c: HqCommand): number {
  switch (c.type) {
    case "patrol":
    case "retreat":
    case "layMines":
    case "buildObstacle":
    case "continueObstacle":
    case "breachObstacle":
    case "bridgeRiver":
    case "airFighterUse":
    case "recallAmbushTeam":
      return 0;
    default:
      return 1;
  }
}

/** このターンに使える支援ポイント(持ち越し + このターンの分)。無制限なら undefined */
export function supportAvailable(
  bank: Readonly<Record<string, number>> | undefined,
  side: string,
  ctx: Pick<SimContext, "scenario">,
): number | undefined {
  const income = ctx.scenario.commandPoints[side];
  if (income === undefined) return undefined;
  return (bank?.[side] ?? ctx.scenario.supportPointsStart?.[side] ?? 0) + income;
}

/** 霧の情報(持ち越しの supportBank)から、このターンに使える支援ポイント。無制限なら undefined */
export function supportAvailableForView(view: { side: string; supportBank?: number }, ctx: Pick<SimContext, "scenario">): number | undefined {
  return supportAvailable(view.supportBank !== undefined ? { [view.side]: view.supportBank } : undefined, view.side, ctx);
}

/** 支給量を数えるのに要るシナリオの部分(読み込む前のファイルの形でも、読み込んだ後の形でもよい) */
export interface SupportSource {
  /** 盤上の部隊と増援(陣営と編制表) */
  units: readonly { side: string; toe: string }[];
  airForces?: readonly AirForce[] | undefined;
  /** 前の空(陣営ごと) */
  air?: Readonly<Record<string, { strike?: { groups: number } | undefined; fighters?: { groups: number } | undefined; airlift?: { sortiesPerDay: number } | undefined }>> | undefined;
  naval?: Readonly<Record<string, { gunfire: { missionsPerDay: number } }>> | undefined;
  /** 夜のターン(everyTurns があれば、1日の昼のターンは everyTurns − 1 まで) */
  night?: { everyTurns?: number | undefined } | null | undefined;
}

/** 偵察・空輸の要請は、どれだけ機があっても1日にこれだけと数える(写真偵察は地図全体を撮る・空輸は足りない分だけ) */
const ONCE_A_DAY_MISSIONS = ["recon", "airlift"];

/**
 * 陣営が昼の1ターンに支援を出し切ったときの回数(支給量の物差し。ユーザー判断 2026-12:1ターンの支給はこの半分)。
 * - 砲兵の部隊(間接射撃の武器を持ち、兵科が土地を押さえない。増援を含む):1部隊が1ターンに1回
 * - 航空司令部の飛行隊:攻撃の要請に回せる機(武装偵察に出す分を除く)× 1機が1日に出られる回数 ÷ 編隊の機数 ÷ 昼のターン数。
 *   偵察・空輸の飛行隊は1日に1回。行動半径の外の飛行隊は0。戦場に回ってくる機は allotment の真ん中
 * - 前の空:攻撃機・戦闘機の編隊 × 1日の出撃枠と空輸の回数 ÷ 昼のターン数
 * - 艦砲射撃:1日の回数 ÷ 昼のターン数
 * 空挺降下は1回きりなので数えない(始めの持ち点にする)。伏撃班・橋の爆破と修理はめったに使わないので数えない
 */
export function supportActionsPerTurn(side: string, src: SupportSource, ctx: Pick<SimContext, "rules" | "branches" | "weapons" | "toes">): number {
  const turnMinutes = (ctx.rules.time?.turnSeconds ?? 3600) / 60;
  const flyingDay = ctx.rules.airOps?.flyingDayMinutes ?? 720;
  const every = src.night?.everyTurns;
  const dayTurns = Math.max(1, Math.min(flyingDay / turnMinutes, every !== undefined ? every - 1 : Infinity));
  const art = src.units.filter((u) => {
    if (u.side !== side) return false;
    const toe = ctx.toes.toes[u.toe];
    return !!toe && (ctx.branches.branches[toe.branch]?.holdingMultiplier ?? 1) < 1 && toeIndirectMaxRange(toe, ctx.weapons) > 0;
  }).length;
  let perDay = 0;
  const actx = ctx as SimContext;
  for (const force of src.airForces ?? []) {
    if (force.side !== side) continue;
    const allot = force.allotment ? (force.allotment.min + force.allotment.max) / 2 : 1;
    for (const sq of force.squadrons) {
      const spec = squadronSpec(force, sq.id, actx);
      const missions: readonly string[] = spec.role?.missions ?? [];
      if (!inRange(force, sq.id, actx)) continue;
      if (missions.includes("support")) {
        const share = missions.includes("armedRecon") ? (ctx.rules.airOps?.armedRecon?.reserveShare ?? 1) : 1;
        perDay += (sq.aircraft * allot * share * sortiesPerAircraftPerDay(force, sq.id, actx)) / (spec.role?.flightSize ?? 4);
      } else if (missions.some((m) => ONCE_A_DAY_MISSIONS.includes(m))) {
        perDay += 1;
      }
    }
  }
  const legacy = src.air?.[side];
  if (legacy) {
    const spg = ctx.rules.air?.sortiesPerGroupPerDay ?? 0;
    perDay += ((legacy.strike?.groups ?? 0) + (legacy.fighters?.groups ?? 0)) * spg + Math.min(1, legacy.airlift?.sortiesPerDay ?? 0);
  }
  perDay += src.naval?.[side]?.gunfire.missionsPerDay ?? 0;
  return art + perDay / dayTurns;
}

/** 1ターンの支給(出し切ったときの回数の3分の1、四捨五入、最低1。ユーザー判断 2026-12 で半分から絞った) */
export function supportIncome(actionsPerTurn: number): number {
  return Math.max(1, Math.round(actionsPerTurn / 3));
}
