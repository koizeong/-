import { pathLength, searchPlan, type OwnUnitView, type SearchPlan, type SideView } from "@brigade/sim-core";
import type { ScenarioInfo } from "@brigade/protocol";
import { useState } from "react";
import { isAir, isShip, type Game } from "./game.js";
import { unitLabel as label } from "./names.js";
import { TaskForceControls, taskForceName } from "./TaskForce.js";
import { PackageControls, packageLeadOf } from "./AirPackage.js";

/**
 * 海戦のある戦闘の自軍の一覧。艦は1隻ずつの部隊だが、ふだんは戦隊ごとに動かすので、一覧も戦隊(任務部隊の下の群)ごとにまとめる。
 * - 戦隊の行を押すと、その戦隊(旗艦)を選ぶ。▸ で艦の一覧(浮力・火災・浸水)を開く。艦を戦隊から離すのは戦隊の欄の「切り離す」
 * - 航空隊は母艦ごと・陸の飛行場ごとにまとめ、いつも見せる(出撃の命令をいちばんよく出すので)
 * - 陸の部隊(島の守備隊など)は最後にまとめる
 */
const AIR_STATUS_SHORT: Record<string, string> = {
  ready: "待機",
  spotting: "発艦待ち",
  outbound: "進撃中",
  attacking: "攻撃中",
  returning: "帰投中",
  rearming: "積み直し",
  cap: "直衛中",
  searching: "索敵中",
};

/** 1つの戦隊(と、そこを離れた艦)の要約 */
function shipNote(u: OwnUnitView): string {
  const h = u.hull;
  const bits: string[] = [`浮力 ${Math.round(u.strength * 100)}%`];
  if (h && h.fire >= 0.05) bits.push("火災");
  if (h && h.floodPort + h.floodStbd >= 0.05) bits.push("浸水");
  if (u.detached) bits.push("離脱");
  return bits.join("・");
}

/** 任務部隊の中の戦隊の様子(基準・持ち場・突撃中) */
function tfNote(id: string, top: string, view: SideView, info: ScenarioInfo): string {
  const tf = view.taskForces?.[top];
  if (!tf?.disposition) return "";
  if (tf.guide === id) return "基準・";
  const m = tf.members[id];
  if (!m) return "持ち場外・";
  const role = info.fleet?.taskForces?.roles.find((r) => r.id === m.role)?.name ?? m.role;
  return m.sortie ? `${role}・突撃中・` : `${role}・`;
}

/** 航空隊の機数(編制表の機数 × 戦力) */
/**
 * 母艦が発着艦できない理由(火災が大きい・飛行甲板の穴・大破)。使えれば undefined。
 * sim-core の deckClosed と carrierOpsMinStrength と同じ境(試合の情報の fleet.deckLimits)
 */
export function deckBlockedReason(airGroup: OwnUnitView, view: SideView, info: ScenarioInfo): string | undefined {
  const baseId = airGroup.air?.baseId;
  if (baseId === undefined) return undefined;
  const base = view.own.find((x) => x.id === baseId);
  if (!base || !isShip(base)) return undefined;
  const lim = info.fleet?.deckLimits;
  if (!lim) return undefined;
  const name = label(base.id);
  const fire = base.hull?.fire ?? base.shipDamage?.fire ?? 0;
  if (lim.maxFire !== undefined && fire > lim.maxFire) return `${name}は炎上中(火災 ${Math.round(fire * 100)}%)で発艦できません`;
  if (lim.flightDeckOpsMax !== undefined && (base.hull?.flightDeck ?? 0) > lim.flightDeckOpsMax) return `${name}は飛行甲板に穴が開いていて発艦できません(応急でふさぐまで)`;
  if (lim.minStrength !== undefined && base.strength < lim.minStrength) return `${name}は大破していて発艦できません`;
  return undefined;
}

export function aircraftOf(u: OwnUnitView, info: ScenarioInfo): number {
  const full = info.fleet?.airToes[u.toe]?.aircraft ?? 0;
  return Math.round(full * u.strength);
}

