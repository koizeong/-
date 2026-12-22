import type { OwnUnitView, SideView } from "@brigade/sim-core";
import type { ScenarioInfo } from "@brigade/protocol";
import type { Game, GameState, PackageDraft } from "./game.js";
import { aircraftOf, ALTITUDE_NAME, deckBlockedReason, missionsFor } from "./FleetList.js";
import { unitLabel as label } from "./names.js";
import { contactName } from "./Report.js";

/**
 * 攻撃隊(PKG。docs/air-missions.md の15):攻撃機・戦闘機の隊を1つの攻撃隊に編入し、主目標・経由点・交戦規定を決める。
 * 欄で隊を選び、地図で敵の印を押すと主目標、Shift+クリックで経由点。役割(雷撃・急降下爆撃・護衛)は兵装からおまかせ
 */

type Clock = (sec: number) => string;
type Pos = { x: number; y: number };

const ROLE: Record<string, string> = { fighter: "戦闘機", strike: "攻撃機", scout: "索敵機" };

/** 航空隊の基地の位置(母艦か陸の飛行場) */
function homeOf(u: OwnUnitView, view: SideView): Pos | undefined {
  const a = u.air;
  if (!a) return undefined;
  if (a.baseId !== undefined) return view.own.find((x) => x.id === a.baseId && x.strength > 0)?.pos;
  return a.basePos;
}

/** 攻撃隊を組める隊か(待機中の攻撃機・戦闘機。妨害の機・給油機は入れない) */
export function packageEligible(u: OwnUnitView, info: ScenarioInfo): boolean {
  const spec = info.fleet?.airToes[u.toe];
  if (!spec || !info.fleet?.airPackage || u.strength <= 0 || u.air?.status !== "ready") return false;
  if (spec.jammer || spec.tanker) return false;
  return spec.role === "strike" || spec.role === "fighter";
}

/**
 * 離れた基地の隊か(基地が先頭の隊の基地から joinRadiusM より遠い)。集合せずに自分の基地からまっすぐ目標へ向かい、
 * 目標の手前で本隊を待って一緒に攻撃に入る(ユーザー判断 2026-12 で協同攻撃を攻撃隊へ組み込んだ)
 */
export function packageRemote(lead: OwnUnitView, x: OwnUnitView, view: SideView, info: ScenarioInfo): boolean {
  const join = info.fleet?.airPackage?.joinRadiusM ?? 0;
  const home = homeOf(lead, view);
  const h = homeOf(x, view);
  return !!home && !!h && Math.hypot(h.x - home.x, h.y - home.y) > join;
}

/** 先頭の隊と1つの攻撃隊にできる隊(先頭の隊、同じ基地のあたりの隊、離れた基地の隊の順) */
export function packageCandidates(lead: OwnUnitView, view: SideView, info: ScenarioInfo): OwnUnitView[] {
  if (!homeOf(lead, view)) return [];
  const rank = (x: OwnUnitView) => (x.id === lead.id ? 0 : packageRemote(lead, x, view, info) ? 2 : 1);
  return view.own.filter((x) => x.id === lead.id || (packageEligible(x, info) && !!homeOf(x, view))).sort((p, q) => rank(p) - rank(q) || (p.id < q.id ? -1 : 1));
}

/** この隊が下書きの攻撃隊の命令に入っている先頭の隊(自分が先頭なら自分) */
export function packageLeadOf(id: string, s: GameState): string | undefined {
  if (s.pkgDraft?.members.some((m) => m.id === id)) return s.pkgDraft.lead;
  for (const [lead, o] of Object.entries(s.orders)) if (o.air?.kind === "package" && o.air.members.some((m) => m.id === id)) return lead;
  return undefined;
}

/** 攻撃隊の見込み:経路(基地 → 経由点 → 目標)・いちばん遅い隊の速さ・発艦が済む時刻・目標に着く時刻 */
export interface PackagePlan {
  path: Pos[];
  speedMpm: number;
  launchedAt: number;
  arriveAt: number;
  outOfRange: string[];
}

