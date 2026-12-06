import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseClientMessage, type ServerMessage } from "@brigade/protocol";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { WebSocket } from "ws";
import { hashDirs } from "../../../scripts/program-hash.mjs";
import { computeGameVersion, gameVersion, loadDataDir, Match, programMismatch, setGameVersion, startServer } from "../src/index.js";

const dataDir = fileURLToPath(new URL("../../../data/", import.meta.url));
const { scenarios } = loadDataDir(dataDir);
const bastogne = scenarios.get("bastogne-1944-12-19")!;

describe("版のチェックサム", () => {
  afterEach(() => setGameVersion(undefined));

  it("プログラムとデータの中身から決まった形の値を作る", () => {
    const v = computeGameVersion(dataDir);
    expect(v.program).toMatch(/^[0-9a-f]{8}$/);
    expect(v.data).toMatch(/^[0-9a-f]{8}$/);
    expect(v.version).toMatch(/^\d+\.\d+\.\d+/);
    expect(computeGameVersion(dataDir)).toEqual(v);
  });

  it("中身が変われば値が変わり、改行の違い(CRLF)では変わらない", () => {
    const a = mkdtempSync(join(tmpdir(), "ver-a-"));
    const b = mkdtempSync(join(tmpdir(), "ver-b-"));
    writeFileSync(join(a, "x.json"), '{"a": 1}\n{"b": 2}\n');
    writeFileSync(join(b, "x.json"), '{"a": 1}\r\n{"b": 2}\r\n');
    expect(hashDirs([a], a)).toBe(hashDirs([b], b));
    writeFileSync(join(b, "x.json"), '{"a": 1}\r\n{"b": 3}\r\n');
    expect(hashDirs([a], a)).not.toBe(hashDirs([b], b));
  });

  it("記録に版を残し、続きからで記録の版と今の版を照らす", () => {
    setGameVersion({ version: "1.0.0", program: "aaaa1111", data: "bbbb2222" });
    const m = new Match(bastogne, "us", 3);
    m.submit(1, [], []);
    const rec = m.record();
    expect(rec.build).toEqual(gameVersion());
    expect(Match.resume(bastogne, rec).sameProgram).toBe(true);
    // プログラムの版が変わった後で開く
    setGameVersion({ version: "1.1.0", program: "cccc3333", data: "bbbb2222" });
    expect(Match.resume(bastogne, rec).sameProgram).toBe(false);
    // 版を持たない古い記録は照らさない
    const { build: _b, ...legacy } = rec;
    expect(Match.resume(bastogne, legacy).sameProgram).toBeNull();
  });

  it("記録の版と状態のチェックサムは通信の検証で落ちない(続きから)", () => {
    setGameVersion({ version: "1.0.0", program: "aaaa1111", data: "bbbb2222" });
    const m = new Match(bastogne, "us", 3);
    m.submit(1, [], []);
    const r = parseClientMessage(JSON.stringify({ type: "join", resume: m.record() }));
    expect(r.ok).toBe(true);
    if (r.ok && r.value.type === "join") {
      expect(r.value.resume?.build?.program).toBe("aaaa1111");
      expect(r.value.resume?.checksums).toHaveLength(1);
    }
  });

  it("画面のプログラムの版がゲームサーバーと違えば知らせ、送らなければ照らさない", () => {
    expect(programMismatch("zzzz9999")).toBeNull(); // サーバーの版が分からない
    setGameVersion({ version: "1.0.0", program: "aaaa1111", data: "bbbb2222" });
    expect(programMismatch(undefined)).toBeNull();
    expect(programMismatch("aaaa1111")).toBeNull();
    expect(programMismatch("zzzz9999")).toMatch(/版が違う/);
  });
});

describe("版の違う画面はオンライン対戦の部屋に入れない", () => {
  const port = 19000 + Math.floor(Math.random() * 500);
  let server: ReturnType<typeof startServer>;
  beforeAll(() => {
    server = startServer({ port, scenarios, defaultScenario: "bastogne-1944-12-19", defaultSide: "us" });
    setGameVersion({ version: "1.0.0", program: "aaaa1111", data: "bbbb2222" });
  });
  afterAll(() => {
    setGameVersion(undefined);
    return new Promise<void>((done) => server.wss.close(() => server.http.close(() => done())));
  });

  const ask = (msg: object) =>
    new Promise<ServerMessage>((resolve) => {
      const ws = new WebSocket(`ws://localhost:${port}`);
      ws.on("message", (d) => {
        resolve(JSON.parse(d.toString()) as ServerMessage);
        ws.close();
      });
      ws.on("open", () => ws.send(JSON.stringify(msg)));
    });

  it("部屋を作る・合言葉で入る・戻るのどれも、プログラムの版が違えば弾く", async () => {
    const create = { type: "createRoom", scenarioId: "bastogne-1944-12-19", side: "us", timeLimitSec: 0 };
    expect(await ask({ ...create, program: "zzzz9999" })).toMatchObject({ type: "error", message: expect.stringMatching(/版が違う/) });
    expect(await ask({ type: "joinRoom", code: "ABCD", program: "zzzz9999" })).toMatchObject({ type: "error", message: expect.stringMatching(/版が違う/) });
    expect(await ask({ type: "rejoinRoom", code: "ABCD", token: "t", program: "zzzz9999" })).toMatchObject({ type: "error", message: expect.stringMatching(/版が違う/) });
    // 同じ版なら部屋を作れる
    expect((await ask({ ...create, program: "aaaa1111" })).type).not.toBe("error");
  });

  it("GET /api/version で版を返す", async () => {
    const v = await (await fetch(`http://localhost:${port}/api/version`)).json();
    expect(v).toEqual({ version: "1.0.0", program: "aaaa1111", data: "bbbb2222" });
  });
});
