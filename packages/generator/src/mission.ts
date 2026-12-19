import { Rng, supportActionsPerTurn, supportIncome, toeCost, type AirForce, type PackSet, type SupportSource, type Toe, type ToePack, type WeaponPack } from "@brigade/sim-core";
import { z } from "zod";
import type { Biome } from "./biome.js";
import { generateMap, type GeneratedMap, type Role, type TerrainFeature } from "./map.js";

/**
 * 自動生成の任務:地図・兵力・配置・目標・勝利条件(秘密の副目標も)を、シナリオファイルの形で作る。
 * シナリオの ID に生成の設定とシードを書くので、ID から同じシナリオを作り直せる(記録・続きから・オンライン対戦)
 */

const RosterSchema = z.array(z.object({ toe: z.string().min(1), min: z.number().int().min(0), max: z.number().int().min(0), weight: z.number().positive() }));
export const GeneratorDataSchema = z.object({
  id: z.string(),
  notes: z.string().optional(),
  /**
   * 前もって標定した地点(弾着観測のあるルールパックだけ):攻守のはっきりした戦闘(攻撃と防御・突破)の守る側は、
   * 陣地の部隊の正面の前 aheadM(m)の地点と、自陣営の目標を前もって測ってある(docs/research/observed-fire.md)
   */
  preRegister: z.object({ aheadM: z.array(z.number().positive()) }).optional(),
  rules: z.string(),
  branches: z.string(),
  /** 地域を選んで作るときの地域(地形の傾向と編成を決める。ユーザー判断 2026-12) */
  regions: z.array(z.object({ id: z.string(), name: z.string(), description: z.string().optional(), biome: z.string(), era: z.string() })).optional(),
  /**
   * 自動生成の戦場の航空司令部(両陣営に同じ数。ユーザー判断 2026-12)。機数は中の地図の数で、地図の広さで 0.5〜2 倍。
   * packs:機種の編制表・武器のパック(編成のパックの後ろに足す)
   */
  airForces: z
    .object({
      packs: z.array(z.string()),
      distanceM: z.number().positive(),
      allotment: z.object({ min: z.number().min(0).max(1), max: z.number().min(0).max(1) }).optional(),
      squadrons: z.array(z.object({ name: z.string(), toe: z.string(), aircraft: z.number().int().positive() })).min(1),
    })
    .optional(),
  eras: z.record(
    z.string(),
    z.object({
      name: z.string(),
      weapons: z.union([z.string(), z.array(z.string()).min(1)]),
      toe: z.union([z.string(), z.array(z.string()).min(1)]),
      /**
       * 町の名前(架空。その時代・地域らしい響きのもの)。書けば地形の傾向の名前の代わりに使う
       * (オリンピック作戦の九州の戦場が「西欧の農村」の傾向で作られ、フランス風の名前になっていた)
       */
      townNames: z.array(z.string().min(1)).optional(),
      /**
       * この編成の戦闘に使うルールパック・兵科のパック(省略は生成器の rules・branches)。時代の違う戦い(ナポレオン戦争・百年戦争)は別のルールパックを使う
       */
      rules: z.string().optional(),
      branches: z.string().optional(),
      /** false:航空司令部を入れない(機種の合わない時代) */
      air: z.boolean().optional(),
      /** 引いてよい偶然の条件のカード(省略はすべて。航空支援などのない時代は絞る) */
      cards: z.array(z.string()).optional(),
      /** convoy:輸送の護衛で送り届ける部隊の編制表 */
      sides: z.tuple([
        z.object({ id: z.string(), name: z.string(), roster: RosterSchema, convoy: z.string().optional() }),
        z.object({ id: z.string(), name: z.string(), roster: RosterSchema, convoy: z.string().optional() }),
      ]),
    }),
  ),
  missions: z.record(
    z.string(),
    z.object({
      name: z.string(),
      description: z.string(),
      turns: z.number().int().positive(),
      /** 攻める側の兵力(点数)÷ 守る側の兵力。遭遇戦は1 */
      forceRatio: z.number().positive(),
      /** 目標の数 */
      objectives: z.number().int().min(1),
      /** 攻める側の急ぎ度(勝利条件の urgency。AI が遮二無二の突撃をかけ始める時期) */
      attackerUrgency: z.number().min(0).max(1).default(0.5),
      /** 輸送の護衛:待ち伏せる側が始める位置(護送する側の端からの、軸の長さに対する割合)。省略は相手の配置帯 */
      ambushAt: z.number().min(0).max(1).optional(),
      /** 輸送の護衛:待ち伏せる側の機動部隊のうち、道筋のそばに伏せて始める割合と、そのときの姿勢(ルールパックの姿勢) */
      ambushShare: z.number().min(0).max(1).default(0),
      ambushStance: z.string().optional(),
      /**
       * 攻撃と防御:守る側の目標を置く帯(攻める側の端からの、軸の長さに対する割合)。攻める側の始めの位置からの間合いを決める
       * (ユーザー判断で、接するまでに余裕を持たせるため奥へ下げた)
       */
      defenseBand: z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)]).default([0.45, 0.85]),
      /** 突破:守る側の阻止線の位置(攻める側の端からの割合) */
      blockAt: z.number().min(0).max(1).default(0.5),
      /** 突破:出口にたどり着いた総戦力の割合(限定的・決定的勝利の下限、食い止める側の上限) */
      exitShare: z.object({ limited: z.number(), decisive: z.number(), deny: z.number() }).optional(),
    }),
  ),
  depot: z.object({ ammoT: z.number().min(0), fuelT: z.number().min(0) }),
  /** 偶然の条件のカードを1戦に何枚引くか [最小, 最大] */
  cardsPerGame: z.tuple([z.number().int().min(0), z.number().int().min(0)]).default([0, 0]),
  /**
   * 偶然の条件のカード。effect の種類:darkStart(最初の turns ターンが暗い)・weather(始めの天候)・ground(地面の積雪・ぬかるみ)・
   * air(片方の陣営だけに航空戦力)・entrench(守る側の陣地の段)・ammo(片方の陣営の携行弾薬)・delay(片方の陣営の部隊の一部が遅れて着く)。
   * 片方の陣営にかかるカードは、陣営を引いて決める。compensate なら、不利になる側に部隊を1つ足す(favor:得をするのは引いた陣営か、もう片方か)。
   * group が同じカードは1戦に1枚まで(天候どうしなど)
   */
  cards: z
    .record(
      z.string(),
      z.object({
        name: z.string(),
        description: z.string(),
        weight: z.number().positive().default(1),
        missions: z.array(z.string()).optional(),
        group: z.string().optional(),
        compensate: z.boolean().default(false),
        favor: z.enum(["chosen", "other"]).default("chosen"),
        effect: z.discriminatedUnion("type", [
          z.object({ type: z.literal("darkStart"), turns: z.number().int().positive() }),
          z.object({ type: z.literal("weather"), initial: z.string(), order: z.array(z.string()).optional() }),
          z.object({ type: z.literal("ground"), mud: z.number().min(0).max(1).default(0), snow: z.number().min(0).max(1).default(0), weather: z.string().optional(), order: z.array(z.string()).optional() }),
          z.object({ type: z.literal("air"), strikeGroups: z.number().min(0), fighterGroups: z.number().min(0), weapon: z.string(), count: z.number().int().positive() }),
          z.object({
            type: z.literal("entrench"),
            level: z.number().int().min(0).max(5),
            /** 築城の地形(ルールパックの地形の名前。塹壕線 trench・坑道陣地 cave)を、守る側の部隊の位置に敵の方へ横一列に敷く。幅は片側 halfWidthM */
            works: z.object({ terrain: z.string(), halfWidthM: z.number().positive() }).optional(),
            /** 築城の地形に乗らなかった部隊(町・川の中など)の陣地の段 */
            fallbackLevel: z.number().int().min(0).max(5).optional(),
          }),
          z.object({ type: z.literal("ammo"), level: z.number().min(0).max(1) }),
          z.object({ type: z.literal("delay"), count: z.number().int().positive(), turn: z.number().int().min(2) }),
          z.object({
            type: z.literal("mines"),
            /** 守る側の陣地の部隊の前(敵の方へ aheadM)に、横に lengthM の地雷原を敷く。前に出ている部隊から maxFields まで */
            aheadM: z.number().positive(),
            lengthM: z.number().positive(),
            mines: z.enum(["at", "ap", "mixed"]),
            density: z.enum(["light", "standard", "dense"]),
            maxFields: z.number().int().positive(),
          }),
        ]),
      }),
    )
    .default({}),
  startHour: z.number().min(0).lt(24),
  /** 配置帯の奥行き(地図の軸の長さに対する割合) */
  zoneDepth: z.number().positive().max(0.4),
  /** 遭遇戦の目標までの所要時間の差の許容(割合)。これを超える町は目標にしない */
  fairness: z.number().positive(),
});
export type GeneratorData = z.infer<typeof GeneratorDataSchema>;

