import type { RulePack } from "./rulepack.js";
import type { Unit } from "./unit.js";
import type { SimContext } from "./context.js";

/** 効果の計算に使う姿勢。切替中は defaultStance(標準)扱い */
export function effectiveStance(u: Unit, rules: RulePack): string {
  return u.pendingStance !== null ? rules.defaultStance : u.stance;
}

/** 姿勢の効果が切れているか(効果の続くターン数を過ぎた)。切替中は標準扱いなので切れていない */
export function isStanceSpent(u: Pick<Unit, "stance" | "pendingStance" | "stanceTurns">, rules: RulePack): boolean {
  if (u.pendingStance !== null) return false;
  const st = rules.stances[u.stance]!;
  return st.effectTurns !== undefined && u.stanceTurns >= st.effectTurns;
}

/** 効果の計算に使う姿勢の定義(息切れしていれば spent で上書きしたもの) */
export function stanceOf(u: Unit, rules: RulePack): RulePack["stances"][string] {
  let st = rules.stances[effectiveStance(u, rules)]!;
  // 包囲されている間の効果(死守の部隊は自動で輪になる)。書いた項目だけ上書き
  if (st.whenEncircled && (u.encircledTurns ?? 0) > 0) st = merged(st, "encircled", st.whenEncircled);
  if (!isStanceSpent(u, rules) || !st.spent) return st;
  // spent に書かれていない項目(undefined)は元の値のまま
  return merged(st, "spent", st.spent);
}

/** 上書きした姿勢の定義(よく呼ばれるので、元の定義ごとに作り置きする) */
const mergedCache = new WeakMap<object, Map<string, RulePack["stances"][string]>>();
function merged(st: RulePack["stances"][string], key: string, over: object): RulePack["stances"][string] {
  const byStance = mergedCache.get(st) ?? mergedCache.set(st, new Map()).get(st)!;
  let m = byStance.get(key);
  if (!m) {
    const overrides = Object.fromEntries(Object.entries(over).filter(([, v]) => v !== undefined));
    m = { ...st, ...overrides };
    byStance.set(key, m);
  }
  return m;
}

/**
 * 目で見つける距離にかける、姿勢の見つかりにくさ。撃つまで隠れる姿勢(伏撃)は、撃って露呈していれば1、
 * 隠れていればいる地形の掩蔽(ambushCover)もかける
 */
export function stanceSignature(u: Unit, ctx: Pick<SimContext, "rules" | "terrain">): number {
  const st = stanceOf(u, ctx.rules);
  if (!st.revealOnFire) return st.signatureMultiplier;
  if (u.revealed) return 1;
  return st.signatureMultiplier * (ctx.rules.terrain[ctx.terrain.terrainAt(u.pos)]?.ambushCover ?? 1);
}

/** 偵察(斥候・航空写真)で見つかる見込みにかける、姿勢の見つかりにくさ(伏撃は reconSignatureMultiplier) */
export function reconSignature(u: Unit, rules: RulePack): number {
  const st = stanceOf(u, rules);
  if (st.revealOnFire && u.revealed) return 1;
  return st.reconSignatureMultiplier ?? st.signatureMultiplier;
}
