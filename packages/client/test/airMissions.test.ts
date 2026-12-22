import { describe, expect, it } from "vitest";
import type { OwnUnitView } from "@brigade/sim-core";
import type { ScenarioInfo } from "@brigade/protocol";
import { airMissionDraft, airOrderAt, deckBlockedReason, missionsFor, sectorPoints } from "../src/FleetList.js";
import type { SideView } from "@brigade/sim-core";
import { setFleet } from "../src/game.js";

const info = {
  fleet: {
    airToes: { vf: { role: "fighter", radiusM: 300000, aircraft: 18 }, vt: { role: "strike", radiusM: 300000, aircraft: 18, ordnance: "torpedo" }, vs: { role: "scout", radiusM: 300000, aircraft: 6 } },
    airMissions: [
      { id: "torpedo", name: "雷撃", kind: "strike", roles: ["strike"], loadout: "torpedo", altitude: "low" },
      { id: "patrol", name: "区域の哨戒", kind: "patrol", roles: ["fighter", "scout"], rotate: 0.34 },
      { id: "cap", name: "上空直衛", kind: "cap", roles: ["fighter", "scout"], rotate: 0.34 },
      { id: "sector", name: "扇の索敵", kind: "search" },
    ],
    searchMaxLines: 6,
  },
} as unknown as ScenarioInfo;
const unit = (id: string, toe: string) => ({ id, toe, strength: 1 }) as unknown as OwnUnitView;

