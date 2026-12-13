import { distanceKm, wingDef } from "./air.js";
import { campaignRulesId, campaignToes as campaignToesOf, type CampaignBattle, type CampaignEnv, type CampaignState } from "./campaign.js";
import type { CampaignDef } from "./schema.js";

/** 海戦に出る陸の航空隊の、盤上の航空隊の部隊1つ */
export interface LandAirUnit {
  id: string;
  side: string;
  wing: string;
  kind: "fighter" | "strike" | "scout";
  toe: string;
  /** この部隊の機数(編制表の機数 × strength) */
  planes: number;
  strength: number;
  airfield: { name: string; bearingDeg: number; distanceM: number };
}

/**
 * 海戦に出る陸の航空隊を、盤上の航空隊(空母の艦載機と同じ仕組み)の部隊に直す。航空隊の基地は地図の外の飛行場
 * (海域から見た方位と、戦役地図の上の距離)。機数 = 編隊の数 × 1編隊の機数 × 出す割合 を、編制表の機数ごとの部隊に分ける
 * (最後の1つは端数の戦力)。攻撃機のある航空隊には索敵機を1つ足す(機数には数えない)
 */
export function landAirUnits(def: CampaignDef, state: CampaignState, battle: CampaignBattle, env: CampaignEnv): LandAirUnit[] {
  const n = def.naval;
  if (!n) return [];
  const toes = campaignToesOf(def, env);
  const at = def.regions[battle.region]!;
  const out: LandAirUnit[] = [];
  for (const [side, ids] of Object.entries(battle.air ?? {})) {
    for (const wid of [...ids].sort()) {
      const w = state.wings?.[wid];
      const d = wingDef(def, wid);
      if (!w || !d) continue;
      const share = battle.airShare?.[wid] ?? 1;
      const base = def.regions[w.base]!;
      const deg = (Math.atan2(base.x - at.x, base.y - at.y) * 180) / Math.PI;
      const airfield = { name: base.name, bearingDeg: Math.round((deg + 360) % 360), distanceM: Math.max(1000, Math.round(distanceKm(def, w.base, battle.region) * 1000)) };
      const per = def.rules.air.airOps?.aircraftPerGroup ?? { fighter: n.landAir.aircraftPerGroup, strike: n.landAir.aircraftPerGroup };
      const kinds: ["fighter" | "strike", number][] = [
        ["fighter", w.fighters * share * per.fighter],
        ["strike", w.strike * share * per.strike],
      ];
      for (const [kind, total] of kinds) {
        const toe = d.navalToes?.[kind] ?? n.landAir[kind];
        const size = toes[toe]?.elements.reduce((t, e) => t + e.count, 0) ?? 0;
        if (size <= 0 || total < 0.5) continue;
        const planes = Math.round(total);
        const units = Math.ceil(planes / size);
        for (let i = 0; i < units; i++) {
          const p = Math.min(size, planes - i * size);
          out.push({ id: `${wid}~${kind === "fighter" ? "f" : "a"}${i + 1}`, side, wing: wid, kind, toe, planes: p, strength: Math.round((p / size) * 1000) / 1000, airfield });
        }
      }
      const scout = d.navalToes?.scout ?? n.landAir.scout;
      if (scout && w.strike * share > 0 && toes[scout]) out.push({ id: `${wid}~r1`, side, wing: wid, kind: "scout", toe: scout, planes: 0, strength: 1, airfield });
    }
  }
  return out;
}

/**
 * 海域での戦闘の戦術シナリオ(海戦。海だけの地図)。陣営の並びの先の陣営が西、後の陣営が東から、gapKm 離れて向かい合う。
 * 艦は1隻ずつの部隊で、艦隊の戦隊(艦の squadron)ごとに上級部隊にする。航空隊は母艦に載せて置く。勝敗は敵に与えた損耗(決定的 35%・限定 15%。仮置き)。
 * 天候は晴れのまま(曇ると航空隊が飛べないので、海戦の手触りを保つ)。空母のいない海戦は種で夜に始めることがあり(naval.nightShare)、海の局地のスコールを置く。ID は camp:戦役:段階:海域
 */
