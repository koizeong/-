import { distance, missileBatteries, missileLoadOf, squadronMainRange, type Unit, type SeaBand, type SeaOrder, type SideView, type SimContext, type SquadronState, type Vec2 } from "@brigade/sim-core";
import { blockObjectives, CARRIER_STANDOFF_M, mainApLeft, navigable, RETIRE_BELOW, retreatPoint, searchPoint, SHIP_WEIGHT, torpedoesSpent, UNKNOWN_SHIP_WEIGHT } from "./naval.js";

/**
 * 海戦の戦隊の AI(docs/naval-design.md の7)。戦隊の命令(SeaOrder)を出す。
 * - 戦隊の役割を艦種から決める:空母の部隊・主力(戦艦・重巡)・水雷戦隊(駆逐艦だけ)・護衛(空母の近くの水上の戦隊)
 * - 敵が見えれば、交戦の距離の帯をエンジンに任せる(帯の中で目標を舷側に置く操艦は、ターンの途中もエンジンが続ける)
 * - 主砲が敵より重ければ遠くで(保つ)、軽ければ近くで(詰める)。夜は詰める。水雷戦隊は夜に雷撃の距離へ詰め、撃ったら反転する
 * - 退く:傷ついた・見積もりで負けている・艦を失った・弾と魚雷を使い果たした・引き揚げの刻限。退くときは煙幕を張って全速で離れる
 * - 決めた方針は、条件がはっきり変わるまで続ける(同じ命令を出し直さない。交戦の目標が見えている間は替えない)
 */

type Own = SideView["own"][number];
type Contact = SideView["contacts"][number];

/** 艦種ごとの主砲の弾の重さの目安(kg。敵の主砲の見積もり) */
const TYPICAL_SHELL_KG: Record<string, number> = { battleship: 800, battlecruiser: 600, heavy_cruiser: 120, light_cruiser: 50, destroyer: 25, escort: 15, carrier: 25, light_carrier: 15, auxiliary: 10 };
/** 主砲の重さがこの倍率を超えて勝っていれば、遠くで撃ち合う */
const OUTRANGE_RATIO = 1.5;
/** 甲板の薄い主力艦(この厚さ mm 未満):敵に戦艦がいれば遠い砲戦(落ちてくる弾)を避けて詰める(デンマーク海峡でホランドがフッドを急いで寄せた) */
const THIN_DECK_MM = 100;
/** 敵の艦の群れとみなす広さ(m) */
const GROUP_M = 15000;
/** 見積もりで負けていれば退く(守る側は踏みとどまる割合) */
const OUTGUNNED = 1.0;
const OUTGUNNED_DEFENDING = 0.4;
/** 退く戦隊が、敵からさらに離れる距離(m) */
const RETIRE_STEP_M = 20000;
/** 空母の護衛が、空母を離れて敵を叩きに行く距離の上限(m)と、空母から離れすぎたとみなす距離(m) */
const ESCORT_ENGAGE_M = 50000;
/** 空母が寄る、最後に見た敵の艦からの距離(攻撃隊の届く距離の目安)と、地図の端を見る先の距離 */
const CARRIER_HOLD_M = 250000;
/** 対艦誘導弾のある海戦(ルールパックの naval.missiles):空母は知っている敵の艦からこの距離(m)より寄らず、この距離より近ければ離れる */
const CARRIER_HOLD_MISSILE_M = 400000;
const CARRIER_STANDOFF_MISSILE_M = 180000;
/** 誘導弾の残る戦隊が保つ距離(誘導弾の射程に対する割合):これより近ければ離れ、遠ければ寄る */
const MISSILE_KEEP_MIN = 0.5;
const MISSILE_KEEP_MAX = 0.85;
const EDGE_LOOKAHEAD_M = 60000;
const ESCORT_STATION_M = 10000;
/** 主砲の徹甲弾がこれより少なく、魚雷も撃ち尽くした戦隊は引き揚げる */
const SHELLS_RETIRE_BELOW = 0.25;
/** 敵がこの距離(m)の内に知られていれば戦闘の速力、遠ければ巡航 */
const BATTLE_SPEED_M = 40000;
/** 見失った敵の艦を探しに行く距離の上限(m)と、あきらめる距離(m) */
const HUNT_RANGE_M = 40000;
const HUNT_GIVE_UP_M = 3000;
/** 守る目標からこの距離(m)の内なら、敵が見えるまで持ち場で待つ */
const GUARD_RADIUS_M = 30000;
/** 向かう点を出し直すのは、今の向かう点からこれより離れたときだけ(m) */
const REAIM_M = 3000;
/** 見失った敵の艦を、知っているとみなす古さ(秒) */
const RECENT_S = 5400;

