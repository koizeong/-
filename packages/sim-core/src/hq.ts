import { airAssaultError, type AirAssaultOrder } from "./air-assault.js";
import { armorNow, armoredDamageFraction } from "./armor.js";
import { crowdingIndirectDamageTaken } from "./crowding.js";
import type { SimContext } from "./context.js";
import { supportCost } from "./support.js";
import { fatigueFirepowerMultiplier } from "./fatigue.js";
import { isDarkTurn, isNightTurn } from "./scenario.js";
import { frontCoverage, frontOf } from "./frontage.js";
import { bearing, distance, type Vec2 } from "./geometry.js";
import type { Rng } from "./rng.js";
import { observationFactors, type FireObservation } from "./observation.js";
import { ambushCoverAt, ambushStanceId, effectiveStance, stanceOf } from "./stance.js";
import { toeFire, toeHitPoints, toeIndirectAmmoPerMin,
  toeShellCapacityT, toeIndirectMaxRange, weaponEffectAgainst } from "./toe.js";
import { formationDamageTaken, moraleStateDamageTaken, suppressionFirepowerMultiplier, type FireResult } from "./combat.js";
import { canAttack, type Unit } from "./unit.js";
import { terrainSpeed } from "./pathfinding.js";
import { findBridges, nearBridge, type BridgeStates } from "./bridges.js";
import {
  builtEnd,
  engineerCapacityT,
  engineerManpower,
  onlyOrganicEngineers,
  engineerStoresOf,
  nearestOnSegment,
  obstacleLength,
  workSpec,
  type Density,
  type EngineerOrder,
  type MineType,
  type Obstacle,
  type Pontoon,
} from "./engineering.js";
import type { EngineerTask } from "./engineering-rules.js";
import type { FighterUse } from "./airops/rules.js";

/** 工兵の司令部コマンド(支援ポイントを使わない) */
export const ENGINEER_COMMANDS = ["layMines", "buildObstacle", "continueObstacle", "breachObstacle", "bridgeRiver"] as const;
type EngineerCommand = Extract<HqCommand, { type: (typeof ENGINEER_COMMANDS)[number] }>;
function isEngineerCommand(c: HqCommand): c is EngineerCommand {
  return (ENGINEER_COMMANDS as readonly string[]).includes(c.type);
}

/**
 * 司令部コマンド:陣営の司令部が、隷下のリソースを前線に投下する。
 * 部隊への命令(設計ルール9)とは別枠。近接航空支援は要請したターンのうちに、ほかは次のターンに実行する。
 */
export type HqCommand =
  | {
      side: string;
      /** 砲撃:自陣営の砲兵部隊に撃たせる */
      type: "fireMission";
      unitId: string;
      /** 着弾地点 */
      target: Vec2;
    }
  | {
      side: string;
      /** 空襲(マップ外の航空戦力。攻撃機の枠を1使う)。天候が航空を許さなければ中止 */
      type: "airStrike";
      target: Vec2;
      /** 護衛に付ける戦闘機の出撃数(戦闘機の枠を使う。省略は0) */
      escort?: number;
    }
  | {
      side: string;
      /** 空輸(投下地点の近くの自軍に弾薬・燃料を配る)。天候が航空を許さなければ中止 */
      type: "airDrop";
      target: Vec2;
    }
  | {
      side: string;
      /** 斥候:unitId の部隊から小部隊を出し、target のまわりを探る。このターンのうちに、距離に応じて遅れて結果が出る */
      type: "patrol";
      unitId: string;
      target: Vec2;
    }
  | {
      side: string;
      /** 航空偵察(戦闘機の枠を1使う):次のターンのどこかの時刻に、target のまわりを撮影する。天候が航空を許さなければ中止 */
      type: "airRecon";
      target: Vec2;
    }
  | {
      side: string;
      /**
       * 制空任務(戦闘機の枠を1使う)。次のターンに、target を含む空域の制空権を自陣営へ動かす。
       * 同じ空域に敵の戦闘機がいれば空戦になり、双方が編隊を失う。天候が航空を許さなければ中止
       */
      type: "airSuperiority";
      target: Vec2;
    }
  | {
      side: string;
      /**
       * 補給線への攻撃(攻撃機の枠を1使う)。次のターンに、target のまわりの道路の輸送力を一定時間下げ、
       * そこを行軍中の敵の縦隊を叩く。天候が航空を許さなければ中止
       */
      type: "interdiction";
      target: Vec2;
      escort?: number;
    }
  | {
      side: string;
      /** 艦砲射撃(マップ外の艦船)。次のターンに1ターンかけて着弾する。海から一定距離以内にだけ届く */
      type: "navalGunfire";
      target: Vec2;
    }
  | {
      side: string;
      /**
       * 航空司令部 force への要請(1日の枠を使う)。onCall=即応(今すぐ target へ攻撃機が飛び立つ。出せなければ断る)、
       * 予約(turn のターンの始めに飛ぶ):support=攻撃、recon=偵察、airlift=空輸(unitId の部隊へ)
       */
      type: "airRequest";
      force: string;
      kind: "support" | "onCall" | "recon" | "airlift";
      target: Vec2;
      turn?: number;
      unitId?: string;
    }
  | {
      side: string;
      /** 航空司令部 force の戦闘機の飛行隊 squadron の使い方を変える(次の出撃から。ユーザー判断 2026-12。airops の FIGHTER_USES) */
      type: "airFighterUse";
      force: string;
      squadron: string;
      use: FighterUse;
    }
  | {
      side: string;
      /** 空挺降下:待機中の空挺部隊 unitId を、次のターンの始めに target のまわりへ降ろす。天候が航空を許さなければ中止 */
      type: "airborneDrop";
      unitId: string;
      target: Vec2;
    }
  | {
      side: string;
      /** 近接航空支援(攻撃機の枠を1使う)。このターンのうちに飛来し、unitId の味方の近くの見えている敵を叩く */
      type: "closeAirSupport";
      unitId: string;
      escort?: number;
    }
  | {
      side: string;
      /**
       * 橋の爆破:橋のそば(rules.bridges.workRangeM 以内)に自軍の部隊がいれば頼める。このターンの終わりに試み、
       * 確率で成功する(そのときも橋のそばに自軍がいること)。落ちた橋は次のターンから通れない。夜も頼める
       */
      type: "demolishBridge";
      bridgeId: string;
    }
  | {
      side: string;
      /**
       * 橋の修理:壊れた橋のそばに自軍の部隊がいれば頼める。次のターンから、橋のそばに自軍がいて近くに敵がいないあいだだけ進み、
       * rules.bridges.repairHours で直る。夜も頼める
       */
      type: "repairBridge";
      bridgeId: string;
    }
  | {
      side: string;
      /**
       * 地雷原を敷く(工兵。docs/research/engineers.md):工兵の要素のある部隊 unitId が、from から to への線に地雷を敷く。
       * 人手と時間で少しずつ出来(出来た分だけ効く)、工兵資材を使う。作業の間、部隊が動くと止まる。支援ポイントは使わない。夜も頼める
       */
      type: "layMines";
      unitId: string;
      from: Vec2;
      to: Vec2;
      mines: MineType;
      density?: Density;
    }
  | {
      side: string;
      /** 障害物を作る(工兵):鉄条網(徒歩を止める)・対戦車壕(車両を止める)。地雷原と同じく少しずつ出来る */
      type: "buildObstacle";
      unitId: string;
      from: Vec2;
      to: Vec2;
      obstacle: "wire" | "ditch";
    }
  | {
      side: string;
      /**
       * 架橋(工兵):from(作業する部隊の側の岸)から to(向こう岸)へ、川・大河に浮橋を架ける。どちらの端も陸で、間に水があること。
       * 人手と時間で進み、出来上がると次のターンから道路(行軍の道・補給路)になる。ほかの橋と同じく爆破・空襲で落ちる
       */
      type: "bridgeRiver";
      unitId: string;
      from: Vec2;
      to: Vec2;
    }
  | {
      side: string;
      /** 作りかけの自軍の障害物 obstacleId(浮橋の ID も)の作業を、工兵の部隊 unitId で続ける */
      type: "continueObstacle";
      unitId: string;
      obstacleId: string;
    }
  | {
      side: string;
      /** 啓開(工兵):知っている敵の障害物 obstacleId の at の所に、通路を1本開ける。通路の内は損害なく通れる */
      type: "breachObstacle";
      unitId: string;
      obstacleId: string;
      at: Vec2;
    }
  | {
      side: string;
      /**
       * 伏撃班を出す(ユーザー判断 2026-12、docs/research/ambush.md の7):陸の部隊 unitId から戦力の一部(combat.ambush.team.share)を分けて、
       * target(部隊から rangeM の内の、隠れられる森・町など)に出す。着くと伏撃の姿勢で待ち、撃ち合いの後に親へ戻る。支援ポイントを1つ使う
       */
      type: "ambushTeam";
      unitId: string;
      target: Vec2;
    }
  | {
      side: string;
      /**
       * 伏撃班の回収(ユーザー判断 2026-12):部隊 unitId の出している伏撃班に、伏撃をやめて unitId へ歩いて戻らせる。
       * combat.ambush.team.recallMergeM の内に入ると合流する。支援ポイントは使わない。夜も頼める
       */
      type: "recallAmbushTeam";
      unitId: string;
    }
  | {
      side: string;
      /**
       * 空中機動(CW3c。ルールパックの airAssault):特技 airmobile の部隊 unitId を、このターンの始めにヘリコプターで target(部隊から rangeM の内)へ運ぶ。
       * 昼だけ。支援ポイントを1つ使う。air-assault.ts
       */
      type: "airAssault";
      unitId: string;
      target: Vec2;
    }
  | {
      side: string;
      /**
       * 撤退:脱出路(シナリオの escapeRoutes。開いたターンから)にいて、近くに敵のいない自軍の部隊 unitId を、
       * このターンの終わりに戦場から去らせる(戦力を保ったまま)。1部隊でも撤退した陣営は負け(相手の決定的勝利)になる。夜も頼める
       */
      type: "retreat";
      unitId: string;
    };

