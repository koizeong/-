/**
 * 前段の航空戦(BVR4。docs/research/bvr.md の4.3)。陸の作戦のシナリオの airPrelude の航空戦を、AI 同士で解くか
 * 遊んだ記録を再生して決着させ、その結果で陸の作戦の航空司令部の飛行隊の機数を変えて読み込み直す。
 * どちらも決まった種・記録から同じ結果になるので、続きからでも作り直せる(記録には始め方の airPrelude を残す)
 */
import { airPreludeSides, applyAirPrelude, buildScenario, type LoadedScenario, type PackSet, type ParseResult } from "@brigade/sim-core";
import type { AirPreludeStart } from "@brigade/protocol";
import { runMatch } from "@brigade/ai";
import { Match } from "./match.js";

/** 解いた航空戦の結果をシナリオに掛けたものを返す。find は ID からシナリオを引く */
export function withAirPrelude(land: LoadedScenario, packs: PackSet, start: AirPreludeStart, find: (id: string) => LoadedScenario | undefined): ParseResult<LoadedScenario> {
  const pre = land.def.airPrelude;
  if (!pre) return { ok: false, errors: ["この作戦には前段の航空戦がありません"] };
  const air = find(pre.scenario);
  if (!air) return { ok: false, errors: [`前段の航空戦 "${pre.scenario}" が見つかりません`] };
  let first;
  let final;
  let result;
  if (start.mode === "auto") {
    first = air.start(start.seed);
    const out = runMatch(first, air.ctx, {}, start.seed);
    final = out.final;
    result = out.result;
  } else {
    if (start.record.scenarioId !== air.def.id) return { ok: false, errors: ["前段の記録が、この作戦の前段の航空戦のものではありません"] };
    first = air.start(start.record.seed);
    const { match, last } = Match.resume(air, start.record);
    const st = match.fullState();
    if (match.over && last?.result) {
      final = st;
      result = last.result;
    } else {
      // 最後まで戦っていなければ、残りを AI 同士で解く
      const out = runMatch(st, air.ctx, {}, start.record.seed);
      final = out.final;
      result = out.result;
    }
  }
  const sides = airPreludeSides(first, final, air.ctx);
  const toes = land.ctx.toes.toes;
  const def = applyAirPrelude(land.def, sides, pre.sides, (id) => {
    const a = toes[id]?.air;
    return a ? { role: a.role, low: a.altitude === "low" } : undefined;
  });
  return buildScenario(
    { ...def, airPreludeOutcome: { mode: start.mode, winner: result.winner, level: result.level, sides } },
    packs,
  );
}
