import { aircraftOf, airMissiles, deckClosed, diveCapable, flagshipOf, hasAntiRadiation, loadoutToeId, missionAvailable, type Unit } from "@brigade/sim-core";
import { asPackages } from "./package.js";
import { bearing, distance, terrainSpeed, type SideView, type SimContext, type UnitOrder, type Vec2 } from "@brigade/sim-core";

/**
 * 海戦の AI:艦艇の戦隊と航空隊の命令。陸の部隊とは別に決める(陸の判断には渡さない)。
 * - 空母:輪形陣で、敵の水上部隊が近ければ離れる
 * - 水上の戦隊:単縦陣で、知っている敵の艦艇を追う。弱れば退く。敵が見えなければ、取っていない目標へ向かう
 * - 戦闘機:空母ごとに1隊は上空直衛、残りは攻撃隊の護衛
 * - 攻撃機:行動半径の内の、見えている敵の艦艇(なければ部隊)を攻撃
 * - 索敵機:敵の艦艇が見えていなければ、敵のいそうな方へ索敵
 */

/** 空母が離れ始める、敵の水上部隊との距離(m) */
export const CARRIER_STANDOFF_M = 35000;
/** 空母のいる側の水上の戦隊が、空母から離れて敵の艦艇を追う距離の上限(m)。これより遠い敵は追わず、空母の護衛につく */
const ESCORT_ENGAGE_M = 50000;
/** 護衛が空母から離れすぎたとみなす距離(m) */
const ESCORT_STATION_M = 12000;
/**
 * 水上の戦隊が退く戦力(戦隊の艦の平均)。艦を失うのは大きな痛手なので早めに退く(昼も夜も)。
 * 史実の夜戦も、どちらかが早めに退いて終わることが多い(サボ島沖の三川艦隊は輸送船団を叩かずに引き揚げた)
 */
export const RETIRE_BELOW = 0.6;
/** 1隻でこれより傷ついた艦は、戦隊を離れて敵から離れる(旗艦なら戦隊ごと退く) */
const SHIP_RETIRE_BELOW = 0.5;
/** 傷ついた艦が離れるのは、この距離(m)の内に敵の艦が見えるとき */
const SHIP_RETIRE_CONTACT_M = 30000;
/** 撃ち合いの途中で退く条件付き命令:旗艦の戦力が今より BREAK_OFF_DROP 下がるか SHIP_RETIRE_BELOW を下回ったら、煙幕を張って退く(ターンの途中でも) */
const BREAK_OFF_DROP = 0.25;
/** 退いた戦隊が、見失った敵(最後に見た位置)からさらに離れ続ける距離(m)の目安 */
const RETIRE_KEEP_AWAY_M = 40000;
/** 退くときに下がる距離(m) */
const RETIRE_STEP_M = 15000;
/** 総ターンのこの割合を過ぎたら、空母を見つけていなくても見えている艦を攻撃隊で叩く */
const LATE_SHARE = 0.75;
/** 索敵機どうしの扇の間隔(度。前に見た艦艇の辺りを探し直すとき)と、何も知らないときに索敵機を広げる扇の広さ(度) */
const SCOUT_SPREAD_DEG = 25;
/** 索敵に出す機の少なさの目安:これに満たなければ攻撃機から分けて足す(南太平洋海戦で日本は艦攻・水偵を十数機、米は SBD を16機出した。TODO(要裏取り)) */
const SEARCH_MIN_AIRCRAFT = 12;
/** 攻撃機から分けて索敵に出す機数(1つの隊から) */
const BORROW_AIRCRAFT = 3;
const SEARCH_ARC_DEG = 160;
/** 水上の戦隊が、敵を舷側に置いて回り込む距離(m。これより遠ければ詰める)と、詰めすぎない距離(m) */
const ENGAGE_RANGE_M = 14000;
const MIN_GUN_RANGE_M = 8000;
/** 敵の艦の群れとみなす広さ(m) */
const ENEMY_GROUP_M = 15000;
/** 見積もりで敵の艦の戦力のこの割合を下回れば退く(優勢でなければ、艦を失う撃ち合いには残らない) */
const OUTGUNNED = 1.0;
/** 自陣営が目標(泊地・飛行場の沖など)を持っているときは、守るために劣勢でもこの割合までは踏みとどまる(第三次ソロモン第2夜のリー・第1夜のキャラハン・サマール沖の第3群は数で大きく劣っても戦った) */
const OUTGUNNED_DEFENDING = 0.4;
/** 戦力の見積もりの艦種ごとの重み(AI の目安。駆逐艦を1とする)。艦種の分からない艦は UNKNOWN_SHIP_WEIGHT */
export const SHIP_WEIGHT: Record<string, number> = { battleship: 6, battlecruiser: 5, heavy_cruiser: 3, light_cruiser: 2, carrier: 3, light_carrier: 2, destroyer: 1, escort: 0.6, auxiliary: 0.3 };
export const UNKNOWN_SHIP_WEIGHT = 1.5;
/** 攻撃の目標にする、少し前に見た敵の古さの上限(秒)。空母は5時間前に見たものでも狙う(攻撃隊は自分の目で探しながら向かう) */
const RECENT_S = 5400;
const RECENT_CARRIER_S = 18000;
/** 退く守る側は、守る目標からこの距離(m)の内まで下がる */
const GUARD_HOLD_M = 4000;
/** 主砲の徹甲弾がこれより少なく、魚雷も撃ち尽くした(積んでいない)水上の戦隊は引き揚げる(弾を使い果たした。スラバヤ沖の昼戦) */
const SHELLS_RETIRE_BELOW = 0.25;
/** 引き揚げの点にこれより近ければ、もう命令しない(m) */
const WITHDRAW_ARRIVED_M = 3000;
/** 攻める側の水上の戦隊が、見失った(知らされた)敵の艦を探しに行く距離の上限(m)。目標へ向かう前に、近くにいるはずの敵の艦を叩く */
const HUNT_RANGE_M = 40000;
/** 見失った敵の艦の位置にこれより近づいても見えなければ、あきらめて目標へ向かう(m) */
const HUNT_GIVE_UP_M = 3000;
/** 守る目標(泊地など)からこの距離(m)の内なら、敵が見えるまで持ち場で待つ */
const GUARD_RADIUS_M = 40000;
/** 敵を探しに行くとき、地図の真ん中を越えて敵の側へ進む距離(m) */
const SEARCH_BEYOND_M = 20000;

type Own = SideView["own"][number];

export function isNavalUnit(u: Own, ctx: SimContext): boolean {
  return !!ctx.toes.toes[u.toe]?.naval;
}
export function isAirUnit(u: Own, ctx: SimContext): boolean {
  return !!ctx.toes.toes[u.toe]?.air;
}

/** 艦艇が入れる地点か */
/** 敵の艦を近づけたくない出口:勝利条件で、敵陣営を出口へ通さない(exitShare の上限)目標 */
export function blockObjectives(view: SideView, ctx: SimContext): { id: string; x: number; y: number; radiusM: number }[] {
  return (ctx.scenario.victory[view.side]?.conditions ?? [])
    .flatMap((c) => (c.type === "exitShare" && c.side && c.side !== view.side && c.max !== undefined ? c.objectives : []))
    .map((id) => ctx.scenario.objectives.find((ob) => ob.id === id))
    .filter((ob): ob is NonNullable<typeof ob> => !!ob);
}
/** 通せんぼの出口からこの距離の内の敵の艦は、攻撃隊を温存せずに叩く */
const BLOCK_THREAT_M = 200000;

export function navigable(p: Vec2, ctx: SimContext): boolean {
  if (p.x < 0 || p.y < 0 || p.x > ctx.terrain.cols * ctx.terrain.cellSizeM || p.y > ctx.terrain.rows * ctx.terrain.cellSizeM) return false;
  return terrainSpeed(ctx.terrain.terrainAt(p), "naval", ctx) > 0;
}

/** from から、away と反対の向きへ dist 進んだ地点(海の上に収まらなければ、左右へ振って探す。見つからなければ null) */
/** 艦の取れる動き(naval.stances)のうち、候補の順で最初にあるもの。なければ標準 */
/** 主砲(いちばん重い弾の砲)の残りの徹甲弾の割合。数えない砲・まだ撃っていない艦は1 */
export function mainApLeft(x: Own, ctx: SimContext): number {
  const bs = (ctx.toes.toes[x.toe]?.ship?.batteries ?? []).filter((b) => b.apPerGun !== undefined && ctx.weapons.weapons[b.weapon]?.naval);
  if (bs.length === 0 || !x.shells) return 1;
  const kg = (w: string) => ctx.weapons.weapons[w]!.naval!.shellKg;
  const main = bs.reduce((m, b) => (kg(b.weapon) > kg(m.weapon) ? b : m)).weapon;
  const start = bs.filter((b) => b.weapon === main).reduce((t, b) => t + b.guns * (b.apPerGun ?? 0), 0);
  const left = x.shells[main]?.ap;
  return start > 0 && left !== undefined ? left / start : 1;
}