/** このターンに出す伏撃班(ターンの始めに親から分けて出す) */
export interface AmbushTeamOrder {
  side: string;
  unitId: string;
  target: Vec2;
}

/** 伏撃班の駒の ID(親の ID から決める。1部隊に1つまで) */
export function ambushTeamId(parentId: string): string {
  return `${parentId}~ambush`;
}

/** このターンに頼まれた撤退(ターンの終わりに実行する) */
export interface Retreat {
  side: string;
  unitId: string;
}

/** このターンに頼まれた橋の爆破・修理(ターンの終わりに実行する) */
export interface BridgeWork {
  side: string;
  kind: "demolish" | "repair";
  bridgeId: string;
}

/** 予約された空襲・空輸・制空任務など。turn のターンに実行する */
export interface AirMission {
  side: string;
  kind: "airStrike" | "airDrop" | "airSuperiority" | "airborneDrop" | "airRecon" | "interdiction";
  target: Vec2;
  turn: number;
  /** 空挺降下で降ろす部隊 */
  unitId?: string;
  /** 護衛の戦闘機の出撃数(空襲・補給線への攻撃) */
  escort?: number;
}

/** このターンに出る斥候 */
export interface Patrol {
  side: string;
  unitId: string;
  /** 選んだ地点(探る方向を決める) */
  target: Vec2;
  /** 探る方向(出した時点の部隊の位置から選んだ地点への方位) */
  bearing: number;
}

/** このターンに飛来する近接航空支援 */
export interface CloseAirSupport {
  side: string;
  unitId: string;
  escort?: number;
}

/** 補給線への攻撃の効果:side(攻撃した陣営)の敵の補給は、target から air.interdiction.radiusM 以内の道路の輸送力が下がる。until(秒)まで */
export interface Interdiction {
  side: string;
  target: Vec2;
  until: number;
}

/** 出撃枠:戦闘機(制空・護衛・偵察)、攻撃機(空襲・近接航空支援・補給線への攻撃)、輸送(空輸) */
export interface AirPools {
  fighter: number;
  attack: number;
  transport: number;
}
/** 陣営ごとの、その日の残りの出撃枠 */
export type AirSorties = Record<string, AirPools>;
/** 陣営ごとの、残っている編隊の数(失った分は持ち越す) */
export type AirGroups = Record<string, { fighters: number; attack: number }>;

/** 任務が使う出撃枠 */
export function missionCost(kind: AirMission["kind"] | "closeAirSupport", escort = 0): AirPools {
  if (kind === "airSuperiority" || kind === "airRecon") return { fighter: 1, attack: 0, transport: 0 };
  if (kind === "airDrop") return { fighter: 0, attack: 0, transport: 1 };
  if (kind === "airborneDrop") return { fighter: 0, attack: 0, transport: 0 };
  return { fighter: escort, attack: 1, transport: 0 };
}

/** 陣営ごとの、待機中(まだ降りていない・予約していない)空挺部隊のID */
export type AirborneReady = Record<string, string[]>;

export function initialAirborneReady(ctx: SimContext): AirborneReady {
  const out: AirborneReady = {};
  for (const a of ctx.scenario.airborne) (out[a.side] ??= []).push(a.id);
  return out;
}

/** 開始時の編隊の数 */
export function initialAirGroups(ctx: SimContext): AirGroups {
  return Object.fromEntries(
    Object.entries(ctx.scenario.air).map(([side, a]) => [side, { fighters: a.fighters?.groups ?? 0, attack: a.strike?.groups ?? 0 }]),
  );
}

/** 1日の出撃枠:編隊の数 × 1編隊の1日の出撃回数(四捨五入)。輸送はシナリオの1日の回数 */
export function dailyAirSorties(groups: AirGroups, ctx: SimContext): AirSorties {
  const rate = ctx.rules.air.sortiesPerGroupPerDay;
  return Object.fromEntries(
    Object.entries(ctx.scenario.air).map(([side, a]) => {
      const g = groups[side] ?? { fighters: 0, attack: 0 };
      return [side, { fighter: a.fighters ? Math.round(g.fighters * rate) : 0, attack: a.strike ? Math.round(g.attack * rate) : 0, transport: a.airlift?.sortiesPerDay ?? 0 }];
    }),
  );
}

export function initialAirSorties(ctx: SimContext): AirSorties {
  return dailyAirSorties(initialAirGroups(ctx), ctx);
}

