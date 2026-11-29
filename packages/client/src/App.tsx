import { useEffect } from "react";
import { isAir, isShip, useGame } from "./game.js";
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

export function App() {
  const game = useGame();
  const { s } = game;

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
      {s.resumed && !s.resumed.sameData && (
        <div className="note banner">
          保存したときからゲームのデータ(ルール・編成・作戦)が変わっています。続きから再開しましたが、保存したときと展開が違うことがあります。
        </div>
      )}
      <main>
        <MapView game={game} />
        <TutorialCoach game={game} />
        <aside>
          <OperationPhoto scenarioId={s.info.id} startDate={s.info.startDate} naval={!!s.info.fleet} />
          <VictoryPanel game={game} />
          {game.s.info?.fleet && game.s.view?.own.some((u) => isShip(u) || isAir(u)) ? <FleetUnitList game={game} /> : <UnitList game={game} />}
          <UnitPanel game={game} />
          <BattleReport game={game} />
          <AirOpsPanel game={game} />
          <HqPanel game={game} />
          <EventLog game={game} />
        </aside>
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