function members(sq: SquadronState, view: SideView): Own[] {
  return sq.ships.flatMap((id) => {
    const u = view.own.find((x) => x.id === id && x.strength > 0);
    return u ? [u] : [];
  });
}

function shipType(u: Own, ctx: SimContext): string {
  return ctx.toes.toes[u.toe]?.ship?.type ?? "";
}

function heaviestShell(ms: readonly Own[], ctx: SimContext): number {
  let kg = 0;
  for (const u of ms) for (const b of ctx.toes.toes[u.toe]?.ship?.batteries ?? []) {
    const w = ctx.weapons.weapons[b.weapon];
    if (w?.naval && !w.torpedo) kg = Math.max(kg, w.naval.shellKg);
  }
  return kg;
}

function torpedoReach(ms: readonly Own[], ctx: SimContext): number {
  let r = 0;
  for (const u of ms) for (const b of ctx.toes.toes[u.toe]?.ship?.batteries ?? []) r = Math.max(r, ctx.weapons.weapons[b.weapon]?.torpedoRun?.rangeM ?? 0);
  return r;
}

function centroid(ms: readonly Own[]): Vec2 {
  return { x: ms.reduce((t, u) => t + u.pos.x, 0) / ms.length, y: ms.reduce((t, u) => t + u.pos.y, 0) / ms.length };
}

