import { existsSync, readdirSync, readFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { join } from "node:path";
import { runMatch } from "@brigade/ai";
import {
  advanceSnapshot,
  campaignRulesId,
  campaignView,
  CampaignDefSchema,
  checkSnapshot,
  chooseBattle,
  commitAir,
  commitOrders,
  newSnapshot,
  outcomeOf,
  notArrivedOf,
  airLossesOf,
  playedScenario,
  startCampaign,
  type BattleOutcome,
  type CampaignDef,
  type CampaignGenerator,
  CampaignGeneratorSchema,
  generateCampaign,
  parseCampaignSpecId,
  type CampaignEnv,
  type CampaignAirOrder,
  type CampaignOrder,
  type CampaignSnapshot,
  setEchelons,
  setSubOrders,
  type SubOrder,
  type Echelon,
} from "@brigade/campaign";
import type { GameRecord } from "@brigade/protocol";
import type { LoadedScenario } from "@brigade/sim-core";
import { Match } from "./match.js";

/**
 * 戦役(作戦の層)の HTTP の口。サーバーは進み具合を持たず、画面が送ってくる記録(CampaignSnapshot)から毎回割り出す。
 * - GET  /api/campaigns:戦役の一覧
 * - GET  /api/campaign?id=:1つの戦役の戦役地図・師団・旅団・勝利条件
 * - POST /api/campaign/start {campaignId, side, seed?}
 * - POST /api/campaign/view {snapshot}
 * - POST /api/campaign/orders {snapshot, orders}:この段階の命令を確定する
 * - POST /api/campaign/subs {snapshot, subs}:自陣営の潜水艦の群れへの命令({ 群れの ID: { region?, target } | null }。次に変えるまで続く)
 * - POST /api/campaign/echelons {snapshot, echelons}:この段階の戦闘の自陣営の部隊の梯団(戦闘正面幅)を決める
 * - POST /api/campaign/battle {snapshot, battleId}:指揮する戦闘を選び、その戦術シナリオの ID を返す(WebSocket の join で遊ぶ)
 * - POST /api/campaign/advance {snapshot, record?}:段階を進める。record は指揮した戦闘の記録(サーバーが再生して結果を出す)
 * 返すのは { snapshot, view }(advance は report も)。誤りは { errors }
 */

export interface CampaignSetup {
  defs: Map<string, CampaignDef>;
  /** 自動生成の戦役の決まり。あれば gencamp: で始まる ID の戦役を作って遊べる */
  generator?: CampaignGenerator;
  env: CampaignEnv;
}

/** data/campaigns の戦役を読む(なければ空)。始めの状態が作れるか(編制表があるか)まで確かめる */
export function loadCampaigns(dataDir: string, env: CampaignEnv): Map<string, CampaignDef> {
  const dir = join(dataDir, "campaigns");
  const out = new Map<string, CampaignDef>();
  if (!existsSync(dir)) return out;
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".json")).sort()) {
    const path = join(dir, f);
    const r = CampaignDefSchema.safeParse(JSON.parse(readFileSync(path, "utf-8")));
    if (!r.success) throw new Error(`${path}:\n${r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("\n")}`);
    try {
      startCampaign(r.data, env, 1);
    } catch (e) {
      throw new Error(`${path}: ${e instanceof Error ? e.message : String(e)}`);
    }
    out.set(r.data.id, r.data);
  }
  return out;
}

/** data/generators/campaigns.json(自動生成の戦役の決まり)。なければ null */
export function loadCampaignGenerator(dataDir: string): CampaignGenerator | null {
  const path = join(dataDir, "generators", "campaigns.json");
  if (!existsSync(path)) return null;
  const r = CampaignGeneratorSchema.safeParse(JSON.parse(readFileSync(path, "utf-8")));
  if (!r.success) throw new Error(`${path}:\n${r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("\n")}`);
  return r.data;
}

/** 作った戦役を少しだけ覚えておく */
const generated = new Map<string, CampaignDef>();