/** 毎朝の補充:replacementPerDay だけ編隊を足す(開始時の数まで) */
export function replenishAirGroups(groups: AirGroups, ctx: SimContext): AirGroups {
  return Object.fromEntries(
    Object.entries(ctx.scenario.air).map(([side, a]) => {
      const g = groups[side] ?? { fighters: 0, attack: 0 };
      return [
        side,
        {
          fighters: Math.min(a.fighters?.groups ?? 0, g.fighters + (a.fighters?.replacementPerDay ?? 0)),
          attack: Math.min(a.strike?.groups ?? 0, g.attack + (a.strike?.replacementPerDay ?? 0)),
        },
      ];
    }),
  );
}

/** 空域の分け方(シナリオの airSectors、なければルールパック) */
export function airSectorGrid(ctx: SimContext): { cols: number; rows: number } {
  return ctx.scenario.airSectors ?? ctx.rules.air.sectors;
}

/** 地点を含む空域のキー("列,行"。西・南から0) */
export function airSectorOf(p: Vec2, ctx: SimContext): string {
  const { cols, rows } = airSectorGrid(ctx);
  const c = Math.min(cols - 1, Math.max(0, Math.floor((p.x / ctx.terrain.widthM) * cols)));
  const r = Math.min(rows - 1, Math.max(0, Math.floor((p.y / ctx.terrain.heightM) * rows)));
  return `${c},${r}`;
}

/** 空域のキーの一覧(行ごと、南から北・西から東の順) */
export function airSectorKeys(ctx: SimContext): string[] {
  const { cols, rows } = airSectorGrid(ctx);
  const out: string[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) out.push(`${c},${r}`);
  return out;
}

/** 空域ごとの制空権の割合(空域キー → 陣営 → 割合。航空戦力を持つ陣営どうしで合計1) */
export type AirControl = Record<string, Record<string, number>>;

/**
 * 制空任務を出していない空域の制空権の割合(どの空域も、baseControl の比。省略は等分で、2陣営なら50%)。
 * 制空権は持ち越さず、毎ターンここから始めて、そのターンに戦闘機がいた空域だけが動く。
 * 航空戦力を持つのが1陣営だけなら、その陣営が100%(迎撃する相手がいない)
 */
export function baseAirControl(ctx: SimContext): AirControl {
  const sides = Object.entries(ctx.scenario.air);
  const total = sides.reduce((s, [, a]) => s + (a.baseControl ?? 1), 0);
  const shares = Object.fromEntries(sides.map(([side, a]) => [side, total > 0 ? (a.baseControl ?? 1) / total : 0]));
  return Object.fromEntries(airSectorKeys(ctx).map((k) => [k, { ...shares }]));
}

/** 地点での、ある陣営の制空権の割合 */
export function airControlAt(control: AirControl, side: string, p: Vec2, ctx: SimContext): number {
  return control[airSectorOf(p, ctx)]?.[side] ?? 0;
}

/** 予約された艦砲射撃。turn のターンの戦闘フェイズ全体に均等に着弾する */
export interface NavalMission {
  side: string;
  target: Vec2;
  turn: number;
}

/** 陣営ごとの、その日の残りの艦砲射撃の回数 */
export function initialNavalLeft(ctx: SimContext): Record<string, number> {
  return Object.fromEntries(Object.entries(ctx.scenario.naval).map(([side, n]) => [side, n.gunfire.missionsPerDay]));
}

/** 艦砲射撃が届くか(海からの距離) */
export function navalInRange(side: string, target: Vec2, ctx: SimContext): boolean {
  const g = ctx.scenario.naval[side]?.gunfire;
  if (!g) return false;
  return ctx.terrain.distanceToTerrain(target, (id) => ctx.rules.terrain[id]?.navigable ?? false, g.rangeFromSeaM) <= g.rangeFromSeaM;
}

/**
 * 1小ステップ分の艦砲射撃の損害。着弾範囲内は敵味方を問わない(誤射あり)。向きの倍率はかからない
 */
export function computeNavalGunfire(m: NavalMission, units: readonly Unit[], ctx: SimContext, rng: Rng): FireResult[] {
  const { rules } = ctx;
  const c = rules.combat;
  const g = ctx.scenario.naval[m.side]!.gunfire;
  const w = ctx.weapons.weapons[g.weapon]!;
  const minutes = ctx.stepSeconds / 60;
  const results: FireResult[] = [];
  for (const t of [...units].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    if (t.strength <= 0) continue;
      // 着弾範囲にかかった帯(正面幅)の割合だけ効く
      const covered = frontCoverage(frontOf(t, ctx), m.target, c.indirectImpactRadiusM);
      if (covered <= 0) continue;
    const tToe = ctx.toes.toes[t.toe]!;
    const armor = armorNow(t, ctx);
    const firepower = g.count * (w.bands[0]?.power ?? 0) * weaponEffectAgainst(w, armor);
    const taken =
      c.entrenchmentDamageTaken[t.entrenchment - rules.entrenchment.minLevel]! *
      (c.indirectEntrenchmentDamageTaken?.[t.entrenchment - rules.entrenchment.minLevel] ?? 1) *
      formationDamageTaken(t, ctx) *
      rules.terrain[ctx.terrain.terrainAt(t.pos)]!.damageTakenMultiplier *
      stanceOf(t, rules).damageTakenMultiplier *
      moraleStateDamageTaken(t, ctx) *
      crowdingIndirectDamageTaken(t, ctx);
    const points = firepower * covered * minutes * c.damageScale * c.indirectDamageScale * taken * rng.spread(c.damageSpread);
    const frac = armoredDamageFraction(t, ctx, w.effectiveness.soft, w.effectiveness.armored);
    results.push({ attackerId: `naval:${m.side}`, targetId: t.id, aspect: "indirect", damage: points / toeHitPoints(tToe), suppressionMultiplier: w.suppression, ...repeatedShelling(t, ctx), ...(frac !== undefined ? { armoredFraction: frac } : {}) });
  }
  return results;
}

/** 続けての砲撃(combat.repeatedBombardment):前のターンにも砲撃を受けた部隊は、戦力への損害だけが下がる */
function repeatedShelling(t: Unit, ctx: SimContext): { strengthMultiplier?: number } {
  const r = ctx.rules.combat.repeatedBombardment;
  return r && (t.shelledTurns ?? 0) > 0 ? { strengthMultiplier: r.strengthMultiplier } : {};
}

/** 予約された砲撃。turn のターンの戦闘フェイズ全体に均等に着弾する */
export interface FireMission {
  side: string;
  unitId: string;
  target: Vec2;
  turn: number;
  /**
   * そのターンの何分目から撃ち始めるか(観測射撃:見えている敵の近くへの要請は、要請したターンのうちに数分後に着弾する)。
   * 省略は0分目から(前のターンに予約した射撃)
   */
  fromMinute?: number;
  /** 弾着観測の分け方(ターンの始めに決める。observation.ts) */
  observation?: FireObservation;
  /** 実際の着弾の中心(地図射撃は散る。省略は target) */
  aim?: Vec2;
  /** 効力射を始める分(試射の終わり。省略は fromMinute) */
  effectFromMinute?: number;
}

export interface RejectedHqCommand {
  command: HqCommand;
  reason: string;
}

/**
 * 司令部コマンドを検証し、次のターンに実行するものとして予約する。
 * 航空は、その日の残りの出撃回数(実行済み + 予約済みを引いた数)の範囲で受け付ける。
 */