/** 陣営の戦隊の命令(変えるところだけ) */
export function squadronOrders(view: SideView, ctx: SimContext, useTaskForces = true): SeaOrder[] {
  const out: SeaOrder[] = useTaskForces ? taskForceOrders(view, ctx) : [];
  // 任務部隊の持ち場についている戦隊(と役割で突撃中の戦隊)には、針路・交戦を出さない(持ち場を外れてしまう)
  const onStation = new Set(useTaskForces ? Object.values(view.taskForces ?? {}).flatMap((tf) => (tf.side === view.side && tf.disposition ? Object.keys(tf.members) : [])) : []);
  const squadrons = view.squadrons ?? {};
  const night = view.phase === "night" || !!view.dark;
  // 潜水艦の接触は水上の戦いの相手から外し、対潜の艦が別に追う(subHunt)
  const enemyShips = view.contacts.filter((c) => c.branch === "naval" && c.currentLevel > 0 && !c.destroyed && c.shipType !== "submarine");
  const recent = view.contacts.filter((c) => c.branch === "naval" && !c.destroyed && c.shipType !== "submarine" && (c.currentLevel > 0 || view.time - c.lastSeenTime <= RECENT_S));
  const enemySubs = view.contacts.filter((c) => c.shipType === "submarine" && !c.destroyed && view.time - c.lastSeenTime <= SUB_HUNT_S);
  const carriers = Object.entries(squadrons).filter(([, sq]) => members(sq, view).some((u) => ctx.toes.toes[u.toe]?.carrier));
  const withdraw = ctx.scenario.withdrawBy.find((w) => w.side === view.side && view.turn >= w.fromTurn);
  const missileEra = !!ctx.rules.naval?.missiles;
  const urgency = ctx.scenario.victory[view.side]?.urgency ?? 0;
  const urgent = urgency > 0 && ctx.scenario.maxTurns - view.turn + 1 <= urgency * ctx.scenario.maxTurns;

  for (const [id, sq] of Object.entries(squadrons).sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    // 退避群(落伍艦)は心得で自動で退くので命令しない(命令すると手で指揮する戦隊に戻ってしまう)
    if (sq.retiring) continue;
    const ms = members(sq, view);
    const lead = ms[0];
    if (!lead || (lead.unready && !lead.unready.alarmed)) continue;
    // 潜水艦の戦隊は別の決め方(subOrders)
    if (ms.every((u) => u.sub)) {
      const so = subOrders(id, sq, ms, enemyShips, view, ctx);
      if (so) out.push(so);
      continue;
    }
    const o: SeaOrder = { squadron: id };
    const set = <K extends keyof SeaOrder>(k: K, v: SeaOrder[K]) => {
      o[k] = v;
    };
    const at = centroid(ms);
    const isCarrier = ms.some((u) => ctx.toes.toes[u.toe]?.carrier);
    // 対艦誘導弾(CW6):戦隊の残る誘導弾のいちばん遠い射程と、狙う敵の艦(見えているか、少し前に知った近いもの)
    const missileReach = missileEra
      ? Math.max(0, ...ms.flatMap((u) => missileBatteries(u as unknown as Unit, ctx).filter((b) => (missileLoadOf(u as unknown as Unit, ctx).left[b.weapon] ?? 0) > 0).map((b) => ctx.weapons.weapons[b.weapon]!.missile!.rangeM)))
      : 0;
    const missileTarget = [...recent].sort((p, q) => distance(p.pos, at) - distance(q.pos, at) || (p.contactId < q.contactId ? -1 : 1))[0];
    const ddOnly = ms.every((u) => shipType(u, ctx) === "destroyer");
    // 夜の奇襲:まだ撃たれていなければ、交戦の帯(夜は近距離)に入るまで撃たない(発砲の光で居場所を明かさず、遠くから当たらない弾を撒かない。サボ島沖)
    const nightFire = night && !ms.some((u) => u.firstHitSec !== undefined) ? "band" : "free";
    if (!ddOnly && !isCarrier && sq.fire !== nightFire) set("fire", nightFire);
    const nearest = [...enemyShips].sort((p, q) => distance(p.pos, at) - distance(q.pos, at) || (p.contactId < q.contactId ? -1 : 1))[0];
    // 守る目標(自陣営の、海の上の目標)
    const guard = ctx.scenario.objectives
      .filter((ob) => view.objectives[ob.id] === view.side && navigable(ob, ctx))
      .sort((p, q) => distance(p, at) - distance(q, at) || (p.id < q.id ? -1 : 1))[0];
    const goal = ctx.scenario.objectives
      .filter((ob) => view.objectives[ob.id] !== view.side && navigable(ob, ctx))
      .sort((p, q) => distance(p, at) - distance(q, at) || (p.id < q.id ? -1 : 1))[0];
    const toward = (p: Vec2) => {
      if (sq.toward && distance(sq.toward, p) <= REAIM_M && !sq.engage) return;
      set("toward", { x: p.x, y: p.y });
      if (sq.engage) set("engage", null);
    };
    const want = (formation: string) => {
      const now = sq.formationChange?.to ?? sq.formation;
      if (now !== formation && formation in (ctx.rules.naval?.formations ?? {})) set("formation", formation);
    };
    const speed = (s: SeaOrder["speed"]) => {
      if (sq.speed !== s) set("speed", s);
    };
    const flag = <K extends "smoke" | "evade">(k: K, v: boolean) => {
      if (sq[k] !== v) set(k, v);
    };

    // 退く理由
    const ourPower = ms.reduce((t, x) => t + x.strength * (SHIP_WEIGHT[shipType(x, ctx)] ?? UNKNOWN_SHIP_WEIGHT), 0);
    const theirPower = nearest ? enemyShips.filter((c) => distance(c.pos, nearest.pos) <= GROUP_M).reduce((t, c) => t + (c.estimatedStrength ?? 1) * (SHIP_WEIGHT[c.shipType ?? ""] ?? UNKNOWN_SHIP_WEIGHT), 0) : 0;
    const formation = Object.values(ctx.formations ?? {}).find((f) => f.units.includes(lead.id));
    const lost = formation ? formation.units.filter((x) => !view.own.some((u) => u.id === x && u.strength > 0) && ctx.toes.toes[ctx.scenario.reinforcements.find((r) => r.id === x)?.toe ?? ""]?.ship === undefined).length : 0;
    const avg = ms.reduce((t, x) => t + x.strength, 0) / ms.length;
    const spentShells = ms.reduce((t, x) => t + mainApLeft(x, ctx), 0) / ms.length < SHELLS_RETIRE_BELOW && ms.every((x) => torpedoesSpent(x, ctx));
    const spentTorpedoes = ddOnly && night && ms.every((x) => torpedoesSpent(x, ctx) || (!!x.torpedoLoad && x.torpedoLoad.readyAt > view.time));
    const weak = avg < RETIRE_BELOW || lost > 0 || spentShells || spentTorpedoes;
    const defending = !!guard;
    const outgunned = !!nearest && ourPower < theirPower * (defending ? OUTGUNNED_DEFENDING : OUTGUNNED);
    // 護送:勝利条件で届け先の決まった部隊(unitReach)のいる戦隊は、目標の持ち主にかかわらず届け先へ向かう(先に着いた味方の艦が目標を押さえても止まらない)
    const escort = (ctx.scenario.victory[view.side]?.conditions ?? [])
      .flatMap((c) => (c.type === "unitReach" ? [c] : []))
      .map((c) => ({ u: ms.find((m) => m.id === c.unit), o: ctx.scenario.objectives.find((ob) => ob.id === c.objective) }))
      .find((x) => x.u && x.o && distance(x.u.pos, x.o) > x.o.radiusM * 0.5)?.o;
    const goalPress = urgent && escort ? escort : urgent && !defending ? goal : undefined;

    if (withdraw) {
      // 引き揚げの刻限:敵がいても引き揚げる
      toward({ x: withdraw.x, y: withdraw.y });
      speed("flank");
      flag("evade", false);
    } else if (isCarrier) {
      want("ring");
      // 誘導弾の時代は、見えていなくても知っている敵の艦から遠く離れる(水平線の向こうから撃たれる)
      const threat = missileEra ? [...recent].sort((p, q) => distance(p.pos, at) - distance(q.pos, at) || (p.contactId < q.contactId ? -1 : 1))[0] : nearest;
      if (threat && distance(threat.pos, at) < (missileEra ? CARRIER_STANDOFF_MISSILE_M : CARRIER_STANDOFF_M)) {
        const p = retreatPoint(at, threat.pos, RETIRE_STEP_M, ctx);
        if (p) toward(p);
        speed("flank");
      } else {
        speed("cruise");
        // 長い海戦で空母が針路のまま地図の端へ走り去らないように:最後に見た敵の艦から攻撃隊の届く距離(CARRIER_HOLD_M)まで寄り、
        // 何も知らなければ、地図の端が近づいたら地図の真ん中へ向きを変える
        const seen = [...recent].sort((p, q) => q.lastSeenTime - p.lastSeenTime || (p.contactId < q.contactId ? -1 : 1))[0];
        const rad = ((lead.facing ?? 0) * Math.PI) / 180;
        const ahead = { x: at.x + Math.sin(rad) * EDGE_LOOKAHEAD_M, y: at.y + Math.cos(rad) * EDGE_LOOKAHEAD_M };
        if (seen && distance(seen.pos, at) > (missileEra ? CARRIER_HOLD_MISSILE_M : CARRIER_HOLD_M)) toward(seen.pos);
        else if (!seen && !sq.toward && !navigable(ahead, ctx)) toward({ x: ctx.terrain.widthM / 2, y: ctx.terrain.heightM / 2 });
      }
    } else if (goalPress) {
      // 急ぎ度に追われる攻め手:劣勢でも退かず、目標へ進み続ける(見える敵には撃ちながら)
      want("line_ahead");
      toward({ x: goalPress.x, y: goalPress.y });
      speed("battle");
      flag("smoke", false);
    } else if (nearest && (weak || outgunned)) {
      // 退く:守る側は守る目標へ、そうでなければ敵から離れる。煙幕を張って全速で
      const p = guard && distance(guard, at) > 4000 ? { x: guard.x, y: guard.y } : retreatPoint(at, nearest.pos, RETIRE_STEP_M, ctx);
      if (p) toward(p);
      speed("flank");
      flag("smoke", true);
      flag("evade", false);
    } else if (!carriers.length && missileReach > 0 && missileTarget) {
      // 誘導弾の残る戦隊(空母の護衛でないもの):誘導弾の届く距離を保ち、砲の距離へは寄らない(撃つのはエンジンが自動で)。撃ち尽くせばふつうに戦う
      want("line_ahead");
      const d = distance(missileTarget.pos, at);
      if (d < missileReach * MISSILE_KEEP_MIN) {
        const p = retreatPoint(at, missileTarget.pos, RETIRE_STEP_M, ctx);
        if (p) toward(p);
        speed("flank");
      } else if (d > missileReach * MISSILE_KEEP_MAX) {
        toward(missileTarget.pos);
        speed("battle");
      } else {
        // 持ち場で待つ(弧を描いて同じあたりにとどまる)
        if (sq.engage) set("engage", null);
        toward(retreatPoint(at, missileTarget.pos, 3000, ctx) ?? at);
        speed("cruise");
      }
      flag("smoke", false);
    } else if (subHunt(ms, enemySubs, nearest, at, ctx)) {
      // 対潜:近くで知られた潜水艦の位置へ、探信儀の使える速さで向かう(着けば爆雷の攻撃はエンジンが自動でする)
      const sub = subHunt(ms, enemySubs, nearest, at, ctx)!;
      if (!sq.toward || distance(sq.toward, sub.pos) > 300 || sq.engage) {
        set("toward", { x: sub.pos.x, y: sub.pos.y });
        if (sq.engage) set("engage", null);
      }
      speed(distance(sub.pos, at) > 4000 ? "battle" : "slow");
      flag("smoke", false);
      flag("evade", false);
    } else if (nearest && (!carriers.length || distance(nearest.pos, at) <= ESCORT_ENGAGE_M)) {
      // 交戦:距離の帯をエンジンに任せる
      want("line_ahead");
      const target = sq.engage && enemyShips.some((c) => c.contactId === sq.engage!.target) ? sq.engage.target : nearest.contactId;
      const theirKg = Math.max(...enemyShips.filter((c) => distance(c.pos, nearest.pos) <= GROUP_M).map((c) => TYPICAL_SHELL_KG[c.shipType ?? ""] ?? 50));
      const ours = heaviestShell(ms, ctx);
      const reach = torpedoReach(ms, ctx);
      let band: SeaBand = night ? "close" : ours >= theirKg * OUTRANGE_RATIO ? "hold" : ours * OUTRANGE_RATIO <= theirKg ? "close" : "hold";
      // 甲板の薄い主力艦は、敵に戦艦・巡洋戦艦がいれば遠い砲戦を避けて詰める(遠くから落ちてくる大口径の弾は甲板を抜く)
      const capital = (t: string | undefined) => t === "battleship" || t === "battlecruiser";
      const thinDeck = ms.some((x) => capital(ctx.toes.toes[x.toe]?.ship?.type) && (ctx.toes.toes[x.toe]?.ship?.deckMm ?? 0) < THIN_DECK_MM);
      if (thinDeck && enemyShips.some((c) => capital(c.shipType))) band = "close";
      // 撃てる魚雷がない(撃ち尽くした・次発装填の途中)水雷戦隊は、敵の砲の内に留まらず離れる(史実の雷撃は短い突撃で、撃ったら下がって装填した)
      const loaded = ms.some((x) => !torpedoesSpent(x, ctx) && (!x.torpedoLoad || x.torpedoLoad.readyAt <= view.time));
      if (ddOnly && reach > 0 && !loaded) band = "open";
      else if (ddOnly && reach > 0) {
        // 水雷戦隊:雷撃の距離の帯(射程の3〜5割)へ詰め、撃ったら反転する。夜は撃ち方待て(発砲の光で居場所を明かさない)
        band = { minM: reach * 0.3, maxM: reach * 0.5 };
        if (sq.torpedoes !== "turnAway" && ms.some((x) => !torpedoesSpent(x, ctx))) set("torpedoes", "turnAway");
        if (night && sq.fire !== "hold") set("fire", "hold");
      } else if (sq.fire !== nightFire) set("fire", nightFire);
      const same = sq.engage && sq.engage.target === target && JSON.stringify(sq.engage.band) === JSON.stringify(band);
      if (!same) set("engage", { target, band });
      // 詰める帯で、まだ帯より遠ければ全速で寄せる(戦速では逃げる敵に追いつけない)
      const tgt = enemyShips.find((c) => c.contactId === target);
      const closeMax = band === "close" ? (ctx.rules.naval?.motion?.engageBands.close.max ?? 0) * squadronMainRange(ms as unknown as Parameters<typeof squadronMainRange>[0], ctx) : 0;
      speed(closeMax > 0 && tgt && distance(tgt.pos, at) > closeMax ? "flank" : "battle");
      flag("smoke", false);
      flag("evade", false);
    } else if (sq.patrol && ms.some((u) => ctx.toes.toes[u.toe]?.ship?.asw)) {
      // 対潜の警戒の幕:哨戒の点を回る対潜の艦は、探信儀の使える微速で回る(哨戒は命令しない限り続く)
      speed("slow");
      flag("smoke", false);
    } else {
      flag("smoke", false);
      const hunt = recent
        .filter((c) => c.currentLevel === 0 && distance(c.pos, at) <= HUNT_RANGE_M && distance(c.pos, at) > HUNT_GIVE_UP_M)
        .sort((p, q) => distance(p.pos, at) - distance(q.pos, at) || (p.contactId < q.contactId ? -1 : 1))[0];
      const carrier = carriers.map(([, c]) => members(c, view)[0]).filter((u): u is Own => !!u).sort((p, q) => distance(p.pos, at) - distance(q.pos, at))[0];
      // 通せんぼ:敵を出口へ通さない条件(exitShare の上限)の出口があり、自分の上級部隊に空母がいない水上の戦隊は、空母の護衛に回らず出口で待つ
      const block = blockObjectives(view, ctx)
        .filter((ob) => navigable(ob, ctx))
        .sort((p, q) => distance(p, at) - distance(q, at) || (p.id < q.id ? -1 : 1))[0];
      const ownCarrier = !!formation?.units.some((x) => ctx.toes.toes[view.own.find((o) => o.id === x)?.toe ?? ""]?.carrier);
      if (carrier && block && !ownCarrier && !weak) {
        if (distance(block, at) > ESCORT_STATION_M) toward(block);
        speed("cruise");
      } else if (carrier) {
        // 空母の護衛:空母のそばにつく
        if (distance(carrier.pos, at) > ESCORT_STATION_M) toward(carrier.pos);
        speed("cruise");
      } else if (weak) {
        // 傷ついた戦隊は探しに出ず、守る目標か、最後に見た敵から離れる
        if (guard) toward(guard);
        else if (hunt) {
          const p = retreatPoint(at, hunt.pos, RETIRE_STEP_M, ctx);
          if (p) toward(p);
        }
      } else if (!defending && hunt) {
        toward(hunt.pos);
        speed(distance(hunt.pos, at) <= BATTLE_SPEED_M ? "battle" : "cruise");
      } else if (goal) {
        want("line_ahead");
        if (distance(goal, at) > goal.radiusM / 2) toward(goal);
        speed("cruise");
      } else if (guard) {
        if (distance(guard, at) > GUARD_RADIUS_M) toward(guard);
      } else {
        const p = searchPoint(lead, view, ctx);
        if (p) toward(p);
        speed("cruise");
      }
    }
    if (onStation.has(id)) for (const k of ["course", "toward", "follow", "engage"] as const) delete o[k];
    if (Object.keys(o).length > 1) out.push(o);
  }
  return out;
}

