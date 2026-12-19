import { expandLoadouts } from "./loadouts.js";
import { autoCommanders, CommanderSchema } from "./commanders.js";
import { z } from "zod";
import { initialSubState } from "./sea/submarine.js";
import type { BranchPack } from "./branch.js";
import type { SimContext } from "./context.js";
import type { Depot } from "./depot.js";
import { RoadNetwork, RoadNetworkSchema } from "./roads.js";
import { parseWith, type ParseResult, type RulePack } from "./rulepack.js";
import { ScenarioRulesSchema } from "./scenario.js";
import { mobilityOf } from "./supply.js";
import { TerrainMap, TerrainMapSchema } from "./terrain.js";
import type { ToePack } from "./toe.js";
import { startScenario, validateContext, validatePacks, type GameState } from "./turn.js";
import { createUnit, type Unit } from "./unit.js";
import type { WeaponPack } from "./weapon.js";
import { terrainSpeed } from "./pathfinding.js";
import { trainingOf } from "./training.js";

/** 初期配置の部隊。兵科は省略すると編制表の兵科 */
const UnitPlacementSchema = z.object({
  id: z.string().min(1),
  side: z.string().min(1),
  toe: z.string().min(1),
  branch: z.string().min(1).optional(),
  /** 位置(m)。地図の外の飛行場の航空隊(air.airfield)は省略でき、飛行場の位置に置く */
  x: z.number().optional(),
  y: z.number().optional(),
  facing: z.number(),
  stance: z.string().optional(),
  formation: z.enum(["column", "deploying", "deployed"]).optional(),
  entrenchment: z.number().int().optional(),
  ammo: z.number().min(0).max(1).optional(),
  /** 砲弾(間接射撃の弾)の携行の割合。省略は満タン */
  indirectAmmo: z.number().min(0).max(1).optional(),
  fuel: z.number().min(0).max(1).optional(),
  fatigue: z.number().min(0).max(1).optional(),
  /** 練度(ルールパックの training.levels のキー)。省略はルールパックの既定 */
  training: z.string().optional(),
  /** 開始前に消耗していた部隊の戦力・士気(省略は1) */
  strength: z.number().gt(0).max(1).optional(),
  morale: z.number().min(0).max(1).optional(),
  /** 表示名(省略は ID)。ルールには使わない */
  name: z.string().optional(),
  /** 艦艇の戦隊の陣形(ルールパックの naval.formations のキー。省略は既定) */
  navalFormation: z.string().optional(),
  /** 艦が対地砲撃の榴弾を揚弾して始める(第三次ソロモン海戦の比叡・霧島)。艦を撃つときは徹甲弾に替えるまで榴弾で撃つ */
  heLoaded: z.boolean().optional(),
  /** 艦の魚雷の次発装填の数(艦級の torpedoReloads の代わり。予備の魚雷を降ろして物資を積んだ艦など) */
  torpedoReloads: z.number().int().min(0).optional(),
  /** 艦の哨戒の点:巡航の速さで順に回り、最後の点の次は最初の点へ。命令を受けるとやめる(1隻ずつの艦の戦隊の旗艦・単独の艦) */
  patrol: z.array(z.object({ x: z.number(), y: z.number() })).min(1).optional(),
  /** 潜水艦の始めの深さ(浮上・潜望鏡深度・深深度。省略は潜望鏡深度) */
  subDepth: z.enum(["surface", "periscope", "deep"]).optional(),
  /** 艦の速さの上限(ノット。曳航されている艦・機関の損傷を始めから負った艦など) */
  maxSpeedKnots: z.number().min(0).optional(),
  /** 艦が戦闘配置についていない(乗員が休んでいる警戒配備)。敵を見つけてから naval.battleStations の時間は撃てない */
  unready: z.boolean().optional(),
  /** 航空隊の基地:母艦(空母の戦隊の ID)か、陸の飛行場の位置。航空隊だけ */
  air: z
    .object({
      baseId: z.string().optional(),
      basePos: z.object({ x: z.number(), y: z.number() }).optional(),
      /** 地図の外の陸の飛行場:地図の真ん中から見た方位(北が0度・東が90度)と距離(m)。行き帰りは実際の距離を飛ぶ。航空隊の x・y は書かなくてよい */
      airfield: z.object({ name: z.string().min(1), bearingDeg: z.number(), distanceM: z.number().positive() }).optional(),
    })
    .optional(),
});

/**
 * シナリオファイル。地図・道路・部隊・集積所・目標・天候・航空・夜・増援を1つにまとめる。
 * 使うパック(ルール・兵科・武器・編制表)はIDで参照する。
 */
