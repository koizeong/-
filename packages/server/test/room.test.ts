import { fileURLToPath } from "node:url";
import type { ServerMessage, TurnOutcome } from "@brigade/protocol";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { WebSocket } from "ws";
import { buildScenario, sideCommands, unitCommand } from "@brigade/sim-core";
import { DISCONNECT_GRACE_MS, loadDataDir, Room, startServer } from "../src/index.js";

const data = loadDataDir(fileURLToPath(new URL("../../../data/", import.meta.url)));
const sym = data.scenarios.get("test-symmetric")!;

function makeRoom(timeLimitSec = 0) {
  const got = { us: [] as TurnOutcome[], de: [] as TurnOutcome[] } as Record<"us" | "de", TurnOutcome[]> & Record<string, TurnOutcome[]>;
  let statuses = 0;
  const room = new Room("ABCDEF", sym, data.packs, 5, timeLimitSec, {
    resolved: (seat, o) => got[room.seats.get(seat)!.side]!.push(o),
    status: () => statuses++,
  });
  return { room, got, statuses: () => statuses };
}

describe("オンライン対戦の部屋(同時入力)", () => {
  it("両者が揃うまで始まらず、両者が命令を出すと同時に解決して、それぞれに自陣営の再生だけを返す", () => {
    const { room, got } = makeRoom();
    expect(room.sit("us", "t1", 0).ok).toBe(true);
    expect(room.started).toBe(false);
    expect(room.openSeats.map((o) => o.side)).toEqual(["de"]);
    expect(room.sit("de", "t2", 0).ok).toBe(true);
    expect(room.started).toBe(true);
    room.submit("p1", 1, [{ unitId: "us-inf1", waypoints: [{ x: 4000, y: 5000 }], moveMode: "march" }], [], 0);
    expect(got.us).toHaveLength(0);
    expect(room.status(0).seats.find((s) => s.side === "us")!.submitted).toBe(true);
    // 相手の部隊への命令は弾く
    room.submit("p2", 1, [{ unitId: "us-inf2", stance: "defense" }], [], 0);
    expect(got.us).toHaveLength(1);
    expect(got.de).toHaveLength(1);
    expect(Object.keys(got.us[0]!.replay.own)).toContain("us-inf1");
    expect(Object.keys(got.de[0]!.replay.own).every((id) => id.startsWith("de-"))).toBe(true);
    expect(got.de[0]!.rejectedOrders).toEqual([{ unitId: "us-inf2", reason: "自陣営の部隊ではありません" }]);
    expect(room.current!.turn).toBe(2);
    expect(() => room.submit("p1", 1, [], [], 0)).toThrow("今は 2 ターン目");
  });

  it("制限時間:締め切りが来たら、命令を出していない陣営は命令なしで解決する", () => {
    const { room, got } = makeRoom(180);
    room.sit("us", "t1", 0);
    room.sit("de", "t2", 0);
    room.submit("p1", 1, [], [], 1000);
    expect(room.status(1000).remainingSec).toBe(179);
    room.tick(179_000);
    expect(got.us).toHaveLength(0);
    room.tick(180_000);
    expect(got.us).toHaveLength(1);
    expect(room.current!.turn).toBe(2);
    expect(room.status(180_000).remainingSec).toBe(180);
  });

  it("切断:猶予のあいだは待ち、過ぎたら AI が引き継いで進む。戻れば人間に戻る", () => {
    const { room, got } = makeRoom();
    room.sit("us", "t1", 0);
    room.sit("de", "t2", 0);
    room.disconnect("p2", 0);
    room.submit("p1", 1, [], [], 0);
    room.tick(DISCONNECT_GRACE_MS - 1);
    expect(got.us).toHaveLength(0);
    room.tick(DISCONNECT_GRACE_MS);
    expect(room.status(DISCONNECT_GRACE_MS).seats.find((s) => s.side === "de")!.ai).toBe(true);
    expect(got.us).toHaveLength(1);
    // AI の間は、人間の陣営が出せばすぐ進む
    room.submit("p1", 2, [], [], DISCONNECT_GRACE_MS);
    expect(room.current!.turn).toBe(3);
    expect(room.seatOf("t2")!.side).toBe("de");
    room.reconnect("p2");
    room.submit("p1", 3, [], [], DISCONNECT_GRACE_MS);
    expect(room.current!.turn).toBe(3);
  });

  it("戦闘の記録(両陣営の命令)は、終わるまで渡さない", () => {
    const { room } = makeRoom();
    room.sit("us", "t1", 0);
    room.sit("de", "t2", 0);
    room.submit("p1", 1, [], [], 0);
    room.submit("p2", 1, [], [], 0);
    expect(room.record()).toBeNull();
  });

  it("両陣営が装備編成を持ち込める(同じIDでも重ならない)", () => {
    const el = data.packs.toes["ww1-korea-generic"]!.toes["infantry_regiment"]!.elements;
    const custom = {
      bundle: { version: 1 as const, designs: {}, templates: { t: { name: "小さい連隊", baseToe: "infantry_regiment", elements: [{ ...el[0]!, count: 6 }] } } },
      substitutions: { "us-inf1": "t" },
    };
    const { room } = makeRoom();
    room.sit("us", "t1", 0, custom);
    room.sit("de", "t2", 0, { ...custom, substitutions: { "de-inf1": "t" } });
    expect(room.view("us")!.own.find((u) => u.id === "us-inf1")!.toe).toBe("user:us:t");
    expect(room.view("de")!.own.find((u) => u.id === "de-inf1")!.toe).toBe("user:de:t");
  });
});

