import { onRoute as onEscapeRoute } from "./escape.js";
import { CommanderLine, commandersFor } from "./Commander.js";
import { estimateEnemyLoss, isNightTurn, previewFireObservation, type FireObservation, type HqCommand, type OwnUnitView, type TurnEvent, type UnitOrder } from "@brigade/sim-core";
import { useState } from "react";
import type { AttachmentInfo, ScenarioInfo } from "@brigade/protocol";
import { OrgModal } from "./Catalog.js";
import { SquadronControls, stopReasonText } from "./Squadron.js";
import { AirGroupControls, ShipStatus } from "./FleetList.js";
import { commandName, controls, isAmbushTeam, formationUnits, intendedMode, isAir, isShip, squadronFlagshipOf, squadronIdOf, squadronMates, hasContent, REPLAY_SPEEDS, type Game } from "./game.js";
import { SettingsModal } from "./Settings.js";
import { getPref } from "./prefs.js";
import { clockOf } from "./geo.js";
import { previewLines } from "./preview.js";
import { gaugeDelta, ModifierCard, UnitFights } from "./Report.js";
import { RoomBadge } from "./Online.js";
import { downloadRecord } from "./saves.js";
import { commandColor, SIDE_COLORS } from "./MapView.js";
import { SymbolIcon } from "./SymbolIcon.js";
import { conditionText, lossGoals, tierText } from "./victory.js";
import { unitLabel } from "./names.js";
import { describe } from "./eventText.js";
import { FIGHTER_USE_NAME } from "./AirOps.js";

const ENCIRCLE_CAUSE: Record<"ring" | "trapped" | "isolated", string> = {
  ring: "全方向の逃げ道が、突破できない敵の阻止圏か通れない地形でふさがれています。",
  trapped: "潰走して逃げようとしたが、逃げ道をふさがれて動けませんでした。",
  isolated: "補給路から切れて弾薬が尽き、近くに敵がいます(囲まれていなくても孤立とみなします)。",
};

const pct = (v: number) => `${Math.round(v * 100)}%`;
/** 段列の足・中の偵察の要素(docs/research/organic-recon-trains.md) */
const TRAINS_NAME: Record<"motor" | "horse" | "porter", string> = { motor: "自動車", horse: "馬", porter: "駄馬・人力" };
const RECON_NAME: Record<"horse" | "bicycle" | "motor", string> = { horse: "乗馬偵察小隊", bicycle: "自転車偵察小隊", motor: "車両の偵察小隊" };
const FORMATION: Record<string, string> = { column: "縦隊", deploying: "展開中", deployed: "展開済み" };
const label = unitLabel;

/** 砲弾の残りを「1門あたり何発・続けて撃てる時間・1日に戻る量」で言い直す(数値は目安) */
export function shellText(share: number, sh: { guns: number; roundsPerGun: number; sharePerHour: number } | undefined): { rounds: string; hours: string } | null {
  if (!sh || sh.sharePerHour <= 0) return null;
  const h = share / sh.sharePerHour;
  return {
    rounds: `1門あたり約${Math.round(share * sh.roundsPerGun)}発`,
    hours: share <= 0 ? "撃てません" : h < 1 ? `続けて撃てるのは約${Math.max(5, Math.round((h * 60) / 5) * 5)}分` : `続けて撃てるのは約${h < 3 ? h.toFixed(1) : Math.round(h)}時間`,
  };
}

function ShellGauge({ u, info, before }: { u: { id: string; indirectAmmo: number; supplied: boolean }; info: ScenarioInfo; before: number | undefined }) {
  const sh = info.shells?.[u.id];
  const t = shellText(u.indirectAmmo, sh);
  const delta = before !== undefined ? u.indirectAmmo - before : undefined;
  return (
    <>
      <Bar name="砲弾" value={u.indirectAmmo} delta={delta} />
      {t && sh && (
        <p className={u.indirectAmmo < 0.25 ? "note" : "muted"} data-testid="shell-detail">
          {u.indirectAmmo <= 0 ? "砲弾がありません。補給が届くまで砲撃できません。" : `${t.rounds}(${sh.guns}門・満載 ${Math.round(sh.roundsPerGun)}発/門)・${t.hours}。`}
          {sh.refillPerDay !== undefined &&
            (u.supplied
              ? `補給路から1日に約${Math.round(sh.refillPerDay * sh.roundsPerGun)}発/門戻る(集積所の弾薬が足りれば)。`
              : "補給切れ:砲弾は戻りません。")}
          {u.indirectAmmo > 0 && u.indirectAmmo < 0.25 ? "残りわずかです。大事な目標に取っておいてください。" : ""}
        </p>
      )}
    </>
  );
}

function Bar({ name, value, bad = false, delta, ceiling }: { name: string; value: number; bad?: boolean; delta?: number | undefined; ceiling?: number | undefined }) {
  // bad = true は「多いほど悪い」ゲージ(制圧・疲労)
  const v = Math.max(0, Math.min(1, value));
  const danger = bad ? v > 0.5 : v < 0.5;
  // 前のターンに減った分を薄い色で残す(多いほど悪いゲージは増えた分)
  const lost = delta !== undefined && !bad && delta < -0.002 ? Math.min(1 - v, -delta) : 0;
  const worse = delta !== undefined && (bad ? delta > 0.005 : delta < -0.002);
  const better = delta !== undefined && (bad ? delta < -0.005 : delta > 0.002);
  return (
    <div className="bar">
      <span>{name}</span>
      <div className="track">
        <div className="fill" style={{ width: pct(v), background: danger ? "#c0392b" : "#3a7d44" }} />
        {lost > 0 && <div className="lost" style={{ left: pct(v), width: pct(lost) }} />}
        {ceiling !== undefined && ceiling < 0.995 && (
          <div className="ceiling" style={{ left: pct(ceiling), width: pct(1 - ceiling) }} title={`損耗のため、休んでも ${pct(ceiling)} までしか戻りません`} />
        )}
      </div>
      <span className="num">
        {pct(v)}
        {worse && <span className="down">{bad ? "▲" : "▼"}{Math.round(Math.abs(delta!) * 100) || "<1"}</span>}
        {better && <span className="up">{bad ? "▼" : "▲"}{Math.round(Math.abs(delta!) * 100) || "<1"}</span>}
      </span>
    </div>
  );
}

/** 勝利条件に損耗率がある(撃滅・漸減・消耗抑制)作戦で、損耗の見積もりとしきい値を見せる */
function AttritionGauge({ game }: { game: Game }) {
  const { s } = game;
  const info = s.info!;
  const view = s.view!;
  const mine = info.victory[info.mySide];
  if (!mine) return null;
  const goals = lossGoals(mine);
  const name = (k: "limited" | "decisive") => (k === "decisive" ? "決定的" : "限定的");
  const enemyGoal = goals.filter((g) => g.enemyMin !== undefined).map((g) => `${name(g.tier)} ${Math.round(g.enemyMin! * 100)}%以上`);
  const ownGoal = goals.filter((g) => g.ownMax !== undefined).map((g) => `${name(g.tier)} ${Math.round(g.ownMax! * 100)}%以下`);
  if (enemyGoal.length === 0 && ownGoal.length === 0) return null;
  return (
    <span title="敵の損耗は、見つけた敵の撃破と推定戦力からの見積もりです(正確な値は戦闘の終わりに分かります)。自軍の損耗は正確な値です。">
      {enemyGoal.length > 0 && `敵の損耗(見積もり)${Math.round(estimateEnemyLoss(view.contacts) * 100)}%(勝利:${enemyGoal.join("・")})・`}
      自軍の損耗 {Math.round(view.ownLoss * 100)}%{ownGoal.length > 0 && `(勝利:${ownGoal.join("・")})`}
    </span>
  );
}

/**
 * 勝利条件(右の欄の上に貼りつけて、いつも見せる)。決定的・限定的の段階と、勝利点の条件ごとのいまの様子
 * (目標の持ち主・自軍の損耗は正確、敵の損耗は見積もり。そのほかは戦闘の終わりに判定)
 */
export function VictoryPanel({ game }: { game: Game }) {
  const { s } = game;
  const [open, setOpen] = useState(true);
  const info = s.info!;
  const view = s.view!;
  const mine = info.victory[info.mySide];
  if (!mine) return null;
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  const enemyLoss = estimateEnemyLoss(view.contacts);
  /** いまの様子(○ 満たしている・× 満たしていない・null 終わるまで分からない)と、その説明 */
  const status = (c: (typeof mine.conditions)[number]): { ok: boolean | null; note: string } => {
    switch (c.type) {
      case "hold":
      case "holdUntil": {
        const h = view.objectives[c.objective];
        return { ok: h === info.mySide, note: h === info.mySide ? "保持中" : h ? "敵が保持" : "誰も保持していない" };
      }
      case "enemyLoss":
        return { ok: enemyLoss >= c.min, note: `見積もり ${pct(enemyLoss)}` };
      case "ownLoss":
        return { ok: view.ownLoss <= c.max, note: `いま ${pct(view.ownLoss)}` };
      case "lossRatio":
        return { ok: view.ownLoss <= enemyLoss * c.max, note: `自軍 ${pct(view.ownLoss)}・敵(見積もり)${pct(enemyLoss)}` };
      default:
        return { ok: null, note: "終わったときに判定" };
    }
  };
  const left = info.maxTurns - view.turn + 1;
  // いま満たしている条件の勝利点の合計(見込み。ターンごとにたまる条件と、終わるまで分からない条件は数えない)
  const points = mine.conditions.filter((c) => !(c.type === "hold" && c.perTurn) && status(c).ok === true).reduce((n, c) => n + c.points, 0);
  return (
    <section className="victory-panel" data-testid="victory-panel">
      <h3 onClick={() => setOpen(!open)} title="押すと畳む・広げる">
        {open ? "▾" : "▸"} 勝利条件 <span className="muted">(残り {left} ターン)</span>
      </h3>
      {open && (
        <>
          <p className="tier">
            <b>決定的</b> {tierText(mine, mine.decisive, info.objectives)}
          </p>
          <p className="tier">
            <b>限定的</b> {tierText(mine, mine.limited, info.objectives)}
          </p>
          {info.escape.routes.length > 0 && (
            <p className="tier note" data-testid="escape-note">
              {view.turn >= Math.min(...info.escape.routes.map((e) => e.fromTurn))
                ? info.escape.routes.some((e) => e.edge)
                  ? "脱出路が開いています(自陣営の後ろの地図の端の緑の帯)。端に着いた艦は戦隊の欄の「撤退」で去れますが、相手の決定的勝利になります。"
                  : "脱出路が開いています(地図の緑の円)。撤退すると部隊は残せますが、相手の決定的勝利になります。"
                : `脱出路は ${Math.min(...info.escape.routes.map((e) => e.fromTurn))} ターン目に開きます。`}
            </p>
          )}
          <p className="tier muted" title="いま満たしている条件の勝利点の合計です。ターンごとにたまる条件と、終わったときに判定する条件は入っていません">
            いまの勝利点(見込み){points}
          </p>
          <ul className="conditions">
            {mine.conditions
              .map((c) => {
                const st = status(c);
                return (
                  <li key={c.id} className={st.ok === true ? "ok" : st.ok === false ? "ng" : ""}>
                    <span className="mark">{st.ok === true ? "○" : st.ok === false ? "×" : "・"}</span>
                    {conditionText(c, info.objectives)}
                    {c.points > 0 && <span className="muted">(勝利点 {c.points})</span>}
                    {c.secret && <span className="muted">(秘密)</span>}
                    <span className="muted note-inline"> — {st.note}</span>
                  </li>
                );
              })}
          </ul>
        </>
      )}
    </section>
  );
}

