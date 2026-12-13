import type { CustomStart, RoomStatus, ScenarioDetail, ScenarioSummary, TaskOrg } from "@brigade/protocol";
import { useEffect, useState } from "react";
import { CustomStartPanel } from "./CustomStart.js";
import { fetchFleet, TaskOrgModal } from "./TaskOrg.js";
import { desktop, type HostingStatus } from "./desktop.js";
import type { Game } from "./game.js";
import { listRooms, removeRoom, type RoomEntry } from "./saves.js";

/** 1ターンの制限時間の選択肢(秒。0は制限なし。サーバーの TIME_LIMITS と同じ) */
const TIME_LIMITS = [
  [0, "なし"],
  [180, "3分"],
  [300, "5分"],
] as const;

/**
 * 開始画面のオンライン対戦:部屋を作る(作戦・陣営・制限時間)、合言葉で入る、前に入った部屋に戻る。
 * 装備編成を使うなら、座る前に差し替えを選ぶ(自分の陣営の分だけ。相手の編成は霧の外で見えない)
 */
export function OnlineSection({ game, scenarios, seed, onGenerate }: { game: Game; scenarios: ScenarioSummary[]; seed: string; onGenerate?: () => void }) {
  const [scenarioId, setScenarioId] = useState("");
  const [side, setSide] = useState("");
  const [timeLimit, setTimeLimit] = useState(0);
  /** 編成の選択(部屋ごと。両陣営に同じ) */
  const [preset, setPreset] = useState("");
  const [code, setCode] = useState("");
  const [rooms, setRooms] = useState<RoomEntry[]>(listRooms);
  const [error, setError] = useState<string | null>(null);
  /** 部屋の人数(2〜4)と、自分の受け持つ指揮区分(陣営を何人かで分けるとき。空なら空いているものすべて) */
  const [players, setPlayers] = useState(2);
  const [myCommands, setMyCommands] = useState<string[]>([]);
  /** 入る前に選ぶ席(部屋の空いている陣営と指揮区分) */
  const [joinSeat, setJoinSeat] = useState<{ open: RoomStatus["open"]; side: string; commands: string[]; players: number; taken: RoomStatus["seats"]; names?: Record<string, string> | undefined } | null>(null);
  /** 装備編成を選んでいる途中(部屋を作る・入る) */
  const [custom, setCustom] = useState<{ scenario: ScenarioSummary; side: string; preset?: string; then: (c: CustomStart) => void } | null>(null);

  const sc = scenarios.find((x) => x.id === scenarioId) ?? scenarios[0];
  const sideLabel = (id: string) => scenarios.flatMap((x) => x.sides).find((x) => x.id === id)?.name ?? id;
  const mySide = side && sc?.sides.some((x) => x.id === side) ? side : sc?.sides[0]?.id;
  const myPreset = preset && sc?.presets.some((p) => p.id === preset) ? preset : "";
  const sideCmds = (mySide && sc?.commands?.[mySide]) || [];
  const chosen = myCommands.filter((c) => sideCmds.some((x) => x.id === c));
  /** 人数に合うか(陣営の指揮区分の合計が人数より少ない作戦では、3人・4人は組めない) */
  const maxPlayers = sc?.commands ? Math.min(4, sc.sides.slice(0, 2).reduce((n, x) => n + (sc.commands?.[x.id]?.length ?? 1), 0)) : 2;
  const create = (c?: CustomStart, org?: TaskOrg) =>
    sc &&
    mySide &&
    game.start({ type: "createRoom", scenarioId: sc.id, side: mySide, timeLimitSec: timeLimit, ...(players > 2 && players <= maxPlayers ? { players } : {}), ...(chosen.length ? { commands: chosen } : {}), ...(seed ? { seed: Number(seed) } : {}), ...(c ? { custom: c } : {}), ...(myPreset ? { preset: myPreset } : {}), ...(org ? { taskOrg: org } : {}) });
  const join = (c?: CustomStart, org?: TaskOrg, seat?: { side: string; commands: string[] }) =>
    game.start({
      type: "joinRoom",
      code: code.trim().toUpperCase(),
      ...(c ? { custom: c } : {}),
      ...(org ? { taskOrg: org } : {}),
      ...(seat ? { side: seat.side, ...(seat.commands.length ? { commands: seat.commands } : {}) } : {}),
    });
  /** 部屋の空いている席を聞いて、陣営と指揮区分を選ぶ */
  const pickSeat = () =>
    fetch(`/api/room?code=${encodeURIComponent(code.trim())}`)
      .then(async (r) => {
        const body = (await r.json()) as { status: RoomStatus; openSide: string | null; players: number } | { error: string };
        if ("error" in body) throw new Error(body.error);
        if (!body.openSide || body.status.open.length === 0) throw new Error("この部屋は満員です");
        setJoinSeat({ open: body.status.open, side: body.openSide, commands: [], players: body.players, taken: body.status.seats, names: body.status.names });
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  /** 任務部隊を編成している途中(部屋を作る・入る) */
  const [fleetPrep, setFleetPrep] = useState<{ fleet: NonNullable<ScenarioDetail["fleet"]>; then: (org: TaskOrg | undefined) => void } | null>(null);
  const withFleet = (scenarioId: string, s: string, p: string | undefined, then: (org: TaskOrg | undefined) => void) =>
    fetchFleet(scenarioId, s, p)
      .then((fleet) => {
        if (!fleet) throw new Error("この作戦・陣営には、任務部隊に組める艦隊がありません");
        setFleetPrep({ fleet, then });
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  const joinWithFleet = () =>
    fetch(`/api/room?code=${encodeURIComponent(code.trim())}`)
      .then(async (r) => {
        const body = (await r.json()) as { scenarioId: string; openSide: string | null; preset?: string } | { error: string };
        if ("error" in body) throw new Error(body.error);
        if (!body.openSide) throw new Error("この部屋は満員です");
        await withFleet(body.scenarioId, body.openSide, body.preset, (org) => join(undefined, org));
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  /** 入る前に、部屋の作戦と空いている陣営を聞いて、装備編成を選ぶ */
  const joinWithCustom = () => {
    fetch(`/api/room?code=${encodeURIComponent(code.trim())}`)
      .then(async (r) => {
        const body = (await r.json()) as { scenarioId: string; openSide: string | null; preset?: string } | { error: string };
        if ("error" in body) throw new Error(body.error);
        const s = scenarios.find((x) => x.id === body.scenarioId);
        if (!s || !body.openSide) throw new Error("この部屋は満員です");
        if (!s.customizableSides.includes(body.openSide)) throw new Error("この部屋の作戦・陣営では装備編成を使えません");
        setCustom({ scenario: s, side: body.openSide, ...(body.preset ? { preset: body.preset } : {}), then: join });
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  };

  return (
    <section>
      <h2>オンライン対戦</h2>
      <p className="muted">
        同じネットワークの2〜4台で遊べます。部屋を作って合言葉を相手に伝え、人数が揃うと始まります。全員がターン終了を押すと、同時に解決します。
        指揮区分のある作戦では、1つの陣営を何人かで分けて受け持てます(2対2・4人で AI と戦う)。人のいない陣営と、受け持つ人のいない指揮区分は AI が動かします。
      </p>
      {onGenerate && (
        <p className="muted">
          自動生成の戦場でも対戦できます:{" "}
          <button onClick={onGenerate} data-testid="online-generate">
            戦場を作る
          </button>{" "}
          で戦場を作り、「この戦場でオンライン対戦の部屋を作る」を押します。入る側は合言葉だけで入れます。
        </p>
      )}
      {desktop && <DesktopConnect />}
      {error && <p className="note">{error}</p>}
      <div className="online">
        <div className="card">
          <h3>部屋を作る</h3>
          <label className="field">
            作戦
            <select value={sc?.id ?? ""} onChange={(e) => setScenarioId(e.target.value)} data-testid="online-scenario">
              {scenarios.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            自分の陣営
            <select value={mySide ?? ""} onChange={(e) => setSide(e.target.value)} data-testid="online-side">
              {sc?.sides.slice(0, 2).map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </label>
          {maxPlayers > 2 && (
            <label className="field">
              人数(揃ったら始まる)
              <select value={Math.min(players, maxPlayers)} onChange={(e) => setPlayers(Number(e.target.value))} data-testid="online-players">
                {[2, 3, 4]
                  .filter((n) => n <= maxPlayers)
                  .map((n) => (
                    <option key={n} value={n}>
                      {n}人
                    </option>
                  ))}
              </select>
            </label>
          )}
          {sideCmds.length > 1 && (
            <fieldset className="field commands" data-testid="online-commands">
              <legend>自分の受け持ち(選ばなければ、ほかの人の分を残して空いているものすべて)</legend>
              {sideCmds.map((c) => (
                <label key={c.id}>
                  <input
                    type="checkbox"
                    checked={chosen.includes(c.id)}
                    onChange={(e) => setMyCommands(e.target.checked ? [...chosen, c.id] : chosen.filter((x) => x !== c.id))}
                    data-testid={`online-command-${c.id}`}
                  />
                  {c.name}
                </label>
              ))}
            </fieldset>
          )}
          {sc && sc.presets.length > 0 && (
            <label className="field">
              編成(両陣営に同じ)
              <select value={myPreset} onChange={(e) => setPreset(e.target.value)} data-testid="online-preset">
                <option value="">汎用の編成</option>
                {sc.presets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="field">
            1ターンの制限時間(過ぎたら命令なしで進む)
            <select value={timeLimit} onChange={(e) => setTimeLimit(Number(e.target.value))} data-testid="online-time">
              {TIME_LIMITS.map(([v, label]) => (
                <option key={v} value={v}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <div className="row">
            <button className="primary" onClick={() => create()} data-testid="online-create">
              部屋を作る
            </button>
            {sc && mySide && sc.customizableSides.includes(mySide) && (
              <button onClick={() => setCustom({ scenario: sc, side: mySide, ...(myPreset ? { preset: myPreset } : {}), then: create })}>装備編成して作る</button>
            )}
            {sc && mySide && (
              <button data-testid="online-create-fleet" title="海戦:出撃の前に任務部隊の編成を決める" onClick={() => void withFleet(sc.id, mySide, myPreset || undefined, (org) => create(undefined, org))}>
                任務部隊を編成して作る
              </button>
            )}
          </div>
        </div>
        <div className="card">
          <h3>合言葉で入る</h3>
          <label className="field">
            合言葉
            <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} maxLength={6} placeholder="例 K7P2QX" data-testid="online-code" />
          </label>
          <div className="row">
            <button className="primary" disabled={code.length < 6} onClick={() => join()} data-testid="online-join">
              入る
            </button>
            <button disabled={code.length < 6} onClick={pickSeat} data-testid="online-pick-seat">
              席を選んで入る
            </button>
            <button disabled={code.length < 6} onClick={joinWithCustom}>
              装備編成して入る
            </button>
            <button disabled={code.length < 6} onClick={joinWithFleet} title="海戦:出撃の前に任務部隊の編成を決める">
              任務部隊を編成して入る
            </button>
          </div>
          {joinSeat && (
            <div className="seat-pick" data-testid="online-seat-pick">
              <p className="muted">
                {joinSeat.players}人の部屋。座っている人:
                {joinSeat.taken.map((x) => `${joinSeat.names?.[x.side] ?? sideLabel(x.side)}(${x.commands.map((c) => joinSeat.names?.[c] ?? c).join("・")})`).join("・") || "なし"}
              </p>
              <label className="field">
                陣営
                <select value={joinSeat.side} onChange={(e) => setJoinSeat({ ...joinSeat, side: e.target.value, commands: [] })} data-testid="online-seat-side">
                  {joinSeat.open.map((o) => (
                    <option key={o.side} value={o.side}>
                      {joinSeat.names?.[o.side] ?? sideLabel(o.side)}
                    </option>
                  ))}
                </select>
              </label>
              <fieldset className="field commands">
                <legend>受け持ち(選ばなければ空いているものから)</legend>
                {(joinSeat.open.find((o) => o.side === joinSeat.side)?.commands ?? []).map((c) => (
                  <label key={c.id}>
                    <input
                      type="checkbox"
                      checked={joinSeat.commands.includes(c.id)}
                      onChange={(e) => setJoinSeat({ ...joinSeat, commands: e.target.checked ? [...joinSeat.commands, c.id] : joinSeat.commands.filter((x) => x !== c.id) })}
                      data-testid={`online-seat-command-${c.id}`}
                    />
                    {c.name}
                  </label>
                ))}
              </fieldset>
              <button className="primary" onClick={() => join(undefined, undefined, { side: joinSeat.side, commands: joinSeat.commands })} data-testid="online-seat-join">
                この席で入る
              </button>
            </div>
          )}
        </div>
        {rooms.length > 0 && (
          <div className="card">
            <h3>部屋に戻る</h3>
            <p className="muted">接続が切れても、5分以内に戻れば続けられます(過ぎるとAIが引き継ぎ、戻れば取り戻せます)。</p>
            <ul className="saves">
              {rooms.map((r) => (
                <li key={r.code}>
                  <div>
                    <b>{r.code}</b> {r.scenarioName}
                  </div>
                  <div className="row">
                    <button className="primary" onClick={() => game.start({ type: "rejoinRoom", code: r.code, token: r.token })} data-testid={`rejoin-${r.code}`}>
                      戻る
                    </button>
                    <button
                      onClick={() => {
                        removeRoom(r.code);
                        setRooms(listRooms());
                      }}
                    >
                      消す
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      {fleetPrep && (
        <TaskOrgModal
          fleet={fleetPrep.fleet}
          onClose={() => setFleetPrep(null)}
          onStart={(org) => {
            setFleetPrep(null);
            fleetPrep.then(org);
          }}
        />
      )}
      {custom && (
        <CustomStartPanel
          scenario={custom.scenario}
          side={custom.side}
          {...(custom.preset ? { preset: custom.preset } : {})}
          onClose={() => setCustom(null)}
          onStart={(c) => {
            setCustom(null);
            custom.then(c);
          }}
        />
      )}
    </section>
  );
}

/** 部屋の待合:合言葉を見せて、相手が入るのを待つ */
export function Lobby({ game }: { game: Game }) {
  const o = game.s.online;
  return (
    <div className="paper menu lobby">
      <h1>オンライン対戦</h1>
      {game.s.error && <p className="note">{game.s.error}</p>}
      {!o && <p className="muted">部屋に入っています…</p>}
      {o && (
        <>
          <p>{o.scenarioName}</p>
          <p>
            合言葉:
            <b className="room-code" data-testid="room-code">
              {o.code}
            </b>
          </p>
          <p className="muted">ほかの人にこの合言葉を伝えてください。人数が揃うと、戦闘が始まります。</p>
          {o.status && (
            <ul className="seats" data-testid="room-seats">
              {o.status.seats.map((x) => (
                <li key={x.seat}>
                  {x.seat === o.seat ? "あなた" : x.side === o.side ? "仲間" : "相手"}:{o.status!.names?.[x.side] ?? x.side}
                  {x.commands.length ? `(受け持ち ${x.commands.map((c) => o.status!.names?.[c] ?? c).join("・")})` : ""}
                </li>
              ))}
              <li className="muted">
                {o.status.seats.length} / {o.status.players} 人
              </li>
            </ul>
          )}
        </>
      )}
      <button onClick={() => game.toMenu()}>開始画面へ</button>
    </div>
  );
}

/** 上の帯に出す、相手の様子と残り時間 */
export function RoomBadge({ status, mySide, mySeat, sideName }: { status: RoomStatus | null; mySide: string; mySeat?: string | undefined; sideName: (id: string) => string }) {
  if (!status) return null;
  // 2人の部屋は相手だけ、何人かの部屋は自分のほかの全員(仲間は「仲間」と付ける)
  const others = status.seats.filter((x) => (mySeat ? x.seat !== mySeat : x.side !== mySide));
  return (
    <span className="room-badge" data-testid="room-status">
      {others.map((x) => (
        <span key={x.seat}>
          {x.side === mySide ? "仲間" : sideName(x.side)}
          {status.players > 2 ? `(${x.seat})` : ""}:{x.ai ? "AIが代行中" : !x.connected ? "切断中" : x.submitted ? "命令済み" : "考え中"}
        </span>
      ))}
      {status.remainingSec !== null && !status.over && (
        <span className={status.remainingSec <= 30 ? "over" : ""}>
          残り {Math.floor(status.remainingSec / 60)}:{String(status.remainingSec % 60).padStart(2, "0")}
        </span>
      )}
    </span>
  );
}

/**
 * デスクトップ版のつなぎ方:部屋の主は「対戦を受け付ける」を入れて自分のアドレスを相手に伝え、
 * 入る側はそのアドレスで部屋の主のゲームへつなぐ(その先は、部屋を作る・合言葉で入るのいつもの流れ)
 */
function DesktopConnect() {
  const [status, setStatus] = useState<(HostingStatus & { remote?: boolean }) | null>(null);
  const [address, setAddress] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    desktop?.hostingStatus().then(setStatus).catch(() => setStatus(null));
  }, []);
  if (!desktop || !status) return null;
  if (status.remote)
    return (
      <div className="card desktop-connect" data-testid="desktop-remote">
        <h3>ほかの PC の部屋につないでいます({location.host})</h3>
        <p className="muted">部屋の主の PC のゲームを使っています。部屋を作る・合言葉で入るで対戦を始めてください。</p>
        <button onClick={() => desktop?.goHome()}>自分の PC に戻る</button>
      </div>
    );
  const toggle = async () => {
    setBusy(true);
    setError(null);
    try {
      setStatus({ ...status, ...(await desktop!.setHosting(!status.hosting)) });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const connect = async () => {
    setBusy(true);
    setError(null);
    const r = await desktop!.connect(address);
    setBusy(false);
    if (!r.ok) setError(r.error ?? "つながりませんでした");
  };
  return (
    <div className="online desktop-connect" data-testid="desktop-connect">
      <div className="card">
        <h3>部屋の主になる</h3>
        <label className="row">
          <input type="checkbox" checked={status.hosting} disabled={busy} onChange={toggle} data-testid="desktop-hosting" />
          対戦を受け付ける
        </label>
        {status.hosting ? (
          <>
            <p>相手に伝えるアドレス:</p>
            <ul data-testid="desktop-addresses">
              {status.addresses.map((a) => (
                <li key={a}>
                  <b>{a}</b>
                  {status.port !== 47320 ? `:${status.port}` : ""}
                  <span className="muted">{a.startsWith("100.") ? "(Tailscale)" : a.startsWith("192.168.") || a.startsWith("10.") ? "(同じ Wi-Fi・LAN)" : ""}</span>
                </li>
              ))}
            </ul>
            <p className="muted">伝えたら、下の「部屋を作る」で部屋を作り、合言葉も伝えてください。初めて受け付けるとき、Windows のファイアウォールの確認が出たら「アクセスを許可する」を押します。</p>
          </>
        ) : (
          <p className="muted">入れると、同じ Wi-Fi か Tailscale でつながった相手が、あなたの PC のゲームに入れるようになります。</p>
        )}
      </div>
      <div className="card">
        <h3>ほかの PC の部屋に入る</h3>
        <label className="field">
          部屋の主のアドレス
          <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="例:192.168.1.23 / 100.64.0.5" data-testid="desktop-address" />
        </label>
        <button className="primary" disabled={busy || !address.trim()} onClick={connect} data-testid="desktop-join">
          つなぐ
        </button>
        <p className="muted">つないだら、部屋の主から聞いた合言葉で「合言葉で入る」を押してください。</p>
      </div>
      {error && <p className="note">{error}</p>}
    </div>
  );
}