export function scheduleHqCommands(
  commands: readonly HqCommand[],
  units: ReadonlyMap<string, Unit>,
  currentTurn: number,
  ctx: SimContext,
  spend: (side: string, cost?: number) => boolean = () => true,
  air: { left: AirSorties; pending: readonly AirMission[]; airborneReady?: AirborneReady } = { left: {}, pending: [] },
  naval: { left: Record<string, number>; pending: readonly NavalMission[] } = { left: {}, pending: [] },
  patrolsLeft: Record<string, number> = {},
  /** 砲撃の目標が、要請した陣営から今見えている敵の近くか(観測射撃。そのターンのうちに着弾する) */
  isObserved: (side: string, target: Vec2) => boolean = () => false,
  /** 橋の状態(爆破・修理の検証に使う) */
  bridgeStates: BridgeStates = {},
  /** 障害物(工兵の作業の検証に使う) */
  obstacles: readonly Obstacle[] = [],
  pontoons: readonly Pontoon[] = [],
): {
  bridgeWorks: BridgeWork[];
  missions: FireMission[];
  airMissions: AirMission[];
  navalMissions: NavalMission[];
  closeSupport: CloseAirSupport[];
  patrols: Patrol[];
  retreats: Retreat[];
  engineerOrders: EngineerOrder[];
  ambushTeams: AmbushTeamOrder[];
  /** 伏撃班を回収する親の部隊の ID */
  ambushRecalls: string[];
  airAssaults: AirAssaultOrder[];
  rejected: RejectedHqCommand[];
} {
  const ambushTeams: AmbushTeamOrder[] = [];
  const ambushRecalls: string[] = [];
  const airAssaults: AirAssaultOrder[] = [];
  const engineerOrders: EngineerOrder[] = [];
  const retreats: Retreat[] = [];
  const patrols: Patrol[] = [];
  const bridgeWorks: BridgeWork[] = [];
  const missions: FireMission[] = [];
  const navalMissions: NavalMission[] = [];
  const navalLeft = (side: string) => (naval.left[side] ?? 0) - [...naval.pending, ...navalMissions].filter((m) => m.side === side).length;
  const airMissions: AirMission[] = [];
  const closeSupport: CloseAirSupport[] = [];
  const rejected: RejectedHqCommand[] = [];
  const used = new Set<string>();
  const airborneUsed = new Set<string>();
  // 出撃枠の残り:その日の枠から、予約済み・このターンに要請した任務が使う分を引く
  const airLeft = (side: string): AirPools => {
    const left = { fighter: 0, attack: 0, transport: 0, ...air.left[side] };
    for (const m of [...air.pending, ...airMissions].filter((x) => x.side === side)) {
      const cost = missionCost(m.kind, m.escort);
      left.fighter -= cost.fighter;
      left.attack -= cost.attack;
      left.transport -= cost.transport;
    }
    for (const c of closeSupport.filter((x) => x.side === side)) {
      const cost = missionCost("closeAirSupport", c.escort);
      left.fighter -= cost.fighter;
      left.attack -= cost.attack;
    }
    return left;
  };
  // 夜間フェイズには砲撃も航空も使えない(要請はその前のターンに出すので、ここで弾く)。
  // 近接航空支援はこのターンに飛ぶので、このターンが夜かで判定する
  const nextIsNight = isNightTurn(ctx.scenario, currentTurn + 1);
  const nowIsNight = isNightTurn(ctx.scenario, currentTurn);
  // 観測射撃:見えている敵の近くへの砲撃は、このターンのうちに着弾する(昼だけ)。
  // 弾着観測(combat.observation)のある時代は、地図射撃もこのターンのうちに着弾する(ユーザー判断 2026-12)。
  // 当たりの違いは observation.ts で付ける
  const observedNow = (c: Extract<HqCommand, { type: "fireMission" }>) =>
    ctx.rules.combat.observedFireDelayMinutes !== undefined && !nowIsNight && (!!ctx.rules.combat.observation || isObserved(c.side, c.target));
  // 航空司令部への命令(哨戒の空域・上空援護)は、ここでは扱わない(airops)
  for (const c of commands.filter((x): x is Exclude<HqCommand, { type: "airRequest" | "airFighterUse" }> => x.type !== "airRequest" && x.type !== "airFighterUse")) {
    const reason =
      isEngineerCommand(c)
        ? validateEngineer(c, units, obstacles, engineerOrders, ctx, pontoons)
        : c.type === "retreat"
        ? validateRetreat(c, units, retreats, currentTurn, ctx)
        : c.type === "ambushTeam"
        ? validateAmbushTeam(c, units, ambushTeams, ctx)
        : c.type === "recallAmbushTeam"
        ? recallAmbushTeamError(c.side, c.unitId, units, ctx, ambushRecalls)
        : c.type === "airAssault"
        ? nowIsNight
          ? "夜間フェイズには使えません"
          : isDarkTurn(ctx.scenario, currentTurn)
          ? "暗い時間には航空は使えません"
          : airAssaultError(c.side, c.unitId, c.target, units, ctx, airAssaults)
        : c.type === "demolishBridge" || c.type === "repairBridge"
        ? validateBridge(c, units, bridgeStates, bridgeWorks, ctx)
        : c.type === "patrol"
        ? validatePatrol(c, units, patrols, (patrolsLeft[c.side] ?? ctx.rules.patrol.perDay) - patrols.filter((p) => p.side === c.side).length, ctx)
        : c.type === "closeAirSupport"
        ? nowIsNight
          ? "夜間フェイズには使えません"
          : isDarkTurn(ctx.scenario, currentTurn)
          ? "暗い時間には航空は使えません"
          : validateCloseSupport(c, units, airLeft(c.side), ctx)
        : c.type === "fireMission" && observedNow(c)
          ? validateFire(c, units, used, ctx)
        : nextIsNight
          ? "夜間フェイズには使えません"
          : c.type !== "fireMission" && c.type !== "navalGunfire" && isDarkTurn(ctx.scenario, currentTurn + 1)
          ? "暗い時間には航空は使えません"
          : c.type === "fireMission"
            ? validateFire(c, units, used, ctx)
            : c.type === "airborneDrop"
              ? validateAirborne(c, air.airborneReady ?? {}, airborneUsed, currentTurn, ctx)
              : c.type === "navalGunfire"
                ? validateNaval(c, navalLeft(c.side), ctx)
                : validateAir(c, airLeft(c.side), ctx);
    if (reason) {
      rejected.push({ command: c, reason });
      continue;
    }
    // 工兵の作業は支援ポイントを使わない(作業する部隊が止まることが代償。ユーザー判断)
    if (isEngineerCommand(c)) {
      engineerOrders.push(engineerOrder(c));
      continue;
    }
    // 斥候・撤退も使わない。ほかの支援は1つずつ使う(support.ts。ユーザー判断 2026-12)
    if (!spend(c.side, supportCost(c))) {
      rejected.push({ command: c, reason: "支援ポイントが足りません" });
      continue;
    }
    if (c.type === "recallAmbushTeam") {
      ambushRecalls.push(c.unitId);
    } else if (c.type === "ambushTeam") {
      ambushTeams.push({ side: c.side, unitId: c.unitId, target: { ...c.target } });
    } else if (c.type === "airAssault") {
      airAssaults.push({ side: c.side, unitId: c.unitId, target: { ...c.target } });
    } else if (c.type === "retreat") {
      retreats.push({ side: c.side, unitId: c.unitId });
    } else if (c.type === "demolishBridge" || c.type === "repairBridge") {
      bridgeWorks.push({ side: c.side, kind: c.type === "demolishBridge" ? "demolish" : "repair", bridgeId: c.bridgeId });
    } else if (c.type === "fireMission") {
      used.add(c.unitId);
      missions.push(
        observedNow(c)
          ? { side: c.side, unitId: c.unitId, target: { ...c.target }, turn: currentTurn, fromMinute: ctx.rules.combat.observedFireDelayMinutes! }
          : { side: c.side, unitId: c.unitId, target: { ...c.target }, turn: currentTurn + 1 },
      );
    } else if (c.type === "patrol") {
      patrols.push({ side: c.side, unitId: c.unitId, target: { ...c.target }, bearing: bearing(units.get(c.unitId)!.pos, c.target) });
    } else if (c.type === "closeAirSupport") {
      closeSupport.push({ side: c.side, unitId: c.unitId, ...(c.escort ? { escort: c.escort } : {}) });
    } else if (c.type === "navalGunfire") {
      navalMissions.push({ side: c.side, target: { ...c.target }, turn: currentTurn + 1 });
    } else if (c.type === "airborneDrop") {
      airborneUsed.add(c.unitId);
      airMissions.push({ side: c.side, kind: "airborneDrop", target: { ...c.target }, turn: currentTurn + 1, unitId: c.unitId });
    } else {
      const escort = (c.type === "airStrike" || c.type === "interdiction") && c.escort ? { escort: c.escort } : {};
      airMissions.push({ side: c.side, kind: c.type, target: { ...c.target }, turn: currentTurn + 1, ...escort });
    }
  }
  return { bridgeWorks, missions, airMissions, navalMissions, closeSupport, patrols, retreats, engineerOrders, ambushTeams, ambushRecalls, airAssaults, rejected };
}

