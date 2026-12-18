import { FIGHTER_USES, freeAircraft, type AirForceState, type AirRequest, type FighterUse } from "@brigade/sim-core";
import type { ScenarioInfo } from "@brigade/protocol";
import type { Game } from "./game.js";
import { clockOf } from "./geo.js";

/**
 * 航空司令部の欄(docs/air-design.md)。航空司令部は別の指揮系統。プレイヤーができるのは要請だけで、すべて即応
 * (攻撃・偵察・空輸。今すぐ出せる機が飛び立つ。ユーザー判断で予約はやめた)。戦闘機は護衛と迎撃に自動で出る。
 * 要請に使われない攻撃機は、航空司令部が武装偵察に自動で出す(見つけた敵、とくに縦隊で動く部隊を叩く)。
 * ほかは見るだけ(飛行隊の出せる機・基地の天候・予報・飛んでいる編隊)
 */

export const AIR_MISSION_NAME: Record<string, string> = {
  support: "攻撃",
  escort: "護衛",
  intercept: "迎撃",
  recon: "偵察",
  airlift: "空輸",
  armedRecon: "武装偵察",
  patrol: "上空を張る",
};
/** 戦闘機の使い方(ユーザー判断 2026-12。sim-core の FIGHTER_USES) */
export const FIGHTER_USE_NAME: Record<FighterUse, string> = { standard: "標準", escort: "護衛を厚く", patrol: "上空を張る", strafe: "機銃掃射" };
const FIGHTER_USE_TIP: Record<FighterUse, string> = {
  standard: "攻撃の編隊に1編隊が護衛に付き、来た敵の編隊ごとに1編隊が迎え撃ちます",
  escort: "攻撃・偵察・空輸の編隊に、その機数と同じくらいの護衛を付けます。敵の戦闘機を引きつけ、攻撃の編隊を守ります",
  patrol: "戦場の上空(味方から敵の方へ寄った所)に交代で1編隊を居続けさせ、来た敵の編隊にすぐ襲いかかります。1日に飛べる回数を早く使います。迎撃の分に4分の1を残します",
  strafe: "迎撃の分に半分を残し、残りで武装偵察に出て、見つけた地上の敵を機銃で撃ちます。護衛には出ません",
};
export const AIR_REQUEST_NAME: Record<string, string> = { support: "攻撃", onCall: "攻撃", recon: "偵察", airlift: "空輸" };
const STATUS: Record<AirRequest["status"], string> = { accepted: "飛び立った", scheduled: "予約した", flown: "予約が飛び立った", refused: "断られた", cancelled: "取りやめ" };
const ROLE: Record<string, string> = {
  fighter: "戦闘機",
  fighterBomber: "戦闘爆撃機",
  diveBomber: "急降下爆撃機",
  attack: "攻撃機",
  bomber: "爆撃機",
  recon: "偵察機",
  transport: "輸送機",
  attackHelicopter: "攻撃ヘリコプター",
};

export function AirOpsPanel({ game }: { game: Game }) {
  const { s } = game;
  const info = s.info;
  const view = s.view;
  if (!info || !view || !view.airOps || info.airForces.length === 0) return null;
  return (
    <section data-testid="air-ops">
      <h3>航空司令部</h3>
      <p className="muted">
        航空司令部は別の指揮系統です。こちらは要請(攻撃・偵察・空輸)を出し、どれも今すぐ出せる機が飛び立ちます(戦場に着くのは基地からの行きの時間の後)。戦闘機は飛行隊ごとの使い方(標準・護衛を厚く・上空を張る・機銃掃射)で自動で出ます。残りの攻撃機は武装偵察に出ます。
      </p>
      {info.airForces.map((f) => {
        const st = view.airOps![f.id];
        return st ? <AirForceBlock key={f.id} game={game} force={f} st={st} /> : null;
      })}
    </section>
  );
}

