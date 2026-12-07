import { bandOverlap, crowdingCounts, stanceOf, terrainSpeed, type Band, type SideView, type SimContext, type Unit, type UnitOrder, type Vec2 } from "@brigade/sim-core";

/** 横へずらす刻み(帯の幅に対する割合)と、試す回数(左右交互) */
const STEP_SHARE = 0.6;
const TRIES = 8;
/** 見えている敵がこの距離の内にいる部隊は、居座りの横ずれをしない(阻止圏の中では横へ動けない) */
const ENEMY_NEAR_M = 1500;

/**
 * 密集を避ける(ルールパックの combat.crowding。ユーザー判断 2026-12):
 * 行き先で味方の帯と重なりすぎる命令は、行き先を帯の横へずらす。
 * 動かない部隊と、先に決めた命令の行き先を「置いた」ものとして、部隊の ID の順に1つずつ置いていく。
 * 重なって居座っている動かない部隊は、並行移動の距離だけ横へずれる命令を足す(指揮ポイントの残り room まで)。
 * 追撃(pursue)はずらさない。前衛と後衛の入れ替え(通り抜け)は行き先が重ならないので触らない
 */
export function spreadDestinations(orders: UnitOrder[], view: SideView, ctx: SimContext, room = Infinity): UnitOrder[] {
  const c = ctx.rules.combat.crowding;
  if (!c) return orders;
  const byId = new Map(orders.map((o) => [o.unitId, o]));
  const own = view.own.filter((u) => crowdingCounts(u as Unit, ctx)) as Unit[];
  const widthOf = (u: Unit) => {
    const w = ctx.toes.toes[u.toe]?.frontageM ?? 0;
    return w > 0 ? w : c.pointWidthM;
  };
  const dest = (o: UnitOrder | undefined) => (o && !o.pursue ? o.waypoints?.at(-1) : undefined);
  const facingAt = (u: Unit, o: UnitOrder, to: Vec2) =>
    o.facingOnArrival ?? (Math.hypot(to.x - u.pos.x, to.y - u.pos.y) > 1 ? (Math.atan2(to.x - u.pos.x, to.y - u.pos.y) * 180) / Math.PI : u.facing);
  const out = new Map<string, UnitOrder>();
  const placed: Band[] = [];
  // 丸める:鏡写しの配置で三角関数の誤差が比べ方を変えないように
  const overlapAt = (b: Band) => Math.round(placed.reduce((s, p) => s + bandOverlap(b, p, c.depthM), 0) * 1e6) / 1e6;
  const passable = (u: Unit, p: Vec2) => {
    const toe = ctx.toes.toes[u.toe];
    const mobility = toe?.amphibious ? "amphibious" : (toe?.supply.fuelPerKmT ?? 0) > 0 ? "vehicle" : "foot";
    return p.x >= 0 && p.y >= 0 && p.x <= ctx.terrain.widthM && p.y <= ctx.terrain.heightM && terrainSpeed(ctx.terrain.terrainAt(p), mobility, ctx) > 0;
  };
  /**
   * 帯の横へずらした候補(近い順、左右交互)。先に試す側は、away(離れたいもの)から遠い側。
   * 決まらなければ自軍の重心の側、それでも決まらなければ地図の真ん中から遠い側(どれも鏡写しにしても同じ側を選ぶ。右を先にすると東西で動きが変わる)
   */
  const center = { x: ctx.terrain.widthM / 2, y: ctx.terrain.heightM / 2 };
  const home = own.length ? { x: own.reduce((s, u) => s + u.pos.x, 0) / own.length, y: own.reduce((s, u) => s + u.pos.y, 0) / own.length } : center;
  const shifted = (b: Band, steps: number[], away: Vec2) => {
    const r = (b.facing * Math.PI) / 180;
    const lat = { x: Math.cos(r), y: -Math.sin(r) };
    const side = (p: Vec2) => lat.x * (b.pos.x - p.x) + lat.y * (b.pos.y - p.y);
    const s0 = side(away);
    const s1 = -side(home);
    const pref = Math.abs(s0) > 1 ? Math.sign(s0) : Math.abs(s1) > 1 ? Math.sign(s1) : side(center) < -1 ? -1 : 1;
    return steps.flatMap((d) => [pref * d, -pref * d]).map((d) => ({ ...b, pos: { x: b.pos.x + lat.x * d, y: b.pos.y + lat.y * d } }));
  };
  /** 帯に重なる置いた帯の重心(離れたいもの) */
  const crowdCentroid = (b: Band): Vec2 => {
    const hits = placed.filter((p) => bandOverlap(b, p, c.depthM) > 0);
    if (hits.length === 0) return b.pos;
    return { x: hits.reduce((s, p) => s + p.pos.x, 0) / hits.length, y: hits.reduce((s, p) => s + p.pos.y, 0) / hits.length };
  };
  const steps = (w: number) => Array.from({ length: TRIES }, (_, k) => (k + 1) * w * STEP_SHARE);
  // 見えている敵が近い部隊(阻止圏で横へ動けない)
  const seen = view.contacts.filter((k) => k.currentLevel > 0 && !k.destroyed);
  const nearEnemy = (p: Vec2) => seen.some((k) => Math.hypot(k.pos.x - p.x, k.pos.y - p.y) <= ENEMY_NEAR_M);
  // 死守・伏撃の部隊(動ける姿勢へ変える命令がなければ動けない)
  const immobile = (u: Unit, o: UnitOrder | undefined) => stanceOf(u, ctx.rules).immobile && (o?.stance === undefined || !!ctx.rules.stances[o.stance]?.immobile);
  const sorted = [...own].sort((a, b) => (a.id < b.id ? -1 : 1));
  // 1) 動かない部隊(命令がない・向きや姿勢だけの命令)。追撃の部隊は行き先が読めないので数えない。
  //    見えている敵の近くの部隊(阻止圏で横へ動けない)と、死守・伏撃の部隊はずらさない。
  //    重なって居座っている部隊は、並行移動の距離(陣地を失わない)だけ横へずれる(指揮ポイントが残っていれば)
  const shiftMax = ctx.rules.frontage.shiftMaxM ?? 0;
  for (const u of sorted) {
    const o = byId.get(u.id);
    if (o?.pursue || dest(o)) continue;
    const band: Band = { pos: u.pos, facing: u.facing, width: u.formation === "deployed" ? widthOf(u) : c.pointWidthM };
    let chosen = band;
    if (room > 0 && shiftMax > 0 && !u.routed && !nearEnemy(u.pos) && !immobile(u, o) && overlapAt(band) >= c.overlapThreshold) {
      // 陣地のある部隊は並行移動の距離まで。重なりがいちばん減る所(解けなくても次のターンに続ける)
      const reach = u.entrenchment > 0 ? [shiftMax / 2, shiftMax] : [...steps(band.width).filter((d) => d < shiftMax), shiftMax];
      let best = { b: band, v: overlapAt(band) };
      for (const b of shifted(band, reach, crowdCentroid(band))) {
        if (!passable(u, b.pos)) continue;
        const v = overlapAt(b);
        if (v < best.v) best = { b, v };
        if (v < c.overlapThreshold) break;
      }
      if (best.b !== band) {
        chosen = best.b;
        room--;
        out.set(u.id, { ...(o ?? { unitId: u.id }), waypoints: [{ ...best.b.pos }], facingOnArrival: u.facing });
      }
    }
    placed.push(chosen);
  }
  // 2) 動く部隊:行き先で重なれば、行き先を横へずらす
  for (const u of sorted) {
    const o = byId.get(u.id);
    const to = dest(o);
    if (!o || !to) continue;
    const band: Band = { pos: to, facing: facingAt(u, o, to), width: widthOf(u) };
    let chosen = band;
    if (overlapAt(band) >= c.overlapThreshold) {
      const b = shifted(band, steps(band.width), crowdCentroid(band)).find((b) => passable(u, b.pos) && overlapAt(b) < c.overlapThreshold);
      if (b) {
        chosen = b;
        out.set(u.id, { ...o, waypoints: [...o.waypoints!.slice(0, -1), b.pos] });
      }
    }
    placed.push(chosen);
  }
  if (out.size === 0) return orders;
  // 命令のなかった部隊の横ずれは、新しい命令として足す
  return [...orders.map((o) => out.get(o.unitId) ?? o), ...[...out.values()].filter((o) => !byId.has(o.unitId))];
}