/** 撤退できる脱出路(その陣営の、開いている脱出路で、地点から半径以内のもの) */
export function escapeRouteAt(side: string, p: Vec2, turn: number, ctx: SimContext): { x: number; y: number } | null {
  return ctx.scenario.escapeRoutes.find((e) => e.side === side && turn >= e.fromTurn && onEscapeRoute(e, p, ctx)) ?? null;
}

/** 脱出路の形(点か、地図の端か) */
export interface EscapeRouteSpot {
  x: number;
  y: number;
  edge?: "west" | "east" | "south" | "north" | undefined;
  depthM?: number | undefined;
}

/** 脱出路の上か(点の脱出路は半径 rules.escape.radiusM、地図の端の脱出路は端から depthM 以内) */
export function onEscapeRoute(e: EscapeRouteSpot, p: Vec2, ctx: SimContext): boolean {
  if (!e.edge) return Math.hypot(e.x - p.x, e.y - p.y) <= ctx.rules.escape.radiusM;
  const d = e.depthM ?? ctx.rules.escape.radiusM;
  const { widthM, heightM } = ctx.terrain;
  return e.edge === "west" ? p.x <= d : e.edge === "east" ? p.x >= widthM - d : e.edge === "south" ? p.y <= d : p.y >= heightM - d;
}

/** 脱出路へ向かう行き先(点の脱出路はその点、地図の端の脱出路は今の位置からいちばん近い端の上の点) */
export function escapeTarget(e: EscapeRouteSpot, p: Vec2, ctx: SimContext): Vec2 {
  if (!e.edge) return { x: e.x, y: e.y };
  const inset = Math.min(e.depthM ?? ctx.rules.escape.radiusM, 1000) / 2;
  const { widthM, heightM } = ctx.terrain;
  return e.edge === "west" ? { x: inset, y: p.y } : e.edge === "east" ? { x: widthM - inset, y: p.y } : e.edge === "south" ? { x: p.x, y: inset } : { x: p.x, y: heightM - inset };
}

function validateRetreat(c: Extract<HqCommand, { type: "retreat" }>, units: ReadonlyMap<string, Unit>, queued: readonly Retreat[], turn: number, ctx: SimContext): string | null {
  const u = units.get(c.unitId);
  if (!u || u.side !== c.side || u.strength <= 0) return "撤退させる自軍の部隊がいません";
  if (queued.some((r) => r.unitId === c.unitId)) return "この部隊はすでに撤退を頼んでいます";
  if (!ctx.scenario.escapeRoutes.some((e) => e.side === c.side && turn >= e.fromTurn)) return "脱出路がまだ開いていません";
  if (!escapeRouteAt(c.side, u.pos, turn, ctx)) return "脱出路の上にいません";
  const clear = ctx.rules.escape.enemyClearM;
  for (const e of units.values()) if (e.side !== c.side && e.strength > 0 && Math.hypot(e.pos.x - u.pos.x, e.pos.y - u.pos.y) <= clear) return "近くに敵がいるので撤退できません";
  return null;
}

function engineerOrder(c: EngineerCommand): EngineerOrder {
  switch (c.type) {
    case "layMines":
      return { side: c.side, unitId: c.unitId, kind: "build", obstacle: "minefield", mines: c.mines, density: c.density ?? "standard", from: { ...c.from }, to: { ...c.to } };
    case "buildObstacle":
      return { side: c.side, unitId: c.unitId, kind: "build", obstacle: c.obstacle, density: "standard", from: { ...c.from }, to: { ...c.to } };
    case "continueObstacle":
      return { side: c.side, unitId: c.unitId, kind: "continue", obstacleId: c.obstacleId };
    case "breachObstacle":
      return { side: c.side, unitId: c.unitId, kind: "breach", obstacleId: c.obstacleId, at: { ...c.at } };
    case "bridgeRiver":
      return { side: c.side, unitId: c.unitId, kind: "bridge", from: { ...c.from }, to: { ...c.to } };
  }
}

/** 工兵の命令の作業の種類(常設の工兵小隊にできるかを見る) */
function engineerTaskOf(c: EngineerCommand, obstacles: readonly Obstacle[], pontoons: readonly Pontoon[]): EngineerTask | undefined {
  switch (c.type) {
    case "layMines":
      return "minefield";
    case "buildObstacle":
      return c.obstacle;
    case "bridgeRiver":
      return "bridge";
    case "breachObstacle":
      return "breach";
    case "continueObstacle":
      return pontoons.some((p) => p.id === c.obstacleId) ? "bridge" : obstacles.find((o) => o.id === c.obstacleId)?.kind;
  }
}

