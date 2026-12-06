import { useEffect, useRef, useState, type ReactNode } from "react";
import { isAir, isShip, useGame, type Game } from "./game.js";
import { MapView } from "./MapView.js";
import { AirOpsPanel } from "./AirOps.js";
import { EventLog, HqPanel, TopBar, UnitList, UnitPanel, VictoryPanel } from "./Panels.js";
import { FleetUnitList } from "./FleetList.js";
import { ResultScreen } from "./Result.js";
import { BattleReport } from "./Report.js";
import { Menu } from "./Menu.js";
import { Lobby } from "./Online.js";
import { TutorialCoach } from "./Tutorial.js";
import { OperationPhoto } from "./Art.js";
import { useReplaySound } from "./replaySound.js";
import { setBgmScene, type BgmScene } from "./bgm.js";
import { initialMood, updateMood, type MoodState } from "./battleMood.js";
import { estimateEnemyLoss } from "@brigade/sim-core";

export function App() {
  const game = useGame();
  const { s } = game;
  useReplaySound(game);
  // BGM の場面:メニューの場面は Menu が決める。戦闘は通常・優勢・劣勢(battleMood.ts の縛りつき)、結果の画面は戦闘詳報、待合は strategy
  const mood = useRef<{ info: unknown; st: MoodState }>({ info: null, st: initialMood() });
  if (mood.current.info !== s.info) mood.current = { info: s.info, st: initialMood() };
  if (s.info && s.view && s.phase === "planning") {
    mood.current.st = updateMood(mood.current.st, {
      turn: s.view.turn,
      ownLoss: s.view.ownLoss,
      enemyLoss: estimateEnemyLoss(s.view.contacts),
      objectives: s.view.objectives,
      mySide: s.info.mySide,
    });
  }
  const m = mood.current.st.mood;
  const battleScene: BgmScene | null =
    s.phase === "menu"
      ? null
      : s.phase === "lobby" || (s.phase === "connecting" && s.online)
        ? "strategy"
        : !s.info
          ? null
          : s.phase === "over"
            ? "report"
            : m === "winning"
              ? "winning"
              : m === "losing"
                ? "losing"
                : s.info.fleet
                  ? "naval"
                  : "battle";
  useEffect(() => {
    if (battleScene) setBgmScene(battleScene);
  }, [battleScene]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") game.setTargeting(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [game]);

  if (s.phase === "menu") return <Menu game={game} />;
  if (s.phase === "lobby" || (s.phase === "connecting" && s.online)) return <Lobby game={game} />;
  if (!s.info || !s.view) {
    return <div className="loading">{s.error ?? "サーバーに接続しています…(サーバーは pnpm dev で起動します)"}</div>;
  }
  return (
    <div className="app battle-desk">
      <TopBar game={game} />
      {s.resumed && (!s.resumed.sameData || s.resumed.diverged !== undefined || s.resumed.sameProgram === false) && (
        <div className="note banner" data-testid="resume-mismatch">
          {s.resumed.sameProgram === false
            ? `記録を作ったゲームの版(版 ${s.resumed.recordBuild?.version ?? "?"}・P${s.resumed.recordBuild?.program ?? "?"})と今の版が違います。`
            : ""}
          {!s.resumed.sameData
            ? "保存したときからゲームのデータ(ルール・編成・作戦)が変わっています。"
            : s.resumed.diverged !== undefined && s.resumed.sameProgram !== false
              ? "記録のチェックサムが合いません(ゲームのプログラムが変わったか、記録が書き換えられています)。"
              : ""}
          {s.resumed.diverged !== undefined ? `第${s.resumed.diverged}ターンの結果から、保存したときと状態が食い違っています。` : ""}
          続きから再開しましたが、保存したときと展開が違うことがあります。
        </div>
      )}
      <main>
        {/* 左の欄は戦況を読むもの(作戦の写真・勝利条件・戦況の報告・出来事)、右の欄は操作するもの(タブで 自軍の一覧 / 命令=選んだ部隊・航空司令部・司令部コマンド)。ユーザー判断 */}
        <aside className="side-left">
          <OperationPhoto scenarioId={s.info.id} startDate={s.info.startDate} naval={!!s.info.fleet} />
          <VictoryPanel game={game} />
          <BattleReport game={game} />
          <EventLog game={game} />
        </aside>
        <div className="map-col">
          <MapView game={game} />
          <TutorialCoach game={game} />
        </div>
        <SideTabs
          game={game}
          units={game.s.info?.fleet && game.s.view?.own.some((u) => isShip(u) || isAir(u)) ? <FleetUnitList game={game} /> : <UnitList game={game} />}
          orders={
            <>
              <UnitPanel game={game} />
              <AirOpsPanel game={game} />
              <HqPanel game={game} />
            </>
          }
        />
      </main>
      {s.error && (
        <div className="toast" onClick={game.dismissError}>
          {s.error}
        </div>
      )}
      <ResultScreen game={game} />
    </div>
  );
}

/**
 * 右の欄のタブ(ユーザー判断 2026-12):自軍の一覧と、命令(選んだ部隊・航空司令部・司令部コマンド)。
 * 部隊を選ぶと命令のタブへ移る。手引きが光らせる部品のあるタブは自動で開く。両方とも描いておき、見えないほうは隠すだけ
 */
function SideTabs({ game, units, orders }: { game: Game; units: ReactNode; orders: ReactNode }) {
  const { s } = game;
  const [tab, setTab] = useState<"units" | "orders">(s.selected ? "orders" : "units");
  const prevSelected = useRef(s.selected);
  useEffect(() => {
    if (s.selected && s.selected !== prevSelected.current) setTab("orders");
    prevSelected.current = s.selected;
  }, [s.selected]);
  const highlight = s.tutorial?.def.steps[s.tutorial.step]?.highlight;
  useEffect(() => {
    if (!highlight) return;
    const el = document.querySelector(`[data-testid="${CSS.escape(highlight)}"]`);
    if (el?.closest(".side-tab-units")) setTab("units");
    else if (el?.closest(".side-tab-orders")) setTab("orders");
  }, [highlight]);
  return (
    <aside className="side-right">
      <div className="side-tabs" role="tablist">
        <button role="tab" aria-selected={tab === "units"} className={tab === "units" ? "on" : ""} onClick={() => setTab("units")} data-testid="side-tab-units">
          自軍の一覧
        </button>
        <button role="tab" aria-selected={tab === "orders"} className={tab === "orders" ? "on" : ""} onClick={() => setTab("orders")} data-testid="side-tab-orders">
          命令{s.selected ? "(選択中)" : ""}
        </button>
      </div>
      <div className="side-tab-units" hidden={tab !== "units"}>
        {units}
      </div>
      <div className="side-tab-orders" hidden={tab !== "orders"}>
        {orders}
      </div>
    </aside>
  );
}