export function packagePlan(d: PackageDraft, view: SideView, info: ScenarioInfo): PackagePlan | null {
  const fleet = info.fleet;
  const lead = view.own.find((x) => x.id === d.lead);
  if (!fleet || !lead) return null;
  const home = homeOf(lead, view);
  if (!home) return null;
  const target = d.target !== undefined ? view.contacts.find((c) => c.contactId === d.target)?.pos : undefined;
  const path = [home, ...d.route, ...(target ? [target] : [])];
  const members = d.members.map((m) => view.own.find((x) => x.id === m.id)).filter((x): x is OwnUnitView => !!x);
  const speedMpm = Math.min(...members.map((x) => fleet.airToes[x.toe]?.speedMpm ?? 3000));
  // 発艦:同じ母艦の隊は1隊ずつ並ぶ(いちばん多く並ぶ母艦の隊の数 × 1隊の発艦)
  const perBase = new Map<string, number>();
  for (const x of members) perBase.set(x.air?.baseId ?? "~land", (perBase.get(x.air?.baseId ?? "~land") ?? 0) + 1);
  const launchedAt = view.time + Math.max(1, ...perBase.values()) * (fleet.launchMinutes ?? 0) * 60;
  let len = 0;
  for (let i = 1; i < path.length; i++) len += Math.hypot(path[i]!.x - path[i - 1]!.x, path[i]!.y - path[i - 1]!.y);
  const back = target ? Math.hypot(target.x - home.x, target.y - home.y) : 0;
  // 離れた基地の隊は自分の基地から目標へまっすぐ往復する
  const outOfRange = members
    .filter((x) => {
      const r2 = (fleet.airToes[x.toe]?.radiusM ?? 0) * 2;
      if (!packageRemote(lead, x, view, info)) return len + back > r2;
      const h = homeOf(x, view);
      return !!h && !!target && 2 * Math.hypot(target.x - h.x, target.y - h.y) > r2;
    })
    .map((x) => x.id);
  return { path, speedMpm, launchedAt, arriveAt: launchedAt + (len / speedMpm) * 60, outOfRange };
}

/** 航空隊の欄の攻撃隊の行:組む・編成中の欄・編入された隊の注記・飛んでいる攻撃隊の様子 */
export function PackageControls({ game, u, clock }: { game: Game; u: OwnUnitView; clock: Clock }) {
  const { s } = game;
  const info = s.info!;
  const view = s.view!;
  const planning = s.phase === "planning";
  const d = s.pkgDraft;
  const tag = u.air?.pkg;
  // 飛んでいる攻撃隊
  if (tag) {
    const mates = view.own.filter((x) => x.air?.pkg?.id === tag.id && x.strength > 0);
    const phase = tag.split ? "目標の手前で分かれて攻撃へ" : tag.departed ? (tag.late ? "集合に遅れ、1隊で追っている" : "編隊で進撃中") : "母艦の上で集合中";
    return (
      <p className="note" data-testid="pkg-flying">
        攻撃隊({mates.length}隊・{mates.reduce((n, x) => n + aircraftOf(x, info), 0)}機):{phase}
      </p>
    );
  }
  if (!planning) return null;
  const leadOf = packageLeadOf(u.id, s);
  if (leadOf && leadOf !== u.id) {
    return (
      <p className="note" data-testid="pkg-member">
        {label(leadOf)} の攻撃隊に編入しています
        <button className="link" data-testid="pkg-open-lead" onClick={() => game.select(leadOf)}>
          攻撃隊の欄へ
        </button>
      </p>
    );
  }
  if (d && d.lead === u.id) return <PackageDraftCard game={game} lead={u} d={d} clock={clock} />;
  if (!packageEligible(u, info)) return null;
  return (
    <div className="row" title="攻撃機・戦闘機の隊を1つの攻撃隊にまとめ、母艦の上で集まってから1つの編隊で目標へ向かう">
      <button
        data-testid="pkg-start"
        onClick={() => {
          game.setOrder(u.id, { air: undefined });
          game.setPkgDraft({ lead: u.id, members: [{ id: u.id }], route: [], roe: {} });
        }}
      >
        攻撃隊を組む
      </button>
      {d && <span className="muted">({label(d.lead)} の攻撃隊を編成中)</span>}
    </div>
  );
}

