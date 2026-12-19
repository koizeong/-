/**
 * 支援ポイントの支給量の計算(重いので普段は飛ばす)。史実の作戦の陣営ごとに、昼の1ターンに支援を出し切ったときの回数
 * (supportActionsPerTurn)と、その3分の1の支給を出す。tools/scenarios/support_points.py の表はこれで作る。
 *
 *   SUPPORT_CALC=1 npx vitest run packages/sim-core/test/support-points-calc.test.ts
 */
import { readdirSync } from "node:fs";
import { it } from "vitest";
import { buildScenario, supportActionsPerTurn, supportIncome } from "../src/index.js";
import { loadPacks, loadScenarioJson } from "./helpers.js";

it.skipIf(!process.env.SUPPORT_CALC)("支援ポイントの支給量", () => {
  const packs = loadPacks();
  const ids = readdirSync(new URL("../../../data/scenarios/", import.meta.url))
    .filter((f) => f.endsWith(".json"))
    .map((f) => f.slice(0, -5));
  const rows = ["id\tside\trules\told\tactions\tincome\tart\tairborne"];
  for (const id of ids) {
    const raw = loadScenarioJson(id) as { rules?: { commandPoints?: Record<string, number> }; packs?: { rules?: string } };
    if (!raw.rules?.commandPoints) continue;
    const r = buildScenario(raw, packs);
    if (!r.ok) continue;
    const { ctx, units: placed } = r.value;
    const sc = ctx.scenario;
    const units = [...placed.map((u) => ({ side: u.side, toe: u.toe })), ...sc.reinforcements.map((u) => ({ side: u.side, toe: u.toe }))];
    for (const side of Object.keys(raw.rules.commandPoints)) {
      const a = supportActionsPerTurn(side, { units, airForces: sc.airForces, air: sc.air, naval: sc.naval, night: sc.night }, ctx);
      const art = supportActionsPerTurn(side, { units }, ctx);
      const airborne = sc.airborne.filter((u) => u.side === side).length;
      rows.push([id, side, raw.packs?.rules, raw.rules.commandPoints[side], a.toFixed(2), supportIncome(a), art, airborne].join("\t"));
    }
  }
  console.log(rows.join("\n"));
});
