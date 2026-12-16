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

/**
 * 姿勢の条件(requires。浸透戦術)を満たさない理由。満たせば null。
 * 練度は必ず、装備品(人員100人あたりの数)か特技のどちらかを満たす
 */
export function stanceRequirementError(u: { training?: string | undefined; toe: string }, stanceId: string, ctx: Pick<SimContext, "rules" | "toes">): string | null {
  const st = ctx.rules.stances[stanceId];
  const req = st?.requires;
  if (!st || !req) return null;
  const level = u.training ?? ctx.rules.training.default;
  if (req.training && !req.training.includes(level)) {
    const names = req.training.map((t) => ctx.rules.training.levels[t]?.name ?? t).join("・");
    return `${st.name}は練度が${names}の部隊だけが取れます`;
  }
  const toe = ctx.toes.toes[u.toe];
  if (!toe) return `${st.name}を取れません`;
  if (req.echelons) {
    const ech = toe.symbol?.echelon;
    if (!ech || !req.echelons.includes(ech)) {
      const names = req.echelons.map((e) => ECHELON_NAMES[e]).join("・");
      return `${st.name}は${names}の規模の部隊だけが取れます(大きな部隊は司令部コマンドの伏撃班で)`;
    }
  }
  if (!req.equipment && !req.specialties) return null;
  if (req.specialties?.some((s) => toe.specialties?.includes(s))) return null;
  if (req.equipment && equipmentPerHundred(toe, req.equipment.categories) >= req.equipment.perHundred - 1e-9) return null;
  return req.equipment ? `${st.name}は、突撃に向く装備品(人員100人あたり${req.equipment.perHundred}以上)のある部隊だけが取れます` : `${st.name}を取れません`;
}

const ECHELON_NAMES: Record<string, string> = { company: "中隊", battalion: "大隊", regiment: "連隊", brigade: "旅団" };

/** 伏撃の姿勢(撃つと露呈し、動かず、初撃が強い姿勢)の ID。ないルールパックは undefined */
export function ambushStanceId(rules: SimContext["rules"]): string | undefined {
  return Object.entries(rules.stances).find(([, s]) => s.revealOnFire && s.immobile && s.openingFireMultiplier > 1)?.[0];
}

/** 伏撃が決まる地形か:伏撃の姿勢で隠れた部隊の見つかる距離が、撃ち始める距離より短い所(平地の伏撃は見破られる) */
/** 伏撃班が隠れられる地形の ID(地形だけで決まる。画面で地点を選ぶときに使う) */
export function ambushCoverTerrains(rules: SimContext["rules"]): string[] {
  const id = ambushStanceId(rules);
  const st = id ? rules.stances[id] : undefined;
  if (!st || st.holdFireBeyondM === undefined) return [];
  return Object.entries(rules.terrain)
    .filter(([, t]) => rules.detection.baseRangeM * t.concealment * st.signatureMultiplier * t.ambushCover < st.holdFireBeyondM!)
    .map(([tid]) => tid);
}

export function ambushCoverAt(p: { x: number; y: number }, ctx: Pick<SimContext, "rules" | "terrain">): boolean {
  const id = ambushStanceId(ctx.rules);
  const st = id ? ctx.rules.stances[id] : undefined;
  if (!st || st.holdFireBeyondM === undefined) return false;
  const terrain = ctx.rules.terrain[ctx.terrain.terrainAt(p)];
  if (!terrain) return false;
  return ctx.rules.detection.baseRangeM * terrain.concealment * st.signatureMultiplier * terrain.ambushCover < st.holdFireBeyondM;
}

/** 編制表の、指定した種類の装備品の人員100人あたりの数(人員で書いていない編制表は0) */
export function equipmentPerHundred(toe: SimContext["toes"]["toes"][string], categories: readonly string[]): number {
  let personnel = 0;
  let n = 0;
  for (const e of toe.elements) {
    if (e.personnel === undefined) continue;
    personnel += e.personnel * e.count;
    for (const c of categories) n += (e.categories?.[c] ?? 0) * e.count;
  }
  return personnel > 0 ? (n * 100) / personnel : 0;
}