export const ScenarioFileSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().optional(),
  /** 史実の数値の出典や、仮置きであることのメモ */
  notes: z.string().optional(),
  /**
   * 史実の結末(結果の画面で、プレイヤーの結果と比べる)。winner は勝った陣営(引き分けなら null)、level は
   * このシナリオの勝利条件に当てはめた勝ち方の段階、summary は短い説明
   */
  historicalOutcome: z
    .object({
      winner: z.string().min(1).nullable(),
      level: z.enum(["decisive", "limited", "draw"]),
      summary: z.string().min(1),
      /**
       * 史実の損害(ユーザー判断 2026-12。戦闘詳報で、この戦闘の損耗と比べる)。陣営ごとに、戦いに加わった戦力のうち失った割合 share
       * (戦死・負傷・捕虜、艦は沈没・大破の割合など。ゲームの損耗=失った戦力の割合と比べられるもの)と、資料の数の書き方 text
       */
      losses: z.record(z.string(), z.object({ share: z.number().min(0).max(1), text: z.string().min(1) })).optional(),
      /** 損害の数の出典と、比べるときの注意(数え方の違いなど) */
      lossNote: z.string().optional(),
    })
    .optional(),
  /**
   * 前段の航空戦(BVR4。ユーザー判断 2026-12、docs/research/bvr.md の4.3)。この作戦の前に航空戦だけの作戦 scenario を戦い
   * (遊ぶか AI 同士で解く)、生き残った機と飛行場の損害で、この作戦の航空司令部の飛行隊の機数を変える(air-prelude.ts)。
   * sides:この作戦の陣営 → 航空戦の陣営
   */
  airPrelude: z.object({ scenario: z.string().min(1), sides: z.record(z.string(), z.string().min(1)) }).optional(),
  /** 前段の航空戦の結果(サーバーが前段を解いて付ける。書いて読み込まない) */
  airPreludeOutcome: z
    .object({
      mode: z.enum(["auto", "played"]),
      winner: z.string().nullable(),
      level: z.enum(["decisive", "limited", "draw"]),
      sides: z.record(z.string(), z.object({ fighters: z.number().min(0), strike: z.number().min(0), bases: z.number().min(0) })),
    })
    .optional(),
  packs: z.object({
    rules: z.string(),
    branches: z.string(),
    /** 武器パック。並べると前から順に重ねる(後のパックの同じキーが前を上書き)。汎用のパックに国ごとの兵器を足すときに使う */
    weapons: z.union([z.string(), z.array(z.string()).min(1)]),
    /** 編制パック。並べ方は武器パックと同じ */
    toe: z.union([z.string(), z.array(z.string()).min(1)]),
  }),
  /** nation:指揮官の名前を作る国(ルールパックの commanders.names.nations のキー。省略は陣営の ID から) */
  sides: z.array(z.object({ id: z.string().min(1), name: z.string().min(1), nation: z.string().optional() })).min(2),
  time: z.object({
    /** 昼の1ターンの長さ(秒) */
    turnSeconds: z.number().positive(),
    /** 戦闘フェイズの小ステップ(秒) */
    stepSeconds: z.number().positive(),
    /** 1ターン目の開始時刻(時。表示用) */
    startHour: z.number().min(0).lt(24).optional(),
    /** 1日目の日付(YYYY-MM-DD。表示用) */
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  }),
  visibilityMultiplier: z.number().positive().default(1),
  /** 霧の濃度の既定値(ルールパックの fog.levels のキー)。戦闘ごとに上書きできる。省略はルールパックの既定 */
  fogDensity: z.string().optional(),
  map: TerrainMapSchema,
  roads: RoadNetworkSchema.default({ nodes: {}, edges: [] }),
  rules: ScenarioRulesSchema,
  units: z.array(UnitPlacementSchema),
  /**
   * 編成の選択(例 "historical" = 史実の編成)。部隊の編制表を、別のパックの編制表に替えて始める。シナリオの作者が用意するもので、
   * 点数の上限はない(装備編成の差し替えは、選んだ編成を元にする)
   */
  /**
   * 上級部隊(師団・軍団など)と、その隷下の部隊(装備編成の階層の画面で、木として見せる)。地図の上の部隊ではない。
   * parent は上の上級部隊。表示・配属の目安と、上級部隊単位のまとめた命令(UnitOrder の group)に使う。補給には効かない
   */
  formations: z
    .record(z.string(), z.object({ name: z.string().min(1), side: z.string().min(1), parent: z.string().optional(), units: z.array(z.string()).default([]) }))
    .default({}),
  /**
   * 指揮区分(ユーザー判断:オンライン対戦で1つの陣営を何人かで分けて受け持つ。2対2・4人で AI と戦う)。
   * 上級部隊 formations(その隷下すべて)か部隊 units で、陣営の部隊を分ける。どれにも入らない部隊は、その陣営の最初の指揮区分。
   * 書かなければ陣営まるごと1つ(ID は陣営の ID)。支援ポイントと司令部コマンドは陣営で共有する
   */
  commands: z
    .array(z.object({ id: z.string().min(1), side: z.string().min(1), name: z.string().min(1), formations: z.array(z.string()).default([]), units: z.array(z.string()).default([]) }))
    .default([]),
  /** 指揮官(部隊の指揮官・上級部隊の指揮官)。特性はルールパックの commanders.traits */
  commanders: z.array(CommanderSchema).default([]),
  /** 指揮官を書かなかった部隊・上級部隊に、架空の指揮官を自動で付ける(左右対称の試験シナリオなどでは false) */
  autoCommanders: z.boolean().default(true),
  /**
   * 架空の指揮官を決める鍵(戦役の戦闘:戦役の ID)。書けば名前・特性はこの鍵と部隊・上級部隊の ID だけで決まり、
   * 戦闘ごとに引き直さない(戦役を通して同じ人)。省略はシナリオの ID で決め、戦闘の種で引き直す
   */
  commanderScope: z.string().min(1).optional(),
  presets: z
    .record(
      z.string(),
      z.object({
        name: z.string().min(1),
        description: z.string().optional(),
        /** 使うパック(書けばシナリオの packs を置き換える。国ごとの武器・編制表を重ねるときに使う) */
        packs: z.object({ weapons: z.union([z.string(), z.array(z.string()).min(1)]).optional(), toe: z.union([z.string(), z.array(z.string()).min(1)]).optional() }).optional(),
        /** 部隊ID(初めからいる部隊・増援) → 編制表 */
        units: z.record(z.string(), z.string().min(1)),
      }),
    )
    .default({}),
  /**
   * 装備編成:陣営ごとに、連隊テンプレートへ差し替えてよい部隊(初めからいる部隊と増援のID、"all" はその陣営の全部)と、
   * 点数の上限(差し替えてよい部隊の元の点数の合計 × budgetMultiplier)。書かない陣営は差し替えられない
   */
  customization: z
    .record(z.string(), z.object({ units: z.union([z.literal("all"), z.array(z.string().min(1))]), budgetMultiplier: z.number().positive().default(1) }))
    .default({}),
  depots: z
    .array(
      z.object({
        id: z.string().min(1),
        side: z.string().min(1),
        nodeId: z.string().min(1),
        ammoT: z.number().min(0),
        fuelT: z.number().min(0),
        /** 1日に入ってくる量(トン)。省略は0 */
        ammoPerDayT: z.number().min(0).optional(),
        fuelPerDayT: z.number().min(0).optional(),
        /** 工兵資材(地雷・鉄条網。トン)と1日に入ってくる量。省略は0 */
        engineerT: z.number().min(0).optional(),
        engineerPerDayT: z.number().min(0).optional(),
      }),
    )
    .default([]),
});