describe("オンライン対戦(WebSocket)", () => {
  const port = 18900 + Math.floor(Math.random() * 500);
  let server: ReturnType<typeof startServer>;
  beforeAll(() => {
    server = startServer({ port, scenarios: data.scenarios, packs: data.packs, defaultScenario: "test-symmetric", defaultSide: "us" });
  });
  afterAll(() => {
    server.wss.close();
    server.http.close();
  });

  const client = () =>
    new Promise<{ ws: WebSocket; msgs: ServerMessage[]; next: (type: ServerMessage["type"]) => Promise<ServerMessage> }>((resolve) => {
      const ws = new WebSocket(`ws://localhost:${port}`);
      const msgs: ServerMessage[] = [];
      const waiters: { type: string; fn: (m: ServerMessage) => void }[] = [];
      ws.on("message", (d) => {
        const m = JSON.parse(d.toString()) as ServerMessage;
        const i = waiters.findIndex((w) => w.type === m.type);
        if (i >= 0) waiters.splice(i, 1)[0]!.fn(m);
        else msgs.push(m);
      });
      const next = (type: ServerMessage["type"]) =>
        new Promise<ServerMessage>((res) => {
          const i = msgs.findIndex((m) => m.type === type);
          if (i >= 0) res(msgs.splice(i, 1)[0]!);
          else waiters.push({ type, fn: res });
        });
      ws.on("open", () => resolve({ ws, msgs, next }));
    });

  it("部屋を作り、合言葉で入り、両者が命令を出すとそれぞれにターンの結果が届く。切断しても鍵で戻れる", async () => {
    const a = await client();
    a.ws.send(JSON.stringify({ type: "createRoom", scenarioId: "test-symmetric", side: "us", timeLimitSec: 0, seed: 1 }));
    const joined = (await a.next("roomJoined")) as Extract<ServerMessage, { type: "roomJoined" }>;
    expect(joined.side).toBe("us");
    const b = await client();
    b.ws.send(JSON.stringify({ type: "joinRoom", code: joined.code.toLowerCase() }));
    const bj = (await b.next("roomJoined")) as Extract<ServerMessage, { type: "roomJoined" }>;
    expect(bj.side).toBe("de");
    const wa = (await a.next("welcome")) as Extract<ServerMessage, { type: "welcome" }>;
    const wb = (await b.next("welcome")) as Extract<ServerMessage, { type: "welcome" }>;
    expect(wa.info.mySide).toBe("us");
    expect(wb.view.own.every((u) => u.side === "de")).toBe(true);
    a.ws.send(JSON.stringify({ type: "submitTurn", turn: 1, orders: [], hqCommands: [] }));
    b.ws.send(JSON.stringify({ type: "submitTurn", turn: 1, orders: [], hqCommands: [] }));
    const ra = (await a.next("turnResolved")) as Extract<ServerMessage, { type: "turnResolved" }>;
    await b.next("turnResolved");
    expect(ra.outcome.turn).toBe(1);
    expect(ra.record).toBeUndefined();
    // 切断して、鍵で戻る
    b.ws.close();
    const c = await client();
    c.ws.send(JSON.stringify({ type: "rejoinRoom", code: joined.code, token: bj.token }));
    expect(((await c.next("roomJoined")) as Extract<ServerMessage, { type: "roomJoined" }>).side).toBe("de");
    const wc = (await c.next("welcome")) as Extract<ServerMessage, { type: "welcome" }>;
    expect(wc.view.turn).toBe(2);
    c.ws.send(JSON.stringify({ type: "rejoinRoom", code: joined.code, token: "wrong" }));
    expect(((await c.next("error")) as Extract<ServerMessage, { type: "error" }>).message).toContain("戻れません");
    a.ws.close();
    c.ws.close();
  });
});

