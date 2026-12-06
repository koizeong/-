import type { Tutorial } from "@brigade/protocol";
import { useEffect } from "react";
import { tutorialDone, type Game } from "./game.js";

/** 段が指す画面の部品(data-testid)を光らせる。部品は後から現れることがある(部隊を選ぶと出る欄など)ので、少しおきに探し直す */
function useHighlight(highlight: string | undefined) {
  useEffect(() => {
    if (!highlight) return;
    let el: Element | null = null;
    const mark = () => {
      const next = document.querySelector(`[data-testid="${CSS.escape(highlight)}"]`);
      if (next === el) return;
      el?.classList.remove("tut-highlight");
      el = next;
      el?.classList.add("tut-highlight");
      // 横の欄の下の方にある部品は、見える所までスクロールする(地図は動かさない)
      if (el && highlight !== "map" && highlight !== "campaign-map") el.scrollIntoView({ block: "nearest", behavior: "smooth" });
    };
    mark();
    const timer = setInterval(mark, 300);
    return () => {
      clearInterval(timer);
      el?.classList.remove("tut-highlight");
    };
  }, [highlight]);
}

/**
 * 手引きの札。段の説明と、進む条件(満たすと自動で次へ)。条件のない段は「次へ」で進む。
 * 戦闘(地図の上)と戦役地図(`CampaignCoach`)で共通
 */
export function CoachCard({ def, step, waiting, onStep, onClose, className }: { def: Tutorial; step: number; waiting: boolean; onStep: (delta: number) => void; onClose: () => void; className?: string }) {
  const s = def.steps[step];
  useHighlight(s?.highlight);
  if (!s) return null;
  const last = step === def.steps.length - 1;
  return (
    <div className={`tutorial${className ? ` ${className}` : ""}`} data-testid="tutorial">
      <div className="tut-head">
        <span className="muted">
          手引き {step + 1} / {def.steps.length}
        </span>
        <button className="tut-close" onClick={onClose} title="手引きを閉じる(遊びは続く)" aria-label="手引きを閉じる">
          ×
        </button>
      </div>
      <h4>{s.title}</h4>
      {s.text.split("\n").map((line, i) => (
        <p key={i}>{line}</p>
      ))}
      <div className="row">
        <button onClick={() => onStep(-1)} disabled={step === 0}>
          戻る
        </button>
        {waiting ? (
          <span className="muted tut-wait">操作すると次へ進みます</span>
        ) : last ? (
          <button className="primary" onClick={onClose} data-testid="tutorial-finish">
            終わる
          </button>
        ) : (
          <button className="primary" onClick={() => onStep(1)} data-testid="tutorial-next">
            次へ
          </button>
        )}
        {waiting && (
          <button className="tut-skip" onClick={() => onStep(1)} title="この段を飛ばす">
            飛ばす
          </button>
        )}
      </div>
    </div>
  );
}

/** 戦闘の手引きの札(地図の上に出す) */
export function TutorialCoach({ game }: { game: Game }) {
  const t = game.s.tutorial;
  const step = t?.def.steps[t.step];
  if (!t || !step) return null;
  const waiting = !!step.until && !tutorialDone(step.until, game.s);
  return <CoachCard def={t.def} step={t.step} waiting={waiting} onStep={game.tutorialStep} onClose={game.closeTutorial} />;
}