export type ScenarioFile = z.infer<typeof ScenarioFileSchema>;

/** 読み込み済みのパック(IDごと) */
export interface PackSet {
  rules: Record<string, RulePack>;
  branches: Record<string, BranchPack>;
  weapons: Record<string, WeaponPack>;
  toes: Record<string, ToePack>;
}

export interface LoadedScenario {
  def: ScenarioFile;
  ctx: SimContext;
  units: Unit[];
  depots: Depot[];
  /** シナリオと使うパックの中身から計算したハッシュ(オンライン対戦で構成を照合する) */
  hash: string;
  /** シードを決めて開始状態を作る */
  start(seed: number): GameState;
}

/**
 * シナリオファイルを検証し、実行用の文脈と開始状態を作る。ファイルは読まない(純粋な関数)。
 * 壊れていれば、形式の誤りと参照切れを「どこが・なぜ」の形でまとめて返す。
 */
/** パックを1つ、または並べたものを前から重ねる(1つならそのまま返す) */
function mergePacks<P, T>(
  ids: string | string[],
  all: Record<string, P>,
  entries: (p: P) => Record<string, T>,
  make: (id: string, entries: Record<string, T>) => P,
  path: string,
  label: string,
  errors: string[],
): P | undefined {
  const list = typeof ids === "string" ? [ids] : ids;
  const found = list.map((id) => all[id]);
  list.forEach((id, i) => {
    if (!found[i]) errors.push(`${path}: ${label} "${id}" がありません`);
  });
  if (found.some((p) => !p)) return undefined;
  if (found.length === 1) return found[0];
  return make(list.join("+"), Object.assign({}, ...found.map((p) => entries(p!))));
}

