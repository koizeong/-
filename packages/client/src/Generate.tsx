import type { ScenarioDetail, ScenarioSummary } from "@brigade/protocol";
import { TuningNote, withTuning } from "./Tuning";
import { useEffect, useState } from "react";
import { Briefing } from "./Briefing.js";
import type { Game } from "./game.js";
import { MapThumb } from "./MapThumb.js";
import { SIDE_COLORS } from "./MapView.js";
import { tierText } from "./victory.js";
import { OnlineSection } from "./Online.js";

type Option = { id: string; name: string; description?: string };
type Region = Option & { biome: string; era: string };
type Options = { missions: Option[]; eras: (Option & { tuning?: string })[]; sizes: (Option & { widthM: number; heightM: number })[]; biomes: Option[]; regions?: Region[] };
/** 作り方:地域を選ぶ(地形と編成は地域で決まる)・おまかせ(すべてでたらめ)・細かく決める */
type Mode = "region" | "random" | "manual";
const MODES: { id: Mode; name: string; note: string }[] = [
  { id: "region", name: "地域を選ぶ", note: "地域を選ぶと、地形と編成はその地域のものに決まります。任務と大きさを選んでください" },
  { id: "random", name: "おまかせ", note: "地域・任務・大きさ・シードをでたらめに選びます(特大の2日の戦いは選びません)" },
  { id: "manual", name: "細かく決める", note: "任務・地形・大きさ・編成・シードをすべて選びます" },
];
const pick = <T,>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;

const randomSeed = () => Math.floor(Math.random() * 1_000_000);

/**
 * 戦場を作る(自動生成):任務・地形の傾向・地図の大きさ・編成・シードを選んで戦場を作り、陣営を選んで作戦命令へ進む。
 * 作った戦場は ID(gen:…)で表され、サーバーが同じ ID から同じ戦場を作り直す(続きから・オンライン対戦もそのまま使える)
 */