/** 潜水艦の接触を追う古さの上限(秒)と、対潜の艦が追いに出る距離(m) */
const SUB_HUNT_S = 1800;
const SUB_HUNT_M = 12000;
/** 水上の敵がこの距離(m)の内にいれば、潜水艦を追わず水上の戦いをする */
const SUB_HUNT_SURFACE_M = 25000;
/** 潜水艦の AI:電池がこれを下回れば敵から離れて浮上し充電する。敵の艦がこの距離(m)の内なら浮上しない */
const SUB_RECHARGE_BELOW = 0.3;
const SUB_SURFACE_CLEAR_M = 25000;
/** 潜水艦が狙う敵の艦の重み(大きな艦ほど) */
const SUB_TARGET_WEIGHT: Record<string, number> = { carrier: 10, battleship: 8, battlecruiser: 7, light_carrier: 6, heavy_cruiser: 4, light_cruiser: 3, auxiliary: 2, destroyer: 1, escort: 0.5 };

/** 対潜の艦を持つ水上の戦隊が追う潜水艦(水上の敵が近くにいなければ、いちばん近い知られた潜水艦) */
function subHunt(ms: readonly Own[], subs: readonly Contact[], nearest: Contact | undefined, at: Vec2, ctx: SimContext): Contact | undefined {
  if (subs.length === 0 || !ms.some((u) => ctx.toes.toes[u.toe]?.ship?.asw && (u.asw?.left ?? 1) > 0)) return undefined;
  if (nearest && distance(nearest.pos, at) <= SUB_HUNT_SURFACE_M) return undefined;
  return [...subs].filter((c) => distance(c.pos, at) <= SUB_HUNT_M).sort((p, q) => distance(p.pos, at) - distance(q.pos, at) || (p.contactId < q.contactId ? -1 : 1))[0];
}

