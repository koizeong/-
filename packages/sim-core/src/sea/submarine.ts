import { z } from "zod";
import type { SimContext } from "../context.js";
import { distance } from "../geometry.js";
import type { Rng } from "../rng.js";
import type { Unit } from "../unit.js";

/**
 * 潜水艦(docs/research/submarines.md の4)。深さは浮上・潜望鏡深度・深深度の3つ。潜っている間は電池を使い、浮上すれば充電する。
 * 対潜戦はユーザー判断で簡単に:対潜の艦(編制表の ship.asw)が探信儀の届く距離の内で、遅く走っていれば確率で探知し、近ければ爆雷で攻める。
 * 数値はルールパックの naval.submarines(どれも仮置き)
 */
export const SubmarineRulesSchema = z.object({
  notes: z.string().optional(),
  /** 浮上 ⇔ 潜望鏡深度、潜望鏡深度 ⇔ 深深度を変えるのにかかる時間(分) */
  diveMinutes: z.number().min(0).default(1),
  deepMinutes: z.number().min(0).default(2),
  /** 潜望鏡深度の潜水艦を目で見つける距離の倍率(潜望鏡と航跡)。電探では見えない */
  periscopeSignature: z.number().min(0).max(1).default(0.1),
  /** 浮上している潜水艦の見つかりやすさの倍率(艦影が小さい) */
  surfacedSignature: z.number().min(0).max(1).default(0.5),
  battery: z
    .object({
      /** 電池の減り方:低速(艦級の lowKnots)を1として、速さの比のこの乗の割合で減る */
      drainExponent: z.number().min(1).default(2),
      /** 浮上して空から満タンまでの時間(時間) */
      rechargeHours: z.number().positive().default(6),
      /** 電池がこれを下回ると深深度に潜れない(浮上か潜望鏡深度まで) */
      deepBelow: z.number().min(0).max(1).default(0.05),
    })
    .default({}),
  sonar: z
    .object({
      /** 探信儀・聴音機の届く距離(m) */
      rangeM: z.number().positive().default(2000),
      /** 対潜の艦がこの速さ(ノット)より速いと探知できない */
      maxKnots: z.number().positive().default(15),
      /** 届く距離の内で、1分に探知する見込み(近いほど上がる:距離 0 で chancePerMin、届く距離の端で半分) */
      chancePerMin: z.number().min(0).max(1).default(0.15),
      /** 深深度の潜水艦を探知する見込みの倍率 */
      deepMultiplier: z.number().min(0).max(1).default(0.6),
      /** 探知が続く時間(分)。この間は位置が分かる */
      contactMinutes: z.number().positive().default(10),
    })
    .default({}),
  /** 魚雷を撃つと、雷跡と発射の位置から、敵の陣営に位置がこの時間(分)知られる */
  revealMinutes: z.number().min(0).default(10),
  depthCharge: z
    .object({
      /** 位置の分かった潜水艦のこの距離(m)の内で攻撃する */
      attackRangeM: z.number().positive().default(600),
      /** 1隻の対潜の艦が続けて攻撃する間隔(分) */
      intervalMinutes: z.number().positive().default(5),
      /** 1回の攻撃の撃沈の見込み(1942年初めの記録で約3%。docs/research/submarines.md の3)と、損傷の見込み・損傷1回で失う戦力 */
      kill: z.number().min(0).max(1).default(0.03),
      damage: z.number().min(0).max(1).default(0.25),
      damageStrength: z.number().min(0).max(1).default(0.15),
      /** 損傷がこの回数に達すると、潜っていられず浮上する(それからは潜れない) */
      surfaceAfter: z.number().int().positive().default(3),
      /** 深深度の潜水艦への攻撃の見込みの倍率 */
      deepMultiplier: z.number().min(0).max(1).default(0.7),
    })
    .default({}),
});
export type SubmarineRules = z.infer<typeof SubmarineRulesSchema>;

export type SubDepth = "surface" | "periscope" | "deep";
export const SUB_DEPTHS: readonly SubDepth[] = ["surface", "periscope", "deep"];

/** 潜水艦の状態(ユニットの sub) */
export interface SubState {
  depth: SubDepth;
  /** 命じた深さ(今の深さと違えば変えている途中) */
  target: SubDepth;
  /** 次の深さに着くまでの残り(秒) */
  changeSec: number;
  /** 電池(0〜1) */
  battery: number;
  /** 陣営ごとの、位置が分かっている刻限(秒。探信儀の探知・雷撃で知られた) */
  contact: Record<string, number>;
  /** 今の刻みで位置が分かっている陣営(refreshSubContacts が contact から作る。探知の判定に使う) */
  known?: string[];
  /** 爆雷で受けた損傷の回数 */
  damage: number;
  /** 損傷で潜れなくなった */
  cannotDive?: boolean;
}

/** 対潜の艦の状態(ユニットの asw):残りの爆雷の攻撃の回数と、次に攻撃できる時刻(秒) */
export interface AswState {
  left: number;
  readyAt: number;
}

