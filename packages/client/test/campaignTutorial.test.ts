import { describe, expect, it } from "vitest";
import { campaignTutorialDone, type CampaignTutorialProbe } from "../src/campaignTutorial.js";
import { tutorialDone, type GameState } from "../src/game.js";

const base: CampaignTutorialProbe = { selected: null, drafts: {}, committed: false, stage: 1 };

describe("戦役の手引きの進む条件", () => {
  it("師団・旅団を選んだ", () => {
    expect(campaignTutorialDone({ type: "campaignSelect", formation: "a" }, base)).toBe(false);
    expect(campaignTutorialDone({ type: "campaignSelect", formation: "a" }, { ...base, selected: "a" })).toBe(true);
  });
  it("行き先:to があればその地域のときだけ", () => {
    const u = { type: "campaignOrder", formation: "a", to: "bridge" } as const;
    expect(campaignTutorialDone(u, { ...base, drafts: { a: "farm" } })).toBe(false);
    expect(campaignTutorialDone(u, { ...base, drafts: { a: "bridge" } })).toBe(true);
    expect(campaignTutorialDone({ type: "campaignOrder", formation: "a" }, { ...base, drafts: { a: "farm" } })).toBe(true);
  });
  it("確定と段階", () => {
    expect(campaignTutorialDone({ type: "campaignCommit" }, { ...base, committed: true })).toBe(true);
    expect(campaignTutorialDone({ type: "campaignStage", atLeast: 2 }, base)).toBe(false);
    expect(campaignTutorialDone({ type: "campaignStage", atLeast: 2 }, { ...base, stage: 2 })).toBe(true);
  });
  it("戦闘と戦役の条件は互いに満たさない", () => {
    expect(campaignTutorialDone({ type: "select", unitId: "a" }, { ...base, selected: "a" })).toBe(false);
    expect(tutorialDone({ type: "campaignCommit" }, { phase: "planning", selected: null, orders: {}, hq: [], seaOrders: {} } as unknown as GameState)).toBe(false);
  });
});