export type MapSize = "s" | "m" | "l" | "xl";
/**
 * 地図の大きさ。days:戦いの日数(2なら1日目の昼・夜・2日目の昼。夜は夜間フェイズの1ターンにまとめる)。
 * forceScale:名簿から兵力を引く回数(広い地図に見合う兵力にする)
 */
export const MAP_SIZES: Record<MapSize, { name: string; widthM: number; heightM: number; days: 1 | 2; forceScale: number }> = {
  s: { name: "小", widthM: 10000, heightM: 8000, days: 1, forceScale: 1 },
  m: { name: "中", widthM: 14000, heightM: 10000, days: 1, forceScale: 1 },
  l: { name: "大", widthM: 20000, heightM: 15000, days: 1, forceScale: 1 },
  xl: { name: "特大(2日・夜を挟む)", widthM: 28000, heightM: 20000, days: 2, forceScale: 2 },
};
/** 2日の戦いの、1日の昼のターン数(夜明けから日暮れまで。残りの時間は夜間フェイズ1ターン) */
const DAY_TURNS = 14;

export interface ScenarioSpec {
  mission: string;
  biome: string;
  size: MapSize;
  era: string;
  seed: number;
}

const ID_PREFIX = "gen";
/** 生成の設定を書いたシナリオの ID(gen:任務:地形の傾向:大きさ:編成:シード) */
export function specId(s: ScenarioSpec): string {
  return [ID_PREFIX, s.mission, s.biome, s.size, s.era, s.seed].join(":");
}
export function parseSpecId(id: string): ScenarioSpec | null {
  const p = id.split(":");
  if (p.length !== 6 || p[0] !== ID_PREFIX) return null;
  const seed = Number(p[5]);
  if (!(p[3]! in MAP_SIZES) || !Number.isInteger(seed)) return null;
  return { mission: p[1]!, biome: p[2]!, size: p[3] as MapSize, era: p[4]!, seed };
}

/** 生成の結果:シナリオファイル(buildScenario で読む)と、公平さの見積もり */
export interface GeneratedScenario {
  file: Record<string, unknown>;
  map: GeneratedMap;
  /** 引いた偶然の条件のカード(陣営は、片方の陣営にかかるカードのとき引いた陣営) */
  cards: { id: string; name: string; side: string }[];
  /** 目標ごとの、両軍の配置帯からの所要時間(分)。遭遇戦の公平さの目安 */
  objectiveTimes: { id: string; minutes: [number, number] }[];
}

/** 地形の役割ごとの徒歩の速さ(平地を1。所要時間の見積もり用)。道路はこれに関係なく速い */
const FOOT: Record<Role, number> = { open: 1, wood: 0.5, wood2: 0.8, town: 0.8, hill: 0.7, peak: 0, river: 0.2, bigRiver: 0 };
const ROAD_SPEED = 1.5;

/** 名簿から引く代わりに渡す部隊(戦役から。戦力・士気などは前の戦闘から持ち越した値) */
export interface ForceUnit {
  id: string;
  toe: string;
  strength?: number;
  morale?: number;
  ammo?: number;
  /** 砲弾(間接射撃の弾)の携行の割合。省略は満タン */
  indirectAmmo?: number;
  fuel?: number;
  fatigue?: number;
  training?: string;
}

export interface GenerateOptions {
  /** 両陣営の部隊(era の陣営の順)。渡すと名簿から引かず、点数の釣り合わせもしない */
  forces?: [ForceUnit[], ForceUnit[]];
  /**
   * 地図の横(攻める向きに直交する向き)の広さの倍率(戦役の戦闘正面幅。省略は大きさのまま)。書くと攻める向きは東西に決め、
   * 南北の広さをこの倍率にする(3km より狭くはしない)
   */
  widthScale?: number;
  /**
   * 後から増援として入る部隊(era の陣営の順。戦役の第2梯団)。turn のターンの始めに、陣営の端の道路の入口に着く。
   * 規定ターンの外の部隊は置かない(戦いに間に合わない)
   */
  reserves?: [{ unit: ForceUnit; turn: number }[], { unit: ForceUnit; turn: number }[]];
  /** 攻める側(攻撃と防御・突破の攻める側、輸送の護衛の待ち伏せる側)。省略はシードで決める */
  attacker?: 0 | 1;
  /** 引く偶然の条件のカード(ID)。省略はシードで引く */
  cards?: string[];
  /**
   * 始めのこのターン数を暗い時間にし、開始の時刻をその分だけ早める(カード「夜明けの攻撃」と同じ効き目をカードの外から。
   * 戦役の夜襲 `rules.nightAttack`)。カードの夜明けの攻撃と重なれば長いほう
   */
  darkStart?: number;
  /** シナリオの ID・名前(省略は生成の設定から) */
  id?: string;
  name?: string;
  /** 秘密の副目標を入れない */
  noSecrets?: boolean;
  /** 航空司令部を入れない(戦役の戦闘は戦役の航空隊を使う) */
  noAirForces?: boolean;
  /** 守る側の築城(戦役の築城した地域。カード「塹壕線」と同じ効き目を、地形と段を選んで当てる) */
  fortify?: { terrain: string; level: number; fallbackLevel: number; halfWidthM: number };
  /** 史実の地形の寄せ(戦役の地域の `terrain`)。攻める側が決まっていれば守る側の半分に、遭遇戦は真ん中に置く */
  features?: TerrainFeature[];
}

/** 築城の地形の地図の文字(生成器の地形の文字と重ならないもの) */
const WORKS_CHAR: Record<string, string> = { trench: "Z", cave: "Q" };
/** 築城の地形を敷ける地形の役割(町・川・峻険な高地には敷かない) */
const WORKS_ON = new Set(["open", "wood", "wood2", "hill"]);