describe("航空隊の任務プリセットの画面(docs/air-missions.md)", () => {
  it("役割の合う任務だけを出す(索敵機に攻撃・哨戒は出さない)", () => {
    expect(missionsFor(unit("t", "vt"), info).map((m) => m.id)).toEqual(["torpedo", "sector"]);
    expect(missionsFor(unit("f", "vf"), info).map((m) => m.id)).toEqual(["patrol", "cap", "sector"]);
    expect(missionsFor(unit("s", "vs"), info).map((m) => m.id)).toEqual(["sector"]);
  });

  it("選んだ任務で、地図を押した所から命令を作る", () => {
    const f = unit("f", "vf");
    airMissionDraft.set("f", { mission: "patrol", radiusM: 30000 });
    expect(airOrderAt(f, undefined, { x: 1, y: 2 }, info, undefined)).toEqual({ kind: "patrol", area: { x: 1, y: 2 }, radiusM: 30000, mission: "patrol" });
    // 哨戒の任務で敵を押せば、任務なしの攻撃
    expect(airOrderAt(f, "c1", { x: 1, y: 2 }, info, 6)).toEqual({ kind: "strike", target: "c1", aircraft: 6 });
    const t = unit("t", "vt");
    airMissionDraft.set("t", { mission: "torpedo", altitude: "low" });
    expect(airOrderAt(t, "c1", { x: 0, y: 0 }, info, undefined)).toEqual({ kind: "strike", target: "c1", mission: "torpedo", altitude: "low" });
    airMissionDraft.set("t", { mission: "sector", arcDeg: 90, lines: 3 });
    expect(airOrderAt(t, undefined, { x: 5, y: 5 }, info, undefined)).toEqual({ kind: "search", point: { x: 5, y: 5 }, sector: { arcDeg: 90, lines: 3 }, mission: "sector" });
    airMissionDraft.clear();
  });

  it("「詳しく」の進入の向き・協同攻撃・直衛に残す割合・追う距離を命令に添える(AIR2)", () => {
    const t = unit("t", "vt");
    airMissionDraft.set("t", { mission: "torpedo", approach: "direct", sync: true });
    expect(airOrderAt(t, "c1", { x: 0, y: 0 }, info, undefined)).toEqual({ kind: "strike", target: "c1", mission: "torpedo", approach: "direct", sync: true });
    const f = unit("f", "vf");
    airMissionDraft.set("f", { capShare: 0.25 });
    expect(airOrderAt(f, "c1", { x: 0, y: 0 }, info, undefined)).toEqual({ kind: "strike", target: "c1", capShare: 0.25 });
    airMissionDraft.set("f", { mission: "patrol", pursuitM: 40000 });
    expect(airOrderAt(f, undefined, { x: 1, y: 2 }, info, undefined)).toEqual({ kind: "patrol", area: { x: 1, y: 2 }, radiusM: 20000, mission: "patrol", pursuitM: 40000 });
    airMissionDraft.clear();
  });

  it("扇の索敵の線は向きの両側へ等しく開く", () => {
    const pts = sectorPoints({ x: 0, y: 0 }, { x: 100, y: 0 }, 90, 3);
    expect(pts[1]!.x).toBeCloseTo(100, 6);
    expect(pts[1]!.y).toBeCloseTo(0, 6);
    expect(pts[0]!.y).toBeCloseTo(-pts[2]!.y, 6);
  });

  it("機の装備のいる任務は、その装備の隊にだけ出す(AIR3)", () => {
    const info3 = {
      fleet: {
        airToes: {
          vb: { role: "strike", radiusM: 300000, ordnance: "bomb" },
          vm: { role: "strike", radiusM: 300000, missiles: true },
          ww: { role: "strike", radiusM: 300000, antiRadiation: true },
          ej: { role: "scout", radiusM: 300000, jammer: true },
          kt: { role: "scout", radiusM: 300000, tanker: true },
          nf: { role: "fighter", radiusM: 300000, night: true },
        },
        airMissions: [
          { id: "skip", name: "反跳爆撃", kind: "strike", roles: ["strike"], loadout: "bomb", skip: true },
          { id: "missile", name: "誘導弾攻撃", kind: "strike", roles: ["strike"], missile: true },
          { id: "armedRecon", name: "武装偵察", kind: "patrol", roles: ["strike", "fighter"], armedRecon: true },
          { id: "sead", name: "SEAD", kind: "patrol", roles: ["strike", "fighter"], sead: true },
          { id: "jam", name: "電子妨害", kind: "patrol", jam: true },
          { id: "tanker", name: "空中給油", kind: "patrol", tanker: true },
          { id: "nightFighter", name: "夜間戦闘", kind: "cap", roles: ["fighter"], night: true },
        ],
      },
    } as unknown as ScenarioInfo;
    const ids = (toe: string) => missionsFor(unit(toe, toe), info3).map((m) => m.id);
    expect(ids("vb")).toEqual(["skip", "armedRecon"]);
    expect(ids("vm")).toEqual(["missile", "armedRecon"]);
    expect(ids("ww")).toEqual(["armedRecon", "sead"]);
    expect(ids("ej")).toEqual(["jam"]);
    expect(ids("kt")).toEqual(["tanker"]);
    expect(ids("nf")).toEqual(["armedRecon", "nightFighter"]);
  });

  it("炎上・飛行甲板の穴・大破の母艦の隊は、発艦できない理由を出す", () => {
    const inf = { ...info, fleet: { ...info.fleet!, deckLimits: { maxFire: 0.35, flightDeckOpsMax: 0.1, minStrength: 0.3 } } } as unknown as ScenarioInfo;
    setFleet({ ...inf.fleet!, shipToes: { "cv-x": {} } } as never);
    const g = { id: "g", toe: "vt", strength: 1, air: { baseId: "cv", status: "ready" } } as unknown as OwnUnitView;
    const view = (hull: object, strength = 0.9) => ({ own: [{ id: "cv", toe: "cv-x", strength, ship: {}, hull }] }) as unknown as SideView;
    expect(deckBlockedReason(g, view({ fire: 0.1, flightDeck: 0 }), inf)).toBeUndefined();
    expect(deckBlockedReason(g, view({ fire: 0.5, flightDeck: 0 }), inf)).toContain("炎上中");
    expect(deckBlockedReason(g, view({ fire: 0, flightDeck: 0.3 }), inf)).toContain("飛行甲板");
    expect(deckBlockedReason(g, view({ fire: 0 }, 0.2), inf)).toContain("大破");
  });
});
