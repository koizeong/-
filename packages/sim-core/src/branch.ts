import { z } from "zod";
import { parseWith, type ParseResult } from "./rulepack.js";

/**
 * 兵科の定義。
 * 速度は本来 TO&E と装備から導出する(設計ルール5)。編制表のスキーマができるまでの仮置き。
 */
/** 兵科記号の基本の印(NATO式:歩兵=×、機甲=楕円、対戦車=逆V、砲兵=黒丸、偵察=斜線、対空=弧。突撃砲=楕円に砲身) */
export const SYMBOL_ICONS = ["infantry", "armor", "antitank", "artillery", "recon", "air_defense", "naval", "aircraft", "assault_gun", "engineer"] as const;

export const BranchSchema = z.object({
  name: z.string().min(1),
  /** 行軍速度(m/分)。戦闘移動はこれにルールパックの combatMoveSpeedRatio をかける */
  marchSpeedMpm: z.number().positive(),
  /** 陣地レベル上限への加減 */
  entrenchmentCapModifier: z.number().int(),
  /** 観測側として:探知距離への倍率(偵察部隊は大きい) */
  visionMultiplier: z.number().positive(),
  /**
   * 阻止の力への倍率(省略は1)。砲兵のように、陣地を築いても機動部隊の前進を止める力のない兵科は小さくする
   */
  holdingMultiplier: z.number().min(0).default(1),
  /**
   * 直接射撃で受ける損害への倍率(省略は1)。近距離で撃ち合う編成になっていない兵科(砲兵:砲と砲員がむき出し)は大きくする
   */
  directDamageTakenMultiplier: z.number().positive().default(1),
  /**
   * 縦隊から展開しきるまでの時間の、ルールパックの長さ(1ターン)への倍率(省略は1)。自走砲兵のように、車上の砲をすぐ撃てる兵科は小さくする
   */
  deployMultiplier: z.number().positive().max(1).default(1),
  /** 陣地を築く速さの倍率(省略は1。工兵は道具と技能で速い。動かずにいた時間にこれを掛けて段を決める) */
  entrenchmentRateMultiplier: z.number().positive().default(1),
  /** 陣地(1段以上)にいる敵への肉薄で、力の比に掛ける倍率(省略は1。工兵は爆薬・火炎放射器で陣地を崩す) */
  fortifiedAssaultMultiplier: z.number().positive().default(1),
  /**
   * 展開したままでは動けない(省略は false。ユーザー判断 2026-12:牽引砲は前車につながないと動かせない)。
   * 戦闘移動を命じても行軍(縦隊)で動く
   */
  marchOnly: z.boolean().default(false),
  /** 展開した隊形から動き出すときの撤収(砲を前車につなぐ)の分(省略は0)。この間は動かず撃てない。展開の途中なら進んだ割合だけ */
  packUpMinutes: z.number().min(0).default(0),
  /** 弾着観測をするときの試射の長さの倍率(省略は1。偵察は速い。docs/research/observed-fire.md) */
  fireObserverMultiplier: z.number().positive().default(1),
  /** 地図に描く兵科記号(NATO式の枠の中の印)。省略は infantry */
  symbol: z.enum(SYMBOL_ICONS).default("infantry"),
});

export const BranchPackSchema = z.object({
  id: z.string().min(1),
  notes: z.string().optional(),
  branches: z.record(z.string(), BranchSchema),
});

export type Branch = z.infer<typeof BranchSchema>;
export type BranchPack = z.infer<typeof BranchPackSchema>;

export function parseBranchPack(input: unknown): ParseResult<BranchPack> {
  return parseWith(BranchPackSchema, input);
}

/** 縦隊から展開しきるまでの秒(1ターン × 兵科の deployMultiplier。試験では ctx.deploySeconds で上書きできる) */
export function deploySecondsOf(
  u: { branch: string; toe?: string; landingSec?: number },
  ctx: {
    deploySeconds?: number;
    turnSeconds: number;
    branches: BranchPack;
    toes?: { toes: Record<string, { specialties?: string[] | undefined }> };
    rules?: { time?: { deploySeconds?: number | undefined } | undefined; specialties?: Record<string, { landingDeployMultiplier: number }> | undefined };
  },
): number {
  // 上陸から1ターンの間は、特技(海兵・陸戦隊)で展開が速い
  let landing = 1;
  if (u.landingSec && u.toe) for (const n of ctx.toes?.toes[u.toe]?.specialties ?? []) landing *= ctx.rules?.specialties?.[n]?.landingDeployMultiplier ?? 1;
  return (ctx.deploySeconds ?? ctx.rules?.time?.deploySeconds ?? ctx.turnSeconds) * (ctx.branches.branches[u.branch]?.deployMultiplier ?? 1) * landing;
}

/** 兵科の決まりを当てはめた移動モード(展開したまま動けない兵科は行軍だけ) */
export function moveModeFor<M extends string>(branch: string, mode: M, ctx: { branches: { branches: Record<string, { marchOnly?: boolean } | undefined> } }): M | "march" {
  return ctx.branches.branches[branch]?.marchOnly ? "march" : mode;
}