describe("オンライン対戦の部屋の任務部隊の編成", () => {
  it("陣営ごとの出撃前の編成を入れて始め、記録に残す。誤った編成なら座れない", () => {
    const surigao = data.scenarios.get("surigao-1944-10-25")!;
    const room = new Room("TFORGX", surigao, data.packs, 3, 0, { resolved: () => {}, status: () => {} });
    // 誤った編成(他陣営の戦隊)の陣営は座れない
    expect(room.sit("jp", "t1", 0, undefined, { taskForces: [{ squadrons: ["us-bb", "jp-1yb"] }] }).ok).toBe(false);
    expect(room.openSeats.map((o) => o.side)).toContain("jp");
    const ok = new Room("TFORGY", surigao, data.packs, 3, 0, { resolved: () => {}, status: () => {} });
    const org = { taskForces: [{ squadrons: ["us-right", "us-ds54"] }] };
    expect(ok.sit("us", "t1", 0, undefined, org).ok).toBe(true);
    expect(ok.sit("jp", "t2", 0).ok).toBe(true);
    const tfs = ok.current!.taskForces!;
    expect(Object.values(tfs).filter((t) => t.side === "us").map((t) => t.squadrons)).toEqual([["us-right", "us-ds54"]]);
  });
});

describe("オンライン対戦の部屋:陣営を何人かで受け持つ(ユーザー判断:2対2・4人で AI と戦う)", () => {
  /** 演習の旅団を指揮区分に分けたもの:西軍は4つ(歩兵1・歩兵2・機甲・砲兵と偵察)、東軍は2つ */
  const split = (() => {
    const raw = structuredClone(sym.def) as Omit<typeof sym.def, "commands"> & { commands: unknown[] };
    raw.commands = [
      { id: "us-a", side: "us", name: "第1歩兵", units: ["us-inf1"] },
      { id: "us-b", side: "us", name: "第2歩兵", units: ["us-inf2"] },
      { id: "us-c", side: "us", name: "機甲", units: ["us-arm"] },
      { id: "us-d", side: "us", name: "砲兵と偵察", units: ["us-art", "us-rec"] },
      { id: "de-a", side: "de", name: "東の歩兵", units: ["de-inf1", "de-inf2"] },
      { id: "de-b", side: "de", name: "東の機甲と砲兵", formations: ["de-bde"] },
    ];
    const r = buildScenario(raw, data.packs);
    if (!r.ok) throw new Error(r.errors.join("\n"));
    return r.value;
  })();
  const make = (players: number) => {
    const got = new Map<string, TurnOutcome[]>();
    const room = new Room("MULTIP", split, data.packs, 5, 0, { resolved: (seat, o) => got.set(seat, [...(got.get(seat) ?? []), o]), status: () => {} }, undefined, undefined, players);
    return { room, got };
  };

  it("指揮区分:部隊・上級部隊の隷下・書いていない部隊は陣営の最初の指揮区分", () => {
    expect(unitCommand(split.def, "us-rec", "us")).toBe("us-d");
    expect(unitCommand(split.def, "de-arm", "de")).toBe("de-b");
    expect(unitCommand(split.def, "de-inf1", "de")).toBe("de-a");
    expect(sideCommands(sym.def, "us")).toEqual([{ id: "us", side: "us", name: "西軍", formations: [], units: [] }].map((c) => ({ ...c, name: sym.def.sides[0]!.name })));
  });

  it("2対2:4人揃うまで始まらず、受け持ち外の味方の部隊への命令は弾き、受け持つ人のいない指揮区分は味方の AI が動かす", () => {
    const { room, got } = make(4);
    expect(room.sit("us", "t1", 0, undefined, undefined, ["us-a", "us-b"]).ok).toBe(true);
    expect(room.sit("us", "t2", 0, undefined, undefined, ["us-c"]).ok).toBe(true);
    // 空いていない指揮区分には座れない
    expect(room.sit("us", "t3", 0, undefined, undefined, ["us-a"]).ok).toBe(false);
    expect(room.sit("de", "t3", 0, undefined, undefined, ["de-a"]).ok).toBe(true);
    expect(room.started).toBe(false);
    expect(room.sit("de", "t4", 0).ok).toBe(true);
    expect(room.started).toBe(true);
    const seats = room.status(0).seats;
    expect(seats.map((s) => [s.seat, s.side, s.commands])).toEqual([
      ["p1", "us", ["us-a", "us-b"]],
      ["p2", "us", ["us-c"]],
      ["p3", "de", ["de-a"]],
      ["p4", "de", ["de-b"]],
    ]);
    // p2 は機甲だけ。歩兵への命令は弾く
    room.submit("p1", 1, [{ unitId: "us-inf1", stance: "defense" }], [], 0);
    room.submit("p2", 1, [{ unitId: "us-inf2", stance: "defense" }, { unitId: "us-arm", waypoints: [{ x: 4000, y: 5000 }], moveMode: "march" }], [], 0);
    room.submit("p3", 1, [], [], 0);
    expect(got.size).toBe(0);
    room.submit("p4", 1, [], [], 0);
    expect(got.get("p2")![0]!.rejectedOrders).toEqual([{ unitId: "us-inf2", reason: "自分の受け持ちの部隊ではありません" }]);
    // 同じ陣営の人は同じ再生を見る
    expect(Object.keys(got.get("p1")![0]!.replay.own).sort()).toEqual(Object.keys(got.get("p2")![0]!.replay.own).sort());
  });

  it("4人で AI と戦う:1つの陣営に4人が座り、相手の陣営は AI。空いた指揮区分の数で人数の上限を確かめる", () => {
    const { room } = make(4);
    for (const [i, c] of ["us-a", "us-b", "us-c"].entries()) expect(room.sit("us", `t${i}`, 0, undefined, undefined, [c]).ok).toBe(true);
    expect(room.sit("us", "t9", 0).ok).toBe(true);
    expect(room.started).toBe(true);
    expect(room.status(0).seats.every((s) => s.side === "us")).toBe(true);
    for (const id of ["p1", "p2", "p3", "p4"]) room.submit(id, 1, [], [], 0);
    expect(room.current!.turn).toBe(2);
    // 東軍は AI が動かした(記録に陣営ごとの命令が残る)
    // 4人の部屋で、最初の人が西軍を独り占めすると、残り3人の指揮区分は東軍の2つしかない
    const { room: r2 } = make(4);
    expect(r2.sit("us", "t1", 0, undefined, undefined, ["us-a", "us-b", "us-c", "us-d"]).ok).toBe(false);
    // 省けば、残りの人の分を残して受け持つ
    expect(r2.sit("us", "t1", 0).ok).toBe(true);
    expect(r2.seats.get("p1")!.commands).toEqual(["us-a", "us-b", "us-c"]);
  });
});

