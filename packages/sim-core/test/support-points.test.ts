import { describe, expect, it } from "vitest";
import { resolveTurn, supportAvailable, supportCost, type HqCommand, type SimContext } from "../src/index.js";
import { ger, inf, state, unitOf, wideCtx } from "./helpers.js";

// 支援ポイント(ユーザー判断 2026-12):命令は使わず、支援だけが使う。使わなかった分は上限なく持ち越す
const ctx: SimContext = { ...wideCtx, scenario: { ...wideCtx.scenario, commandPoints: { us: 1 } } };
const fire = (unitId: string): HqCommand => ({ side: "us", type: "fireMission", unitId, target: { x: 6000, y: 6000 } });
const arty = (id: string, x: number) => inf(id, x, 1000, { branch: "artillery", formation: "deployed" });

describe("支援ポイント", () => {
  it("部隊への命令はポイントを使わない", () => {
    const r = resolveTurn(
      state(inf("a", 1000, 1000), inf("b", 2000, 1000), inf("c", 3000, 1000)),
      [
        { unitId: "a", waypoints: [{ x: 1000, y: 2000 }] },
        { unitId: "b", waypoints: [{ x: 2000, y: 2000 }] },
        { unitId: "c", waypoints: [{ x: 3000, y: 2000 }] },
      ],
      ctx,
    );
    expect(r.rejectedOrders).toEqual([]);
    expect(unitOf(r.state, "c").pos).not.toEqual({ x: 3000, y: 1000 });
    expect(r.state.supportPoints).toEqual({ us: 1 });
  });

  it("砲撃は1つずつ使い、足りなければ後ろから弾く。斥候は使わない", () => {
    const patrol: HqCommand = { side: "us", type: "patrol", unitId: "a", target: { x: 1500, y: 3000 } };
    const r = resolveTurn(state(arty("p", 1000), arty("q", 2000), inf("a", 3000, 1000)), [], ctx, [patrol, fire("p"), fire("q")]);
    expect(r.rejectedHqCommands.map((x) => [x.command.type, x.reason])).toEqual([["fireMission", "支援ポイントが足りません"]]);
    expect(r.state.supportPoints).toEqual({ us: 0 });
  });

  it("使わなかった分は持ち越し、次のターンにまとめて使える", () => {
    const s0 = state(arty("p", 1000), arty("q", 2000));
    const t1 = resolveTurn(s0, [], ctx);
    const t2 = resolveTurn(t1.state, [], ctx);
    expect(t2.state.supportPoints).toEqual({ us: 2 });
    const t3 = resolveTurn(t2.state, [], ctx, [fire("p"), fire("q")]);
    expect(t3.rejectedHqCommands).toEqual([]);
    expect(t3.state.supportPoints).toEqual({ us: 1 });
  });

  it("始めの持ち点(supportPointsStart)はこのターンの分と合わせて使える。書かない陣営は無制限", () => {
    const rich: SimContext = { ...ctx, scenario: { ...ctx.scenario, supportPointsStart: { us: 4 } } };
    expect(supportAvailable(undefined, "us", rich)).toBe(5);
    expect(supportAvailable({ us: 2 }, "us", rich)).toBe(3);
    expect(supportAvailable(undefined, "de", rich)).toBeUndefined();
    const r = resolveTurn(state(arty("p", 1000), ger("g", 9000, 9000)), [{ unitId: "g", stance: "defense" }], rich, [fire("p")]);
    expect(r.rejectedHqCommands).toEqual([]);
    expect(r.rejectedOrders).toEqual([]);
    expect(r.state.supportPoints).toEqual({ us: 4 });
  });

  it("支援の種類ごとの値段:砲撃・航空・艦砲・空挺・伏撃班・橋は1、斥候・撤退・工兵は0", () => {
    const at = { x: 0, y: 0 };
    expect(supportCost(fire("p"))).toBe(1);
    expect(supportCost({ side: "us", type: "airRequest", force: "f", kind: "onCall", target: at } as HqCommand)).toBe(1);
    expect(supportCost({ side: "us", type: "ambushTeam", unitId: "a", target: at })).toBe(1);
    expect(supportCost({ side: "us", type: "demolishBridge", bridgeId: "b" } as HqCommand)).toBe(1);
    expect(supportCost({ side: "us", type: "patrol", unitId: "a", target: at })).toBe(0);
    expect(supportCost({ side: "us", type: "retreat", unitId: "a" } as HqCommand)).toBe(0);
    expect(supportCost({ side: "us", type: "breachObstacle", unitId: "a", obstacleId: "o" } as HqCommand)).toBe(0);
  });
});
