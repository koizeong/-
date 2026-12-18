import { screenDamageMultiplier, smokeFireMultiplier } from "./blackpowder.js";
import { commanderEffect, commandersOf } from "./commanders.js";
import { crowdingFirepower, crowdingIndirectDamageTaken } from "./crowding.js";
import { antiAirGroundFireMultiplier } from "./antiair.js";
import { isAirGroup } from "./air-groups.js";
import type { Weapon } from "./weapon.js";
import type { Toe, ToeElement } from "./toe.js";
import { canEngage } from "./identify.js";
import { addShipDamage, gunneryShares, gunsLeftMultiplier, powerOut, shipGunnery, usesGunnery, type GunneryResult } from "./gunnery.js";
import { hasTorpedoes, isNaval, isShip, navalFireMultipliers, shipFireToe } from "./naval.js";
import { usesTorpedoRun } from "./torpedo.js";
import { applySplitLoss, armoredDamageFraction, armorNow, elementWeight } from "./armor.js";
import { fireLaneOpen, laneBlockers } from "./line-of-fire.js";
import { moraleCeiling } from "./morale.js";
import { controlledFire, disorderDamageTakenMultiplier, disorderFirepowerMultiplier, disorderOf, openFireRangeM, supported, volleyMultiplier, type VolleyState } from "./linear.js";
import type { SimContext } from "./context.js";
import { trainingLevelId, trainingOf } from "./training.js";
import { fatigueFirepowerMultiplier } from "./fatigue.js";
import { detectionLevel } from "./detection.js";
import { armoredAspect, attackAspect, type Aspect } from "./facing.js";
import { frontageOf, unitClosestPoints, unitDistance } from "./frontage.js";
import { distance } from "./geometry.js";
import type { Rng } from "./rng.js";
import { effectiveStance, stanceOf } from "./stance.js";
import { toeArmorPlates, toeDirectMaxRange, toeFire, toeHasPenetration, toeHitPoints } from "./toe.js";
import { canAttack, type Unit } from "./unit.js";

export interface FireResult {
  attackerId: string;
  targetId: string;
  /** 直接射撃なら攻撃された面。間接射撃は向きの倍率がかからないので "indirect" */
  aspect: Aspect | "indirect";
  /** 目標の耐久に対する損害の割合(ゲージへの振り分け前) */
  damage: number;
  /** 士気への打撃の倍率(夜襲など。省略は1) */
  moraleMultiplier?: number;
  /** 戦力への損害だけにかける倍率(続けての砲撃。制圧・士気には効かない。省略は1) */
  strengthMultiplier?: number;
  /** 制圧への効きの倍率(武器の制圧のしやすさ。省略は1) */
  suppressionMultiplier?: number;
  /** 損害のうち、装甲の部分に当たる割合(装甲と非装甲を分けて持つ目標だけ) */
  armoredFraction?: number;
  /** この射撃にだけかかった倍率(撃たれた面・後手の一撃・伏撃の初撃・夜襲・戦闘移動中の射撃・戦闘正面幅。画面用) */
  situational?: Factor[];
  /** 魚雷を撃った(艦艇の戦隊。撃ち尽くしまでの時間を数える) */
  torpedo?: boolean;
  /** 斉射の武器で撃った(combat.volley。装填の乱れを数える) */
  volley?: boolean;
  /** 再生の描き分け:装填して待った最初の斉射・操典どおりのそろった斉射・ばらばらの射撃(斉射の武器のときだけ) */
  fireStyle?: "first" | "volley" | "atWill";
  /** 砲戦の命中(1隻ずつの艦どうし。当たった数・抜けた数と、起こした火災・浸水・砲の損失) */
  shipHits?: GunneryResult;
}

/**
 * 損害の計算にかかっている倍率の1つ(画面で「いま効いている補正」を見せるため)。
 * value が1の要因は並べない
 */
export interface Factor {
  /** 種類(画面の色分け・まとめに使う) */
  id: string;
  /** 画面に出す名前(ルールパックの名前から) */
  label: string;
  value: number;
  /** 直接射撃にだけかかる(砲撃・空襲にはかからない) */
  directOnly?: boolean;
  /** 砲撃・空襲にだけかかる(直接射撃にはかからない) */
  indirectOnly?: boolean;
}

export interface UnitModifiers {
  /** 撃つ力にかかる倍率(戦力そのものは除く) */
  firepower: Factor[];
  /** 撃たれたときに受ける損害にかかる倍率(撃たれる面・夜襲など撃つ側で決まるものは除く) */
  damageTaken: Factor[];
  /** 損耗による士気の上限(休んでもここまでしか戻らない) */
  moraleCeiling: number;
  /** 今の装甲化率(装甲と非装甲を分けて持つ編制表は、残っている部分の割合で変わる) */
  armor: number;
  /** 命令が効き始めるまでの遅れ(分。練度による) */
  orderDelayMinutes: number;
  /** 続けての砲撃で、砲撃で失う戦力にかかる倍率(combat.repeatedBombardment。前のターンに砲撃を受けた部隊だけ) */
  repeatedBombardment?: number;
}

/** 倍率の積 */
export function factorProduct(fs: readonly Factor[], opts: { indirect?: boolean } = {}): number {
  return fs.reduce((p, f) => ((opts.indirect && f.directOnly) || (!opts.indirect && f.indirectOnly) ? p : p * f.value), 1);
}

const pct = (x: number) => `${Math.round(x * 100)}%`;
/** value が1でなければ足す */
function push(out: Factor[], id: string, label: string, value: number, directOnly?: boolean) {
  if (Math.abs(value - 1) < 1e-9) return;
  out.push(directOnly ? { id, label, value, directOnly } : { id, label, value });
}