export function FleetUnitList({ game }: { game: Game }) {
  const { s } = game;
  const info = s.info!;
  const view = s.view!;
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const toggle = (k: string) => setOpen((p) => ({ ...p, [k]: !p[k] }));
  const own = [...view.own].filter((u) => u.strength > 0).sort((a, b) => (a.id < b.id ? -1 : 1));
  const byId = new Map(own.map((u) => [u.id, u]));
  const squadrons = Object.entries(view.squadrons ?? {}).filter(([, sq]) => sq.side === info.mySide && sq.ships.some((x) => byId.has(x)));
  const inSquadron = new Set(squadrons.flatMap(([, sq]) => sq.ships));
  const ships = own.filter((u) => isShip(u));
  const air = own.filter((u) => isAir(u));
  const land = own.filter((u) => !isShip(u) && !isAir(u));
  // 戦隊がないとき(前の仕組みの戦闘)は、上級部隊ごとにまとめる
  const loose = ships.filter((u) => !inSquadron.has(u.id));
  // 上級部隊の木:戦隊の親(任務部隊)ごとに見出しを置く
  const parentOf = (fid: string) => info.formations[fid]?.parent;
  const groups = new Map<string, [string, SideView["squadrons"] extends infer T ? (T extends Record<string, infer V> ? V : never) : never][]>();
  // 退避群(落伍艦の心得で自動で退く艦)は、陣営で1つの折りたたんだ欄にまとめる
  const retiring = squadrons.filter(([, sq]) => sq.retiring);
  for (const [id, sq] of squadrons) {
    if (sq.retiring) continue;
    // 任務部隊に入っている戦隊はその任務部隊の下に。戦隊を離れた艦(上級部隊ではない、1隻の戦隊)は「戦隊を離れた艦」、
    // 任務部隊を使う戦闘で、どの任務部隊にも入っていない戦隊は「独立の戦隊」
    const tfOf = Object.entries(view.taskForces ?? {}).find(([, t]) => t.side === info.mySide && t.squadrons.includes(id))?.[0];
    const top = tfOf ?? (!info.formations[id] ? "~detached" : view.taskForces ? "~independent" : (parentOf(id) ?? ""));
    groups.set(top, [...(groups.get(top) ?? []), [id, sq]]);
  }
  const retiringShips = retiring.flatMap(([, sq]) => sq.ships.map((x) => byId.get(x)).filter((x): x is OwnUnitView => !!x));
  const airByBase = new Map<string, OwnUnitView[]>();
  for (const u of air) {
    const key = u.air?.baseId ?? (u.air?.airfield ? `field:${u.air.airfield.name}` : "land");
    airByBase.set(key, [...(airByBase.get(key) ?? []), u]);
  }
  const selectedSquadron = squadrons.find(([, sq]) => s.selected !== null && sq.ships.includes(s.selected))?.[0];
  return (
    <section data-testid="fleet-list">
      <h3>自軍</h3>
      {[...groups.entries()].map(([top, list]) => (
        <div key={top || "none"} className="fleet-group">
          {top && (
            <div className="fleet-head">
              {top === "~detached" ? "戦隊を離れた艦" : top === "~independent" ? "独立の戦隊" : view.taskForces?.[top] ? taskForceName(top, info) : (info.formations[top]?.name ?? label(top))}
              {view.taskForces?.[top] && info.fleet?.taskForces && (
                <button
                  className={`link tf-open ${open[`tf:${top}`] ? "on" : ""}`}
                  data-testid={`tf-open-${top}`}
                  title="任務部隊の命令(配備・基準の戦隊・役割・針路・速力)"
                  onClick={() => toggle(`tf:${top}`)}
                >
                  {open[`tf:${top}`] ? "▾ 任務部隊の命令" : "▸ 任務部隊の命令"}
                  {view.taskForces[top]!.disposition ? `(${info.fleet.taskForces.dispositions.find((d) => d.id === view.taskForces![top]!.disposition)?.name ?? ""})` : ""}
                  {s.seaOrders[top] ? " ●" : ""}
                </button>
              )}
            </div>
          )}
          {open[`tf:${top}`] && view.taskForces?.[top] && <TaskForceControls game={game} id={top} />}
          <ul className="units">
            {list.map(([id, sq]) => {
              const alive = sq.ships.map((x) => byId.get(x)).filter((x): x is OwnUnitView => !!x);
              const flag = alive[0];
              if (!flag) return null;
              const name = info.formations[id]?.name ?? label(id);
              const hurt = alive.filter((x) => x.strength < 0.7).length;
              return (
                <li key={id} className={`fleet-sq ${selectedSquadron === id ? "sel" : ""}`} data-testid={`fleet-sq-${id}`}>
                  <div className="fleet-row" onClick={() => game.select(flag.id)} title="押すと、この戦隊に命令します">
                    <button
                      className="link fold"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggle(id);
                      }}
                      title="艦の一覧を開く・閉じる"
                      data-testid={`fleet-fold-${id}`}
                    >
                      {open[id] ? "▾" : "▸"}
                    </button>
                    <span>{name}</span>
                    <span className="muted">
                      {tfNote(id, top, view, info)}
                      {alive.length}隻{hurt ? `(損傷 ${hurt})` : ""}
                      {s.seaOrders[id] ? " ●" : ""}
                    </span>
                  </div>
                  {open[id] && (
                    <ul className="units ships">
                      {alive.map((u) => (
                        <li key={u.id} className={s.selected === u.id ? "sel" : ""} onClick={() => game.select(u.id)} data-testid={`unit-${u.id}`}>
                          <span>{label(u.id)}</span>
                          <span className="muted">{shipNote(u)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      {retiringShips.length > 0 && (
        <div className="fleet-group retiring" data-testid="fleet-retiring">
          <div className="fleet-head fleet-row" onClick={() => toggle("~retiring")} title="落伍・戦列を離れた艦。落伍艦の心得で、命令しなくても脱出路(なければ敵から離れる向き)へ退き、着けば戦場を去ります(負けにはなりません)。艦を選んで命令すると、手で指揮する戦隊に戻ります">
            <button className="link fold" data-testid="fleet-fold-retiring">
              {open["~retiring"] ? "▾" : "▸"}
            </button>
            <span>退避中</span>
            <span className="muted">{retiringShips.length}隻(心得で自動)</span>
          </div>
          {open["~retiring"] && (
            <ul className="units ships">
              {retiringShips.map((u) => (
                <li key={u.id} className={s.selected === u.id ? "sel" : ""} onClick={() => game.select(u.id)} data-testid={`unit-${u.id}`}>
                  <span>{label(u.id)}</span>
                  <span className="muted">{shipNote(u)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {loose.length > 0 && (
        <ul className="units">
          {loose.map((u) => (
            <li key={u.id} className={s.selected === u.id ? "sel" : ""} onClick={() => game.select(u.id)} data-testid={`unit-${u.id}`}>
              <span>{label(u.id)}</span>
              <span className="muted">{shipNote(u)}</span>
            </li>
          ))}
        </ul>
      )}
      {air.length > 0 && (
        <div className="fleet-group" data-testid="fleet-air">
          <div className="fleet-head">航空隊</div>
          {[...airByBase.entries()].map(([base, list]) => (
            <div key={base}>
              <div className="muted fleet-base">{base === "land" ? "陸の飛行場" : base.startsWith("field:") ? fieldLabel(list[0]!) : `${label(base)}${byId.has(base) ? "" : "(沈没)"}`}</div>
              <ul className="units">
                {list.map((u) => (
                  <li key={u.id} className={s.selected === u.id ? "sel" : ""} onClick={() => game.select(u.id)} data-testid={`unit-${u.id}`}>
                    <span>{label(u.id)}</span>
                    <span className="muted">
                      {aircraftOf(u, info)}機・{AIR_STATUS_SHORT[u.air?.status ?? "ready"] ?? ""}
                      {s.orders[u.id] ? " ●" : ""}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
      {land.length > 0 && (
        <div className="fleet-group">
          <div className="fleet-head">陸の部隊</div>
          <ul className="units">
            {land.map((u) => (
              <li key={u.id} className={s.selected === u.id ? "sel" : ""} onClick={() => game.select(u.id)} data-testid={`unit-${u.id}`}>
                <span>{label(u.id)}</span>
                <span className="muted">
                  {Math.round(u.strength * 100)}%{s.orders[u.id] ? " ●" : ""}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

/** 出す機数の下書き(航空隊ID → 機数)。命令を出す前に決めておき、地図を押して命令を作るときに添える */
export const airSendDraft = new Map<string, number>();

/** 航空隊ごとに選んだ任務プリセットと「詳しく」の値(地図を押したときの命令に使う。docs/air-missions.md) */
export interface AirMissionDraft {
  mission?: string | undefined;
  altitude?: "low" | "medium" | "high" | undefined;
  /** 区域の哨戒の半径(m) */
  radiusM?: number;
  /** 扇の索敵の開き(度)と線の数 */
  arcDeg?: number;
  lines?: number;
  /** 進入の向き・直衛に残す割合・追う距離(m)・即時待機の半径(m)(AIR2。協同攻撃は攻撃隊へ組み込んだ) */
  approach?: "beam" | "direct" | undefined;
  capShare?: number | undefined;
  pursuitM?: number | undefined;
  alertRadiusM?: number | undefined;
  /** 経路・区域の索敵の経由点(Shift+クリックで足す)と区域の半径(m) */
  route?: { x: number; y: number }[] | undefined;
  areaRadiusM?: number | undefined;
}
export const ALERT_RADIUS_M = 60000;
export const airMissionDraft = new Map<string, AirMissionDraft>();
export const PATROL_RADIUS_M = 20000;
export const SECTOR_ARC_DEG = 60;
export const AREA_SEARCH_RADIUS_M = 40000;

type AirMission = NonNullable<NonNullable<ScenarioInfo["fleet"]>["airMissions"]>[number];

/** この航空隊に出せる任務プリセット(役割の合うもの) */
export function missionsFor(u: OwnUnitView, info: ScenarioInfo): AirMission[] {
  const spec = info.fleet?.airToes[u.toe];
  if (!spec) return [];
  const radar = spec.role === "scout";
  return (info.fleet?.airMissions ?? []).filter((m) => {
    if (m.roles && !m.roles.includes(spec.role)) return false;
    // 兵装のいる任務は、その兵装を積んでいるか積み替えられる隊だけ
    if (m.loadout && spec.ordnance !== m.loadout && !spec.loadouts?.some((l) => l.kind === m.loadout)) return false;
    // 機の装備のいる任務(AIR3):誘導弾・対電波放射源の誘導弾・電子妨害・給油・夜
    if (m.missile && !spec.missiles) return false;
    if (m.sead && !spec.antiRadiation) return false;
    if (m.jam) return !!spec.jammer;
    if (m.tanker) return !!spec.tanker;
    if (m.night && !spec.night) return false;
    // 急降下爆撃のできない中爆・重爆(編制表の air.diveCapable)
    if (m.dive && spec.noDive) return false;
    // 妨害の機・給油機はほかの任務に出さない
    if (spec.jammer || spec.tanker) return false;
    // 索敵機は攻撃・戦闘哨戒に出せない
    if (spec.role === "scout" && (m.kind === "strike" || m.armedRecon)) return false;
    // 区域の哨戒・直衛の索敵機は早期警戒機だけ(画面では出さない。サーバーが弾く)
    if (radar && (m.kind === "patrol" || m.kind === "cap")) return false;
    return true;
  });
}

/**
 * 地図を押したときの航空隊の命令:敵の印なら攻撃、海なら索敵。選んだ任務が区域の哨戒なら押した所を真ん中の哨戒、扇の索敵なら扇。
 * 任務の形の合わない押し方(攻撃の任務で海を押すなど)は、任務なしの前の命令
 */
export function airOrderAt(u: OwnUnitView, target: string | undefined, point: { x: number; y: number }, info: ScenarioInfo, aircraft: number | undefined) {
  const d = airMissionDraft.get(u.id) ?? {};
  const m = info.fleet?.airMissions?.find((x) => x.id === d.mission);
  const extra = aircraft !== undefined ? { aircraft } : {};
  const with_ = (kind: string) => (m && m.kind === kind ? { mission: m.id, ...(d.altitude ? { altitude: d.altitude } : {}) } : {});
  if (target !== undefined)
    return {
      kind: "strike" as const,
      target,
      ...extra,
      ...with_("strike"),
      ...(d.approach ? { approach: d.approach } : {}),
      ...(d.capShare ? { capShare: d.capShare } : {}),
    };
  if (m?.kind === "patrol") return { kind: "patrol" as const, area: point, radiusM: d.radiusM ?? PATROL_RADIUS_M, ...extra, ...with_("patrol"), ...(d.pursuitM ? { pursuitM: d.pursuitM } : {}) };
  if (m?.kind === "search") {
    const route = d.route?.length ? { route: d.route } : {};
    if (m.shape === "route") return { kind: "search" as const, point, ...route, ...extra, ...with_("search") };
    if (m.shape === "area") return { kind: "search" as const, point, area: { radiusM: d.areaRadiusM ?? AREA_SEARCH_RADIUS_M }, ...route, ...extra, ...with_("search") };
    return { kind: "search" as const, point, sector: { arcDeg: d.arcDeg ?? SECTOR_ARC_DEG, ...(d.lines !== undefined ? { lines: d.lines } : {}) }, ...extra, ...with_("search") };
  }
  return { kind: "search" as const, point, ...extra };
}

/** 扇の索敵の線の先(サーバーの applyAirOrder と同じ割り方) */
export function sectorPoints(home: { x: number; y: number }, point: { x: number; y: number }, arcDeg: number, lines: number): { x: number; y: number }[] {
  const dir = (Math.atan2(point.x - home.x, point.y - home.y) * 180) / Math.PI;
  const range = Math.hypot(point.x - home.x, point.y - home.y);
  return Array.from({ length: lines }, (_, i) => {
    const rad = ((dir - arcDeg / 2 + (arcDeg * (i + 0.5)) / lines) * Math.PI) / 180;
    return { x: home.x + Math.sin(rad) * range, y: home.y + Math.cos(rad) * range };
  });
}

/** 時刻の表示(戦闘の始めからの秒 → 時:分) */
type Clock = (sec: number) => string;

/** 直衛で守るものの位置:部隊か、戦隊・任務部隊の隷下の空母(なければ最初の艦)。サーバーの capAnchor と同じ決め方 */
export function capAnchorPos(over: string, view: SideView, info: ScenarioInfo): { x: number; y: number } | undefined {
  const direct = view.own.find((x) => x.id === over && x.strength > 0);
  if (direct) return direct.pos;
  if (!info.formations[over]) return undefined;
  const members = new Set<string>();
  const visit = (id: string, d: number) => {
    const f = info.formations[id];
    if (!f || d > 16) return;
    for (const u of f.units) members.add(u);
    for (const [cid, c] of Object.entries(info.formations)) if (c.parent === id) visit(cid, d + 1);
  };
  visit(over, 0);
  const ships = view.own.filter((x) => members.has(x.id) && x.strength > 0 && isShip(x) && !x.detached);
  return (ships.find((x) => info.fleet?.shipToes[x.toe]?.carrier) ?? ships[0])?.pos;
}

const DIRS = ["北", "北東", "東", "南東", "南", "南西", "西", "北西"];
/** 地図の外の飛行場の見出し(名前・方角・距離) */
export function fieldLabel(u: OwnUnitView): string {
  const f = u.air?.airfield;
  if (!f) return "陸の飛行場";
  return `${f.name}(地図の外・${DIRS[Math.round((((f.bearingDeg % 360) + 360) % 360) / 45) % 8]} ${Math.round(f.distanceM / 1000)}km)`;
}

/** 航空隊の基地の位置(母艦か陸の飛行場) */
function basePosOf(u: OwnUnitView, view: SideView): { x: number; y: number } | undefined {
  const a = u.air;
  if (!a) return undefined;
  if (a.baseId !== undefined) return view.own.find((x) => x.id === a.baseId && x.strength > 0)?.pos;
  return a.basePos;
}

export interface SortiePlan {
  kind: "strike" | "cap" | "search";
  from: { x: number; y: number };
  to: { x: number; y: number };
  home: { x: number; y: number };
  launchAt: number;
  arriveAt: number;
  leaveAt: number;
  homeAt: number;
  readyAt: number;
  /** 行動半径を越える */
  outOfRange: boolean;
  /** 陸の飛行場から(発艦ではなく離陸) */
  land: boolean;
  /** 区域の哨戒の半径(m) */
  areaM?: number;
  /** 制空の円の半径(区域の哨戒の円か、守る範囲を決めた上空直衛の円。m)と厚さ(CAP1) */
  coverM?: number;
  thickness?: number;
  /** 扇の索敵の線の先 */
  fan?: { x: number; y: number }[];
  /** 経路・区域の索敵の道筋(線ごと。基地は含まない)と、往復の後にまだ飛べる道のり(m) */
  path?: { x: number; y: number }[][];
  rangeLeftM?: number;
  /** 区域の索敵の円の真ん中(道筋の終わりと違う) */
  areaCenter?: { x: number; y: number };
  /** 任務プリセットの名前・高さ */
  mission?: string;
  altitude?: "low" | "medium" | "high";
}

export const ALTITUDE_NAME: Record<string, string> = { low: "低空", medium: "中高度", high: "高高度" };

/** 制空の厚さの段(CAP1。sim-core の coverageGrade と同じ区切り) */
export const COVERAGE_NAME = { thick: "厚い", normal: "普通", thin: "薄い" } as const;
export function coverageGradeOf(t: number): keyof typeof COVERAGE_NAME {
  return t >= 1.5 ? "thick" : t >= 0.5 ? "normal" : "thin";
}
/** 制空の厚さ = 機数 ÷ 基準の機数 × (基準の半径 ÷ 半径)²(ルールパックの airGroups.coverage。なければ出さない) */
export function coverageThicknessOf(info: ScenarioInfo, aircraft: number, radiusM: number): number | undefined {
  const cv = info.fleet?.coverage;
  if (!cv || !(radiusM > 0)) return undefined;
  return (aircraft / cv.refAircraft) * (cv.refRadiusM / radiusM) ** 2;
}
export function coverageText(t: number): string {
  return `厚さ ${COVERAGE_NAME[coverageGradeOf(t)]}(${t < 10 ? t.toFixed(1) : Math.round(t)})`;
}
/** 円の上にいる機数:交代の任務で機数を決めなければ、交代の割合ずつ。ほかは出す機数 */
export function onStationAircraft(u: OwnUnitView, info: ScenarioInfo, aircraft: number | undefined, missionId: string | undefined): number {
  const all = aircraftOf(u, info);
  const rotate = info.fleet?.airMissions?.find((m) => m.id === missionId)?.rotate;
  if (aircraft !== undefined) return Math.min(all, aircraft);
  return rotate !== undefined ? Math.max(1, Math.min(all, Math.ceil(all * rotate))) : all;
}

/**
 * 地図のドラッグで引いた制空の円の命令(CAP2)。区域の哨戒・制空(交代・全力)は押した所が真ん中・引いた距離が半径。
 * 半径は「詳しく」の値にも残す(次に押しただけのときに使う)
 */
export function patrolOrderWithRadius(u: OwnUnitView, center: { x: number; y: number }, radiusM: number, info: ScenarioInfo, aircraft: number | undefined) {
  const d = airMissionDraft.get(u.id) ?? {};
  airMissionDraft.set(u.id, { ...d, radiusM });
  return airOrderAt(u, undefined, center, info, aircraft);
}

/** 上空直衛の守る範囲をドラッグで決めた命令(CAP2):守るもの(戦隊)から引いた距離が追う距離 */
export function capOrderWithRadius(u: OwnUnitView, over: string, pursuitM: number, info: ScenarioInfo, aircraft: number | undefined) {
  const d = airMissionDraft.get(u.id) ?? {};
  airMissionDraft.set(u.id, { ...d, pursuitM });
  const cap = missionsFor(u, info).find((m) => m.kind === "cap");
  return { kind: "cap" as const, over, pursuitM, ...(cap ? { mission: cap.id } : {}), ...(cap && d.altitude ? { altitude: d.altitude } : {}), ...(aircraft !== undefined ? { aircraft } : {}) };
}

/** 選んだ任務が区域の円(区域の哨戒・制空)か */
export function patrolMissionChosen(u: OwnUnitView, info: ScenarioInfo): boolean {
  const id = airMissionDraft.get(u.id)?.mission;
  return info.fleet?.airMissions?.find((m) => m.id === id)?.kind === "patrol";
}

/** 選んだ索敵の形(扇・経路・区域)。索敵の任務を選んでいなければ undefined */
export function searchShapeChosen(u: OwnUnitView, info: ScenarioInfo): "sector" | "route" | "area" | undefined {
  const id = airMissionDraft.get(u.id)?.mission;
  const m = info.fleet?.airMissions?.find((x) => x.id === id);
  return m?.kind === "search" ? (m.shape ?? "sector") : undefined;
}

/** 区域の索敵の円をドラッグで決めた命令 */
export function areaSearchOrderWithRadius(u: OwnUnitView, center: { x: number; y: number }, radiusM: number, info: ScenarioInfo, aircraft: number | undefined) {
  const d = airMissionDraft.get(u.id) ?? {};
  airMissionDraft.set(u.id, { ...d, areaRadiusM: radiusM });
  return airOrderAt(u, undefined, center, info, aircraft);
}

/**
 * 索敵の道筋の見込み(sim-core の searchPlanFor と同じ:往復で行動半径の2倍まで、区域は待機中の隊なら線に分ける)。
 * 給油機の延びは見ない
 */
export function searchPlanOf(u: OwnUnitView, o: { point: { x: number; y: number }; route?: { x: number; y: number }[]; area?: { radiusM: number }; aircraft?: number }, view: SideView, info: ScenarioInfo): SearchPlan | null {
  const spec = info.fleet?.airToes[u.toe];
  const home = basePosOf(u, view);
  if (!spec || !home) return null;
  const now = aircraftOf(u, info);
  const n = Math.min(o.aircraft ?? now, now);
  const lanes = o.area && u.air?.status === "ready" ? Math.max(1, Math.min(n, info.fleet?.searchMaxLines ?? 6)) : 1;
  const from = u.air && ["outbound", "attacking", "cap", "searching"].includes(u.air.status) ? u.pos : home;
  return searchPlan(from, o.point, o.route, o.area?.radiusM, lanes, spec.visionM ?? info.fleet?.defaultVisionM ?? 30000, 2 * spec.radiusM);
}

/**
 * 経路・区域の索敵の経由点を足す(Shift+クリック)。往復が行動半径の2倍を超える点は足さずに理由を返す。
 * 下書きの命令があれば、その道筋にも足す
 */
export function addSearchWaypoint(u: OwnUnitView, p: { x: number; y: number }, view: SideView, info: ScenarioInfo, order: { kind: string; point?: { x: number; y: number } } | undefined): { route: { x: number; y: number }[] } | { error: string } {
  const d = airMissionDraft.get(u.id) ?? {};
  const max = info.fleet?.searchMaxWaypoints ?? 8;
  const route = [...(d.route ?? []), { x: p.x, y: p.y }];
  if (route.length > max) return { error: `経由点は ${max} までです` };
  // 終わりの点がまだなければ、足した点を終わりと見て往復を測る
  const end = order?.kind === "search" && order.point ? order.point : p;
  const plan = searchPlanOf(u, { point: end, route: order?.kind === "search" && order.point ? route : route.slice(0, -1) }, view, info);
  if (plan?.routeTooLong) return { error: "そこまでは往復で航続が足りません" };
  airMissionDraft.set(u.id, { ...d, route });
  return { route };
}

/** 道筋の往復のあと、まだ飛べる道のり(m)。区域の索敵は掃き方を打ち切るので出さない */
export function searchRangeLeft(u: OwnUnitView, o: { point: { x: number; y: number }; route?: { x: number; y: number }[]; area?: { radiusM: number } }, view: SideView, info: ScenarioInfo): number | undefined {
  const spec = info.fleet?.airToes[u.toe];
  const home = basePosOf(u, view);
  if (!spec || !home || o.area) return undefined;
  const pts = [...(o.route ?? []), o.point];
  return 2 * spec.radiusM - pathLength(home, pts) - Math.hypot(pts[pts.length - 1]!.x - home.x, pts[pts.length - 1]!.y - home.y);
}

/**
 * 航空隊の出撃の見込み(下書きの命令か、飛んでいる今の任務)。sim-core の airSortieTimes と同じ式で、基地はいまの位置のままとみる
 */
type PlanOrder = { kind: string; target?: string; over?: string; point?: { x: number; y: number }; area?: { x: number; y: number } | { radiusM: number }; route?: { x: number; y: number }[]; radiusM?: number; pursuitM?: number; sector?: { arcDeg: number; lines?: number }; aircraft?: number; mission?: string; altitude?: "low" | "medium" | "high" };
export function sortiePlan(u: OwnUnitView, order: { air?: PlanOrder } | undefined, view: SideView, info: ScenarioInfo): SortiePlan | null {
  const fleet = info.fleet;
  const spec = fleet?.airToes[u.toe];
  const a = u.air;
  if (!fleet || !spec || !a) return null;
  const home = basePosOf(u, view);
  if (!home) return null;
  const speed = (spec.speedMpm ?? 3000) / 60;
  const strikeMin = fleet.strikeMinutes ?? 10;
  const capMin = fleet.capMinutes ?? 120;
  const turn = fleet.turnaroundMinutes;
  const now = view.time;
  const o = order?.air;
  const airborne = ["outbound", "attacking", "cap", "searching"].includes(a.status);
  let kind: SortiePlan["kind"];
  let to: { x: number; y: number } | undefined;
  let areaM: number | undefined;
  let coverM: number | undefined;
  let onStation = aircraftOf(u, info);
  let fan: { x: number; y: number }[] | undefined;
  let path: { x: number; y: number }[][] | undefined;
  let rangeLeftM: number | undefined;
  let areaCenter: { x: number; y: number } | undefined;
  let missionId: string | undefined;
  let altitude: SortiePlan["altitude"];
  if (o && o.kind !== "return" && o.kind !== "rearm" && o.kind !== "package") {
    kind = o.kind === "patrol" ? "cap" : (o.kind as SortiePlan["kind"]);
    to = o.kind === "strike" ? view.contacts.find((c) => c.contactId === o.target)?.pos : o.kind === "cap" ? capAnchorPos(o.over!, view, info) : o.kind === "patrol" ? (o.area as { x: number; y: number }) : o.point;
    if (o.kind === "patrol") areaM = o.radiusM;
    // 経路・区域の索敵:道筋(sim-core と同じ作り方)
    const sArea = o.kind === "search" && o.area && "radiusM" in o.area ? o.area : undefined;
    if (o.kind === "search" && o.point && (o.route?.length || sArea)) {
      const sp = searchPlanOf(u, { point: o.point, ...(o.route ? { route: o.route } : {}), ...(sArea ? { area: sArea } : {}), ...(o.aircraft !== undefined ? { aircraft: o.aircraft } : {}) }, view, info);
      if (sp) path = sp.lanes;
      if (sArea) {
        areaM = sArea.radiusM;
        areaCenter = o.point;
      }
      rangeLeftM = searchRangeLeft(u, { point: o.point, ...(o.route ? { route: o.route } : {}), ...(sArea ? { area: sArea } : {}) }, view, info);
    }
    coverM = o.kind === "patrol" ? o.radiusM : o.kind === "cap" ? o.pursuitM : undefined;
    onStation = onStationAircraft(u, info, o.aircraft, o.mission);
    if (o.kind === "search" && o.sector && to) {
      const n = Math.min(o.aircraft ?? aircraftOf(u, info), aircraftOf(u, info));
      const lines = Math.max(1, Math.min(o.sector.lines ?? n, fleet.searchMaxLines ?? 6, n));
      if (lines > 1) fan = sectorPoints(home, to, o.sector.arcDeg, lines);
    }
    missionId = o.mission;
    altitude = o.altitude ?? fleet.airMissions?.find((m) => m.id === o.mission)?.altitude;
  } else if (airborne) {
    kind = a.status === "cap" ? "cap" : a.status === "searching" ? "search" : "strike";
    to = a.status === "cap" ? (a.area ? a.area.center : a.overId ? capAnchorPos(a.overId, view, info) : undefined) : a.point;
    if (a.status === "cap" && a.area) areaM = coverM = a.area.radiusM;
    // 索敵の残りの経由点
    if (a.status === "searching" && a.point && a.route?.length) path = [[a.point, ...a.route]];
    missionId = a.mission;
    altitude = a.altitude;
  } else return null;
  if (!to) return null;
  const from = airborne ? u.pos : home;
  const launchWait = airborne ? 0 : a.status === "spotting" ? (a.launchInSec ?? 0) : (fleet.launchMinutes ?? 0) * 60;
  const launchAt = now + launchWait;
  // 経路・区域の索敵は、いちばん長い線の道筋の終わりで引き返す
  const longest = path ? path.reduce((b, l) => (pathLength(from, l) > pathLength(from, b) ? l : b), path[0]!) : undefined;
  if (longest && kind === "search") to = longest[longest.length - 1]!;
  const arriveAt = a.status === "attacking" ? now : launchAt + (longest && kind === "search" ? pathLength(from, longest) : Math.hypot(to.x - from.x, to.y - from.y)) / speed;
  const leaveAt =
    kind === "strike" ? (a.status === "attacking" ? now + (a.attackLeftSec ?? 0) : arriveAt + strikeMin * 60) : kind === "cap" ? (a.status === "cap" && a.untilSec !== undefined ? a.untilSec : arriveAt + capMin * 60) : arriveAt;
  const homeAt = leaveAt + Math.hypot(home.x - to.x, home.y - to.y) / speed;
  const mission = missionId !== undefined ? fleet.airMissions?.find((m) => m.id === missionId)?.name : undefined;
  return {
    kind,
    from,
    to,
    home,
    launchAt,
    arriveAt,
    leaveAt,
    homeAt,
    readyAt: homeAt + turn * 60,
    outOfRange: path ? (rangeLeftM ?? 0) < 0 : Math.hypot(to.x - home.x, to.y - home.y) > spec.radiusM,
    land: a.baseId === undefined,
    ...(areaM !== undefined ? { areaM } : {}),
    ...(coverM !== undefined ? { coverM, ...(coverageThicknessOf(info, onStation, coverM) !== undefined ? { thickness: coverageThicknessOf(info, onStation, coverM)! } : {}) } : {}),
    ...(fan ? { fan } : {}),
    ...(path ? { path } : {}),
    ...(rangeLeftM !== undefined ? { rangeLeftM } : {}),
    ...(areaCenter ? { areaCenter } : {}),
    ...(mission ? { mission } : {}),
    ...(altitude ? { altitude } : {}),
  };
}

/** 見込みの文 */
export function sortieLines(p: SortiePlan, clock: Clock, status: string): string[] {
  const out: string[] = [];
  if (status === "ready" || status === "spotting") out.push(`${p.land ? "離陸" : "発艦"} ${clock(p.launchAt)}`);
  if (status !== "attacking" && status !== "cap") out.push(`${p.kind === "cap" ? "直衛の位置に着く" : p.kind === "search" ? (p.path ? "道筋を飛び終えて引き返す" : "索敵の地点に着く") : "目標に着く"} ${clock(p.arriveAt)}`);
  if (p.path) out.push(p.path.length > 1 ? `${p.path.length}本の線に分けて円を掃く(届かない所は打ち切る)` : `経由点 ${p.path[0]!.length - 1}つ`);
  if (p.rangeLeftM !== undefined) out.push(p.rangeLeftM >= 0 ? `往復の後の航続の余り ${Math.round(p.rangeLeftM / 1000)}km` : `航続が ${Math.round(-p.rangeLeftM / 1000)}km 足りません(弾かれます)`);
  if (p.kind === "strike") out.push(`攻撃を終えて引き返す ${clock(p.leaveAt)}`);
  if (p.kind === "cap") out.push(`燃料の限りで引き返す ${clock(p.leaveAt)}`);
  if (p.coverM !== undefined) out.push(`制空の円 半径 ${Math.round(p.coverM / 1000)}km${p.thickness !== undefined ? `・${coverageText(p.thickness)}` : ""}`);
  out.push(`帰着 ${clock(p.homeAt)}`);
  out.push(`積み直しが済み再出撃できる ${clock(p.readyAt)}`);
  return out;
}

/** 艦の欄(陸の隊形・陣地・補給・制圧・疲労は艦にないので出さない) */
export function ShipStatus({ u }: { u: OwnUnitView }) {
  const h = u.hull;
  const flood = h ? h.floodPort + h.floodStbd : 0;
  const kt = u.speedMps !== undefined ? Math.round((u.speedMps * 3600) / 1852) : undefined;
  return (
    <div className="ship-status" data-testid="ship-status">
      <Gauge name="浮力" value={u.strength} />
      <Gauge name="士気" value={u.morale} />
      <p className="muted">
        {kt !== undefined ? `速力 ${kt}ノット` : ""}
        {h && h.fire >= 0.02 ? `・火災 ${Math.round(h.fire * 100)}%` : ""}
        {h && flood >= 0.02 ? `・浸水 ${Math.round(flood * 100)}%` : ""}
        {u.detached ? "・戦隊を離れている" : ""}
      </p>
    </div>
  );
}

function Gauge({ name, value, text }: { name: string; value: number; text?: string }) {
  return (
    <div className="bar">
      <span>{name}</span>
      <div className="track">
        <div className="fill" style={{ width: `${Math.round(Math.max(0, Math.min(1, value)) * 100)}%`, background: value < 0.5 ? "#c0392b" : "#3a7d44" }} />
      </div>
      <span className="num">{text ?? `${Math.round(value * 100)}%`}</span>
    </div>
  );
}

const AIR_ROLE: Record<string, string> = { fighter: "戦闘機", strike: "攻撃機", scout: "索敵機" };
const AIR_STATUS: Record<string, string> = {
  ready: "待機(発進できる)",
  spotting: "甲板に並べて発艦を待っている",
  outbound: "目標へ向かっている",
  attacking: "攻撃中",
  returning: "帰投中",
  rearming: "積み直し中",
  cap: "上空直衛",
  searching: "索敵中",
};

/** 航空隊の欄:機数・今の様子・出撃の見込み・命令(出す機数・直衛の戦隊・帰投) */
export function AirGroupControls({ game, u, clock }: { game: Game; u: OwnUnitView; clock: Clock }) {
  const { s } = game;
  const info = s.info!;
  const view = s.view!;
  const fleet = info.fleet!;
  const spec = fleet.airToes[u.toe]!;
  const a = u.air!;
  const order = s.orders[u.id];
  const mission = order?.air;
  const planning = s.phase === "planning";
  const now = aircraftOf(u, info);
  const send = mission && mission.kind !== "return" && mission.kind !== "rearm" && mission.kind !== "package" ? (mission.aircraft ?? now) : now;
  const plan = sortiePlan(u, order, view, info);
  // 母艦が炎上・甲板の穴で発艦できない
  const deckBlocked = deckBlockedReason(u, view, info);
  // 攻撃隊に入っている(編成中・命令済み)隊は、1隊ずつの出撃の欄を出さない
  const inPkg = !!packageLeadOf(u.id, s);
  const setSend = (n: number) => {
    const v = Math.max(1, Math.min(now, Math.round(n)));
    if (mission && mission.kind !== "return" && mission.kind !== "rearm" && mission.kind !== "package") game.setOrder(u.id, { air: { ...mission, ...(v < now ? { aircraft: v } : { aircraft: undefined }) } as never });
    else {
      if (v < now) airSendDraft.set(u.id, v);
      else airSendDraft.delete(u.id);
      setDraftSend(v);
    }
  };
  const [draftSend, setDraftSend] = useState<number | undefined>(airSendDraft.get(u.id));
  const want = draftSend !== undefined && draftSend < now ? draftSend : undefined;
  const withSend = <T extends object>(o: T) => (mission && mission.kind !== "return" && mission.kind !== "rearm" && mission.kind !== "package" && mission.aircraft !== undefined ? { ...o, aircraft: mission.aircraft } : want !== undefined ? { ...o, aircraft: want } : o);
  // 直衛に出せる戦隊・任務部隊(自陣営の艦の上級部隊)
  const squadronIds = Object.entries(view.squadrons ?? {}).filter(([, sq]) => sq.side === info.mySide).map(([id]) => id);
  const tops = [...new Set(squadronIds.map((id) => info.formations[id]?.parent).filter((x): x is string => !!x))];
  const capChoices = [...tops, ...squadronIds].filter((id) => info.formations[id] && capAnchorPos(id, view, info));
  const capNow = mission?.kind === "cap" ? mission.over : a.status === "cap" ? a.overId : undefined;
  // 任務プリセット(docs/air-missions.md)
  const missions = missionsFor(u, info);
  const [md, setMd] = useState<AirMissionDraft>(airMissionDraft.get(u.id) ?? {});
  const capPreset = missions.find((m) => m.kind === "cap");
  const alertPreset = missions.find((m) => m.kind === "alert");
  const alertNow = mission?.kind === "alert" ? mission.over : !mission ? a.alert?.over : undefined;
  const chosen = missions.find((m) => m.id === md.mission);
  // 攻撃の仕方(雷撃・急降下爆撃・水平爆撃・反跳爆撃・誘導弾攻撃・夜間雷撃)は任務の札ではなく兵装の欄で選ぶ
  const strikeMethods = missions.filter((m) => m.method && m.kind === "strike");
  const nameOf = (id: string | undefined) => info.fleet?.airMissions?.find((m) => m.id === id)?.name;
  /** 任務・「詳しく」を変える。地図で行き先を決めた下書きの命令があれば、それも作り直す */
  const updateDraft = (next: AirMissionDraft) => {
    airMissionDraft.set(u.id, next);
    setMd(next);
    const m = mission;
    if (!m || m.kind === "return" || m.kind === "rearm" || m.kind === "alert" || m.kind === "package") return;
    if (m.kind === "cap") {
      const cm = next.mission !== undefined ? missions.find((x) => x.id === next.mission && x.kind === "cap") : undefined;
      game.setOrder(u.id, { air: { kind: "cap", over: m.over, ...(m.aircraft !== undefined ? { aircraft: m.aircraft } : {}), ...(cm ? { mission: cm.id } : {}), ...(cm && next.altitude ? { altitude: next.altitude } : {}), ...(next.pursuitM ? { pursuitM: next.pursuitM } : {}) } });
      return;
    }
    const at = m.kind === "patrol" ? m.area : m.kind === "search" ? m.point : view.contacts.find((c) => c.contactId === m.target)?.pos;
    if (!at) return;
    game.setOrder(u.id, { air: airOrderAt(u, m.kind === "strike" ? m.target : undefined, at, info, m.aircraft) as never });
  };
  return (
    <div className="controls" data-testid="air-controls">
      <Gauge name="機数" value={u.strength} text={`${now}/${spec.aircraft ?? "?"}機`} />
      <p>
        {AIR_ROLE[spec.role]}・行動半径 {Math.round(spec.radiusM / 1000)}km・{AIR_STATUS[a.status] ?? a.status}
        {a.status === "rearming" && a.readyAt !== undefined ? `(再出撃できる ${clock(a.readyAt)})` : ""}
        {a.status === "cap" && capNow ? `(${info.formations[capNow]?.name ?? label(capNow)}の上)` : ""}
        {a.status === "cap" && a.area ? `(区域の哨戒・半径 ${Math.round(a.area.radiusM / 1000)}km)` : ""}
        {a.mission && nameOf(a.mission) ? `・任務:${nameOf(a.mission)}` : ""}
        {a.altitude ? `・${ALTITUDE_NAME[a.altitude]}` : ""}
      </p>
      {a.standing && (
        <p className="note" data-testid="air-standing">
          持ち場の任務:{nameOf(a.standing.order.kind !== "return" && a.standing.order.kind !== "rearm" && a.standing.order.kind !== "package" ? a.standing.order.mission : undefined) ?? "哨戒"}({a.standing.aircraft}機ずつ交代で上がる)
          {planning && (
            <button className="link" data-testid="air-standing-stop" onClick={() => game.setOrder(u.id, { air: { kind: "return" } })}>
              やめる
            </button>
          )}
        </p>
      )}
      {a.alert && (
        <p className="note" data-testid="air-alert-now">
          {nameOf("alert") ?? "即時待機"}:{info.formations[a.alert.over]?.name ?? label(a.alert.over)}から {Math.round(a.alert.radiusM / 1000)}km の内に敵の攻撃機が来たら {a.alert.aircraft}機ずつ上げる
          {planning && (
            <button className="link" data-testid="air-alert-stop" onClick={() => game.setOrder(u.id, { air: { kind: "return" } })}>
              やめる
            </button>
          )}
        </p>
      )}
      {mission?.kind === "alert" && (
        <p className="note" data-testid="air-alert-order">
          命令:{nameOf(mission.mission) ?? "即時待機"}({info.formations[mission.over]?.name ?? label(mission.over)}から {Math.round(mission.radiusM / 1000)}km・{mission.aircraft ?? Math.max(1, Math.ceil(now / 2))}機ずつ上げる)
          <button className="link" onClick={() => game.setOrder(u.id, { air: undefined })}>
            取り消す
          </button>
        </p>
      )}
      {a.queued && a.queued.kind !== "return" && a.queued.kind !== "rearm" && a.queued.kind !== "package" && <p className="muted">積み替えが済んだら「{nameOf(a.queued.mission) ?? "出撃"}」に出ます</p>}
      {deckBlocked && (u.air?.status === "ready" || u.air?.status === "rearming" || u.air?.status === "spotting") && (
        <p className="note warn" data-testid="air-deck-blocked">
          {deckBlocked}。命令は出せますが、甲板が使えるようになるまで飛び立ちません
        </p>
      )}
      {spec.loadouts && <LoadoutRow game={game} u={u} clock={clock} />}
      {planning && a.status === "ready" && !inPkg && strikeMethods.length > 0 && (
        <div className="row air-methods" data-testid="air-methods" title="攻撃の仕方。積んでいない兵装の仕方を選ぶと、積み替えてから出ます(ユーザー判断 2026-12 で任務の札から兵装の欄へ移した)">
          攻撃の仕方:
          <button className={!chosen?.method ? "on" : ""} data-testid="method-auto" title="兵装に合わせて決めます(魚雷なら雷撃、爆弾なら急降下爆撃)" onClick={() => updateDraft({ ...md, mission: chosen?.method ? undefined : md.mission })}>
            おまかせ
          </button>
          {strikeMethods.map((m) => (
            <button
              key={m.id}
              className={md.mission === m.id ? "on" : ""}
              data-testid={`method-${m.id}`}
              title={m.dive && spec.diveHitMultiplier !== undefined ? `${m.notes ?? ""} この機種はダイブブレーキがなく、命中は急降下爆撃機の${Math.round(spec.diveHitMultiplier * 10)}割です` : m.notes}
              onClick={() => updateDraft({ ...md, mission: md.mission === m.id ? undefined : m.id })}
            >
              {m.name}
              {m.dive && spec.diveHitMultiplier !== undefined ? `(命中${Math.round(spec.diveHitMultiplier * 10)}割)` : ""}
              {m.loadout && spec.ordnance !== m.loadout ? "(積み替え)" : ""}
            </button>
          ))}
        </div>
      )}
      <PackageControls game={game} u={u} clock={clock} />
      {plan && (
        <div className={plan.outOfRange ? "note warn" : "note"} data-testid="air-plan">
          {mission && mission.kind !== "return" && mission.kind !== "rearm" && mission.kind !== "package"
            ? `命令:${nameOf(mission.mission) ?? (mission.kind === "strike" ? "攻撃" : mission.kind === "cap" ? "上空直衛" : mission.kind === "patrol" ? "区域の哨戒" : "索敵")}${plan.altitude ? `・${ALTITUDE_NAME[plan.altitude]}` : ""}${mission.aircraft !== undefined ? `(${mission.aircraft}機を分けて出す。残りは待機)` : ""}`
            : `いまの任務${plan.mission ? `:${plan.mission}` : ""}`}
          {plan.outOfRange && "・行動半径の外です(弾かれます)"}
          <ul>
            {sortieLines(plan, clock, a.status).map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
          {mission && (
            <button className="link" onClick={() => game.setOrder(u.id, { air: undefined })}>
              取り消す
            </button>
          )}
        </div>
      )}
      {planning && a.status === "ready" && !inPkg && (
        <>
          <label className="row" title="待機中の隊から何機を出すか。残りは待機を続け、分けた隊は帰って積み直すと元の隊に戻ります">
            出す機数
            <input type="range" min={1} max={now} value={Math.min(send, want ?? send)} onChange={(e) => setSend(Number(e.target.value))} data-testid="air-send" />
            <b>{Math.min(send, want ?? send)}機</b>
            {Math.min(send, want ?? send) < now ? <span className="muted">(残り {now - Math.min(send, want ?? send)}機は待機)</span> : null}
          </label>
          {missions.length > 0 && (
            <div className="row air-missions" data-testid="air-missions" title="任務を選ぶと、兵装・高さ・交代はおまかせで決まります。選ばなければ前の命令(敵を押すと攻撃・海を押すと索敵)">
              任務:
              {strikeMethods.length > 0 && (
                <button className={!md.mission || chosen?.method ? "on" : ""} data-testid="mission-attack" title="敵の印を押すと攻撃に出ます。攻撃の仕方(雷撃・急降下爆撃など)は兵装の欄で選びます" onClick={() => updateDraft({ ...md, mission: chosen?.method ? md.mission : undefined })}>
                  攻撃
                </button>
              )}
              {missions
                .filter((m) => m.kind !== "cap" && m.kind !== "alert" && !m.method)
                .map((m) => (
                  <button key={m.id} className={md.mission === m.id ? "on" : ""} data-testid={`mission-${m.id}`} title={m.notes} onClick={() => updateDraft(md.mission === m.id ? { ...md, mission: undefined } : { ...md, mission: m.id })}>
                    {m.name}
                  </button>
                ))}
            </div>
          )}
          {chosen && (
            <p className="muted" data-testid="air-mission-note">
              {chosen.notes}
              {chosen.loadout && spec.ordnance !== chosen.loadout ? `(${chosen.loadout === "torpedo" ? "魚雷" : "爆弾"}に積み替えてから出ます)` : ""}
              {chosen.kind === "patrol" ? " 海を押したまま引くと、押した所を真ん中・引いた距離を半径の円にします(押しただけなら「詳しく」の半径)。広いほど薄く、狭いほど厚くなります。" : chosen.kind === "search"
                  ? chosen.shape === "route"
                    ? " 海を Shift+クリックして経由点を足し、最後に海を押した所まで飛んで帰ります。"
                    : chosen.shape === "area"
                      ? " 海を押したまま引くと、押した所を真ん中・引いた距離を半径の円を掃きます。先に Shift+クリックで経由点も足せます。"
                      : " 海を押すと、その向き・距離を真ん中に扇で索敵します。"
                  : " 敵の印を押すと出撃します。"}
            </p>
          )}
          {missions.length > 0 && (
            <details className="air-detail" data-testid="air-detail">
              <summary>詳しく</summary>
              {info.fleet?.altitudes && (
                <label className="row">
                  高さ
                  <select value={md.altitude ?? ""} data-testid="air-altitude" style={{ maxWidth: "100%" }} onChange={(e) => updateDraft({ ...md, altitude: (e.target.value || undefined) as AirMissionDraft["altitude"] })}>
                    <option value="">おまかせ{chosen?.altitude ? `(${ALTITUDE_NAME[chosen.altitude]})` : ""}</option>
                    <option value="low" title="電探に映りにくいが、対空砲火と空戦に弱い">低空</option>
                    <option value="medium">中高度</option>
                    <option value="high" title="対空砲火が届きにくいが、動く艦にはほぼ当たらない">高高度</option>
                  </select>
                </label>
              )}
              {info.fleet?.altitudes && (
                <p className="muted">低空は電探に映りにくいが対空砲火・空戦に弱い。高高度は対空砲火が届きにくいが、動く艦にはほぼ当たらない。{info.fleet.torpedoNeedsLow ? "魚雷は低空でしか落とせない。" : ""}</p>
              )}
              {chosen?.kind === "patrol" && (
                <label className="row">
                  区域の半径
                  <input type="range" min={5} max={Math.max(80, Math.round((md.radiusM ?? PATROL_RADIUS_M) / 1000))} value={Math.round((md.radiusM ?? PATROL_RADIUS_M) / 1000)} data-testid="air-patrol-radius" onChange={(e) => updateDraft({ ...md, radiusM: Number(e.target.value) * 1000 })} />
                  <b>{Math.round((md.radiusM ?? PATROL_RADIUS_M) / 1000)}km</b>
                </label>
              )}
              {chosen?.kind === "search" && (chosen.shape === "route" || chosen.shape === "area") && (
                <>
                  {chosen.shape === "area" && (
                    <label className="row">
                      区域の半径
                      <input type="range" min={10} max={150} step={5} value={Math.round((md.areaRadiusM ?? AREA_SEARCH_RADIUS_M) / 1000)} data-testid="air-area-radius" onChange={(e) => updateDraft({ ...md, areaRadiusM: Number(e.target.value) * 1000 })} />
                      <b>{Math.round((md.areaRadiusM ?? AREA_SEARCH_RADIUS_M) / 1000)}km</b>
                    </label>
                  )}
                  <p className="row" data-testid="air-search-route">
                    経由点 {md.route?.length ?? 0}/{info.fleet?.searchMaxWaypoints ?? 8}
                    {(md.route?.length ?? 0) > 0 && (
                      <button className="link" data-testid="air-search-route-clear" onClick={() => updateDraft({ ...md, route: undefined })}>
                        経由点を消す
                      </button>
                    )}
                  </p>
                </>
              )}
              {chosen?.kind === "search" && (chosen.shape ?? "sector") === "sector" && (
                <>
                  <label className="row">
                    扇の開き
                    <input type="range" min={20} max={180} step={10} value={md.arcDeg ?? SECTOR_ARC_DEG} data-testid="air-sector-arc" onChange={(e) => updateDraft({ ...md, arcDeg: Number(e.target.value) })} />
                    <b>{md.arcDeg ?? SECTOR_ARC_DEG}°</b>
                  </label>
                  <label className="row">
                    線の数
                    <input type="range" min={1} max={Math.max(1, Math.min(now, info.fleet?.searchMaxLines ?? 6))} value={md.lines ?? Math.min(now, info.fleet?.searchMaxLines ?? 6)} data-testid="air-sector-lines" onChange={(e) => updateDraft({ ...md, lines: Number(e.target.value) })} />
                    <b>{md.lines ?? Math.min(now, info.fleet?.searchMaxLines ?? 6)}本</b>
                  </label>
                </>
              )}
              {(!chosen || chosen.kind === "strike") && spec.role !== "scout" && (
                <>
                  <label className="row" title="雷撃は舷側から入ると当たりやすいが、回り込む分だけ着くのが遅れる">
                    進入の向き
                    <select value={md.approach ?? ""} data-testid="air-approach" style={{ maxWidth: "100%" }} onChange={(e) => updateDraft({ ...md, approach: (e.target.value || undefined) as AirMissionDraft["approach"] })}>
                      <option value="">おまかせ{chosen?.approach === "beam" ? "(舷側へ回り込む)" : ""}</option>
                      <option value="beam">舷側へ回り込む</option>
                      <option value="direct">まっすぐ入る</option>
                    </select>
                  </label>
                </>
              )}
              {spec.role === "fighter" && (!chosen || chosen.kind === "strike") && (
                <label className="row" title="攻撃・護衛に出るとき、この割合の機を母艦・飛行場の上空直衛に残す">
                  直衛に残す
                  <input type="range" min={0} max={50} step={5} value={Math.round((md.capShare ?? 0) * 100)} data-testid="air-cap-share" onChange={(e) => updateDraft({ ...md, capShare: Number(e.target.value) / 100 || undefined })} />
                  <b>{Math.round((md.capShare ?? 0) * 100)}%</b>
                </label>
              )}
              {spec.role === "fighter" && (
                <label className="row" title="上空直衛・区域の哨戒で、守るもの(区域の真ん中)からどこまで敵を追うか">
                  追う距離
                  <input type="range" min={0} max={Math.max(100, Math.round((md.pursuitM ?? 0) / 1000))} step={5} value={Math.round((md.pursuitM ?? 0) / 1000)} data-testid="air-pursuit" onChange={(e) => updateDraft({ ...md, pursuitM: Number(e.target.value) * 1000 || undefined })} />
                  <b>{md.pursuitM ? `${Math.round(md.pursuitM / 1000)}km` : "おまかせ"}</b>
                </label>
              )}
              {spec.role === "fighter" && alertPreset && (
                <label className="row" title="即時待機で、守るものからどこまで来た敵に上がるか">
                  即時待機の半径
                  <input type="range" min={20} max={150} step={10} value={Math.round((md.alertRadiusM ?? ALERT_RADIUS_M) / 1000)} data-testid="air-alert-radius" onChange={(e) => updateDraft({ ...md, alertRadiusM: Number(e.target.value) * 1000 })} />
                  <b>{Math.round((md.alertRadiusM ?? ALERT_RADIUS_M) / 1000)}km</b>
                </label>
              )}
            </details>
          )}
          <p className="muted">{spec.role === "scout" ? "海を押すと、そこを索敵します。" : "敵の印を押すと攻撃、海を押すと索敵。"}行き先は地図に線で出ます。</p>
          {spec.role === "fighter" && capChoices.length > 0 && (
            <div className="row" title={`${capPreset?.rotate !== undefined ? "全機を出すと、決まった割合ずつ交代で上がり続けます(機数を決めると、その機数だけ1回)。" : ""}地図で味方の艦の印から押したまま引くと、その戦隊の上空直衛を、引いた距離まで追う範囲で出します(広いほど薄い)`}>
              上空直衛{capPreset?.rotate !== undefined ? "(交代で)" : ""}:
              {capChoices.map((id) => (
                <button key={id} className={capNow === id ? "on" : ""} data-testid={`cap-${id}`} onClick={() => game.setOrder(u.id, { air: withSend({ kind: "cap", over: id, ...(capPreset ? { mission: capPreset.id } : {}), ...(capPreset && md.altitude ? { altitude: md.altitude } : {}), ...(md.pursuitM ? { pursuitM: md.pursuitM } : {}) }) as never })}>
                  {info.formations[id]?.name ?? label(id)}
                </button>
              ))}
            </div>
          )}
          {spec.role === "fighter" && alertPreset && capChoices.length > 0 && (
            <div className="row" data-testid="air-alert" title={alertPreset.notes}>
              {alertPreset.name}:
              {capChoices.map((id) => (
                <button
                  key={id}
                  className={alertNow === id ? "on" : ""}
                  data-testid={`alert-${id}`}
                  onClick={() => game.setOrder(u.id, { air: withSend({ kind: "alert", over: id, radiusM: md.alertRadiusM ?? ALERT_RADIUS_M, mission: alertPreset.id }) as never })}
                >
                  {info.formations[id]?.name ?? label(id)}
                </button>
              ))}
            </div>
          )}
        </>
      )}
      {planning && spec.role !== "scout" && <AirReaction game={game} u={u} capChoices={capChoices} send={want} />}
      {planning && a.status !== "ready" && a.status !== "rearming" && (
        <button data-testid="air-return" onClick={() => game.setOrder(u.id, { air: { kind: "return" } })}>
          帰投
        </button>
      )}
    </div>
  );
}

/**
 * 兵装の積み替え(航空隊の編制表の loadouts):今の兵装と、選べる兵装のボタン。母艦・飛行場で待機・積み直し中の隊だけ積み替えられ、
 * 積み替えの間は出られない(隊まるごと)。積み替え中の隊を載せた空母は、爆弾が当たると誘爆しやすい
 */
function LoadoutRow({ game, u, clock }: { game: Game; u: OwnUnitView; clock: Clock }) {
  const { s } = game;
  const info = s.info!;
  const spec = info.fleet!.airToes[u.toe]!;
  const a = u.air!;
  const los = spec.loadouts!;
  const name = (toe: string | undefined) => los.find((l) => l.toe === toe)?.name;
  const order = s.orders[u.id]?.air;
  const pending = order?.kind === "rearm" ? los.find((l) => l.id === order.loadout) : undefined;
  const converting = a.convertTo !== undefined ? name(a.convertTo) : undefined;
  const canRearm = s.phase === "planning" && (a.status === "ready" || a.status === "rearming");
  return (
    <div className="row" data-testid="air-loadout" title="積み替えの間は出撃できません。積み替え中の隊を載せた空母は、爆弾が当たると格納庫の爆弾・魚雷が誘爆しやすくなります">
      兵装:<b>{name(u.toe) ?? spec.loadout}</b>
      {converting && <span className="muted">(→ {converting} に積み替え中{a.readyAt !== undefined ? `・済むのは ${clock(a.readyAt)}` : ""})</span>}
      {pending && <span className="muted">(命令:{pending.name} に積み替え・{pending.minutes}分)</span>}
      {canRearm &&
        los
          .filter((l) => l.toe !== (a.convertTo ?? u.toe))
          .map((l) => (
            <button key={l.id} className={pending?.id === l.id ? "on" : ""} data-testid={`rearm-${l.id}`} onClick={() => game.setOrder(u.id, { air: pending?.id === l.id ? undefined : { kind: "rearm", loadout: l.id } })}>
              {l.toe === u.toe ? `${l.name} に戻す` : `${l.name} に積み替え(${l.minutes}分)`}
            </button>
          ))}
    </div>
  );
}

/**
 * 航空隊の反応(条件付きの命令。ターンを止めずに、敵に反応する。1つだけ・発動すると消える):
 * 戦闘機は「敵機が基地から○km に来たら、戦隊の上空直衛に上がる」、攻撃機は「敵の空母を見分けたら、そこへ攻撃に出る」。
 * 積み直し中なら、済んでから出る。出す機数は上で決めた機数(決めていなければ全部)
 */
function AirReaction({ game, u, capChoices, send }: { game: Game; u: OwnUnitView; capChoices: string[]; send: number | undefined }) {
  const { s } = game;
  const info = s.info!;
  const spec = info.fleet!.airToes[u.toe]!;
  const draft = s.orders[u.id]?.conditional;
  const cur = draft === null ? null : (draft ?? u.conditional ?? null);
  const extra = send !== undefined ? { aircraft: send } : {};
  if (spec.role === "fighter") {
    const on = cur?.when.type === "enemyAirNear";
    const km = on && cur!.when.type === "enemyAirNear" ? Math.round(cur!.when.withinM / 1000) : 40;
    const over = on && cur!.then.air?.kind === "cap" ? cur!.then.air.over : capChoices.find((id) => info.formations[id]?.units.some((x) => x === u.air?.baseId)) ?? capChoices[0];
    const setIt = (km2: number, over2: string | undefined) =>
      game.setOrder(u.id, { conditional: over2 ? { when: { type: "enemyAirNear", withinM: km2 * 1000 }, then: { air: { kind: "cap", over: over2, ...extra } } } : null });
    return (
      <div className="row" data-testid="air-reaction" title="ターンの途中で敵の航空隊が近づいたら、その場で迎撃に上がります(1度だけ)">
        <label>
          <input type="checkbox" checked={on} data-testid="air-reaction-intercept" onChange={(e) => (e.target.checked ? setIt(km, over) : game.setOrder(u.id, { conditional: null }))} />
          敵機が
        </label>
        <input type="number" min={5} max={150} value={km} style={{ width: "4em" }} onChange={(e) => setIt(Math.max(5, Number(e.target.value) || 40), over)} disabled={!on} />
        km に来たら迎撃:
        <select value={over ?? ""} onChange={(e) => setIt(km, e.target.value)} disabled={!on}>
          {capChoices.map((id) => (
            <option key={id} value={id}>
              {info.formations[id]?.name ?? label(id)}の上
            </option>
          ))}
        </select>
      </div>
    );
  }
  const on = cur?.when.type === "enemyCarrierSeen";
  return (
    <label className="row" data-testid="air-reaction" title="索敵などで敵の空母を見分けたら、その場でその空母へ攻撃に出ます(1度だけ。行動半径の内)">
      <input
        type="checkbox"
        checked={on}
        data-testid="air-reaction-strike"
        onChange={(e) => game.setOrder(u.id, { conditional: e.target.checked ? { when: { type: "enemyCarrierSeen" }, then: { air: { kind: "strike", target: "auto", ...extra } } } : null })}
      />
      敵の空母を見つけたら攻撃に出る{send !== undefined ? `(${send}機)` : ""}
    </label>
  );
}