export function generateScenario(spec: ScenarioSpec, data: GeneratorData, biomes: Record<string, Biome>, packs: PackSet, opts: GenerateOptions = {}): GeneratedScenario {
  const biome = biomes[spec.biome];
  const era = data.eras[spec.era];
  const mission = data.missions[spec.mission];
  if (!biome || !era || !mission) throw new Error(`生成の設定が正しくありません: ${specId(spec)}`);
  const rulesId = era.rules ?? data.rules;
  const branchesId = era.branches ?? data.branches;
  const base = MAP_SIZES[spec.size];
  // 戦役の戦闘正面幅:横(南北)の広さを変え、攻める向きを東西に決める
  const size = opts.widthScale !== undefined ? { ...base, heightM: Math.max(3000, Math.round((base.heightM * opts.widthScale) / 250) * 250) } : base;
  // 町の名前は、編成(時代・地域)に名前があればそれを使う(地形の傾向の名前は、その地方の名前とは限らない)
  const map = generateMap({
    seed: spec.seed,
    widthM: size.widthM,
    heightM: size.heightM,
    cellSizeM: 250,
    ...(opts.widthScale !== undefined ? { axis: "ew" as const } : {}),
    ...(opts.features?.length
      ? {
          features: opts.features,
          ...(opts.attacker !== undefined && spec.mission !== "encounter" ? { featureSide: (opts.attacker === 0 ? 1 : 0) as 0 | 1 } : {}),
        }
      : {}),
    biome: era?.townNames?.length ? { ...biome, townNames: era.townNames } : biome,
  });
  // 戦いのターン数:1日なら任務の決まり、2日なら昼・夜(1ターン)・昼
  const turns = size.days === 2 ? 2 * DAY_TURNS + 1 : mission.turns;
  // 地図とは別の乱数の流れ(地図を変えずに、兵力・目標だけを決める)
  const rng = Rng.fromSeed((spec.seed * 7919 + 17) >>> 0);
  const cell = map.map.cellSizeM;
  const rows = map.roles.length;
  const cols = map.roles[0]!.length;
  const L = map.axis === "ew" ? size.widthM : size.heightM;
  const P = map.axis === "ew" ? size.heightM : size.widthM;
  /** 軸の上の位置(0 = 陣営0の端、L = 陣営1の端)と、横の位置 */
  const along = (p: { x: number; y: number }) => (map.axis === "ew" ? p.x : p.y);
  const across = (p: { x: number; y: number }) => (map.axis === "ew" ? p.y : p.x);
  const at = (a: number, c: number) => (map.axis === "ew" ? { x: a, y: c } : { x: c, y: a });
  const center = (c: number, r: number) => ({ x: (c + 0.5) * cell, y: (rows - r - 0.5) * cell });
  const cellOf = (p: { x: number; y: number }): [number, number] => [
    Math.min(cols - 1, Math.max(0, Math.floor(p.x / cell))),
    Math.min(rows - 1, Math.max(0, rows - 1 - Math.floor(p.y / cell))),
  ];
  const role = (p: { x: number; y: number }) => {
    const [c, r] = cellOf(p);
    return map.roles[r]![c]!;
  };
  const depth = data.zoneDepth * L;

  // 所要時間の場(配置帯から各マスまで、徒歩・道路で何分か)
  const roadCells = rasterRoads(map, cell, rows, cols);
  const timeFrom = (side: 0 | 1) => travelField(map, roadCells, cell, (c, r) => {
    const a = along(center(c, r));
    return side === 0 ? a <= depth : a >= L - depth;
  });
  const times: [Float64Array, Float64Array] = [timeFrom(0), timeFrom(1)];
  const minutesAt = (p: { x: number; y: number }): [number, number] => {
    const [c, r] = cellOf(p);
    return [times[0][r * cols + c]!, times[1][r * cols + c]!];
  };
  const imbalance = (p: { x: number; y: number }) => {
    const [a, b] = minutesAt(p);
    return !Number.isFinite(a) || !Number.isFinite(b) ? Infinity : Math.abs(a - b) / Math.max(a, b, 1);
  };

  // 目標
  const attackerDraw: 0 | 1 = rng.next() < 0.5 ? 0 : 1;
  const attacker: 0 | 1 = opts.attacker ?? attackerDraw;
  const defender: 0 | 1 = attacker === 0 ? 1 : 0;
  const defense = spec.mission === "attack-defense";
  // 輸送の護衛:守る側(defender)が護送する部隊を、自陣営の側の地図の端から反対の端の合流点まで送り届け、攻める側(attacker)が待ち伏せる
  const escort = spec.mission === "escort";
  // 突破:攻める側(attacker)が、守る側(defender)の阻止線を抜けて、守る側の端の出口へ総戦力の決まった割合をたどり着かせる
  const breakthrough = spec.mission === "breakthrough";
  const objectives: { id: string; name: string; x: number; y: number; radiusM: number; weight: number; initialHolder: string | null }[] = [];
  // 目標どうしは離す(地図の横幅の5分の1以上、2km以上)
  const gap = Math.max(2000, P / 5);
  const spaced = (p: { x: number; y: number }) => objectives.every((o) => Math.hypot(o.x - p.x, o.y - p.y) >= gap);
  /** 横の真ん中からのずれ(0〜0.5)。端の目標は奪い合いにならないので避ける */
  const offCenter = (p: { x: number; y: number }) => Math.abs(across(p) / P - 0.5);
  const sideId = (i: 0 | 1) => era.sides[i].id;
  // 守る側の半分:攻める側から見て 0.5〜0.85 の帯
  const inDefenseBand = (p: { x: number; y: number }) => {
    const a = along(p) / L;
    const fromAtt = attacker === 0 ? a : 1 - a;
    return fromAtt >= mission.defenseBand[0] && fromAtt <= mission.defenseBand[1];
  };
  const inMiddle = (p: { x: number; y: number }) => along(p) >= L * 0.25 && along(p) <= L * 0.75;
  const townsBy = [...map.towns].filter((t) => (defense ? inDefenseBand(t) : inMiddle(t)));
  if (defense) townsBy.sort((a, b) => fromAttacker(a) - fromAttacker(b));
  else townsBy.sort((a, b) => imbalance(a) + offCenter(a) * 0.3 - (imbalance(b) + offCenter(b) * 0.3));
  function fromAttacker(p: { x: number; y: number }) {
    const a = along(p) / L;
    return attacker === 0 ? a : 1 - a;
  }
  // 護送:出発点は自陣営の側の地図の横の端、送り届ける先は反対の横の端の近く(自陣営寄り、軸の3割の所)
  const fromSide = (i: 0 | 1, frac: number) => (i === 0 ? frac * L : L - frac * L);
  const convoyStart = at(fromSide(defender, 0.3), P * 0.06);
  if (breakthrough) {
    // 出口:守る側の端の近くの2か所(横の3割と7割の辺り)。そばに町があれば町の名前
    for (const [k, frac] of [0.3, 0.7].entries()) {
      const want = at(fromSide(attacker, 0.93), P * frac);
      const town = map.towns.find((t) => Math.hypot(t.x - want.x, t.y - want.y) <= 1200);
      objectives.push({ id: `exit${k + 1}`, name: town?.name ?? `出口${k + 1}`, x: want.x, y: want.y, radiusM: 900, weight: 0, initialHolder: null });
    }
  }
  if (escort) {
    const want = at(fromSide(defender, 0.3), P * 0.9);
    const town = map.towns
      .filter((t) => across(t) >= P * 0.7 && Math.abs(along(t) - along(want)) <= L * 0.2)
      .sort((a, b) => Math.hypot(a.x - want.x, a.y - want.y) - Math.hypot(b.x - want.x, b.y - want.y))[0];
    const dest = town ?? want;
    objectives.push({ id: "obj1", name: town?.name ?? "合流点", x: dest.x, y: dest.y, radiusM: 600, weight: 0, initialHolder: null });
  }
  // 史実の地形の寄せの目印(大きな町・高地・尾根)を先に目標にする(帯の中で、離れていれば)
  if (defense || spec.mission === "encounter")
    for (const lm of map.landmarks) {
      if (objectives.length >= mission.objectives) break;
      const p = lm.kind === "ridge" ? nearestDry(lm) : lm;
      // 守る側の帯の縁(±0.05)まではよい(帯の端に書いた地形を外さない)
      if (!p || (defense ? fromAttacker(p) < mission.defenseBand[0] - 0.05 || fromAttacker(p) > mission.defenseBand[1] + 0.05 : !inMiddle(p))) continue;
      if (!spaced(p) || objectives.some((o) => o.name === (lm.name ?? ""))) continue;
      const n = objectives.length + 1;
      const name = lm.name ?? map.towns.find((t) => Math.hypot(t.x - p.x, t.y - p.y) < 300)?.name ?? `${n}号高地`;
      objectives.push({ id: `obj${n}`, name, x: p.x, y: p.y, radiusM: lm.kind === "city" ? 700 : 500, weight: 1, initialHolder: null });
    }
  function nearestDry(p: { x: number; y: number }) {
    const c = Math.min(cols - 1, Math.max(0, Math.floor(p.x / cell)));
    const r = Math.min(rows - 1, Math.max(0, rows - 1 - Math.floor(p.y / cell)));
    for (let d = 0; d < 6; d++)
      for (let dr = -d; dr <= d; dr++)
        for (let dc = -d; dc <= d; dc++) {
          const rr = r + dr;
          const cc = c + dc;
          if (rr >= 0 && cc >= 0 && rr < rows && cc < cols && map.roles[rr]![cc] === "hill") return center(cc, rr);
        }
    return undefined;
  }
  for (const t of townsBy) {
    if (objectives.length >= mission.objectives) break;
    if (!defense && imbalance(t) > data.fairness) continue;
    if (!spaced(t)) continue;
    objectives.push({ id: `obj${objectives.length + 1}`, name: t.name, x: t.x, y: t.y, radiusM: 500, weight: 1, initialHolder: null });
  }
  // 町が足りなければ、地形の要所(高地を好む。遭遇戦は両軍から同じくらいの所)を目標にする
  if (objectives.length < mission.objectives) {
    const spots: { p: { x: number; y: number }; score: number }[] = [];
    for (let r = 2; r < rows - 2; r += 2) {
      for (let c = 2; c < cols - 2; c += 2) {
        const p = center(c, r);
        const rl = map.roles[r]![c]!;
        if (rl === "river" || rl === "bigRiver" || rl === "peak") continue;
        if (defense ? !inDefenseBand(p) : !inMiddle(p)) continue;
        if (offCenter(p) > 0.42) continue;
        if (!defense && imbalance(p) > data.fairness) continue;
        const score = (defense ? Math.abs(fromAttacker(p) - (mission.defenseBand[0] + 0.15)) : imbalance(p)) + offCenter(p) * 0.3 - (rl === "hill" ? 0.08 : 0) + rng.next() * 0.02;
        if (Number.isFinite(score)) spots.push({ p, score });
      }
    }
    spots.sort((a, b) => a.score - b.score);
    for (const s of spots) {
      if (objectives.length >= mission.objectives) break;
      if (!spaced(s.p)) continue;
      const n = objectives.length + 1;
      objectives.push({ id: `obj${n}`, name: role(s.p) === "hill" ? `${n}号高地` : `${n}号地点`, ...s.p, radiusM: 500, weight: 1, initialHolder: null });
    }
  }
  // それでも足りなければ(大河に橋がなく片方から届かない・目標どうしを離せないなど)、真ん中の帯の中で、
  // 遭遇戦は所要時間の差の小さい所、攻撃と防御は攻める側から6割の所を、目標どうしの間を半分まで詰めて選ぶ
  if (objectives.length < mission.objectives) {
    const pool: { p: { x: number; y: number }; score: number }[] = [];
    for (let r = 1; r < rows - 1; r++) {
      for (let c = 1; c < cols - 1; c++) {
        const p = center(c, r);
        const rl = map.roles[r]![c]!;
        if (rl === "river" || rl === "bigRiver" || rl === "peak" || Math.abs(along(p) - L / 2) > L * 0.3) continue;
        const im = imbalance(p);
        pool.push({ p, score: (defense ? Math.abs(fromAttacker(p) - 0.6) : Number.isFinite(im) ? im : 9) + offCenter(p) * 0.3 });
      }
    }
    pool.sort((x, y) => x.score - y.score);
    for (const { p } of pool) {
      if (objectives.length >= mission.objectives) break;
      if (!objectives.every((o) => Math.hypot(o.x - p.x, o.y - p.y) >= gap / 2)) continue;
      const n = objectives.length + 1;
      objectives.push({ id: `obj${n}`, name: role(p) === "hill" ? `${n}号高地` : `${n}号地点`, ...p, radiusM: 500, weight: 1, initialHolder: null });
    }
  }
  // 重み:遭遇戦は両軍からいちばん同じくらいの所、攻撃と防御は攻める側にいちばん近い所(最初にぶつかる要地)を3、ほかは2・1
  objectives.forEach((o, i) => (o.weight = i === 0 ? 3 : i === 1 ? 2 : 1));
  if (defense) for (const o of objectives) o.initialHolder = sideId(defender);

  // 兵力:名簿から数を引き、点数で釣り合わせる(攻撃と防御は、攻める側が守る側の forceRatio 倍)
  const merged = mergePacks(packs, era.weapons, era.toe);
  const costOf = (toe: string) => {
    const t = merged.toes[toe];
    const dev = packs.rules[rulesId]?.development;
    return t && dev ? toeCost(t, merged.weapons, dev.cost) : 1;
  };
  const force: [string[], string[]] = [[], []];
  for (let rep = 0; rep < size.forceScale; rep++)
    for (const i of [0, 1] as const) for (const e of era.sides[i].roster) for (let k = intBetween(rng, e.min, e.max); k > 0; k--) force[i].push(e.toe);
  // 渡された部隊を使うときは、名簿から引いた分を捨てる(乱数は同じだけ引いておき、ほかの決め方を変えない)
  const given = opts.forces?.map((list) => list.map((u) => ({ ...u }))) as [ForceUnit[], ForceUnit[]] | undefined;
  if (given) for (const i of [0, 1] as const) force[i] = given[i].map((u) => u.toe);
  const total = (i: 0 | 1) => force[i].reduce((s, t) => s + costOf(t), 0);
  const pick = (i: 0 | 1) => weighted(era.sides[i].roster, rng).toe;
  if (given) {
    // 渡された部隊のまま
  } else if (defense || breakthrough) {
    for (let k = 0; k < 10 && total(attacker) < total(defender) * mission.forceRatio; k++) force[attacker].push(pick(attacker));
  } else {
    for (let k = 0; k < 10; k++) {
      const [a, b] = [total(0), total(1)];
      if (Math.abs(a - b) / Math.max(a, b) <= 0.1) break;
      const poor: 0 | 1 = a < b ? 0 : 1;
      force[poor].push(pick(poor));
    }
  }

  // 偶然の条件のカード(兵力・配置とは別の乱数の流れ。カードの数を変えても兵力の引き方は変わらない)
  const cardRng = Rng.fromSeed((spec.seed * 31 + 5) >>> 0);
  // 地雷原のカードは、工兵の決まり(ルールパックの engineering)のある時代だけ
  const hasEngineering = !!packs.rules[rulesId]?.engineering;
  const eligible = Object.entries(data.cards).filter(
    ([id, c]) => (!c.missions || c.missions.includes(spec.mission)) && (!era.cards || era.cards.includes(id)) && (c.effect.type !== "mines" || hasEngineering),
  );
  const drawn: { id: string; card: (typeof eligible)[number][1]; side: 0 | 1 }[] = [];
  for (let n = opts.cards ? 0 : intBetween(cardRng, data.cardsPerGame[0], data.cardsPerGame[1]); n > 0; n--) {
    const pool = eligible.filter(([id, c]) => !drawn.some((d) => d.id === id || (c.group && d.card.group === c.group)));
    if (pool.length === 0) break;
    const choice = weighted(pool.map(([id, c]) => ({ id, c, weight: c.weight })), cardRng);
    drawn.push({ id: choice.id, card: choice.c, side: cardRng.next() < 0.5 ? 0 : 1 });
  }
  for (const id of opts.cards ?? []) {
    const card = data.cards[id];
    if (card) drawn.push({ id, card, side: cardRng.next() < 0.5 ? 0 : 1 });
  }
  for (const d of drawn) {
    // 渡された部隊のときは、埋め合わせの部隊を足さない
    if (!d.card.compensate || given) continue;
    // 不利になる側に部隊を1つ足す
    const loser: 0 | 1 = d.card.favor === "chosen" ? (d.side === 0 ? 1 : 0) : d.side;
    force[loser].push(weighted(era.sides[loser].roster, cardRng).toe);
  }

  // 配置
  const facing = (i: 0 | 1) => (map.axis === "ew" ? (i === 0 ? 90 : 270) : i === 0 ? 0 : 180);
  const placeable = (p: { x: number; y: number }, vehicle: boolean) => {
    const rl = role(p);
    if (rl === "river" || rl === "bigRiver" || rl === "peak") return false;
    return !vehicle || rl !== "wood" || biome.terrain.wood === "forest";
  };
  /** 近くの置ける所(らせん状に探す) */
  const snap = (p: { x: number; y: number }, vehicle: boolean, ok: (q: { x: number; y: number }) => boolean = () => true) => {
    for (let rad = 0; rad < 40; rad++) {
      for (let k = 0; k < Math.max(1, rad * 8); k++) {
        const ang = (k / Math.max(1, rad * 8)) * Math.PI * 2;
        const q = { x: p.x + Math.cos(ang) * rad * cell * 0.5, y: p.y + Math.sin(ang) * rad * cell * 0.5 };
        if (q.x <= 0 || q.y <= 0 || q.x >= size.widthM || q.y >= size.heightM) continue;
        const [c, r] = cellOf(q);
        const cq = center(c, r);
        if (placeable(cq, vehicle) && ok(cq) && !used.has(`${c},${r}`)) {
          used.add(`${c},${r}`);
          return cq;
        }
      }
    }
    return null;
  };
  const used = new Set<string>();
  const isVehicle = (toe: Toe | undefined) => !!toe && toe.supply.fuelPerKmT > 0;
  const isArtillery = (toe: Toe | undefined) => !!toe && (toe.branch === "artillery" || toe.branch === "sp_artillery");
  const units: Record<string, unknown>[] = [];
  const counter = new Map<string, number>();
  for (const i of [0, 1] as const) {
    const side = sideId(i);
    const list = force[i];
    const maneuver = list.filter((t) => !isArtillery(merged.toes[t]));
    const guns = list.filter((t) => isArtillery(merged.toes[t]));
    const homeA = (frac: number) => (i === 0 ? frac * depth : L - frac * depth);
    const holding = defense && i === defender;
    const blocking = breakthrough && i === defender;
    const escorting = escort && i === defender;
    if (escorting) {
      // 護送する部隊:出発点に縦隊で(道路の上が望ましいが、置ける所へ)
      const dest = objectives[0]!;
      const pos = snap(convoyStart, true);
      const conv = era.sides[i].convoy;
      if (pos && conv) units.push({ id: `${side}-convoy`, side, toe: conv, x: Math.round(pos.x), y: Math.round(pos.y), facing: Math.round((Math.atan2(dest.x - pos.x, dest.y - pos.y) * 180) / Math.PI + 360) % 360, formation: "column" });
    }
    maneuver.forEach((toeId, k) => {
      const toe = merged.toes[toeId];
      let target: { x: number; y: number };
      if (escorting) {
        // 護衛:出発点から送り届ける先までの道筋に沿って、敵の側へ少し出して並べる
        const dest = objectives[0]!;
        const f = (k + 1) / (maneuver.length + 1);
        const toEnemy = attacker === 0 ? -1 : 1;
        target = at(along(convoyStart) + (along(dest) - along(convoyStart)) * f + toEnemy * 800, across(convoyStart) + (across(dest) - across(convoyStart)) * f);
      } else if (blocking) {
        // 阻止線:地図の真ん中に横いっぱいに並べ、余りは出口の前の予備
        const line = Math.max(1, Math.ceil(maneuver.length * 0.7));
        target =
          k < line
            ? at(fromSide(attacker, mission.blockAt), ((k + 0.5) / line) * P)
            : (() => {
                const e = objectives[(k - line) % 2]!;
                return at(along(e) - (attacker === 0 ? 1 : -1) * 2000, across(e));
              })();
      } else if (holding) {
        // 守る側:目標の守備と、目標の前(攻める側の方)に並べる
        const o = objectives[k % objectives.length]!;
        const forward = (attacker === 0 ? -1 : 1) * (k < objectives.length ? 0 : 900);
        target = at(along(o) + forward, across(o) + (k >= objectives.length ? (rng.next() - 0.5) * 2000 : 0));
      } else if (escort && i === attacker && k < Math.round(maneuver.length * mission.ambushShare)) {
        // 伏せる部隊:護送の道筋の中ほどのそば(敵の側へ1.2〜1.8km)に
        const dest = objectives[0]!;
        const n = Math.max(1, Math.round(maneuver.length * mission.ambushShare));
        const f = 0.3 + (0.5 * (k + 0.5)) / n;
        const toUs = attacker === 0 ? -1 : 1;
        target = at(along(convoyStart) + (along(dest) - along(convoyStart)) * f - toUs * (1200 + rng.next() * 600), across(convoyStart) + (across(dest) - across(convoyStart)) * f);
      } else if (escort && i === attacker && mission.ambushAt !== undefined) {
        // 待ち伏せる側:護送の道筋の手前に、横いっぱいに散らして置く
        target = at(fromSide(defender, mission.ambushAt), ((k + 0.5) / maneuver.length) * P);
      } else {
        target = at(homeA(0.6), ((k + 0.5) / maneuver.length) * P);
      }
      const lyingHere = escort && i === attacker && k < Math.round(maneuver.length * mission.ambushShare) && !!mission.ambushStance;
      // 伏せる部隊は、近く(1.5km の内)に伏撃の掩蔽のある地形(森林・町など)があればそこに潜む(平地の伏撃は見破られる)
      const coverRules = packs.rules[rulesId]?.terrain;
      const covered = (q: { x: number; y: number }) => {
        const [c, r] = cellOf(q);
        return (coverRules?.[map.map.legend[map.map.rows[r]![c]!] ?? ""]?.ambushCover ?? 1) < 1 && Math.hypot(q.x - target.x, q.y - target.y) <= 1500;
      };
      const pos = (lyingHere ? snap(target, isVehicle(toe), covered) : null) ?? snap(target, isVehicle(toe));
      // 阻止線の部隊の位置は、守る側が保持して始める阻止点にする(AI が線を捨てて後ろへ下がらないように)
      if (pos && blocking && k < Math.max(1, Math.ceil(maneuver.length * 0.7))) {
        objectives.push({ id: `line${k + 1}`, name: `阻止点${k + 1}`, x: pos.x, y: pos.y, radiusM: 600, weight: 0, initialHolder: side });
      }
      const lying = escort && i === attacker && k < Math.round(maneuver.length * mission.ambushShare) && mission.ambushStance;
      if (pos)
        units.push(
          unitOf(side, toeId, pos, facing(i), holding || blocking ? { formation: "deployed", entrenchment: 1 } : lying ? { formation: "deployed", stance: mission.ambushStance } : spec.mission === "encounter" ? { formation: "column" } : { formation: "deployed" }),
        );
    });
    guns.forEach((toeId, k) => {
      const backA = holding ? along(objectives[0]!) + (attacker === 0 ? 1 : -1) * 3000 : blocking ? fromSide(attacker, Math.min(0.85, mission.blockAt + 0.25)) : escorting ? along(convoyStart) - (attacker === 0 ? -1 : 1) * 1500 : homeA(0.25);
      // 護送する側の砲は、護送の出発点の近く(道筋の手前)に置く。道筋の中ほどのそばに伏せた敵の中に置かない
      const acrossAt = escorting ? P * 0.06 + k * 900 : ((k + 1) / (guns.length + 1)) * P;
      const pos = snap(at(backA, acrossAt), true);
      if (pos) units.push(unitOf(side, toeId, pos, facing(i), { formation: "deployed" }));
    });
  }
  function unitOf(side: string, toe: string, pos: { x: number; y: number }, f: number, extra: Record<string, unknown>) {
    // 渡された部隊なら、その ID と持ち越した状態で置く
    const pool = given?.[era!.sides.findIndex((x) => x.id === side)];
    const g = pool?.find((u) => u.toe === toe);
    if (g) {
      pool!.splice(pool!.indexOf(g), 1);
      const { id, toe: _t, ...state } = g;
      return { id, side, toe, x: Math.round(pos.x), y: Math.round(pos.y), facing: f, ...extra, ...state };
    }
    const short = toe.replace(/_(regiment|battalion|squadron|brigade|1944|m4|m18|task_force)/g, "").replace(/_/g, "");
    const key = `${side}-${short}`;
    const n = (counter.get(key) ?? 0) + 1;
    counter.set(key, n);
    return { id: `${key}${n}`, side, toe, x: Math.round(pos.x), y: Math.round(pos.y), facing: f, ...extra };
  }

  // 集積所:陣営の端の道路の入口(なければ配置帯の真ん中に近いノード)
  const depots = ([0, 1] as const).map((i) => {
    const entry = map.entries.find((e) => e.side === i);
    const nodeId =
      entry?.nodeId ??
      Object.entries(map.roads.nodes).sort(([, a], [, b]) => Math.abs(along(a) - (i === 0 ? 0 : L)) - Math.abs(along(b) - (i === 0 ? 0 : L)))[0]![0];
    return { id: `${sideId(i)}-depot`, side: sideId(i), nodeId, ammoT: data.depot.ammoT, fuelT: data.depot.fuelT };
  });

  // 勝利条件
  const victory: Record<string, unknown> = {};
  const others = map.towns.filter((t) => !objectives.some((o) => o.name === t.name)).sort((a, b) => imbalance(a) - imbalance(b));
  // 秘密の副目標の候補:目標でないほかの町(両軍に同じくらい近いものから3つ。どちらの陣営の候補にもなる)・敵を削る・損耗を抑える
  const extras = others.slice(0, 3).map((t, k) => ({ id: `extra${k + 1}`, name: t.name, x: t.x, y: t.y, radiusM: 500, weight: 0, initialHolder: null }));
  objectives.push(...extras);
  const secretPool = (_i: 0 | 1) => ({
    count: 1,
    options: [
      { id: "secret-attrition", type: "enemyLoss", min: 0.1, points: 2 },
      { id: "secret-preserve", type: "ownLoss", max: 0.08, points: 2 },
      ...extras.map((o) => ({ id: `secret-${o.id}`, type: "hold", objective: o.id, points: 2, perTurn: true })),
    ],
  });
  const mainObjectives = objectives.filter((o) => !o.id.startsWith("extra"));
  const holdPoints = mainObjectives.reduce((s, o) => s + o.weight * 2, 0);
  if (breakthrough) {
    const exits = mainObjectives.filter((o) => o.id.startsWith("exit")).map((o) => o.id);
    const lines = mainObjectives.filter((o) => o.id.startsWith("line")).map((o) => o.id);
    const brk = sideId(attacker);
    const blk = sideId(defender);
    victory[brk] = {
      conditions: [
        { id: "exit-limited", type: "exitShare", objectives: exits, min: mission.exitShare?.limited ?? 0.25, points: 4 },
        { id: "exit-decisive", type: "exitShare", objectives: exits, min: mission.exitShare?.decisive ?? 0.4, points: 4 },
        { id: "loss-ratio", type: "lossRatio", max: 1, points: 2 },
      ],
      decisive: { minPoints: 0, requires: ["exit-decisive"] },
      limited: { minPoints: 0, requires: ["exit-limited"] },
      urgency: mission.attackerUrgency,
      secretPool: secretPool(attacker),
    };
    victory[blk] = {
      conditions: [
        { id: "deny", type: "exitShare", objectives: exits, side: brk, max: mission.exitShare?.deny ?? 0.1, points: 4 },
        { id: "loss-ratio", type: "lossRatio", max: 1, points: 2 },
        // 阻止線を持ちこたえた分だけ点がたまる
        ...lines.map((id) => ({ id: `hold-${id}`, type: "hold", objective: id, points: 1, perTurn: true })),
      ],
      decisive: { minPoints: 0, requires: ["deny", "loss-ratio"] },
      limited: { minPoints: 0, requires: ["deny"] },
      urgency: 0,
      secretPool: secretPool(defender),
    };
  } else if (escort) {
    const dest = mainObjectives[0]!;
    const esc = sideId(defender);
    const amb = sideId(attacker);
    const convoyId = `${esc}-convoy`;
    const conv = era.sides[defender].convoy;
    const convoyBranch = conv ? merged.toes[conv]?.branch : undefined;
    victory[esc] = {
      conditions: [
        { id: "deliver", type: "unitReach", unit: convoyId, objective: dest.id, minStrength: 0.5, points: 6 },
        { id: "loss-ratio", type: "lossRatio", max: 1, points: 2 },
      ],
      decisive: { minPoints: 8, requires: ["deliver"] },
      limited: { minPoints: 0, requires: ["deliver"] },
      urgency: 0.5,
      secretPool: secretPool(defender),
    };
    victory[amb] = {
      conditions: [
        { id: "intercept", type: "unitLoss", unit: convoyId, minLoss: 0.5, points: 6, ...(convoyBranch ? { branch: convoyBranch } : {}) },
        // 送り届ける先を押さえれば、護送を止められる(AI が向かう先にもなる)
        { id: `hold-${dest.id}`, type: "hold", objective: dest.id, points: 2, perTurn: true },
        { id: "loss-ratio", type: "lossRatio", max: 1, points: 2 },
      ],
      decisive: { minPoints: 8, requires: ["intercept"] },
      limited: { minPoints: 0, requires: ["intercept"] },
      urgency: 0.5,
      secretPool: secretPool(attacker),
    };
  } else if (defense) {
    const main = mainObjectives[0]!;
    const att = sideId(attacker);
    const def = sideId(defender);
    victory[att] = {
      conditions: mainObjectives.map((o) => ({ id: `hold-${o.id}`, type: "hold", objective: o.id, points: o.weight * 2 })),
      decisive: { minPoints: holdPoints, requires: [`hold-${main.id}`] },
      limited: { minPoints: 0, requires: [`hold-${main.id}`] },
      urgency: mission.attackerUrgency,
      secretPool: secretPool(attacker),
    };
    victory[def] = {
      conditions: [
        ...mainObjectives.map((o) => ({ id: `hold-${o.id}`, type: "hold", objective: o.id, points: o.weight * 2 })),
        { id: "delay", type: "holdUntil", objective: main.id, turn: Math.ceil(turns * 0.6), points: 2 },
      ],
      decisive: { minPoints: holdPoints + 2, requires: [`hold-${main.id}`, "delay"] },
      limited: { minPoints: 0, requires: [`hold-${main.id}`] },
      urgency: 0,
      secretPool: secretPool(defender),
    };
  } else {
    // 遭遇戦:持っていたターンの分だけ点がたまる。敵より損耗を抑えれば加点。決定的は全体の6割、限定的は3割5分
    const all = holdPoints + 2;
    for (const i of [0, 1] as const) {
      victory[sideId(i)] = {
        conditions: [
          ...mainObjectives.map((o) => ({ id: `hold-${o.id}`, type: "hold", objective: o.id, points: o.weight * 2, perTurn: true })),
          { id: "loss-ratio", type: "lossRatio", max: 1, points: 2 },
        ],
        decisive: { minPoints: round1(all * 0.6) },
        limited: { minPoints: round1(all * 0.35) },
        urgency: 0,
        secretPool: secretPool(i),
      };
    }
  }

  // カードの効き目を、部隊とシナリオの決まりに当てる
  const rulesExtra: Record<string, unknown> = {};
  let weather: Record<string, unknown> = { initial: "clear", changeChancePerHour: 0.05, minHoursBetweenChanges: 3, improveChance: 0.5 };
  let startHour = data.startHour;
  const air: Record<string, unknown> = {};
  const reinforcements: Record<string, unknown>[] = [];
  const cardLines: string[] = [];
  /**
   * 守る側の陣地の段を上げる。works があれば、陣地にいる部隊(守備・阻止線)の位置に、敵の方へ向いた横一列の築城の地形を敷き、
   * その上の部隊は level から、乗らなかった部隊は fallbackLevel(省略は level)から始める
   */
  const fortify = (level: number, works?: { terrain: string; halfWidthM: number }, fallbackLevel?: number) => {
    const ch = works ? WORKS_CHAR[works.terrain] : undefined;
    const grid = ch ? map.map.rows.map((row) => row.split("")) : null;
    for (const u of units) {
      if (u.side !== sideId(defender) || typeof u.entrenchment !== "number") continue;
      let on = !grid;
      if (grid && ch) {
        // 部隊のいるマスに敷けなければ(町の中など)、敵の方へ1〜2マス出た所に線を敷き、部隊をそこへ出す
        const p0 = { x: Number(u.x), y: Number(u.y) };
        const toEnemy = attacker === 0 ? -1 : 1;
        const p = [0, cell, 2 * cell].map((k) => at(along(p0) + toEnemy * k, across(p0))).find((q) => WORKS_ON.has(role(q)));
        if (p) {
          for (let d = -works!.halfWidthM; d <= works!.halfWidthM; d += cell / 2) {
            const [c, r] = cellOf(at(along(p), across(p) + d));
            if (!WORKS_ON.has(map.roles[r]![c]!)) continue;
            grid[r]![c] = ch;
          }
          const [uc, ur] = cellOf(p);
          on = grid[ur]![uc] === ch;
          if (on) {
            u.x = Math.round(center(uc, ur).x);
            u.y = Math.round(center(uc, ur).y);
          }
        }
      }
      u.entrenchment = Math.max(u.entrenchment, on ? level : (fallbackLevel ?? level));
    }
    if (grid && ch && grid.some((row, r) => row.join("") !== map.map.rows[r])) {
      map.map.rows = grid.map((row) => row.join(""));
      map.map.legend = { ...map.map.legend, [ch]: works!.terrain };
    }
  };
  if (opts.fortify && (defense || breakthrough)) fortify(opts.fortify.level, { terrain: opts.fortify.terrain, halfWidthM: opts.fortify.halfWidthM }, opts.fortify.fallbackLevel);
  if (opts.darkStart && opts.darkStart > 0) {
    rulesExtra.darkTurns = [{ from: 1, to: opts.darkStart }];
    startHour = Math.max(0, startHour - opts.darkStart);
  }
  for (const d of drawn) {
    const e = d.card.effect;
    const sideName = era.sides[d.side].name;
    const one = e.type === "air" || e.type === "ammo" || e.type === "delay";
    cardLines.push(`${d.card.name}${one ? `(${sideName})` : ""}:${d.card.description}`);
    if (e.type === "darkStart") {
      const prev = (rulesExtra.darkTurns as { to: number }[] | undefined)?.[0]?.to ?? 0;
      if (e.turns > prev) {
        rulesExtra.darkTurns = [{ from: 1, to: e.turns }];
        startHour = Math.max(0, data.startHour - e.turns);
      }
    } else if (e.type === "weather") {
      weather = { ...weather, initial: e.initial, ...(e.order ? { order: e.order } : {}) };
    } else if (e.type === "ground") {
      weather = { ...weather, ground: { mud: e.mud, snow: e.snow }, ...(e.weather ? { initial: e.weather } : {}), ...(e.order ? { order: e.order } : {}) };
    } else if (e.type === "air") {
      air[sideId(d.side)] = {
        strike: { groups: e.strikeGroups, replacementPerDay: 0, weapon: e.weapon, count: e.count, strikeMinutes: 10 },
        fighters: { groups: e.fighterGroups, replacementPerDay: 0 },
      };
    } else if (e.type === "entrench") {
      fortify(e.level, e.works, e.fallbackLevel);
    } else if (e.type === "ammo") {
      for (const u of units) if (u.side === sideId(d.side)) Object.assign(u, { ammo: e.level, indirectAmmo: e.level });
    } else if (e.type === "mines") {
      // 守る側の陣地の部隊のうち、敵にいちばん近いものから maxFields まで、その前に横一列の地雷原(守る側は知っている)
      const toEnemy = attacker === 0 ? -1 : 1;
      const front = units
        .filter((u) => u.side === sideId(defender) && typeof u.entrenchment === "number" && !isArtillery(merged.toes[String(u.toe)]))
        .sort((a, b) => toEnemy * (along({ x: Number(b.x), y: Number(b.y) }) - along({ x: Number(a.x), y: Number(a.y) })))
        .slice(0, e.maxFields);
      const clampAlong = (v: number) => Math.min(L - cell, Math.max(cell, v));
      const clampAcross = (v: number) => Math.min(P - cell, Math.max(cell, v));
      const obstacles = (rulesExtra.obstacles as Record<string, unknown>[] | undefined) ?? [];
      front.forEach((u, k) => {
        const p0 = { x: Number(u.x), y: Number(u.y) };
        const a = clampAlong(along(p0) + toEnemy * e.aheadM);
        const from = at(a, clampAcross(across(p0) - e.lengthM / 2));
        const to = at(a, clampAcross(across(p0) + e.lengthM / 2));
        obstacles.push({ id: `mines-${k + 1}`, side: sideId(defender), kind: "minefield", mines: e.mines, density: e.density, from: { x: Math.round(from.x), y: Math.round(from.y) }, to: { x: Math.round(to.x), y: Math.round(to.y) } });
      });
      if (obstacles.length) rulesExtra.obstacles = obstacles;
    } else if (e.type === "delay") {
      // 引いた陣営の機動部隊の最後の何個かを、陣営の端の道路の入口から遅れて着かせる
      const entry = map.entries.find((x) => x.side === d.side) ?? { x: at(d.side === 0 ? 0 : L, P / 2).x, y: at(d.side === 0 ? 0 : L, P / 2).y };
      const late = units.filter((u) => u.side === sideId(d.side) && !String(u.id).endsWith("-convoy") && u.stance === undefined && !isArtillery(merged.toes[String(u.toe)])).slice(-e.count);
      for (const u of late) {
        units.splice(units.indexOf(u), 1);
        reinforcements.push({ turn: e.turn, id: u.id, side: u.side, toe: u.toe, x: Math.round(entry.x), y: Math.round(entry.y), facing: u.facing });
      }
    }
  }

  // 第2梯団:陣営の端の道路の入口から、決まったターンに着く
  opts.reserves?.forEach((list, k) => {
    const i = k as 0 | 1;
    const entry = map.entries.find((x) => x.side === i) ?? { x: at(i === 0 ? 0 : L, P / 2).x, y: at(i === 0 ? 0 : L, P / 2).y };
    const facing = units.find((u) => u.side === sideId(i))?.facing ?? 0;
    for (const { unit: u, turn } of list) {
      if (turn < 2 || turn > turns) continue;
      reinforcements.push({
        turn,
        id: u.id,
        side: sideId(i),
        toe: u.toe,
        x: Math.round(entry.x),
        y: Math.round(entry.y),
        facing,
        ...(u.strength !== undefined ? { strength: Math.min(1, Math.max(0.01, u.strength)) } : {}),
        ...(u.morale !== undefined ? { morale: u.morale } : {}),
        ...(u.ammo !== undefined ? { ammo: u.ammo } : {}),
        ...(u.indirectAmmo !== undefined ? { indirectAmmo: u.indirectAmmo } : {}),
        ...(u.fuel !== undefined ? { fuel: u.fuel } : {}),
        ...(u.fatigue !== undefined ? { fatigue: u.fatigue } : {}),
        ...(u.training !== undefined ? { training: u.training } : {}),
      });
    }
  });

  if (opts.noSecrets) for (const v of Object.values(victory)) delete (v as { secretPool?: unknown }).secretPool;

  // 攻守のはっきりした戦闘(攻撃と防御・突破)では、守る側の陣地の部隊は、いる地形で築ける上限の陣地から始める
  // (前もって陣地を築いて待っていた。野戦の上限 fieldMaxLevel まで、築城の地形ならその上限まで)
  if (defense || breakthrough) {
    const rp = packs.rules[rulesId];
    const bp = packs.branches[branchesId];
    if (rp && bp) {
      const field = rp.entrenchment.fieldMaxLevel ?? rp.entrenchment.maxLevel;
      for (const u of units) {
        if (u.side !== sideId(defender) || typeof u.entrenchment !== "number") continue;
        const [c, r] = cellOf({ x: Number(u.x), y: Number(u.y) });
        const terrain = rp.terrain[map.map.legend[map.map.rows[r]![c]!] ?? ""];
        const branch = bp.branches[merged.toes[String(u.toe)]?.branch ?? ""];
        if (!terrain || !branch) continue;
        const limit = terrain.entrenchmentCap > field ? rp.entrenchment.maxLevel : field;
        const cap = Math.min(limit, Math.max(rp.entrenchment.minLevel, terrain.entrenchmentCap + branch.entrenchmentCapModifier));
        u.entrenchment = cap;
      }
    }
  }

  // 前もって標定した地点:守る側の目標と、陣地の部隊の正面の前(近い所から。ルールパックの標定の数まで)
  const preRegistered: Record<string, { x: number; y: number }[]> = {};
  const obsRules = packs.rules[rulesId]?.combat.observation;
  if ((defense || breakthrough) && obsRules && data.preRegister) {
    const def = sideId(defender);
    const pts: { x: number; y: number }[] = [];
    const add = (p: { x: number; y: number }) => {
      if (p.x < 0 || p.y < 0 || p.x > size.widthM || p.y > size.heightM) return;
      if (pts.some((q) => Math.hypot(q.x - p.x, q.y - p.y) <= obsRules.registrationRadiusM)) return;
      pts.push({ x: Math.round(p.x), y: Math.round(p.y) });
    };
    for (const o of objectives) if (o.initialHolder === def) add({ x: o.x, y: o.y });
    for (const d of data.preRegister.aheadM) {
      for (const u of units) {
        if (u.side !== def || typeof u.entrenchment !== "number") continue;
        const f = (Number(u.facing ?? 0) * Math.PI) / 180;
        add({ x: Number(u.x) + Math.sin(f) * d, y: Number(u.y) + Math.cos(f) * d });
      }
    }
    if (pts.length) preRegistered[def] = pts.slice(0, obsRules.registrationMax);
  }

  // 航空司令部:両陣営に同じ数。航空支援のカードを引いた陣営は倍(前の rules.air の代わり)
  const airSpec = data.airForces;
  const withAir = !!airSpec && !opts.noAirForces && era.air !== false && !!packs.rules[rulesId]?.airOps;
  const airForces = withAir
    ? era.sides.map((s) => {
        const m = MAP_SIZES.m;
        const scale = Math.min(2, Math.max(0.5, (size.widthM * size.heightM) / (m.widthM * m.heightM)));
        const boost = Object.keys(air).includes(s.id) ? 2 : 1;
        return {
          id: `${s.id}-air`,
          side: s.id,
          name: `${s.name}の航空隊`,
          bases: [{ id: "base", name: "後方の飛行場", distanceM: airSpec!.distanceM }],
          squadrons: airSpec!.squadrons.map((q, k) => ({ id: `${s.id}-sq${k + 1}`, name: q.name, toe: q.toe, base: "base", aircraft: Math.max(2, Math.round(q.aircraft * scale)) * boost })),
          ...(airSpec!.allotment ? { allotment: airSpec!.allotment } : {}),
          notes: "自動生成(機種・機数は仮置き)",
        };
      })
    : undefined;
  if (airForces) {
    // 航空支援のカードは、航空司令部のある戦場では引いた陣営の機数を倍にする
    for (const d of drawn) {
      if (d.card.effect.type !== "air") continue;
      const k = cardLines.findIndex((l) => l.startsWith(d.card.name));
      if (k >= 0) cardLines[k] = `${d.card.name}(${era.sides[d.side].name}):航空隊の機数が倍(もう片方に部隊を1つ足す)`;
    }
  }
  const addPacks = (p: string | string[]) => {
    const list = Array.isArray(p) ? [...p] : [p];
    if (airForces) for (const x of airSpec!.packs) if (!list.includes(x)) list.push(x);
    return list.length === 1 && !Array.isArray(p) ? list[0]! : list;
  };

  // 支援ポイント(ユーザー判断 2026-12。sim-core の support.ts):1ターンの分は、昼の1ターンに支援(砲兵の部隊・飛行隊の要請・前の空)を
  // 出し切ったときの回数の3分の1(四捨五入、最低1)。史実の作戦と同じ決め方(tools/scenarios/support_points.py)。
  // 第一次大戦(ルールパック ww1)は序盤に多め:攻める側(攻撃と防御・突破)は砲兵の部隊の数 × 2、ほかは × 1 を始めの持ち点に
  const supportPacks = mergePacks(packs, addPacks(era.weapons), addPacks(era.toe));
  const supportCtx = {
    rules: packs.rules[rulesId]!,
    branches: packs.branches[branchesId]!,
    weapons: supportPacks.weapons,
    toes: { id: "merged", toes: supportPacks.toes } as unknown as ToePack,
  };
  const supportUnits = [...units, ...reinforcements].map((u) => ({ side: String((u as { side?: unknown }).side), toe: String((u as { toe?: unknown }).toe) }));
  const commandPoints: Record<string, number> = {};
  const supportPointsStart: Record<string, number> = {};
  era.sides.forEach((s, i) => {
    const actions = supportActionsPerTurn(s.id, { units: supportUnits, airForces: airForces as AirForce[] | undefined, air: air as SupportSource["air"] }, supportCtx);
    commandPoints[s.id] = supportIncome(actions);
    if (rulesId === "ww1") {
      const art = supportActionsPerTurn(s.id, { units: supportUnits }, supportCtx);
      const start = Math.round(art * ((defense || breakthrough) && i === attacker ? 2 : 1));
      if (start > 0) supportPointsStart[s.id] = start;
    }
  });

  const file = {
    id: opts.id ?? specId(spec),
    name: opts.name ?? `${mission.name}(${biome.name})`,
    description: `${mission.description}。${era.name}・${size.name}の地図(${size.widthM / 1000}×${size.heightM / 1000}km)・シード ${spec.seed} で自動生成した戦場。${defense ? `${era.sides[attacker].name}が攻め、${era.sides[defender].name}が守る。` : escort ? `${era.sides[defender].name}が護送し、${era.sides[attacker].name}が待ち伏せる。` : breakthrough ? `${era.sides[attacker].name}が突破し、${era.sides[defender].name}が食い止める。` : ""}${cardLines.length ? `戦場の条件:${cardLines.join("/")}。` : ""}`,
    notes: "自動生成(packages/generator)。兵力・配置・勝利条件は生成の決まり(data/generators/missions.json)による仮置き",
    packs: { rules: rulesId, branches: branchesId, weapons: addPacks(era.weapons), toe: addPacks(era.toe) },
    sides: era.sides.map((s) => ({ id: s.id, name: s.name })),
    time: { turnSeconds: 3600, stepSeconds: 60, startHour },
    map: biome.look ? { ...map.map, look: biome.look } : map.map,
    roads: map.roads,
    rules: {
      maxTurns: turns,
      ...(size.days === 2 ? { night: { turn: DAY_TURNS + 1, hours: 24 - DAY_TURNS } } : {}),
      objectives,
      victory,
      commandPoints,
      ...(Object.keys(supportPointsStart).length ? { supportPointsStart } : {}),
      weather,
      ...rulesExtra,
      ...(airForces ? { airForces } : Object.keys(air).length ? { air } : {}),
      ...(reinforcements.length ? { reinforcements } : {}),
      ...(Object.keys(preRegistered).length ? { preRegistered } : {}),
    },
    units,
    depots,
    customization: Object.fromEntries(era.sides.map((s) => [s.id, { units: "all", budgetMultiplier: 1 }])),
  };
  // ルールパックが陸のターンの長さを決めていれば(ナポレオン戦争は15分)、1時間のターンで作った戦場をその長さに直す
  const landTime = packs.rules[rulesId]?.time;
  if (landTime) rescaleTurns(file as unknown as GeneratedFile, landTime.turnSeconds, landTime.stepSeconds);
  return { file, map, cards: drawn.map((d) => ({ id: d.id, name: d.card.name, side: sideId(d.side) })), objectiveTimes: mainObjectives.map((o) => ({ id: o.id, minutes: minutesAt(o).map((m) => Math.round(m)) as [number, number] })) };
}

