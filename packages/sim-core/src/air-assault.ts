import { antiAirAt } from "./antiair.js";
import { saturatedFlak } from "./airops/flights.js";
import type { SimContext } from "./context.js";
import { bearing, distance, type Vec2 } from "./geometry.js";
import { terrainSpeed } from "./pathfinding.js";
import type { Unit } from "./unit.js";

/**
 * 空中機動(CW3c。ルールパックの airAssault、docs/research/cold-war.md の9):編制表の特技 airmobile の陸の部隊を、
 * ヘリコプターで降着地点へ運ぶ(このターンの始め。運び込むだけで、拾い上げは入れない)。
 * 道中と降着地点のまわりの敵の対空砲火(低い所の帯)と、敵のそばでの乗り降りで戦力を失い、降りると制圧・士気の打撃を受けて展開途中から始まる
 */

/** このターンに運ぶ部隊(司令部コマンド airAssault を受け付けたもの) */
export interface AirAssaultOrder {
  side: string;
  unitId: string;
  target: Vec2;
}

export type AirAssaultEvent = {
  t: number;
  side: string;
  type: "airAssaultLanded";
  unitId: string;
  at: Vec2;
  /** 失った戦力(元の戦力に対する割合) */
  strengthLoss: number;
  /** 降着地点のそばに敵がいた */
  hot: boolean;
};

/** 編制表の特技から見て空輸できる部隊か(特技 airmobile。艦・航空隊は除く) */
export function airAssaultCapable(toeId: string, ctx: SimContext): boolean {
  const toe = ctx.toes.toes[toeId];
  return !!ctx.rules.airAssault && !!toe && !toe.ship && !toe.air && !toe.naval && (toe.specialties ?? []).includes("airmobile");
}

/** 空輸を受け付けられない理由(受け付けられれば null)。夜・暗い時間かは呼ぶ側で調べる */
export function airAssaultError(
  side: string,
  unitId: string,
  target: Vec2,
  units: ReadonlyMap<string, Unit>,
  ctx: SimContext,
  queued: readonly AirAssaultOrder[] = [],
): string | null {
  const rule = ctx.rules.airAssault;
  if (!rule) return "この時代のルールでは空中機動を使えません";
  const u = units.get(unitId);
  if (!u || u.strength <= 0) return "存在しない部隊です";
  if (u.side !== side) return "自陣営の部隊ではありません";
  if (!airAssaultCapable(u.toe, ctx)) return "この部隊は空中機動の部隊ではありません";
  if (u.ambushTeam) return "伏撃班は運べません";
  if (u.routed) return "潰走中の部隊は運べません";
  if (u.strength < 0.2) return "戦力が少なすぎて運べません";
  if (queued.some((q) => q.unitId === unitId)) return "この部隊はもう空輸を頼んでいます";
  const { x, y } = target;
  if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || y < 0 || x > ctx.terrain.widthM || y > ctx.terrain.heightM) return "降着地点が地図の外です";
  if (distance(u.pos, target) > rule.rangeM) return `部隊から ${Math.round(rule.rangeM / 1000)}km の内で選んでください`;
  if (terrainSpeed(ctx.terrain.terrainAt(target), "foot", ctx) <= 0) return "降着地点は降りられない地形です";
  return null;
}

/** 道中の平均と降着地点の、敵の対空の力(低い所の帯。飽和させた後) */
export function airAssaultFlak(side: string, from: Vec2, to: Vec2, enemies: readonly Unit[], ctx: SimContext): { path: number; lz: number } {
  const rule = ctx.rules.airAssault!;
  const fallback = ctx.rules.airOps?.flight.flakRadiusM ?? 2500;
  const at = (p: Vec2) => saturatedFlak(enemies.filter((e) => e.side !== side && e.strength > 0).reduce((s, e) => s + antiAirAt(e, p, ctx, fallback, "low"), 0), rule.flakSaturation);
  const samples = [0.25, 0.5, 0.75].map((k) => at({ x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k }));
  return { path: samples.reduce((a, b) => a + b, 0) / samples.length, lz: at(to) };
}

/**
 * 運ぶ:部隊を降着地点へ移し、失う戦力と降りたときの打撃を付ける。enemies はこのターンの始めの配置(処理の順で後から運ぶ側だけ不利にならないように)
 */
export function executeAirAssault(o: AirAssaultOrder, u: Unit, enemies: readonly Unit[], ctx: SimContext, t: number): AirAssaultEvent {
  const rule = ctx.rules.airAssault!;
  const from = { ...u.pos };
  const flak = airAssaultFlak(o.side, from, o.target, enemies, ctx);
  const near = (p: Vec2, r: number) => enemies.some((e) => e.side !== o.side && e.strength > 0 && distance(e.pos, p) <= r);
  const hot = near(o.target, rule.enemyNearM);
  let loss = Math.min(rule.maxLoss, (flak.path + flak.lz) * rule.flakLossScale);
  if (hot) loss += rule.enemyNearLoss;
  if (near(from, rule.pickupClearM)) loss += rule.enemyNearLoss;
  loss = Math.min(1, loss);
  const before = u.strength;
  u.strength = Math.max(0.05, u.strength * (1 - loss));
  u.facing = bearing(from, o.target);
  u.pos = { ...o.target };
  u.route = [];
  delete u.pursuing;
  u.formation = "deploying";
  u.deployProgressSec = 0;
  u.entrenchment = 0;
  u.dugInSeconds = 0;
  u.suppression = Math.min(1, u.suppression + rule.suppression + (hot ? rule.hotSuppression : 0));
  u.morale = Math.max(0, u.morale - rule.moraleLoss);
  return { t, side: o.side, type: "airAssaultLanded", unitId: u.id, at: { ...o.target }, strengthLoss: before > 0 ? 1 - u.strength / before : 0, hot };
}
