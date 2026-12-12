import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { activeComms, advanceWires, commsDelayMinutes, hasRadio, createUnit, parseRulePack, prepareFireMissions, Rng, type SimContext } from "../src/index.js";
import { ger, inf, unwrap, wideCtx } from "./helpers.js";

/**
 * 連絡(仮実装。ユーザー判断 2026-12):無線のない部隊は電話線の先から離れるほど観測射撃の修正が遅れる。
 * 命令は遅らせない。練度・指揮官・近くの味方の線で縮み、標定した地点への射撃は遅れない
 */
const ww1 = unwrap(parseRulePack(JSON.parse(readFileSync(new URL("../../../data/rulepacks/ww1.json", import.meta.url), "utf-8"))));
const ctx: SimContext = { ...wideCtx, rules: ww1 };
const c = ww1.comms!;

function unitAt(id: string, x: number, wireX: number, extra = {}) {
  const u = createUnit(inf(id, x, 2000, extra));
  u.wireEnd = { x: wireX, y: 2000 };
  return u;
}

describe("連絡(電話線と伝令)", () => {
  it("電話線の先から freeM までは遅れず、その先は伝令の足の分遅れる", () => {
    expect(commsDelayMinutes(unitAt("a", 3000, 2000), [], ctx)).toBe(0);
    const far = unitAt("a", 5000, 2000);
    expect(commsDelayMinutes(far, [far], ctx)).toBeCloseTo((3000 - c.freeM) / c.runnerMpm);
    expect(commsDelayMinutes(unitAt("a", 30000, 2000), [], ctx)).toBe(c.maxMinutes);
  });

  it("古参・精鋭は遅れが小さい(自律して戦い続ける)", () => {
    const reg = commsDelayMinutes(unitAt("a", 5000, 2000), [], ctx);
    expect(commsDelayMinutes(unitAt("a", 5000, 2000, { training: "veteran" }), [], ctx)).toBeCloseTo(reg * c.trainingMultiplier["veteran"]!);
    expect(commsDelayMinutes(unitAt("a", 5000, 2000, { training: "elite" }), [], ctx)).toBeLessThan(reg * 0.6);
  });

  it("近くの味方の線へ走れば遅れが縮む。無線があれば遅れない", () => {
    const far = unitAt("a", 5000, 2000);
    const alone = commsDelayMinutes(far, [far], ctx);
    const friend = unitAt("b", 4500, 4500); // 線の先にいる味方(500m 先)
    expect(commsDelayMinutes(far, [far, friend], ctx)).toBeLessThan(alone);
    const radioCtx: SimContext = { ...ctx, toes: { ...ctx.toes, toes: { ...ctx.toes.toes, infantry_regiment: { ...ctx.toes.toes["infantry_regiment"]!, radio: true } } } };
    expect(commsDelayMinutes(far, [far], radioCtx)).toBe(0);
  });

  it("動いたターンは線が遅れ、止まったターンは追いつく", () => {
    const u = createUnit(inf("a", 6000, 2000));
    advanceWires([u], new Map([["a", { x: 2000, y: 2000 }]]), 3600, ctx);
    expect(u.wireEnd!.x).toBeCloseTo(2000 + c.wireLayMpm * 60);
    advanceWires([u], new Map([["a", { x: 6000, y: 2000 }]]), 3600, ctx);
    expect(u.wireEnd!.x).toBeCloseTo(2000 + c.wireLayMpm * 60 + c.wireCatchUpMpm * 60);
  });

  it("観測射撃の試射が連絡の遅れの分だけ長引く。標定した地点は遅れない", () => {
    const target = { x: 6000, y: 2400 };
    const enemy = createUnit(ger("e", 6000, 2400));
    const mission = { side: "us", kind: "artillery", target, radiusM: 400 } as unknown as Parameters<typeof prepareFireMissions>[0][number];
    const near = unitAt("o", 5800, 5800);
    const far = unitAt("o", 5800, 1000);
    const [m1] = prepareFireMissions([mission], [near, enemy], {}, false, ctx, Rng.fromSeed(1));
    const [m2] = prepareFireMissions([mission], [far, enemy], {}, false, ctx, Rng.fromSeed(1));
    expect(m1!.observation).toBe("ground");
    expect(m2!.effectFromMinute! - m1!.effectFromMinute!).toBeCloseTo(commsDelayMinutes(far, [far], ctx));
    const [m3] = prepareFireMissions([mission], [far, enemy], { us: [target] }, false, ctx, Rng.fromSeed(1));
    expect(m3!.observation).toBe("registered");
    expect(m3!.effectFromMinute).toBe(0);
  });
});

describe("第二次大戦の連絡の決まり(試し)", () => {
  const ww2 = unwrap(parseRulePack(JSON.parse(readFileSync(new URL("../../../data/rulepacks/ww1-korea.json", import.meta.url), "utf-8"))));
  const base: SimContext = { ...wideCtx, rules: ww2 };
  const on: SimContext = { ...base, scenario: { ...base.scenario, comms: true } };
  const noRadio: SimContext = { ...on, toes: { ...on.toes, toes: { ...on.toes.toes, infantry_regiment: { ...on.toes.toes["infantry_regiment"]!, radio: false } } } };

  it("試しの決まりはシナリオの rules.comms を立てたときだけ効く", () => {
    expect(ww2.comms?.optIn).toBe(true);
    expect(activeComms(base)).toBeUndefined();
    expect(activeComms(on)).toBeDefined();
    expect(activeComms({ ...ctx, scenario: { ...ctx.scenario, comms: false } })).toBeUndefined();
  });

  it("radio を書かない編制表は無線あり(遅れない)、radio: false の編制表だけ遅れる", () => {
    const far = unitAt("a", 5000, 2000);
    expect(hasRadio("infantry_regiment", on)).toBe(true);
    expect(commsDelayMinutes(far, [far], on)).toBe(0);
    expect(commsDelayMinutes(far, [far], noRadio)).toBeGreaterThan(0);
    expect(commsDelayMinutes(far, [far], { ...noRadio, scenario: base.scenario })).toBe(0);
  });
});