describe("4人用のシナリオ:ザンクト・フィート 1944年12月", () => {
  const stv = data.scenarios.get("st-vith-1944-12-20")!;
  it("米軍は4つ・独軍は3つの指揮区分で、どの部隊もどれかに入り、2対2と4人で AI と戦うの両方が組める", () => {
    expect(sideCommands(stv.def, "us").map((c) => c.id)).toEqual(["us-ccb7", "us-ccb9", "us-inf", "us-north"]);
    expect(sideCommands(stv.def, "de")).toHaveLength(3);
    // どの部隊も、上級部隊の木から指揮区分が決まる(陣営の最初の指揮区分へ落ちる部隊がない)
    for (const u of [...stv.def.units, ...stv.def.rules.reinforcements]) {
      const c = unitCommand(stv.def, u.id, u.side);
      expect(stv.def.commands.find((x) => x.id === c)!.formations.length > 0).toBe(true);
    }
    expect(unitCommand(stv.def, "de-fbb-pz", "de")).toBe("de-fbb");
    expect(unitCommand(stv.def, "us-7ad-arty", "us")).toBe("us-ccb7");
    const r = new Room("STVITH", stv, data.packs, 1, 0, { resolved: () => {}, status: () => {} }, undefined, undefined, 4);
    for (const [i, c] of ["us-ccb7", "us-ccb9", "us-inf", "us-north"].entries()) expect(r.sit("us", `t${i}`, 0, undefined, undefined, [c]).ok).toBe(true);
    expect(r.started).toBe(true);
    const r2 = new Room("STVIT2", stv, data.packs, 1, 0, { resolved: () => {}, status: () => {} }, undefined, undefined, 4);
    expect(r2.sit("us", "a", 0, undefined, undefined, ["us-ccb7", "us-ccb9"]).ok).toBe(true);
    expect(r2.sit("us", "b", 0).ok).toBe(true);
    expect(r2.sit("de", "c", 0, undefined, undefined, ["de-18vgd"]).ok).toBe(true);
    expect(r2.sit("de", "d", 0).ok).toBe(true);
    expect(r2.status(0).seats.map((s) => s.commands)).toEqual([["us-ccb7", "us-ccb9"], ["us-inf", "us-north"], ["de-18vgd"], ["de-62vgd", "de-fbb"]]);
  });
});

