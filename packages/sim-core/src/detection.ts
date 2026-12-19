import { smokeVisionMultiplier } from "./blackpowder.js";
import { commanderEffect } from "./commanders.js";
import { altitudeBand, altitudeOf, isAirborne, isAirGroup } from "./air-groups.js";
import { isNaval, isShip } from "./naval.js";
import { subSignature, submerged } from "./sea/submarine.js";
import { trainingOf } from "./training.js";
import { armorNow, elementWeight } from "./armor.js";
import { unitClosestPoints } from "./frontage.js";
import { angleBetween, bearing, distance } from "./geometry.js";
import type { SimContext } from "./context.js";
import { fogLevel } from "./fog-density.js";
import { hasLineOfSight } from "./los.js";
import { effectiveStance, stanceOf, stanceSignature } from "./stance.js";
import type { Unit } from "./unit.js";

/** 0:未探知 / 1:反応あり(位置のみ) / 2:兵種判明 / 3:規模・装備判明 */
export type DetectionLevel = 0 | 1 | 2 | 3;

/** observer が target を探知できる距離(m) */
export function detectionRange(observer: Unit, target: Unit, ctx: SimContext): number {
  const { rules } = ctx;
  const obsStance = stanceOf(observer, rules);
  const tgtStance = stanceOf(target, rules);
  const obsBranch = ctx.branches.branches[observer.branch]!;
  const tgtTerrain = rules.terrain[ctx.terrain.terrainAt(target.pos)]!;
  const obsTerrain = rules.terrain[ctx.terrain.terrainAt(observer.pos)]!;
  // 艦艇どうしは、檣楼の見張りで遠くまで見える(陸の探知の基本距離の代わり)。
  // 空から見る航空隊は編制表の air.visionM、飛んでいる航空隊を見つけるのは airGroups.detectRangeM
  const obsAir = ctx.toes.toes[observer.toe]?.air;
  const base = obsAir
    ? (obsAir.visionM ?? rules.airGroups?.defaultVisionM ?? rules.detection.baseRangeM)
    : ctx.toes.toes[target.toe]?.air
      ? (rules.airGroups?.detectRangeM ?? rules.detection.baseRangeM)
      : rules.naval && isNaval(observer, ctx) && isNaval(target, ctx)
        ? rules.naval.surfaceDetectionRangeM
        : rules.detection.baseRangeM;
  // 夜の海戦:撃った艦は発砲の光(照明弾・探照灯も)で見える
  // 探照灯で照らされた艦も同じく遠くから見える
  // 燃えている艦(火災が3割を超える)も、暗い海で遠くから見える
  const flash = rules.naval?.flashRangeM !== undefined && (target.revealed || target.illuminated || (target.hull?.fire ?? 0) >= 0.3) && isNaval(observer, ctx) && isNaval(target, ctx) ? rules.naval.flashRangeM : 0;
  // 煙幕・スコールを通す見通し(空から見る・空を見るときは効かない)
  // 暗視・熱線映像の照準器:夜・霧・雨で落ちた視界と、煙幕を通す見通しを、照準器の下限まで戻す(rangeM で打ち切る)
  const sight = sightOf(observer, ctx);
  const obscured0 = ctx.obscurants?.length && !obsAir && !ctx.toes.toes[target.toe]?.air ? throughObscurants(observer.pos, target.pos, ctx.obscurants) : 1;
  const obscured = sight ? Math.max(obscured0, sight.obscurants) : obscured0;
  const vis = fogLevel(ctx).detectionRangeMultiplier * ctx.visibilityMultiplier;
  const seeing = sight && sight.visibility > vis ? sight.visibility : vis;
  const range = obscured * Math.max(
    flash,
    base *
    seeing *
    obsTerrain.observerVisionMultiplier *
    obsStance.visionMultiplier *
    obsBranch.visionMultiplier *
    trainingOf(observer, rules).visionMultiplier *
    commanderEffect(observer, "vision", ctx) *
    // 制圧された装甲はハッチを閉めるので、視界が落ちる
    (1 - observer.suppression * armorNow(observer, ctx) * rules.combat.armorSuppression.visionPenalty) *
    tgtTerrain.concealment *
    // 伏撃は、撃って位置が露呈している間は見つかりにくさが効かない。隠れていれば地形の掩蔽も効く
    stanceSignature(target, ctx) *
    (isInfiltrating(target, ctx) ? rules.night.infiltration.signatureMultiplier : 1) *
    shipSighting(observer, target, ctx, !!obsAir) *
    subSignature(target, ctx) *
    // 黒色火薬の硝煙(見る側・見られる側の煙の多いほう)
    smokeVisionMultiplier(observer, target, ctx),
  );
  // 対空の捜索電探(編制表の airSearchRadarM):飛んでいる航空隊を、視界によらずその距離まで見つける(低く飛ぶ機は水平線に隠れる)
  const tgtAir = isAirborne(target) ? ctx.toes.toes[target.toe]?.air : undefined;
  const airRadar = tgtAir && inAirSearchArc(observer, target, ctx) ? ctx.toes.toes[observer.toe]?.airSearchRadarM : undefined;
  const obsToe = ctx.toes.toes[observer.toe];
  const lowShare = tgtAir?.altitude === "low" && !obsToe?.airSearchLookDown ? (rules.airGroups?.lowAltitudeRadarShare ?? 0.15) : 1;
  // 機上の電探(編制表の air.radar。BVR2):飛んでいる機から飛んでいる敵の隊を、見上げ・見下ろしの距離まで
  const onboard = tgtAir && isAirborne(observer) && obsToe?.air?.radar ? (altitudeOf(target, ctx) === "low" ? obsToe.air.radar.lookDownM : obsToe.air.radar.lookUpM) : 0;
  // 命令で決めた高さの帯(airGroups.altitude。低空は水平線の下に隠れ、高空は遠くから見える)
  // 味方の電子妨害の機に守られている隊は、電探で捉えられる距離が縮む(AIR3)
  const band = tgtAir ? altitudeBand(target, "radarMultiplier", ctx) * (target.air?.jam ?? 1) : 1;
  const radarRange = Math.max(airRadar ? airRadar * lowShare * band : 0, onboard * band);
  // 照準器で戻した分は rangeM まで(能動式の赤外線は照らせる距離まで)。ふつうの目で見える距離は打ち切らない
  if (sight?.rangeM !== undefined && seeing > vis) {
    const plain = (range / seeing) * vis;
    return Math.max(radarRange, plain, Math.min(range, sight.rangeM));
  }
  return Math.max(radarRange, range);
}

