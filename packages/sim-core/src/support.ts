import type { HqCommand } from "./hq.js";
import type { SimContext } from "./context.js";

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
