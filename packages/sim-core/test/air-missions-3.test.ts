import { describe, expect, it } from "vitest";
import { buildScenario, resolveTurn, type GameState, type SeaOrder, type SimContext } from "../src/index.js";
import { applyAirOrder, canFlyNow, dropOrdnance, nightHitMultiplier, stepAirGroups, validateAirOrder } from "../src/air-groups.js";
import { Rng } from "../src/rng.js";
import { loadPacks, loadScenarioJson } from "./helpers.js";

const packs = loadPacks();

function scenario() {
  const sc = buildScenario(loadScenarioJson("test-naval"), packs);
  if (!sc.ok) throw new Error(sc.errors.join("\n"));
  return sc.value;
}
const stop: SeaOrder[] = ["w-cvg", "w-crudiv", "e-cvg", "e-crudiv"].map((q) => ({ squadron: q, speed: "stop" }));

/** 敵の重巡を西の空母の近くへ寄せ、1ターン回して見つけさせる */
function withContact(): { sc: ReturnType<typeof scenario>; s: GameState; contact: string } {
  const sc = scenario();
  let s = sc.start(1);
  const ca = s.units.find((u) => u.id === "e-ca1")!;
  ca.pos = { x: 40000, y: 50500 };
  s = resolveTurn(s, [], sc.ctx, [], stop).state;
  const contact = s.intel.w!.entries["e-ca1"]!.contactId;
  return { sc, s, contact };
}

/** 編制表の一部を夜に飛べるようにした文脈(パックは共有なので写す) */
function nightCtx(ctx: SimContext, toeId: string): SimContext {
  const toe = ctx.toes.toes[toeId]!;
  return { ...ctx, toes: { ...ctx.toes, toes: { ...ctx.toes.toes, [toeId]: { ...toe, air: { ...toe.air!, nightCapable: true } } } } };
}

describe("航空隊の任務プリセット AIR3a(docs/air-missions.md の11。ユーザー判断 2026-12)", () => {
  it("期待挙動:反跳爆撃は動く艦に急降下爆撃よりよく当たる。1943年より前のシナリオでは選べない", () => {
    const { sc, s, contact } = withContact();
    const byId = new Map(s.units.map((u) => [u.id, u]));
    const vb = byId.get("w-vb")!;
    expect(validateAirOrder(vb, { kind: "strike", target: contact, mission: "skip" }, byId, sc.ctx, s.intel)).toBeNull();
    expect(validateAirOrder(vb, { kind: "strike", target: contact, mission: "skip" }, byId, { ...sc.ctx, year: 1942 }, s.intel)).toContain("1943");
    // 動いている駆逐艦へ、反跳と急降下で落とした命中の数を比べる
    const dd = { ...byId.get("e-dd1")!, speedMps: 8 };
    const hits = (skip: boolean) => {
      let n = 0;
      for (let seed = 1; seed <= 40; seed++) {
        const g = { ...vb, air: { ...vb.air!, altitude: skip ? ("low" as const) : ("medium" as const), ...(skip ? { skip: true } : {}) } };
        n += dropOrdnance(g, dd, 0, s.units, sc.ctx, Rng.fromSeed(seed)).hits;
      }
      return n;
    };
    expect(hits(true)).toBeGreaterThan(hits(false));
  });

  it("誘導弾攻撃は、対艦誘導弾を積んだ隊だけに出せる", () => {
    const { sc, s, contact } = withContact();
    const byId = new Map(s.units.map((u) => [u.id, u]));
    expect(validateAirOrder(byId.get("w-vb")!, { kind: "strike", target: contact, mission: "missile" }, byId, sc.ctx, s.intel)).toBe("この隊は誘導弾を積んでいません");
  });

  it("期待挙動:武装偵察の隊は、区域の内に見えた敵を叩きに行く", () => {
    const { sc, s: s0 } = withContact();
    let s = s0;
    let r = resolveTurn(s, [{ unitId: "w-vb", air: { kind: "patrol", area: { x: 40000, y: 50500 }, radiusM: 20000, mission: "armedRecon" } }], sc.ctx, [], stop);
    expect(r.rejectedOrders).toEqual([]);
    let began = false;
    for (let k = 0; k < 4 && !began; k++) {
      began = r.events.some((e) => e.type === "airStrikeBegan" && e.unitId === "w-vb" && e.targetId === "e-ca1");
      if (began) break;
      s = r.state;
      r = resolveTurn(s, [], sc.ctx, [], stop);
    }
    expect(began).toBe(true);
    // 索敵機は武装偵察に出せない
    const byId = new Map(s.units.map((u) => [u.id, u]));
    expect(validateAirOrder(byId.get("w-vs")!, { kind: "patrol", area: { x: 40000, y: 50500 }, radiusM: 20000, mission: "armedRecon" }, byId, sc.ctx, s.intel)).not.toBeNull();
  });

  it("期待挙動:夜に飛べる隊だけが夜に発進し、飛び続ける。吊光弾で命中の落ち方が小さい", () => {
    const { sc, s, contact } = withContact();
    const byId = new Map(s.units.map((u) => [u.id, u]));
    const vt = byId.get("w-vt")!;
    const night = { ...nightCtx(sc.ctx, vt.toe), phase: "night" as const };
    const o = { kind: "strike" as const, target: contact, mission: "nightTorpedo" };
    // 昼の隊は夜に出せず、夜の任務にも出せない
    expect(validateAirOrder(vt, o, byId, { ...sc.ctx, phase: "night" }, s.intel)).not.toBeNull();
    expect(validateAirOrder(vt, o, byId, sc.ctx, s.intel)).toBe("この隊は夜に飛べません");
    expect(validateAirOrder(vt, o, byId, night, s.intel)).toBeNull();
    expect(canFlyNow(vt, night)).toBe(true);
    expect(canFlyNow(vt, { ...night, noFly: true })).toBe(false);
    applyAirOrder(vt, o, s.intel, byId, night);
    expect(vt.air!.flares).toBe(true);
    expect(nightHitMultiplier(vt, night)).toBeGreaterThan(nightHitMultiplier({ ...vt, air: { ...vt.air!, flares: false } }, night));
    expect(nightHitMultiplier(vt, sc.ctx)).toBe(1);
    // 飛んでいる隊:夜に飛べる隊は飛び続け、昼だけの隊は帰る
    const units = [...byId.values()];
    const vb = byId.get("w-vb")!;
    for (const g of [vt, vb]) {
      g.air!.status = "outbound";
      g.air!.targetId = "e-ca1";
      g.air!.point = { x: 40000, y: 50500 };
      g.pos = { x: 20000, y: 50500 };
    }
    stepAirGroups(units, 1260, 60, night, s.intel, () => {});
    expect(vt.air!.status).toBe("outbound");
    expect(vb.air!.status).toBe("returning");
  });
});