/** 魚雷を撃ち尽くした(発射管がなければ撃ち尽くしたとみなす) */
export function torpedoesSpent(x: Own, ctx: SimContext): boolean {
  const tubes = (ctx.toes.toes[x.toe]?.ship?.batteries ?? []).some((b) => !!ctx.weapons.weapons[b.weapon]?.torpedoRun);
  return !tubes || (!!x.torpedoLoad && x.torpedoLoad.salvosLeft <= 0);
}

function shipMove(prefer: string[], ctx: SimContext): string {
  return prefer.find((x) => ctx.rules.naval?.stances?.includes(x)) ?? ctx.rules.defaultStance;
}

/** 敵を探しに行く先:最後に見た敵の艦(撃破を確かめていないもの)。なければ、自陣営の艦の重心から地図の真ん中を越えた先 SEARCH_BEYOND_M */
export function searchPoint(u: Own, view: SideView, ctx: SimContext): Vec2 | null {
  const ghost = view.contacts
    .filter((c) => c.branch === "naval" && !c.destroyed)
    .sort((p, q) => q.lastSeenTime - p.lastSeenTime || distance(p.pos, u.pos) - distance(q.pos, u.pos) || (p.contactId < q.contactId ? -1 : 1))[0];
  if (ghost && distance(ghost.pos, u.pos) > 2000) return { x: ghost.pos.x, y: ghost.pos.y };
  const ships = view.own.filter((x) => isNavalUnit(x, ctx) && x.strength > 0);
  const c = { x: ctx.terrain.widthM / 2, y: ctx.terrain.heightM / 2 };
  const g = { x: ships.reduce((t, x) => t + x.pos.x, 0) / ships.length, y: ships.reduce((t, x) => t + x.pos.y, 0) / ships.length };
  const d = distance(g, c);
  const p = d > 1 ? { x: c.x + ((c.x - g.x) / d) * SEARCH_BEYOND_M, y: c.y + ((c.y - g.y) / d) * SEARCH_BEYOND_M } : c;
  const clamp = { x: Math.max(1000, Math.min(ctx.terrain.widthM - 1000, p.x)), y: Math.max(1000, Math.min(ctx.terrain.heightM - 1000, p.y)) };
  return navigable(clamp, ctx) ? clamp : navigable(c, ctx) ? c : null;
}

export function retreatPoint(from: Vec2, away: Vec2, dist: number, ctx: SimContext): Vec2 | null {
  const b = bearing(away, from);
  for (const turn of [0, 30, -30, 60, -60, 90, -90]) {
    const rad = ((b + turn) * Math.PI) / 180;
    const p = { x: from.x + Math.sin(rad) * dist, y: from.y + Math.cos(rad) * dist };
    if (navigable(p, ctx)) return p;
  }
  return null;
}

function formationOrder(u: Own, want: string, ctx: SimContext): string | undefined {
  if (!ctx.rules.naval || !(want in ctx.rules.naval.formations)) return undefined;
  const now = u.navalChange?.to ?? u.navalFormation ?? ctx.rules.naval.defaultFormation;
  return now === want ? undefined : want;
}

export function navalAirOrders(view: SideView, ctx: SimContext, missions = true, packages = true): UnitOrder[] {
  const out = navalAirOrdersRaw(view, ctx);
  const done = missions ? threatCap(supportAirOrders(alertSpares(sweepSpares(withMissions(out, view, ctx), view, ctx), view, ctx), view, ctx), view, ctx) : out;
  // 同じ目標へ出す攻撃機・戦闘機は攻撃隊にまとめる(PKG3)
  return packages ? asPackages(done, view, ctx) : done;
}

/** 敵機の脅威とみなす距離(m。母艦から。AIR4) */
const THREAT_M = 400000;
/** 見失った敵機を脅威と数え続ける時間(秒) */
const THREAT_RECENT_S = 1800;

/**
 * 敵機の脅威(AIR4):母艦・陸の飛行場から THREAT_M の内に、少し前までに敵の航空隊が見えたか。
 * 脅威のある間は上空直衛を交代(3分の1ずつ)で出さず、戦闘機をまとめて上げる
 * (誘導弾の爆撃機は即時待機の半径の外から撃つので、交代の薄い直衛では止めきれなかった。docs/air-missions.md の14)。
 * 対艦誘導弾のある時代だけ
 */
export function airThreat(view: SideView, ctx: SimContext): boolean {
  const homes = view.own.filter((x) => x.strength > 0 && (ctx.toes.toes[x.toe]?.carrier || ctx.toes.toes[x.toe]?.airbase));
  // 対艦誘導弾のある時代(ルールパックの naval.missiles)だけ。それより前は敵の攻撃隊が近くまで来るので、
  // 即時待機の戦闘機が間に合い、交代の薄い直衛のままのほうが史実に近い(ミッドウェーで確かめた)
  if (homes.length === 0 || !ctx.rules.naval?.missiles) return false;
  return view.contacts.some(
    (c) =>
      c.branch === "air_group" &&
      !c.destroyed &&
      (c.currentLevel > 0 || view.time - c.lastSeenTime <= THREAT_RECENT_S) &&
      homes.some((h) => distance(h.pos, c.pos) <= THREAT_M),
  );
}

/** 脅威のある間は、交代で直衛を出している戦闘機の隊の残りも上げる(AIR4) */
function threatCap(out: UnitOrder[], view: SideView, ctx: SimContext): UnitOrder[] {
  if (!airThreat(view, ctx)) return out;
  const extra: UnitOrder[] = [];
  for (const g of view.own) {
    const st = g.air?.standing;
    if (!st || st.order.kind !== "cap" || g.air!.status !== "ready" || g.strength <= 0) continue;
    if (ctx.toes.toes[g.toe]?.air?.role !== "fighter") continue;
    extra.push({ unitId: g.id, air: { kind: "cap", over: st.order.over } });
  }
  if (extra.length === 0) return out;
  const ids = new Set(extra.map((o) => o.unitId));
  return [...out.filter((o) => !ids.has(o.unitId)), ...extra];
}

/** 支援の機(電子妨害・給油機・SEAD の隊。AIR3):ふつうの攻撃・索敵・直衛には使わない */
export function isSupportAir(u: Own, ctx: SimContext): boolean {
  const air = ctx.toes.toes[u.toe]?.air;
  return !!air && (!!air.jammer || !!air.tanker || (!!ctx.rules.airGroups?.sead && hasAntiRadiation(u, ctx)));
}

/** 支援の機の区域の半径(m) */
const SUPPORT_AREA_M = 20000;

/**
 * 支援の機の命令(AIR3。任務プリセットがあるときだけ):
 * 電子妨害の機は、このターンに出す攻撃隊の行き先の手前(基地から7割)の上で周回する。
 * 給油機は、上がっている味方の戦闘機の真ん中(いなければ基地から敵の方へ少し)で周回する(周回している間、味方の行動半径が延びる)。
 * SEAD の隊は、知っているいちばん近い敵の地対空の陣地の手前 25km の上を回る(撃てば撃ち返す)
 */
function supportAirOrders(out: UnitOrder[], view: SideView, ctx: SimContext): UnitOrder[] {
  const ms = ctx.rules.airGroups?.missions;
  if (!ms) return out;
  const find = (flag: "jam" | "tanker" | "sead") => Object.keys(ms).find((k) => ms[k]![flag] && missionAvailable(ms[k]!, ctx));
  const busy = new Set(out.map((o) => o.unitId));
  const extra: UnitOrder[] = [];
  const basePos = (g: Own): Vec2 | undefined => (g.air?.baseId !== undefined ? view.own.find((x) => x.id === g.air!.baseId)?.pos : g.air?.basePos);
  const toward = (from: Vec2, to: Vec2, share: number): Vec2 => ({ x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share });
  // このターンに出す攻撃隊の行き先
  const strikeAt = out
    .map((o) => (o.air?.kind === "strike" ? view.contacts.find((c) => c.contactId === (o.air as { target: string }).target)?.pos : undefined))
    .find((p): p is Vec2 => !!p);
  const sams = view.contacts.filter((c) => !c.destroyed && c.branch === "anti_aircraft" && !c.airbase);
  for (const g of view.own) {
    const a = g.air;
    if (!a || a.status !== "ready" || a.standing || busy.has(g.id) || g.strength <= 0 || !isSupportAir(g, ctx)) continue;
    const spec = ctx.toes.toes[g.toe]!.air!;
    const home = basePos(g);
    if (!home) continue;
    let mission: string | undefined;
    let area: Vec2 | undefined;
    if (spec.jammer) {
      mission = find("jam");
      if (strikeAt) area = toward(home, strikeAt, 0.7);
    } else if (spec.tanker) {
      mission = find("tanker");
      // 上空直衛・区域の哨戒に上がっている味方の戦闘機の真ん中(給油を受けられるように)。いなければ基地から敵の方へ少し
      // (このターンに出す上空直衛・区域の哨戒の行き先も数える)
      const fighter = (id: string) => ctx.toes.toes[view.own.find((x) => x.id === id)?.toe ?? ""]?.air?.role === "fighter";
      const caps: Vec2[] = [
        ...view.own.filter((x) => x.air?.status === "cap" && fighter(x.id)).map((x) => x.pos),
        ...out.flatMap((o) =>
          !fighter(o.unitId) ? [] : o.air?.kind === "patrol" ? [o.air.area] : o.air?.kind === "cap" ? [view.own.find((x) => x.id === (o.air as { over: string }).over)?.pos].filter((p): p is Vec2 => !!p) : [],
        ),
      ];
      area = caps.length > 0
        ? { x: caps.reduce((t, p) => t + p.x, 0) / caps.length, y: caps.reduce((t, p) => t + p.y, 0) / caps.length }
        : toward(home, enemyGuess(view, ctx), 0.15);
    } else {
      mission = find("sead");
      const site = [...sams].sort((p, q) => distance(p.pos, home) - distance(q.pos, home) || (p.contactId < q.contactId ? -1 : 1))[0];
      if (site) {
        const d = distance(site.pos, home);
        area = d > 25000 ? toward(site.pos, home, 25000 / d) : home;
      }
    }
    if (!mission || !area) continue;
    extra.push({ unitId: g.id, air: { kind: "patrol", area, radiusM: SUPPORT_AREA_M, mission } });
  }
  return [...out, ...extra];
}

