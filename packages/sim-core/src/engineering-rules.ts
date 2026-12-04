import { z } from "zod";

/** 工兵のルールパックの決まりとシナリオの障害物の形(engineering.ts。循環の読み込みを避けて zod だけ) */

export const MINE_TYPES = ["at", "ap", "mixed"] as const;
export type MineType = (typeof MINE_TYPES)[number];
export const OBSTACLE_KINDS = ["minefield", "wire", "ditch"] as const;
export type ObstacleKind = (typeof OBSTACLE_KINDS)[number];
export const DENSITIES = ["light", "standard", "dense"] as const;
export type Density = (typeof DENSITIES)[number];

/** 工兵の作業の種類(常設の工兵小隊にできる作業を絞るのに使う) */
export const ENGINEER_TASKS = ["minefield", "wire", "ditch", "breach", "bridge", "demolish", "repair"] as const;
export type EngineerTask = (typeof ENGINEER_TASKS)[number];

export const WorkSpecSchema = z.object({
  /** 100m(標準の密度)を作るのにかかる人時 */
  manHoursPer100m: z.number().positive(),
  /** 100m(標準の密度)に使う工兵資材(トン) */
  storesPer100mT: z.number().min(0),
});

export const EngineeringRulesSchema = z.object({
  /** 作業の地点(線ならいちばん近い所)から、作業する部隊までの距離の上限(m) */
  workRangeM: z.number().positive(),
  /** 1回の命令で作る障害物の長さの上限と下限(m) */
  maxLengthM: z.number().positive(),
  minLengthM: z.number().positive().default(50),
  /** 工兵1人あたりの工兵資材の携行(トン)。部隊の携行の上限は 工兵の人員 × これ */
  storesPerEngineerT: z.number().min(0),
  /** 撃たれたターンの作業の速さの倍率(砲撃・直接射撃を受けた) */
  underFireMultiplier: z.number().min(0).max(1),
  /** 密度ごとの倍率(地雷の数・人時・資材・踏んだときの損害) */
  densities: z.object({ light: z.number().positive(), standard: z.number().positive(), dense: z.number().positive() }),
  /** 作るもの(キーは "minefield:at"・"minefield:ap"・"minefield:mixed"・"wire"・"ditch") */
  build: z.record(z.string(), WorkSpecSchema),
  /** 啓開(通路を1本開ける):標準の密度で manHours、1本に取りつける人数は maxWorkers まで、通路の幅(半径 laneRadiusM の内は安全に通れる) */
  breach: z.object({ manHours: z.number().positive(), maxWorkers: z.number().int().positive(), laneRadiusM: z.number().positive() }),
  /**
   * 地雷原を突っ切ったときの損害(標準の密度、1回渡るごと)。対戦車地雷は装甲の部分に atLoss、対人地雷は非装甲の部分に apLoss。
   * 制圧・士気の打撃と、足止めの分(その場で止まって地雷を探り、道を探す)
   */
  mines: z.object({
    atLoss: z.number().min(0).max(1),
    apLoss: z.number().min(0).max(1),
    suppression: z.number().min(0).max(1),
    morale: z.number().min(0).max(1),
    haltMinutes: z.number().min(0),
  }),
  /** 鉄条網・対戦車壕を越えるときの足止め(分)。徒歩・車両ごと */
  obstacles: z.record(z.string(), z.object({ footHaltMinutes: z.number().min(0), vehicleHaltMinutes: z.number().min(0) })),
  /** 敵の障害物に気づく距離(m)。工兵の要素のある部隊は engineerDiscoverRangeM */
  discoverRangeM: z.number().min(0),
  engineerDiscoverRangeM: z.number().min(0),
  /**
   * 経路を引くとき、知っている敵の障害物を越える1回を何 m の遠回りとみなすか(種類ごと。minefield・wire・ditch)。
   * これより短い遠回りがあれば避け、なければ越える(啓開した通路の内は0)
   */
  routeAvoidM: z.record(z.string(), z.number().min(0)).default({ minefield: 3000, wire: 600, ditch: 1200 }),
  /**
   * 架橋(浮橋):川・大河を渡す。100m を架けるのにかかる人時、1本の長さの上限(m)、出来た橋の輸送能力(トン/時)、
   * 両端から道路網へつなぐ距離(この内のいちばん近い道路の点と結ぶ)、100m あたりに使う工兵資材(トン。浮舟・踏板そのものは
   * 架橋段列の器材として数えず、錨・索・取り付け道の資材などの使い切る分だけ。進んだ人時の割合で引く。足りなければ進まない)
   */
  /**
   * 常設の工兵小隊(ユーザー判断 2026-12):歩兵連隊などの中の工兵の要素(編制表の要素の engineer。工兵の兵科の部隊と、
   * 工兵の部隊から配属された中隊は除く)は、限られた作業しかできない。できる作業 tasks、1人あたりの作業の速さの倍率
   * workMultiplier、常設の小隊だけの部隊が1回に作れる線の長さの上限 maxLengthM。省略すれば常設の小隊も工兵の部隊と同じ
   */
  organic: z
    .object({
      tasks: z.array(z.enum(ENGINEER_TASKS)),
      workMultiplier: z.number().min(0).max(1),
      maxLengthM: z.number().positive(),
    })
    .optional(),
  /**
   * 工兵の配属(ユーザー判断 2026-12):戦いの前に、工兵の兵科の部隊(工兵大隊)の中隊を toBranches の部隊へ付ける。
   * 装備編成のない作戦でも選べる。1つの部隊に maxPerHost 個中隊まで
   */
  attachment: z.object({ toBranches: z.array(z.string()).min(1), maxPerHost: z.number().int().positive() }).optional(),
  bridging: z
    .object({
      manHoursPer100m: z.number().positive(),
      maxLengthM: z.number().positive(),
      capacityTPerHour: z.number().positive(),
      connectM: z.number().min(0),
      storesPer100mT: z.number().min(0).default(0),
    })
    .optional(),
});
export type EngineeringRules = z.infer<typeof EngineeringRulesSchema>;

/** シナリオに前もって書く障害物(できあがったもの) */
export const ScenarioObstacleSchema = z.object({
  id: z.string().min(1),
  side: z.string().min(1),
  kind: z.enum(OBSTACLE_KINDS),
  mines: z.enum(MINE_TYPES).optional(),
  density: z.enum(DENSITIES).default("standard"),
  from: z.object({ x: z.number(), y: z.number() }),
  to: z.object({ x: z.number(), y: z.number() }),
  /** 始めから敵に知られている(省略は知られていない) */
  known: z.boolean().default(false),
});
export type ScenarioObstacle = z.infer<typeof ScenarioObstacleSchema>;

export type WorkSpec = z.infer<typeof WorkSpecSchema>;