function PackageDraftCard({ game, lead, d, clock }: { game: Game; lead: OwnUnitView; d: PackageDraft; clock: Clock }) {
  const { s } = game;
  const info = s.info!;
  const view = s.view!;
  const fleet = info.fleet!;
  const rules = fleet.airPackage!;
  const cands = packageCandidates(lead, view, info);
  const plan = packagePlan(d, view, info);
  const set = (patch: Partial<PackageDraft>) => game.setPkgDraft({ ...d, ...patch });
  const setRoe = <K extends keyof PackageDraft["roe"]>(k: K, v: string) => set({ roe: { ...d.roe, [k]: v } as PackageDraft["roe"] });
  const member = (id: string) => d.members.find((m) => m.id === id);
  const setMember = (id: string, patch: { aircraft?: number | undefined; mission?: string | undefined; altitude?: "low" | "medium" | "high" | undefined }) =>
    set({
      members: d.members.map((m) => {
        if (m.id !== id) return m;
        const next: Record<string, unknown> = { ...m, ...patch };
        for (const [k, v] of Object.entries(next)) if (v === undefined) delete next[k];
        return next as PackageDraft["members"][number];
      }),
    });
  const total = d.members.reduce((n, m) => {
    const x = view.own.find((o) => o.id === m.id);
    return n + (x ? Math.min(m.aircraft ?? aircraftOf(x, info), aircraftOf(x, info)) : 0);
  }, 0);
  return (
    <div className="pkg-card" data-testid="pkg-draft">
      <h4>攻撃隊の編成({d.members.length}隊・{total}機)</h4>
      <p data-testid="pkg-target">
        主目標:{d.target !== undefined ? <b>{contactName(d.target, view, info)}</b> : <span className="muted">敵の印を押して決める</span>}
      </p>
      <div className="pkg-members" data-testid="pkg-members">
        {cands.map((x) => {
          const spec = fleet.airToes[x.toe]!;
          const m = member(x.id);
          const now = aircraftOf(x, info);
          const strikeMissions = missionsFor(x, info).filter((p) => p.kind === "strike" && !p.sync && !p.escort);
          return (
            <div key={x.id} className="pkg-member">
              <label className="row">
                <input
                  type="checkbox"
                  checked={!!m}
                  disabled={x.id === lead.id}
                  data-testid={`pkg-member-${x.id}`}
                  onChange={(e) => set({ members: e.target.checked ? [...d.members, { id: x.id }] : d.members.filter((q) => q.id !== x.id) })}
                />
                {label(x.id)}
                <span className="muted">
                  {ROLE[spec.role] ?? spec.role}・{now}機{spec.ordnance ? `・${spec.ordnance === "torpedo" ? "魚雷" : "爆弾"}` : ""}
                  {m ? `・${roleName(x, m.mission, info, d)}` : ""}
                  {packageRemote(lead, x, view, info) ? "・離れた基地(集合せず、目標の手前で合流)" : ""}
                </span>
              </label>
              {deckBlockedReason(x, view, info) && (
                <p className="note warn" data-testid={`pkg-deck-blocked-${x.id}`}>
                  {deckBlockedReason(x, view, info)}。{m ? "甲板が使えるまで、この隊は集合に間に合いません" : ""}
                </p>
              )}
              {m && (
                <details className="air-detail">
                  <summary>詳しく</summary>
                  <label className="row">
                    出す機数
                    <input type="range" min={1} max={now} value={Math.min(m.aircraft ?? now, now)} data-testid={`pkg-aircraft-${x.id}`} onChange={(e) => setMember(x.id, { aircraft: Number(e.target.value) < now ? Number(e.target.value) : undefined })} />
                    <b>{Math.min(m.aircraft ?? now, now)}機</b>
                  </label>
                  {strikeMissions.length > 0 && (
                    <label className="row" title="雷撃・急降下爆撃・水平爆撃など。積んでいない兵装なら積み替えてから集合に加わります">
                      攻撃の仕方
                      <select value={m.mission ?? ""} data-testid={`pkg-mission-${x.id}`} style={{ maxWidth: "100%" }} onChange={(e) => setMember(x.id, { mission: e.target.value || undefined })}>
                        <option value="">おまかせ(兵装から)</option>
                        {strikeMissions.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {fleet.altitudes && (
                    <label className="row">
                      高さ
                      <select value={m.altitude ?? ""} style={{ maxWidth: "100%" }} onChange={(e) => setMember(x.id, { altitude: (e.target.value || undefined) as "low" | "medium" | "high" | undefined })}>
                        <option value="">おまかせ</option>
                        {(["low", "medium", "high"] as const).map((k) => (
                          <option key={k} value={k}>
                            {ALTITUDE_NAME[k]}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </details>
              )}
            </div>
          );
        })}
      </div>
      <p data-testid="pkg-route">
        経由点:{d.route.length}(地図を Shift+クリックで足す。{rules.maxWaypoints}まで)
        {d.route.length > 0 && (
          <button className="link" data-testid="pkg-route-clear" onClick={() => set({ route: [] })}>
            消す
          </button>
        )}
      </p>
      <div className="pkg-roe" data-testid="pkg-roe">
        <label className="row" title="分かれた後、攻撃に入るまでに見えてきた艦から選び直す">
          目標の選び方
          <select value={d.roe.targets ?? "primary"} data-testid="pkg-roe-targets" style={{ maxWidth: "100%" }} onChange={(e) => setRoe("targets", e.target.value)}>
            <option value="primary">主目標だけ</option>
            <option value="nearby">主目標が見えなければ近くの艦</option>
            <option value="largest">見えている、いちばん大きな艦</option>
          </select>
        </label>
        <label className="row" title="近接護衛は攻撃機のそばで守る。前方掃討は編隊の前に出て敵の直衛を払う">
          戦闘機
          <select value={d.roe.fighters ?? "escort"} data-testid="pkg-roe-fighters" style={{ maxWidth: "100%" }} onChange={(e) => setRoe("fighters", e.target.value)}>
            <option value="escort">近接護衛</option>
            <option value="sweep">前方掃討</option>
          </select>
        </label>
        <label className="row">
          引き返す
          <select value={d.roe.abort ?? "none"} data-testid="pkg-roe-abort" style={{ maxWidth: "100%" }} onChange={(e) => setRoe("abort", e.target.value)}>
            <option value="none">引き返さない</option>
            <option value="half">半数を失ったら</option>
          </select>
        </label>
      </div>
      {plan && (
        <ul className={plan.outOfRange.length ? "note warn" : "note"} data-testid="pkg-plan">
          <li>
            発艦が済む {clock(plan.launchedAt)}・母艦の上で集まる(積み替え中の隊は {rules.formUpMaxMinutes}分まで待つ)
          </li>
          <li>編隊の速さ {Math.round((plan.speedMpm * 60) / 1000)}km/時(いちばん遅い隊)</li>
          {d.target !== undefined && <li>目標に着く {clock(plan.arriveAt)}(手前 {Math.round(rules.splitM / 1000)}km で分かれて攻撃)</li>}
          {plan.outOfRange.map((id) => (
            <li key={id}>{label(id)}:経路が長すぎて帰れません(弾かれます)</li>
          ))}
        </ul>
      )}
      <div className="row">
        <button data-testid="pkg-cancel" onClick={() => game.setPkgDraft(null)}>
          攻撃隊をやめる
        </button>
      </div>
    </div>
  );
}

/** 隊の役割の名前(「詳しく」で決めた任務か、兵装からのおまかせ) */
function roleName(x: OwnUnitView, mission: string | undefined, info: ScenarioInfo, d: PackageDraft): string {
  const fleet = info.fleet!;
  const spec = fleet.airToes[x.toe]!;
  if (mission) return fleet.airMissions?.find((m) => m.id === mission)?.name ?? mission;
  if (spec.role === "fighter") return (d.roe.fighters ?? "escort") === "sweep" ? "前方掃討" : "近接護衛";
  if (spec.missiles) return "誘導弾攻撃";
  if (spec.ordnance === "torpedo") return "雷撃";
  if (spec.ordnance === "bomb") return "急降下爆撃";
  return "攻撃";
}