interface GeneratedFile {
  time: { turnSeconds: number; stepSeconds: number };
  rules: {
    maxTurns: number;
    night?: { turn: number; hours: number };
    darkTurns?: { from: number; to: number }[];
    victory: Record<string, { conditions: { turn?: number }[] }>;
    reinforcements?: { turn: number }[];
  };
}

/**
 * 1時間のターンで作った戦場を、短いターン(turnSeconds 秒)に直す。昼の1時間のターンは k = 3600 ÷ turnSeconds 個のターンになり、
 * 夜は1ターンのまま。増援・暗い時間・期限は、元のターンの始め・終わりの短いターンに置き換える
 */
export function rescaleTurns(file: GeneratedFile, turnSeconds: number, stepSeconds: number): void {
  const k = Math.round(3600 / turnSeconds);
  file.time.turnSeconds = turnSeconds;
  file.time.stepSeconds = stepSeconds;
  if (k <= 1) return;
  const r = file.rules;
  const night = r.night?.turn;
  /** 元のターン h の始めの短いターン */
  const first = (h: number) => (night !== undefined && h > night ? (night - 1) * k + 1 + 1 + (h - night - 1) * k : night !== undefined && h === night ? (night - 1) * k + 1 : (h - 1) * k + 1);
  /** 元のターン h の終わりの短いターン */
  const last = (h: number) => (night !== undefined && h === night ? first(h) : first(h) + k - 1);
  const maxTurns = last(r.maxTurns);
  if (r.night) r.night = { ...r.night, turn: first(r.night.turn) };
  if (r.darkTurns) r.darkTurns = r.darkTurns.map((d) => ({ from: first(d.from), to: last(d.to) }));
  for (const v of Object.values(r.victory)) for (const c of v.conditions) if (c.turn !== undefined) c.turn = last(c.turn);
  if (r.reinforcements) for (const x of r.reinforcements) x.turn = first(x.turn);
  r.maxTurns = maxTurns;
}

