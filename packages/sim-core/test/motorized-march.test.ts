import { describe, expect, it } from "vitest";
import { createUnit, previewMove } from "../src/index.js";
import { inf, wideCtx, withoutFatigue } from "./helpers.js";

const flat = withoutFatigue(wideCtx);

/** 自動車化・機械化の歩兵(編制表の marchAs)は、縦隊なら乗車して機甲と同じ速さで動き、展開すれば下車した歩兵の足になる */
describe("自動車化歩兵の縦隊の速さ", () => {
  const order = { waypoints: [{ x: 9000, y: 2000 }] };
  const along = (toe: string, branch: string, moveMode: "march" | "combat") =>
    previewMove(createUnit(inf("a", 1000, 2000, { branch, toe, formation: moveMode === "march" ? "column" : "deployed", moveMode })), { ...order, moveMode }, 1, flat).turnEnds[0]!.alongM;

  it("縦隊の装甲擲弾兵連隊は、機甲と同じだけ進み、徒歩の歩兵連隊よりずっと先へ行く", () => {
    const motor = along("panzergrenadier_regiment", "infantry", "march");
    const armor = along("armor_combat_command", "armor", "march");
    const foot = along("infantry_regiment", "infantry", "march");
    expect(motor).toBeCloseTo(armor, 0);
    expect(motor).toBeGreaterThan(foot * 2);
  });

  it("展開したまま動く(戦闘移動)ときは、徒歩の歩兵連隊と同じ足", () => {
    expect(along("panzergrenadier_regiment", "infantry", "combat")).toBeCloseTo(along("infantry_regiment", "infantry", "combat"), 0);
  });
});