/** 4人用の大地図(ユーザー判断:バルジの戦い 北部と、同じくらいの規模のほかの題材)。[シナリオ, 2人の部屋の座席(陣営・指揮区分)×2, AI が動かす独の部隊] */
// 4つ目の "*":部隊を決めず、人の座らない指揮区分のどれかの部隊が動けばよい。5つ目の small:地図が小さい4人用のシナリオ(硫黄島の全島。島が約21km²しかない)。広さの確かめだけ外す
const BIG: [string, [string, string[]], [string, string[]], string, boolean?][] = [
  ["northern-bulge-1944-12-16", ["us", ["us-north", "us-center"]], ["de", ["de-1ss-pz"]], "de-18-294"],
  ["gazala-1942-05-27", ["br", ["br-north", "br-1ad"]], ["ax", ["ax-dak"]], "*"],
  ["market-garden-1944-09-17", ["al", ["al-xxx", "al-82"]], ["de", ["de-9ss"]], "de-walther-6fj"],
  ["kursk-south-1943-07-05", ["su", ["su-6g-w", "su-6g-c"]], ["de", ["de-ss"]], "*"],
  ["sedan-1940-05-13", ["fr", ["fr-55", "fr-71"]], ["de", ["de-1pz"]], "de-10pz-pz7"],
  ["dubno-1941-06-26", ["su", ["su-8mc", "su-15mc"]], ["de", ["de-11pz"]], "de-16pz-pz2"],
  ["chongchon-1950-11-25", ["un", ["un-2id", "un-25id"]], ["cn", ["cn-38"]], "*"],
  ["goodwood-1944-07-18", ["de", ["de-21pz", "de-lah"]], ["br", ["br-11ad"]], "*"],
  ["iwo-jima-1945-02-19", ["us", ["us-4md", "us-28"]], ["jp", ["jp-2mb"]], "*", true],
  ["cobra-1944-07-25", ["us", ["us-viii", "us-xix"]], ["de", ["de-84w"]], "*"],
  ["bobruisk-1944-06-24", ["su", ["su-3a", "su-65a"]], ["de", ["de-41"]], "*"],
  ["lightfoot-1942-10-23", ["br", ["br-xxx-n", "br-xiii"]], ["ax", ["ax-north"]], "*"],
  ["chosin-1950-11-27", ["un", ["un-5m", "un-1m"]], ["cn", ["cn-58"]], "*"],
  ["mars-1942-11-25", ["su", ["su-north", "su-south"]], ["de", ["de-102"]], "*"],
  ["somme-1916-07-01", ["br", ["br-north", "br-south"]], ["de", ["de-north"]], "*"],
];