/** 戦役を探す:data/ の戦役か、自動生成の ID なら作る(作れなければ undefined) */
export function findCampaign(setup: CampaignSetup, id: string): CampaignDef | undefined {
  const hit = setup.defs.get(id) ?? generated.get(id);
  if (hit) return hit;
  const spec = parseCampaignSpecId(id);
  const era = spec ? setup.env.generator.eras[spec.era] : undefined;
  if (!spec || !setup.generator || !era || !setup.generator.sizes[spec.size] || !setup.generator.eras[spec.era]) return undefined;
  const def = generateCampaign(spec, setup.generator, era.sides, Object.keys(setup.env.biomes));
  generated.set(id, def);
  if (generated.size > 16) generated.delete(generated.keys().next().value!);
  return def;
}

const tuningOf = (t: string | undefined) => (t ? { tuning: t } : {});

/** 一覧の札 */
export function campaignSummary(def: CampaignDef, env?: CampaignEnv) {
  // 調整中の時代ルールで戦う戦役(ナポレオン戦争・百年戦争。ユーザー判断 2026-12)
  const tuning = env ? env.packs.rules[campaignRulesId(def, env)]?.tuning : undefined;
  return {
    ...(tuning ? { tuning } : {}),
    id: def.id,
    name: def.name,
    ...(def.description ? { description: def.description } : {}),
    sides: def.sides,
    startDate: def.calendar.startDate,
    stages: def.calendar.stages,
    daysPerStage: def.calendar.daysPerStage,
    formations: Object.fromEntries(def.sides.map((s) => [s.id, def.formations.filter((f) => f.side === s.id).length])),
  };
}

/** 戦役地図と勝利条件(両陣営に公開の情報) */
export function campaignDetail(def: CampaignDef, env?: CampaignEnv) {
  return {
    ...campaignSummary(def, env),
    regions: def.regions,
    links: def.links,
    control: def.control,
    victory: def.victory,
    formationList: def.formations.map((f) => ({ id: f.id, name: f.name, side: f.side })),
    wingList: def.airWings.map((w) => ({ id: w.id, name: w.name, side: w.side, rangeKm: w.rangeKm, ...(w.kamikaze ? { kamikaze: true } : {}) })),
    subList: def.submarines.map((g) => ({ id: g.id, name: g.name, side: g.side, rangeKm: g.rangeKm })),
    ...(def.historicalOutcome ? { historicalOutcome: def.historicalOutcome } : {}),
  };
}

/** 指揮した戦闘の記録を再生して、決着を出す。最後まで戦っていなければ、残りを AI 同士で解く */
export function playedOutcome(scenario: LoadedScenario, record: GameRecord): BattleOutcome {
  if (record.scenarioId !== scenario.def.id) throw new Error("指揮した戦闘の記録が、この段階の戦闘のものではありません");
  const { match, last, diverged } = Match.resume(scenario, record);
  // 記録のチェックサムが合わない:プログラムが変わったか記録が書き換えられた。結果は作り直したほうを使う
  if (diverged !== null) console.warn(`[チェックサム] ${scenario.def.id} の指揮した戦闘の記録は、第${diverged}ターンから保存したときと状態が食い違っています`);
  const st = match.fullState();
  if (match.over && last?.result) return outcomeOf(last.result, [...st.units, ...(st.escaped ?? [])], true, (st.escaped ?? []).map((u) => u.id), st.airGroups, airLossesOf(st.airOps), st.ledger, notArrivedOf(scenario, st.turn));
  const out = runMatch(st, scenario.ctx, {}, record.seed);
  const escaped = out.final.escaped ?? [];
  return outcomeOf(out.result, [...out.final.units, ...escaped], true, escaped.map((u) => u.id), out.final.airGroups, airLossesOf(out.final.airOps), out.final.ledger, notArrivedOf(scenario, out.final.turn));
}

const MAX_BODY = 4 * 1024 * 1024;