/** 秘密の副目標(自陣営が引いたもの。中身は札に。敵にもあれば、数だけ) */
function SecretBadge({ game }: { game: Game }) {
  const info = game.s.info!;
  const mine = (info.victory[info.mySide]?.conditions ?? []).filter((c) => c.secret);
  const enemy = Object.entries(info.victory)
    .filter(([s]) => s !== info.mySide)
    .reduce((n, [, v]) => n + (v.secretPool?.count ?? 0) + v.conditions.filter((c) => c.secret).length, 0);
  if (mine.length === 0 && enemy === 0) return null;
  const list = mine.map((c) => `・${conditionText(c, info.objectives)}(勝利点 ${c.points})`).join("\n");
  return (
    <span className="secret-badge" data-testid="secret-badge" title={`${mine.length ? `秘密の副目標(相手には見えない。勝利点を足す)\n${list}` : ""}${enemy ? `\n敵にも秘密の副目標が ${enemy} 個ある(終わったときに分かる)` : ""}`}>
      {mine.length > 0 && `秘密の副目標 ${mine.map((c) => conditionText(c, info.objectives)).join("・")}`}
      {enemy > 0 && `${mine.length ? "・" : ""}敵の秘密 ${enemy}`}
    </span>
  );
}

/** 死守の重み(下書きの死守命令の分も足して見せる) */
function LastStandGauge({ game }: { game: Game }) {
  const { s } = game;
  const info = s.info!;
  const view = s.view!;
  const lastStandIds = new Set(info.stances.filter((x) => x.lastStand).map((x) => x.id));
  const drafted = Object.values(s.orders).filter((o) => {
    const u = view.own.find((x) => x.id === o.unitId);
    return o.stance !== undefined && lastStandIds.has(o.stance) && u && u.stance !== o.stance && u.pendingStance !== o.stance;
  }).length;
  const L = info.lastStand;
  const gauge = view.lastStand + (s.phase === "planning" ? drafted * L.gaugePerOrder : 0);
  if (gauge <= 0) return null;
  const recovery = Math.max(L.moraleRecoveryFloor, 1 - gauge * L.moraleRecoveryPenaltyPerPoint);
  return (
    <span className={recovery < 0.7 ? "over" : ""} title={`死守を命じるたびにたまり、1ターンに ${L.decayPerTurn} ずつ抜けます。重いほど全軍の士気の回復が遅くなります。`}>
      死守の重み {gauge.toFixed(2)}(全軍の士気の回復 −{Math.round((1 - recovery) * 100)}%)
    </span>
  );
}

/** 設定の「ターン終了の前に確かめる」:このターンに命令していない自分の受け持ちの陸の部隊があれば、数を出して確かめる */
function confirmEndTurn(game: Game): boolean {
  if (!getPref("confirmEndTurn")) return true;
  const { s } = game;
  const idle = (s.view?.own ?? []).filter((u) => u.strength > 0 && !isShip(u) && !isAir(u) && controls(s, u.id) && !(s.orders[u.id] && hasContent(s.orders[u.id]!)));
  if (!idle.length) return true;
  return window.confirm(`このターンに命令していない部隊が ${idle.length} あります(前のターンの命令は続きます)。ターンを終えますか?`);
}

export function TopBar({ game }: { game: Game }) {
  const { s, supportUsed, supportLeft } = game;
  const [settingsOpen, setSettingsOpen] = useState(false);
  const info = s.info!;
  const view = s.view!;
  const income = info.commandPoints;
  const night = view.phase === "night";
  return (
    <header className="topbar">
      <strong>{info.name}</strong>
      <span>
        ターン {Math.min(view.turn, info.maxTurns)} / {info.maxTurns}
      </span>
      {view.stoppedBy && (
        <span className="warn" data-testid="sea-stopped" title="海戦のターンは、出来事が起きるとその場で止まり、命令し直せます(残りは続きから)">
          ターンの途中で止まった:{stopReasonText(view.stoppedBy)}
        </span>
      )}
      <span>{night ? `夜間フェイズ(${info.night?.hours ?? "?"}時間)` : clockOf(info.startHour, view.time, info.startDate)}</span>
      <span>天候:{info.weatherNames[view.weather] ?? view.weather}</span>
      {info.comms?.trial && (
        <span data-testid="comms-trial-badge" title="連絡の決まり(試し):無線のない部隊は電話線の先から離れると、観測射撃の修正が伝令の分だけ遅れる。部隊ごとの様子はユニットの欄の「連絡」">
          連絡(試し)
        </span>
      )}
      {info.airPrelude && (
        <span
          data-testid="air-prelude-badge"
          title={`前段の航空戦(${info.airPrelude.mode === "auto" ? "AI 同士で解いた" : "遊んだ"})の結果。飛行隊の機数に掛けた割合:\n${info.sides
            .map((x) => {
              const a = info.airPrelude!.sides[x.id];
              return a ? `${x.name}:戦闘機 ${Math.round(a.fighters * 100)}%・攻撃機 ${Math.round(a.strike * 100)}%・飛行場 ${Math.round(a.bases * 100)}%` : "";
            })
            .filter(Boolean)
            .join("\n")}`}
        >
          前段の航空戦:{info.airPrelude.winner ? `${info.sides.find((x) => x.id === info.airPrelude!.winner)?.name ?? info.airPrelude.winner}の${info.airPrelude.level === "decisive" ? "決定的勝利" : "限定的勝利"}` : "引き分け"}
        </span>
      )}
      {(view.ground.mud >= 0.05 || view.ground.snow >= 0.05) && (
        <span title="地面の状態(雨でぬかるみ、雪で積雪がたまり、晴れると少しずつ戻る)。道路以外の移動、とくに車両が遅くなる。道路の行軍はあまり落ちない">
          地面:{[view.ground.mud >= 0.05 ? `ぬかるみ ${Math.round(view.ground.mud * 100)}%` : "", view.ground.snow >= 0.05 ? `積雪 ${Math.round(view.ground.snow * 100)}%` : ""].filter(Boolean).join("・")}
        </span>
      )}
      <span title="情報の霧の濃さ。濃いほど敵を見つけにくく、見つけた敵の大きさの見積もりも外れやすい">情報の霧:{info.fogDensityName}</span>
      <span
        className={supportLeft !== null && supportUsed > supportLeft ? "over" : ""}
        data-testid="command-points"
        title={
          income === null
            ? "支援ポイント:この陣営は無制限です。部隊への命令はいつでも出せます。"
            : `支援ポイント:砲撃・航空の要請・近接航空支援・艦砲射撃・空挺降下・伏撃班・橋の爆破と修理に1つずつ使います。部隊への命令・斥候・撤退・工兵の作業には使いません。1ターンに ${income} ずつ増え、使わなかった分は上限なく次のターンへ持ち越します。`
        }
      >
        支援ポイント {supportUsed} / {supportLeft ?? "∞"}
        {income !== null && <span className="muted">(+{income}/ターン)</span>}
      </span>
      {(info.air.fighters || info.air.strike) && (
        <span title="空域ごとの制空権の平均(空域ごとの値は地図に出ます)。制空任務を出した空域だけ動きます。低い空域ほど空襲・空輸・近接航空支援が迎撃されやすく、効果も落ちます。">
          制空権 平均 {Math.round((view.airControl.reduce((a, b) => a + b, 0) / Math.max(1, view.airControl.length)) * 100)}%
        </span>
      )}
      <LastStandGauge game={game} />
      {s.online && (
        <>
          <span title="オンライン対戦の部屋の合言葉">部屋 {s.online.code}</span>
          <RoomBadge status={s.online.status} mySide={info.mySide} mySeat={s.online.seat} sideName={(id) => info.sides.find((x) => x.id === id)?.name ?? id} />
        </>
      )}
      {s.record && (
        <button title="戦闘の記録をファイルに書き出す(ターンを進めるたびに、ブラウザにも自動で保存しています)" onClick={() => downloadRecord(s.record!, `${info.id}-${info.mySide}-t${view.turn}`)}>
          保存
        </button>
      )}
      <button onClick={() => game.toMenu(s.info?.id.startsWith("camp:") ? "campaign" : "title")} title={s.info?.id.startsWith("camp:") ? "戦役地図へ(戦闘は自動で保存してあり、戦役地図の「指揮を続ける」で再開できます)" : "表紙へ(戦闘は自動で保存してあり、「続きから」で再開できます)"} data-testid="to-menu">
        {s.info?.id.startsWith("camp:") ? "戦役地図へ" : "表紙へ"}
      </button>
      <AttritionGauge game={game} />
      <SecretBadge game={game} />
      <span className="spacer" />
      <button onClick={() => setSettingsOpen(true)} title="音・表示・再生の速さ" data-testid="open-settings">
        設定
      </button>
      {settingsOpen && <SettingsModal game={game} onClose={() => setSettingsOpen(false)} />}
      {s.phase === "planning" && (
        <button className="primary" onClick={() => confirmEndTurn(game) && game.endTurn()} data-testid="end-turn">
          ターン終了
        </button>
      )}
      {s.phase === "waiting" && <span className="loading" data-testid="waiting">{s.online ? "相手の命令を待っています…" : "解決中…"}</span>}
      {s.phase === "replay" && (
        <span className="replay-ctl" data-testid="replay-ctl">
          再生の速さ
          {REPLAY_SPEEDS.map((v) => (
            <button key={v} className={s.replaySpeed === v ? "on" : ""} onClick={() => game.setReplaySpeed(v)} data-testid={`replay-speed-${v}`} title={`${v}倍`}>
              {v === 0.25 ? "とても遅い" : v === 0.5 ? "遅い" : v === 1 ? "普通" : "速い"}
            </button>
          ))}
          <button onClick={game.toggleReplayPause} data-testid="replay-pause">
            {s.replayPaused ? "▶ 続ける" : "❚❚ 止める"}
          </button>
        </span>
      )}
      {s.phase === "replay" && <button onClick={game.skipReplay}>再生を飛ばす</button>}
    </header>
  );
}

export function UnitList({ game }: { game: Game }) {
  const { s } = game;
  const info = s.info!;
  const planning = s.phase === "planning";
  const formations = Object.entries(info.formations);
  const alive = new Set(s.view!.own.map((u) => u.id));
  const sideIdx = Math.max(0, info.sides.findIndex((x) => x.id === info.mySide));
  const colorOf = (id: string) => commandColor(info, id, sideIdx, s.online?.commands);
  // 指揮区分の色の凡例(受け持つ人:あなた・仲間の座席・AI)
  const legend =
    info.commands && info.commands.length > 1
      ? info.commands.map((c) => {
          const seat = s.online?.status?.seats.find((x) => x.side === info.mySide && x.commands.includes(c.id));
          const who = s.online?.commands?.includes(c.id) ? "あなた" : seat ? `仲間(${seat.seat}${seat.ai ? "・AIが代行中" : ""})` : s.online ? "AI" : "";
          const unit = Object.entries(info.unitCommands ?? {}).find(([, x]) => x === c.id)?.[0];
          return { id: c.id, name: c.name, who, color: unit ? colorOf(unit) : "#888" };
        })
      : null;
  return (
    <section>
      <h3>自軍</h3>
      {legend && (
        <ul className="command-legend" data-testid="command-legend">
          {legend.map((c) => (
            <li key={c.id}>
              <span className="swatch" style={{ background: c.color }} />
              {c.name}
              {c.who && <span className="muted">:{c.who}</span>}
            </li>
          ))}
        </ul>
      )}
      {planning && formations.length > 0 && (
        <ul className="units formations" data-testid="formation-list">
          {formations.map(([id, f]) => {
            const members = formationUnits(info.formations, id).filter((u) => alive.has(u));
            if (members.length === 0) return null;
            const depth = (() => {
              let d = 0;
              for (let x = f.parent; x && d < 8; x = info.formations[x]?.parent) d++;
              return d;
            })();
            return (
              <li
                key={id}
                className={s.groupFormation === id ? "sel" : ""}
                style={{ paddingLeft: 4 + depth * 12 }}
                title={`${f.name}の隷下 ${members.length} 部隊をまとめて選ぶ`}
                onClick={() => game.setGroup(members, id)}
                data-testid={`formation-${id}`}
              >
                <span>{f.name}</span>
                <span className="muted">{members.length}部隊</span>
              </li>
            );
          })}
        </ul>
      )}
      <ul className="units">
        {[...s.view!.own].sort((a, b) => (a.id < b.id ? -1 : 1)).map((u) => (
          <li
            key={u.id}
            className={s.selected === u.id || s.group.includes(u.id) ? "sel" : ""}
            onClick={(e) => (e.shiftKey && planning ? game.toggleGroup(u.id) : game.select(u.id))}
            data-testid={`unit-${u.id}`}
          >
            <span>
              {legend && <span className="swatch" style={{ background: colorOf(u.id) }} />}
              {label(u.id)}
            </span>
            <span className="muted">
              {pct(u.strength)} {u.routed ? "潰走" : stateText(u, info)}
              {s.orders[u.id] ? " ●" : ""}
              {isAmbushTeam(u.id) ? "(伏撃班)" : !controls(s, u.id) ? `(仲間:${commandName(s, u.id)})` : ""}
            </span>
          </li>
        ))}
      </ul>
      {planning && <p className="muted">Shift+クリック(一覧・地図)でまとめて選ぶ。何も選んでいないときは、地図を Shift+ドラッグで範囲選択。地図の右クリックで、押した部隊(なければ選んでいる部隊)の移動命令を取り消す。</p>}
    </section>
  );
}