/** 撃つ側の、その時々の状態から決まる火力の倍率(戦力・このステップの移動・相手ごとの倍率は除く) */
export function firepowerFactors(a: Unit, ctx: SimContext): Factor[] {
  const { rules } = ctx;
  const out: Factor[] = [];
  const st = stanceOf(a, rules);
  push(out, "stance", st.name, st.firepowerMultiplier);
  // 艦は乗員の動揺(naval.crew)。陸の動揺の火力の倍率の代わり
  const shipCrew = rules.naval && ctx.toes.toes[a.toe]?.naval ? rules.naval.crew : null;
  // 1隻ずつの艦は撃たれて伏せることはない。ゲージの制圧は火災の煙(照準が乱れる)だけを表す。弾は砲の群れの数で数える(陸の弾薬切れはない)
  const single = !!ctx.toes.toes[a.toe]?.ship && !!rules.naval?.gunnery;
  push(out, "suppression", single ? `火災の煙 ${pct(a.suppression)}` : `制圧 ${pct(a.suppression)}`, suppressionFirepowerMultiplier(a, ctx));
  if (a.ammo <= 0 && !single) push(out, "ammo", "弾薬切れ", rules.supply.outOfAmmoFirepowerMultiplier);
  if (a.morale < rules.morale.shakenBelow) push(out, "shaken", "動揺", shipCrew ? shipCrew.shakenAccuracyMultiplier : rules.morale.shakenFirepowerMultiplier);
  push(out, "fatigue", `疲労 ${pct(a.fatigue)}`, fatigueFirepowerMultiplier(a, ctx));
  const tr = trainingOf(a, rules);
  push(out, "training", tr.name, tr.firepowerMultiplier);
  const pl = rules.naval?.gunnery?.powerLoss;
  if (pl && powerOut(a)) push(out, "powerOut", "動力停止(各砲塔の照準)", pl.accuracyMultiplier);
  push(out, "commander", commanderLabel(a, ctx), commanderEffect(a, "firepower", ctx));
  push(out, "disorder", `隊形の乱れ ${pct(disorderOf(a))}`, disorderFirepowerMultiplier(a, ctx));
  push(out, "crowding", "密集(味方が射線をふさぐ)", crowdingFirepower(a, ctx));
  if (a.ambushedSec && rules.combat.ambush) push(out, "ambushed", "伏撃を受けた混乱", rules.combat.ambush.firepowerMultiplier);
  if (a.ambushBrokenSec && rules.combat.ambush?.broken) push(out, "ambushBroken", "伏撃を強襲で崩された", rules.combat.ambush.broken.firepowerMultiplier);
  push(out, "antiAirRole", "防空の配置(地上は控えめに撃つ)", antiAirGroundFireMultiplier(a, ctx));
  return out;
}

/** 補正の札の「指揮官」の名前(部隊・上級部隊の指揮官) */
function commanderLabel(u: Unit, ctx: SimContext): string {
  const names = commandersOf(u, ctx).map((c) => c.commander.name);
  return `指揮官(${names.join("・")})`;
}

/** 撃たれる側の、その時々の状態から決まる受ける損害の倍率(撃たれる面・夜襲は除く) */
export function damageTakenFactors(t: Unit, ctx: SimContext): Factor[] {
  const { rules } = ctx;
  const c = rules.combat;
  const out: Factor[] = [];
  // 艦には士気・隊形・陣地・姿勢による受ける損害の倍率をかけない(装甲は乗員の士気で薄くならない)
  if (rules.naval && ctx.toes.toes[t.toe]?.naval) {
    push(out, "commander", commanderLabel(t, ctx), commanderEffect(t, "damageTaken", ctx));
    return out;
  }
  push(out, "entrenchment", `陣地 ${t.entrenchment}`, c.entrenchmentDamageTaken[t.entrenchment - rules.entrenchment.minLevel]!);
  push(out, "formation", t.routed && c.routedFormationDamageTaken !== undefined ? "潰走(散り散り)" : (FORMATION_NAME[t.formation] ?? t.formation), formationDamageTaken(t, ctx));
  const terrain = rules.terrain[ctx.terrain.terrainAt(t.pos)]!;
  push(out, "terrain", terrain.name, terrain.damageTakenMultiplier);
  const st = stanceOf(t, rules);
  push(out, "stance", st.name, st.damageTakenMultiplier);
  push(out, "morale", t.routed ? "潰走" : "動揺", moraleStateDamageTaken(t, ctx));
  const br = ctx.branches.branches[t.branch]!;
  push(out, "branch", br.name, br.directDamageTakenMultiplier, true);
  push(out, "commander", commanderLabel(t, ctx), commanderEffect(t, "damageTaken", ctx));
  push(out, "disorder", `隊形の乱れ ${pct(disorderOf(t))}`, disorderDamageTakenMultiplier(t, ctx));
  if (t.ambushBrokenSec && rules.combat.ambush?.broken) push(out, "ambushBroken", "伏撃を強襲で崩された", rules.combat.ambush.broken.damageTakenMultiplier);
  const crowd = crowdingIndirectDamageTaken(t, ctx);
  if (Math.abs(crowd - 1) > 1e-9) out.push({ id: "crowding", label: "密集(砲撃・空襲の的)", value: crowd, indirectOnly: true });
  return out;
}

const FORMATION_NAME: Record<string, string> = { column: "縦隊", deploying: "展開中", deployed: "展開" };

/** 部隊にいま効いている補正(画面用) */
export function unitModifiers(u: Unit, ctx: SimContext): UnitModifiers {
  const rb = ctx.rules.combat.repeatedBombardment;
  return {
    firepower: firepowerFactors(u, ctx),
    damageTaken: damageTakenFactors(u, ctx),
    moraleCeiling: moraleCeiling(u, ctx),
    armor: armorNow(u, ctx),
    orderDelayMinutes: trainingOf(u, ctx.rules).orderDelayMinutes,
    ...(rb && (u.shelledTurns ?? 0) > 0 ? { repeatedBombardment: rb.strengthMultiplier } : {}),
  };
}

export interface GaugeChange {
  strength: number;
  suppression: number;
  morale: number;
}

/**
 * 制圧による火力の倍率。装甲化率が高いほど落ちにくい(ハッチを閉めても撃てる)。
 * その代わり装甲は、制圧されると視界が大きく落ちる(detection.ts)
 */