/** 反跳爆撃で狙う艦種(装甲の薄い艦。AIR3) */
const SKIP_TYPES = new Set(["destroyer", "escort", "auxiliary"]);

/** 即時待機で守る半径(m。AIR2) */
const ALERT_RADIUS_M = 60000;

/**
 * 母艦で待機していて、このターンに命令のない戦闘機の隊は、母艦の上の即時待機に置く(AIR2。敵の攻撃機が来たら半分ずつ上げる)。
 * もう即時待機の隊・持ち場の任務の隊はそのまま
 */
function alertSpares(out: UnitOrder[], view: SideView, ctx: SimContext): UnitOrder[] {
  const ms = ctx.rules.airGroups?.missions;
  const preset = ms ? Object.keys(ms).find((k) => ms[k]!.kind === "alert") : undefined;
  if (!preset) return out;
  const busy = new Set(out.map((o) => o.unitId));
  const extra: UnitOrder[] = [];
  for (const g of view.own) {
    const a = g.air;
    if (!a || a.status !== "ready" || a.alert || a.standing || busy.has(g.id) || g.strength <= 0) continue;
    if (ctx.toes.toes[g.toe]?.air?.role !== "fighter" || a.baseId === undefined) continue;
    const base = view.own.find((x) => x.id === a.baseId && x.strength > 0);
    if (!base || !ctx.toes.toes[base.toe]?.carrier) continue;
    extra.push({ unitId: g.id, air: { kind: "alert", over: base.id, radiusM: ALERT_RADIUS_M, mission: preset } });
  }
  return [...out, ...extra];
}

/**
 * 航空隊の命令に任務プリセットを付ける(docs/air-missions.md。ルールパックに airGroups.missions があるときだけ):
 * 攻撃機の攻撃は、艦には魚雷の隊は雷撃・爆弾の隊は急降下爆撃、敵の飛行場には飛行場への攻撃、陸の部隊には急降下爆撃。
 * 空母の上空直衛は上空直衛(交代で上がる)。兵装の合わない任務・対艦誘導弾の隊・戦闘機の護衛には付けない
 */
function withMissions(out: UnitOrder[], view: SideView, ctx: SimContext): UnitOrder[] {
  const ms = ctx.rules.airGroups?.missions;
  if (!ms) return out;
  const fits = (id: string, kind: string, role: string, ord: "bomb" | "torpedo" | undefined) => {
    const m = ms[id];
    return !!m && m.kind === kind && (!m.roles || m.roles.includes(role)) && (!m.loadout || m.loadout === ord);
  };
  // そろえて入る:同じ目標へこのターンに2隊以上の攻撃機を出すなら、攻撃隊にまとめられなかった隊も目標の手前でそろえる(雷爆同時。AIR2。画面の「協同攻撃」の札は攻撃隊へ組み込んだ)
  const strikesOn = new Map<string, number>();
  for (const o of out) {
    const g = view.own.find((x) => x.id === o.unitId);
    if (o.air?.kind === "strike" && g && ctx.toes.toes[g.toe]?.air?.role === "strike") strikesOn.set(o.air.target, (strikesOn.get(o.air.target) ?? 0) + 1);
  }
  const escortId = Object.keys(ms).find((k) => ms[k]!.escort && fits(k, "strike", "fighter", undefined));
  // 敵機の脅威のある間は、上空直衛を交代で出さない(AIR4)
  const threat = airThreat(view, ctx);
  return out.map((o) => {
    const g = view.own.find((x) => x.id === o.unitId);
    const a = o.air;
    if (!g || !a || (a.kind !== "strike" && a.kind !== "cap")) return o;
    const role = ctx.toes.toes[g.toe]!.air!.role;
    const ord = groupOrdnance(g, ctx);
    let id: string | undefined;
    if (a.kind === "strike") {
      // 戦闘機の攻撃は攻撃隊の護衛(AIR2)
      if (role === "fighter" && escortId) return { ...o, air: { ...a, mission: escortId } };
      if (role !== "strike") return o;
      // 対艦誘導弾の隊は誘導弾攻撃(AIR3)
      if (airMissiles(g as unknown as Unit, ctx).length > 0) {
        const mid = Object.keys(ms).find((k) => ms[k]!.missile && fits(k, "strike", role, undefined));
        return mid ? { ...o, air: { ...a, mission: mid } } : o;
      }
      return withPreset(o, a, fits, role, ord, view, (strikesOn.get(a.target) ?? 0) >= 2, ctx);
    } else {
      // 早期警戒機・航空戦だけの作戦の直衛(施設の上)は今のまま
      const over = view.own.find((x) => x.id === a.over);
      if (role !== "fighter" || a.aircraft !== undefined || !over || !ctx.toes.toes[over.toe]?.carrier || threat) return o;
      id = Object.keys(ms).find((k) => fits(k, "cap", role, ord));
      if (!id) return o;
      // 守る範囲(制空の円。CAP3):交代で上がる機数で厚さが「普通」になる広さ。
      // 冷戦(追う距離の決まり capPursuitM のあるルールパック)は前のまま=遠くまで追う(狭い円では誘導弾の爆撃機を逃した。東地中海で確かめた)
      const r = ctx.rules.airGroups?.capPursuitM !== undefined ? undefined : coverRadiusFor(Math.ceil(aircraftOf(ctx.toes.toes[g.toe]!) * g.strength * (ms[id]!.rotate ?? 1)), ctx);
      if (r !== undefined) return { ...o, air: { ...a, mission: id, pursuitM: r } };
    }
    return { ...o, air: { ...a, mission: id } };
  });
}

/**
 * 味方の攻撃のときの空域の制圧(CAP3):同じ母艦・飛行場から同じ目標へ攻撃機と一緒に出す護衛の戦闘機が2隊以上あれば、
 * いちばん大きな1隊を護衛から外し、目標の上へ制空(全力)で先に出す(敵の直衛を先に削る)。円の半径は隊の全機で厚さが「普通」になる広さ
 */
function sweepSpares(out: UnitOrder[], view: SideView, ctx: SimContext): UnitOrder[] {
  const ms = ctx.rules.airGroups?.missions;
  const preset = ms ? Object.keys(ms).find((k) => ms[k]!.kind === "patrol" && ms[k]!.pursue === "all" && (!ms[k]!.roles || ms[k]!.roles!.includes("fighter")) && missionAvailable(ms[k]!, ctx)) : undefined;
  if (!preset) return out;
  const own = new Map(view.own.map((u) => [u.id, u]));
  const roleOf = (id: string) => ctx.toes.toes[own.get(id)?.toe ?? ""]?.air?.role;
  // 目標と基地ごとの、攻撃機の有無と護衛の戦闘機
  const groups = new Map<string, { strike: boolean; escorts: Own[] }>();
  for (const o of out) {
    const g = own.get(o.unitId);
    if (o.air?.kind !== "strike" || !g || g.air?.status !== "ready" || g.air.baseId === undefined) continue;
    const key = `${o.air.target}|${g.air.baseId}`;
    const e = groups.get(key) ?? { strike: false, escorts: [] };
    if (roleOf(g.id) === "strike") e.strike = true;
    else if (roleOf(g.id) === "fighter") e.escorts.push(g);
    groups.set(key, e);
  }
  const replace = new Map<string, UnitOrder>();
  for (const [key, e] of groups) {
    if (!e.strike || e.escorts.length < 2) continue;
    const target = view.contacts.find((c) => c.contactId === key.slice(0, key.lastIndexOf("|")));
    if (!target) continue;
    const f = [...e.escorts].sort((p, q) => q.strength - p.strength || (p.id < q.id ? -1 : 1))[0]!;
    const radiusM = coverRadiusFor(Math.round(aircraftOf(ctx.toes.toes[f.toe]!) * f.strength), ctx);
    if (radiusM === undefined) continue;
    replace.set(f.id, { unitId: f.id, air: { kind: "patrol", area: { ...target.pos }, radiusM, mission: preset } });
  }
  return out.map((o) => replace.get(o.unitId) ?? o);
}