describe("4人用の大地図(ユーザー判断)", () => {
  const bastogne = data.scenarios.get("bastogne-1944-12")!;
  const area = (d: typeof bastogne.def) => d.map.rows.length * [...d.map.rows[0]!].length * d.map.cellSizeM ** 2;
  for (const [id, seatA, seatB, aiUnit, small] of BIG) {
    const sc = data.scenarios.get(id)!;
    it(`${id}:地図は今までの最大(バストーニュ)の4倍以上の広さで、部隊は50以上。両軍とも4つの指揮区分で、どの部隊もどれかに入る`, () => {
      if (!small) expect(area(sc.def) / area(bastogne.def)).toBeGreaterThanOrEqual(4);
      // 空挺部隊(地図の外で待ち、降下で盤上に出る)も数える
      const all = [...sc.def.units, ...sc.def.rules.reinforcements, ...sc.def.rules.airborne];
      expect(all.length).toBeGreaterThanOrEqual(50);
      for (const side of sc.def.sides.map((x) => x.id)) expect(sideCommands(sc.def, side)).toHaveLength(4);
      for (const u of all) {
        const c = unitCommand(sc.def, u.id, u.side);
        expect(sc.def.commands.find((x) => x.id === c)!.formations.length, u.id).toBeGreaterThan(0);
      }
    });
    it(`${id}:期待挙動:4人より少ないとき(2人の部屋)は、人の座らない指揮区分を味方の AI が動かして進む`, () => {
      const r = new Room("BIGMAP", sc, data.packs, 1, 0, { resolved: () => {}, status: () => {} }, undefined, undefined, 2);
      expect(r.sit(seatA[0], "a", 0, undefined, undefined, seatA[1]).ok).toBe(true);
      expect(r.sit(seatB[0], "b", 0, undefined, undefined, seatB[1]).ok).toBe(true);
      expect(r.started).toBe(true);
      r.submit("p1", 1, [], [], 0);
      r.submit("p2", 1, [], [], 0);
      expect(r.current!.turn).toBe(2);
      const moved = (id: string) => {
        const start = sc.start(1).units.find((u) => u.id === id)!.pos;
        const now = r.current!.units.find((u) => u.id === id)!.pos;
        return Math.hypot(now.x - start.x, now.y - start.y);
      };
      if (aiUnit !== "*") {
        expect(moved(aiUnit)).toBeGreaterThan(100);
      } else {
        // 部隊を決めない:人の座らない指揮区分の部隊のどれかが動いた
        const seated = new Set([...seatA[1], ...seatB[1]]);
        const free = sc.start(1).units.filter((u) => !seated.has(unitCommand(sc.def, u.id, u.side)) && r.current!.units.some((x) => x.id === u.id));
        // 動いたの物差しは 100m とセルの半分の小さいほう(硫黄島は 100m のセルで、海岸の火山砂と阻止圏で1ターンに100m 進めない)
        expect(Math.max(...free.map((u) => moved(u.id)))).toBeGreaterThan(Math.min(100, sc.def.map.cellSizeM / 2));
      }
    }, 60000);
  }
});

// 2人用の中規模の作戦(ユーザー判断 2026-12):1人用と4人用の大地図の中間。各陣営2つの指揮区分で、
// 1対1でも、2人で1つの陣営を受け持って AI と戦っても遊べる。[作戦, 海戦か]
const MID: [string, boolean?][] = [["kasserine-1943-02-19"], ["gembloux-1940-05-14"], ["sidi-rezegh-1941-11-21"], ["nomonhan-1939-07-03"], ["coral-sea-2p-1942-05-07", true], ["midway-2p-1942-06-04", true], ["cape-esperance-1942-10-11", true], ["mortain-1944-08-07"], ["alam-halfa-1942-08-31"], ["maleme-1941-05-20"], ["cambrai-1917-11-20"], ["naktong-bulge-1950-08-17"], ["stalingrad-factories-1942-10-14"], ["supercharge-1942-11-02"], ["uranus-serafimovich-1942-11-19"], ["el-guettar-1943-03-23"], ["yelnya-1941-08-30"], ["unsan-1950-11-01"], ["meiktila-1945-03-18"], ["messines-1917-06-07"], ["mont-ormel-1944-08-20"], ["fulda-1980-08-04"], ["fulda-1962-10-27"], ["east-med-1980-08-05", true], ["battle-of-britain-1940-08-16", true]];