export function suppressionFirepowerMultiplier(u: Unit, ctx: SimContext): number {
  const c = ctx.rules.combat;
  const armor = armorNow(u, ctx);
  return 1 - u.suppression * c.suppressionFirepowerPenalty * (1 - armor * c.armorSuppression.firepowerRelief);
}

/**
 * 後手からの一撃(反撃の好機)の倍率。前のターンに動かなかった部隊が、このターンに動いて(反撃に出て)、
 * 前のターンに前進していた敵を攻めるときに上がる。姿勢(予備)でさらに上がる
 */
export function counterattackMultiplier(
  a: Unit,
  target: Unit,
  ctx: SimContext,
  kind: "firepower" | "breakthrough",
  movingNow: boolean,
  /** 相手がこのターンに動いているか(予備の counterattackVsAdvancing で使う) */
  targetMovingNow = false,
): number {
  if (a.movedLastTurn || !movingNow) return 1;
  // 予備からすぐ出た部隊は、このターンは出た姿勢(予備)の反撃の力も持つ
  const own = stanceOf(a, ctx.rules);
  const from = a.releasedFrom !== undefined ? ctx.rules.stances[a.releasedFrom] : undefined;
  const st = from && from.counterattackMultiplier > own.counterattackMultiplier ? from : own;
  if (!target.movedLastTurn && !(st.counterattackVsAdvancing && targetMovingNow)) return 1;
  const c = ctx.rules.counterattack;
  return (kind === "firepower" ? c.firepowerMultiplier : c.breakthroughMultiplier) * st.counterattackMultiplier;
}

/** 士気の状態による受ける損害の倍率。動揺・潰走している部隊は大きな損害を受ける(直接射撃・砲撃・空襲に共通) */
/** 隊形による受ける損害の倍率(潰走中は combat.routedFormationDamageTaken があればそれ) */
export function formationDamageTaken(u: Unit, ctx: SimContext): number {
  const c = ctx.rules.combat;
  return u.routed && c.routedFormationDamageTaken !== undefined ? c.routedFormationDamageTaken : c.formationDamageTaken[u.formation];
}

export function moraleStateDamageTaken(u: Unit, ctx: SimContext): number {
  const m = ctx.rules.combat.moraleStateDamageTaken;
  if (u.routed) return m.routed;
  if (u.morale < ctx.rules.morale.shakenBelow) return m.shaken;
  return 1;
}

/**
 * 直接射撃の目標:自分で探知していて、直接射撃の射程内にいる敵すべて(ID順)。
 */