/** 目標が対空の捜索電探の見る扇(編制表の airSearchArcDeg。部隊の向きが真ん中)の内か。扇がなければ全周 */
export function inAirSearchArc(observer: Unit, target: Unit, ctx: Pick<SimContext, "toes" | "rules">): boolean {
  const toe = ctx.toes.toes[observer.toe];
  // 壊れた電探の局(動かない施設)は、戦力が airGroups.siteRadarMinStrength を割ると対空の捜索電探が働かない(夜の直しで戻る)
  if (toe?.fixedSite && observer.strength < (ctx.rules.airGroups?.siteRadarMinStrength ?? 0)) return false;
  const arc = toe?.airSearchArcDeg;
  if (arc === undefined || arc >= 360) return true;
  return angleBetween(observer.facing, bearing(observer.pos, target.pos)) <= arc / 2;
}

/** 部隊の暗視・熱線映像の照準器(ルールパックの detection.sights。編制表の要素の sight のうち、いちばん視界を戻すもの。生きている要素だけ) */
export function sightOf(u: Unit, ctx: SimContext): { visibility: number; obscurants: number; rangeM?: number | undefined } | undefined {
  const sights = ctx.rules.detection.sights;
  if (!sights) return undefined;
  const toe = ctx.toes.toes[u.toe];
  if (!toe) return undefined;
  const w = elementWeight(u, ctx);
  let best: { visibility: number; obscurants: number; rangeM?: number | undefined } | undefined;
  for (const e of toe.elements) {
    if (!e.sight || (w && w(e) <= 0)) continue;
    const s = sights[e.sight];
    if (s && (!best || s.visibility > best.visibility)) best = s;
  }
  return best;
}

/**
 * 動いているかによる見つかりやすさ。艦(naval.sighting のあるとき)は速さ(航跡)で決め、海の上の艦から見るときは陸影にまぎれる分を掛ける。
 * それ以外は陸と同じ:動いている目標は見つかりやすい(止まって待つ側が先に見つける)
 */
