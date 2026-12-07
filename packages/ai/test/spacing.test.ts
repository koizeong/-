import { bandOverlap, createUnit, newGameState, viewForSide, type NewUnit, type UnitOrder } from "@brigade/sim-core";
import { describe, expect, it } from "vitest";
import { frontCtx as ctx, inf } from "../../sim-core/test/helpers.js";
import { spreadDestinations } from "../src/spacing.js";

const C = ctx.rules.combat.crowding!;
const reg = (id: string, x: number, y: number, extra: Partial<NewUnit> = {}) => inf(id, x, y, { formation: "deployed", facing: 0, ...extra });
const view = (...units: NewUnit[]) => viewForSide(newGameState(units.map(createUnit), 1), "us");
const band = (p: { x: number; y: number }) => ({ pos: p, facing: 0, width: ctx.toes.toes["infantry_regiment"]!.frontageM });

describe("AI の密集よけ(spacing.ts)", () => {
  it("味方のいる所へ向かう命令は、行き先を帯の横へずらす", () => {
    const v = view(reg("a", 5000, 5000), reg("b", 5000, 2000));
    const orders: UnitOrder[] = [{ unitId: "b", waypoints: [{ x: 5000, y: 5000 }], facingOnArrival: 0 }];
    const out = spreadDestinations(orders, v, ctx);
    const to = out.find((o) => o.unitId === "b")!.waypoints!.at(-1)!;
    expect(to.x).not.toBe(5000);
    expect(bandOverlap(band(to), band({ x: 5000, y: 5000 }), C.depthM)).toBeLessThan(C.overlapThreshold);
  });

  it("前衛を抜けて先へ行く命令(行き先が重ならない)はそのまま", () => {
    const v = view(reg("a", 5000, 5000), reg("b", 5000, 3000));
    const orders: UnitOrder[] = [{ unitId: "b", waypoints: [{ x: 5000, y: 7000 }], facingOnArrival: 0 }];
    expect(spreadDestinations(orders, v, ctx)).toEqual(orders);
  });

  it("重なって居座っている部隊には、並行移動の距離の横ずれを足す(指揮ポイントが足りなければ足さない)", () => {
    const v = view(reg("a", 5000, 5000), reg("b", 5000, 5000));
    const out = spreadDestinations([], v, ctx);
    expect(out).toHaveLength(1);
    const o = out[0]!;
    expect(o.facingOnArrival).toBe(0);
    const d = Math.hypot(o.waypoints![0]!.x - 5000, o.waypoints![0]!.y - 5000);
    expect(d).toBeGreaterThan(0);
    expect(d).toBeLessThanOrEqual(ctx.rules.frontage.shiftMaxM!);
    expect(spreadDestinations([], v, ctx, 0)).toHaveLength(0);
  });
});