/** AI の制空の円で狙う厚さ(CAP3。1=普通) */
const COVER_THICKNESS = 1;

/**
 * 制空の円の半径(CAP3):n 機で厚さが COVER_THICKNESS になる広さ(airGroups.coverage)。空戦の届く距離の2倍より狭くはせず、
 * 追う距離の決まり(capPursuitM)より広くはしない。決まりがなければ undefined(前のまま、守る範囲を決めない)
 */
export function coverRadiusFor(n: number, ctx: SimContext): number | undefined {
  const r = ctx.rules.airGroups;
  const cv = r?.coverage;
  if (!cv || n <= 0) return undefined;
  const want = cv.refRadiusM * Math.sqrt(n / (cv.refAircraft * COVER_THICKNESS));
  const lo = 2 * (r.interceptRadiusM ?? 8000);
  const hi = r.capPursuitM ?? Infinity;
  return Math.round(Math.min(hi, Math.max(lo, want)) / 1000) * 1000;
}

/** 攻撃機の攻撃の任務:艦へは雷撃・急降下爆撃、敵の飛行場へは飛行場への攻撃、陸へは急降下爆撃。sync なら協同攻撃でそろえる */
function withPreset(
  o: UnitOrder,
  a: Extract<NonNullable<UnitOrder["air"]>, { kind: "strike" }>,
  fits: (id: string, kind: string, role: string, ord: "bomb" | "torpedo" | undefined) => boolean,
  role: string,
  ord: "bomb" | "torpedo" | undefined,
  view: SideView,
  sync: boolean,
  ctx?: SimContext,
): UnitOrder {
  const c = view.contacts.find((x) => x.contactId === a.target);
  if (!c) return o;
  // 爆弾の隊は、装甲の薄い艦(駆逐艦・護衛艦・補助艦)には反跳爆撃(その年に使えれば。AIR3)
  const thin = c.branch === "naval" && ord === "bomb" && !!c.shipType && SKIP_TYPES.has(c.shipType) && !!ctx && missionAvailable(ctx.rules.airGroups?.missions?.skip ?? {}, ctx);
  let id = c.branch === "naval" ? (ord === "torpedo" ? "torpedo" : thin ? "skip" : "dive") : c.airbase ? "airfield" : "dive";
  if (!fits(id, "strike", role, ord) && id === "skip") id = "dive";
  if (!fits(id, "strike", role, ord) && id === "airfield") id = "dive";
  // 急降下爆撃のできない中爆・重爆は任務を付けない(爆弾の当たりやすさは武器の accuracy=水平爆撃のまま)
  const own = view.own.find((x) => x.id === o.unitId);
  if (id === "dive" && ctx && own && !diveCapable(own.air?.convertTo ?? own.toe, ctx)) return o;
  if (!fits(id, "strike", role, ord)) return o;
  return { ...o, air: { ...a, mission: id, ...(sync ? { sync: true } : {}) } };
}