export function buildScenario(input: unknown, packs: PackSet): ParseResult<LoadedScenario> {
  const parsed = parseWith(ScenarioFileSchema, input);
  if (!parsed.ok) return parsed;
  const def = parsed.value;
  const errors: string[] = [];

  const rules = packs.rules[def.packs.rules];
  const branches = packs.branches[def.packs.branches];
  const weapons = mergePacks(def.packs.weapons, packs.weapons, (p) => p.weapons, (id, weapons) => ({ id, weapons }), "packs.weapons", "武器パック", errors);
  const merged = mergePacks(def.packs.toe, packs.toes, (p) => p.toes, (id, toes) => ({ id, toes }), "packs.toe", "編制パック", errors);
  // 航空機の兵装の積み替え:兵装ごとの編制表「ID@兵装」を足す(loadouts.ts)
  const toes = merged && expandLoadouts(merged);
  if (!rules) errors.push(`packs.rules: ルールパック "${def.packs.rules}" がありません`);
  if (!branches) errors.push(`packs.branches: 兵科パック "${def.packs.branches}" がありません`);
  if (!rules || !branches || !weapons || !toes) return { ok: false, errors };

  // 艦載の水上偵察機:編制表の ship.floatplanes がある艦に、その艦を母艦にした索敵機の航空隊を載せる
  const written = new Set([...def.units, ...def.rules.reinforcements].map((u) => u.id));
  for (const u of [...def.units]) {
    const fp = toes.toes[u.toe]?.ship?.floatplanes;
    const id = `${u.id}~fp`;
    if (!fp || written.has(id)) continue;
    if (!toes.toes[fp.toe]?.air) {
      errors.push(`units.${u.id}: 艦載の水上偵察機の編制表 "${fp.toe}" が航空隊の編制表にありません`);
      continue;
    }
    const { side, x, y, facing, training } = u;
    def.units.push({ id, side, toe: fp.toe, x, y, facing, ...(training ? { training } : {}), ...(u.name ? { name: `${u.name}の水偵` } : {}), air: { baseId: u.id } } as (typeof def.units)[number]);
  }

  const terrain = new TerrainMap(def.map);
  const ctx: SimContext = {
    rules,
    branches,
    weapons,
    toes,
    terrain,
    roads: new RoadNetwork(def.roads),
    scenario: def.rules,
    turnSeconds: def.time.turnSeconds,
    stepSeconds: def.time.stepSeconds,
    visibilityMultiplier: def.visibilityMultiplier,
    ...(def.time.startDate ? { year: Number(def.time.startDate.slice(0, 4)) } : {}),
    ...(def.fogDensity !== undefined ? { fogDensity: def.fogDensity } : {}),
    formations: def.formations,
  };
  // 指揮官:シナリオに書いた人と、書かなかった部隊・上級部隊の架空の人
  // 架空の人は戦闘の種で付け直す(状態の commanderSeed。seededCommanders)。ここでは種なしの既定(作戦命令の画面など)
  const autoInput = {
    scenarioId: def.commanderScope ?? def.id,
    ...(def.commanderScope ? { stable: true } : {}),
    sides: def.sides,
    units: [...def.units, ...def.rules.reinforcements, ...def.rules.airborne].filter((u) => toes.toes[u.toe]),
    formations: def.formations,
    existing: def.commanders,
  };
  const commanders = [...def.commanders, ...(def.autoCommanders ? autoCommanders(autoInput, ctx) : [])];
  if (commanders.length) ctx.commanders = commanders;
  if (def.autoCommanders && !def.commanderScope) ctx.autoCommanderSource = { written: def.commanders, input: autoInput };

  // 陣営
  const sides = new Set(def.sides.map((s) => s.id));
  if (sides.size !== def.sides.length) errors.push("sides: 陣営のIDが重複しています");
  const checkSide = (path: string, side: string | null) => {
    if (side !== null && !sides.has(side)) errors.push(`${path}: 陣営 "${side}" が sides にありません`);
  };
  def.rules.objectives.forEach((o, i) => checkSide(`rules.objectives.${i}.initialHolder`, o.initialHolder));
  for (const side of Object.keys(def.rules.victory)) checkSide(`rules.victory.${side}`, side);
  // 護送・撃破の条件の部隊が、初めからいる部隊か増援にあるか
  const unitIds = new Set([...def.units.map((u) => u.id), ...def.rules.reinforcements.map((r) => r.id)]);
  for (const [side, v] of Object.entries(def.rules.victory)) {
    for (const c of [...v.conditions, ...(v.secretPool?.options ?? [])]) {
      if ((c.type === "unitReach" || c.type === "unitLoss") && !unitIds.has(c.unit)) errors.push(`rules.victory.${side}: 条件 "${c.id}" の部隊 "${c.unit}" がありません`);
    }
  }
  for (const side of Object.keys(def.rules.commandPoints)) checkSide(`rules.commandPoints.${side}`, side);
  for (const side of Object.keys(def.rules.supportPointsStart ?? {})) checkSide(`rules.supportPointsStart.${side}`, side);
  for (const side of Object.keys(def.rules.air)) checkSide(`rules.air.${side}`, side);
  // 海戦のターンの長さ(ルールパックの naval.turnSeconds。艦のいるシナリオだけ)
  const navalTurn = rules?.naval?.turnSeconds;
  const hasShips = [...def.units, ...def.rules.reinforcements].some((u) => !!toes.toes[u.toe]?.naval);
  if (navalTurn !== undefined && hasShips && def.time.turnSeconds !== navalTurn) {
    errors.push(`time.turnSeconds: 艦のいるシナリオの1ターンは ${navalTurn} 秒(${navalTurn / 60}分)です(今は ${def.time.turnSeconds} 秒)`);
  }
  // 陸のターンの長さ(ルールパックの time。ナポレオン戦争は15分。艦のいないシナリオだけ)
  const landTime = rules?.time;
  if (landTime && !hasShips && (def.time.turnSeconds !== landTime.turnSeconds || def.time.stepSeconds !== landTime.stepSeconds)) {
    errors.push(
      `time: このルールパックの陸の1ターンは ${landTime.turnSeconds} 秒(${landTime.turnSeconds / 60}分)・小ステップ ${landTime.stepSeconds} 秒です(今は ${def.time.turnSeconds} 秒・${def.time.stepSeconds} 秒)`,
    );
  }
    // 航空司令部:陣営・基地・飛行隊の機種(編制表の air の役割がルールパックの airOps にあること)
  def.rules.airForces.forEach((f, i) => {
    checkSide(`rules.airForces.${i}.side`, f.side);
    if (!rules.airOps) errors.push(`rules.airForces.${i}: ルールパックに airOps がありません`);
    const bases = new Set(f.bases.map((b) => b.id));
    f.bases.forEach((b, j) => {
      for (const w of [b.weather?.initial, ...(b.weather?.allowed ?? []), ...(b.weather?.schedule ?? []).flatMap((e) => [e.weather, ...(e.allowed ?? [])])]) {
        if (w !== undefined && !(w in rules.weather.types)) errors.push(`rules.airForces.${i}.bases.${j}: 天候 "${w}" がルールパックにありません`);
      }
    });
    f.squadrons.forEach((sq, j) => {
      const t = toes.toes[sq.toe];
      if (!t?.air) errors.push(`rules.airForces.${i}.squadrons.${j}: 機種 "${sq.toe}" が編制パックにないか、air がありません`);
      else if (rules.airOps && !rules.airOps.roles[t.air.role]) errors.push(`rules.airForces.${i}.squadrons.${j}: 役割 "${t.air.role}" がルールパックの airOps.roles にありません`);
      if (!bases.has(sq.base)) errors.push(`rules.airForces.${i}.squadrons.${j}: 基地 "${sq.base}" がありません`);
    });
  });
  def.rules.reinforcements.forEach((r, i) => checkSide(`rules.reinforcements.${i}.side`, r.side));
  def.rules.airborne.forEach((r, i) => checkSide(`rules.airborne.${i}.side`, r.side));
  def.rules.noSurrender.forEach((side, i) => checkSide(`rules.noSurrender.${i}`, side));
  def.rules.seaLifeline.forEach((side, i) => checkSide(`rules.seaLifeline.${i}`, side));
  def.rules.airObservers.forEach((side, i) => checkSide(`rules.airObservers.${i}`, side));
  Object.keys(def.rules.preRegistered).forEach((side) => checkSide(`rules.preRegistered.${side}`, side));
  def.depots.forEach((d, i) => checkSide(`depots.${i}.side`, d.side));
  if (def.historicalOutcome?.winner) checkSide("historicalOutcome.winner", def.historicalOutcome.winner);
  for (const side of Object.keys(def.historicalOutcome?.losses ?? {})) checkSide("historicalOutcome.losses", side);
  // 上級部隊:陣営・上の上級部隊・隷下の部隊の参照
  {
    const unitSide = new Map([...def.units.map((u) => [u.id, u.side] as const), ...def.rules.reinforcements.map((r) => [r.id, r.side] as const), ...def.rules.airborne.map((r) => [r.id, r.side] as const)]);
    for (const [id, f] of Object.entries(def.formations)) {
      checkSide(`formations.${id}.side`, f.side);
      if (f.parent !== undefined && def.formations[f.parent]?.side !== f.side) errors.push(`formations.${id}.parent: 同じ陣営の上級部隊 "${f.parent}" がありません`);
      for (const u of f.units) if (unitSide.get(u) !== f.side) errors.push(`formations.${id}.units: 同じ陣営の部隊 "${u}" がありません`);
    }
  }

  // 指揮区分:陣営・上級部隊・部隊の参照
  {
    const unitSide = new Map([...def.units.map((u) => [u.id, u.side] as const), ...def.rules.reinforcements.map((r) => [r.id, r.side] as const), ...def.rules.airborne.map((r) => [r.id, r.side] as const)]);
    const ids = new Set<string>();
    def.commands.forEach((c, i) => {
      const path = `commands.${i}(${c.id})`;
      if (ids.has(c.id)) errors.push(`${path}: IDが重複しています`);
      ids.add(c.id);
      checkSide(`${path}.side`, c.side);
      for (const f of c.formations) if (def.formations[f]?.side !== c.side) errors.push(`${path}.formations: 同じ陣営の上級部隊 "${f}" がありません`);
      for (const u of c.units) if (unitSide.get(u) !== c.side) errors.push(`${path}.units: 同じ陣営の部隊 "${u}" がありません`);
    });
  }

  // 部隊:編制表・陣営・姿勢・位置(マップの中で、その部隊が入れる地形)
  const units: Unit[] = [];
  const ids = new Set<string>();
  def.units.forEach((p, i) => {
    const path = `units.${i}(${p.id})`;
    if (ids.has(p.id)) errors.push(`${path}: IDが重複しています`);
    ids.add(p.id);
    checkSide(`${path}.side`, p.side);
    const toe = toes.toes[p.toe];
    if (!toe) {
      errors.push(`${path}.toe: 編制表 "${p.toe}" がありません`);
      return;
    }
    if (p.stance !== undefined && !(p.stance in rules.stances)) errors.push(`${path}.stance: 姿勢 "${p.stance}" がありません`);
    // 地図の外の飛行場:地図の真ん中から方位と距離の所
    const field = p.air?.airfield;
    const fieldPos = field
      ? {
          x: Math.round(terrain.widthM / 2 + Math.sin((field.bearingDeg * Math.PI) / 180) * field.distanceM),
          y: Math.round(terrain.heightM / 2 + Math.cos((field.bearingDeg * Math.PI) / 180) * field.distanceM),
        }
      : undefined;
    if (field && (p.air!.baseId !== undefined || p.air!.basePos)) errors.push(`${path}.air: 基地は baseId・basePos・airfield のどれか1つにしてください`);
    const pos = fieldPos ?? (p.x !== undefined && p.y !== undefined ? { x: p.x, y: p.y } : undefined);
    if (!pos) {
      errors.push(`${path}: 位置(x・y)を書いてください`);
      return;
    }
    if (!fieldPos && (pos.x < 0 || pos.y < 0 || pos.x > terrain.widthM || pos.y > terrain.heightM)) {
      errors.push(`${path}: 位置 (${pos.x}, ${pos.y}) がマップの外です`);
      return;
    }
    const u = createUnit({
      id: p.id,
      side: p.side,
      branch: p.branch ?? toe.branch,
      toe: p.toe,
      pos,
      facing: p.facing,
      stance: p.stance ?? rules.defaultStance,
      // 艦艇の戦隊はいつも撃てる隊形(縦隊・展開がない)
      ...(p.formation !== undefined ? { formation: p.formation } : toe.naval ? { formation: "deployed" as const } : {}),
      ...(p.entrenchment !== undefined ? { entrenchment: p.entrenchment } : {}),
      ...(p.ammo !== undefined ? { ammo: p.ammo } : {}),
      ...(p.indirectAmmo !== undefined ? { indirectAmmo: p.indirectAmmo } : {}),
      ...(p.fuel !== undefined ? { fuel: p.fuel } : {}),
      ...(p.fatigue !== undefined ? { fatigue: p.fatigue } : {}),
      ...(p.strength !== undefined ? { strength: p.strength } : {}),
      ...(p.training !== undefined ? { training: p.training } : {}),
      ...(p.morale !== undefined ? { morale: p.morale } : {}),
      ...(p.navalFormation !== undefined ? { navalFormation: p.navalFormation } : {}),
      ...(p.heLoaded && rules.naval?.gunnery ? { heLoaded: rules.naval.gunnery.ammo.switchMinutes } : {}),
      ...(p.patrol && toe.ship ? { patrol: p.patrol } : {}),
      ...(p.torpedoReloads !== undefined && toe.ship ? { torpedoLoad: { salvosLeft: 1 + p.torpedoReloads, readyAt: 0 } } : {}),
      ...(p.unready && rules.naval?.battleStations && toe.ship ? { unready: { alarmed: false, minutes: rules.naval.battleStations.minutes / trainingOf(p.training !== undefined ? { training: p.training } : {}, rules).firepowerMultiplier } } : {}),
      ...(p.air
        ? { air: { ...(p.air.baseId !== undefined ? { baseId: p.air.baseId } : {}), ...(p.air.basePos ? { basePos: p.air.basePos } : {}), ...(field && fieldPos ? { basePos: fieldPos, airfield: { ...field } } : {}) } }
        : {}),
    });
    if (toe.ship?.type === "submarine") u.sub = initialSubState(p.subDepth);
    else if (p.subDepth !== undefined) errors.push(`${path}.subDepth: 潜水艦でない部隊に深さは書けません`);
    if (p.maxSpeedKnots !== undefined) {
      if (toe.ship) u.maxSpeedMps = (p.maxSpeedKnots * 1852) / 3600;
      else errors.push(`${path}.maxSpeedKnots: 艦だけに書けます`);
    }
    if (p.navalFormation !== undefined && (!toe.naval || !rules.naval || !(p.navalFormation in rules.naval.formations))) errors.push(`${path}.navalFormation: 陣形 "${p.navalFormation}" は使えません(艦艇の戦隊で、ルールパックの naval.formations にあるもの)`);
    if (!!p.air !== !!toe.air) errors.push(toe.air ? `${path}.air: 航空隊には基地(baseId か basePos)が要ります` : `${path}.air: 航空隊でない部隊に基地は書けません`);
    if (p.air && p.air.baseId === undefined && !p.air.basePos && !field) errors.push(`${path}.air: 基地(baseId・basePos・airfield)を書いてください`);
    if (p.air?.baseId !== undefined) {
      const base = def.units.find((x) => x.id === p.air!.baseId);
      // 母艦は空母か、この水偵を載せる戦艦・巡洋艦(編制表の ship.floatplanes)。陸の飛行場(編制表の airbase。BVR3)も基地にできる
      const ok = !!base && base.side === p.side && (!!toes.toes[base.toe]?.carrier || !!toes.toes[base.toe]?.airbase || toes.toes[base.toe]?.ship?.floatplanes?.toe === p.toe);
      if (!ok) errors.push(`${path}.air.baseId: 母艦 "${p.air.baseId}" が見つかりません(同じ陣営の、空母の戦隊か、この水偵を載せる艦、陸の飛行場)`);
    }
    if (toe.air && !rules.airGroups) errors.push(`${path}: このルールパックには航空隊の決まり(airGroups)がありません`);
    const terrainId = fieldPos ? "" : terrain.terrainAt(u.pos);
    if (terrainId in rules.terrain && terrainSpeed(terrainId, mobilityOf(u, ctx), ctx) <= 0) {
      errors.push(`${path}: 位置 (${pos.x}, ${pos.y}) は入れない地形(${rules.terrain[terrainId]!.name})です`);
    }
    units.push(u);
  });

  // 指揮官:部隊・上級部隊・特性の参照
  const commanderIds = new Set<string>();
  const allUnitIds = new Set([...def.units.map((u) => u.id), ...def.rules.reinforcements.map((r) => r.id), ...def.rules.airborne.map((a) => a.id)]);
  def.commanders.forEach((c, i) => {
    const path = `commanders.${i}(${c.id})`;
    if (commanderIds.has(c.id)) errors.push(`${path}: ID が重なっています`);
    commanderIds.add(c.id);
    checkSide(`${path}.side`, c.side);
    if (c.unitId !== undefined && !allUnitIds.has(c.unitId)) errors.push(`${path}.unitId: 部隊 "${c.unitId}" がありません`);
    if (c.formationId !== undefined && !def.formations[c.formationId]) errors.push(`${path}.formationId: 上級部隊 "${c.formationId}" がありません`);
    for (const t of c.traits) if (!rules.commanders?.traits[t]) errors.push(`${path}.traits: 特性 "${t}" がルールパックにありません`);
  });
  def.rules.withdrawBy.forEach((w, i) => checkSide(`rules.withdrawBy.${i}.side`, w.side));
  def.rules.shadowed.forEach((k, i) => {
    checkSide(`rules.shadowed.${i}.side`, k.side);
    if (!def.units.some((x) => x.id === k.unitId)) errors.push(`rules.shadowed.${i}.unitId: 部隊 "${k.unitId}" がありません`);
  });
  def.rules.knownAtStart.forEach((k, i) => {
    checkSide(`rules.knownAtStart.${i}.side`, k.side);
    if (!def.units.some((x) => x.id === k.unitId)) errors.push(`rules.knownAtStart.${i}.unitId: 部隊 "${k.unitId}" がありません`);
  });
  const depots: Depot[] = def.depots.map(({ ammoPerDayT, fuelPerDayT, engineerT, engineerPerDayT, ...d }) => ({
    ...d,
    ...(engineerT !== undefined ? { engineerT } : {}),
    ...(engineerPerDayT !== undefined ? { engineerPerDayT } : {}),
    ...(ammoPerDayT !== undefined ? { ammoPerDayT } : {}),
    ...(fuelPerDayT !== undefined ? { fuelPerDayT } : {}),
  }));
  if (errors.length === 0) {
    errors.push(...validatePacks(ctx), ...validateContext(ctx, units, depots));
  }
  // 編成の選択も、それで読み込めるか確かめる(部隊のIDと編制表の参照)
  if (errors.length === 0) {
    for (const id of Object.keys(def.presets)) {
      const p = presetScenario(def, id);
      const r = p.ok ? buildScenario({ ...p.value, presets: {} }, packs) : p;
      if (!r.ok) errors.push(...r.errors.map((e) => `presets.${id}: ${e}`));
    }
  }
  if (errors.length > 0) return { ok: false, errors: [...new Set(errors)] };

  const hash = contentHash({ scenario: def, rules, branches, weapons, toes });
  return {
    ok: true,
    value: { def, ctx, units, depots, hash, start: (seed: number) => startScenario(units, seed, ctx, depots) },
  };
}