/**
 * 潜水艦の戦隊の AI(docs/research/submarines.md の4):
 * - 位置を知られた(撃った・探知された)・魚雷を撃ち尽くした・次発装填中なら、深深度に潜って低速で敵から離れる
 * - 電池が減り、近くに敵の艦がいなければ、浮上して敵から離れ充電する
 * - 見えている敵の大きな艦があれば、潜望鏡深度で雷撃の距離まで詰め、撃ったら反転する(砲は撃たない)
 * - 敵が見えなければ、潜望鏡深度で微速の待ち伏せ(電池を使い過ぎない)
 */
function subOrders(id: string, sq: SquadronState, ms: readonly Own[], enemyShips: readonly Contact[], view: SideView, ctx: SimContext): SeaOrder | null {
  const o: SeaOrder = { squadron: id };
  const at = centroid(ms);
  const battery = Math.min(...ms.map((u) => u.sub!.battery));
  const depthNow = ms[0]!.sub!.target;
  const known = ms.some((u) => Object.entries(u.sub!.contact).some(([side, until]) => side !== view.side && until >= view.time));
  const loaded = ms.some((x) => !torpedoesSpent(x, ctx) && (!x.torpedoLoad || x.torpedoLoad.readyAt <= view.time));
  const nearest = [...enemyShips].sort((p, q) => distance(p.pos, at) - distance(q.pos, at) || (p.contactId < q.contactId ? -1 : 1))[0];
  const reach = torpedoReach(ms, ctx);
  const depth = (d: NonNullable<SeaOrder["depth"]>) => {
    if (depthNow !== d) o.depth = d;
  };
  const speed = (v: SeaOrder["speed"]) => {
    if (sq.speed !== v) o.speed = v;
  };
  const away = (from: Vec2) => {
    const p = retreatPoint(at, from, RETIRE_STEP_M, ctx);
    if (p && (!sq.toward || distance(sq.toward, p) > REAIM_M)) o.toward = p;
    if (sq.engage) o.engage = null;
  };
  if (sq.fire !== "hold") o.fire = "hold";
  if (known || !loaded) {
    // 撃った・見つかった:深く潜って低速で離れる
    depth(battery >= (ctx.rules.naval?.submarines?.battery.deepBelow ?? 0.05) ? "deep" : "periscope");
    speed("slow");
    if (nearest) away(nearest.pos);
  } else if (battery < SUB_RECHARGE_BELOW && (!nearest || distance(nearest.pos, at) > SUB_SURFACE_CLEAR_M)) {
    depth("surface");
    speed("cruise");
    if (nearest) away(nearest.pos);
  } else if (nearest && reach > 0) {
    // 雷撃:いちばん大きな(重みの大きい)敵の艦を、近いほうを先に
    const target = [...enemyShips].sort(
      (p, q) => (SUB_TARGET_WEIGHT[q.shipType ?? ""] ?? 1) - (SUB_TARGET_WEIGHT[p.shipType ?? ""] ?? 1) || distance(p.pos, at) - distance(q.pos, at) || (p.contactId < q.contactId ? -1 : 1),
    )[0]!;
    depth("periscope");
    const band = { minM: reach * 0.1, maxM: reach * 0.3 };
    if (!sq.engage || sq.engage.target !== target.contactId || JSON.stringify(sq.engage.band) !== JSON.stringify(band)) o.engage = { target: target.contactId, band };
    if (sq.torpedoes !== "turnAway") o.torpedoes = "turnAway";
    speed("battle");
  } else {
    // 待ち伏せ
    depth("periscope");
    speed("slow");
  }
  return Object.keys(o).length > 1 ? o : null;
}