function shipSighting(observer: Unit, target: Unit, ctx: SimContext, fromAir: boolean): number {
  const s = ctx.rules.naval?.sighting;
  if (!s || !isShip(target, ctx)) return target.route.length > 0 ? ctx.rules.detection.movingSignatureMultiplier : 1;
  // 航跡が効くのは暗いとき(夜・悪天候で視界が darkBelow 以下)。昼は止まった艦も檣楼・艦影で見える
  const knots = (target.speedMps ?? 0) * 1.943844;
  const dark = ctx.visibilityMultiplier <= s.darkBelow;
  let k = dark ? interpolate(s.wake, knots) : 1;
  // 夜の見張り(見る艦の編制表の ship.nightLookout)
  if (dark && !fromAir) k *= ctx.toes.toes[observer.toe]?.ship?.nightLookout ?? 1;
  if (s.landBackdrop && !fromAir && isNaval(observer, ctx) && landBehind(observer.pos, target.pos, s.landBackdrop.rangeM, ctx)) k *= s.landBackdrop.visualMultiplier;
  return k;
}

/** 電探がスコールを通す・スコールの中の目標を捉えるときの倍率(naval.smoke.squallRadarMultiplier。雨の反射でかすむ) */
function squallRadar(from: { x: number; y: number }, to: { x: number; y: number }, ctx: SimContext): number {
  const m = ctx.rules.naval?.smoke?.squallRadarMultiplier;
  if (m === undefined || !ctx.scenario.squalls.length) return 1;
  return throughObscurants(from, to, ctx.scenario.squalls.map((q) => ({ pos: { x: q.x, y: q.y }, radiusM: q.radiusM, multiplier: m }))) ;
}

/** 線分 from→to が通る雲の倍率の積(同じ倍率の雲が重なっても1つと数える) */
function throughObscurants(from: { x: number; y: number }, to: { x: number; y: number }, clouds: NonNullable<SimContext["obscurants"]>): number {
  const hit = new Set<number>();
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len2 = dx * dx + dy * dy;
  const minX = Math.min(from.x, to.x);
  const maxX = Math.max(from.x, to.x);
  const minY = Math.min(from.y, to.y);
  const maxY = Math.max(from.y, to.y);
  for (const c of clouds) {
    if (hit.has(c.multiplier)) continue;
    // 線分を囲む箱から雲の半径より離れた雲は通らない
    if (c.pos.x < minX - c.radiusM || c.pos.x > maxX + c.radiusM || c.pos.y < minY - c.radiusM || c.pos.y > maxY + c.radiusM) continue;
    const t = len2 > 0 ? Math.max(0, Math.min(1, ((c.pos.x - from.x) * dx + (c.pos.y - from.y) * dy) / len2)) : 0;
    if (Math.hypot(from.x + dx * t - c.pos.x, from.y + dy * t - c.pos.y) <= c.radiusM) hit.add(c.multiplier);
  }
  let k = 1;
  for (const m of hit) k *= m;
  return k;
}

function interpolate(table: { knots: number; multiplier: number }[], x: number): number {
  if (x <= table[0]!.knots) return table[0]!.multiplier;
  for (let i = 1; i < table.length; i++) {
    const a = table[i - 1]!;
    const b = table[i]!;
    if (x <= b.knots) return a.multiplier + ((b.multiplier - a.multiplier) * (x - a.knots)) / (b.knots - a.knots || 1);
  }
  return table[table.length - 1]!.multiplier;
}

/** 陸(水でない地形)のセルか */
function isLand(p: { x: number; y: number }, ctx: SimContext): boolean {
  return !ctx.rules.terrain[ctx.terrain.terrainAt(p)]?.water;
}

/** 見る位置から目標の向こう rangeM 以内に陸があるか(陸影) */
function landBehind(from: { x: number; y: number }, to: { x: number; y: number }, rangeM: number, ctx: SimContext): boolean {
  const d = distance(from, to);
  if (d <= 0) return false;
  const ux = (to.x - from.x) / d;
  const uy = (to.y - from.y) / d;
  const step = Math.max(100, ctx.terrain.cellSizeM / 2);
  for (let s = step; s <= rangeM; s += step) if (isLand({ x: to.x + ux * s, y: to.y + uy * s }, ctx)) return true;
  return false;
}