const intBetween = (rng: Rng, lo: number, hi: number) => lo + Math.floor(rng.next() * (hi - lo + 1));
const round1 = (x: number) => Math.round(x * 10) / 10;

function weighted<T extends { weight: number }>(list: readonly T[], rng: Rng): T {
  const sum = list.reduce((s, e) => s + e.weight, 0);
  let x = rng.next() * sum;
  for (const e of list) if ((x -= e.weight) <= 0) return e;
  return list[list.length - 1]!;
}

/** シナリオの packs と同じ重ね方で、武器・編制表を合わせる(後のパックが前を上書き) */
function mergePacks(packs: PackSet, weapons: string | string[], toe: string | string[]): { weapons: WeaponPack; toes: Record<string, Toe> } {
  const ws = (Array.isArray(weapons) ? weapons : [weapons]).map((id) => packs.weapons[id]).filter((p) => p !== undefined);
  const ts = (Array.isArray(toe) ? toe : [toe]).map((id) => packs.toes[id]).filter((p) => p !== undefined);
  return {
    weapons: { id: "merged", weapons: Object.assign({}, ...ws.map((p) => p.weapons)) },
    toes: Object.assign({}, ...ts.map((p) => p.toes)),
  };
}

/** 道路の通るマス(区間を細かくたどる) */
function rasterRoads(map: GeneratedMap, cell: number, rows: number, cols: number): Set<number> {
  const out = new Set<number>();
  for (const e of map.roads.edges) {
    const a = map.roads.nodes[e.from]!;
    const b = map.roads.nodes[e.to]!;
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (cell / 3)));
    for (let i = 0; i <= n; i++) {
      const x = a.x + ((b.x - a.x) * i) / n;
      const y = a.y + ((b.y - a.y) * i) / n;
      const c = Math.min(cols - 1, Math.floor(x / cell));
      const r = Math.min(rows - 1, rows - 1 - Math.floor(y / cell));
      out.add(r * cols + c);
    }
  }
  return out;
}

