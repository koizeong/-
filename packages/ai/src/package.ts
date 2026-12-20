import { distance, type SideView, type SimContext, type UnitOrder, type Vec2 } from "@brigade/sim-core";

type Own = SideView["own"][number];
type StrikeOrder = Extract<NonNullable<UnitOrder["air"]>, { kind: "strike" }>;

/**
 * 攻撃隊(PKG3。docs/air-missions.md の15):このターンに同じ目標へ出す攻撃機・戦闘機の攻撃の命令を、
 * 同じ母艦・飛行場の隊ごとに1つの攻撃隊の命令へまとめる。母艦の上で集まり、いちばん遅い隊に合わせて一緒に進む。
 * まとめられるのは攻撃機を1隊以上含む2隊以上。隊ごとに決めた任務(反跳爆撃・誘導弾攻撃など)は隊の「詳しく」に残す。
 * 経路が行動半径の2倍に収まらない隊は、今までどおり単独で出す(命令ごと弾かれないように)。
 * 決まりの上では基地から 30km の内の隊まで入れられるが、AI は同じ基地の隊だけにする:いくつもの空母の急降下爆撃隊を
 * 1つにまとめると、見えている1隻へ同じ時に入って沈めすぎ、残りの爆弾が無駄になった(ミッドウェー。同じ文書の16)
 */
export function asPackages(out: UnitOrder[], view: SideView, ctx: SimContext): UnitOrder[] {
  const pr = ctx.rules.airGroups?.package;
  if (!pr) return out;
  const own = new Map(view.own.map((u) => [u.id, u]));
  const basePos = (g: Own): Vec2 | undefined => (g.air?.baseId !== undefined ? own.get(g.air.baseId)?.pos : g.air?.basePos);
  const roleOf = (g: Own) => ctx.toes.toes[g.toe]?.air?.role;
  // 目標ごとの、待機中の攻撃機・戦闘機の攻撃の命令
  const byTarget = new Map<string, { o: UnitOrder; a: StrikeOrder; g: Own; base: Vec2 }[]>();
  for (const o of out) {
    const a = o.air;
    const g = own.get(o.unitId);
    if (a?.kind !== "strike" || !g || g.air?.status !== "ready") continue;
    const role = roleOf(g);
    const base = basePos(g);
    if ((role !== "strike" && role !== "fighter") || !base) continue;
    const list = byTarget.get(a.target) ?? [];
    list.push({ o, a, g, base });
    byTarget.set(a.target, list);
  }
  const replaced = new Map<string, UnitOrder | null>();
  for (const [target, list] of byTarget) {
    const at = view.contacts.find((c) => c.contactId === target)?.pos;
    if (!at) continue;
    const left = [...list].sort((p, q) => Number(roleOf(q.g) === "strike") - Number(roleOf(p.g) === "strike") || (p.g.id < q.g.id ? -1 : 1));
    while (left.length) {
      const lead = left[0]!;
      if (roleOf(lead.g) !== "strike") break;
      const rally = lead.base;
      const fits = (x: (typeof left)[number]) => {
        if (distance(x.base, rally) > Math.min(SAME_BASE_M, pr.joinRadiusM)) return false;
        const r = ctx.toes.toes[x.g.toe]!.air!.radiusM;
        return distance(x.base, rally) + distance(rally, at) + distance(at, x.base) <= r * 2;
      };
      const near = left.filter((x) => x === lead || fits(x));
      for (const m of near) left.splice(left.indexOf(m), 1);
      if (!fits(lead)) continue;
      for (const members of speedBands(
        near,
        (x) => ctx.toes.toes[x.g.toe]!.air!.speedMpm,
        (x) => roleOf(x.g) === "strike",
      )) {
        if (members.length < 2) continue;
        const lead = members[0]!;
        replaced.set(lead.g.id, {
          ...lead.o,
          air: {
            kind: "package",
            target,
            members: members.map((m) => ({
              id: m.g.id,
              ...(m.a.aircraft !== undefined ? { aircraft: m.a.aircraft } : {}),
              ...(m.a.mission !== undefined ? { mission: m.a.mission } : {}),
              ...(m.a.altitude !== undefined ? { altitude: m.a.altitude } : {}),
            })),
            // 主目標だけ(「近くの艦へ選び直す」より、ミッドウェーの AI 同士で米が史実に近かった。同じ文書の16)
            roe: {
              targets: "primary",
              fighters: "escort",
              abort: "none",
            },
          },
        });
        for (const m of members) if (m !== lead) replaced.set(m.g.id, null);
      }
    }
  }
  if (replaced.size === 0) return out;
  return out.flatMap((o) => {
    if (!replaced.has(o.unitId) || o.air?.kind !== "strike") return [o];
    const r = replaced.get(o.unitId)!;
    return r ? [r] : [];
  });
}

/** 同じ基地とみなす距離(m。同じ母艦・飛行場) */
const SAME_BASE_M = 1000;

/** 攻撃隊は、いちばん遅い隊の速さで飛ぶ。これより遅い攻撃機は別の攻撃隊にする(速い隊を遅い隊に縛らない) */
const SPEED_BAND = 0.85;

/**
 * 攻撃機を速さの帯に分ける(速い順に、帯の先頭の SPEED_BAND 倍までを同じ帯に)。戦闘機はいちばん遅い帯の護衛に付ける
 * (雷撃機など遅い隊ほど護衛が要る)。帯ごとに先頭は攻撃機
 */
export function speedBands<T>(xs: T[], speed: (x: T) => number, strike: (x: T) => boolean): T[][] {
  const strikes = xs.filter(strike).sort((p, q) => speed(q) - speed(p));
  const bands: T[][] = [];
  for (const x of strikes) {
    const b = bands[bands.length - 1];
    if (b && speed(x) >= speed(b[0]!) * SPEED_BAND) b.push(x);
    else bands.push([x]);
  }
  if (bands.length) bands[bands.length - 1]!.push(...xs.filter((x) => !strike(x)));
  return bands;
}