/** 間に陸のセルがあるか(電探の陰) */
function landBetween(from: { x: number; y: number }, to: { x: number; y: number }, ctx: SimContext): boolean {
  const d = distance(from, to);
  const step = Math.max(100, ctx.terrain.cellSizeM / 2);
  for (let s = step; s < d - step; s += step) if (isLand({ x: from.x + ((to.x - from.x) * s) / d, y: from.y + ((to.y - from.y) * s) / d }, ctx)) return true;
  return false;
}

/** 電探の届く距離(陸の近くの目標は反射にまぎれ、間に陸があれば届かない)。陸の上の目標(飛行場など)には陸の決まりを使わない */
function radarReach(observer: Unit, target: Unit, from: { x: number; y: number }, to: { x: number; y: number }, radar: number, ctx: SimContext): number {
  const land = ctx.rules.naval?.sighting?.radarLand;
  if (!land || !isNaval(target, ctx) || isLand(to, ctx)) return radar;
  if (land.blocks && landBetween(from, to, ctx)) return 0;
  const near = ctx.terrain.distanceToTerrain(to, (id) => !ctx.rules.terrain[id]?.water, land.nearLandM);
  return Number.isFinite(near) ? radar * land.clutterMultiplier : radar;
}

/** 浸透移動中か(夜間フェイズに、夜間行動命令を受けて行軍で動いている) */
export function isInfiltrating(u: Unit, ctx: SimContext): boolean {
  return ctx.phase === "night" && u.moveMode === "march" && u.route.length > 0 && (ctx.nightActors?.has(u.id) ?? false);
}

export function detectionLevel(observer: Unit, target: Unit, ctx: SimContext): DetectionLevel {
  // 潜水艦:潜っていれば電探では見えず、深深度は目でも見えない。探信儀で探知したか、雷撃で知られた陣営には位置が分かる
  if (target.sub && observer.side !== target.side) {
    const known: DetectionLevel = target.sub.known?.includes(observer.side) ? 1 : 0;
    if (submerged(target)) return Math.max(known, target.sub.depth === "periscope" ? visualLevel(observer, target, ctx) : 0) as DetectionLevel;
  }
  // 潜っている潜水艦からは、潜望鏡深度なら目で(電探なし)、深深度なら何も見えない(聴音で分かることは入れない)
  if (submerged(observer)) return observer.sub!.depth === "periscope" ? visualLevel(observer, target, ctx) : 0;
  // 航空隊:基地で待っている間は見つけられず、見張りもしない(母艦・飛行場が見張る)
  const tAir = isAirGroup(target, ctx);
  if (tAir && !isAirborne(target)) return 0;
  if (isAirGroup(observer, ctx) && !isAirborne(observer)) return 0;
  const eyes = visualLevel(observer, target, ctx);
  // 電探:探知距離までの艦艇・飛んでいる航空隊は、夜・天候の視界によらず位置(反応)だけは分かる
  // 動力の止まった艦は電探を使えない
  const radar = (observer.shipDamage?.powerOut ?? 0) > 0 || (observer.hull?.powerOutSec ?? 0) > 0 || observer.hull?.radarOut ? undefined : ctx.toes.toes[observer.toe]?.radarRangeM;
  if (eyes === 0 && radar !== undefined && (isNaval(target, ctx) || tAir)) {
    const [from, to] = unitClosestPoints(observer, target, ctx);
    const d = distance(from, to);
    const reach = radar * squallRadar(from, to, ctx);
    if (d <= reach && (isAirGroup(target, ctx) || d <= radarReach(observer, target, from, to, reach, ctx))) return 1;
  }
  return eyes;
}

function visualLevel(observer: Unit, target: Unit, ctx: SimContext): DetectionLevel {
  const range = detectionRange(observer, target, ctx);
  // 距離と見通しは、帯(正面幅)の上でいちばん近い点どうしで測る
  const [from, to] = unitClosestPoints(observer, target, ctx);
  const d = distance(from, to);
  const { detection } = ctx.rules;
  if (d > range) return 0;
  // 見通しがなければ見えない(丘・森・町の向こう)。空から見る・空を見るときは見通しを問わない
  if (!isAirGroup(observer, ctx) && !isAirGroup(target, ctx) && !hasLineOfSight(from, to, ctx)) return 0;
  if (d <= range * detection.fullyIdentifiedRatio) return 3;
  if (d <= range * detection.typeIdentifiedRatio) return 2;
  if (d <= range) return 1;
  return 0;
}