/** 制海の目標の円の半径(地図の短い辺に対する割合。仮置き) */
const SEA_CONTROL_RADIUS_SHARE = 0.25;
/** 地図に入る陸の地域を島として描くときの半径(m。形は種で揺らす。概略で、史実の島の形ではない) */
const ISLAND_RADIUS_M = 7000;
/** 島で埋めない所:艦の始めの位置のまわり・制海の目標の真ん中のまわり(m) */
const ISLAND_CLEAR_SHIP_M = 4000;
const ISLAND_CLEAR_CENTER_M = 5000;
/** 地域の地形の傾向 → 島の地形 */
const ISLAND_TERRAIN: Record<string, string> = { jungle: "jungle", mountains: "hill" };

/**
 * 海戦の地図に入る陸の地域(戦役の地域のうち、この海域から実際の方位と距離の所が地図の内にあるもの)を島として置き、名前を出す。
 * 艦の始めの位置のまわりと制海の目標の真ん中は海のまま
 */
export function navalLand(
  def: CampaignDef,
  battleRegion: string,
  W: number,
  H: number,
  cell: number,
  ships: { x: number; y: number }[],
  hash: (k: number) => number,
  terrainIds: Set<string>,
): { rows: string[]; legend: Record<string, string>; places: { name: string; x: number; y: number }[] } {
  const at = def.regions[battleRegion]!;
  const cx = (W * cell) / 2;
  const cy = (H * cell) / 2;
  const grid = Array.from({ length: H }, () => Array.from({ length: W }, () => "~"));
  const legend: Record<string, string> = { "~": "sea" };
  const chars: Record<string, string> = { plain: ".", jungle: "j", hill: "h" };
  const places: { name: string; x: number; y: number }[] = [];
  Object.entries(def.regions)
    .filter(([rid, r]) => rid !== battleRegion && !r.sea)
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .forEach(([, r], k) => {
      const px = cx + (r.x - at.x) * 1000;
      const py = cy + (r.y - at.y) * 1000;
      if (px < 2000 || px > W * cell - 2000 || py < 2000 || py > H * cell - 2000) return;
      places.push({ name: r.name.split(/[(（]/)[0]!, x: Math.round(px), y: Math.round(py) });
      const want = ISLAND_TERRAIN[r.biome] ?? "plain";
      const terrain = terrainIds.has(want) ? want : "plain";
      const ch = chars[terrain]!;
      legend[ch] = terrain;
      // 形:8つの向きの半径を種で揺らし、間はなめらかにつなぐ
      const lobes = Array.from({ length: 8 }, (_, i) => 0.6 + 0.6 * hash(500 + k * 11 + i));
      const reach = ISLAND_RADIUS_M * 1.2;
      const c0 = Math.max(0, Math.floor((px - reach) / cell));
      const c1 = Math.min(W - 1, Math.floor((px + reach) / cell));
      const r0 = Math.max(0, Math.floor((py - reach) / cell));
      const r1 = Math.min(H - 1, Math.floor((py + reach) / cell));
      for (let row = r0; row <= r1; row++) {
        for (let col = c0; col <= c1; col++) {
          const x = (col + 0.5) * cell;
          const y = (row + 0.5) * cell;
          const a = ((Math.atan2(y - py, x - px) / (2 * Math.PI) + 1) % 1) * 8;
          const i = Math.floor(a);
          const t = a - i;
          const lobe = lobes[i]! * (1 - t) + lobes[(i + 1) % 8]! * t;
          if (Math.hypot(x - px, y - py) > ISLAND_RADIUS_M * lobe) continue;
          if (Math.hypot(x - cx, y - cy) < ISLAND_CLEAR_CENTER_M) continue;
          if (ships.some((s) => Math.hypot(x - s.x, y - s.y) < ISLAND_CLEAR_SHIP_M)) continue;
          grid[H - 1 - row]![col] = ch; // 地図の行は北から書く
        }
      }
    });
  return { rows: grid.map((r) => r.join("")), legend, places };
}

export function navalBattleFile(def: CampaignDef, state: CampaignState, battle: CampaignBattle, env: CampaignEnv, seed: number): Record<string, unknown> {
  const n = def.naval;
  if (!n) throw new Error("この戦役には海戦の決まり(naval)がありません");
  const era = env.generator.eras[def.era];
  if (!era) throw new Error(`編成 "${def.era}" がありません`);
  const flat = (x: string | string[]) => (Array.isArray(x) ? x : [x]);
  const CELL = 1000;
  const sideIds = def.sides.map((s) => s.id);
  // 夜戦:空母のいない(艦上の航空隊が出ていない)海戦は、種で決まった割合を夜に始める(空母の海戦は昼)。夜は近くから(見えない間合いで)向かい合う
  const hash = (k: number) => {
    let h = (seed ^ Math.imul(k, 0x9e3779b1)) >>> 0;
    h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0;
    h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const landAir = landAirUnits(def, state, battle, env);
  // 空母か陸の攻撃機のいる海戦・艦隊への空襲は昼に始める
  const carriers = !!battle.airRaid || landAir.some((x) => x.kind === "strike") || sideIds.some((side) => (battle.sides[side]?.units ?? []).some((id) => state.units[id]?.base));
  const night = !carriers && hash(1) < n.nightShare;
  // 地図:空母・陸の攻撃機のいる海戦は艦載機の行動半径に合わせて広く、水上艦だけの海戦はそれより狭く
  const W = Math.round(carriers ? n.carrierWidthKm : n.widthKm);
  const H = Math.round(carriers ? n.carrierHeightKm : n.heightKm);
  const midX = (W * CELL) / 2;
  const half = Math.min(night ? n.nightGapKm : carriers ? n.carrierGapKm : n.gapKm, W - 10) * 500;
  // 種ごとに、両艦隊の南北の位置を少しずらす(毎回同じ形にならないように)
  const shift = ((seed % 21) - 10) * 1000;
  const units: Record<string, unknown>[] = [];
  // 表示名:艦隊の名前と編制表の名前の頭(「空母の戦隊」など)
  const toes = campaignToesOf(def, env);
  const nameOf = (id: string) => {
    const u = state.units[id]!;
    const f = def.formations.find((x) => x.id === u.formation)?.name ?? u.formation;
    return `${f}・${(toes[u.toe]?.name ?? u.toe).split("(")[0]}`;
  };
  // 戦隊:艦隊(戦役の師団・旅団の形)ごとに、艦の squadron の名前で分ける(省略は艦隊で1つ)。先に書いた艦が旗艦。
  // 戦隊は縦に間を空けて並べ、戦隊の中は旗艦の後ろへ 600m 間隔の一列(単縦陣の持ち場)に置く。航空隊は母艦に載せる
  const formations: Record<string, { name: string; side: string; parent?: string; units: string[] }> = {};
  sideIds.forEach((side, i) => {
    const x0 = i === 0 ? midX - half : midX + half;
    const facing = i === 0 ? 90 : 270;
    const back = i === 0 ? -1 : 1;
    const ids = battle.sides[side]?.units ?? [];
    const groups = new Map<string, { fleet: string; ships: string[] }>();
    for (const id of ids) {
      const u = state.units[id]!;
      if (u.base) continue;
      const key = `${u.formation}:${u.squadron ?? ""}`;
      if (!groups.has(key)) groups.set(key, { fleet: u.formation, ships: [] });
      groups.get(key)!.ships.push(id);
    }
    const list = [...groups.entries()];
    list.forEach(([key, g], k) => {
      // 戦隊の間は 8km(戦隊が多ければ地図に収まるまで詰める)。地図の縁から 3km の内に置く
      const gap = Math.min(8000, (H * CELL - 6000) / Math.max(1, list.length));
      const y = Math.min(H * CELL - 3000, Math.max(3000, (H * CELL) / 2 + (i === 0 ? shift : -shift) + (k - (list.length - 1) / 2) * gap));
      g.ships.forEach((id, m) => {
        const u = state.units[id]!;
        units.push({ id, side, name: nameOf(id), toe: u.toe, x: x0 + 500 + back * m * 600, y: y + 500, facing, strength: Math.max(0.01, u.strength), morale: u.morale, ammo: u.ammo, fuel: u.fuel, training: u.training });
      });
      const fleetName = def.formations.find((x) => x.id === g.fleet)?.name ?? g.fleet;
      const sq = key.split(":")[1];
      formations[`${g.fleet}:${sq || "main"}`] = { name: sq ? `${fleetName}・${sq}` : fleetName, side, parent: g.fleet, units: g.ships };
      formations[g.fleet] ??= { name: fleetName, side, units: [] };
    });
    for (const id of ids) {
      const u = state.units[id]!;
      if (!u.base) continue;
      const carrier = units.find((x) => x.id === u.base);
      if (!carrier) continue;
      units.push({ id, side, name: nameOf(id), toe: u.toe, x: carrier.x, y: carrier.y, facing, strength: Math.max(0.01, u.strength), morale: u.morale, fuel: u.fuel, training: u.training, air: { baseId: u.base } });
      formations[u.formation]?.units.push(id);
    }
  });
  // スコールは種で置く(決まった種で同じ戦場になる)
  const darkTurns = night ? [{ from: 1, to: Math.max(1, Math.round((n.nightHours * 60) / n.turnMinutes)) }] : [];
  const squalls = Array.from({ length: n.squalls }, (_, i) => ({
    x: Math.round(W * CELL * (0.25 + 0.5 * hash(10 + i * 3))),
    y: Math.round(H * CELL * (0.15 + 0.7 * hash(11 + i * 3))),
    radiusM: Math.round(2500 + 2500 * hash(12 + i * 3)),
  }));
  // 陸の航空隊:地図の外の飛行場から飛ぶ盤上の航空隊(陣営ごとに「陸の航空隊」の上級部隊、航空隊ごとにその下)
  for (const x of landAir) {
    const d = wingDef(def, x.wing)!;
    units.push({ id: x.id, side: x.side, name: `${d.name}${x.kind === "scout" ? "(索敵)" : ""}`, toe: x.toe, facing: 0, strength: x.strength, air: { airfield: x.airfield } });
    const top = `${x.side}~landair`;
    formations[top] ??= { name: "陸の航空隊", side: x.side, units: [] };
    formations[`${x.wing}~wing`] ??= { name: d.name, side: x.side, parent: top, units: [] };
    formations[`${x.wing}~wing`]!.units.push(x.id);
  }
  const region = def.regions[battle.region]!;
  // 近くの陸の地域を島に(ブーゲンビル沖の海戦ならショートランド・ブインなど)
  const ships = units.filter((u) => !u.air && typeof u.x === "number").map((u) => ({ x: u.x as number, y: u.y as number }));
  const land = navalLand(def, battle.region, W, H, CELL, ships, hash, new Set(Object.keys(env.packs.rules[campaignRulesId(def, env)]?.terrain ?? {})));
  const date = state.history.length ? state.history[state.history.length - 1]!.date : def.calendar.startDate;
  return {
    id: `camp:${def.id}:${state.stage}:${battle.region}`,
    name: `${region.name}の${battle.airRaid ? "空襲" : night ? "夜戦" : "海戦"}`,
    description: `戦役「${def.name}」の段階 ${state.stage} の海戦(${date} ごろ)。${region.name}の制海権を争う。自動で作った海の戦場(近くの陸の地域は概略の島)`,
    notes: "戦役の海戦(packages/campaign/src/naval.ts)。配置・勝敗の閾値は仮置き",
    packs: { rules: campaignRulesId(def, env), branches: env.generator.eras[def.era]?.branches ?? env.generator.branches, weapons: [...flat(era.weapons), ...n.weapons], toe: [...flat(era.toe), ...n.toe] },
    sides: def.sides.map((s) => ({ id: s.id, name: s.name })),
    time: { turnSeconds: n.turnMinutes * 60, stepSeconds: 60, startHour: night ? n.nightStartHour : 6 },
    map: { cellSizeM: CELL, legend: land.legend, rows: land.rows, ...(land.places.length ? { places: land.places } : {}) },
    roads: { nodes: {}, edges: [] },
    rules: {
      maxTurns: Math.max(1, Math.round((n.hours * 60) / n.turnMinutes)),
      darkTurns,
      squalls,
      objectives: battle.airRaid ? [] : [{ id: "sea-control", name: `${region.name}の制海`, x: Math.round(midX), y: Math.round((H * CELL) / 2), radiusM: Math.round(Math.min(W, H) * CELL * SEA_CONTROL_RADIUS_SHARE), weight: 1, initialHolder: null }],
      // 勝敗(ユーザー判断):制海=地図の真ん中の海を終わりに押さえていれば限定的、押さえていて敵の損耗が自軍の2倍以上か敵を35%削れば決定的。
      // 押さえていなくても、敵を35%削るか損耗が敵の半分以下なら限定的。艦隊への空襲(航空隊は海を押さえない)は削った分だけで決める
      victory: Object.fromEntries(
        sideIds.map((s) => [
          s,
          battle.airRaid
            ? { decisive: { required: [], minWeight: 0, minEnemyLoss: 0.35 }, limited: { required: [], minWeight: 0, minEnemyLoss: 0.15 } }
            : {
                conditions: [
                  { id: "sea", type: "hold", objective: "sea-control", points: 2 },
                  { id: "ratio", type: "lossRatio", max: 0.5, points: 2 },
                  { id: "crush", type: "enemyLoss", min: 0.35, points: 2 },
                ],
                decisive: { minPoints: 4, requires: ["sea"] },
                limited: { minPoints: 2, requires: [] },
                urgency: 0,
              },
        ]),
      ),
      commandPoints: {},
      weather: { initial: "clear", changeChancePerHour: 0, minHoursBetweenChanges: 0, improveChance: 0.5 },
      air: {},
      reinforcements: [],
      // 艦隊への空襲:空襲する陣営は、戦略の偵察で見つけた艦隊の位置を始めから知っていて、触接機・沿岸監視員の報告で見失わない
      // (広い海で索敵からやり直さない。往路の数時間で艦隊が動いても、攻撃隊は今の位置へ向かえる)
      ...(battle.airRaid && battle.attacker
        ? (() => {
            const raided = sideIds
              .filter((side) => side !== battle.attacker)
              .flatMap((side) => (battle.sides[side]?.units ?? []).filter((id) => !state.units[id]?.base).map((unitId) => ({ side: battle.attacker!, unitId })));
            return { knownAtStart: raided, shadowed: raided };
          })()
        : {}),
      // 脱出路:自陣営の後ろの地図の端(先の陣営は西、後の陣営は東)。始めから開いていて、端に着いた艦は撤退できる(撤退した陣営は負け)
      escapeRoutes: sideIds.map((side, i) => ({
        side,
        edge: i === 0 ? "west" : "east",
        depthM: n.escapeDepthKm * 1000,
        x: i === 0 ? 0 : W * CELL,
        y: (H * CELL) / 2,
        fromTurn: 1,
      })),
    },
    units,
    depots: [],
    formations,
  };
}