/** 編成の選択を当てたシナリオ(部隊の編制表とパックを置き換える)。ない選択・ない部隊なら誤り */
export function presetScenario(def: ScenarioFile, presetId: string): ParseResult<ScenarioFile> {
  const p = def.presets[presetId];
  if (!p) return { ok: false, errors: [`編成の選択 "${presetId}" がありません`] };
  const ids = new Set([...def.units.map((u) => u.id), ...def.rules.reinforcements.map((r) => r.id), ...def.rules.airborne.map((r) => r.id)]);
  const missing = Object.keys(p.units).filter((id) => !ids.has(id));
  if (missing.length > 0) return { ok: false, errors: missing.map((id) => `units.${id}: この部隊はシナリオにいません`) };
  return {
    ok: true,
    value: {
      ...def,
      // 選んだ後のシナリオは、もう選べない(選択はシナリオの元の編成に対して書かれている)
      presets: {},
      packs: { ...def.packs, ...(p.packs?.weapons ? { weapons: p.packs.weapons } : {}), ...(p.packs?.toe ? { toe: p.packs.toe } : {}) },
      units: def.units.map((u) => (p.units[u.id] ? { ...u, toe: p.units[u.id]! } : u)),
      rules: {
        ...def.rules,
        reinforcements: def.rules.reinforcements.map((r) => (p.units[r.id] ? { ...r, toe: p.units[r.id]! } : r)),
        airborne: def.rules.airborne.map((r) => (p.units[r.id] ? { ...r, toe: p.units[r.id]! } : r)),
      },
    },
  };
}

/**
 * 内容のハッシュ(キーの順序に依存しない)。FNV-1a を2系統回して64bit相当の16進文字列にする。
 * 改ざん防止ではなく、構成が同じかどうかの照合用。
 */
export function contentHash(value: unknown): string {
  const text = canonicalJson(value);
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193 ^ 0x5bd1e995;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193);
    h2 = Math.imul(h2 ^ c, 0x5bd1e995) ^ (h2 >>> 15);
  }
  return (h1 >>> 0).toString(16).padStart(8, "0") + (h2 >>> 0).toString(16).padStart(8, "0");
}

function canonicalJson(v: unknown): string {
  if (v === null || typeof v !== "object") return JSON.stringify(v) ?? "null";
  if (Array.isArray(v)) return `[${v.map(canonicalJson).join(",")}]`;
  const entries = Object.entries(v as Record<string, unknown>)
    .filter(([, x]) => x !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, x]) => `${JSON.stringify(k)}:${canonicalJson(x)}`).join(",")}}`;
}
