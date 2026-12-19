import type { Obstacle } from "./engineering.js";
import type { AutoCommanderInput, Commander } from "./commanders.js";
import type { BranchPack } from "./branch.js";
import type { RulePack } from "./rulepack.js";
import type { RoadNetwork } from "./roads.js";
import type { ScenarioRules } from "./scenario.js";
import type { TerrainMap } from "./terrain.js";
import type { ToePack } from "./toe.js";
import type { WeaponPack } from "./weapon.js";
import type { GroundState } from "./weather.js";

export interface SimContext {
  rules: RulePack;
  branches: BranchPack;
  weapons: WeaponPack;
  toes: ToePack;
  terrain: TerrainMap;
  roads: RoadNetwork;
  /** 目標地点・勝利条件・規定ターン数 */
  scenario: ScenarioRules;
  /** 1ターンの長さ(秒)。シナリオのパラメーター */
  turnSeconds: number;
  /** 戦闘フェイズの小ステップ(秒) */
  stepSeconds: number;
  /** 霧の濃度(ルールパックの fog.levels のキー)。戦闘の設定で、両陣営に同じものを適用する。省略は既定値 */
  fogDensity?: string;
  /** 基本の視程の倍率。天候と昼夜の倍率は、ターンの解決時にこれにかける */
  visibilityMultiplier: number;
  /** 目で見るのをさえぎる雲(煙幕・スコール)。ターンの解決中に刻みごとに入れ替える。multiplier は雲を通る見通しの距離の倍率 */
  obscurants?: { pos: { x: number; y: number }; radiusM: number; multiplier: number }[];
  /** 解決中のターンが昼か夜か(ターンの解決時に設定する。省略は昼) */
  phase?: "day" | "night";
  /** 飛べない天候(盤上の航空隊は夜に飛べる隊も出られない。AIR3) */
  noFly?: boolean;
  /** シナリオの1日目の年(time.startDate。任務プリセットの fromYear に使う) */
  year?: number;
  /** 解決中のターンが暗い時間(darkTurns)か(ターンの解決時に設定する) */
  dark?: boolean;
  /** 解決中のターンの天候(ルールパックの weather.types のキー。ターンの解決時に設定する。省略は不明) */
  weather?: string;
  /** 夜間フェイズに行動する部隊(夜間行動命令を出した部隊)。ターンの解決時に設定する */
  nightActors?: ReadonlySet<string>;
  /** 展開にかかる時間(秒)。夜間フェイズでも昼の1ターン分のまま(省略は turnSeconds) */
  deploySeconds?: number;
  /** 地面の状態(ぬかるみ・積雪)。ターンの解決時に設定する(省略は乾いた地面) */
  ground?: GroundState;
  /** 盤上の障害物(地雷原・鉄条網・壕)。経路を引くとき、知っている敵の障害物を避ける(ターンの解決時に設定する) */
  obstacles?: readonly Obstacle[];
  /** 上級部隊(シナリオの formations)。上級部隊単位のまとめた命令に使う(省略はなし) */
  formations?: Readonly<Record<string, { side: string; parent?: string | undefined; units: readonly string[] }>>;
  /** 指揮官(シナリオの commanders。省略はなし) */
  commanders?: readonly Commander[];
  /**
   * 架空の指揮官を付け直す材料(シナリオに書いた指揮官と、自動で付ける部隊の一覧)。戦闘の種で引き直す(seededCommanders)。
   * 省略は付け直さない(autoCommanders: false のシナリオなど)
   */
  autoCommanderSource?: { written: readonly Commander[]; input: AutoCommanderInput };
  /** 倒れた指揮官の ID(ターンの解決時に状態から設定する) */
  lostCommanders?: ReadonlySet<string>;
}