/**
 * 任務部隊の配備(AI):空母のいない任務部隊に、夜は単縦の戦列、昼は警戒航行序列を命じる。
 * 基準はいちばん重い砲の戦隊。昼と夜が替われば配備を替える。哨戒中の戦隊がいれば敵に気づくまで命じない
 */
function taskForceOrders(view: SideView, ctx: SimContext): SeaOrder[] {
  const rules = ctx.rules.naval?.taskForces;
  if (!rules) return [];
  const night = view.phase === "night" || !!view.dark;
  const out: SeaOrder[] = [];
  const has = (d: string) => !!rules.dispositions[d];
  // 敵の航空機だけが見えていて、敵の水上の艦を見たことがなければ、配備を解く(航空攻撃だけを受ける艦隊=マレー沖のZ部隊は、
  // 前からの動き=戦隊ごとに集まって対空の守りを固めるほうが、AI 同士の対戦で史実に近い)。何も見ていなければ配備を使う
  const shipsSeen = view.contacts.some((c) => c.branch === "naval" && !c.destroyed);
  const airOnly = !shipsSeen && view.contacts.some((c) => c.branch === "air_group" && view.time - c.lastSeenTime <= 3600);
  for (const [id, tf] of Object.entries(view.taskForces ?? {}).sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    if (tf.side !== view.side || tf.pending?.length) continue;
    const kids = tf.squadrons.filter((fid) => view.squadrons?.[fid] && !view.squadrons[fid]!.retiring);
    if (kids.length < 2) continue;
    const ms = (fid: string) => members(view.squadrons![fid]!, view);
    // 警戒配備で哨戒している戦隊があれば、敵に気づくまで配備を変えない(哨戒の線をくずさない)
    if (kids.some((k) => ms(k).some((u) => u.unready && !u.unready.alarmed))) continue;
    const carrier = kids.find((k) => ms(k).some((u) => ctx.toes.toes[u.toe]?.carrier));
    // 空母のいる任務部隊は配備を使わない(空母の護衛は、空母のそばにつく前からの決まりのほうが、AI 同士の対戦で史実に近い。ミッドウェー)
    if (carrier || tf.carrier) continue;
    if (airOnly) {
      if (tf.disposition) out.push({ squadron: id, disposition: null });
      continue;
    }
    // 夜は単縦の戦列(サボ島沖の三川艦隊・スリガオの米の戦艦の戦列)。夜戦の配備(水雷戦隊を前に出す)は AI 同士で史実から離れた
    const want = night && has("battle_line") ? "battle_line" : has("cruising") ? "cruising" : undefined;
    if (!want || tf.disposition === want) continue;
    // 基準:いちばん重い砲の戦隊(同じなら艦の多い戦隊)
    const guide = [...kids].sort((a, b) => heaviestShell(ms(b), ctx) - heaviestShell(ms(a), ctx) || ms(b).length - ms(a).length || (a < b ? -1 : 1))[0]!;
    out.push({ squadron: id, disposition: want, ...(guide !== tf.guide ? { guide } : {}) });
  }
  return out;
}