export function targetsInRange(attacker: Unit, units: readonly Unit[], ctx: SimContext, night?: NightFire): Unit[] {
  const range = toeDirectMaxRange(ctx.toes.toes[attacker.toe]!, ctx.weapons);
  return units
    .filter(
      (e) =>
        e.side !== attacker.side &&
        e.strength > 0 &&
        // 航空隊は撃ち合い(直接射撃)の目標にならない(空戦と対空射撃だけで損害を受ける)
        !isAirGroup(e, ctx) &&
        unitDistance(attacker, e, ctx) <= range &&
        detectionLevel(attacker, e, ctx) > 0 &&
        // 夜は夜襲の組だけが撃ち合う。艦艇どうしは夜も撃ち合う(夜の海戦)
        (!night || night.attackers.has(attacker.id) || night.attackers.has(e.id) || (isNaval(attacker, ctx) && isNaval(e, ctx))),
    )
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/**
 * 夜間フェイズの撃ち合いの条件。夜襲する部隊(attackers)とその相手のあいだでだけ撃ち合う。
 * それ以外の部隊どうしは夜は撃たない
 */
export interface NightFire {
  attackers: ReadonlySet<string>;
}

/** 護衛が効く混成:装甲の部分と非装甲の部分が、どちらもこの割合以上残っている */
const ESCORT_MIN_SHARE = 0.05;

/**
 * 貫通力を使うときの装甲の部分の面の倍率:歩兵と同じ倍率と装甲の面の倍率を blend で混ぜる。
 * 正面の硬さは装甲の厚さが表すので、正面は歩兵と同じ倍率より小さくしない
 */
function penetrationFacing(f: SimContext["rules"]["facing"], blend: number): SimContext["rules"]["facing"] {
  const soft = f.damageMultiplier;
  const arm = f.armoredDamageMultiplier ?? soft;
  const mix = (k: "front" | "flank" | "rear") => soft[k] + blend * (arm[k] - soft[k]);
  return { ...f, armoredDamageMultiplier: { front: Math.max(soft.front, mix("front")), flank: mix("flank"), rear: mix("rear") } };
}

/**
 * 1小ステップ分の直接射撃を計算する。全員がステップ開始時の状態で同時に撃つ(結果はまだ適用しない)。
 * 火力は射程内の目標すべてに均等に分ける。各目標への火力は、その目標との距離と装甲化率で決まる。
 * 距離と撃たれる面は、帯(正面幅)の上でいちばん近い点どうしで測る。
 * 戦闘正面幅(frontage.combatWidthMultiplier):1つの目標を正面から撃つ部隊の正面幅の合計が目標の幅を超えると、
 * 正面から撃つ部隊の損害を比例して減らす(側面・背後から撃つ部隊は減らない)。
 * @param movedThisStep このステップに移動した部隊(戦闘移動中の射撃は火力が下がる)
 * @param exposed 敵陣に入り込んでいる(突破して敵の阻止圏の中にいる)部隊。正面から撃たれても側面扱いになる
 * @param firepowerBonus 撃つ側ごとの火力の上乗せ(伏撃の初撃)
 */
export function computeFire(
  units: readonly Unit[],
  ctx: SimContext,
  rng: Rng,
  movedThisStep: ReadonlySet<string>,
  night?: NightFire,
  exposed?: ReadonlySet<string>,
  /** 撃つ側ごとの火力の上乗せ(伏撃の初撃など。省略は1) */
  firepowerBonus: (a: Unit) => number = () => 1,
  /** このターンに動いた部隊(後手からの一撃の判定に使う。省略は誰も動いていない) */
  movedThisTurn: ReadonlySet<string> = new Set(),
  /** 先手の時間の内か(その組が撃ち始めてから surprise.durationMinutes の間。省略は撃ち始め=いつも内) */
  surpriseWindow: (a: Unit, target: Unit) => boolean = () => true,
  /** 砲戦の1組ごとの撃った弾と当たった弾(確かめの集計に使う。省略は数えない) */
  gunnerySink?: (a: Unit, target: Unit, rangeM: number, shots: number, hits: number) => void,
  /** 斉射の武器の状態(装填して待った最初の斉射か・撃ち続けた分。combat.volley。省略は撃ち始めの後) */
  volleyState: (a: Unit) => VolleyState = () => ({ loaded: false, firingMinutes: 0 }),
): FireResult[] {
  const { rules } = ctx;
  const c = rules.combat;
  const minutes = ctx.stepSeconds / 60;
  const results: FireResult[] = [];
  // 戦闘正面幅:目標ごとに、正面から撃つ部隊が使う幅(正面幅 × 火力を分けた割合)を足し上げる
  const frontal = new Map<string, { width: number; results: FireResult[] }>();
  const sorted = [...units].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const blockers = rules.combat.lineOfFire ? laneBlockers(sorted, ctx) : [];

  for (const a of sorted) {
    if (!canAttack(a) || a.strength <= 0) continue;
    // 射線:間の部隊にふさがれた分だけ火力が届かない。全部ふさがれた目標には撃たず、その分をほかの目標へ回す
    const inRange = targetsInRange(a, sorted, ctx, night);
    // 曲射の武器(擲弾筒など)の分は、間の部隊にさえぎられない
    const aToe0 = ctx.toes.toes[a.toe]!;
    const lanes = new Map(
      inRange.map((t) => {
        const open = fireLaneOpen(a, t, sorted, ctx, blockers);
        if (open >= 1) return [t.id, open] as const;
        const arc = toeFire(aToe0, ctx.weapons, unitDistance(a, t, ctx), 0.5, false).arcing;
        return [t.id, arc + (1 - arc) * open] as const;
      }),
    );
    // 艦どうし:電探の反応だけの艦は、見分けるまで撃たない
    // 撃ち方待ちの艦は、撃ってきた(位置が露呈した)艦にだけ砲を向ける
    const holdGuns = !!stanceOf(a, rules).naval?.holdGuns;
    // 海戦の新しい砲戦(naval.damage)では、艦への射撃は sea/gunnery.ts で解く(陸の射撃では艦を撃たない)
    const seaTargets = !!rules.naval?.damage;
    const targets = inRange.filter((t) => lanes.get(t.id)! > 0 && canEngage(a, t, ctx) && (!holdGuns || !isNaval(t, ctx) || t.revealed) && !(seaTargets && isShip(t, ctx)));
    if (targets.length === 0) continue;
    // 伏撃:隠れている間は、撃ち始める距離の内に敵が入るまで撃たない
    const aSt = stanceOf(a, rules);
    const holdBeyond = aSt.revealOnFire ? aSt.holdFireBeyondM : undefined;
    if (holdBeyond !== undefined && !a.revealed && !targets.some((t) => unitDistance(a, t, ctx) <= holdBeyond)) continue;

    const aToeBase = ctx.toes.toes[a.toe]!;
    // 動きながらの射撃:要素ごとに、砲の安定装置(stabilized)の割合だけ落ち方を打ち消す
    const aMoved = movedThisStep.has(a.id);
    const baseWeight = elementWeight(a, ctx);
    const weight = aMoved ? (e: ToeElement) => (baseWeight ? baseWeight(e) : 1) * (c.combatMoveFirepowerMultiplier + (1 - c.combatMoveFirepowerMultiplier) * (e.stabilized ?? 0)) : baseWeight;
    const shares = targetShares(a, targets, ctx);
    const bonus = firepowerBonus(a);
    const aFactors = factorProduct(firepowerFactors(a, ctx));
    const attackerFactor = a.strength * aFactors * bonus * gunsLeftMultiplier(a);
    // 艦砲は砲ごとに目標を選ぶ(主砲は大きな艦へ)
    const gShares = isShip(a, ctx) ? gunneryShares(a, aToeBase, targets, shares, ctx, (t) => unitDistance(a, t, ctx)) : undefined;
    // 砲戦の射撃の修正:いちばん多くの砲を向ける目標(いちばん重い弾の砲の目標)を撃ち続けた時間
    const mainShares = gShares ? heaviestGunShares(aToeBase, gShares, ctx) ?? shares : shares;
    const mainTarget = targets[mainShares.indexOf(Math.max(...mainShares))]?.id;
    // 斉射:撃ち始める距離と、装填して待った最初の斉射
    const w0 = !!c.volley;
    const openFire = w0 ? openFireRangeM(a, ctx) : Infinity;
    const vState = w0 ? volleyState(a) : { loaded: false, firingMinutes: 0 };
    const volleyK = w0 ? volleyMultiplier(a, vState, ctx) : 1;

    for (const [ti, target] of targets.entries()) {
      const share = shares[ti]!;
      const tToe = ctx.toes.toes[target.toe]!;
      const [aPt, tPt] = unitClosestPoints(a, target, ctx);
      const d = distance(aPt, tPt);
      // 夜襲:夜襲する側は火力が落ちるが、相手の陣地の効果を減らす。士気への打撃は双方とも大きい
      const nightAttacking = night?.attackers.has(a.id) ?? false;
      const na = rules.night.nightAttack;
      const armor = armorNow(target, ctx);
      // 艦艇:陣形ごとの、撃つ方位(艦首・舷側・艦尾)の火力と、撃たれる方位の損害(単縦陣を艦首から撃つ=T字を描く)
      const naval = navalFireMultipliers(a, target, aPt, tPt, ctx);
      // 1隻ずつの艦は、目標の方位(艦首・舷側・艦尾)へ向けられる砲・発射管の数だけ撃つ
      const aToe = shipFireToe(aToeBase, naval.fireArc);
      // 魚雷は艦艇にだけ撃ち、撃ち尽くしたら撃たない
      const tNaval = isNaval(target, ctx);
      const torpedoOk = tNaval && hasTorpedoes(a, ctx);
      // 砲戦:1隻ずつの艦どうしは、艦砲(武器の naval)を命中の数で撃つ(陸と同じ火力の式からは外す)
      const gunnery = !!ctx.rules.naval?.gunnery && isShip(a, ctx) && isShip(target, ctx);
      // 走る魚雷(1隻ずつの艦の発射管で torpedoRun のあるもの)は、ここでは撃たない(torpedo.ts)
      // 斉射の武器(マスケット)は、練度ごとの撃ち始める距離までは撃たずに待つ
      const holdVolley = w0 && d > openFire;
      // 対艦誘導弾(武器の missile)も、ここでは撃たない(sea/missile.ts)
      const skip = (w: Weapon) => (aMoved && !!w.guided && !!c.guided) || (!!w.missile && !!ctx.rules.naval?.missiles) || (!!w.torpedo && (!torpedoOk || (isShip(a, ctx) && usesTorpedoRun(w, ctx)))) || (gunnery && usesGunnery(w, ctx)) || (holdVolley && !!w.volley);
      // 全周防御はどの方向から撃たれても正面と同じ。艦艇は撃たれた方位(艦首=正面・舷側=側面・艦尾=背面の装甲)
      const seen = naval.takenArc
        ? naval.takenArc === "bow" ? "front" : naval.takenArc === "beam" ? "flank" : "rear"
        : stanceOf(target, rules).ignoresFacing ? "front" : attackAspect(tPt, target.facing, aPt, rules.facing);
      const aspect = seen === "front" && exposed?.has(target.id) ? "flank" : seen;
      // 貫通力と装甲:撃たれる面の装甲の厚さ。武器の貫通力とどちらもあるときは、装甲の厚さが向きの違いを表す
      const plates = c.penetration ? toeArmorPlates(tToe) : null;
      const usePen = !!plates && toeHasPenetration(aToe, ctx.weapons);
      const face = usePen ? { plates: plates!, face: aspect === "front" ? ("front" as const) : aspect === "flank" ? ("side" as const) : ("rear" as const), rules: c.penetration! } : undefined;
      // 誘導弾:練度・射手の制圧・動く目標(飛ぶ時間のあいだ追い続ける)で当たりが落ちる
      const gw = c.guided ? (w: Weapon) => guidedHitMultiplier(w, a, target, d, movedThisStep.has(target.id) || target.route.length > 0, ctx) : undefined;
      const fire = toeFire(aToe, ctx.weapons, d, armor, false, weight, face, skip, gw);
      const counter = counterattackMultiplier(a, target, ctx, "firepower", movedThisTurn.has(a.id), movedThisTurn.has(target.id));
      // 先手:撃たれた側が、撃った側をまだ見つけていない(撃ち返せない・身構えていない)
      // 1隻ずつの艦には陸の先手をかけない(先に見つけて先に撃てることが、そのまま先手になる)
      const shipTarget = !!tToe.ship && !!rules.naval?.gunnery;
      const surprised = !!c.surprise && !shipTarget && surpriseWindow(a, target) && detectionLevel(target, a, ctx) === 0;
      const surpriseK = surprised ? c.surprise!.damageMultiplier : 1;
      const lane = lanes.get(target.id)!;
      // 最初の斉射は、斉射の武器の分だけ強い
      // 最初の斉射の後は、操典の練度・銃身の汚れ・天候(雨で火皿が濡れる)で効きが変わる
      const firstVolley = fire.volley > 0 ? 1 + fire.volley * (volleyK - 1) : 1;
      const firepower = fire.firepower * attackerFactor * share * lane * (nightAttacking ? na.firepowerMultiplier : 1) * counter * naval.fire * firstVolley;
      // 回避運動:撃つ側か撃たれる側が回避していると、射撃の修正が進まない(撃ち始めのまま)
      const spoiled = !!(stanceOf(a, rules).naval?.spoilsRanging || stanceOf(target, rules).naval?.spoilsRanging);
      // 探照灯で照らした目標は、測距・照準がすぐ合う(射撃の修正は済んだものとする)
      const lit = gunnery && !!target.illuminated && !!ctx.rules.naval?.illumination?.rangingComplete;
      const rangingMin = a.ranging?.targetId === target.id && !spoiled ? a.ranging.minutes : 0;
      // 電探の反応だけの目標(目では見えていない)は当たりにくい
      // 射撃用の電探があり、目標がその距離の内なら、反応だけでも当たりやすく、射撃の修正も速い
      const g = ctx.rules.naval?.gunnery;
      const fc = gunnery && aToeBase.fireControlRadar && d <= aToeBase.fireControlRadar.rangeM && !powerOut(a) ? aToeBase.fireControlRadar : undefined;
      const radarOnly = gunnery && detectionLevel(a, target, ctx) <= 1 ? (fc ? (fc.hitMultiplier ?? g!.fireControlRadar.radarOnlyHitMultiplier) : g!.radarOnlyHitMultiplier) : 1;
      const rangingK = fc ? (fc.rangingMultiplier ?? g!.fireControlRadar.rangingMultiplier) : 1;
      // 夜の砲戦:発砲の光や探照灯で見えていても、昼の射撃の修正のようには当たらない(暗いとき=視界の倍率が naval.sighting.darkBelow 以下)
      const darkGun = gunnery && ctx.visibilityMultiplier <= (ctx.rules.naval?.sighting?.darkBelow ?? 0.5) ? g!.nightHitMultiplier * (target.illuminated ? (ctx.rules.naval?.illumination?.hitMultiplier ?? 1) : 1) : 1;
      const gun = gunnery ? shipGunnery(aToe, target, tToe, d, share * lane * gunsLeftMultiplier(a), aFactors * bonus * radarOnly * darkGun, lit ? g!.rangingMinutes : rangingMin / rangingK, ctx, rng, { unit: a, toe: aToeBase }, gShares ? { of: (wid) => gShares.get(wid)?.[ti], others: lane * gunsLeftMultiplier(a) } : undefined) : null;
      if (gun && (gun.shots ?? 0) > 0) gunnerySink?.(a, target, d, gun.shots ?? 0, gun.hits);
      if (gunnery && target.id === mainTarget) {
        a.ranging = { targetId: target.id, minutes: spoiled ? 0 : rangingMin + minutes };
        // 揚弾していた榴弾を、艦を撃ちながら徹甲弾に替えていく
        if (a.heLoaded !== undefined && gun && (gun.shots ?? 0) > 0) {
          a.heLoaded -= minutes;
          if (a.heLoaded <= 0) delete a.heLoaded;
        }
      }
      if (firepower <= 0 && !(gun && gun.hits > 0)) continue;

      const dug = c.entrenchmentDamageTaken[target.entrenchment - rules.entrenchment.minLevel]!;
      // 撃たれた面:損害のうち装甲の部分に当たる割合で、装甲と非装甲の倍率を按分する(戦車は正面が硬く側面が脆い)
      const soft0 = toeFire(aToe, ctx.weapons, d, 0, false, weight, undefined, skip, gw).firepower;
      const armored1 = toeFire(aToe, ctx.weapons, d, 1, false, weight, face, skip, gw).firepower;
      const baseFrac = armoredDamageFraction(target, ctx, soft0, armored1) ?? (armored1 * armor + soft0 * (1 - armor) > 0 ? (armored1 * armor) / (armored1 * armor + soft0 * (1 - armor)) : armor);
      // 艦艇は陸の向きの倍率の代わりに、陣形の撃たれる方位の倍率を使う
      const faced = naval.takenArc
        ? { multiplier: naval.taken, armoredFraction: baseFrac }
        : armoredAspect(aspect, usePen ? penetrationFacing(rules.facing, c.penetration!.facingBlend ?? 0) : rules.facing, baseFrac);
      // 画面に出す:装甲を抜けるか(装甲の部分への効き目が、貫通を考えないときの何倍か)
      const penK = usePen ? (() => {
        const plain = toeFire(aToe, ctx.weapons, d, 1, false, weight, undefined, skip, gw).firepower;
        return plain > 0 ? armored1 / plain : 1;
      })() : 1;
      // 護衛:歩兵と同じ部隊にいる装甲の要素は、近い距離(肉薄攻撃の届く距離)で受ける損害が減る(歩兵が肉薄兵を寄せ付けない)
      const esc = c.escort;
      const mixed = armor > ESCORT_MIN_SHARE && armor < 1 - ESCORT_MIN_SHARE;
      const escorted = !!esc && mixed && d <= esc.withinM && faced.armoredFraction > 0;
      const escK = escorted ? 1 - faced.armoredFraction * (1 - esc!.armoredDamageMultiplier) : 1;
      if (escorted) faced.armoredFraction = (faced.armoredFraction * esc!.armoredDamageMultiplier) / escK;
      const aspectK = faced.multiplier * escK;
      // 伏撃は側面・背後を突かれると脆い
      const flankStance = aspect === "front" ? 1 : stanceOf(target, rules).flankRearDamageTakenMultiplier;
      // 夜襲は陣地の効果を減らす(陣地の倍率を置き換える)
      const nightDug = nightAttacking ? (1 - (1 - dug) * na.entrenchmentEffectRetained) / dug : 1;
      // 陣地に強い武器(火炎放射器・直接照準の榴弾)は、陣地の守りを打ち消す(火力で重みづけした割合だけ)
      const pierceDug = fire.pierce > 0 && dug < 1 ? (1 - (1 - dug * nightDug) * (1 - fire.pierce)) / (dug * nightDug) : 1;
      // 兵科どうしの相性:撃たれる側の姿勢の、撃つ側の兵科ごとの倍率(方陣と騎兵)と、潰走した相手への追撃(騎兵)
      const versus = (stanceOf(target, rules).damageTakenFromBranch[a.branch] ?? 1) * (target.routed ? (c.pursuitByBranch?.[a.branch] ?? 1) : 1);
      // 隊形の密度・縦の深さ:ぶどう弾・榴弾は密集した隊形に、実体弾は縦に深い隊形に多く当たる(散開した散兵には効きにくい)
      const tSt = stanceOf(target, rules);
      const dense = Math.max(0.1, (1 + fire.density * (tSt.density - 1)) * (1 + fire.depth * (tSt.depth - 1)));
      // 黒色火薬の硝煙(撃つ側・撃たれる側の煙の多いほう)と、散兵の幕(遠くからの射撃を本隊の前の散兵が引き受ける)
      const smokeK = smokeFireMultiplier(a, target, ctx);
      const screenK = screenDamageMultiplier(a, target, d, ctx);
      // 立って前進する歩兵(第一次大戦):機関銃の掃射の前を歩いて進む
      const adv = c.advancingDamageTaken;
      const advancingK = adv && movedThisStep.has(target.id) && adv.branches.includes(target.branch) ? (adv.stances[target.stance] ?? adv.multiplier) : 1;
      const taken = aspectK * flankStance * nightDug * pierceDug * surpriseK * versus * dense * smokeK * screenK * advancingK * factorProduct(damageTakenFactors(target, ctx));

      const points = firepower * minutes * c.damageScale * taken * rng.spread(c.damageSpread);
      // 砲戦の損害は、失わせた浮力の割合がそのまま戦力の減りになるように、ゲージの戦力の重みで割っておく
      const gunDamage = gun ? (gun.hp * factorProduct(damageTakenFactors(target, ctx))) / toeHitPoints(tToe) / c.gaugeWeights.strength : 0;
      const result: FireResult = {
        attackerId: a.id,
        targetId: target.id,
        aspect,
        damage: (firepower > 0 ? points / toeHitPoints(tToe) : 0) + gunDamage,
        suppressionMultiplier: fire.suppression,
        ...(gun && gun.hits > 0 ? { shipHits: gun } : {}),
      };
      // 砲戦だけの損害は、士気・制圧への効きを砲戦の決まりの倍率にする(魚雷などの陸の式の損害と混ざるときは、損害の割合で按分)
      if (gun && gun.hits > 0) {
        const g = ctx.rules.naval!.gunnery!;
        const k = result.damage > 0 ? gunDamage / result.damage : 1;
        result.moraleMultiplier = 1 - k + k * g.moraleMultiplier;
        result.suppressionMultiplier = (1 - k) * fire.suppression + k * g.suppressionMultiplier;
      }
      // 1隻ずつの艦は撃たれて伏せることがない(制圧を受けない。火災の煙は stepShipDamage で表す)
      if (shipTarget) result.suppressionMultiplier = 0;
      // 魚雷を撃った(撃ち尽くしまでの時間を数える)
      if (torpedoOk && toeFire(aToe, ctx.weapons, d, armor, false, weight, face, (w) => !w.torpedo).firepower > 0) result.torpedo = true;
      if (armoredDamageFraction(target, ctx, soft0, armored1) !== undefined) result.armoredFraction = faced.armoredFraction;
      if (w0 && fire.volley > 0 && firepower > 0) {
        result.volley = true;
        result.fireStyle = vState.loaded ? "first" : controlledFire(a, ctx) ? "volley" : "atWill";
      }
      const situational: Factor[] = [];
      if (naval.takenArc) {
        const arcName = { bow: "艦首", beam: "舷側", stern: "艦尾" }[naval.takenArc];
        push(situational, "aspect", `${arcName}の方向から撃たれた(陣形)`, aspectK);
      } else push(situational, "aspect", aspect === "front" ? "正面" : aspect === "flank" ? (seen === "front" ? "敵陣に入り込んでいる" : "側面から") : "背後から", aspectK);
      if (naval.fireArc) push(situational, "navalArc", `${{ bow: "艦首", beam: "舷側", stern: "艦尾" }[naval.fireArc]}の方向へ撃つ(陣形)`, naval.fire);
      if (usePen && armor > 0) push(situational, "penetration", penK < 0.5 ? "装甲を抜けない" : penK < 0.95 ? "装甲を抜きにくい" : "装甲を抜ける", penK);
      push(situational, "flankStance", `${stanceOf(target, rules).name}の側面`, flankStance);
      push(situational, "counter", "後手からの一撃", counter);
      push(situational, "opening", "伏撃の初撃", bonus);
      push(situational, "surprise", "先手(見えない敵から)", surpriseK);
      if (aMoved) {
        // 戦闘移動中の射撃(安定装置の分と、撃てない誘導弾の分を含めた、止まって撃つときとの比)
        const still = toeFire(aToe, ctx.weapons, d, armor, false, baseWeight, face, (w) => (!!w.missile && !!ctx.rules.naval?.missiles) || (!!w.torpedo && (!torpedoOk || (isShip(a, ctx) && usesTorpedoRun(w, ctx)))) || (gunnery && usesGunnery(w, ctx)) || (holdVolley && !!w.volley), gw).firepower;
        push(situational, "moving", "戦闘移動中の射撃", still > 0 ? fire.firepower / still : 1);
      }
      push(situational, "advancing", "立って前進している(機関銃の掃射)", advancingK);
      push(situational, "firstVolley", vState.loaded ? "最初の斉射(装填して待った)" : "撃ち合いの斉射(操典の練度・銃身の汚れ・天候)", firstVolley);
      push(situational, "lane", "射線が一部ふさがれている", lane);
      push(situational, "pierce", "陣地に強い武器(陣地の守りが減る)", pierceDug);
      push(situational, "density", dense > 1 ? `${tSt.name}(密集・縦深)` : `${tSt.name}(散開)`, dense);
      push(situational, "smoke", "硝煙", smokeK);
      push(situational, "screen", "散兵の幕", screenK);
      push(situational, "escort", "歩兵が装甲の部分を護衛", escK);
      if (nightAttacking) {
        push(situational, "nightFire", "夜襲(火力)", na.firepowerMultiplier);
        push(situational, "nightDug", "夜襲(陣地の効果が減る)", nightDug);
      }
      if (situational.length) result.situational = situational;
      // 距離帯ごとの士気への打撃(近い距離の斉射は士気を大きく削る。武器の距離帯の moraleEffect)
      // 側面・背後から撃たれると士気が大きく削られる(combat.flankMoraleMultiplier)
      const flankMorale = aspect === "front" || !c.flankMoraleMultiplier ? 1 : c.flankMoraleMultiplier[aspect];
      const moraleK = (night ? na.moraleDamageMultiplier : 1) * c.directFireMoraleMultiplier * (surprised ? c.surprise!.moraleMultiplier : 1) * fire.morale * flankMorale;
      if (moraleK !== 1) result.moraleMultiplier = (result.moraleMultiplier ?? 1) * moraleK;
      // 立って前進する歩兵は、倒れる兵が増えても歩き続けた:増やすのは戦力の損害だけで、制圧・士気への打撃は元のまま
      if (advancingK !== 1) {
        result.moraleMultiplier = (result.moraleMultiplier ?? 1) / advancingK;
        result.suppressionMultiplier = (result.suppressionMultiplier ?? 1) / advancingK;
      }
      results.push(result);
      if (aspect === "front") {
        const f = frontal.get(target.id) ?? { width: 0, results: [] };
        f.width += frontageOf(a, ctx) * share;
        f.results.push(result);
        frontal.set(target.id, f);
      }
    }
  }
  const cap = rules.frontage.combatWidthMultiplier;
  if (cap !== undefined) {
    for (const [id, f] of frontal) {
      const t = sorted.find((u) => u.id === id)!;
      const room = frontageOf(t, ctx) * cap;
      // 幅を持たない目標(縦隊・点)には上限をかけない
      if (room <= 0 || f.width <= room) continue;
      const k = room / f.width;
      for (const r of f.results) {
        r.damage *= k;
        (r.situational ??= []).push({ id: "width", label: "戦闘正面幅の上限(正面に寄せすぎ)", value: k });
      }
    }
  }
  return results;
}

/**
 * 射程内の目標ごとの火力の割り振り(合計1)。combat.targetPriority がなければ均等。
 * 近い敵・自分の正面にいる敵・向かってくる敵を優先する(守り手は迫ってくる部隊から順に撃つ)
 */
export function targetShares(a: Unit, targets: readonly Unit[], ctx: SimContext): number[] {
  const p = ctx.rules.combat.targetPriority;
  if (!p || targets.length <= 1) return targets.map(() => 1 / targets.length);
  const w = targets.map((t) => {
    const [aPt, tPt] = unitClosestPoints(a, t, ctx);
    const d = distance(aPt, tPt);
    // 全周防御(向きの倍率を使わない姿勢)は四方を向いているので、どの方向の敵も正面と同じに数える
    const front = stanceOf(a, ctx.rules).ignoresFacing || attackAspect(aPt, a.facing, tPt, ctx.rules.facing) === "front" ? p.frontWeight : 1;
    // 向かってくる:次の経由点が今より自分に近い
    const next = t.route[0];
    const approaching = next && distance(next, aPt) < d - 1 ? p.approachingWeight : 1;
    return (front * approaching) / (1 + d / p.distanceScaleM);
  });
  const sum = w.reduce((s, x) => s + x, 0);
  return w.map((x) => x / sum);
}

/** いちばん重い弾の艦砲の、目標ごとの割合 */
function heaviestGunShares(toe: Toe, g: Map<string, number[]>, ctx: SimContext): number[] | undefined {
  let best: number[] | undefined;
  let kg = -1;
  for (const [wid, sh] of g) {
    const w = ctx.weapons.weapons[wid]!;
    if (w.naval!.shellKg > kg && toe.elements[0]!.weapons.some((r) => r.weapon === wid)) {
      kg = w.naval!.shellKg;
      best = sh;
    }
  }
  return best;
}

/** 装甲の部分に当たった損害の割合だけ、士気の損害を小さくする(combat.penetration.armoredMoraleMultiplier) */
function armoredMorale(r: FireResult, ctx: SimContext): number {
  const k = ctx.rules.combat.penetration?.armoredMoraleMultiplier;
  if (k === undefined || r.armoredFraction === undefined) return 1;
  return 1 - r.armoredFraction * (1 - k);
}

/** 損害を3ゲージに振り分けて適用する(units を書き換える)。部隊ごとの変化量を返す */
export function applyFire(units: Map<string, Unit>, results: readonly FireResult[], ctx: SimContext): Map<string, GaugeChange> {
  const w = ctx.rules.combat.gaugeWeights;
  const changes = new Map<string, GaugeChange>();
  // 支援(第2線):撃たれる前の並びで、後ろに味方のいる部隊は士気の打撃が小さい(morale.support)
  const sup = ctx.rules.morale.support;
  const all = sup ? [...units.values()] : [];
  const supportK = new Map<string, number>();
  const supportOf = (t: Unit) => {
    if (!sup) return 1;
    let k = supportK.get(t.id);
    if (k === undefined) supportK.set(t.id, (k = supported(t, all, ctx) ? sup.moraleDamageMultiplier : 1));
    return k;
  };
  for (const r of results) {
    const t = units.get(r.targetId)!;
    const before = { strength: t.strength, suppression: t.suppression, morale: t.morale };
    // 潰走中は落伍・投降で、戦力を多く失う。死守は崩れても踏みとどまる分、戦力を多く失う
    const st = stanceOf(t, ctx.rules);
    const m = ctx.rules.morale;
    const holdOn = t.morale < m.routBelow ? st.brokenStrengthWeightMultiplier : t.morale < m.shakenBelow ? st.shakenStrengthWeightMultiplier : 1;
    // 潰走中の落伍・投降は、近くの敵に撃たれる(追撃される)ときに出る(routedStrengthWeightDirectOnly なら砲撃・空襲では出ない)
    const pursued = t.routed && !(ctx.rules.combat.routedStrengthWeightDirectOnly && r.aspect === "indirect");
    const strengthWeight = w.strength * (pursued ? ctx.rules.combat.routedStrengthWeightMultiplier : 1) * holdOn;
    // 装甲と非装甲を分けて持つ目標は、それぞれの部分を減らす(なくなった部分に当たった分は消える)
    applySplitLoss(t, ctx, Math.max(0, r.damage * strengthWeight * (r.strengthMultiplier ?? 1)), r.armoredFraction);
    if (r.shipHits) addShipDamage(t, r.shipHits);
    t.suppression = clamp01(t.suppression + r.damage * w.suppression * (r.suppressionMultiplier ?? 1));
    t.morale = clamp01(
      t.morale - r.damage * w.morale * (r.moraleMultiplier ?? 1) * armoredMorale(r, ctx) * trainingOf(t, ctx.rules).moraleDamageTakenMultiplier * st.moraleDamageTakenMultiplier * commanderEffect(t, "moraleDamageTaken", ctx) * supportOf(t),
    );
    const ch = changes.get(t.id) ?? { strength: 0, suppression: 0, morale: 0 };
    ch.strength += t.strength - before.strength;
    ch.suppression += t.suppression - before.suppression;
    ch.morale += t.morale - before.morale;
    changes.set(t.id, ch);
  }
  return changes;
}

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}

/**
 * 誘導弾の当たりの倍率(ルールパックの combat.guided。docs/research/cold-war.md の3.1)。誘導弾でない武器は1。
 * 練度(手動指令は大きく変わる)× 射手の制圧(照準を保てない)× 動く目標(飛ぶ時間 = 距離 ÷ 速さ のあいだ追い続ける)
 */
export function guidedHitMultiplier(w: Weapon, shooter: Unit, target: Unit, d: number, targetMoving: boolean, ctx: SimContext): number {
  const g = ctx.rules.combat.guided;
  if (!g || !w.guided) return 1;
  const kind = g.guidance[w.guided.guidance];
  const train = kind?.trainingMultiplier[trainingLevelId(shooter, ctx.rules)] ?? 1;
  const supp = Math.max(0, 1 - shooter.suppression * g.suppressionMiss);
  const flightSec = d / w.guided.speedMps;
  const moving = targetMoving ? Math.max(0, 1 - (kind?.movingTargetMissPerSec ?? 0) * flightSec) : 1;
  return train * supp * moving;
}