function validateEngineer(c: EngineerCommand, units: ReadonlyMap<string, Unit>, obstacles: readonly Obstacle[], queued: readonly EngineerOrder[], ctx: SimContext, pontoons: readonly Pontoon[] = []): string | null {
  const rules = ctx.rules.engineering;
  if (!rules) return "この時代には工兵の作業がありません";
  const u = units.get(c.unitId);
  if (!u || u.strength <= 0) return "存在しない部隊です";
  if (u.side !== c.side) return "自陣営の部隊ではありません";
  if (u.routed) return "潰走中の部隊は作業できません";
  if (engineerManpower(u, ctx) <= 0) return "工兵のいない部隊です";
  // 常設の工兵小隊にできない作業(架橋・対戦車壕など)は、工兵の部隊(配属された工兵中隊を含む)だけ
  const task = engineerTaskOf(c, obstacles, pontoons);
  if (task && engineerManpower(u, ctx, task) <= 0) return "常設の工兵小隊ではできない作業です(工兵の部隊か、配属した工兵中隊が要ります)";
  const organicOnly = onlyOrganicEngineers(u, ctx);
  if (queued.some((o) => o.unitId === c.unitId)) return "この部隊には、このターンもう作業を命じています";
  const inMap = (p: Vec2) => Number.isFinite(p.x) && Number.isFinite(p.y) && p.x >= 0 && p.y >= 0 && p.x <= ctx.terrain.widthM && p.y <= ctx.terrain.heightM;
  if (c.type === "layMines" || c.type === "buildObstacle") {
    if (!inMap(c.from) || !inMap(c.to)) return "地点がマップの外です";
    const len = Math.hypot(c.to.x - c.from.x, c.to.y - c.from.y);
    if (len < rules.minLengthM) return `${rules.minLengthM}m より長い線を選んでください`;
    if (len > rules.maxLengthM) return `1回に作れるのは ${rules.maxLengthM}m までです`;
    if (organicOnly && rules.organic && len > rules.organic.maxLengthM) return `常設の工兵小隊が1回に作れるのは ${rules.organic.maxLengthM}m までです`;
    if (nearestOnSegment(u.pos, c.from, c.to).dist > rules.workRangeM) return `線から${rules.workRangeM}m以内の部隊に命じてください`;
    const spec = c.type === "layMines" ? workSpec("minefield", c.mines, rules) : workSpec(c.obstacle, undefined, rules);
    if (!spec) return "この時代には作れません";
    if (spec.storesPer100mT > 0 && engineerStoresOf(u) * engineerCapacityT(u, ctx) <= 1e-9) return "工兵資材がありません";
    return null;
  }
  if (c.type === "bridgeRiver") {
    const spec = rules.bridging;
    if (!spec) return "この時代には架橋がありません";
    if (!inMap(c.from) || !inMap(c.to)) return "地点がマップの外です";
    const len = Math.hypot(c.to.x - c.from.x, c.to.y - c.from.y);
    if (len > spec.maxLengthM) return `1回に架けられるのは ${spec.maxLengthM}m までです`;
    const wet = (p: Vec2) => !!ctx.rules.terrain[ctx.terrain.terrainAt(p)]?.water;
    if (wet(c.from) || wet(c.to)) return "橋の両端は岸(水でない所)に選んでください";
    const n = Math.max(2, Math.ceil(len / (ctx.terrain.cellSizeM / 4)));
    let crosses = false;
    for (let i = 1; i < n && !crosses; i++) crosses = wet({ x: c.from.x + ((c.to.x - c.from.x) * i) / n, y: c.from.y + ((c.to.y - c.from.y) * i) / n });
    if (!crosses) return "間に川がありません";
    if (Math.hypot(u.pos.x - c.from.x, u.pos.y - c.from.y) > rules.workRangeM) return `橋の手前の端から${rules.workRangeM}m以内の部隊に命じてください`;
    if (spec.storesPer100mT > 0 && engineerStoresOf(u) * engineerCapacityT(u, ctx) <= 1e-9) return "工兵資材がありません";
    return null;
  }
  const pt = pontoons.find((x) => x.id === c.obstacleId);
  if (pt && c.type === "continueObstacle") {
    if (pt.side !== c.side) return "自軍の橋ではありません";
    if (pt.done) return "もう出来ています";
    if (Math.hypot(u.pos.x - pt.a.x, u.pos.y - pt.a.y) > rules.workRangeM) return `橋の手前の端から${rules.workRangeM}m以内の部隊に命じてください`;
    if ((rules.bridging?.storesPer100mT ?? 0) > 0 && engineerStoresOf(u) * engineerCapacityT(u, ctx) <= 1e-9) return "工兵資材がありません";
    return null;
  }
  const o = obstacles.find((x) => x.id === c.obstacleId);
  if (!o) return "存在しない障害物です";
  if (c.type === "continueObstacle") {
    if (o.side !== c.side) return "自軍の障害物ではありません";
    if (o.builtM >= obstacleLength(o) - 1e-6) return "もう出来ています";
    if (nearestOnSegment(u.pos, o.a, o.b).dist > rules.workRangeM) return `障害物から${rules.workRangeM}m以内の部隊に命じてください`;
    const spec = workSpec(o.kind, o.mines, rules);
    if (spec && spec.storesPer100mT > 0 && engineerStoresOf(u) * engineerCapacityT(u, ctx) <= 1e-9) return "工兵資材がありません";
    return null;
  }
  if (o.side === c.side) return "自軍の障害物です";
  if (!o.knownBy.includes(c.side)) return "知らない障害物です";
  if (!inMap(c.at)) return "地点がマップの外です";
  if (nearestOnSegment(c.at, o.a, builtEnd(o)).dist > rules.breach.laneRadiusM) return "通路を開ける地点を障害物の上で選んでください";
  if (Math.hypot(u.pos.x - c.at.x, u.pos.y - c.at.y) > rules.workRangeM) return `通路の地点から${rules.workRangeM}m以内の部隊に命じてください`;
  return null;
}

function validateBridge(
  c: Extract<HqCommand, { type: "demolishBridge" | "repairBridge" }>,
  units: ReadonlyMap<string, Unit>,
  states: BridgeStates,
  queued: readonly BridgeWork[],
  ctx: SimContext,
): string | null {
  const b = findBridges(ctx).find((x) => x.id === c.bridgeId);
  if (!b) return "存在しない橋です";
  if (queued.some((w) => w.bridgeId === c.bridgeId && w.side === c.side)) return "この橋には、このターンもう頼んでいます";
  const st = states[b.id];
  if (c.type === "demolishBridge" && st?.destroyed) return "もう壊れています";
  if (c.type === "repairBridge") {
    if (!st?.destroyed) return "壊れていません";
    if (st.repair?.side === c.side) return "もう修理しています";
  }
  if (!nearBridge(b, [...units.values()], c.side, ctx.rules.bridges.workRangeM)) return `橋から${ctx.rules.bridges.workRangeM}m以内に自軍の部隊がいません`;
  return null;
}

/** 出撃枠が足りるか(足りなければ理由)。護衛は戦闘機の枠から出す */
function poolShortage(kind: AirMission["kind"] | "closeAirSupport", escort: number | undefined, left: AirPools, ctx: SimContext, side: string): string | null {
  if (escort !== undefined && !(Number.isInteger(escort) && escort >= 0)) return "護衛の数が不正です";
  if ((escort ?? 0) > 0 && !ctx.scenario.air[side]?.fighters) return "護衛に出す戦闘機がありません";
  const cost = missionCost(kind, escort);
  if (cost.attack > left.attack) return "今日の攻撃機の出撃枠を使い切っています";
  if (cost.fighter > left.fighter) return (escort ?? 0) > 0 ? "護衛に出す戦闘機の出撃枠が足りません" : "今日の戦闘機の出撃枠を使い切っています";
  if (cost.transport > left.transport) return "今日の輸送の出撃枠を使い切っています";
  return null;
}