function navalAirOrdersRaw(view: SideView, ctx: SimContext): UnitOrder[] {
  const out: UnitOrder[] = [];
  // 戦闘配置についていない艦(敵に気づいていない)は命令を受けないので、命令しない
  const own = view.own.filter((u) => u.strength > 0 && !u.routed && !(u.unready && !u.unready.alarmed)).sort((p, q) => (p.id < q.id ? -1 : 1));
  const seen = view.contacts.filter((c) => c.currentLevel > 0);
  const enemyShips = seen.filter((c) => c.branch === "naval");
  /** 少し前までに見た敵の艦艇(索敵をやめる判断に使う) */
  const recentShips = view.contacts.filter((c) => c.branch === "naval" && (c.currentLevel > 0 || view.time - c.lastSeenTime <= RECENT_S));
  const isAirContact = (c: SideView["contacts"][number]) => c.branch === "air_group";
  /** 探しに行く、見失った敵の艦(いちばん近いもの。戦える相手だけ) */
  const hunt = (u: Own) =>
    recentShips
      .filter((c) => c.currentLevel === 0 && !c.destroyed && distance(c.pos, u.pos) <= HUNT_RANGE_M && distance(c.pos, u.pos) > HUNT_GIVE_UP_M)
      .sort((p, q) => distance(p.pos, u.pos) - distance(q.pos, u.pos) || (p.contactId < q.contactId ? -1 : 1))[0];
  // 1) 艦艇の戦隊
  const ownCarriers = own.filter((x) => isNavalUnit(x, ctx) && ctx.toes.toes[x.toe]!.carrier);
  /** 水上の戦隊が護衛する空母(いちばん近い味方の空母) */
  const myCarrier = (u: Own) => [...ownCarriers].sort((p, q) => distance(p.pos, u.pos) - distance(q.pos, u.pos) || (p.id < q.id ? -1 : 1))[0];
  // 1隻ずつの艦は、戦隊の旗艦にだけ命令する(ほかの艦は持ち場につく)
  const ownById = new Map(view.own.map((x) => [x.id, x as unknown as Unit]));
  // 戦隊の命令の決まりがあれば、艦は戦隊の AI(sea.ts)が受け持つ
  const legacyShips = !ctx.rules.naval?.motion;
  for (const u of own.filter((x) => legacyShips && isNavalUnit(x, ctx) && flagshipOf(x as unknown as Unit, ownById, ctx).id === x.id)) {
    const toe = ctx.toes.toes[u.toe]!;
    const nearest = [...enemyShips].sort((p, q) => distance(p.pos, u.pos) - distance(q.pos, u.pos) || (p.contactId < q.contactId ? -1 : 1))[0];
    const o: UnitOrder = { unitId: u.id };
    // 艦の動き(回避運動・煙幕):退くときは煙幕(なければ回避)、敵の水上艦に迫られた空母は回避、それ以外は標準
    let move: string | undefined = ctx.rules.defaultStance;
    /** 退いている(傷ついた・負けている・艦を失った)。退く戦隊には雷撃の条件付き命令を出さない */
    let retiring = false;
    /** 急ぎ度に追われて目標へ突き進む戦隊(退く条件付き命令も出さない) */
    let pressing = false;
    // 引き揚げの刻限(シナリオの withdrawBy):過ぎたら、敵がいても引き揚げる(夜明けの空襲を避ける三川・近藤)
    const withdraw = ctx.scenario.withdrawBy.find((w) => w.side === view.side && view.turn >= w.fromTurn);
    if (withdraw) {
      const dest = { x: withdraw.x, y: withdraw.y };
      const last = u.route.at(-1);
      if (distance(u.pos, dest) > WITHDRAW_ARRIVED_M && (!last || distance(last, dest) > WITHDRAW_ARRIVED_M)) o.waypoints = [dest];
      if (u.pursuing !== undefined) o.pursue = null;
      retiring = true;
    } else if (toe.carrier) {
      const f = formationOrder(u, "ring", ctx);
      if (f) o.navalFormation = f;
      if (nearest && distance(nearest.pos, u.pos) < CARRIER_STANDOFF_M) {
        const p = retreatPoint(u.pos, nearest.pos, RETIRE_STEP_M, ctx);
        if (p) o.waypoints = [p];
        move = shipMove(["evade"], ctx);
      }
    } else {
      const f = formationOrder(u, "line_ahead", ctx);
      if (f) o.navalFormation = f;
      // 戦隊の艦(旗艦と、ついて来る艦)と、近くの見えている敵の艦の数・戦力の見積もり
      const mates = own.filter((x) => isNavalUnit(x, ctx) && flagshipOf(x as unknown as Unit, ownById, ctx).id === u.id);
      // 艦種の重み × 戦力(敵は報告された艦種と見積もりの戦力)
      const ourPower = mates.reduce((t, x) => t + x.strength * (SHIP_WEIGHT[ctx.toes.toes[x.toe]!.ship?.type ?? ""] ?? UNKNOWN_SHIP_WEIGHT), 0);
      const theirPower = nearest
        ? enemyShips.filter((c) => distance(c.pos, nearest.pos) <= ENEMY_GROUP_M).reduce((t, c) => t + (c.estimatedStrength ?? 1) * (SHIP_WEIGHT[c.shipType ?? ""] ?? UNKNOWN_SHIP_WEIGHT), 0)
        : 0;
      // 守る目標(自陣営が持つ海の上の目標。いちばん近いもの)。守る側は劣勢でも踏みとどまり、退くときは目標へ下がる
      const guard = ctx.scenario.objectives
        .filter((ob) => view.objectives[ob.id] === view.side && navigable(ob, ctx))
        .sort((p, q) => distance(p, u.pos) - distance(q, u.pos) || (p.id < q.id ? -1 : 1))[0];
      const defending = !!guard;
      const fallBack = (from: Vec2): Vec2 | null => (guard && distance(guard, u.pos) > GUARD_HOLD_M ? { x: guard.x, y: guard.y } : retreatPoint(u.pos, from, RETIRE_STEP_M, ctx));
      const destroyersOnly = mates.every((x) => ctx.toes.toes[x.toe]!.ship?.type === "destroyer");
      // 戦隊の始めの艦(シナリオの上級部隊)のうち沈んだもの。1隻でも失えば退く
      const squadron = Object.values(ctx.formations ?? {}).find((f) => f.units.includes(u.id));
      const lostShips = squadron ? squadron.units.filter((id) => !view.own.some((x) => x.id === id && x.strength > 0)).length : 0;
      // 夜の駆逐艦の戦隊は、魚雷を撃ち尽くしたか次発装填の最中なら引き揚げる(タサファロンガ沖の田中は1度の雷撃で引き揚げた)
      const spentTorpedoes = destroyersOnly && (view.phase === "night" || !!view.dark) && !!u.torpedoLoad && (u.torpedoLoad.salvosLeft <= 0 || u.torpedoLoad.readyAt > view.time);
      // 弾を使い果たした:主砲の徹甲弾が少なく、魚雷も撃ち尽くした(積んでいない)
      const spentShells = mates.reduce((t, x) => t + mainApLeft(x, ctx), 0) / Math.max(1, mates.length) < SHELLS_RETIRE_BELOW && mates.every((x) => torpedoesSpent(x, ctx));
      const weak = mates.reduce((t, x) => t + x.strength, 0) / Math.max(1, mates.length) < RETIRE_BELOW || u.strength < SHIP_RETIRE_BELOW || lostShips > 0 || spentTorpedoes || spentShells;
      // 最後に見た敵の艦(見失っても、退いた戦隊はそこから離れ続ける)
      const ghost = view.contacts
        .filter((c) => c.branch === "naval" && !c.destroyed)
        .sort((p, q) => q.lastSeenTime - p.lastSeenTime || (p.contactId < q.contactId ? -1 : 1))[0];
      // 急ぎ度(勝利条件の urgency):上級司令部の時刻表に追われる攻め手の戦隊は、劣勢でも艦を失っても退かず、取っていない目標へ進み続ける
      // (捷一号作戦の西村は、夜明けにレイテ湾へ着く時刻表のまま北へ突き進んだ)。撃ち合いは進みながら自動で撃つ
      const urgency = ctx.scenario.victory[view.side]?.urgency ?? 0;
      const urgent = urgency > 0 && ctx.scenario.maxTurns - view.turn + 1 <= urgency * ctx.scenario.maxTurns;
      const pressGoal = urgent && !defending
        ? ctx.scenario.objectives.filter((ob) => view.objectives[ob.id] !== view.side && navigable(ob, ctx)).sort((p, q) => distance(p, u.pos) - distance(q, u.pos) || (p.id < q.id ? -1 : 1))[0]
        : undefined;
      if (pressGoal) {
        pressing = true;
        const last = u.route.at(-1);
        if (!last || distance(last, pressGoal) > pressGoal.radiusM / 2) o.waypoints = [{ x: pressGoal.x, y: pressGoal.y }];
        if (u.pursuing !== undefined) o.pursue = null;
      } else if (nearest && (weak || ourPower < theirPower * (defending ? OUTGUNNED_DEFENDING : OUTGUNNED))) {
        // 退く:傷ついたか、見積もりで負けている。煙幕を張って下がる(守る側は守る目標へ)
        const p = fallBack(nearest.pos);
        if (p) o.waypoints = [p];
        move = shipMove(["smoke", "evade"], ctx);
        retiring = true;
      } else if (nearest && (!myCarrier(u) || distance(nearest.pos, u.pos) <= ESCORT_ENGAGE_M)) {
        const d = distance(nearest.pos, u.pos);
        if (destroyersOnly && (view.phase === "night" || view.dark)) {
          // 駆逐艦の夜襲:雷撃の距離まで詰め、届く距離に入ったら敵を舷側に置くように回り込む(戦隊の全艦の発射管を向ける。魚雷は向けば自動で撃つ)
          const reach = Math.max(0, ...(toe.ship?.batteries ?? []).map((b) => ctx.weapons.weapons[b.weapon]?.torpedoRun?.rangeM ?? 0));
          const beam = reach > 0 && d <= reach ? beamPoint(u, nearest.pos, d, ctx, myCarrier(u)?.pos) : null;
          if (beam) o.waypoints = [beam];
          else if (u.pursuing !== nearest.contactId) o.pursue = nearest.contactId;
          // 射程いっぱいから撃ったら反転して離れる(撃ち合いに巻き込まれない)
          const tubes = (toe.ship?.batteries ?? []).some((b) => !!ctx.weapons.weapons[b.weapon]?.torpedoRun);
          if (!u.torpedoTurnAway && ctx.rules.naval?.torpedoes && tubes) o.torpedoTurnAway = true;
        } else if (d <= ENGAGE_RANGE_M) {
          // 主砲の射程の内:敵を舷側に置くように回り込む(今の距離を保ち、針路を大きく変えない側へ)
          const p = beamPoint(u, nearest.pos, Math.max(MIN_GUN_RANGE_M, d), ctx, myCarrier(u)?.pos);
          if (p) o.waypoints = [p];
        } else if (u.pursuing !== nearest.contactId) o.pursue = nearest.contactId;
      } else if (weak && ghost && distance(ghost.pos, u.pos) < RETIRE_KEEP_AWAY_M) {
        // 傷ついた戦隊は、見失った敵を探しに戻らず、最後に見た位置から離れ続ける(守る側は守る目標へ)
        const p = fallBack(ghost.pos);
        if (p) o.waypoints = [p];
        retiring = true;
      } else if (!weak && !defending && !myCarrier(u) && hunt(u)) {
        // 攻める側:少し前に見た(知らされた)敵の艦が近くにいれば、目標へ向かう前に探しに行く(サボ島沖の三川は泊地の前に重巡を叩いた)
        const h = hunt(u)!;
        o.waypoints = [{ x: h.pos.x, y: h.pos.y }];
      } else if (myCarrier(u)) {
        // 空母の護衛:空母のそばに戻る
        const cv = myCarrier(u)!;
        if (distance(cv.pos, u.pos) > ESCORT_STATION_M) o.waypoints = [{ x: cv.pos.x, y: cv.pos.y }];
        else if (u.pursuing !== undefined) o.pursue = null;
      } else if (!weak && u.route.length === 0 && u.pursuing === undefined) {
        // 敵の艦艇が見えなければ、取っていない目標(海の上)へ(傷ついた戦隊は探しに出ない)
        const goal = ctx.scenario.objectives
          .filter((ob) => view.objectives[ob.id] !== view.side && navigable(ob, ctx))
          .sort((p, q) => distance(p, u.pos) - distance(q, u.pos) || (p.id < q.id ? -1 : 1))[0];
        if (goal && distance(goal, u.pos) > goal.radiusM / 2) o.waypoints = [{ x: goal.x, y: goal.y }];
        else if (!goal) {
          // 自陣営が持つ目標(泊地など)があれば、守る側として近くで待つ(遠ければ戻る)。なければ敵を探しに出る:最後に見た敵の艦か、海の真ん中を越えて敵の側へ
          const held = ctx.scenario.objectives
            .filter((ob) => view.objectives[ob.id] === view.side && navigable(ob, ctx))
            .sort((p, q) => distance(p, u.pos) - distance(q, u.pos) || (p.id < q.id ? -1 : 1))[0];
          if (held) {
            if (distance(held, u.pos) > GUARD_RADIUS_M) o.waypoints = [{ x: held.x, y: held.y }];
          } else {
            const p = searchPoint(u, view, ctx);
            if (p) o.waypoints = [p];
          }
        }
      }
    }
    // 夜の駆逐艦の戦隊は、魚雷が残っていて退いていなければ撃ち方待て(発砲の光で居場所を明かさずに雷撃する。撃ってきた艦には撃ち返す)
    const nightDd = !toe.carrier && (view.phase === "night" || !!view.dark) && own.filter((x) => isNavalUnit(x, ctx) && flagshipOf(x as unknown as Unit, ownById, ctx).id === u.id).every((x) => ctx.toes.toes[x.toe]!.ship?.type === "destroyer");
    if (nightDd && !retiring && (!u.torpedoLoad || u.torpedoLoad.salvosLeft > 0)) move = shipMove(["hold_fire", ctx.rules.defaultStance], ctx);
    if (move !== undefined && move !== u.stance && (ctx.rules.naval?.stances?.includes(move) ?? false)) o.stance = move;
    // 夜の駆逐艦の戦隊:敵を魚雷の届く距離に見つけたら、ターンの途中でも雷撃して反転する(条件付き命令。夜戦はターンの中で決まる)
    const reachM = Math.max(0, ...(toe.ship?.batteries ?? []).map((b) => ctx.weapons.weapons[b.weapon]?.torpedoRun?.rangeM ?? 0));
    const dd = !toe.carrier && own.filter((x) => isNavalUnit(x, ctx) && flagshipOf(x as unknown as Unit, ownById, ctx).id === u.id).every((x) => ctx.toes.toes[x.toe]!.ship?.type === "destroyer");
    const salvosLeft = u.torpedoLoad ? u.torpedoLoad.salvosLeft > 0 : true;
    if (dd && !retiring && reachM > 0 && salvosLeft && (view.phase === "night" || view.dark) && ctx.rules.naval?.torpedoes && !o.torpedoTurnAway && !u.torpedoTurnAway) {
      if (!u.conditional?.then.torpedoTurnAway) o.conditional = { when: { type: "enemyDetected", withinM: reachM }, then: { torpedoTurnAway: true } };
    } else if (!toe.carrier && !pressing && !o.torpedoTurnAway && !u.conditional?.then.torpedoTurnAway) {
      // 水上の戦隊:撃ち合いの途中で大きく傷ついたら、ターンの終わりを待たずに退く(条件付き命令。艦を失わないように)
      const ghost = nearest ?? view.contacts.filter((c) => c.branch === "naval" && !c.destroyed).sort((p, q) => q.lastSeenTime - p.lastSeenTime || (p.contactId < q.contactId ? -1 : 1))[0];
      const away = ghost ? retreatPoint(u.pos, ghost.pos, RETIRE_STEP_M * 2, ctx) : null;
      const threshold = Math.max(SHIP_RETIRE_BELOW, u.strength - BREAK_OFF_DROP);
      if (away && u.strength > threshold) {
        const smoke = shipMove(["smoke", "evade"], ctx);
        o.conditional = {
          when: { type: "strengthBelow", threshold },
          then: { waypoints: [away], ...(ctx.rules.naval?.stances?.includes(smoke) ? { stance: smoke } : {}) },
        };
      }
    }
    if (Object.keys(o).length > 1) out.push(o);
  }
  // 1b) 傷ついた艦(旗艦でない):敵の艦が近くに見えれば、戦隊を離れて敵から離れる(艦を失わないように)
  for (const u of own.filter((x) => legacyShips && isNavalUnit(x, ctx) && !x.detached && x.strength < SHIP_RETIRE_BELOW && flagshipOf(x as unknown as Unit, ownById, ctx).id !== x.id)) {
    const nearest = [...enemyShips].sort((p, q) => distance(p.pos, u.pos) - distance(q.pos, u.pos) || (p.contactId < q.contactId ? -1 : 1))[0];
    if (!nearest || distance(nearest.pos, u.pos) > SHIP_RETIRE_CONTACT_M) continue;
    const p = retreatPoint(u.pos, nearest.pos, RETIRE_STEP_M, ctx);
    if (p) out.push({ unitId: u.id, waypoints: [p] });
  }
  // 2) 航空隊(夜は出さない)
  if (view.phase === "night" || view.dark || !ctx.rules.airGroups) return out;
  // 支援の機(電子妨害・給油機・SEAD)は supportAirOrders で動かす
  const groups = own.filter((x) => isAirUnit(x, ctx) && !isSupportAir(x, ctx));
  const basePos = (g: Own): Vec2 | undefined => {
    const a = g.air;
    if (!a) return undefined;
    if (a.baseId !== undefined) return view.own.find((x) => x.id === a.baseId && x.strength > 0)?.pos;
    return a.basePos;
  };
  const baseUsable = (g: Own) => {
    const a = g.air;
    if (!a) return false;
    if (a.baseId === undefined) return !!a.basePos;
    const b = view.own.find((x) => x.id === a.baseId);
    // 火災の大きい母艦・飛行甲板に穴の開いた母艦からは発艦できない
    if (b && deckClosed(b as Unit, ctx)) return false;
    return !!b && b.strength >= ctx.rules.airGroups!.carrierOpsMinStrength;
  };
  // 持ち場の任務(交代で上空直衛に上がる)を持つ隊は、その任務に縛っておく
  const ready = groups.filter((g) => g.air?.status === "ready" && baseUsable(g) && !g.air.standing);
  // 艦のいない戦い(航空戦だけの作戦。BVR3):守るものは自陣営の陸の施設。攻撃機を索敵に割かず、早期警戒機は後ろで周回する
  const airOnly = !own.some((x) => isNavalUnit(x, ctx)) && !view.contacts.some((c) => c.branch === "naval");
  const isAew = (g: Own) => ctx.toes.toes[g.toe]!.air!.role === "scout" && !!ctx.toes.toes[g.toe]!.airSearchRadarM;
  const carriers = own.filter((x) => isNavalUnit(x, ctx) && ctx.toes.toes[x.toe]!.carrier);
  // 上空直衛:空母ごとに1隊(飛んでいるものも数える)
  const covered = new Set(groups.filter((g) => g.air?.status === "cap" && g.air.overId).map((g) => g.air!.overId!));
  for (const g of groups) if (g.air?.standing?.order.kind === "cap") covered.add(g.air.standing.order.over);
  const fighters = ready.filter((g) => ctx.toes.toes[g.toe]!.air!.role === "fighter");
  // 空母がなければ、陸の飛行場の戦闘機でいちばん大きな艦の上を守る(陸上機が艦隊の上空直衛に出る)
  const capitals = carriers.length
    ? carriers
    : [...own.filter((x) => isNavalUnit(x, ctx) && !x.detached)].sort((p, q) => (ctx.toes.toes[q.toe]!.ship?.displacementT ?? 0) - (ctx.toes.toes[p.toe]!.ship?.displacementT ?? 0) || (p.id < q.id ? -1 : 1)).slice(0, 1);
  const reaches = (g: Own, x: Own) => {
    const from = basePos(g);
    return !!from && distance(from, x.pos) <= ctx.toes.toes[g.toe]!.air!.radiusM;
  };
  for (const cv of capitals) {
    if (covered.has(cv.id)) continue;
    const f = fighters.find((g) => g.air!.baseId === cv.id) ?? fighters.find((g) => reaches(g, cv));
    if (!f) break;
    fighters.splice(fighters.indexOf(f), 1);
    covered.add(cv.id);
    out.push({ unitId: f.id, air: { kind: "cap", over: cv.id } });
  }
  // 攻撃:行動半径の内の、見えている敵の艦艇(航空隊でないもの)。なければ部隊。空母を先に
  const candidates = (g: Own) => {
    const from = basePos(g);
    if (!from) return [];
    const r = ctx.toes.toes[g.toe]!.air!.radiusM;
    // 今見えているか、少し前(RECENT_S 以内)に見た敵(索敵機が見つけて帰ってきた後でも、攻撃隊は自分の目で探しながら向かう)
    // 陸の部隊(島の守備隊など、ほとんど動かない)は、いつ見たものでもよい
    const pool = view.contacts.filter(
      (c) =>
        !isAirContact(c) &&
        !c.destroyed &&
        c.bestLevel >= 2 &&
        (c.currentLevel > 0 || c.branch !== "naval" || view.time - c.lastSeenTime <= (c.carrier ? RECENT_CARRIER_S : RECENT_S)) &&
        distance(from, c.pos) <= r,
    );
    const carriers = pool.filter((c) => c.carrier);
    const ships = pool.filter((c) => c.branch === "naval");
    const land = pool.filter((c) => c.branch !== "naval");
    // 魚雷の隊は艦だけを狙う。敵の空母を見つけていない間は、艦攻・艦爆を艦に使わず温存する(陸の目標は叩く)。総ターンの後半からは見えている艦も叩く。
    // 陸の飛行場の攻撃隊は温存しない
    const torpedo = groupOrdnance(g, ctx) === "torpedo";
    // 陸の飛行場の攻撃隊(陸攻など)は艦を叩くのが役目なので温存しない(見えた艦をすぐ叩く)
    // 対艦誘導弾を積んだ隊(ハープーンの A-6E・ミサイル爆撃機)も、艦を叩くのが役目なので温存しない
    const late = view.turn >= ctx.scenario.maxTurns * LATE_SHARE || g.air?.baseId === undefined || airMissiles(g as unknown as Unit, ctx).length > 0;
    // 通せんぼの出口(敵を出口へ通さない勝利条件)へ迫る艦(攻略の船団など)は、空母を見つけていなくても温存せずに叩く
    const blocks = blockObjectives(view, ctx);
    const threat = ships.filter((c) => blocks.some((o) => distance(c.pos, o) <= BLOCK_THREAT_M));
    const list = carriers.length ? carriers : late ? (ships.length ? ships : torpedo ? [] : land) : threat.length ? threat : torpedo ? [] : land;
    // 陸の目標では敵の飛行場を先に(航空戦だけの作戦の航空撃滅戦。BVR3)
    return [...list].sort((p, q) => Number(!!q.airbase) - Number(!!p.airbase) || distance(p.pos, from) - distance(q.pos, from) || (p.contactId < q.contactId ? -1 : 1));
  };
  // 兵装の積み替え:目標に合わない兵装の隊は積み替える(rearmLoadouts)。積み替える隊はこのターンは出さない
  const rearming = rearmLoadouts(groups, view, ctx, candidates, baseUsable);
  out.push(...rearming);
  const converting = new Set(rearming.map((o) => o.unitId));
  // 飛行隊を目標に振り分ける:このターンに出す隊を、向ける隊のいちばん少ない目標へ(同じなら近い方)。1隻に攻撃が集まりすぎないように
  const assigned = new Map<string, number>();
  const strikeTargets: string[] = [];
  for (const g of ready.filter((x) => ctx.toes.toes[x.toe]!.air!.role === "strike" && !converting.has(x.id))) {
    const t = [...candidates(g)].sort((p, q) => (assigned.get(p.contactId) ?? 0) - (assigned.get(q.contactId) ?? 0))[0];
    if (!t) continue;
    out.push({ unitId: g.id, air: { kind: "strike", target: t.contactId } });
    assigned.set(t.contactId, (assigned.get(t.contactId) ?? 0) + 1);
    strikeTargets.push(t.contactId);
  }
  // 航空戦だけの作戦:戦闘機の半分までを攻撃隊の護衛に、残りは前寄りの陸の施設の上空直衛に。早期警戒機は後ろで周回
  if (airOnly) {
    out.push(...airOnlyCover(view, ctx, groups, ready, fighters, strikeTargets, basePos, isAew));
    fighters.splice(0, fighters.length);
  }
  // 残りの戦闘機は攻撃隊の護衛(攻撃隊の目標へ、順に)
  if (strikeTargets.length) {
    fighters.forEach((f, i) => {
      const id = strikeTargets[i % strikeTargets.length]!;
      const target = view.contacts.find((c) => c.contactId === id)!;
      const from = basePos(f);
      if (from && distance(from, target.pos) <= ctx.toes.toes[f.toe]!.air!.radiusM) out.push({ unitId: f.id, air: { kind: "strike", target: id } });
    });
  }
  // 索敵:敵の艦艇が見えていなければ、敵のいそうな方へ扇に広げて
  // 敵の空母を少し前までに見ていなければ、索敵を続ける(艦艇だけ見えていても空母を探す)
  const recentCarrier = view.contacts.some((c) => c.carrier && !c.destroyed && (c.currentLevel > 0 || view.time - c.lastSeenTime <= RECENT_S));
  if (recentShips.length === 0 || !recentCarrier) {
    const scoutGroups = ready.filter((g) => ctx.toes.toes[g.toe]!.air!.role === "scout" && !(airOnly && isAew(g)));
    // 索敵機が足りなければ、攻撃機の一部を分けて索敵に出す(日本海軍の艦攻による索敵、米の索敵爆撃)。雷撃機を先に、攻撃に出す隊は使わない
    // 足りるかは、もう索敵に出ている機(索敵機と、前のターンに攻撃機から分けた隊)も数える。数えないと、毎ターン攻撃機から分け続けて攻撃隊が痩せる
    const searching = groups.filter((g) => g.air?.status === "searching");
    const scoutPlanes = [...scoutGroups, ...searching].reduce((t, g) => t + aircraftOf(ctx.toes.toes[g.toe]!) * g.strength, 0);
    const busy = new Set(out.map((o) => o.unitId));
    const borrowed: { g: Own; aircraft: number }[] = [];
    // 借りるのは、敵の艦をしばらく何も見ていないときだけ(艦が見えていて空母だけを探すときは、攻撃隊を割かない)
    let short = recentShips.length === 0 && !airOnly ? SEARCH_MIN_AIRCRAFT - scoutPlanes : 0;
    for (const g of [...ready]
      .filter((x) => ctx.toes.toes[x.toe]!.air!.role === "strike" && !busy.has(x.id))
      .sort((p, q) => Number(groupOrdnance(q, ctx) === "torpedo") - Number(groupOrdnance(p, ctx) === "torpedo") || (p.id < q.id ? -1 : 1))) {
      if (short <= 0) break;
      const have = Math.floor(aircraftOf(ctx.toes.toes[g.toe]!) * g.strength);
      if (have <= BORROW_AIRCRAFT) continue;
      borrowed.push({ g, aircraft: BORROW_AIRCRAFT });
      short -= BORROW_AIRCRAFT;
    }
    const scouts = [...scoutGroups, ...borrowed.map((b) => b.g)];
    const sendCount = new Map(borrowed.map((b) => [b.g.id, b.aircraft]));
    // 前に見た敵の艦艇(空母を先に。古くても)があれば、その辺りを探し直す。なければ敵のいそうな方
    const lastShip = [...view.contacts.filter((c) => c.branch === "naval" && !c.destroyed && (c.carrier || recentShips.length === 0))].sort(
      (p, q) => Number(!!q.carrier) - Number(!!p.carrier) || q.lastSeenTime - p.lastSeenTime || (p.contactId < q.contactId ? -1 : 1),
    )[0];
    const toward = lastShip?.pos ?? enemyGuess(view, ctx);
    scouts.forEach((g, i) => {
      const from = basePos(g);
      if (!from) return;
      const r = ctx.toes.toes[g.toe]!.air!.radiusM * 0.85;
      // ターンごとに向きを振って、扇の外も順に探る(0°・-30°・+30°・-60°・+60° の順)。前に見た艦艇を探し直すときは振らない
      // 前に見た艦艇がなければ、敵のいそうな方を中心に SEARCH_ARC_DEG の扇へ索敵機を等分に広げ、ターンごとに少しずらす
      const sweep = lastShip ? 0 : ([0, -15, 15][(view.turn - 1) % 3] ?? 0);
      const spread = lastShip ? SCOUT_SPREAD_DEG : SEARCH_ARC_DEG / Math.max(1, scouts.length);
      const b = bearing(from, toward) + sweep + (i - (scouts.length - 1) / 2) * spread;
      const rad = (b * Math.PI) / 180;
      const w = ctx.terrain.cols * ctx.terrain.cellSizeM;
      const h = ctx.terrain.rows * ctx.terrain.cellSizeM;
      const p = { x: Math.max(0, Math.min(w, from.x + Math.sin(rad) * r)), y: Math.max(0, Math.min(h, from.y + Math.cos(rad) * r)) };
      const n = sendCount.get(g.id);
      out.push({ unitId: g.id, air: { kind: "search", point: p, ...(n !== undefined ? { aircraft: n } : {}) } });
    });
  }
  return out;
}