export function Generate({ game }: { game: Game }) {
  const [opts, setOpts] = useState<Options | null>(null);
  const [mission, setMission] = useState("encounter");
  const [biome, setBiome] = useState("western-farmland");
  const [size, setSize] = useState("m");
  const [era, setEra] = useState("generic");
  const [seed, setSeed] = useState(randomSeed);
  const [summary, setSummary] = useState<ScenarioSummary | null>(null);
  const [sideId, setSideId] = useState("");
  const [detail, setDetail] = useState<ScenarioDetail | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>("region");
  const [regionId, setRegionId] = useState("");
  const [online, setOnline] = useState(false);
  const id = `gen:${mission}:${biome}:${size}:${era}:${seed}`;
  const regions = opts?.regions ?? [];
  const region = regions.find((r) => r.id === regionId);
  const chooseRegion = (r: Region | undefined) => {
    if (!r) return;
    setRegionId(r.id);
    setBiome(r.biome);
    setEra(r.era);
  };
  const randomize = () => {
    if (!opts) return;
    if (regions.length) chooseRegion(pick(regions));
    else {
      setBiome(pick(opts.biomes).id);
      setEra(pick(opts.eras).id);
    }
    setMission(pick(opts.missions).id);
    setSize(pick(opts.sizes.filter((z) => z.id !== "xl")).id);
    setSeed(randomSeed());
  };

  useEffect(() => {
    fetch("/api/generate/options")
      .then((r) => r.json() as Promise<Options>)
      .then((o) => {
        setOpts(o);
        // はじめは地域を選ぶやり方で、最初の地域
        const r0 = o.regions?.[0];
        if (r0) {
          setRegionId(r0.id);
          setBiome(r0.biome);
          setEra(r0.era);
        } else setMode("manual");
      })
      .catch(() => setError("サーバーにつながりません"));
  }, []);

  useEffect(() => {
    let live = true;
    setSummary(null);
    fetch(`/api/generate/summary?id=${encodeURIComponent(id)}`)
      .then((r) => r.json() as Promise<ScenarioSummary & { error?: string }>)
      .then((s) => {
        if (!live) return;
        if (s.error) setError(s.error);
        else {
          setError(null);
          setSummary(s);
        }
      })
      .catch(() => live && setError("戦場を作れませんでした"));
    return () => {
      live = false;
    };
  }, [id]);

  const side = summary?.sides.find((x) => x.id === sideId) ?? summary?.sides[0];
  useEffect(() => {
    if (!summary || !side) return;
    let live = true;
    setDetail(null);
    fetch(`/api/scenario?${new URLSearchParams({ id: summary.id, side: side.id }).toString()}`)
      .then((r) => r.json() as Promise<ScenarioDetail>)
      .then((d) => live && "map" in d && setDetail(d))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [summary?.id, side?.id]);

  if (online && summary)
    return (
      <div className="generate">
        <p>
          <button onClick={() => setOnline(false)} data-testid="gen-online-back">
            ← 戦場を作るへ戻る
          </button>{" "}
          <b>{summary.name}</b> <span className="muted">(シード {seed})</span>
        </p>
        <OnlineSection game={game} scenarios={[summary]} seed="" />
      </div>
    );
  if (chosen && summary) return <Briefing game={game} scenario={summary} side={chosen} preset="" seed="" onBack={() => setChosen(null)} />;
  const sel = (label: string, value: string, set: (v: string) => void, list: Option[] | undefined, testid: string) => (
    <label>
      {label}{" "}
      <select value={value} onChange={(e) => set(e.target.value)} data-testid={testid}>
        {(list ?? []).map((o) => (
          <option key={o.id} value={o.id}>
            {o.name}
          </option>
        ))}
      </select>
    </label>
  );
  const sideIndex = summary && side ? summary.sides.findIndex((x) => x.id === side.id) : 0;

  return (
    <div className="generate">
      <div className="gen-modes" role="tablist">
        {MODES.filter((m) => m.id === "manual" || regions.length).map((m) => (
          <button
            key={m.id}
            role="tab"
            aria-selected={mode === m.id}
            className={mode === m.id ? "chosen" : ""}
            data-testid={`gen-mode-${m.id}`}
            onClick={() => {
              setMode(m.id);
              if (m.id === "region") chooseRegion(region ?? regions[0]);
              if (m.id === "random") randomize();
            }}
          >
            {m.name}
          </button>
        ))}
        <span className="muted">{MODES.find((m) => m.id === mode)?.note}</span>
      </div>
      <div className="gen-controls">
        {mode === "region" &&
          sel(
            "地域",
            regionId,
            (v) => chooseRegion(regions.find((r) => r.id === v)),
            regions,
            "gen-region",
          )}
        {mode === "random" && (
          <>
            <button className="primary" onClick={randomize} data-testid="gen-random">
              おまかせで作り直す
            </button>
            <span>
              {region ? `${region.name}・` : ""}
              {opts?.missions.find((m) => m.id === mission)?.name}・{opts?.sizes.find((z) => z.id === size)?.name}
            </span>
          </>
        )}
        {mode !== "random" && sel("任務", mission, setMission, opts?.missions, "gen-mission")}
        {mode === "manual" && sel("地形", biome, setBiome, opts?.biomes, "gen-biome")}
        {mode !== "random" && sel("大きさ", size, setSize, opts?.sizes.map((z) => ({ ...z, name: `${z.name}(${z.widthM / 1000}×${z.heightM / 1000}km)` })), "gen-size")}
        {mode === "manual" && sel("編成", era, setEra, opts?.eras.map((e) => ({ ...e, name: withTuning(e.name, e.tuning) })), "gen-era")}
        {mode !== "random" && (
          <>
            <label>
              シード <input value={seed} onChange={(e) => setSeed(Number(e.target.value.replace(/[^0-9]/g, "")) || 0)} inputMode="numeric" style={{ width: 90 }} data-testid="gen-seed" />
            </label>
            <button onClick={() => setSeed(randomSeed())} data-testid="gen-reroll">
              作り直す
            </button>
          </>
        )}
      </div>
      <p className="muted">
        {mode === "region" && region?.description ? `${region.description}。` : ""}
        {opts?.missions.find((m) => m.id === mission)?.description}
      </p>
      {error && <p className="error">{error}</p>}
      {summary && side && (
        <article className="dossier">
          <div className="dossier-grid">
          <div className="dossier-visual">
          <div className="thumb-wrap">{detail ? <MapThumb detail={detail} color={SIDE_COLORS[sideIndex] ?? "#333"} height={380} /> : <div className="thumb-placeholder">地図を広げています…</div>}</div>
          </div>
          <div className="dossier-text">
          <h2>{summary.name}</h2>
          <p className="muted">{summary.maxTurns}ターン</p>
          <TuningNote note={summary.tuning} testId="gen-tuning-note" />
          {summary.description && <p className="brief">{summary.description}</p>}
          <p>
            <button onClick={() => setOnline(true)} data-testid="gen-online">
              この戦場でオンライン対戦の部屋を作る
            </button>
          </p>
          <h3>陣営</h3>
          <table className="victory sides">
            <tbody>
              {summary.sides.map((x, i) => {
                const v = summary.victory[x.id];
                return (
                  <tr key={x.id} className={x.id === side.id ? "chosen" : ""} onClick={() => setSideId(x.id)}>
                    <th>
                      <span className="swatch" style={{ background: SIDE_COLORS[i] }} /> {x.name}
                      <small className="muted">({x.units}部隊)</small>
                    </th>
                    <td>
                      {v && (
                        <>
                          <div>決定的勝利:{tierText(v, v.decisive, summary.objectives)}</div>
                          <div>限定的勝利:{tierText(v, v.limited, summary.objectives)}</div>
                          {v.secretPool && <div className="muted">秘密の副目標を {v.secretPool.count} 個引く</div>}
                        </>
                      )}
                    </td>
                    <td className="actions">
                      <button
                        className="primary"
                        data-testid={`gen-play-${x.id}`}
                        onClick={(e) => {
                          e.stopPropagation();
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
          </div>
          </div>
        </article>
      )}
    </div>
  );
}