function AirForceBlock({ game, force, st }: { game: Game; force: ScenarioInfo["airForces"][number]; st: AirForceState }) {
  const { s } = game;
  const info = s.info!;
  const view = s.view!;
  const planning = s.phase === "planning";
  const queued = s.hq.filter((c) => c.type === "airRequest" && c.force === force.id).length;
  const left = st.requestsLeft !== undefined ? st.requestsLeft - queued : undefined;
  const weather = (w: string | undefined) => (w ? (info.weatherNames[w] ?? w) : "");
  const flights = st.flights ?? [];
  return (
    <div className="air-force" data-testid={`air-force-${force.id}`}>
      <h4>
        {force.name}{" "}
        <span className="muted">
          {left !== undefined ? `要請の残り ${left}/${force.requestsPerDay}` : "要請の枠なし(出せる機があるだけ)"}
          {st.share !== undefined ? `・この戦場に回ってきた機 ${Math.round(st.share * 100)}%` : ""}
        </span>
      </h4>
      <ul className="squadrons">
        {force.squadrons.map((q) => {
          const sq = st.squadrons[q.id];
          const base = force.bases.find((b) => b.id === q.base);
          const bw = st.baseWeather?.[q.base];
          return (
            <li key={q.id}>
              {q.name}({q.toeName}・{ROLE[q.role] ?? q.role}){" "}
              <b>{sq?.aircraft ?? 0}機</b>
              <span data-testid={`air-free-${q.id}`}>(今出せる {freeAircraft(st, q.id, view.time)}機{recovering(st, q.id, view.time) ? `・積み直し ${recovering(st, q.id, view.time)}機` : ""})</span>
              {sq?.lost ? <span className="bad">(失った {sq.lost})</span> : null}
              <span className="muted">
                {" "}
                {base?.name}・{Math.round((base?.distanceM ?? 0) / 1000)}km{q.transitMinutes !== undefined ? `(片道 ${q.transitMinutes}分・上空 ${q.stationMinutes}分${q.sortiesPerDay !== undefined ? `・1機1日 ${q.sortiesPerDay}回` : ""})` : ""}{bw ? `・基地の天候 ${weather(bw.current)}` : ""}
              </span>
              {q.role === "fighter" && <FighterUseButtons game={game} forceId={force.id} squadron={q.id} current={sq?.use ?? "standard"} />}
              {q.inRange === false && (
                <span className="bad" data-testid={`air-out-of-range-${q.id}`}>
                  {" "}
                  行動半径の外(出せない)
                </span>
              )}
            </li>
          );
        })}
      </ul>
      {st.forecast && st.forecast.battlefield.length > 0 && (
        <div className="forecast" data-testid={`air-forecast-${force.id}`}>
          <span className="muted">予報(外れることがある):</span>
          {st.forecast.battlefield.slice(0, 9).map((w, i) => {
            const turn = st.forecast!.madeTurn + 1 + i;
            const baseBad = Object.values(st.forecast!.bases).some((b) => b[i] && !isFlyable(b[i]!, info));
            return (
              <span key={i} className={isFlyable(w, info) && !baseBad ? "fc ok" : "fc bad"} title={`${turn}ターン目:戦場 ${weather(w)}${Object.entries(st.forecast!.bases).map(([id, b]) => `・${force.bases.find((x) => x.id === id)?.name ?? id} ${weather(b[i])}`).join("")}`}>
                {turn}:{weather(w)}
              </span>
            );
          })}
        </div>
      )}
      {flights.length > 0 && (
        <ul className="air-plan" data-testid={`air-flights-${force.id}`}>
          {flights.map((f) => (
            <li key={f.id}>
              {AIR_MISSION_NAME[f.mission] ?? f.mission} {f.aircraft}機{" "}
              <span className="muted">{f.phase === "inbound" ? "向かっている" : f.phase === "station" ? "戦場の上" : "帰っている"}</span>
            </li>
          ))}
        </ul>
      )}
      {planning && (
        <div className="row">
          要請(今すぐ飛び立つ):{" "}
          <button
            disabled={left !== undefined && left <= 0}
            data-testid={`air-request-oncall-${force.id}`}
            onClick={() => game.setTargeting({ kind: "airRequest", force: force.id, request: "onCall" })}
            title="今すぐ、出せる攻撃機の編隊が基地から飛び立ちます(戦場に着くのは基地からの行きの時間の後)。地図で叩いてほしい地点を押します。出せる機がなければ断られます"
          >
            攻撃
          </button>{" "}
          <button
            disabled={left !== undefined && left <= 0}
            data-testid={`air-request-recon-${force.id}`}
            onClick={() => game.addHq({ side: info.mySide, type: "airRequest", force: force.id, kind: "recon", target: { x: ((info.map.rows[0]?.length ?? 0) * info.map.cellSizeM) / 2, y: (info.map.rows.length * info.map.cellSizeM) / 2 } })}
            title="今すぐ偵察機(なければ戦闘機・戦闘爆撃機の写真偵察型2機)が飛び立ち、戦場の上に着いたら戦場全体を写真に撮ります。写真は持ち帰って判読してから届き、見落とし・誤りを含みます"
          >
            偵察
          </button>{" "}
          <button
            disabled={(left !== undefined && left <= 0) || !force.squadrons.some((q) => q.role === "transport")}
            data-testid={`air-request-airlift-${force.id}`}
            onClick={() => game.setTargeting({ kind: "airRequest", force: force.id, request: "airlift" })}
            title={!force.squadrons.some((q) => q.role === "transport") ? "この航空司令部には輸送機の飛行隊がありません" : `今すぐ輸送機が飛び立ち、地図で押した地点に弾薬と燃料を落とします。まわり ${(info.ranges.dropRadiusM / 1000).toFixed(1)}km の内の自軍の部隊みなに、足りない分に応じて分けて届きます`}
          >
            空輸
          </button>
        </div>
      )}
      {st.requests.length > 0 && (
        <ul className="air-requests" data-testid={`air-requests-${force.id}`}>
          {st.requests.map((r) => (
            <li key={r.id}>
              {AIR_REQUEST_NAME[r.kind]}
              {r.turn !== undefined ? `(${r.turn}ターン目)` : ""}:{STATUS[r.status]}
              {r.reason ? `(${r.reason})` : ""}
              {r.etaSec !== undefined ? `・到着 ${clockOf(info.startHour, r.etaSec, info.startDate)}` : ""}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** 戦闘機の使い方のボタン(計画中だけ押せる。次の出撃から効く) */
function FighterUseButtons({ game, forceId, squadron, current }: { game: Game; forceId: string; squadron: string; current: FighterUse }) {
  const { s } = game;
  const info = s.info!;
  const planning = s.phase === "planning";
  const pendingAt = s.hq.findIndex((c) => c.type === "airFighterUse" && c.force === forceId && c.squadron === squadron);
  const pending = pendingAt >= 0 ? (s.hq[pendingAt] as { use: FighterUse }).use : undefined;
  const shown = pending ?? current;
  const choose = (use: FighterUse) => {
    if (pendingAt >= 0) game.removeHq(pendingAt);
    if (use !== current) game.addHq({ side: info.mySide, type: "airFighterUse", force: forceId, squadron, use });
  };
  return (
    <div className="row fighter-use" data-testid={`fighter-use-${squadron}`}>
      <span className="muted">使い方:</span>
      {FIGHTER_USES.map((u) => (
        <button key={u} className={u === shown ? "active" : ""} disabled={!planning} title={FIGHTER_USE_TIP[u]} data-testid={`fighter-use-${squadron}-${u}`} onClick={() => choose(u)}>
          {FIGHTER_USE_NAME[u]}
        </button>
      ))}
      {pending && pending !== current ? <span className="muted">(次のターンから)</span> : null}
    </div>
  );
}

function isFlyable(w: string, info: ScenarioInfo): boolean {
  // 画面には天候ごとの飛べる・飛べないが来ていないので、名前のない天候は飛べるとみる
  return !(info.noFlyWeather ?? []).includes(w);
}

/** 帰ってきて積み直し中の機数 */
function recovering(st: AirForceState, squadron: string, t: number): number {
  return (st.squadrons[squadron]?.recovering ?? []).filter((r) => r.until > t).reduce((n, r) => n + r.n, 0);
}