/**
 * 敵を舷側に置く回り込みの行き先:敵を中心に、今の距離 r の円の上を 60° 回った所(針路を大きく変えない側)。海でなければ null
 */
function beamPoint(u: Own, target: Vec2, r: number, ctx: SimContext, home?: Vec2): Vec2 | null {
  const b = bearing(target, u.pos);
  const at = (deg: number) => ({ x: target.x + Math.sin((deg * Math.PI) / 180) * r, y: target.y + Math.cos((deg * Math.PI) / 180) * r });
  const turn = (p: Vec2) => {
    const d = Math.abs(((bearing(u.pos, p) - u.facing + 540) % 360) - 180);
    return d;
  };
  // 針路の変わり方がほぼ同じなら、味方の空母に近い側へ(左右どちらに回るかで偏らないように)
  const cands = [at(b + 60), at(b - 60)]
    .filter((p) => navigable(p, ctx))
    .sort((p, q) => (Math.abs(turn(p) - turn(q)) > 10 ? turn(p) - turn(q) : home ? distance(p, home) - distance(q, home) : 0));
  return cands[0] ?? null;
}

/** 航空隊の積んでいる爆弾・魚雷の種類(武器の airOrdnance。なければ undefined) */
/** 兵装の艦への効き目の目安(1機あたり):魚雷は重さ×確実さ、爆弾は重さ×当たりやすさ(甲板を抜けにくい爆弾は4割) */
function shipPunch(toeId: string, ctx: SimContext): number {
  let v = 0;
  for (const e of ctx.toes.toes[toeId]?.elements ?? [])
    for (const w of e.weapons) {
      const o = ctx.weapons.weapons[w.weapon]?.airOrdnance;
      if (!o) continue;
      v += w.count * (o.kind === "torpedo" ? o.kg * 1.3 * (o.reliability ?? 1) : o.kg * (o.accuracy ?? 1) * ((o.deckPenetrationMm ?? 0) >= 50 ? 1 : 0.4));
    }
  return v;
}

