import type { ScenarioDetail, ScenarioSummary, Tutorial } from "@brigade/protocol";
import type { CampaignSnapshot } from "@brigade/campaign";
import { putCampaignSave, setActiveCampaign } from "./campaignSaves";
import { setCampaignTutorial } from "./campaignTutorial";
import { DEVELOPMENT_TUNING, TuningNote, TuningTag } from "./Tuning";
import { useEffect, useState } from "react";
import { Briefing } from "./Briefing.js";
import { takeOpenBriefing } from "./airPrelude.js";
import { setMenuBgm, type BgmScene } from "./bgm.js";
import { SettingsPanel } from "./Settings.js";
import { Generate } from "./Generate.js";
import { CampaignSection } from "./Campaign.js";
import { WarSection } from "./War.js";
import { CatalogScreen } from "./Catalog.js";
import type { Game, MenuScreen } from "./game.js";
import { MapThumb } from "./MapThumb.js";
import { SIDE_COLORS } from "./MapView.js";
import { OnlineSection } from "./Online.js";
import { PacksScreen } from "./Packs.js";
import { ArtCredits, artFor, Photo, useArt, yearOf } from "./Art.js";
import { listSaves, looksLikeRecord, removeSave, type SaveEntry } from "./saves.js";
import { tierText } from "./victory.js";
import { useGameVersion, versionLabel } from "./version.js";

/** 勝利条件を短い文に(必須の目標・目標の重み・損耗率) */
/**
 * 開始画面:タイトルから、作戦選択・続きから・オンライン対戦・手引きの各画面へ。
 * どの画面から始めるかは game.s.menuScreen(戦闘を終えて「作戦選択へ」で戻るときなど)
 */
const MENU_BGM: Partial<Record<MenuScreen, BgmScene>> = {
  generate: "strategy",
  campaign: "strategy",
  war: "strategy",
  online: "strategy",
  settings: "strategy",
  packs: "strategy",
  catalog: "report",
};

