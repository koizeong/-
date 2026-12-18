import { CommanderLine } from "./Commander.js";
import { TuningTag } from "./Tuning";
import { artFor, Photo, useArt, yearOf } from "./Art.js";
import type { DevelopmentInfo, ScenarioDetail, ScenarioSummary } from "@brigade/protocol";
import { AttachPanel, type AttachmentDraft } from "./Attach.js";
import { useEffect, useState } from "react";
import { restoreMenuBgm, setBgmScene } from "./bgm.js";
import { AiLevelPicker, CommsTrialPicker } from "./Settings.js";
import { OrgModal } from "./Catalog.js";
import { CustomStartPanel } from "./CustomStart.js";
import type { Game } from "./game.js";
import { MapThumb } from "./MapThumb.js";
import { SIDE_COLORS } from "./MapView.js";
import { SymbolIcon } from "./SymbolIcon.js";
import { pointsList, tierText } from "./victory.js";
import { TaskOrgEditor } from "./TaskOrg.js";
import type { AirPreludeStart, TaskOrg } from "@brigade/protocol";
import { preludeRecordFor, setPreludePending } from "./airPrelude.js";

/** 部隊の呼び名(陣営の接頭辞を外す) */
const short = (id: string) => id.replace(/^[a-z]+-/, "");

/**
 * 部隊編成(作戦命令):出撃の前に、任務(勝利条件)・戦場の地図と自軍の初期配置・戦闘序列を見て、
 * 装備編成(差し替え・おまかせ・配属)を決めて出撃する。装備編成のできない作戦は、そのまま出撃する
 */