/** 兵装の地上への効き目の目安(1機あたり):武器のいちばん近い距離帯の威力 × 非装甲への効き目。魚雷は地上に使えない */
function landPunch(toeId: string, ctx: SimContext): number {
  let v = 0;
  for (const e of ctx.toes.toes[toeId]?.elements ?? [])
    for (const w of e.weapons) {
      const wd = ctx.weapons.weapons[w.weapon];
      if (!wd?.airOrdnance || wd.torpedo) continue;
      v += w.count * (wd.bands[0]?.power ?? 0) * (wd.effectiveness?.soft ?? 1);
    }
  return v;
}

/** 兵装の積み替えで良くなると見る割合(これより小さい差なら今の兵装のまま) */
const REARM_GAIN = 1.3;

/**
 * 兵装の積み替え(編制表の air.loadouts)。敵の艦(空母)を叩くときは艦に効く兵装、陸の目標だけのときは地上に効く兵装にする。
 * - 待機中の隊:目標が行動半径の内にいても、今の兵装の効き目がいちばん良い兵装の半分に満たなければ積み替える(半分以上なら今すぐ出す。ミッドウェーの兵装転換の迷い)
 * - 積み直し中の隊:積み直しの後に積み替えが続くだけなので、良くなるなら積み替える
 * 母艦の隊は、敵の艦を知らない間も艦に効く兵装を地上向けに替えない(総ターンの後半を除く)。戦闘の残りの時間が積み替えの時間より短ければ積み替えない
 */
