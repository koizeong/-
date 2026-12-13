import { describe, expect, it } from "vitest";
import { moveSpeedMps, type SimContext } from "../src/index.js";
import { inf, state, unitOf, wideCtx } from "./helpers.js";

/** 潰走している部隊の、平地を行く速さ(m/秒) */
function routedSpeed(branch: string, ctx: SimContext = wideCtx, routed = true): number {
  const s = state(inf("u", 3000, 5000, { branch, formation: "column", facing: 90 }));
  const u = unitOf(s, "u");
  u.routed = routed;
  return moveSpeedMps(u, { x: 6000, y: 5000 }, ctx);
}

describe("潰走の速さ", () => {
  it("潰走した機甲・偵察・砲兵は歩兵と同じ速さで逃げる(兵科に関わらず一定)", () => {
    const foot = routedSpeed("infantry");
    for (const b of ["armor", "recon", "artillery"]) expect(routedSpeed(b)).toBeCloseTo(foot, 6);
  });

  it("潰走していない機甲は歩兵より速い(一定にするのは潰走中だけ)", () => {
    expect(routedSpeed("armor", wideCtx, false)).toBeGreaterThan(routedSpeed("infantry", wideCtx, false) * 2);
  });

  it("routedSpeedMpm を省いたルールパックでは前のまま兵科の速さの倍率", () => {
    const { routedSpeedMpm: _drop, ...morale } = wideCtx.rules.morale;
    const old: SimContext = { ...wideCtx, rules: { ...wideCtx.rules, morale } };
    expect(routedSpeed("armor", old)).toBeGreaterThan(routedSpeed("infantry", old) * 2);
  });
});
