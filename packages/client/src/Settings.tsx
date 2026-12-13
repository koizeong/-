import { useEffect, useState } from "react";
import { audioSettings, onAudioSettings, playSfx, setAudioSettings, type AudioSettings } from "./audio.js";
import { AI_LEVEL_NAMES, canScaleUi, UI_SCALES, usePref, type Prefs } from "./prefs.js";
import { REPLAY_SPEEDS, type Game } from "./game.js";
import { clientBuild, useGameVersion } from "./version.js";

/**
 * 設定(ユーザー判断 2026-12):音・表示・再生・操作。表紙の「設定」と、戦闘中の上の帯の「設定」から開く。
 * どれもブラウザ(デスクトップ版はアプリ)に覚え、ルールには関わらない
 */

function useAudioSettings(): AudioSettings {
  const [s, setS] = useState(audioSettings);
  useEffect(() => onAudioSettings(setS), []);
  return s;
}

function Volume({ label, value, onChange, testId, disabled }: { label: string; value: number; onChange: (v: number) => void; testId: string; disabled?: boolean }) {
  return (
    <label className="settings-row">
      <span>{label}</span>
      <input type="range" min={0} max={100} step={5} value={Math.round(value * 100)} disabled={disabled} onChange={(e) => onChange(Number(e.target.value) / 100)} data-testid={testId} />
      <span className="settings-val">{Math.round(value * 100)}</span>
    </label>
  );
}

const SPEED_NAME: Record<number, string> = { 0.25: "とても遅い", 0.5: "遅い", 1: "普通", 2: "速い" };

function savedSpeed(): number {
  try {
    const v = Number(localStorage.getItem("brigade.replaySpeed"));
    return (REPLAY_SPEEDS as readonly number[]).includes(v) ? v : 1;
  } catch {
    return 1;
  }
}

export function SettingsPanel({ game }: { game?: Game }) {
  const a = useAudioSettings();
  const [flavor, setFlavor] = usePref("flavor");
  const [uiScale, setUiScale] = usePref("uiScale");
  const [confirmEnd, setConfirmEnd] = usePref("confirmEndTurn");
  const [speed, setSpeed] = useState(() => game?.s.replaySpeed ?? savedSpeed());
  const changeSpeed = (v: number) => {
    setSpeed(v);
    if (game) game.setReplaySpeed(v);
    else
      try {
        localStorage.setItem("brigade.replaySpeed", String(v));
      } catch {}
  };
  return (
    <div className="settings" data-testid="settings">
      <section>
        <h3>音</h3>
        <label className="settings-row">
          <input type="checkbox" checked={!a.muted} onChange={(e) => setAudioSettings({ muted: !e.target.checked })} data-testid="settings-sound" />
          <span>音を出す</span>
        </label>
        <Volume label="全体" value={a.master} onChange={(master) => setAudioSettings({ master })} testId="settings-master" disabled={a.muted} />
        <Volume label="BGM" value={a.bgm} onChange={(bgm) => setAudioSettings({ bgm })} testId="settings-bgm" disabled={a.muted} />
        <Volume label="効果音" value={a.sfx} onChange={(sfx) => setAudioSettings({ sfx })} testId="settings-sfx" disabled={a.muted} />
        <label className="settings-row">
          <input type="checkbox" checked={a.uiSounds} onChange={(e) => setAudioSettings({ uiSounds: e.target.checked })} data-testid="settings-ui-sounds" />
          <span>ボタンを押したときの音</span>
        </label>
        <p className="settings-try">
          試しに鳴らす:
          <button onClick={() => playSfx("artillery")}>砲撃</button>
          <button onClick={() => playSfx("rifle")}>小銃</button>
          <button onClick={() => playSfx("mg")}>機関銃</button>
          <button onClick={() => playSfx("plane")}>航空機</button>
          <button onClick={() => playSfx("naval")}>艦砲</button>
          <button onClick={() => playSfx("torpedo")}>魚雷</button>
          <button onClick={() => playSfx("turnEnd")}>ターン終了</button>
        </p>
        <p className="muted">戦闘の BGM は戦況(優勢・劣勢)で変わります。同じ戦況が2ターン続き、今の曲を1分半より長く流してから、溶暗して入れ替えます。</p>
      </section>
      <section>
        <h3>表示</h3>
        <label className="settings-row">
          <input type="checkbox" checked={flavor} onChange={(e) => setFlavor(e.target.checked)} data-testid="settings-flavor" />
          <span>演出(航空機・煙・天候・夜の暗さ・残骸の炎)。重いときは切る</span>
        </label>
        <div className="settings-row">
          <span>画面の大きさ</span>
          {canScaleUi() ? (
            <span className="seg">
              {UI_SCALES.map((v) => (
                <button key={v} className={uiScale === v ? "on" : ""} onClick={() => setUiScale(v)} data-testid={`settings-scale-${v}`}>
                  {Math.round(v * 100)}%
                </button>
              ))}
            </span>
          ) : (
            <span className="muted">ブラウザの拡大縮小(Ctrl と +・−、Mac は ⌘)で変えられます</span>
          )}
        </div>
      </section>
      <section>
        <h3>再生と操作</h3>
        <div className="settings-row">
          <span>再生の速さ</span>
          <span className="seg">
            {REPLAY_SPEEDS.map((v) => (
              <button key={v} className={speed === v ? "on" : ""} onClick={() => changeSpeed(v)} data-testid={`settings-speed-${v}`}>
                {SPEED_NAME[v] ?? `×${v}`}
              </button>
            ))}
          </span>
        </div>
        <AiLevelPicker />
        <p className="muted">AI の難易度は新しく始める戦闘に効きます(続きからは始めたときの難易度)。</p>
        <CommsTrialPicker />
        <TerrainArtPicker />
        <label className="settings-row">
          <input type="checkbox" checked={confirmEnd} onChange={(e) => setConfirmEnd(e.target.checked)} data-testid="settings-confirm-end" />
          <span>ターン終了の前に、このターンに命令していない部隊の数を確かめる</span>
        </label>
      </section>
      <VersionSection />
    </div>
  );
}