function validateAir(
  c: Extract<HqCommand, { type: "airStrike" | "airDrop" | "airSuperiority" | "airRecon" | "interdiction" }>,
  left: AirPools,
  ctx: SimContext,
): string | null {
  const cfg = ctx.scenario.air[c.side];
  const { x, y } = c.target;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return "目標地点が不正です";
  if (x < 0 || y < 0 || x > ctx.terrain.widthM || y > ctx.terrain.heightM) return "目標地点がマップの外です";
  const usable = c.type === "airStrike" || c.type === "interdiction" ? !!cfg?.strike : c.type === "airDrop" ? !!cfg?.airlift : !!cfg?.fighters;
  if (!usable) return "この陣営は使えません";
  return poolShortage(c.type, "escort" in c ? c.escort : undefined, left, ctx, c.side);
}

/**
 * 伏撃班を出せない理由(出せれば null)。陸の部隊(艦・航空隊・砲兵のように土地を押さえない兵科は除く)で、潰走しておらず、
 * 伏撃班をまだ出していないこと。地点は部隊から rangeM の内の、地図の中の隠れられる地形(ambushCoverAt)
 */
/** 編制表・兵科から見て伏撃班を出せる部隊か(陸の戦う部隊。砲兵・艦・航空隊は出せない) */
export function ambushTeamCapable(toeId: string, branchId: string, ctx: SimContext): boolean {
  const toe = ctx.toes.toes[toeId];
  const branch = ctx.branches.branches[branchId];
  return !!toe && !toe.ship && !toe.air && !toe.naval && !!branch && !branch.marchOnly && branch.holdingMultiplier >= 1;
}

export function ambushTeamError(
  side: string,
  unitId: string,
  target: Vec2,
  units: ReadonlyMap<string, Unit>,
  ctx: SimContext,
  queued: readonly AmbushTeamOrder[] = [],
): string | null {
  const rule = ctx.rules.combat.ambush?.team;
  if (!rule || !ambushStanceId(ctx.rules)) return "この時代のルールでは伏撃班を出せません";
  const u = units.get(unitId);
  if (!u || u.strength <= 0) return "存在しない部隊です";
  if (u.side !== side) return "自陣営の部隊ではありません";
  if (u.ambushTeam) return "伏撃班からはさらに出せません";
  if (!ambushTeamCapable(u.toe, u.branch, ctx)) return "この部隊は伏撃班を出せません(歩兵・機甲などの戦う部隊だけ)";
  if (u.routed) return "潰走中の部隊からは出せません";
  if (u.strength < 0.2) return "戦力が少なすぎて伏撃班を出せません";
  const teamId = ambushTeamId(unitId);
  if (queued.some((q) => q.unitId === unitId) || [...units.values()].some((x) => x.id === teamId && x.strength > 0 && !x.ambushTeam?.merged)) {
    return "この部隊はもう伏撃班を出しています";
  }
  const { x, y } = target;
  if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || y < 0 || x > ctx.terrain.widthM || y > ctx.terrain.heightM) return "地点が地図の外です";
  if (distance(u.pos, target) > rule.rangeM) return `部隊から ${Math.round(rule.rangeM / 100) / 10}km の内で選んでください`;
  if (!ambushCoverAt(target, ctx)) return "隠れられる地形(森・町など)を選んでください";
  return null;
}

/** 伏撃班の回収を弾く理由(なければ null) */
export function recallAmbushTeamError(side: string, unitId: string, units: ReadonlyMap<string, Unit>, ctx: SimContext, queued: readonly string[] = []): string | null {
  if (!ctx.rules.combat.ambush?.team) return "この時代のルールでは伏撃班を出せません";
  const u = units.get(unitId);
  if (!u || u.strength <= 0) return "存在しない部隊です";
  if (u.side !== side) return "自陣営の部隊ではありません";
  const team = units.get(ambushTeamId(unitId));
  if (!team || team.strength <= 0 || !team.ambushTeam || team.ambushTeam.merged) return "この部隊は伏撃班を出していません";
  if (team.ambushTeam.recalled || queued.includes(unitId)) return "もう回収を命じています";
  return null;
}

function validateAmbushTeam(c: Extract<HqCommand, { type: "ambushTeam" }>, units: ReadonlyMap<string, Unit>, queued: readonly AmbushTeamOrder[], ctx: SimContext): string | null {
  return ambushTeamError(c.side, c.unitId, c.target, units, ctx, queued);
}

function validatePatrol(c: Extract<HqCommand, { type: "patrol" }>, units: ReadonlyMap<string, Unit>, queued: readonly Patrol[], left: number, ctx: SimContext): string | null {
  const u = units.get(c.unitId);
  if (!u) return "存在しない部隊です";
  if (u.side !== c.side) return "自陣営の部隊ではありません";
  if (u.routed) return "潰走中の部隊からは出せません";
  if (queued.some((p) => p.unitId === c.unitId)) return "この部隊からは、このターンもう斥候を出しています";
  if (!Number.isFinite(c.target.x) || !Number.isFinite(c.target.y)) return "探る地点が不正です";
  if (distance(u.pos, c.target) < 1) return "探る方向を部隊から離れた地点で選んでください";
  if (left <= 0) return "今日の斥候の回数を使い切っています";
  return null;
}

function validateNaval(c: Extract<HqCommand, { type: "navalGunfire" }>, left: number, ctx: SimContext): string | null {
  if (!ctx.scenario.naval[c.side]) return "この陣営は使えません";
  const { x, y } = c.target;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return "着弾地点が不正です";
  if (x < 0 || y < 0 || x > ctx.terrain.widthM || y > ctx.terrain.heightM) return "着弾地点がマップの外です";
  if (!navalInRange(c.side, c.target, ctx)) return "着弾地点が海から遠すぎます";
  if (left <= 0) return "今日の艦砲射撃の回数を使い切っています";
  return null;
}

function validateAirborne(
  c: Extract<HqCommand, { type: "airborneDrop" }>,
  ready: AirborneReady,
  used: Set<string>,
  currentTurn: number,
  ctx: SimContext,
): string | null {
  const def = ctx.scenario.airborne.find((a) => a.id === c.unitId);
  if (!def || def.side !== c.side) return "自陣営の空挺部隊ではありません";
  if (!(ready[c.side] ?? []).includes(c.unitId) || used.has(c.unitId)) return "この空挺部隊はもう降下しています(または予約済みです)";
  if (currentTurn + 1 < def.availableFromTurn) return `この空挺部隊は ${def.availableFromTurn} ターン目から降下できます`;
  const { x, y } = c.target;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return "降下地点が不正です";
  if (x < 0 || y < 0 || x > ctx.terrain.widthM || y > ctx.terrain.heightM) return "降下地点がマップの外です";
  if (terrainSpeed(ctx.terrain.terrainAt(c.target), "foot", ctx) <= 0) return "降下地点は降りられない地形です";
  return null;
}

function validateCloseSupport(c: Extract<HqCommand, { type: "closeAirSupport" }>, units: ReadonlyMap<string, Unit>, left: AirPools, ctx: SimContext): string | null {
  const u = units.get(c.unitId);
  if (!u) return "存在しない部隊です";
  if (u.side !== c.side) return "自陣営の部隊ではありません";
  if (!ctx.scenario.air[c.side]?.strike) return "この陣営は使えません";
  return poolShortage("closeAirSupport", c.escort, left, ctx, c.side);
}