function rearmLoadouts(groups: readonly Own[], view: SideView, ctx: SimContext, candidates: (g: Own) => SideView["contacts"], usable: (g: Own) => boolean): UnitOrder[] {
  const out: UnitOrder[] = [];
  const leftMin = ((ctx.scenario.maxTurns - view.turn) * ctx.turnSeconds) / 60;
  const shipsKnown = view.contacts.some((c) => c.branch === "naval" && !c.destroyed);
  for (const g of groups) {
    const toe = ctx.toes.toes[g.toe]!;
    const los = toe.air?.loadouts;
    if (!los || toe.air!.role !== "strike" || !g.air || g.air.convertTo !== undefined) continue;
    if (g.air.status !== "ready" && g.air.status !== "rearming") continue;
    if (g.air.status === "ready" && !usable(g)) continue;
    const base = toe.air!.baseToe ?? g.toe;
    const baseToe = ctx.toes.toes[base] ?? toe;
    const options = los.map((l) => ({ l, id: loadoutToeId(base, baseToe, l.id) }));
    // 何を叩くか:敵の艦を知っていれば艦、そうでなければ今の目標(陸だけなら地上)
    const targets = g.air.status === "ready" ? candidates(g) : [];
    const wantShip = shipsKnown || targets.some((c) => c.branch === "naval");
    // 艦を叩かないときは地上に効く兵装。ただし母艦の隊は敵の艦隊に備えて艦に効く兵装を残す(陸の目標へ積み替えるのは陸の飛行場の隊と総ターンの後半だけ)
    if (!wantShip && g.air.baseId !== undefined && view.turn < ctx.scenario.maxTurns * LATE_SHARE) continue;
    const score = (id: string) => (wantShip ? shipPunch(id, ctx) : landPunch(id, ctx));
    const best = [...options].sort((p, q) => score(q.id) - score(p.id) || (p.l.id < q.l.id ? -1 : 1))[0]!;
    if (best.id === g.toe || best.l.minutes > leftMin) continue;
    const now = score(g.toe);
    if (score(best.id) < Math.max(now, 1e-9) * REARM_GAIN) continue;
    // 待機中で目標が届くなら、今の兵装が半分以上効くうちは今すぐ出す
    if (g.air.status === "ready" && targets.length > 0 && now >= score(best.id) * 0.5) continue;
    out.push({ unitId: g.id, air: { kind: "rearm", loadout: best.l.id } });
  }
  return out;
}

function groupOrdnance(g: Own, ctx: SimContext): "bomb" | "torpedo" | undefined {
  for (const e of ctx.toes.toes[g.toe]!.elements) for (const w of e.weapons) {
    const o = ctx.weapons.weapons[w.weapon]?.airOrdnance;
    if (o) return o.kind;
  }
  return undefined;
}

/** 航空戦だけの作戦の上空直衛で守る前寄りの施設の数 */
const AIR_ONLY_CAP_ANCHORS = 4;
/** 早期警戒機の周回の場所:敵の陸の施設(なければ敵のいそうな所)から、電探の届く距離のこの割合だけ下がった所に近い自陣営の施設 */
const AEW_STANDOFF_SHARE = 0.4;

/**
 * 航空戦だけの作戦(BVR3。艦のいない戦い)の戦闘機と早期警戒機:
 * - 戦闘機は、このターンに出す攻撃隊の数か戦闘機の半分の少ないほうを護衛に、残りは敵に近い自陣営の陸の施設(前から AIR_ONLY_CAP_ANCHORS)の上空直衛に
 *   (直衛のいちばん少ない施設へ、同じなら敵に近いほう)
 * - 早期警戒機は、飛んでいるものがいなければ1隊を、敵から電探の届く距離の AEW_STANDOFF_SHARE だけ下がった辺りの施設の上で周回させる
 */
function airOnlyCover(
  view: SideView,
  ctx: SimContext,
  groups: readonly Own[],
  ready: readonly Own[],
  fighters: Own[],
  strikeTargets: readonly string[],
  basePos: (g: Own) => Vec2 | undefined,
  isAew: (g: Own) => boolean,
): UnitOrder[] {
  const out: UnitOrder[] = [];
  const ground = view.own.filter((x) => x.strength > 0 && !x.air && !ctx.toes.toes[x.toe]?.air && !ctx.toes.toes[x.toe]?.naval && !ctx.toes.toes[x.toe]?.ship);
  const enemyGround = view.contacts.filter((c) => c.branch !== "air_group" && !c.destroyed);
  const front: Vec2 = enemyGround.length
    ? { x: enemyGround.reduce((t, c) => t + c.pos.x, 0) / enemyGround.length, y: enemyGround.reduce((t, c) => t + c.pos.y, 0) / enemyGround.length }
    : enemyGuess(view, ctx);
  const reaches = (g: Own, p: Vec2) => {
    const from = basePos(g);
    return !!from && distance(from, p) <= ctx.toes.toes[g.toe]!.air!.radiusM;
  };
  // 護衛:攻撃隊の目標へ、順に(戦闘機の半分まで)。守る施設のない陣営(地図の外の飛行場の航空隊だけ。BOB3)は、戦闘機をみな護衛に
  const escorts = ground.length === 0 ? fighters.length : Math.min(strikeTargets.length, Math.ceil(fighters.length / 2));
  const left = [...fighters];
  for (let i = 0; i < escorts && strikeTargets.length; i++) {
    const id = strikeTargets[i % strikeTargets.length]!;
    const target = view.contacts.find((c) => c.contactId === id);
    const f = target ? left.find((g) => reaches(g, target.pos)) : undefined;
    if (!f || !target) continue;
    left.splice(left.indexOf(f), 1);
    out.push({ unitId: f.id, air: { kind: "strike", target: id } });
  }
  if (ground.length === 0) return out;
  // 上空直衛:敵に近い施設から
  const anchors = [...ground].sort((p, q) => distance(p.pos, front) - distance(q.pos, front) || (p.id < q.id ? -1 : 1)).slice(0, AIR_ONLY_CAP_ANCHORS);
  const cover = new Map<string, number>(anchors.map((x) => [x.id, 0]));
  for (const g of groups) if (g.air?.status === "cap" && g.air.overId && cover.has(g.air.overId) && !isAew(g)) cover.set(g.air.overId, cover.get(g.air.overId)! + 1);
  for (const f of left) {
    const a = anchors.filter((x) => reaches(f, x.pos)).sort((p, q) => cover.get(p.id)! - cover.get(q.id)! || distance(p.pos, front) - distance(q.pos, front) || (p.id < q.id ? -1 : 1))[0];
    if (!a) continue;
    cover.set(a.id, cover.get(a.id)! + 1);
    out.push({ unitId: f.id, air: { kind: "cap", over: a.id } });
  }
  // 早期警戒機:飛んでいる(向かっている)ものがいなければ1隊
  const aloft = groups.some((g) => isAew(g) && (g.air?.status === "cap" || g.air?.status === "outbound" || g.air?.status === "spotting"));
  const aew = ready.find((g) => isAew(g));
  if (!aloft && aew) {
    const want = (ctx.toes.toes[aew.toe]!.airSearchRadarM ?? 0) * AEW_STANDOFF_SHARE;
    const spot = ground
      .filter((x) => reaches(aew, x.pos))
      .sort((p, q) => Math.abs(distance(p.pos, front) - want) - Math.abs(distance(q.pos, front) - want) || (p.id < q.id ? -1 : 1))[0];
    if (spot) out.push({ unitId: aew.id, air: { kind: "cap", over: spot.id } });
  }
  return out;
}

/** 敵のいそうな所:知っている敵(ゴーストを含む)の重心。なければ、自軍から見て地図の中心の向こう側 */
function enemyGuess(view: SideView, ctx: SimContext): Vec2 {
  const known = view.contacts;
  if (known.length) return { x: known.reduce((s, c) => s + c.pos.x, 0) / known.length, y: known.reduce((s, c) => s + c.pos.y, 0) / known.length };
  const w = ctx.terrain.cols * ctx.terrain.cellSizeM;
  const h = ctx.terrain.rows * ctx.terrain.cellSizeM;
  // 地図の外の飛行場の航空隊は数えない
  const own = view.own.filter((u) => u.strength > 0 && !u.air);
  // 盤上に自軍の艦がない(地図の外の飛行場の航空隊だけの)陣営は、地図の真ん中から探す
  if (own.length === 0) return { x: w / 2, y: h / 2 };
  const cx = own.reduce((s, u) => s + u.pos.x, 0) / Math.max(1, own.length);
  const cy = own.reduce((s, u) => s + u.pos.y, 0) / Math.max(1, own.length);
  return { x: w - cx, y: h - cy };
}
