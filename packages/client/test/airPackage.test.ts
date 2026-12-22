import { describe, expect, it } from "vitest";
import type { OwnUnitView, SideView } from "@brigade/sim-core";
import type { ScenarioInfo } from "@brigade/protocol";
import { packageCandidates, packageEligible, packageLeadOf, packagePlan, packageRemote } from "../src/AirPackage.js";
import { packageOrderOf, type GameState } from "../src/game.js";

const info = {
  fleet: {
    airToes: {
      vf: { role: "fighter", radiusM: 300000, aircraft: 18, speedMpm: 4500 },
      vt: { role: "strike", radiusM: 220000, aircraft: 18, ordnance: "torpedo", speedMpm: 3500 },
      vs: { role: "scout", radiusM: 300000, aircraft: 6, speedMpm: 4000 },
      ea: { role: "strike", radiusM: 300000, aircraft: 4, jammer: true, speedMpm: 4000 },
    },
    airPackage: { joinRadiusM: 30000, maxWaypoints: 10, formUpMaxMinutes: 20, splitM: 15000 },
    launchMinutes: 10,
    turnaroundMinutes: 90,
  },
} as unknown as ScenarioInfo;
const air = (id: string, toe: string, baseId: string, status = "ready") => ({ id, toe, strength: 1, pos: { x: 0, y: 0 }, air: { baseId, status } }) as unknown as OwnUnitView;
const ship = (id: string, x: number) => ({ id, toe: "cv", strength: 1, pos: { x, y: 0 } }) as unknown as OwnUnitView;
const view = {
  time: 0,
  own: [ship("cv1", 0), ship("cv2", 20000), ship("cv3", 80000), air("t1", "vt", "cv1"), air("f1", "vf", "cv1"), air("f2", "vf", "cv2"), air("f3", "vf", "cv3"), air("s1", "vs", "cv1"), air("e1", "ea", "cv1"), air("t2", "vt", "cv1", "rearming")],
  contacts: [{ contactId: "c1", pos: { x: 200000, y: 0 } }],
} as unknown as SideView;

describe("攻撃隊の画面(PKG2。docs/air-missions.md の15)", () => {
  it("組めるのは待機中の攻撃機・戦闘機(索敵機・妨害の機・積み直し中は除く)。遠い母艦の隊は離れた基地の隊として後ろに", () => {
    expect(packageEligible(view.own.find((x) => x.id === "s1")!, info)).toBe(false);
    expect(packageEligible(view.own.find((x) => x.id === "e1")!, info)).toBe(false);
    expect(packageEligible(view.own.find((x) => x.id === "t2")!, info)).toBe(false);
    const lead = view.own.find((x) => x.id === "t1")!;
    expect(packageCandidates(lead, view, info).map((x) => x.id)).toEqual(["t1", "f1", "f2", "f3"]);
    expect(packageRemote(lead, view.own.find((x) => x.id === "f3")!, view, info)).toBe(true);
    expect(packageRemote(lead, view.own.find((x) => x.id === "f2")!, view, info)).toBe(false);
  });

  it("見込み:いちばん遅い隊の速さで、経由点をたどって目標に着く。帰れない隊を知らせる", () => {
    const d = { lead: "t1", members: [{ id: "t1" }, { id: "f1" }], route: [{ x: 0, y: 50000 }], roe: {}, target: "c1" };
    const p = packagePlan(d, view, info)!;
    expect(p.path.length).toBe(3);
    expect(p.speedMpm).toBe(3500);
    // 同じ母艦の2隊が並ぶ:発艦が済むのは 20分後
    expect(p.launchedAt).toBe(1200);
    const len = 50000 + Math.hypot(200000, 50000);
    expect(p.arriveAt).toBeCloseTo(1200 + (len / 3500) * 60, 3);
    // 雷撃の隊は行き(約256km)+帰り(200km)が行動半径の2倍(440km)を越える
    expect(p.outOfRange).toEqual(["t1"]);
    expect(packagePlan({ ...d, route: [] }, view, info)!.outOfRange).toEqual([]);
  });

  it("下書きから命令を作り、編入した隊から先頭の隊がわかる", () => {
    const d = { lead: "t1", members: [{ id: "t1" }, { id: "f1", aircraft: 8 }], route: [], roe: { fighters: "sweep" as const }, target: "c1" };
    expect(packageOrderOf(d)).toEqual({ kind: "package", target: "c1", members: [{ id: "t1" }, { id: "f1", aircraft: 8 }], roe: { fighters: "sweep" } });
    const s = { pkgDraft: null, orders: { t1: { unitId: "t1", air: packageOrderOf(d) } } } as unknown as GameState;
    expect(packageLeadOf("f1", s)).toBe("t1");
    expect(packageLeadOf("f2", s)).toBeUndefined();
  });
});