function validateFire(
  c: Extract<HqCommand, { type: "fireMission" }>,
  units: ReadonlyMap<string, Unit>,
  used: Set<string>,
  ctx: SimContext,
): string | null {
  const u = units.get(c.unitId);
  if (!u) return "存在しない部隊です";
  if (u.side !== c.side) return "自陣営の部隊ではありません";
  if (!Number.isFinite(c.target.x) || !Number.isFinite(c.target.y)) return "着弾地点が不正です";
  const range = toeIndirectMaxRange(ctx.toes.toes[u.toe]!, ctx.weapons);
  if (range === 0) return "間接射撃できる部隊ではありません";
  if (distance(u.pos, c.target) > range) return "着弾地点が射程外です";
  if (used.has(c.unitId)) return "同じ部隊への砲撃要請が重複しています";
  if (ctx.rules.combat.counterBattery?.blockWhenUnderFire && u.underFire) return "撃たれているため砲撃できません(前のターンに攻撃を受けた)";
  if (ctx.rules.supply.shells && u.indirectAmmo <= 0) return "砲弾がありません(補給を待ってください)";
  return null;
}

/**
 * 1小ステップ分の間接射撃。砲兵が展開済みで、このステップに動いておらず、射程内なら撃つ。
 * 着弾範囲内の部隊は敵味方を問わず損害を受ける(誤射あり)。向きの倍率はかからない。
 * 弾薬もここで減らす。撃ったミッションの一覧を返す。
 */
export function computeIndirectFire(
  missions: readonly FireMission[],
  units: readonly Unit[],
  byId: ReadonlyMap<string, Unit>,
  ctx: SimContext,
  rng: Rng,
  movedThisStep: ReadonlySet<string>,
  /** このステップの開始が、ターンの何分目か(観測射撃の撃ち始めの判定) */
  elapsedMinutes = Infinity,
): { results: FireResult[]; fired: FireMission[]; massing: Map<FireMission, number> } {
  const { rules } = ctx;
  const c = rules.combat;
  const minutes = ctx.stepSeconds / 60;
  // 砲弾を分ける時代の撃つ速さ(損害と消費の両方にかける)
  const rate = rules.supply.shells?.fireRateMultiplier ?? 1;
  const results: FireResult[] = [];
  const fired: FireMission[] = [];
  const sortedUnits = [...units].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  // このステップに撃てるミッション(撃ち始めの時刻を過ぎ、砲兵が展開して止まっていて、射程内)
  const firing = [...missions]
    .sort((a, b) => (a.unitId < b.unitId ? -1 : 1))
    .filter((m) => {
      if ((m.fromMinute ?? 0) > elapsedMinutes) return false;
      const a = byId.get(m.unitId);
      if (!a || !canAttack(a) || a.strength <= 0 || movedThisStep.has(a.id)) return false;
      // 砲弾を分ける時代は、砲弾が尽きたら撃ち止める(残りの砲撃はしない)
      if (rules.supply.shells && a.indirectAmmo <= 0) return false;
      return distance(a.pos, m.target) <= toeIndirectMaxRange(ctx.toes.toes[a.toe]!, ctx.weapons);
    });
  // 集中射撃:同じ陣営で同じ地点(着弾範囲の半径以内)へ撃つ砲兵の数に応じて、撃ち始めの間だけ損害を上乗せ
  const massing = new Map<FireMission, number>();
  const mf = c.massedFire;
  if (mf) {
    for (const m of firing) {
      const n = firing.filter((o) => o.side === m.side && distance(o.aim ?? o.target, m.aim ?? m.target) <= c.indirectImpactRadiusM).length;
      const start = m.effectFromMinute ?? m.fromMinute ?? 0;
      const opening = elapsedMinutes >= start && elapsedMinutes - start < mf.firstMinutes;
      if (n > 1 && opening) massing.set(m, Math.min(mf.max, 1 + mf.perExtraBattery * (n - 1)));
    }
  }

  for (const m of firing) {
    const a = byId.get(m.unitId)!;
    const aToe = ctx.toes.toes[a.toe]!;
    const d = distance(a.pos, m.target);
    const massed = massing.get(m) ?? 1;
    // 撃ち始めの効き:撃ち始めの数分は相手がまだ伏せていない
    // 弾着観測:地図射撃は散って効き目が落ち、観測射撃は試射の間は小さく、撃ち始めの効きは一部だけ
    const ob = observationFactors(m, elapsedMinutes, ctx);
    const aim = m.aim ?? m.target;
    const of = c.openingFire;
    const start = m.effectFromMinute ?? m.fromMinute ?? 0;
    const opening = of && !ob.adjusting && elapsedMinutes - start < of.minutes ? 1 + (of.multiplier - 1) * ob.openingShare : 1;

    const attackerFactor =
      a.strength *
      suppressionFirepowerMultiplier(a, ctx) *
      stanceOf(a, rules).firepowerMultiplier *
      (!rules.supply.shells && a.ammo <= 0 ? rules.supply.outOfAmmoFirepowerMultiplier : 1) *
      (a.morale < rules.morale.shakenBelow ? rules.morale.shakenFirepowerMultiplier : 1) *
      fatigueFirepowerMultiplier(a, ctx);

    for (const t of sortedUnits) {
      if (t.strength <= 0) continue;
      // 着弾範囲にかかった帯(正面幅)の割合だけ効く
      const covered = frontCoverage(frontOf(t, ctx), aim, c.indirectImpactRadiusM);
      if (covered <= 0) continue;
      const tToe = ctx.toes.toes[t.toe]!;
      const armor = armorNow(t, ctx);
      const fire = toeFire(aToe, ctx.weapons, d, armor, true);
      const firepower = fire.firepower * attackerFactor;
      if (firepower <= 0) continue;
      const taken =
        c.entrenchmentDamageTaken[t.entrenchment - rules.entrenchment.minLevel]! *
      (c.indirectEntrenchmentDamageTaken?.[t.entrenchment - rules.entrenchment.minLevel] ?? 1) *
        formationDamageTaken(t, ctx) *
        rules.terrain[ctx.terrain.terrainAt(t.pos)]!.damageTakenMultiplier *
        stanceOf(t, rules).damageTakenMultiplier *
        moraleStateDamageTaken(t, ctx) *
      crowdingIndirectDamageTaken(t, ctx);
      const points = firepower * rate * covered * minutes * c.damageScale * c.indirectDamageScale * taken * massed * opening * ob.effect * rng.spread(c.damageSpread);
      const frac = armoredDamageFraction(t, ctx, toeFire(aToe, ctx.weapons, d, 0, true).firepower, toeFire(aToe, ctx.weapons, d, 1, true).firepower);
      results.push({ attackerId: a.id, targetId: t.id, aspect: "indirect", damage: points / toeHitPoints(tToe), suppressionMultiplier: fire.suppression, ...repeatedShelling(t, ctx), ...(frac !== undefined ? { armoredFraction: frac } : {}) });
    }

    fired.push(m);
    const used = toeIndirectAmmoPerMin(aToe, ctx.weapons, d) * rate * ob.ammo * minutes * stanceOf(a, rules).ammoConsumptionMultiplier;
    if (rules.supply.shells) {
      // 砲弾:撃った分(トン)を砲弾の携行の量で割って減らす
      const shellCap = toeShellCapacityT(aToe, ctx.weapons, rules.supply.shells);
      if (shellCap > 0) a.indirectAmmo = Math.max(0, a.indirectAmmo - used / shellCap);
    } else {
      const cap = aToe.supply.ammoCapacityT;
      if (cap > 0 && a.ammo > 0) a.ammo = Math.max(0, a.ammo - used / cap);
    }
  }
  return { results, fired, massing };
}