/** まとめて選んだ部隊の欄:選んだ部隊と、全部に効くボタン */
function GroupPanel({ game }: { game: Game }) {
  const { s } = game;
  const info = s.info!;
  const members = s.view!.own.filter((u) => s.group.includes(u.id));
  const planning = s.phase === "planning";
  const night = s.view!.phase === "night";
  const formation = s.groupFormation ? info.formations[s.groupFormation] : undefined;
  const orders = members.map((u) => s.orders[u.id] ?? { unitId: u.id });
  const modes = new Set(members.map((u) => intendedMode(u, s.orders[u.id])));
  const stances = new Set(members.map((u) => s.orders[u.id]?.stance ?? u.pendingStance ?? u.stance));
  const branches = new Set(members.map((u) => u.branch));
  return (
    <section data-testid="group-panel">
      <h3>
        {formation ? formation.name : "まとめて選んだ部隊"}({members.length}部隊)
      </h3>
      <ul className="units">
        {members.map((u) => (
          <li key={u.id} onClick={() => game.toggleGroup(u.id)} title="押すと、まとめた選択から外す">
            <SymbolIcon symbols={info.symbols} branch={u.branch} toe={u.toe} color={SIDE_COLORS[Math.max(0, info.sides.findIndex((x) => x.id === info.mySide))] ?? "#333"} size={0.5} />
            <span>{label(u.id)}</span>
            <span className="muted">
              {pct(u.strength)} {stateText(u, info)}
              {s.orders[u.id] ? " ●" : ""}
            </span>
          </li>
        ))}
      </ul>
      <p className="muted" data-testid="group-cost">
        {formation ? `${formation.name}への命令として、隷下へまとめて出します。` : "選んだ部隊へまとめて出します。"}部隊への命令は支援ポイントを使いません(下書き:{orders.filter(hasContent).length}部隊)。
      </p>
      {planning && (
        <div className="controls">
          <div className="row">
            隊形:
            <button
              className={modes.size === 1 && modes.has("march") ? "on" : ""}
              data-testid="group-column"
              onClick={() => game.setGroupOrder(() => ({ moveMode: "march", deployAfterStop: false }))}
            >
              {night ? "縦隊(浸透移動)" : "縦隊"}
            </button>
            <button
              className={modes.size === 1 && modes.has("combat") ? "on" : ""}
              data-testid="group-deploy"
              onClick={() => game.setGroupOrder((u) => ({ moveMode: "combat", deployAfterStop: u.formation === "column" ? true : undefined }))}
            >
              {night ? "展開(夜襲)" : "展開"}
            </button>
            {modes.size > 1 && <span className="muted">(混在)</span>}
          </div>
          <div className="row">
            姿勢:
            <select
              value={stances.size === 1 ? [...stances][0] : ""}
              onChange={(e) => e.target.value && game.setGroupOrder((u) => (stanceUsable(info.stances.find((x) => x.id === e.target.value), u) ? { stance: e.target.value } : {}))}
              data-testid="group-stance"
            >
              {stances.size > 1 && <option value="">(混在)</option>}
              {info.stances
                .filter((st) => !st.branches || [...branches].some((b) => st.branches!.includes(b)))
                .map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.name}
                    {st.branches ? "(取れる部隊だけ)" : ""}
                  </option>
                ))}
            </select>
          </div>
          <label className="row">
            <input type="checkbox" onChange={(e) => game.setGroupOrder(() => ({ deployAfterStop: e.target.checked }))} data-testid="group-deploy-after-stop" />
            到着したら展開(縦隊の部隊)
          </label>
          <div className="row">
            <button onClick={() => game.setGroupOrder(() => ({ waypoints: [] }))}>全部停止</button>
            <button onClick={() => members.forEach((u) => game.clearOrder(u.id))}>命令を取り消す</button>
            <button onClick={() => game.select(null)}>選択を解く</button>
          </div>
          <p className="muted">地図を押すと、その地点を中心に横一列に並ぶ目的地。押したままドラッグで正面の向き(省くと今の位置から目的地の方)。砲兵は列の後ろに並びます。</p>
        </div>
      )}
    </section>
  );
}