export function Briefing({
  game,
  scenario: sc,
  side,
  preset,
  seed,
  onBack,
}: {
  game: Game;
  scenario: ScenarioSummary;
  side: string;
  preset: string;
  seed: string;
  onBack: () => void;
}) {
  // 作戦命令の BGM。閉じたらメニューの曲へ戻す
  useEffect(() => {
    setBgmScene("strategy");
    return () => restoreMenuBgm();
  }, []);
  const [detail, setDetail] = useState<ScenarioDetail | null>(null);
  const art = useArt();
  const [hover, setHover] = useState<string | null>(null);
  /** 戦闘序列から開いた編制の線図 */
  const [org, setOrg] = useState<{ toe: string; title: string } | null>(null);
  /** 装備編成のない作戦の、工兵の中隊の配属 */
  const [engAttach, setEngAttach] = useState<AttachmentDraft[]>([]);
  const sideIndex = sc.sides.findIndex((x) => x.id === side);
  const sideName = sc.sides[sideIndex]?.name ?? side;
  const color = SIDE_COLORS[sideIndex] ?? "#333";
  const v = sc.victory[side];
  /** 出撃前の任務部隊の編成(変えたときだけ) */
  const [taskOrg, setTaskOrg] = useState<TaskOrg | undefined>(undefined);
  /** 前段の航空戦(BVR4):使わない・AI 同士で解く・遊んだ結果を使う。遊んだ記録があれば、それを先に選ぶ */
  const [preludeRec] = useState(() => (sc.airPrelude ? preludeRecordFor(sc.id) : null));
  const [prelude, setPrelude] = useState<"none" | "auto" | "played">(preludeRec ? "played" : "none");
  const airPrelude: AirPreludeStart | undefined =
    prelude === "auto" ? { mode: "auto", seed: seed ? Number(seed) : Math.floor(Math.random() * 2 ** 31) } : prelude === "played" && preludeRec ? { mode: "played", record: preludeRec } : undefined;
  const how = { scenarioId: sc.id, side, ...(seed ? { seed: Number(seed) } : {}), ...(preset ? { preset } : {}), ...(taskOrg ? { taskOrg } : {}), ...(airPrelude ? { airPrelude } : {}) };

  useEffect(() => {
    let live = true;
    const q = new URLSearchParams({ id: sc.id, side, ...(preset ? { preset } : {}) });
    fetch(`/api/scenario?${q.toString()}`)
      .then((r) => r.json() as Promise<ScenarioDetail>)
      .then((d) => live && "map" in d && setDetail(d))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [sc.id, side, preset]);

  // 戦闘序列:上級部隊の木。どの上級部隊にも入っていない部隊は「直轄」
  const units = detail?.units ?? [];
  const formations = Object.entries(detail?.formations ?? {});
  const listed = new Set(formations.flatMap(([, f]) => f.units));
  const unitLine = (id: string) => {
    const u = units.find((x) => x.id === id);
    if (!u) return null;
    return (
      <li key={id} className={hover === id ? "hot" : ""} onMouseEnter={() => setHover(id)} onMouseLeave={() => setHover(null)}>
        <SymbolIcon symbols={detail?.symbols} branch={u.branch} toe={u.toe} color={color} size={0.7} />
        <span className={u.name ? "unit-name" : "unit-id"}>{u.name ?? short(id)}</span>
        <button className="link unit-toe" onClick={() => setOrg({ toe: u.toe, title: `${u.name ?? short(id)}:${u.toeName}` })} title="編制(人員・装備の線図)を見る" data-testid={`oob-${id}`}>
          {u.toeName}
        </button>
        {detail?.commanders.find((c) => c.unitId === id) && <CommanderLine c={detail.commanders.find((c) => c.unitId === id)!} />}
        {u.reinforcementTurn !== undefined && <span className="tag">増援 {u.reinforcementTurn}ターン目</span>}
        {u.airborneFromTurn !== undefined && <span className="tag">空挺降下{u.airborneFromTurn > 1 ? ` ${u.airborneFromTurn}ターン目から` : ""}</span>}
      </li>
    );
  };
  const tree = (parent: string | undefined): JSX.Element[] =>
    formations
      .filter(([, f]) => f.parent === parent)
      .map(([id, f]) => (
        <li key={id}>
          <span className="formation">{f.name}</span>
          {detail?.commanders.find((c) => c.formationId === id) && <CommanderLine c={detail.commanders.find((c) => c.formationId === id)!} />}
          <ul>
            {tree(id)}
            {f.units.map(unitLine)}
          </ul>
        </li>
      ));
  const loose = units.filter((u) => !listed.has(u.id));

  return (
    <div className="briefing">
      <div className="order-head">
        <div className="classified">作戦命令</div>
        <h2>
          {sc.name}
          <TuningTag note={sc.tuning} testId="briefing-tuning" />
        </h2>
        <p className="muted">
          {sideName}・{sc.startDate ? `${sc.startDate} から ` : ""}
          {sc.days}日間・{sc.maxTurns}ターン{preset ? `・${sc.presets.find((p) => p.id === preset)?.name ?? preset}` : ""}
        </p>
      </div>

      <div className="briefing-grid">
        <section className="paragraph">
          <h3>一 状況</h3>
          <Photo img={artFor(art, { scenario: sc.id, year: yearOf(sc.startDate), naval: !!detail?.fleet })} tilt={-1} className="briefing-photo" testId="briefing-photo" />
          {detail ? <MapThumb detail={detail} color={color} highlight={hover} height={320} /> : <div className="thumb-placeholder">地図を広げています…</div>}
          {sc.description && <p className="brief">{sc.description}</p>}
          <h3>二 任務</h3>
          {v ? (
            <ul className="mission">
              <li>
                <b>決定的勝利</b>:{tierText(v, v.decisive, sc.objectives)}
              </li>
              <li>
                <b>限定的勝利</b>:{tierText(v, v.limited, sc.objectives)}
              </li>
              {pointsList(v, sc.objectives).length > 0 && (
                <li>
                  <b>勝利点</b>:{pointsList(v, sc.objectives).map((x) => `${x.text} ${x.points}点`).join("、")}
                </li>
              )}
              {v.secretPool && (
                <li>
                  <b>秘密の副目標</b>:出撃のときに {v.secretPool.count} 個を引く(相手には見えない。勝利点を足す)
                </li>
              )}
              {Object.entries(sc.victory).some(([s, x]) => s !== side && x.secretPool) && <li className="muted">敵にも秘密の副目標がある(終わったときに分かる)</li>}
              <li className="muted">終わったとき(規定のターン)に判定する</li>
            </ul>
          ) : (
            <p>—</p>
          )}
        </section>

        <section className="paragraph">
          <h3>三 戦闘序列</h3>
          {!detail && <p className="muted loading">読み込んでいます…</p>}
          <ul className="oob">
            {tree(undefined)}
            {loose.length > 0 && (
              <li>
                <span className="formation">{formations.length > 0 ? "直轄・その他" : sideName}</span>
                <ul>{loose.map((u) => unitLine(u.id))}</ul>
              </li>
            )}
          </ul>
        </section>

      <div className="paragraph briefing-orders">
      {detail?.fleet && (
        <section className="paragraph">
          <h3>任務部隊の編成</h3>
          <TaskOrgEditor fleet={detail.fleet} onChange={setTaskOrg} />
        </section>
      )}

      <section className="paragraph">
        <h3>四 編成と出撃</h3>
        {sc.customizableSides.includes(side) ? (
          <CustomStartPanel
            inline
            scenario={sc}
            side={side}
            allowAiAuto
            {...(preset ? { preset } : {})}
            onStart={(c, aiAuto) => {
              // 何も変えていなければ、装備編成なしで始める(記録にも残さない)
              const changed = Object.keys(c.substitutions).length > 0 || (c.attachments?.length ?? 0) > 0;
              game.start({ ...how, ...(changed ? { custom: c } : {}), ...(aiAuto ? { aiAuto } : {}) });
            }}
          />
        ) : (
          <>
            <p className="muted">この作戦では装備編成はできません(作戦の編成のまま出撃します。工兵大隊の中隊の配属だけはできます)。</p>
            <EngineerAttach scenarioId={sc.id} side={side} {...(preset ? { preset } : {})} attachments={engAttach} onChange={setEngAttach} />
          </>
        )}
        <AiLevelPicker />
        {sc.commsTrial && <CommsTrialPicker />}
        {sc.airPrelude && (
          <div className="air-prelude" data-testid="air-prelude">
            <b>前段の航空戦:{sc.airPrelude.name}</b>
            <p className="muted">先に航空戦を戦うと、生き残った戦闘機・攻撃機と飛行場の損害で、この作戦の両軍の飛行隊の機数が減る(ヘリコプターは変わらない)。</p>
            <label className="settings-row">
              <input type="radio" name="air-prelude" checked={prelude === "none"} onChange={() => setPrelude("none")} data-testid="air-prelude-none" />
              <span>使わない(作戦の機数のまま)</span>
            </label>
            <label className="settings-row">
              <input type="radio" name="air-prelude" checked={prelude === "auto"} onChange={() => setPrelude("auto")} data-testid="air-prelude-auto" />
              <span>AI 同士で解いてから出撃する(数秒かかる)</span>
            </label>
            {preludeRec && (
              <label className="settings-row">
                <input type="radio" name="air-prelude" checked={prelude === "played"} onChange={() => setPrelude("played")} data-testid="air-prelude-played" />
                <span>遊んだ前段の結果を使う(ターン {preludeRec.turns.length} まで指揮。残りは AI 同士で解く)</span>
              </label>
            )}
            <button
              data-testid="air-prelude-play"
              onClick={() => {
                const airSide = sc.airPrelude!.sides[side];
                if (!airSide) return;
                setPreludePending({ land: sc.id, landName: sc.name, landSide: side, air: sc.airPrelude!.scenario, ...(preset ? { preset } : {}) });
                game.start({ scenarioId: sc.airPrelude!.scenario, side: airSide });
              }}
            >
              前段を先に遊ぶ
            </button>
          </div>
        )}
        <div className="row briefing-actions">
          {!sc.customizableSides.includes(side) && (
            <button
              className="primary"
              data-testid="custom-go"
              onClick={() => game.start({ ...how, ...(engAttach.length ? { custom: { bundle: { version: 1, designs: {}, templates: {} }, substitutions: {}, attachments: engAttach } } : {}) })}
            >
              出撃
            </button>
          )}
          <button onClick={onBack} data-testid="briefing-back">
            作戦の選択に戻る
          </button>
        </div>
      </section>
      </div>
      </div>
      {org && <OrgModal toeId={org.toe} title={org.title} onClose={() => setOrg(null)} />}
    </div>
  );
}

/** 装備編成のない作戦の、工兵大隊の中隊の配属だけ(ユーザー判断 2026-12) */
function EngineerAttach({ scenarioId, side, preset, attachments, onChange }: { scenarioId: string; side: string; preset?: string; attachments: AttachmentDraft[]; onChange: (a: AttachmentDraft[]) => void }) {
  const [info, setInfo] = useState<DevelopmentInfo | null>(null);
  useEffect(() => {
    onChange([]);
    fetch(`/api/development?scenario=${encodeURIComponent(scenarioId)}${preset ? `&preset=${encodeURIComponent(preset)}` : ""}`)
      .then(async (r) => (r.ok ? ((await r.json()) as DevelopmentInfo) : null))
      .then(setInfo)
      .catch(() => setInfo(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scenarioId, preset, side]);
  if (!info?.engineer) return null;
  return <AttachPanel info={info} side={side} toeOf={() => undefined} attachments={attachments} onChange={onChange} engineerOnly />;
}