/** 始まりのマス(複数)から各マスまでの所要時間(分。徒歩 60m/分、道路は 1.5 倍) */
function travelField(map: GeneratedMap, roads: Set<number>, cell: number, start: (c: number, r: number) => boolean): Float64Array {
  const rows = map.roles.length;
  const cols = map.roles[0]!.length;
  const speed = (i: number) => (roads.has(i) ? ROAD_SPEED : FOOT[map.roles[Math.floor(i / cols)]![i % cols]!]) * 60;
  const dist = new Float64Array(rows * cols).fill(Infinity);
  const queue: [number, number][] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (start(c, r) && speed(r * cols + c) > 0) {
    dist[r * cols + c] = 0;
    queue.push([0, r * cols + c]);
  }
  // 単純な優先度つきの探索(地図は数千マスなので、並べ替えで足りる)
  queue.sort((a, b) => a[0] - b[0]);
  const heap = new BinaryHeap(queue);
  while (heap.size > 0) {
    const [d, i] = heap.pop()!;
    if (d > dist[i]!) continue;
    const c = i % cols;
    const r = Math.floor(i / cols);
    // 8方向(道路は斜めにマスをたどるので、斜めにつながる道路のマスも渡れるように)
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
      const nc = c + dc;
      const nr = r + dr;
      if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
      const j = nr * cols + nc;
      const v = (speed(i) + speed(j)) / 2;
      if (speed(j) <= 0 || v <= 0) continue;
      const nd = d + ((dc && dr ? Math.SQRT2 : 1) * cell) / v;
      if (nd < dist[j]!) {
        dist[j] = nd;
        heap.push([nd, j]);
      }
    }
  }
  return dist;
}

class BinaryHeap {
  private a: [number, number][] = [];
  constructor(init: [number, number][]) {
    for (const x of init) this.push(x);
  }
  get size() {
    return this.a.length;
  }
  push(x: [number, number]) {
    const a = this.a;
    a.push(x);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p]![0] <= a[i]![0]) break;
      [a[p], a[i]] = [a[i]!, a[p]!];
      i = p;
    }
  }
  pop(): [number, number] | undefined {
    const a = this.a;
    if (a.length === 0) return undefined;
    const top = a[0]!;
    const last = a.pop()!;
    if (a.length > 0) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && a[l]![0] < a[m]![0]) m = l;
        if (r < a.length && a[r]![0] < a[m]![0]) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i]!, a[m]!];
        i = m;
      }
    }
    return top;
  }
}