describe("2人用の中規模の作戦(ユーザー判断)", () => {
  const bastogne = data.scenarios.get("bastogne-1944-12")!;
  const area = (d: typeof bastogne.def) => d.map.rows.length * [...d.map.rows[0]!].length * d.map.cellSizeM ** 2;
  for (const [id, naval] of MID) {
    const sc = data.scenarios.get(id)!;
    it(`${id}:両軍とも2つの指揮区分で、どの部隊もどれかに入る。陸の地図は1人用より広く、4人用の大地図より狭い`, () => {
      expect(sc, id).toBeDefined();
      if (!naval) {
        expect(area(sc.def) / area(bastogne.def)).toBeGreaterThanOrEqual(1);
        expect(area(sc.def) / area(bastogne.def)).toBeLessThan(4);
      }
      const all = [...sc.def.units, ...sc.def.rules.reinforcements, ...sc.def.rules.airborne];
      expect(all.length).toBeGreaterThanOrEqual(20);
      for (const side of sc.def.sides.map((x) => x.id)) expect(sideCommands(sc.def, side)).toHaveLength(2);
      for (const u of all) expect(unitCommand(sc.def, u.id, u.side), u.id).toBeDefined();
    });
    it(`${id}:1対1(陣営ごとに1人)でも、2人で1つの陣営を受け持って AI と戦っても進む`, () => {
      const [a, b] = sc.def.sides.map((x) => x.id) as [string, string];
      const vs = new Room("MID1V1", sc, data.packs, 1, 0, { resolved: () => {}, status: () => {} }, undefined, undefined, 2);
      expect(vs.sit(a, "a", 0).ok).toBe(true);
      expect(vs.sit(b, "b", 0).ok).toBe(true);
      expect(vs.started).toBe(true);
      vs.submit("p1", 1, [], [], 0);
      vs.submit("p2", 1, [], [], 0);
      expect(vs.current!.turn).toBe(2);
      const coop = new Room("MIDCOOP", sc, data.packs, 1, 0, { resolved: () => {}, status: () => {} }, undefined, undefined, 2);
      const [c1, c2] = sideCommands(sc.def, a).map((c) => c.id);
      expect(coop.sit(a, "a", 0, undefined, undefined, [c1!]).ok).toBe(true);
      expect(coop.sit(a, "b", 0, undefined, undefined, [c2!]).ok).toBe(true);
      expect(coop.started).toBe(true);
      coop.submit("p1", 1, [], [], 0);
      coop.submit("p2", 1, [], [], 0);
      expect(coop.current!.turn).toBe(2);
    }, 60000);
  }
});

// 1人用の作戦(ユーザー判断 2026-12:1人用・2人用・4人用を6つずつ)。指揮区分は陣営まるごと1つで、陸の地図は2人用より狭い
const SOLO: string[] = ["hill112-1944-07-10", "kapyong-1951-04-23", "gela-1943-07-11", "medenine-1943-03-06", "isurava-1942-08-26", "vimy-1917-04-09"];

describe("1人用の作戦(ユーザー判断)", () => {
  const bastogne = data.scenarios.get("bastogne-1944-12")!;
  const area = (d: typeof bastogne.def) => d.map.rows.length * [...d.map.rows[0]!].length * d.map.cellSizeM ** 2;
  for (const id of SOLO) {
    const sc = data.scenarios.get(id)!;
    it(`${id}:両軍とも指揮区分は1つで、地図はバストーニュより狭く、部隊は12以上`, () => {
      expect(sc, id).toBeDefined();
      for (const side of sc.def.sides.map((x) => x.id)) expect(sideCommands(sc.def, side)).toHaveLength(1);
      expect(area(sc.def) / area(bastogne.def)).toBeLessThan(1);
      expect([...sc.def.units, ...sc.def.rules.reinforcements, ...sc.def.rules.airborne].length).toBeGreaterThanOrEqual(12);
    });
  }
});