function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => {
      size += c.length;
      if (size > MAX_BODY) {
        reject(new Error("本文が大きすぎます"));
        req.destroy();
      } else chunks.push(c);
    });
    req.on("end", () => {
      try {
        const v = JSON.parse(Buffer.concat(chunks).toString("utf-8")) as unknown;
        resolve(v && typeof v === "object" ? (v as Record<string, unknown>) : {});
      } catch {
        reject(new Error("JSON として読めません"));
      }
    });
    req.on("error", reject);
  });
}

/**
 * 戦役の口を受け付ける(受け付けたら true)。register:指揮する戦闘の戦術シナリオを、join で探せるように覚えさせる
 */
export async function handleCampaignRequest(req: IncomingMessage, res: ServerResponse, setup: CampaignSetup | undefined, register: (sc: LoadedScenario) => void): Promise<boolean> {
  const url = new URL(req.url ?? "/", "http://localhost");
  if (!url.pathname.startsWith("/api/campaign")) return false;
  const reply = (status: number, body: unknown) => {
    res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
    res.end(JSON.stringify(body));
    return true;
  };
  const fail = (errors: string[], status = 400) => reply(status, { errors });
  if (!setup) return fail(["このサーバーでは戦役を遊べません"], 404);
  const { defs, env } = setup;
  const find = (id: string) => {
    try {
      return findCampaign(setup, id);
    } catch {
      return undefined;
    }
  };

  if (req.method === "GET" && url.pathname === "/api/campaigns") return reply(200, [...defs.values()].map((d) => campaignSummary(d, env)));
  // 自動生成の戦役で選べる大きさと編成
  if (req.method === "GET" && url.pathname === "/api/campaigns/options") {
    const g = setup.generator;
    return reply(200, {
      sizes: Object.entries(g?.sizes ?? {}).map(([id, z]) => ({ id, name: z.name })),
      eras: Object.keys(g?.eras ?? {})
        .filter((id) => env.generator.eras[id])
        .map((id) => ({ id, name: env.generator.eras[id]!.name, ...tuningOf(env.packs.rules[env.generator.eras[id]!.rules ?? env.generator.rules]?.tuning), sides: env.generator.eras[id]!.sides.map((s) => ({ id: s.id, name: s.name })) })),
    });
  }
  if (req.method === "GET" && url.pathname === "/api/campaign") {
    const def = find(url.searchParams.get("id") ?? "");
    return def ? reply(200, campaignDetail(def, env)) : fail([`戦役 "${url.searchParams.get("id")}" がありません`], 404);
  }
  if (req.method !== "POST") return false;

  let body: Record<string, unknown>;
  try {
    body = await readJson(req);
  } catch (e) {
    return fail([e instanceof Error ? e.message : String(e)]);
  }
  const ok = (def: CampaignDef, snapshot: CampaignSnapshot, extra: Record<string, unknown> = {}) => reply(200, { snapshot, view: campaignView(def, env, snapshot), ...extra });

  if (url.pathname === "/api/campaign/start") {
    const def = find(String(body.campaignId ?? ""));
    if (!def) return fail([`戦役 "${String(body.campaignId)}" がありません`], 404);
    const seed = Number.isInteger(body.seed) ? (body.seed as number) : Math.floor(Math.random() * 2 ** 31);
    const r = newSnapshot(def, env, String(body.side ?? ""), seed);
    return r.ok ? ok(def, r.value) : fail(r.errors);
  }

  // ここから先は、送られてきた記録を確かめてから
  const snap = body.snapshot as CampaignSnapshot | undefined;
  const def = snap && typeof snap === "object" ? find(String(snap.campaignId)) : undefined;
  if (!snap || !def || !snap.state || typeof snap.state !== "object") return fail(["戦役の記録が読めません"]);
  let errors: string[];
  try {
    errors = checkSnapshot(def, env, snap);
  } catch (e) {
    errors = [`戦役の記録が壊れています:${e instanceof Error ? e.message : String(e)}`];
  }
  if (errors.length) return fail(errors);

  try {
    if (url.pathname === "/api/campaign/view") return ok(def, snap);
    if (url.pathname === "/api/campaign/orders") {
      const orders = Array.isArray(body.orders) ? (body.orders as unknown[]) : [];
      const valid = orders.filter((o): o is CampaignOrder => !!o && typeof o === "object" && typeof (o as CampaignOrder).formation === "string" && typeof (o as CampaignOrder).to === "string" && ((o as CampaignOrder).bombard === undefined || typeof (o as CampaignOrder).bombard === "string"));
      if (valid.length !== orders.length) return fail(["命令の形が違います"]);
      const r = commitOrders(def, env, snap, valid);
      return r.ok ? ok(def, r.value) : fail(r.errors);
    }
    // 戦闘正面幅の梯団(命令の確定の後、戦闘を選ぶ前):{ 部隊 ID: "first" | "second" | "none" | null }
    if (url.pathname === "/api/campaign/echelons") {
      const e = body.echelons;
      if (!e || typeof e !== "object" || Array.isArray(e)) return fail(["梯団の形が違います"]);
      const r = setEchelons(def, env, snap, e as Record<string, Echelon | null>);
      return r.ok ? ok(def, r.value) : fail(r.errors);
    }
    if (url.pathname === "/api/campaign/subs") {
      const s = body.subs;
      if (!s || typeof s !== "object" || Array.isArray(s)) return fail(["潜水艦の命令の形が違います"]);
      for (const o of Object.values(s as Record<string, unknown>)) {
        if (o === null) continue;
        if (!o || typeof o !== "object" || typeof (o as SubOrder).target !== "string" || ((o as SubOrder).region !== undefined && typeof (o as SubOrder).region !== "string")) return fail(["潜水艦の命令の形が違います"]);
      }
      const r = setSubOrders(def, env, snap, s as Record<string, SubOrder | null>);
      return r.ok ? ok(def, r.value) : fail(r.errors);
    }
    if (url.pathname === "/api/campaign/air") {
      const orders = Array.isArray(body.air) ? (body.air as unknown[]) : [];
      const valid = orders.filter(
        (o): o is CampaignAirOrder =>
          !!o && typeof o === "object" && typeof (o as CampaignAirOrder).wing === "string" && typeof (o as CampaignAirOrder).mission === "string" && ((o as CampaignAirOrder).region === undefined || typeof (o as CampaignAirOrder).region === "string") &&
          ((o as CampaignAirOrder).share === undefined || typeof (o as CampaignAirOrder).share === "number"),
      );
      if (valid.length !== orders.length) return fail(["航空の命令の形が違います"]);
      const r = commitAir(def, env, snap, valid.map((o) => ({ wing: o.wing, mission: o.mission, ...(o.region !== undefined ? { region: o.region } : {}), ...(o.share !== undefined ? { share: o.share } : {}) })));
      return r.ok ? ok(def, r.value) : fail(r.errors);
    }
    if (url.pathname === "/api/campaign/battle") {
      const r = chooseBattle(def, env, snap, String(body.battleId ?? ""));
      if (!r.ok) return fail(r.errors);
      const sc = playedScenario(def, env, r.value);
      if (!sc) return fail(["戦場が作れません"]);
      register(sc);
      return ok(def, r.value, { scenarioId: sc.def.id, side: snap.side });
    }
    if (url.pathname === "/api/campaign/advance") {
      let played: BattleOutcome | undefined;
      const record = body.record as GameRecord | undefined;
      if (record && snap.battleId) {
        const sc = playedScenario(def, env, snap);
        if (!sc) return fail(["指揮した戦闘の戦場が作れません"]);
        if (record.scenarioId !== sc.def.id) return fail(["指揮した戦闘の記録が、この段階の戦闘のものではありません"]);
        played = playedOutcome(sc, record);
      }
      const r = advanceSnapshot(def, env, snap, played);
      return r.ok ? ok(def, r.value.snapshot, { report: r.value.report }) : fail(r.errors);
    }
  } catch (e) {
    return fail([e instanceof Error ? e.message : String(e)], 500);
  }
  return false;
}
