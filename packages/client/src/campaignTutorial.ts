import type { Tutorial, TutorialUntil } from "@brigade/protocol";

/**
 * 戦役の手引き(ユーザー判断 2026-12)の進み具合。戦役の記録の鍵に結びつけてタブの間だけ覚える
 * (指揮する戦闘へ出て戻っても続きから。ブラウザを閉じれば消える)
 */
export interface CampaignTutorialState {
  saveKey: string;
  def: Tutorial;
  step: number;
}

const KEY = "brigade:campaign-tutorial";

export function getCampaignTutorial(saveKey: string): CampaignTutorialState | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const t = JSON.parse(raw) as CampaignTutorialState;
    return t.saveKey === saveKey ? t : null;
  } catch {
    return null;
  }
}

export function setCampaignTutorial(t: CampaignTutorialState | null): void {
  try {
    if (t) sessionStorage.setItem(KEY, JSON.stringify(t));
    else sessionStorage.removeItem(KEY);
  } catch {
    // 何もしない(覚えられないだけ)
  }
}

/** 戦役地図の様子(手引きの条件を確かめる分だけ) */
export interface CampaignTutorialProbe {
  selected: string | null;
  drafts: Record<string, string>;
  committed: boolean;
  /** 今の段階(始めは1) */
  stage: number;
}

/** 戦役の手引きの段の「次へ進む条件」を満たしたか。戦闘の条件は満たさない */
export function campaignTutorialDone(until: TutorialUntil, p: CampaignTutorialProbe): boolean {
  switch (until.type) {
    case "campaignSelect":
      return p.selected === until.formation;
    case "campaignOrder": {
      const to = p.drafts[until.formation];
      return to !== undefined && (until.to === undefined || to === until.to);
    }
    case "campaignCommit":
      return p.committed;
    case "campaignStage":
      return p.stage >= until.atLeast;
    default:
      return false;
  }
}