/** 版のチェックサム:オンライン対戦で相手と見比べる(違えば部屋に入れない) */
function VersionSection() {
  const v = useGameVersion();
  return (
    <section data-testid="settings-version">
      <h3>版</h3>
      {v ? (
        <dl className="version-list">
          <dt>版</dt>
          <dd>{v.version}</dd>
          <dt>プログラム</dt>
          <dd className="mono" data-testid="version-program">{v.program}</dd>
          <dt>データ</dt>
          <dd className="mono">{v.data}</dd>
          {v.mods && (
            <>
              <dt>シナリオパック</dt>
              <dd className="mono">{v.mods}</dd>
            </>
          )}
          {clientBuild.program && clientBuild.program !== v.program && (
            <>
              <dt>この画面</dt>
              <dd className="mono">{clientBuild.program}(ゲームサーバーと違います。画面を読み込み直してください)</dd>
            </>
          )}
        </dl>
      ) : (
        <p className="muted">ゲームサーバーの版を読めませんでした。</p>
      )}
      <p className="muted">プログラムとデータの中身から作ったチェックサムです。オンライン対戦は、プログラムとデータが相手と同じでないと部屋に入れません(シナリオパックは部屋の主のものを使います)。</p>
    </section>
  );
}

/** AI の難易度を選ぶ(新しく始める戦闘に効く)。作戦命令の出撃の欄と設定の画面に出す */
export function AiLevelPicker({ compact }: { compact?: boolean }) {
  const [level, setLevel] = usePref("aiLevel");
  return (
    <div className="settings-row ai-level" data-testid="ai-level">
      <span>AI の難易度</span>
      <span className="seg">
        {(Object.keys(AI_LEVEL_NAMES) as Prefs["aiLevel"][]).map((k) => (
          <button key={k} className={level === k ? "on" : ""} onClick={() => setLevel(k)} title={AI_LEVEL_NAMES[k].note} data-testid={`ai-level-${k}`}>
            {AI_LEVEL_NAMES[k].name}
          </button>
        ))}
      </span>
      {!compact && <span className="muted">{AI_LEVEL_NAMES[level].note}</span>}
    </div>
  );
}

/** 連絡の決まり(試し)を入れて始めるか。作戦命令(試しの決まりのある作戦だけ)と設定の画面に出す */
export function CommsTrialPicker() {
  const [on, setOn] = usePref("commsTrial");
  return (
    <label className="settings-row" data-testid="comms-trial" title="無線の少なかった軍(1941〜43年のソ連・日本・1940年の仏伊・朝鮮の北側など)の部隊は、電話線の先から離れると観測射撃の修正が伝令の分だけ遅れる。移動・姿勢の命令は遅れない">
      <input type="checkbox" checked={on} onChange={(e) => setOn(e.target.checked)} data-testid="comms-trial-check" />
      <span>連絡の決まり(試し):無線のない部隊は、前へ出ると観測射撃の修正が遅れる</span>
    </label>
  );
}

/** 地図の地形を絵で描くか(試作) */
function TerrainArtPicker() {
  const [on, setOn] = usePref("terrainArt");
  return (
    <label className="settings-row" data-testid="terrain-art">
      <input type="checkbox" checked={on} onChange={(e) => setOn(e.target.checked)} />
      <span>地図の地形を絵で描く(試作。森の木・町の家並み・高地の陰影。切ると単色のセル)</span>
    </label>
  );
}

/** 戦闘中に開く設定の小窓 */
export function SettingsModal({ game, onClose }: { game: Game; onClose: () => void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="overlay org-modal settings-modal" onClick={onClose}>
      <div className="card" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="設定">
        <header className="row">
          <h2>設定</h2>
          <button className="x" onClick={onClose} data-testid="settings-close">
            閉じる
          </button>
        </header>
        <SettingsPanel game={game} />
      </div>
    </div>
  );
}