export function UnitPanel({ game }: { game: Game }) {
  const { s } = game;
  /** 編制の線図を開いているか */
  const [orgOpen, setOrgOpen] = useState(false);
  const info = s.info!;
  const u = s.view!.own.find((x) => x.id === s.selected);
  if (s.group.length >= 2) return <GroupPanel game={game} />;
  if (!u) return <section className="muted">部隊を選ぶと、状態と命令が出ます。</section>;
  const order: UnitOrder = s.orders[u.id] ?? { unitId: u.id };
  const mode = intendedMode(u, s.orders[u.id]);
  const hasDest = (order.waypoints ?? u.route).length > 0;
  const stance = order.stance ?? u.pendingStance ?? u.stance;
  // 陣営を何人かで受け持つとき、仲間の受け持ちの部隊は見るだけ(命令は出せない)
  const mine = controls(s, u.id);
  const planning = s.phase === "planning" && mine;
  const night = s.view!.phase === "night";
  const depot = s.view!.depots[0];
  const rest = depot ? info.roads.nodes[depot.nodeId] : undefined;
  const conditional = order.conditional !== undefined ? order.conditional : u.conditional;
  // 条件付き命令(ユーザー判断で選択肢を入れ替えた):逆襲・撃たれたら死守・撃たれたら後退・損害で後退
  const holdStance = info.stances.find((st) => st.lastStand && (!st.branches || st.branches.includes(u.branch)));
  const condKey = !conditional
    ? "none"
    : conditional.when.type === "enemyDetected" && conditional.then.counterattack
      ? "counter"
      : conditional.when.type === "underFire"
        ? conditional.then.stance !== undefined && conditional.then.waypoints === undefined
          ? "fireHold"
          : "fireBack"
        : conditional.when.type === "strengthBelow"
          ? "loss"
          : "other";
  const setCond = (k: string) => {
    if (k === "none") return game.setOrder(u.id, { conditional: null });
    if (k === "counter") return game.setOrder(u.id, { conditional: { when: { type: "enemyDetected", withinM: 1500 }, then: { counterattack: true } } });
    if (k === "fireHold" && holdStance) return game.setOrder(u.id, { conditional: { when: { type: "underFire" }, then: { stance: holdStance.id } } });
    if (!rest) return;
    // 下がるときは動ける姿勢に戻す(死守・伏撃のままでは動けない。切替中は標準扱いで動ける)
    const then = { waypoints: [{ x: rest.x, y: rest.y }], moveMode: "march" as const, stance: info.defaultStance };
    game.setOrder(u.id, {
      conditional: k === "fireBack" ? { when: { type: "underFire" }, then } : { when: { type: "strengthBelow", threshold: 0.5 }, then },
    });
  };
  return (
    <section data-testid="unit-panel">
      <h3>
        <SymbolIcon symbols={info.symbols} branch={u.branch} toe={u.toe} color={SIDE_COLORS[Math.max(0, info.sides.findIndex((x) => x.id === info.mySide))] ?? "#333"} size={0.8} />
        {(() => {
          // 艦は戦隊に命令するので、見出しは戦隊の名前(旗艦の名前を添える)
          const fid = isShip(u) && s.view?.squadrons ? squadronIdOf(u.id, s.view) : undefined;
          return fid && info.formations[fid] ? `${info.formations[fid]!.name}(旗艦 ${label(u.id)})` : label(u.id);
        })()}{" "}
        <button className="link muted" onClick={() => setOrgOpen(true)} title="編制(人員・装備の線図)を見る" data-testid="unit-org">
          {info.toeNames[u.toe]}
        </button>
      </h3>
      {orgOpen && <OrgModal toeId={u.toe} strength={u.strength} title={`${label(u.id)}の編制`} onClose={() => setOrgOpen(false)} />}
      {isAmbushTeam(u.id) && info.ambushTeam && (
        <p className="note" data-testid="unit-ambush-team">
          {label(u.id.replace(/~ambush$/, ""))}から分けて出した伏撃班です。着くと伏撃の姿勢を取り、撃ち合ってから {info.ambushTeam.returnAfterMinutes} 分たつか、元の部隊が{(info.ambushTeam.leashM / 1000).toFixed(0)}km より離れる・どちらかが潰走すると元の部隊へ戻ります。命令は出せませんが、司令部の「伏撃班を回収」で呼び戻せます。
          {u.ambushTeam?.recalled ? "(いま回収中で、元の部隊へ戻る途中です)" : ""}
        </p>
      )}
      {!mine && !isAmbushTeam(u.id) &&
        (() => {
          // 人の座らない指揮区分は味方の AI が動かす(仲間の席が AI に引き継がれているときも)
          const cid = info.unitCommands?.[u.id] ?? info.unitCommands?.[u.id.split("~")[0]!];
          const seat = s.online?.status?.seats.find((x) => x.side === info.mySide && cid !== undefined && x.commands.includes(cid));
          const who = !seat ? "味方の AI の受け持ち" : seat.ai ? `仲間の受け持ち(AI が代行中)` : "仲間の受け持ち";
          return (
            <p className="note" data-testid="unit-ally">
              {who}({commandName(s, u.id)})。見るだけで、命令は出せません。
            </p>
          );
        })()}
      {commandersFor(u.id, info.commanders ?? [], info.formations).map(({ c, share }) => (
        <p key={c.id} className="commander-row">
          <CommanderLine c={c} share={share} lost={s.view!.commandersLost?.includes(c.id) ?? false} />
        </p>
      ))}
      {info.attachments[u.toe] && (
        <ul className="attachments" data-testid="unit-attachments">
          {info.attachments[u.toe]!.map((a, i) => (
            <li key={i} title={`戦いの前に${label(a.from)}(${a.fromToeName})から配属。部隊の一部として撃ち、撃たれる(部隊の耐久の ${Math.round(a.share * 100)}%)`}>
              <SymbolIcon symbols={info.symbols} branch={a.branch} color={SIDE_COLORS[Math.max(0, info.sides.findIndex((x) => x.id === info.mySide))] ?? "#333"} size={0.5} />
              配属:{a.name}
              {a.count > 1 ? ` ×${a.count}` : ""}
              <span className="muted">
                ({label(a.from)}から・残り {Math.round(attachmentLeft(info.attachments[u.toe]!, a, u) * 100)}%{a.armored ? "・近くの敵からは歩兵が護衛" : ""})
              </span>
            </li>
          ))}
        </ul>
      )}
      {(isShip(u) || isAir(u)) && (
        <>
          {isShip(u) && <ShipStatus u={u} />}
          {isAir(u) && info.fleet && <AirGroupControls game={game} u={u} clock={(sec) => clockOf(info.startHour, sec, info.startDate)} />}
          <UnitFights game={game} unitId={u.id} />
          {isShip(u) && planning && !s.view?.squadrons && <FleetControls game={game} u={u} />}
          {isShip(u) && s.view?.squadrons && (
            <>
              {planning && <SquadronControls game={game} u={u} />}
              <ShipShells u={u} names={info.fleet?.gunNames} />
              {planning && <SquadronList game={game} u={u} />}
            </>
          )}
        </>
      )}
      {!isShip(u) && !isAir(u) && (() => {
        const d = s.phase === "planning" ? gaugeDelta(s.before[u.id], u) : null;
        return (
          <>
            <Bar name="戦力" value={u.strength} delta={d?.strength} />
            <Bar name="士気" value={u.morale} delta={d?.morale} ceiling={s.modifiers[u.id]?.moraleCeiling} />
            <Bar name="制圧" value={u.suppression} bad delta={d?.suppression} />
          </>
        );
      })()}
      {!isShip(u) && !isAir(u) && (
        <>
          <Bar name="疲労" value={u.fatigue} bad />
          {u.disorder !== undefined ? <Bar name="隊形の乱れ" value={u.disorder} bad /> : null}
          <Bar name="弾薬" value={u.ammo} />
          {info.shellsSeparate && (info.artilleryRanges[u.id] ?? 0) > 0 ? <ShellGauge u={u} info={info} before={s.phase === "planning" ? s.before[u.id]?.indirectAmmo : undefined} /> : null}
          {u.fuel < 1 || info.branchNames[u.branch] !== "歩兵" ? <Bar name="燃料" value={u.fuel} /> : null}
          <p className="muted">
            {FORMATION[u.formation]}・陣地 {u.entrenchment}・{u.supplied ? "補給あり" : "補給切れ"}
            {s.view!.support?.[u.id]?.trains ? `・段列:${TRAINS_NAME[s.view!.support[u.id]!.trains!]}` : ""}
            {s.view!.support?.[u.id]?.recon ? `・${RECON_NAME[s.view!.support[u.id]!.recon!]}` : ""}
            {commsText(s.view!.support?.[u.id]?.comms)}
            {u.routed ? "・潰走中" : ""}
            {(order.pursue !== undefined ? order.pursue : (u.pursuing ?? null)) !== null ? "・追撃中" : ""}
          </p>
          <ModifierCard mods={s.modifiers[u.id]} strength={u.strength} />
          <UnitFights game={game} unitId={u.id} />
          {u.crowding && u.crowding.sec > 0 && (
            <p className="note">
              味方と重なり合っています({Math.round(u.crowding.sec / 60)}分)。前衛と後衛の入れ替えのような短い重なりは構いませんが、居座ると砲撃・空襲の的になり、射撃と移動が落ち、混乱で士気が下がります。横へ離してください。
            </p>
          )}
          {u.encircle?.cause ? (
            <p className="note">
              包囲されています({u.encircledTurns}ターン目):{ENCIRCLE_CAUSE[u.encircle.cause]}
              士気が回復せず、士気か弾薬が尽きるか、包囲が続くと死守していても投降します。地図の線は逃げ道の判定(緑=開いている・赤=敵の阻止圏・茶=通れない地形)です。
            </p>
          ) : u.encircledTurns > 0 ? (
            <p className="note">
              包囲は解けました。数え({u.encircledTurns})が1ターンに1つずつ減り、0になるまで士気は回復しません。もう一度包囲されると、残った数えから重なります。
            </p>
          ) : u.encircle?.rays ? (
            <p className="note">逃げ道の一部がふさがれています(地図の赤・茶の線)。全方向がふさがれると包囲です。</p>
          ) : null}
        </>
      )}
      {planning && !u.routed && !isShip(u) && !isAir(u) && (
        <div className="controls">
          {night && <p className="note">夜は、目的地を指定した部隊だけが動きます(縦隊=浸透移動、展開=夜襲)。夜間行動は士気を大きく削ります。</p>}
          {(() => {
            // 死守・伏撃の間は動けない(姿勢を動ける姿勢に変える命令と一緒なら動ける)
            const cur = info.stances.find((x) => x.id === (u.pendingStance === null ? u.stance : info.defaultStance));
            const next = info.stances.find((x) => x.id === (s.orders[u.id]?.stance ?? u.pendingStance ?? u.stance));
            if (cur?.immobile && next?.immobile) return <p className="note">{cur.name}の間は移動できません。動かすには姿勢も変えてください。</p>;
            if (next?.lastStand && !cur?.lastStand) return <p className="note">死守:潰走せず踏みとどまりますが、崩れると戦力を大きく失います。命じるたびに「死守の重み」がたまり、全軍の士気の回復が遅くなります。</p>;
            return null;
          })()}
          <div className="row">
            隊形:
            <button
              className={mode === "march" ? "on" : ""}
              data-testid="formation-column"
              title="縦隊:速く動けるが撃てない。展開していた部隊は、次に動くときに縦隊になる"
              onClick={() => game.setOrder(u.id, { moveMode: "march", deployAfterStop: false })}
            >
              {night ? "縦隊(浸透移動)" : "縦隊"}
            </button>
            <button
              className={mode === "combat" ? "on" : ""}
              data-testid="formation-deploy"
              title="展開:遅いが戦える。縦隊からはその場で展開し(1ターン)、目的地があれば展開してから進む"
              onClick={() => game.setOrder(u.id, { moveMode: "combat", deployAfterStop: u.formation === "column" ? true : undefined })}
            >
              {night ? "展開(夜襲)" : "展開"}
            </button>
          </div>
          <p className="muted">
            {mode === "march"
              ? u.formation === "column"
                ? "縦隊で動きます(速いが撃てない)。"
                : "次に動くときに縦隊になります(それまでは展開のまま)。"
              : u.formation === "column"
                ? `その場で展開します(1ターン)${hasDest ? "。展開してから目的地へ進みます" : ""}。`
                : "展開のまま動きます(遅いが戦える)。"}
          </p>
          {(() => {
            const pv = order.waypoints?.length ? s.previews[u.id]?.preview : undefined;
            if (!order.waypoints?.length) return null;
            if (!pv) return <p className="muted preview">経路を見積もっています…</p>;
            const clock = (sec: number) => clockOf(info.startHour, s.view!.time + sec, info.startDate);
            return (
              <ul className="preview" data-testid="route-preview">
                {previewLines(pv, s.view!.turn, clock).map((l, i) => (
                  <li key={i} className={l.tone ?? ""}>
                    {l.text}
                  </li>
                ))}
              </ul>
            );
          })()}
          <div className="row">
            姿勢:
            <select value={stance} onChange={(e) => game.setOrder(u.id, { stance: e.target.value })} data-testid="stance">
              {info.stances
                .filter((st) => stanceUsable(st, u) || st.id === stance)
                .map((st) => (
                <option key={st.id} value={st.id}>
                  {st.name}
                </option>
              ))}
            </select>
            {u.pendingStance && <span className="muted">(切替中)</span>}
            {order.stance !== undefined && order.stance !== u.stance && info.stances.find((x) => x.id === u.stance)?.releaseImmediate && <span className="muted">(すぐ移る)</span>}
            {(() => {
              const st = info.stances.find((x) => x.id === u.stance);
              if (u.pendingStance || st?.effectTurns === undefined) return null;
              const left = st.effectTurns - u.stanceTurns;
              return left > 0 ? (
                <span className="muted">(あと {left} ターン)</span>
              ) : (
                <span className="note" title={`${st.name}の効果が切れました。別の姿勢に切り替えると、また使えます`}>
                  息切れ
                </span>
              );
            })()}
          </div>
          {(() => {
            const notes = info.stances.find((x) => x.id === stance)?.notes;
            return notes ? (
              <div className="muted stance-notes" data-testid="stance-notes">
                {notes}
              </div>
            ) : null;
          })()}
          {mode === "march" && (
            <label className="row" data-testid="deploy-after-stop">
              <input type="checkbox" checked={order.deployAfterStop ?? u.deployAfterStop} onChange={(e) => game.setOrder(u.id, { deployAfterStop: e.target.checked })} />
              到着したら展開
            </label>
          )}
          <div className="row">
            条件付き:
            <select value={condKey} onChange={(e) => setCond(e.target.value)} data-testid="conditional">
              <option value="none">なし</option>
              <option value="counter" title="見えている敵が1.5km以内に来たら、いちばん近い敵へ戦闘移動で出て攻める。予備からなら反撃の力が上がる">
                敵が1.5km以内 → 逆襲
              </option>
              {holdStance && (
                <option value="fireHold" title={`撃たれたら、その場で${holdStance.name}に切り替える`}>
                  撃たれたら → {holdStance.name}
                </option>
              )}
              <option value="fireBack" disabled={!rest} title="撃たれたら、集積所へ行軍で下がる">
                撃たれたら → 集積所へ後退
              </option>
              <option value="loss" disabled={!rest}>
                戦力50%未満 → 集積所へ後退
              </option>
              {condKey === "other" && <option value="other">(そのほかの条件)</option>}
            </select>
          </div>
          {/* その場で回頭(ユーザー判断):動かずに向きだけ変える。目的地は消して止まる。地図で部隊の印を押したままドラッグでも */}
          <div className="row" data-testid="turn-in-place">
            その場で回頭:
            {(
              [
                ["左へ45°", -45],
                ["右へ45°", 45],
                ["回れ右", 180],
              ] as const
            ).map(([label, d]) => (
              <button
                key={label}
                data-testid={`turn-${d}`}
                onClick={() => game.setOrder(u.id, { waypoints: [], pursue: undefined, facingOnArrival: (((order.facingOnArrival ?? u.facing) + d) % 360 + 360) % 360 })}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="row">
            <button onClick={() => game.setOrder(u.id, { waypoints: [] })}>停止</button>
            <button onClick={() => game.clearOrder(u.id)}>命令を取り消す</button>
          </div>
          <p className="muted">地図を押すと目的地、押したままドラッグで到着後の向き。Shift を押しながらで経由点を追加。敵の印を押すと追撃(その敵を追い続ける)。部隊の印を押したままドラッグすると、その場で回頭(動かずに向きだけ変える)。</p>
        </div>
      )}
    </section>
  );
}

function airKindName(kind: string): string {
  return (
    { airStrike: "空襲", airDrop: "空輸", closeAirSupport: "近接航空支援", airborneDrop: "空挺降下", airRecon: "航空偵察", interdiction: "補給線への攻撃", airSuperiority: "制空任務", airAssault: "空中機動" }[kind] ?? kind
  );
}

/** 空域のキー("列,行")を、地図での位置の名前に(北西・中央など。3×3 以外は「列-行」) */
function sectorName(key: string, info: ScenarioInfo): string {
  const [c, r] = key.split(",").map(Number) as [number, number];
  const { cols, rows } = info.airSectors;
  if (cols === 3 && rows === 3) return (["南", "", "北"][r] ?? "") + (["西", "", "東"][c] ?? "") || "中央";
  return `${c + 1}-${r + 1}`;
}

/** 任務が使う出撃枠(サーバーの数え方と同じ) */
/**
 * 配属された中隊の残りの割合。装甲の中隊は、部隊の装甲の部分の残り(armoredShare)から出す(歩兵の部隊の装甲の部分は配属の中隊だけ)。
 * 非装甲の中隊は部隊の戦力と同じ割合
 */
function attachmentLeft(list: AttachmentInfo[], a: AttachmentInfo, u: { strength: number; armoredShare?: number | undefined }): number {
  if (!a.armored) return u.strength;
  const base = list.filter((x) => x.armored).reduce((t, x) => t + x.share, 0);
  if (base <= 0) return u.strength;
  return Math.max(0, Math.min(1, (u.strength * (u.armoredShare ?? base)) / base));
}

function airCost(kind: string, escort = 0): { fighter: number; attack: number; transport: number } {
  if (kind === "airSuperiority" || kind === "airRecon") return { fighter: 1, attack: 0, transport: 0 };
  if (kind === "airDrop") return { fighter: 0, attack: 0, transport: 1 };
  if (kind === "airStrike" || kind === "interdiction" || kind === "closeAirSupport") return { fighter: escort, attack: 1, transport: 0 };
  return { fighter: 0, attack: 0, transport: 0 };
}

/** 砲撃の観測の見込み(短い文。弾着観測) */
const OBS_SHORT: Record<FireObservation, string> = { registered: "標定した地点", ground: "観測射撃", air: "観測機", unobserved: "地図射撃・散る" };

export function HqPanel({ game }: { game: Game }) {
  const { s } = game;
  const info = s.info!;
  const view = s.view!;
  const [escort, setEscort] = useState(0);
  if (s.phase !== "planning") return null;
  // 出撃枠の残り:その日の枠から、予約済み・下書きの任務が使う分を引く
  const left = { ...view.airSortiesLeft };
  const spend = (kind: string, e?: number) => {
    const c = airCost(kind, e);
    left.fighter -= c.fighter;
    left.attack -= c.attack;
    left.transport -= c.transport;
  };
  for (const m of view.airMissions) spend(m.kind, m.escort);
  for (const c of s.hq) spend(c.type, "escort" in c ? (c as { escort?: number }).escort : undefined);
  const esc = Math.min(escort, Math.max(0, left.fighter));
  const hasAir = info.air.fighters || info.air.strike || info.air.airlift;
  const nextNight = isNightTurn({ night: info.night }, view.turn + 1);
  // 弾着観測のある時代は、砲撃は要請したターンのうちに着弾する(このターンが夜でなければ撃てる)
  const fireNow = !!info.fireSameTurn && !isNightTurn({ night: info.night }, view.turn);
  const artillery = view.own.filter((u) => info.artilleryRanges[u.id] && !u.routed);
  const noShells = (u: { indirectAmmo: number }) => !!info.shellsSeparate && u.indirectAmmo <= 0;
  const shellHours = (u: { id: string; indirectAmmo: number }) => {
    const sh = info.shells?.[u.id];
    if (!sh || sh.sharePerHour <= 0 || u.indirectAmmo <= 0) return "";
    const h = u.indirectAmmo / sh.sharePerHour;
    return h < 1 ? `・約${Math.max(5, Math.round((h * 60) / 5) * 5)}分分` : `・約${h < 3 ? h.toFixed(1) : Math.round(h)}時間分`;
  };
  // 陣営の砲弾のまとめ(砲兵の満載に対する残りの割合と、少ない砲兵の数)
  const shellSummary = (() => {
    if (!info.shellsSeparate || !info.shells) return null;
    let have = 0, full = 0, low = 0, empty = 0;
    for (const u of artillery) {
      const sh = info.shells[u.id];
      if (!sh) continue;
      const load = sh.guns * sh.roundsPerGun * u.strength;
      have += load * u.indirectAmmo;
      full += load;
      if (u.indirectAmmo <= 0) empty++;
      else if (u.indirectAmmo < 0.25) low++;
    }
    return full > 0 ? { share: have / full, rounds: have, low, empty } : null;
  })();
  const patrolsLeft = (view.patrolsLeft ?? info.patrolsPerDay) - s.hq.filter((c) => c.type === "patrol").length;
  return (
    <section>
      <h3>司令部</h3>
      {nextNight && <p className="note">{fireNow ? "次のターンは夜です。航空は使えません(砲撃はこのターンのうちに着弾します)。" : "次のターンは夜です。砲撃・航空は使えません。"}</p>}
      {shellSummary && (
        <p className={shellSummary.share < 0.3 ? "note" : "muted"} data-testid="shell-summary" title="砲兵の手元の砲弾の合計(満載に対する割合)。部隊ごとの残りと続けて撃てる時間は、砲兵を選ぶと部隊の欄に出ます。補給路がつながっていれば、集積所の弾薬から少しずつ戻ります">
          砲弾(砲兵の手元):満載の{Math.round(shellSummary.share * 100)}%・約{Math.round(shellSummary.rounds).toLocaleString()}発
          {shellSummary.low > 0 ? `・残りわずか ${shellSummary.low}部隊` : ""}
          {shellSummary.empty > 0 ? `・砲弾なし ${shellSummary.empty}部隊` : ""}
        </p>
      )}
      {(!nextNight || fireNow) &&
        artillery.map((u) => {
          // 前のターンに撃たれた砲兵は、撃ち返されている間は砲撃できない(対砲兵戦)
          const pinned = info.fireBlockedUnderFire && !!u.underFire;
          return (
            <button
              key={u.id}
              onClick={() => game.setTargeting({ kind: "fireMission", unitId: u.id })}
              disabled={u.formation !== "deployed" || pinned || noShells(u)}
              title={pinned ? "前のターンに攻撃を受けたため、砲撃できません" : noShells(u) ? "砲弾がありません。補給が届くまで砲撃できません" : shellText(u.indirectAmmo, info.shells?.[u.id])?.rounds}
              data-testid={`fire-mission-${u.id}`}
            >
              砲撃:{label(u.id)}(射程 {Math.round(info.artilleryRanges[u.id]! / 1000)}km
              {info.shellsSeparate ? `・砲弾 ${Math.round(u.indirectAmmo * 100)}%${shellHours(u)}` : ""}){pinned ? "・攻撃を受けている" : ""}
              {noShells(u) ? "・砲弾なし" : ""}
            </button>
          );
        })}
      {!nextNight && hasAir && (
        <div className="air">
          <p className="muted">
            {info.air.fighters && `戦闘機 ${view.airGroups.fighters.toFixed(1)}編隊・残り ${left.fighter}回`}
            {info.air.strike && ` / 攻撃機 ${view.airGroups.attack.toFixed(1)}編隊・残り ${left.attack}回`}
            {info.air.airlift && ` / 輸送 残り ${left.transport}回`}
          </p>
          {info.air.fighters && info.air.strike && (
            <label title="空襲・補給線への攻撃・近接航空支援に付ける護衛の戦闘機。多いほど迎撃されにくいが、戦闘機の出撃枠を使う(制空任務に回せる分が減る)">
              護衛{" "}
              <select value={esc} onChange={(e) => setEscort(Number(e.target.value))}>
                {Array.from({ length: Math.max(0, Math.min(3, left.fighter)) + 1 }, (_, n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
          )}
          {info.air.strike && (
            <button
              onClick={() => game.setTargeting({ kind: "airStrike", escort: esc })}
              disabled={left.attack <= 0}
              title="次のターンに、選んだ地点のまわりを叩きます(誤射あり)。その空域の制空権が低いと迎撃されやすく、対空砲を持つ部隊のまわりでは攻撃機を失い効果も落ちます。"
            >
              空襲(攻撃機1{esc ? `+護衛${esc}` : ""})
            </button>
          )}
          {info.air.strike && (
            <button
              onClick={() => game.setTargeting({ kind: "interdiction", escort: esc })}
              disabled={left.attack <= 0}
              title={`次のターンに、選んだ地点のまわり ${Math.round(info.ranges.interdictionRadiusM / 1000 * 10) / 10}km の道路を叩きます。しばらくの間、そこを通る敵の補給が減り、行軍中の敵の縦隊にも損害を与えます(翌日に効く)。`}
            >
              補給線への攻撃(攻撃機1{esc ? `+護衛${esc}` : ""})
            </button>
          )}
          {info.air.fighters && (
            <button
              onClick={() => game.setTargeting({ kind: "airSuperiority" })}
              disabled={left.fighter <= 0}
              title="次のターンに、選んだ空域の制空権を取りに行きます。同じ空域に敵の戦闘機がいれば空戦になり、双方が編隊を失います(敵がどこに出したかは分かりません)。"
            >
              制空任務(戦闘機1・空域を選ぶ)
            </button>
          )}
          {info.air.airlift && (
            <button onClick={() => game.setTargeting({ kind: "airDrop" })} disabled={left.transport <= 0}>
              空輸(輸送1)
            </button>
          )}
        </div>
      )}
      {(() => {
        // 撤退:開いている脱出路の上にいて、見えている敵が近くにいない部隊(敵の位置はサーバーが本当の位置で確かめる)
        const open = info.escape.routes.filter((e) => view.turn >= e.fromTurn);
        if (open.length === 0) return null;
        const u = view.own.find((x) => x.id === s.selected);
        const onRoute = !!u && open.some((e) => onEscapeRoute(e, u.pos, info));
        const enemyNear = !!u && view.contacts.some((c) => !c.destroyed && c.currentLevel > 0 && Math.hypot(c.pos.x - u.pos.x, c.pos.y - u.pos.y) <= info.escape.enemyClearM);
        const queued = !!u && s.hq.some((c) => c.type === "retreat" && c.unitId === u.id);
        return (
          <button
            data-testid="retreat"
            onClick={() => u && game.addHq({ side: info.mySide, type: "retreat", unitId: u.id })}
            disabled={!u || !onRoute || enemyNear || queued}
            title={`脱出路(半径 ${info.escape.radiusM}m)の上にいて、${(info.escape.enemyClearM / 1000).toFixed(1)}km 以内に敵がいない部隊は、このターンの終わりに戦場を去ります(戦力はそのまま)。1部隊でも撤退すると、この戦闘は相手の決定的勝利になります。`}
          >
            撤退{u ? `:${label(u.id)}` : "(部隊を選んでください)"}
            {u && !onRoute ? "(脱出路の外)" : enemyNear ? "(近くに敵)" : queued ? "(頼んだ)" : ""}
          </button>
        );
      })()}
      {view.own.some((u) => u.strength > 0 && !isShip(u) && !isAir(u)) && (
      <button
        data-testid="patrol"
        onClick={() => s.selected && game.setTargeting({ kind: "patrol", unitId: s.selected })}
        disabled={
          !s.selected || patrolsLeft <= 0 || !!view.own.find((u) => u.id === s.selected)?.routed || s.hq.some((c) => c.type === "patrol" && c.unitId === s.selected)
        }
        title={
          view.patrolRanges
            ? `選んでいる部隊から、押した地点の方向へ扇形(左右 ${info.ranges.patrolHalfAngleDeg} 度)に、押した地点まで探ります。進出距離は出す部隊で変わります(この部隊は ${((s.selected ? view.patrolRanges[s.selected] ?? 0 : 0) / 1000).toFixed(0)}km。徒歩の部隊は近く、偵察の部隊・車両の偵察部隊は遠くまで)。結果は行って見る時間の後に出て、偵察の部隊でなければ帰ってくるまで届きません(遠いと次のターンにまたぎます)。遠いほど・夜ほど・森や町ほど何もつかめずに戻りやすく、敵の警戒に当たるとその手前で引き返します。報告には位置のずれ・兵種の取り違え・いない敵が混じることがあります。範囲に敵がいると斥候が見つかり、小さな損害を受けて位置を知られることがあります。`
            : `選んでいる部隊から、押した地点の方向へ扇形(長さ ${Math.round(info.ranges.patrolRangeM / 1000)}km・左右 ${info.ranges.patrolHalfAngleDeg} 度)に探ります。結果はこのターンのうちに出ます。何もつかめずに戻ってくることもあります。見つけた敵は兵種まで分かります。範囲に敵がいると斥候が見つかり、小さな損害を受けて位置を知られることがあります。`
        }
      >
        斥候{s.selected ? `:${label(s.selected)}` : "(部隊を選んでください)"}(残り {patrolsLeft})
      </button>
      )}
      {info.ambushTeam && info.ambushTeam.units.length > 0 && (() => {
        // 伏撃班:伏撃の姿勢を取れない連隊・旅団などが、戦力の一部を森・町へ出す
        const rule = info.ambushTeam;
        const u = view.own.find((x) => x.id === s.selected);
        const out = !!u && view.own.some((x) => x.id === `${u.id}~ambush` && x.strength > 0);
        const queued = !!u && s.hq.some((c) => c.type === "ambushTeam" && c.unitId === u.id);
        const why = !u
          ? ""
          : !rule.units.includes(u.id) || u.id.endsWith("~ambush")
            ? "(この部隊は出せない)"
            : u.routed
              ? "(潰走中)"
              : u.strength < 0.2
                ? "(戦力が少ない)"
                : out
                  ? "(出している)"
                  : queued
                    ? "(頼んだ)"
                    : "";
        return (
          <button
            data-testid="ambush-team"
            onClick={() => u && game.setTargeting({ kind: "ambushTeam", unitId: u.id })}
            disabled={!u || why !== "" || (game.supportLeft !== null && game.supportUsed >= game.supportLeft)}
            title={`選んでいる部隊の戦力の ${Math.round(rule.share * 100)}% を伏撃班に分け、部隊から ${(rule.rangeM / 1000).toFixed(1)}km の内の隠れられる地形(森・町など)へ出します(支援ポイント1)。班は着くと伏撃の姿勢を取り、${rule.killZoneM}m まで引きつけて撃ちます。撃ち合ってから ${rule.returnAfterMinutes} 分たつか、元の部隊が離れる・どちらかが潰走すると元の部隊へ戻ります。班には命令できません。大隊・中隊は伏撃の姿勢をそのまま取れます。`}
          >
            伏撃班{u ? `:${label(u.id)}${why}` : "(部隊を選んでください)"}
          </button>
        );
      })()}
      {info.ambushTeam && (() => {
        // 伏撃班の回収(ユーザー判断 2026-12):選んだ部隊(または伏撃班そのもの)の出している班を、伏撃をやめて元の部隊へ戻す
        const parentId = s.selected?.replace(/~ambush$/, "");
        const team = parentId ? view.own.find((x) => x.id === `${parentId}~ambush` && x.strength > 0) : undefined;
        if (!parentId || !team) return null;
        const queued = s.hq.some((c) => c.type === "recallAmbushTeam" && c.unitId === parentId);
        const recalled = !!team.ambushTeam?.recalled;
        return (
          <button
            data-testid="recall-ambush-team"
            onClick={() => game.addHq({ side: info.mySide, type: "recallAmbushTeam", unitId: parentId })}
            disabled={queued || recalled}
            title={`${label(parentId)}の伏撃班に伏撃をやめさせ、元の部隊へ歩いて戻らせます。元の部隊の ${info.ambushTeam!.recallMergeM ?? 300}m の内に入ると合流します(支援ポイントは使いません)。`}
          >
            伏撃班を回収:{label(parentId)}
            {recalled ? "(戻る途中)" : queued ? "(頼んだ)" : ""}
          </button>
        );
      })()}
      {info.airAssault && info.airAssault.units.length > 0 && (() => {
        // 空中機動(CW3c):特技 airmobile の部隊をヘリコプターで降着地点へ運ぶ(このターンの始め。昼だけ)
        const rule = info.airAssault;
        const u = view.own.find((x) => x.id === s.selected);
        const queued = !!u && s.hq.some((c) => c.type === "airAssault" && c.unitId === u.id);
        const why = !u
          ? ""
          : !rule.units.includes(u.id)
            ? "(空中機動の部隊ではない)"
            : u.routed
              ? "(潰走中)"
              : u.strength < 0.2
                ? "(戦力が少ない)"
                : queued
                  ? "(頼んだ)"
                  : "";
        return (
          <button
            data-testid="air-assault"
            onClick={() => u && game.setTargeting({ kind: "airAssault", unitId: u.id })}
            disabled={view.phase === "night" || !u || why !== "" || (game.supportLeft !== null && game.supportUsed >= game.supportLeft)}
            title={`選んでいる空中機動の部隊を、ヘリコプターで部隊から ${(rule.rangeM / 1000).toFixed(0)}km の内の降着地点へ、このターンの始めに運びます(支援ポイント1。昼だけ)。道中と降着地点のまわりの敵の対空砲火で戦力を失い、降りると制圧を受けて展開途中から始まります。降着地点から ${(rule.enemyNearM / 1000).toFixed(1)}km の内に敵がいると(熱い降着地点)損害と制圧が増えます。運び込むだけで、拾い上げはできません。`}
          >
            空中機動{u ? `:${label(u.id)}${why}` : "(部隊を選んでください)"}
          </button>
        );
      })()}
      {!nextNight && info.air.fighters && (
        <button
          onClick={() => game.setTargeting({ kind: "airRecon" })}
          disabled={left.fighter <= 0}
          title="次のターンのどこかの時刻に、選んだ地点のまわりを撮影します(戦闘機の出撃枠を使う)。見つけた敵は兵種まで分かり、撮影した時刻の写真(ゴースト)として残ります。森・町・伏撃は写りにくく、制空権が低いと迎撃されます。"
        >
          航空偵察(戦闘機1)
        </button>
      )}
      {!nextNight && info.naval && (
        <button
          onClick={() => game.setTargeting({ kind: "navalGunfire" })}
          disabled={view.navalLeft - view.navalMissions.length - s.hq.filter((c) => c.type === "navalGunfire").length <= 0}
          title={`次のターンに1ターンかけて着弾します。海から ${Math.round(info.naval.rangeFromSeaM / 1000)}km 以内にだけ届きます(誤射あり)。`}
        >
          艦砲射撃(残り {view.navalLeft - view.navalMissions.length - s.hq.filter((c) => c.type === "navalGunfire").length})
        </button>
      )}
      {!nextNight &&
        info.airborne
          .filter((a) => view.airborneReady.includes(a.id) && !s.hq.some((c) => c.type === "airborneDrop" && c.unitId === a.id))
          .map((a) => (
            <button
              key={a.id}
              onClick={() => game.setTargeting({ kind: "airborneDrop", unitId: a.id })}
              disabled={view.turn + 1 < a.availableFromTurn}
              title="次のターンの始めに、選んだ地点のまわりに散らばって降ります。降りたターンは展開途中です。制空権が低いと輸送機が迎撃され、大きく散らばり損害も増えます。"
            >
              空挺降下:{label(a.id)}({a.toeName}){view.turn + 1 < a.availableFromTurn ? `・${a.availableFromTurn}ターン目から` : ""}
            </button>
          ))}
      {view.phase === "day" && info.air.strike && (
        <button
          onClick={() => s.selected && game.addHq({ side: info.mySide, type: "closeAirSupport", unitId: s.selected, ...(esc ? { escort: esc } : {}) } as HqCommand)}
          disabled={!s.selected || left.attack <= 0}
          title="選んでいる味方の近くの、見えている敵を、このターンのうちに叩きます(攻撃機の出撃枠を使う)。その空域の制空権が低いと迎撃されやすく、効果も落ちます。"
        >
          近接航空支援{s.selected ? `:${label(s.selected)}` : "(部隊を選んでください)"}{esc ? `(護衛${esc})` : ""}
        </button>
      )}
      <EngineerCommands game={game} />
      {info.bridges.length > 0 && (
        <div className="row">
          <button
            onClick={() => game.setTargeting({ kind: "demolishBridge" })}
            title={`押した橋を、このターンの終わりに爆破します(成功 ${Math.round(info.bridgeRules.demolitionSuccess * 100)}%)。橋から ${info.bridgeRules.workRangeM / 1000}km 以内に自軍の部隊が要ります。落ちた橋は次のターンから行軍にも補給路にも使えません。夜も頼めます。`}
          >
            橋の爆破
          </button>
          <button
            onClick={() => game.setTargeting({ kind: "repairBridge" })}
            title={`押した壊れた橋を直します(${info.bridgeRules.repairHours}時間)。橋から ${info.bridgeRules.workRangeM / 1000}km 以内に自軍がいて、${info.bridgeRules.repairClearM / 1000}km 以内に敵がいないあいだだけ進みます。夜も頼めます。`}
          >
            橋の修理
          </button>
        </div>
      )}
      <ul className="hq">
        {s.hq.map((c, i) => (
          <li key={i}>
            {c.type === "fireMission"
              ? `砲撃 ${label(c.unitId)}${info.fireObservation ? `(${OBS_SHORT[previewFireObservation(view, c.target, info.fireObservation)]})` : ""}`
              : c.type === "airStrike"
                ? `空襲${c.escort ? `(護衛${c.escort})` : ""}`
                : c.type === "interdiction"
                  ? `補給線への攻撃${c.escort ? `(護衛${c.escort})` : ""}`
                : c.type === "airDrop"
                  ? "空輸"
                  : c.type === "airSuperiority"
                    ? "制空任務"
                    : c.type === "airborneDrop"
                      ? `空挺降下 ${label(c.unitId)}`
                      : c.type === "navalGunfire"
                        ? "艦砲射撃"
                        : c.type === "airRecon"
                          ? "航空偵察"
                          : c.type === "patrol"
                            ? `斥候 ${label(c.unitId)}(このターン)`
                          : c.type === "ambushTeam"
                            ? `伏撃班 ${label(c.unitId)}(このターン)`
                          : c.type === "recallAmbushTeam"
                            ? `伏撃班の回収 ${label(c.unitId)}(このターンの始め)`
                          : c.type === "airAssault"
                            ? `空中機動 ${label(c.unitId)}(このターンの始め)`
                            : c.type === "demolishBridge"
                              ? `橋の爆破 ${bridgeName(c.bridgeId, info)}(このターンの終わり)`
                              : c.type === "repairBridge"
                                ? `橋の修理 ${bridgeName(c.bridgeId, info)}`
                                : c.type === "retreat"
                                  ? `撤退 ${label(c.unitId)}(このターンの終わり)`
                                  : c.type === "layMines"
                                    ? `地雷原を敷く ${label(c.unitId)}(${MINE_LABEL[c.mines]})`
                                  : c.type === "buildObstacle"
                                    ? `${c.obstacle === "wire" ? "鉄条網" : "対戦車壕"}を作る ${label(c.unitId)}`
                                  : c.type === "continueObstacle"
                                    ? `作業を続ける ${label(c.unitId)}`
                                  : c.type === "breachObstacle"
                                    ? `啓開 ${label(c.unitId)}`
                                  : c.type === "bridgeRiver"
                                    ? `架橋 ${label(c.unitId)}`
                                  : c.type === "airRequest"
                                        ? `航空の要請(${AIR_REQUEST_KIND[c.kind]})${c.turn !== undefined ? `・${c.turn}ターン目` : ""}`
                                  : c.type === "airFighterUse"
                                        ? `戦闘機の使い方:${FIGHTER_USE_NAME[c.use]}`
                                        : `近接航空支援 ${label(c.unitId)}(このターン)`}
            <button onClick={() => game.removeHq(i)}>×</button>
          </li>
        ))}
      </ul>
      <p className="muted">要請は次のターンに実行されます(近接航空支援だけはこのターンのうちに飛来します)。</p>
    </section>
  );
}


const MINE_LABEL: Record<string, string> = { at: "対戦車", ap: "対人", mixed: "混合" };

/**
 * 工兵の司令部コマンド(選んだ部隊に工兵の要素があるときだけ)。支援ポイントは使わない。作業の間は動けず、動かすと止まる
 */
function EngineerCommands({ game }: { game: Game }) {
  const { s } = game;
  const info = s.info!;
  const view = s.view!;
  const [mines, setMines] = useState<"at" | "ap" | "mixed">("mixed");
  const [density, setDensity] = useState<"light" | "standard" | "dense">("standard");
  const rules = info.engineering;
  const u = view.own.find((x) => x.id === s.selected);
  const eng = u ? view.engineers?.[u.id] : undefined;
  if (!rules || !u || !eng || u.routed) return null;
  const storesT = (u.engineerStores ?? 1) * eng.capacityT;
  const working = (view.engineerWorks ?? []).find((w) => w.unitId === u.id);
  const queued = s.hq.some((c) => "unitId" in c && c.unitId === u.id && ["layMines", "buildObstacle", "continueObstacle", "breachObstacle", "bridgeRiver"].includes(c.type));
  const near = (p: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }) => {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const l2 = dx * dx + dy * dy;
    const k = l2 > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
    return Math.hypot(p.x - (a.x + dx * k), p.y - (a.y + dy * k)) <= rules.workRangeM;
  };
  const unfinished = [
    ...(view.obstacles ?? [])
      .filter((o) => o.side === info.mySide && o.builtM < Math.hypot(o.b.x - o.a.x, o.b.y - o.a.y) - 1 && near(u.pos, o.a, o.b))
      .map((o) => ({ id: o.id, name: o.kind === "minefield" ? "地雷原" : o.kind === "wire" ? "鉄条網" : "対戦車壕" })),
    ...(view.pontoons ?? []).filter((p) => p.side === info.mySide && !p.done && Math.hypot(u.pos.x - p.a.x, u.pos.y - p.a.y) <= rules.workRangeM).map((p) => ({ id: p.id, name: "浮橋" })),
  ].filter((x) => x.id !== working?.obstacleId);
  const knownEnemy = (view.obstacles ?? []).some((o) => o.side !== info.mySide && o.builtM > 0);
  /** 常設の工兵小隊だけの部隊は、できる作業が限られる */
  const can = (task: string) => !eng.organic || eng.organic.tasks.includes(task as never);
  const line = (work: "mines" | "wire" | "ditch" | "bridge") => game.setTargeting({ kind: "engineerLine", unitId: u.id, work, ...(work === "mines" ? { mines, density } : {}) });
  const off = queued;
  return (
    <div className="engineer" data-testid="engineer-commands">
      <p className="muted">
        工兵:{label(u.id)}・人手 {eng.manpower}人・工兵資材 {storesT.toFixed(1)}t / {eng.capacityT.toFixed(1)}t
        {eng.organic ? `・常設の工兵小隊(地雷原・鉄条網・啓開・橋の爆破だけ、1回 ${eng.organic.maxLengthM}m まで)` : ""}
        {working ? `・${working.kind === "breach" ? "啓開" : working.kind === "bridge" ? "架橋" : "作業"}中(動かすと止まります)` : ""}
      </p>
      <div className="row">
        <select value={mines} onChange={(e) => setMines(e.target.value as typeof mines)} title="地雷の種類。対戦車地雷は車両を、対人地雷は徒歩の部隊を削ります">
          <option value="mixed">混合</option>
          <option value="at">対戦車</option>
          <option value="ap">対人</option>
        </select>
        <select value={density} onChange={(e) => setDensity(e.target.value as typeof density)} title="密度。濃いほど踏んだときの損害が大きく、時間と資材がかかります">
          <option value="light">薄い</option>
          <option value="standard">標準</option>
          <option value="dense">濃い</option>
        </select>
        <button
          data-testid="eng-mines"
          onClick={() => line("mines")}
          disabled={off || storesT <= 0 || !can("minefield")}
          title={`地図で線の始めと終わりを押します(${rules.minLengthM}〜${rules.maxLengthM}m、部隊から ${rules.workRangeM / 1000}km 以内)。人手と時間で少しずつ出来、出来た分だけ効きます。工兵資材を使います。支援ポイントは使いません。`}
        >
          地雷原を敷く
        </button>
      </div>
      <div className="row">
        <button onClick={() => line("wire")} disabled={off || storesT <= 0 || !can("wire")} title="鉄条網:徒歩の部隊を止めます(損害はなし)。工兵資材を使います。">
          鉄条網
        </button>
        <button onClick={() => line("ditch")} disabled={off || !can("ditch")} title={can("ditch") ? "対戦車壕:車両を長く止めます。資材は使いませんが、時間がかかります。" : "常設の工兵小隊ではできません(工兵の部隊か、配属した工兵中隊が要ります)"}>
          対戦車壕
        </button>
        {rules.bridgingMaxM !== undefined && (
          <button
            data-testid="eng-bridge"
            onClick={() => line("bridge")}
            disabled={off || !can("bridge")}
            title={`川・大河に浮橋を架けます。手前の岸(部隊から ${rules.workRangeM / 1000}km 以内)と向こう岸を押します(${rules.bridgingMaxM}m まで)。出来ると次のターンから行軍の道と補給路になります。${rules.bridgingStoresPer100mT ? `工兵資材を100mあたり${rules.bridgingStoresPer100mT}t使います。` : ""}爆破・空襲で落ちます。`}
          >
            架橋
          </button>
        )}
        <button
          onClick={() => game.setTargeting({ kind: "breachObstacle", unitId: u.id })}
          disabled={off || !knownEnemy || !can("breach")}
          title="知っている敵の地雷原・障害物の上を押して、通路を1本開けます。通路の中は損害なく通れます。"
        >
          啓開
        </button>
      </div>
      {unfinished.map((x) => (
        <button key={x.id} disabled={off} onClick={() => game.addHq({ side: info.mySide, type: "continueObstacle", unitId: u.id, obstacleId: x.id })}>
          作りかけの{x.name}を続ける
        </button>
      ))}
    </div>
  );
}

/** 橋の名前:両端の道路ノードの名前(なければ1.5km以内のいちばん近い目標の名前、それもなければID)を「〜」でつなぐ */
function bridgeName(id: string, info: ScenarioInfo): string {
  if (/:a~.*:b$/.test(id)) return "浮橋";
  const [a, b] = id.split("~");
  const n = (x: string | undefined) => {
    const node = x ? info.roads.nodes[x] : undefined;
    if (!node) return x ?? "?";
    if (node.name) return node.name;
    const o = info.objectives
      .map((o) => ({ o, d: Math.hypot(o.x - node.x, o.y - node.y) }))
      .filter((v) => v.d <= 1500)
      .sort((p, q) => p.d - q.d)[0]?.o;
    return o?.name.replace(/(.*)/, "") ?? x!;
  };
  return `橋(${n(a)}〜${n(b)})`;
}

export function EventLog({ game }: { game: Game }) {
  const { s } = game;
  const last = s.last;
  if (!last) return null;
  const info = s.info!;
  const lines: string[] = [];
  for (const r of last.rejectedOrders) lines.push(`命令が通らなかった:${label(r.unitId)}(${r.reason})`);
  for (const r of last.rejectedHqCommands) lines.push(`司令部コマンドが通らなかった:${r.reason}`);
  for (const e of last.replay.publicEvents) {
    if (e.type === "objectiveCaptured") {
      const o = info.objectives.find((x) => x.id === e.objectiveId);
      const side = info.sides.find((x) => x.id === e.to);
      lines.push(`${o?.name ?? e.objectiveId} を ${side?.name ?? e.to} が確保`);
    } else if (e.type === "weatherChanged") lines.push(`天候が変わった:${info.weatherNames[e.to] ?? e.to}`);
    else if (e.type === "bridgeDestroyed") lines.push(`${bridgeName(e.bridgeId, info)} が落ちた(${e.by === "airStrike" ? "空襲" : "爆破"})。次のターンから通れない`);
    else lines.push(`${bridgeName(e.bridgeId, info)} の修理が終わった。次のターンから通れる`);
  }
  for (const e of last.replay.hqEvents) {
    if (e.type === "airAborted")
      lines.push(
        `${airKindName(e.kind)} は天候のため中止`,
      );
    else if (e.type === "airStrike") lines.push("空襲を実施");
    else if (e.type === "airRequest") {
      const r = e.request;
      const st = AIR_REQUEST_STATUS[r.status] ?? r.status;
      lines.push(`航空の要請(${AIR_REQUEST_KIND[r.kind]}):${st}${r.reason ? `(${r.reason})` : ""}${r.etaSec !== undefined ? `・到着 ${clockOf(info.startHour, r.etaSec, info.startDate)}` : ""}`);
    }
    else if (e.type === "airClaim")
      lines.push(`航空の戦果の報告:${e.claimedHits > 0 ? `敵 ${e.claimedHits} 部隊に損害` : ""}${e.claimedHits > 0 && e.claimedKills > 0 ? "・" : ""}${e.claimedKills > 0 ? `${e.claimedKills} 機を撃墜` : ""}(報告は大きめになりがち)`);
    else if (e.type === "airSupplied") lines.push(e.deliveries.length ? `空輸を ${e.deliveries.map((d) => label(d.unitId)).join("・")} が受け取った` : "空輸を落としたが、受け取れる部隊がいなかった");
    else if (e.type === "airScramble") lines.push("敵の編隊を迎え撃つ戦闘機が飛び立った");
    else if (e.type === "airPhoto")
      lines.push(
        e.wholeMap
          ? `偵察の写真の判読が済んだ:戦場全体で ${e.found} 部隊を報告(${clockOf(info.startHour, e.takenAt, info.startDate)} の様子。見落とし・位置や兵種の誤り・擬装をいない部隊と取り違えた報告を含むことがある)`
          : `偵察の写真の判読が済んだ:${e.found} 部隊(${clockOf(info.startHour, e.takenAt, info.startDate)} の様子)`,
      );
    else if (e.type === "airSuperiority") lines.push(`制空任務(空域 ${sectorName(e.sector, info)}):制空権 ${Math.round(e.control * 100)}%`);
    else if (e.type === "dogfight") lines.push(`空戦(空域 ${sectorName(e.sector, info)}):戦闘機 ${e.lostGroups.toFixed(2)}編隊を失った`);
    else if (e.type === "flak") lines.push(`${airKindName(e.kind)} が対空砲に撃たれ、攻撃機 ${e.lostGroups.toFixed(2)}編隊を失った`);
    else if (e.type === "interdiction") lines.push("補給線への攻撃を実施");
    else if (e.type === "airIntercepted")
      lines.push(`${airKindName(e.kind)} が迎撃されて失敗`);
    else if (e.type === "closeAirSupport") lines.push(`近接航空支援が ${label(e.unitId)} の上空に到着`);
    else if (e.type === "navalGunfire") lines.push("艦砲射撃を開始");
    else if (e.type === "patrol")
      lines.push(
        `${label(e.unitId)} の斥候${e.observedAt !== undefined ? `(${clockOf(info.startHour, e.observedAt, info.startDate)} に見たものを帰ってから報告)` : ""}:${
          e.failed ? "何もつかめずに戻った" : e.screened ? `敵の警戒に阻まれ、${((e.depthM ?? 0) / 1000).toFixed(1)}km の手前で引き返した${e.found > 0 ? `(${e.found} 部隊を報告)` : ""}` : e.found > 0 ? `${e.found} 部隊を報告` : "敵は見つからなかった"
        }${e.caught ? "(斥候が見つかり、位置を知られた)" : ""}`,
      );
    else if (e.type === "airRecon") lines.push(`航空偵察:${e.found > 0 ? `${e.found} 部隊を発見(写真)` : "敵は見つからなかった"}`);
    else if (e.type === "airborneLanded")
      lines.push(`${label(e.unitId)} が空挺降下${e.intercepted ? "(輸送機が迎撃され、大きく散らばった)" : ""}:戦力 −${Math.round(e.strengthLoss * 100)}%`);
    else if (e.type === "airAssaultLanded")
      lines.push(`${label(e.unitId)} がヘリコプターで降着${e.hot ? "(熱い降着地点。敵のそばに降りた)" : ""}:戦力 −${Math.round(e.strengthLoss * 100)}%`);
    else if (e.type === "lastStandLost") lines.push(`死守していた ${label(e.unitId)} を失い、全軍の士気が下がった(${Math.round(e.morale * 100)}%)`);
    else if (e.type === "airDrop") lines.push(`空輸を実施(${e.receiver === info.mySide ? "受け取り" : e.receiver ? "敵が回収" : "誰も受け取らず"})`);
    else if (e.type === "bridgeDemolition") lines.push(`${bridgeName(e.bridgeId, info)} の爆破:${e.success ? "成功" : e.reason ? `できなかった(${e.reason})` : "失敗"}`);
    else if (e.type === "bridgeRepairStarted") lines.push(`${bridgeName(e.bridgeId, info)} の修理を始めた`);
    else if (e.type === "engineerDone") lines.push(`${label(e.unitId)} の${e.kind === "breach" ? "啓開(通路が開いた)" : e.kind === "bridge" ? "架橋(次のターンから渡れる)" : "障害物の作業"}が終わった`);
    else if (e.type === "engineerStopped") lines.push(`${label(e.unitId)} の工兵の作業が止まった(${e.reason})`);
    else if (e.type === "obstacleFound") lines.push("敵の障害物(地雷原など)を見つけた(地図に出ています)");
    else if (e.type === "batteryLocated") lines.push("敵の砲兵が砲撃を始め、その位置を標定した(地図の砲兵の印。砲撃の目標にできる)");
  }
  // 落伍・戦列離脱・退避群の去り際は、1隻ずつではなくまとめて1行に(大きな撃ち合いで記録が埋まらないように)
  const grouped: Record<string, Set<string>> = { detached: new Set(), left: new Set() };
  for (const e of last.replay.events) {
    if (e.type === "shipDetached" || e.type === "shipBrokeOff") {
      grouped.detached!.add(e.unitId);
      continue;
    }
    if (e.type === "shipLeft") {
      grouped.left!.add(e.unitId);
      continue;
    }
    const d = describe(e, info);
    if (d) lines.push(d);
  }
  const names = (ids: Set<string>) => [...ids].slice(0, 4).map((id) => label(id)).join("・") + (ids.size > 4 ? ` ほか${ids.size - 4}隻` : "");
  if (grouped.detached!.size) lines.unshift(`落伍・戦列を離れた艦 ${grouped.detached!.size}隻(${names(grouped.detached!)})。退避群として脱出路へ退く`);
  if (grouped.left!.size) lines.unshift(`退避群の ${grouped.left!.size}隻(${names(grouped.left!)})が脱出路から戦場を去った(負けにはならない)`);
  return (
    <section>
      <h3>ターン {last.turn} の出来事</h3>
      <ul className="log">
        {lines.length === 0 && <li className="muted">特になし</li>}
        {lines.slice(0, 40).map((l, i) => (
          <li key={i}>{l}</li>
        ))}
      </ul>
    </section>
  );
}

const AIR_STATUS: Record<string, string> = {
  ready: "発進できる",
  spotting: "甲板に並べて発艦を待っている",
  outbound: "目標へ向かっている",
  attacking: "攻撃中",
  returning: "帰投中",
  rearming: "積み直し中",
  cap: "上空直衛",
  searching: "索敵中",
};
const AIR_REQUEST_KIND: Record<string, string> = { support: "攻撃", onCall: "攻撃", recon: "偵察", airlift: "空輸" };
const AIR_REQUEST_STATUS: Record<string, string> = { accepted: "飛び立った", scheduled: "予約した", flown: "予約が飛び立った", refused: "断られた", cancelled: "予約が取りやめになった" };

/** 艦艇の戦隊(陣形・全速/巡航)と航空隊(攻撃・上空直衛・索敵・帰投)の命令 */
function FleetControls({ game, u }: { game: Game; u: OwnUnitView }) {
  const { s } = game;
  const info = s.info!;
  const fleet = info.fleet!;
  const order: UnitOrder = s.orders[u.id] ?? { unitId: u.id };
  if (isShip(u) && s.view?.squadrons) {
    return (
      <>
        <SquadronControls game={game} u={u} />
        <ShipShells u={u} names={fleet.gunNames} />
      </>
    );
  }
  if (isShip(u)) {
    const now = u.navalChange?.to ?? u.navalFormation ?? fleet.defaultFormation;
    const want = order.navalFormation ?? now;
    const mode = intendedMode(u, s.orders[u.id]);
    return (
      <div className="controls" data-testid="ship-controls">
        <div className="row">
          陣形:
          {fleet.formations.map((f) => (
            <button key={f.id} className={want === f.id ? "on" : ""} data-testid={`naval-${f.id}`} onClick={() => game.setOrder(u.id, { navalFormation: f.id })}>
              {f.name}
            </button>
          ))}
        </div>
        <p className="muted">
          {u.navalChange ? `陣形を変えている途中(あと ${Math.ceil(u.navalChange.leftSec / 60)} 分)。` : ""}
          陣形を変えるのに {Math.round(fleet.changeSeconds / 60)} 分かかります。単縦陣は舷側へ、単横陣は前へ強く撃て、輪形陣は対空に強い。
        </p>
        <div className="row">
          速さ:
          <button className={mode === "march" ? "on" : ""} data-testid="ship-full" onClick={() => game.setOrder(u.id, { moveMode: "march" })}>
            全速
          </button>
          <button className={mode === "combat" ? "on" : ""} data-testid="ship-cruise" onClick={() => game.setOrder(u.id, { moveMode: "combat" })}>
            巡航
          </button>
        </div>
        <ShipStances game={game} u={u} />
        <ShipTorpedoAttack game={game} u={u} />
        <p className="muted">海を押すと目的地、敵の印を押すと追う。針路(進む向き)で撃てる方向が変わります。</p>
        <ShipShells u={u} names={fleet.gunNames} />
        <SquadronList game={game} u={u} />
      </div>
    );
  }
  return null;
}

/** 部隊の欄の様子の短い文:艦艇は陣形、航空隊は飛んでいるか、陸の部隊は隊形 */
function stateText(u: OwnUnitView, info: ScenarioInfo): string {
  if (isAir(u)) return AIR_STATUS[u.air?.status ?? "ready"] ?? "";
  if (isShip(u)) {
    const id = u.navalFormation ?? info.fleet?.defaultFormation;
    const name = info.fleet?.formations.find((f) => f.id === id)?.name ?? "";
    return u.navalChange ? `${name}→${info.fleet?.formations.find((f) => f.id === u.navalChange!.to)?.name ?? ""}` : name;
  }
  return FORMATION[u.formation] ?? "";
}

/** 条件付き命令「敵を見つけたら雷撃して反転」(発射管のある艦。魚雷の射程いっぱいから撃ち、撃ったら敵から離れる) */
function ShipTorpedoAttack({ game, u }: { game: Game; u: OwnUnitView }) {
  const { s } = game;
  if (!s.info?.fleet?.shipToes[u.toe]?.torpedoes) return null;
  const order = s.orders[u.id];
  const conditional = order?.conditional !== undefined ? order.conditional : u.conditional;
  const on = !!conditional?.then.torpedoTurnAway;
  return (
    <div className="row">
      <button
        className={on ? "on" : ""}
        data-testid="ship-torpedo-turnaway"
        title="敵の艦を 10km 以内に見つけたら、魚雷の射程いっぱいから撃ち、撃ったら敵から離れる(条件付き命令)"
        onClick={() => game.setOrder(u.id, { conditional: on ? null : { when: { type: "enemyDetected", withinM: 10000 }, then: { torpedoTurnAway: true } } })}
      >
        見つけたら雷撃して反転
      </button>
    </div>
  );
}

/** 艦の動き(回避運動・煙幕。命じるとすぐ効き、戦隊そろって行う)。ルールパックの naval.stances にある姿勢だけ */
function ShipStances({ game, u }: { game: Game; u: OwnUnitView }) {
  const stances = game.s.info?.fleet?.stances;
  if (!stances || stances.length <= 1) return null;
  const now = game.s.orders[u.id]?.stance ?? u.stance;
  return (
    <div className="row">
      動き:
      {stances.map((st) => (
        <button key={st.id} className={now === st.id ? "on" : ""} data-testid={`ship-stance-${st.id}`} title={st.notes ?? ""} onClick={() => game.setOrder(u.id, { stance: st.id })}>
          {st.name}
        </button>
      ))}
    </div>
  );
}

/** 艦の残りの弾(砲ごとの徹甲弾・榴弾)。撃ち始める前(まだ数えていない)は出さない */
function ShipShells({ u, names }: { u: OwnUnitView; names: Record<string, string> | undefined }) {
  const power = u.shipDamage?.powerOut;
  if (!u.shells && u.heLoaded === undefined && !power && !u.unready) return null;
  return (
    <div className="muted" data-testid="ship-shells">
      {u.unready && !u.unready.alarmed && <div className="warn">警戒配備(乗員が持ち場についていない。敵を見つけるか撃たれるまで哨戒を続け、命令を受けない)</div>}
      {u.unready?.alarmed && <div className="warn">戦闘配置につく途中(あと {Math.ceil(u.unready.minutes)} 分は撃てない)</div>}
      {power !== undefined && power > 0 && <div className="warn">動力停止(電探・射撃指揮が使えず止まっている。応急であと {Math.ceil(power)} 分)</div>}
      {u.heLoaded !== undefined && <div>対地砲撃の榴弾を揚弾中(艦を撃ちながら、あと {Math.ceil(u.heLoaded)} 分で徹甲弾に替わる)</div>}
      {Object.entries(u.shells ?? {}).map(([w, n]) => (
        <div key={w}>
          {names?.[w] ?? w}:徹甲弾 {Math.floor(n.ap)}・榴弾 {Math.floor(n.he)}
        </div>
      ))}
    </div>
  );
}

/**
 * 艦の戦隊:旗艦を選んでいるときは戦隊の艦の一覧(押すとその艦だけを選び、命令すると戦隊を離れる)。
 * 戦隊を離れた艦を選んでいるときは、戦隊に戻す(旗艦のそばへ向かい、着いて止まると戻る)
 */
function SquadronList({ game, u }: { game: Game; u: OwnUnitView }) {
  const { s } = game;
  const mates = squadronMates(u.id, s.info, s.view);
  const label = (id: string) => s.info?.unitNames[id] ?? id;
  if (u.detached) {
    const flag = squadronFlagshipOf(u.id, s.info, s.view);
    return (
      <div className="row" data-testid="squadron-detached">
        戦隊を離れている{flag ? `(旗艦 ${label(flag.id)})` : ""}
        {flag && (
          <button data-testid="squadron-rejoin" onClick={() => game.setOrder(u.id, { waypoints: [{ x: flag.pos.x, y: flag.pos.y }], pursue: null })}>
            戦隊に戻す
          </button>
        )}
      </div>
    );
  }
  if (mates.length === 0) return null;
  return (
    <div data-testid="squadron-list">
      <div className="muted">戦隊の艦(押すとその艦だけを選びます。命令すると戦隊を離れて単独で動きます)</div>
      <ul className="squadron">
        {mates.map((id) => {
          const m = s.view!.own.find((x) => x.id === id)!;
          return (
            <li key={id}>
              <button className="link" data-testid={`squadron-pick-${id}`} onClick={() => game.selectExact(id)}>
                {label(id)}
              </button>
              <span className="muted"> 浮力 {Math.round(m.strength * 100)}%</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** その部隊が取れる姿勢か(兵科と、条件のある姿勢=浸透の取れる部隊) */
function stanceUsable(st: { branches?: string[]; units?: string[] } | undefined, u: { id: string; branch: string }): boolean {
  if (!st) return false;
  if (st.branches && !st.branches.includes(u.branch)) return false;
  return !st.units || st.units.includes(u.id);
}

/** 連絡の状態(仮実装。ルールパックの comms):無線・電話線・伝令 */
function commsText(c: { radio?: boolean; gapM: number; delayMin: number } | undefined): string {
  if (!c) return "";
  if (c.radio) return "・連絡:無線";
  if (c.delayMin <= 0) return "・連絡:電話";
  return `・連絡:伝令(線の先まで${(c.gapM / 1000).toFixed(1)}km・観測射撃の修正が${c.delayMin}分遅れる)`;
}