export function Menu({ game }: { game: Game }) {
  const [screen, setScreen] = useState<MenuScreen>(game.s.menuScreen);
  // BGM:表紙・作戦の選択などは Main Theme、設定の画面・戦役と戦争の地図は Strategy、図鑑は戦闘詳報(ユーザー判断 2026-12)
  useEffect(() => setMenuBgm(MENU_BGM[screen] ?? "title"), [screen]);
  const [scenarios, setScenarios] = useState<ScenarioSummary[] | null>(null);
  const [tutorials, setTutorials] = useState<Tutorial[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saves, setSaves] = useState<SaveEntry[]>(() => listSaves());
  const version = useGameVersion();
  const art = useArt();

  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    // 返事が来ないまま回り続けないよう、15秒で打ち切って理由を出す(もう一度読み込める)
    const ctl = new AbortController();
    let live = true;
    const timer = setTimeout(() => ctl.abort(), 15000);
    setError(null);
    fetch("/api/scenarios", { signal: ctl.signal })
      .then(async (r) => {
        if (!r.ok) throw new Error(`サーバーがエラーを返しました(${r.status}${await r.text().then((t) => (t ? `: ${t.slice(0, 200)}` : "")).catch(() => "")})`);
        return r.json() as Promise<ScenarioSummary[]>;
      })
      .then((list) => live && setScenarios(list.sort((a, b) => (a.startDate ?? "").localeCompare(b.startDate ?? "") || a.name.localeCompare(b.name, "ja"))))
      .catch((e: unknown) =>
        live &&
        setError(
          ctl.signal.aborted
            ? "作戦の一覧の返事がサーバーから来ません(15秒)。サーバーの端末にエラーが出ていないか確かめ、pnpm dev を起動し直してください"
            : `作戦の一覧を読み込めませんでした(${e instanceof Error ? e.message : String(e)})。サーバーは pnpm dev で起動します`,
        ),
      )
      .finally(() => clearTimeout(timer));
    return () => {
      live = false;
      clearTimeout(timer);
      ctl.abort();
    };
  }, [attempt]);
  useEffect(() => {
    fetch("/api/tutorials")
      .then((r) => r.json() as Promise<Tutorial[]>)
      .then(setTutorials)
      .catch(() => setTutorials([]));
  }, []);

  const message = error ?? game.s.error;
  const back = (
    <button className="back" onClick={() => setScreen("title")} data-testid="menu-back">
      ← 表紙へ
    </button>
  );

  if (screen === "title") {
    return (
      <div className="paper title-screen">
        <div className="title-sheet">
          <div className="classified">作戦文書</div>
          <Photo img={art?.images.title ?? null} caption="1944年7月 フランス、155mm 榴弾砲の砲列" tilt={-2} className="title-photo" testId="title-photo" />
          <h1>
            <img className="title-emblem" src="/favicon.svg" alt="" />
            STRATAGEM<span className="title-ja">戦機</span>
          </h1>
          <p className="subtitle">
            作戦 ・ 戦役 ・ 戦争 ― 百年戦争から朝鮮戦争まで
            <br />
            旅団・連隊を指揮する同時進行型シミュレーション
          </p>
          {message && <p className="note">{message}</p>}
          <nav className="title-menu">
            <button className="primary" onClick={() => setScreen("scenarios")} data-testid="title-new">
              作戦(1つの戦闘)
            </button>
            <button onClick={() => setScreen("generate")} data-testid="title-generate">
              戦場を作る(自動生成)
            </button>
            <button onClick={() => setScreen("campaign")} data-testid="title-campaign">
              戦役(作戦を重ねる)
            </button>
            <button onClick={() => setScreen("war")} data-testid="title-war">
              戦争(戦役を重ね、生産と開発)
              {/* 戦争モードはまるごと調整中(ユーザー判断 2026-12。済んだらこの札を外す) */}
              <TuningTag note="戦争モードはまだ調整中です" testId="title-war-tuning" />
            </button>
            <button onClick={() => setScreen("continue")} data-testid="title-continue" disabled={saves.length === 0}>
              続きから{saves.length > 0 ? `(${saves.length})` : ""}
            </button>
            <button onClick={() => setScreen("online")} data-testid="title-online">
              オンライン対戦
            </button>
            {tutorials.length > 0 && (
              <button onClick={() => setScreen("tutorials")} data-testid="title-tutorial">
                手引き(はじめての方へ)
              </button>
            )}
            <button onClick={() => setScreen("catalog")} data-testid="title-catalog">
              装備と編制(図鑑)
            </button>
            <button onClick={() => setScreen("packs")} data-testid="title-packs">
              シナリオパック
            </button>
            <button onClick={() => setScreen("settings")} data-testid="title-settings">
              設定
            </button>
            <a className="button" href="/develop.html">
              装備編成(武器・連隊テンプレート)
              <TuningTag note={DEVELOPMENT_TUNING} testId="title-develop-tuning" />
            </a>
          </nav>
          {/* 編制エディターは開発用の起動(pnpm dev)でだけ使える */}
          <p className="colophon">
            <button className="link" onClick={() => setScreen("credits")} data-testid="title-credits">
              写真と音の出典
            </button>
            {import.meta.env.DEV && <a href="/editor.html">編制エディター</a>}
          </p>
          {version && (
            <p className="title-version" data-testid="title-version" title="プログラム・データの中身のチェックサム。オンライン対戦は相手と同じ版でないと入れません">
              {versionLabel(version)}
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className={`paper menu menu-${screen}`}>
      <header className="menu-head">
        {back}
        <h1>{{ scenarios: "作戦の選択", generate: "戦場を作る", campaign: "戦役", war: "戦争", catalog: "装備と編制", continue: "続きから", online: "オンライン対戦", tutorials: "手引き", packs: "シナリオパック", credits: "写真と音の出典", settings: "設定" }[screen]}</h1>
      </header>
      {message && (
        <p className="note">
          {message}
          {error && !scenarios && (
            <>
              {" "}
              <button onClick={() => setAttempt((n) => n + 1)} data-testid="scenarios-retry">
                もう一度読み込む
              </button>
            </>
          )}
        </p>
      )}
      <div className="menu-body">
      {screen === "scenarios" && (scenarios ? <ScenarioSelect game={game} scenarios={scenarios} /> : !error && <p className="muted loading">読み込んでいます…</p>)}
      {screen === "generate" && <Generate game={game} />}
      {screen === "campaign" && <CampaignSection game={game} />}
      {screen === "war" && <WarSection />}
      {screen === "catalog" && <CatalogScreen />}
      {screen === "packs" && <PacksScreen scenarios={scenarios} />}
      {screen === "credits" && <ArtCredits />}
      {screen === "settings" && <SettingsPanel />}
      {screen === "continue" && <Continue game={game} saves={saves} onChange={() => setSaves(listSaves())} onError={setError} />}
      {screen === "online" && scenarios && <OnlineSection game={game} scenarios={scenarios} seed="" onGenerate={() => setScreen("generate")} />}
      {screen === "tutorials" && (
        <div className="tutorials">
          {tutorials.map((t) => (
            <div key={t.id} className="card">
              <h3>{t.name}</h3>
              {t.description && <p>{t.description}</p>}
              <button
                className="primary"
                data-testid={`tutorial-${t.id}`}
                onClick={() => (t.campaignId ? startCampaignTutorial(t).then(() => setScreen("campaign"), (e: Error) => setError(e.message)) : game.start({ scenarioId: t.scenarioId!, side: t.side, seed: t.seed }, t))}
              >
                手引きつきで始める
              </button>
            </div>
          ))}
        </div>
      )}
      </div>
    </div>
  );
}

/** 続きから:自動で保存した戦闘と、ファイルから読み込む */
function Continue({ game, saves, onChange, onError }: { game: Game; saves: SaveEntry[]; onChange: () => void; onError: (m: string) => void }) {
  const loadFile = (file: File | undefined) => {
    if (!file) return;
    file
      .text()
      .then((t) => {
        const r = JSON.parse(t) as unknown;
        if (!looksLikeRecord(r)) throw new Error();
        game.start({ resume: r });
      })
      .catch(() => onError("戦闘の記録として読めないファイルです"));
  };
  return (
    <section>
      {saves.length === 0 && <p className="muted">保存された戦闘はまだありません。ターンを進めるたびに自動で保存されます。</p>}
      <ul className="saves">
        {saves.map((e) => (
          <li key={e.key}>
            <div>
              <b>{e.scenarioName}</b>・{e.sideName}
              <span className="muted">
                {" "}
                {e.finished ? "終了" : `ターン ${Math.min(e.turn, e.maxTurns)} / ${e.maxTurns}`}・{new Date(e.savedAt).toLocaleString("ja-JP")}
              </span>
            </div>
            <div className="row">
              <button className="primary" onClick={() => game.start({ resume: e.record })} data-testid={`resume-${e.key}`}>
                {e.finished ? "結果を見る" : "続ける"}
              </button>
              <button
                onClick={() => {
                  if (!confirm("この戦闘の記録を消しますか?")) return;
                  removeSave(e.key);
                  onChange();
                }}
              >
                消す
              </button>
            </div>
          </li>
        ))}
      </ul>
      <label className="file">
        ファイルから読み込む:
        <input type="file" accept=".json,application/json" onChange={(ev) => loadFile(ev.target.files?.[0])} />
      </label>
    </section>
  );
}

/**
 * 作戦の選択:左に作戦の一覧、右に選んだ作戦の詳細(地図の縮図・説明・陣営ごとの勝利条件)。
 * 陣営を選ぶと、その陣営の初期配置を地図に出す。「この陣営で」で部隊編成(作戦命令)の画面へ進む
 */
function ScenarioSelect({ game, scenarios }: { game: Game; scenarios: ScenarioSummary[] }) {
  // 前段の航空戦から戻るときは、その作戦の作戦命令をすぐ開く
  const [open] = useState(() => takeOpenBriefing());
  const [selectedId, setSelectedId] = useState(open?.scenario ?? (scenarios.find((x) => x.startDate) ?? scenarios[0])?.id ?? "");
  const sc = scenarios.find((x) => x.id === selectedId) ?? scenarios[0];
  const [sideId, setSideId] = useState<string>(open?.side ?? "");
  const art = useArt();
  const side = sc?.sides.find((x) => x.id === sideId) ?? sc?.sides[0];
  /** 作戦ごとの編成の選択(空は汎用の編成) */
  const [presets, setPresets] = useState<Record<string, string>>(() => (open?.preset ? { [open.scenario]: open.preset } : {}));
  const preset = sc ? (presets[sc.id] ?? "") : "";
  const [seed, setSeed] = useState("");
  const [detail, setDetail] = useState<ScenarioDetail | null>(null);
  /** 部隊編成(作戦命令)の画面に進んだ陣営 */
  const [chosen, setChosen] = useState<string | null>(open?.side ?? null);

  useEffect(() => {
    if (!sc || !side) return;
    let live = true;
    setDetail(null);
    const q = new URLSearchParams({ id: sc.id, side: side.id, ...(preset ? { preset } : {}) });
    fetch(`/api/scenario?${q.toString()}`)
      .then((r) => r.json() as Promise<ScenarioDetail>)
      .then((d) => live && "map" in d && setDetail(d))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [sc?.id, side?.id, preset]);

  if (!sc || !side) return null;
  if (chosen) return <Briefing game={game} scenario={sc} side={chosen} preset={preset} seed={seed} onBack={() => setChosen(null)} />;
  const sideIndex = sc.sides.findIndex((x) => x.id === side.id);

  return (
    <div className="select">
      <div className="scenario-lists">
        {[
          { title: "史実の作戦", list: scenarios.filter((x) => x.startDate) },
          { title: "演習(架空)", list: scenarios.filter((x) => !x.startDate) },
        ]
          .filter((g) => g.list.length > 0)
          .map((g) => (
            <div key={g.title}>
              <h4 className="list-title">{g.title}</h4>
              <ol className="scenario-list">
                {g.list.map((x) => (
                  <li key={x.id}>
                    <button
                      className={x.id === sc.id ? "on" : ""}
                      onClick={() => {
                        setSelectedId(x.id);
                        setSideId("");
                      }}
                      data-testid={`scenario-${x.id}`}
                    >
                      {x.startDate && <span className="date">{x.startDate}</span>}
                      <span className="name">{x.name}</span>
                      {x.pack && <span className="pack-tag" title={`シナリオパック「${x.pack.name}」`}>{x.pack.name}</span>}
                      <TuningTag note={x.tuning} testId={`scenario-tuning-${x.id}`} />
                    </button>
                  </li>
                ))}
              </ol>
            </div>
          ))}
      </div>

      <article className="dossier">
        <div className="dossier-grid">
        <div className="dossier-visual">
        <Photo img={artFor(art, { scenario: sc.id, year: yearOf(sc.startDate), naval: /naval|sea|midway|savo|surigao|strait|java|tassafaronga|coral/.test(sc.id) })} tilt={1.2} className="dossier-photo" testId="dossier-photo" />
        <div className="thumb-wrap">{detail ? <MapThumb detail={detail} color={SIDE_COLORS[sideIndex] ?? "#333"} height={300} /> : <div className="thumb-placeholder">地図を広げています…</div>}</div>
        {detail && (
          <p className="muted legend-line">
            <span className="swatch" style={{ background: SIDE_COLORS[sideIndex] }} /> {side.name}の初期配置 <span className="swatch hollow" style={{ borderColor: SIDE_COLORS[sideIndex] }} /> 増援{" "}
            <span className="swatch objective" /> 目標(敵の配置は分かっていない)
          </p>
        )}
        </div>
        <div className="dossier-text">
        <h2>{sc.name}</h2>
        <p className="muted">
          {sc.startDate ? `${sc.startDate} から ` : ""}
          {sc.days}日間・{sc.maxTurns}ターン
          {sc.pack ? `・シナリオパック「${sc.pack.name}」` : ""}
        </p>
        <TuningNote note={sc.tuning} testId="scenario-tuning-note" />
        {sc.description && <p className="brief">{sc.description}</p>}

        <h3>陣営</h3>
        <table className="victory sides">
          <tbody>
            {sc.sides.map((x, i) => {
              const v = sc.victory[x.id];
              return (
                <tr key={x.id} className={x.id === side.id ? "chosen" : ""} onClick={() => setSideId(x.id)} data-testid={`side-${sc.id}-${x.id}`}>
                  <th>
                    <span className="swatch" style={{ background: SIDE_COLORS[i] }} /> {x.name}
                    <small className="muted">({x.units}部隊)</small>
                  </th>
                  <td>
                    {v ? (
                      <>
                        <div>決定的勝利:{tierText(v, v.decisive, sc.objectives)}</div>
                        <div>限定的勝利:{tierText(v, v.limited, sc.objectives)}</div>
                      </>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="actions">
                    <button
                      className="primary"
                      data-testid={`play-${sc.id}-${x.id}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSideId(x.id);
                        setChosen(x.id);
                      }}
                    >
                      この陣営で
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        <div className="options">
          {sc.presets.length > 0 && (
            <label className="preset" title={sc.presets.find((p) => p.id === preset)?.description ?? "汎用の編成(史実ではない仮置きの武器・編制表)"}>
              編成:
              <select value={preset} onChange={(e) => setPresets((p) => ({ ...p, [sc.id]: e.target.value }))} data-testid={`preset-${sc.id}`}>
                <option value="">汎用の編成</option>
                {sc.presets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <details>
            <summary>詳しい設定</summary>
            <label className="seed">
              シード(空欄ならおまかせ。同じシード・同じ命令なら同じ展開になる):
              <input value={seed} onChange={(e) => setSeed(e.target.value.replace(/[^0-9]/g, ""))} inputMode="numeric" />
            </label>
          </details>
        </div>
        </div>
        </div>
      </article>
    </div>
  );
}

/** 戦役の手引き:決まったシードで戦役を始め、戦役の画面で手引きの札を出す(ユーザー判断 2026-12) */
async function startCampaignTutorial(t: Tutorial): Promise<void> {
  const r = await fetch("/api/campaign/start", { method: "POST", body: JSON.stringify({ campaignId: t.campaignId, side: t.side, seed: t.seed }) });
  const j = (await r.json()) as { snapshot?: CampaignSnapshot; errors?: string[] };
  if (!r.ok || !j.snapshot) throw new Error(j.errors?.join("\n") ?? "戦役を始められませんでした");
  const list = (await (await fetch("/api/campaigns")).json()) as { id: string; name: string; sides: { id: string; name: string }[] }[];
  const c = list.find((x) => x.id === t.campaignId);
  const saved = putCampaignSave({ name: `${t.name}(手引き)`, sideName: c?.sides.find((s) => s.id === t.side)?.name ?? t.side, snapshot: j.snapshot });
  setActiveCampaign(saved.key);
  setCampaignTutorial({ saveKey: saved.key, def: t, step: 0 });
}