export function isSubmarine(u: Pick<Unit, "toe">, ctx: Pick<SimContext, "toes">): boolean {
  return ctx.toes.toes[u.toe]?.ship?.type === "submarine";
}

/** 潜っている(潜望鏡深度か深深度) */
export function submerged(u: Pick<Unit, "sub">): boolean {
  return !!u.sub && u.sub.depth !== "surface";
}

export function initialSubState(depth: SubDepth = "periscope"): SubState {
  return { depth, target: depth, changeSec: 0, battery: 1, contact: {}, damage: 0 };
}

/** 艦の速さの上限(m/秒):潜っている潜水艦の水中の速さと、シナリオの上限(曳航中など)の小さいほう。なければ Infinity */
export function speedCapMps(u: Unit, ctx: SimContext): number {
  return Math.min(u.maxSpeedMps ?? Infinity, submergedSpeedCapMps(u, ctx));
}

/** 潜水艦の速さの上限(m/秒)。浮上していれば上限なし(Infinity) */
export function submergedSpeedCapMps(u: Unit, ctx: SimContext): number {
  if (!submerged(u)) return Infinity;
  const spec = ctx.toes.toes[u.toe]?.ship?.submarine;
  if (!spec) return Infinity;
  if ((u.sub?.battery ?? 0) <= 0) return 0;
  return (spec.submergedKnots * 1852) / 3600;
}

/** 深さを命じる(潜れない・電池が足りない深さは、届く深さまで) */
export function orderDepth(u: Unit, to: SubDepth, ctx: SimContext): void {
  const s = u.sub;
  const rules = ctx.rules.naval?.submarines;
  if (!s || !rules) return;
  let t = to;
  if (s.cannotDive) t = "surface";
  else if (t === "deep" && s.battery < rules.battery.deepBelow) t = "periscope";
  if (s.target === t) return;
  s.target = t;
  s.changeSec = 0;
}

/** 次の深さ(1段ずつ変える) */
function nextDepth(from: SubDepth, to: SubDepth): SubDepth {
  const a = SUB_DEPTHS.indexOf(from);
  const b = SUB_DEPTHS.indexOf(to);
  return SUB_DEPTHS[a + Math.sign(b - a)]!;
}

/**
 * 1刻みの潜水艦の深さと電池。深さは1段ずつ diveMinutes・deepMinutes かけて変わる。
 * 潜っていれば電池が (速さ ÷ 低速)^drainExponent の割合で減り、尽きれば浮上する。浮上していれば充電する。返り値は深さが変わったときの出来事
 */
export function stepSubmarine(u: Unit, dt: number, ctx: SimContext): { from: SubDepth; to: SubDepth; forced?: "battery" | "damage" } | null {
  const s = u.sub;
  const rules = ctx.rules.naval?.submarines;
  const spec = ctx.toes.toes[u.toe]?.ship?.submarine;
  if (!s || !rules || !spec) return null;
  let forced: "battery" | "damage" | undefined;
  // 電池
  if (s.depth === "surface") s.battery = Math.min(1, s.battery + dt / (rules.battery.rechargeHours * 3600));
  else {
    const knots = Math.max((u.speedMps ?? 0) * 1.943844, 0);
    const rate = Math.max(1, knots / spec.lowKnots) ** rules.battery.drainExponent;
    s.battery = Math.max(0, s.battery - (dt * rate) / (spec.batteryHours * 3600));
    if (s.battery <= 0 && s.target !== "surface") {
      s.target = "surface";
      s.changeSec = 0;
      forced = "battery";
    }
  }
  if (s.cannotDive && s.target !== "surface") {
    s.target = "surface";
    s.changeSec = 0;
    forced = "damage";
  }
  if (s.depth === s.target) return null;
  const next = nextDepth(s.depth, s.target);
  const need = (next === "deep" || s.depth === "deep" ? rules.deepMinutes : rules.diveMinutes) * 60;
  s.changeSec += dt;
  if (s.changeSec < need) return null;
  const from = s.depth;
  s.depth = next;
  s.changeSec = 0;
  return { from, to: next, ...(forced ? { forced } : {}) };
}

/** 陣営 side に位置が分かっている(探信儀の探知か雷撃で知られた) */
export function subKnownTo(u: Pick<Unit, "sub">, side: string, t: number): boolean {
  return (u.sub?.contact[side] ?? -Infinity) >= t;
}

/** 刻みの始めに、位置の分かっている陣営を作り直す(探知の判定は時刻を持たないため) */
export function refreshSubContacts(units: readonly Unit[], t: number): void {
  for (const u of units) if (u.sub) u.sub.known = Object.entries(u.sub.contact).filter(([, until]) => until >= t).map(([side]) => side);
}

/** 雷撃で位置が知られる */
export function revealSubmarine(u: Unit, enemySides: readonly string[], t: number, ctx: SimContext): void {
  const rules = ctx.rules.naval?.submarines;
  if (!u.sub || !rules) return;
  for (const side of enemySides) u.sub.contact[side] = Math.max(u.sub.contact[side] ?? -Infinity, t + rules.revealMinutes * 60);
  refreshSubContacts([u], t);
}

/** 見る側から見た、潜水艦の見つかりやすさの倍率(目で見る距離に掛ける)。0 なら目では見えない */
export function subSignature(target: Unit, ctx: SimContext): number {
  const rules = ctx.rules.naval?.submarines;
  if (!target.sub || !rules) return 1;
  if (target.sub.depth === "surface") return rules.surfacedSignature;
  if (target.sub.depth === "periscope") return rules.periscopeSignature;
  return 0;
}

/**
 * 対潜戦の出来事(霧のため、相手の本当の ID は載せない):
 * sonarContact=対潜の艦(unitId)が潜水艦を探知した、depthChargeAttack=対潜の艦(unitId)が爆雷で攻撃した(撃沈は浮いてきた油と破片で分かる。ほかは分からない)、
 * depthCharged=潜水艦(unitId)が爆雷の攻撃を受けた(結果)
 */
export type AswEvent =
  | { t: number; unitId: string; type: "sonarContact" }
  | { t: number; unitId: string; type: "depthChargeAttack"; sunk: boolean }
  | { t: number; unitId: string; type: "depthCharged"; result: "miss" | "damaged" | "sunk" | "forcedUp" };

/**
 * 対潜戦の1刻み(簡単な決まり)。敵の潜っている潜水艦ごとに:
 * 1. 探知:対潜の艦(ship.asw)が探信儀の届く距離の内で、maxKnots 以下で走っていれば、1分あたり chancePerMin(距離で半分まで下がる・深深度は倍率)で探知し、
 *    その陣営に contactMinutes の間、位置が分かる
 * 2. 爆雷:位置の分かった潜水艦の attackRangeM の内にいる対潜の艦は、intervalMinutes ごとに攻撃する(撃沈・損傷の見込み。損傷が重なると浮上)
 */
export function stepAsw(units: readonly Unit[], t: number, dt: number, ctx: SimContext, rng: Rng): AswEvent[] {
  const rules = ctx.rules.naval?.submarines;
  if (!rules) return [];
  const events: AswEvent[] = [];
  const subs = units.filter((u) => u.sub && u.strength > 0 && submerged(u));
  if (subs.length === 0) return events;
  const hunters = units.filter((u) => u.strength > 0 && ctx.toes.toes[u.toe]?.ship?.asw && !u.sub);
  for (const sub of subs) {
    const deep = sub.sub!.depth === "deep";
    for (const h of hunters) {
      if (h.side === sub.side) continue;
      const d = distance(h.pos, sub.pos);
      // 1. 探知
      const knots = (h.speedMps ?? 0) * 1.943844;
      if (d <= rules.sonar.rangeM && knots <= rules.sonar.maxKnots && !subKnownTo(sub, h.side, t)) {
        const p = rules.sonar.chancePerMin * (1 - 0.5 * (d / rules.sonar.rangeM)) * (deep ? rules.sonar.deepMultiplier : 1);
        if (rng.next() < 1 - (1 - p) ** (dt / 60)) {
          sub.sub!.contact[h.side] = t + rules.sonar.contactMinutes * 60;
          refreshSubContacts([sub], t);
          events.push({ t, unitId: h.id, type: "sonarContact" });
        }
      }
      // 2. 爆雷
      if (!subKnownTo(sub, h.side, t) || d > rules.depthCharge.attackRangeM) continue;
      const asw = (h.asw ??= { left: ctx.toes.toes[h.toe]!.ship!.asw!.depthCharges, readyAt: 0 });
      if (asw.left <= 0 || asw.readyAt > t) continue;
      asw.left -= 1;
      asw.readyAt = t + rules.depthCharge.intervalMinutes * 60;
      const k = deep ? rules.depthCharge.deepMultiplier : 1;
      const roll = rng.next();
      let result: "miss" | "damaged" | "sunk" | "forcedUp" = "miss";
      if (roll < rules.depthCharge.kill * k) {
        sub.strength = 0;
        result = "sunk";
      } else if (roll < (rules.depthCharge.kill + rules.depthCharge.damage) * k) {
        sub.sub!.damage += 1;
        sub.strength = Math.max(0, sub.strength - rules.depthCharge.damageStrength);
        result = "damaged";
        if (sub.strength <= 0) result = "sunk";
        else if (sub.sub!.damage >= rules.depthCharge.surfaceAfter) {
          sub.sub!.cannotDive = true;
          sub.sub!.target = "surface";
          sub.sub!.changeSec = 0;
          result = "forcedUp";
        }
      }
      events.push({ t, unitId: h.id, type: "depthChargeAttack", sunk: result === "sunk" });
      events.push({ t, unitId: sub.id, type: "depthCharged", result });
      if (sub.strength <= 0) break;
    }
  }
  return events;
}
