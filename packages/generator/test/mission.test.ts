import { readdirSync, readFileSync } from "node:fs";
import { buildScenario, entrenchmentCap, resolveTurn } from "@brigade/sim-core";
import { describe, expect, it } from "vitest";
import { loadPacks } from "../../sim-core/test/helpers.js";
import { BiomePackSchema, GeneratorDataSchema, generateScenario, parseSpecId, specId, type ScenarioSpec } from "../src/index.js";

const json = (p: string) => JSON.parse(readFileSync(new URL(`../../../data/generators/${p}`, import.meta.url), "utf-8"));
const biomes = BiomePackSchema.parse(json("biomes.json")).biomes;
const data = GeneratorDataSchema.parse(json("missions.json"));
const packs = loadPacks();
const spec = (over: Partial<ScenarioSpec> = {}): ScenarioSpec => ({ mission: "encounter", biome: "western-farmland", size: "s", era: "generic", seed: 1, ...over });

describe("任務の生成", () => {
  it("シナリオの ID に設定とシードを書き、ID から読み戻せる", () => {
    const s = spec({ biome: "ardennes-winter", era: "1944-us-de", seed: 42, size: "l", mission: "attack-defense" });
    expect(parseSpecId(specId(s))).toEqual(s);
    expect(parseSpecId("bastogne-1944-12")).toBeNull();
  });

  it("特大の地図は、夜を挟んだ2日の戦い(昼・夜間フェイズ1ターン・昼)で、兵力も広さに見合うだけ多い", () => {
    for (const mission of Object.keys(data.missions)) {
      const g = generateScenario(spec({ mission, size: "xl", seed: 5 }), data, biomes, packs);
      const r = buildScenario(g.file, packs);
      if (!r.ok) throw new Error(`${mission}:\n${r.errors.join("\n")}`);
      const sc = r.value.ctx.scenario;
      expect(sc.night).not.toBeNull();
      expect(sc.maxTurns).toBe(2 * (sc.night!.turn - 1) + 1);
      expect(sc.night!.hours + (sc.night!.turn - 1)).toBe(24);
      const big = r.value.units.length;
      const small = buildScenario(generateScenario(spec({ mission, size: "l", seed: 5 }), data, biomes, packs).file, packs);
      if (small.ok) expect(big).toBeGreaterThan(small.value.units.length);
      // 夜間フェイズのターンまで解ける
      let st = r.value.start(5);
      st = resolveTurn(st, [], r.value.ctx).state;
      expect(st.phase).toBe("day");
    }
  });

  it("ルールパックが陸のターンの長さを決めていれば(ナポレオン戦争は15分)、その長さの戦場を作る:昼の1時間は4ターン、夜は1ターン", () => {
    for (const mission of Object.keys(data.missions)) {
      for (const size of ["s", "xl"] as const) {
        const hourly = generateScenario(spec({ mission, size, seed: 7 }), data, biomes, packs).file as unknown as { rules: { maxTurns: number; night?: { turn: number } } };
        const g = generateScenario(spec({ mission, size, seed: 7, era: "1805-austerlitz" }), data, biomes, packs);
        const r = buildScenario(g.file, packs);
        if (!r.ok) throw new Error(`${mission} ${size}:\n${r.errors.join("\n")}`);
        expect(g.file.time).toMatchObject({ turnSeconds: 900, stepSeconds: 30 });
        const sc = r.value.ctx.scenario;
        const night = hourly.rules.night;
        if (night) {
          expect(sc.night!.turn).toBe((night.turn - 1) * 4 + 1);
          expect(sc.maxTurns).toBe(2 * (sc.night!.turn - 1) + 1);
        } else expect(sc.maxTurns).toBe(hourly.rules.maxTurns * 4);
        for (const x of sc.reinforcements) expect(x.turn).toBeLessThanOrEqual(sc.maxTurns);
      }
    }
  });

  it("同じ設定なら同じシナリオ", () => {
    expect(generateScenario(spec(), data, biomes, packs).file).toEqual(generateScenario(spec(), data, biomes, packs).file);
  });

  for (const mission of Object.keys(data.missions)) {
    for (const era of Object.keys(data.eras)) {
      it(`${mission}・${era}:どの地形の傾向でも、シナリオとして読めて1ターン解ける`, () => {
        for (const biome of Object.keys(biomes)) {
          for (const seed of [1, 2, 3]) {
            const g = generateScenario(spec({ mission, era, biome, seed }), data, biomes, packs);
            const r = buildScenario(g.file, packs);
            if (!r.ok) throw new Error(`${biome}/${seed}:\n${r.errors.join("\n")}`);
            const sides = r.value.def.sides.map((s) => s.id);
            for (const s of sides) expect(r.value.units.filter((u) => u.side === s).length).toBeGreaterThanOrEqual(2);
            expect(r.value.ctx.scenario.objectives.filter((o) => !o.id.startsWith("extra") && !o.id.startsWith("line")).length).toBe(data.missions[mission]!.objectives);
            const s0 = r.value.start(seed);
            expect(s0.secrets && Object.keys(s0.secrets).sort()).toEqual([...sides].sort());
            resolveTurn(s0, [], r.value.ctx);
          }
        }
      });
    }
  }

  it("期待挙動:遭遇戦の目標は、両軍の配置帯から同じくらいの所要時間(差が許容の範囲)", () => {
    let checked = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const g = generateScenario(spec({ seed, size: "m" }), data, biomes, packs);
      for (const t of g.objectiveTimes) {
        const [a, b] = t.minutes;
        if (!g.map.towns.some((x) => g.file.rules && (g.file.rules as { objectives: { id: string; name: string }[] }).objectives.find((o) => o.id === t.id)?.name === x.name)) continue;
        expect(Math.abs(a - b) / Math.max(a, b)).toBeLessThanOrEqual(data.fairness + 0.02); // 所要時間は分に丸めてあるので、少しだけ緩める
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(0);
  });

  it("期待挙動:攻撃と防御では、守る側が目標を持って陣地にこもり、攻める側の兵力(点数)が多い", () => {
    for (const seed of [1, 2, 3, 4]) {
      const g = generateScenario(spec({ mission: "attack-defense", seed }), data, biomes, packs);
      const r = buildScenario(g.file, packs);
      if (!r.ok) throw new Error(r.errors.join("\n"));
      const obj = r.value.ctx.scenario.objectives.filter((o) => !o.id.startsWith("extra"));
      const def = obj[0]!.initialHolder!;
      expect(obj.every((o) => o.initialHolder === def)).toBe(true);
      const defUnits = r.value.units.filter((u) => u.side === def && u.entrenchment > 0);
      expect(defUnits.length).toBeGreaterThan(0);
      const att = r.value.def.sides.find((s) => s.id !== def)!.id;
      expect(r.value.units.filter((u) => u.side === att).length).toBeGreaterThanOrEqual(r.value.units.filter((u) => u.side === def).length);
    }
  });
});

describe("接するまでの余裕(ユーザー判断)", () => {
  const minGap = (mission: string, seed: number, size: "s" | "m" = "s") => {
    const f = generateScenario(spec({ mission, seed, size }), data, biomes, packs).file as { units: { side: string; x: number; y: number }[] };
    const sides = [...new Set(f.units.map((u) => u.side))];
    let m = Infinity;
    for (const a of f.units.filter((u) => u.side === sides[0])) for (const b of f.units.filter((u) => u.side === sides[1])) m = Math.min(m, Math.hypot(a.x - b.x, a.y - b.y));
    return m;
  };
  it("期待挙動:攻撃と防御・突破では、両軍が見える距離(3km)より離れて始まる", () => {
    for (const mission of ["attack-defense", "breakthrough"]) for (const seed of [1, 2, 3]) expect(minGap(mission, seed)).toBeGreaterThan(3000);
  });
  it("期待挙動:輸送の護衛では、伏せた部隊のすぐそば(700m の内)に敵の部隊を置かない", () => {
    for (const seed of [1, 2, 3, 4]) expect(minGap("escort", seed)).toBeGreaterThan(700);
  });
  it("輸送の護衛の伏せる部隊は、近くに森林・町があればそこに潜む", () => {
    const g = generateScenario(spec({ mission: "escort", seed: 1 }), data, biomes, packs);
    const f = g.file as { units: { stance?: string; x: number; y: number }[]; map: { cellSizeM: number; legend: Record<string, string>; rows: string[] } };
    const terrainAt = (x: number, y: number) => {
      const c = Math.floor(x / f.map.cellSizeM), r = f.map.rows.length - 1 - Math.floor(y / f.map.cellSizeM);
      return f.map.legend[f.map.rows[r]![c]!];
    };
    const lying = f.units.filter((u) => u.stance === "ambush");
    expect(lying.length).toBeGreaterThan(0);
    const covered = lying.filter((u) => (packs.rules["ww1-korea"]!.terrain[terrainAt(u.x, u.y) ?? ""]?.ambushCover ?? 1) < 1);
    expect(covered.length).toBeGreaterThan(0);
  });
});

describe("町の名前", () => {
  it("編成に町の名前があれば、地形の傾向の名前の代わりに使う(九州の戦場がフランス風の名前にならない)", () => {
    const g = generateScenario(spec({ mission: "attack-defense", era: "1945-kyushu", biome: "western-farmland", seed: 2 }), data, biomes, packs);
    const names = g.map.towns.map((t) => t.name);
    expect(names.length).toBeGreaterThan(0);
    for (const n of names) expect(data.eras["1945-kyushu"]!.townNames).toContain(n);
    for (const o of (g.file.rules as { objectives: { name: string }[] }).objectives) expect(biomes["western-farmland"]!.townNames).not.toContain(o.name);
    // 名前のない編成は、地形の傾向の名前のまま
    const gen = generateScenario(spec({ era: "generic", biome: "western-farmland", seed: 2 }), data, biomes, packs);
    for (const t of gen.map.towns) expect([...biomes["western-farmland"]!.townNames, `町${gen.map.towns.indexOf(t) + 1}`]).toContain(t.name);
  });
});

describe("守る側の前もって築いた陣地", () => {
  it("攻撃と防御・突破の守る側の陣地の部隊は、いる地形と兵科で築ける上限の陣地から始まる", () => {
    for (const mission of ["attack-defense", "breakthrough"])
      for (const seed of [1, 2, 3]) {
        const g = generateScenario(spec({ mission, seed }), data, biomes, packs, { cards: [] });
        const r = buildScenario(g.file, packs);
        if (!r.ok) throw new Error(r.errors.join("\n"));
        const st = r.value.start(1);
        const dug = st.units.filter((u) => u.entrenchment > 0);
        expect(dug.length).toBeGreaterThan(0);
        for (const u of dug) expect(u.entrenchment).toBe(entrenchmentCap(u, r.value.ctx));
        // 町・森・高地にいる守備は、平地の上限1より上から始まる
        if (mission === "attack-defense") expect(dug.some((u) => u.entrenchment >= 2)).toBe(true);
      }
  });
});

describe("守る側の前もって標定した地点", () => {
  it("期待挙動:攻撃と防御・突破の守る側だけが、前もって標定した地点(目標と陣地の前)を持って始まる。遭遇戦は持たない", () => {
    for (const mission of ["attack-defense", "breakthrough"]) {
      const g = generateScenario(spec({ mission, seed: 2 }), data, biomes, packs, { cards: [] });
      const r = buildScenario(g.file, packs);
      if (!r.ok) throw new Error(r.errors.join("\n"));
      const st = r.value.start(1);
      const sides = Object.keys(st.registrations ?? {});
      expect(sides.length).toBe(1);
      const pts = st.registrations![sides[0]!]!;
      expect(pts.length).toBeGreaterThan(0);
      expect(pts.length).toBeLessThanOrEqual(r.value.ctx.rules.combat.observation!.registrationMax);
      // 守る側の陣地の部隊がいる陣営
      expect(st.units.some((u) => u.side === sides[0] && u.entrenchment > 0)).toBe(true);
    }
    const enc = generateScenario(spec({ mission: "encounter", seed: 2 }), data, biomes, packs, { cards: [] });
    expect((enc.file.rules as { preRegistered?: unknown }).preRegistered).toBeUndefined();
  });
});

describe("夜のうちに始める(戦役の夜襲)", () => {
  it("darkStart を渡すと始めのターンが暗い時間になり、開始の時刻がその分早まる", () => {
    const day = generateScenario(spec({ mission: "attack-defense", seed: 3 }), data, biomes, packs, { cards: [] });
    const night = generateScenario(spec({ mission: "attack-defense", seed: 3 }), data, biomes, packs, { cards: [], darkStart: 4 });
    expect((night.file.rules as { darkTurns?: unknown }).darkTurns).toEqual([{ from: 1, to: 4 }]);
    expect((day.file.rules as { darkTurns?: unknown }).darkTurns).toBeUndefined();
    const hour = (g: typeof day) => (g.file.time as { startHour: number }).startHour;
    expect(hour(night)).toBe(Math.max(0, hour(day) - 4));
    const r = buildScenario(night.file, packs);
    if (!r.ok) throw new Error(r.errors.join("\n"));
    expect(r.value.ctx.scenario.darkTurns).toEqual([{ from: 1, to: 4 }]);
  });
});

describe("自動生成の戦場の航空司令部", () => {
  it("両陣営に同じ数の航空隊が入り、読めて航空の要請が通る", () => {
    const g = generateScenario(spec({ seed: 7 }), { ...data, cardsPerGame: [0, 0] as [number, number] }, biomes, packs);
    const forces = (g.file.rules as { airForces: unknown }).airForces as { side: string; squadrons: { aircraft: number }[] }[];
    expect(forces.map((f) => f.side).sort()).toEqual((g.file.sides as { id: string }[]).map((s) => s.id).sort());
    const sum = forces.map((f) => f.squadrons.reduce((a, q) => a + q.aircraft, 0));
    expect(sum[0]).toBe(sum[1]);
    const r = buildScenario(g.file, packs);
    if (!r.ok) throw new Error(r.errors.join("\n"));
    expect(r.value.ctx.scenario.airForces.length).toBe(2);
  });

  it("戦役の戦闘(noAirForces)には入れない", () => {
    const g = generateScenario(spec({ seed: 7 }), data, biomes, packs, { noAirForces: true });
    expect((g.file.rules as { airForces?: unknown }).airForces).toBeUndefined();
  });
});

describe("偶然の条件のカード", () => {
  for (const [id, card] of Object.entries(data.cards)) {
    it(`${id}(${card.name}):効き目がシナリオに入り、読めて1ターン解ける`, () => {
      const only = { ...data, cardsPerGame: [1, 1] as [number, number], cards: { [id]: card } };
      const mission = card.missions?.[0] ?? "encounter";
      const g = generateScenario(spec({ mission, seed: 4 }), only, biomes, packs);
      expect(g.cards.map((c) => c.id)).toEqual([id]);
      expect(String(g.file.description)).toContain(card.name);
      const r = buildScenario(g.file, packs);
      if (!r.ok) throw new Error(r.errors.join("\n"));
      const sc = r.value;
      const e = card.effect;
      const side = g.cards[0]!.side;
      if (e.type === "darkStart") expect(sc.ctx.scenario.darkTurns).toEqual([{ from: 1, to: e.turns }]);
      if (e.type === "weather") expect(sc.ctx.scenario.weather.initial).toBe(e.initial);
      if (e.type === "ground") expect(sc.ctx.scenario.weather.ground).toMatchObject({ mud: e.mud, snow: e.snow });
      if (e.type === "air") {
        // 航空司令部のある戦場では、引いた陣営の機数が倍
        const forces = (g.file.rules as { airForces: unknown }).airForces as { side: string; squadrons: { aircraft: number }[] }[];
        const total = (s: string) => forces.find((f) => f.side === s)!.squadrons.reduce((a, q) => a + q.aircraft, 0);
        const other = forces.find((f) => f.side !== side)!.side;
        expect(total(side)).toBe(total(other) * 2);
      }
      if (e.type === "entrench") expect(sc.units.some((u) => u.entrenchment >= e.level)).toBe(true);
      if (e.type === "ammo") expect(sc.units.filter((u) => u.side === side).every((u) => u.ammo <= e.level + 1e-9)).toBe(true);
      if (e.type === "delay") expect(sc.ctx.scenario.reinforcements.filter((x) => x.side === side && x.turn === e.turn).length).toBe(e.count);
      if (e.type === "mines") {
        // 守る側の陣地の前の地雷原。攻める側には見えない(knownBy は敵の陣営で知っている者)
        const obs = sc.start(4).obstacles ?? [];
        expect(obs.length).toBeGreaterThan(0);
        expect(obs.length).toBeLessThanOrEqual(e.maxFields);
        const def = obs[0]!.side;
        expect(obs.every((o) => o.side === def && o.kind === "minefield" && o.knownBy.length === 0)).toBe(true);
      }
      resolveTurn(sc.start(4), [], sc.ctx);
    });
  }

  it("塹壕線のカードは、守る側の陣地に塹壕線の地形を敷き、その上の部隊は陣地4のまま始まる(平地の上限1に下がらない)", () => {
    for (const mission of ["attack-defense", "breakthrough"]) {
      const g = generateScenario(spec({ mission, seed: 7 }), data, biomes, packs, { cards: ["dug-in"] });
      expect(g.map.map.legend.Z).toBe("trench");
      expect(g.map.map.rows.join("")).toContain("Z");
      const r = buildScenario(g.file, packs);
      if (!r.ok) throw new Error(r.errors.join("\n"));
      const st = r.value.start(1);
      const dug = st.units.filter((u) => u.entrenchment === 4);
      expect(dug.length).toBeGreaterThan(0);
      // 1ターン動かずにいても、塹壕線の上の陣地4は保たれる
      const next = resolveTurn(st, [], r.value.ctx).state;
      for (const u of dug) expect(next.units.find((x) => x.id === u.id)?.entrenchment ?? 0).toBeGreaterThanOrEqual(4);
    }
  });

  it("戦役の築城(fortify)は、坑道陣地も敷け、遭遇戦には効かない", () => {
    const fortify = { terrain: "cave", level: 5, fallbackLevel: 3, halfWidthM: 500 };
    const g = generateScenario(spec({ mission: "attack-defense", seed: 3 }), data, biomes, packs, { cards: [], fortify });
    expect(g.map.map.legend.Q).toBe("cave");
    const r = buildScenario(g.file, packs);
    if (!r.ok) throw new Error(r.errors.join("\n"));
    expect(r.value.start(1).units.some((u) => u.entrenchment === 5)).toBe(true);
    const enc = generateScenario(spec({ mission: "encounter", seed: 3 }), data, biomes, packs, { cards: [], fortify });
    expect(enc.map.map.legend.Q).toBeUndefined();
  });

  it("1戦に引く枚数は決まりの範囲で、同じ組(天候)のカードは重ならない", () => {
    for (let seed = 1; seed <= 30; seed++) {
      const g = generateScenario(spec({ seed }), data, biomes, packs);
      expect(g.cards.length).toBeLessThanOrEqual(data.cardsPerGame[1]);
      const groups = g.cards.map((c) => data.cards[c.id]!.group).filter(Boolean);
      expect(new Set(groups).size).toBe(groups.length);
    }
  });
});

describe("編成「1942年のガダルカナル」", () => {
  it("ジャングルで米海兵隊と日本陸軍の戦場を作れ、読み込める", () => {
    for (const mission of Object.keys(data.missions)) {
      const g = generateScenario(spec({ mission, biome: "jungle", era: "1942-guadalcanal", seed: 3 }), data, biomes, packs);
      const r = buildScenario(g.file, packs);
      if (!r.ok) throw new Error(`${mission}:\n${r.errors.join("\n")}`);
      const toes = new Set(r.value.units.map((u) => u.toe));
      expect(toes.has("usmc_infantry_battalion_1942")).toBe(true);
      expect([...toes].some((t) => t.startsWith("jp_infantry_battalion"))).toBe(true);
    }
  });
});

describe("編成「1944年のレイテ」", () => {
  it("ジャングルで米と日本の1944年の連隊の戦場を作れ、読み込める", () => {
    for (const mission of Object.keys(data.missions)) {
      const g = generateScenario(spec({ mission, biome: "jungle", era: "1944-leyte", seed: 4 }), data, biomes, packs);
      const r = buildScenario(g.file, packs);
      if (!r.ok) throw new Error(`${mission}:\n${r.errors.join("\n")}`);
      const toes = new Set(r.value.units.map((u) => u.toe));
      expect(toes.has("us-ir-1944")).toBe(true);
      expect(toes.has("jp-inf-regt-1944")).toBe(true);
    }
  });
});

describe("史実の地形の寄せ(戦役の地域)", () => {
  it("攻撃と防御は守る側の陣地の高地・町を目標にし、シナリオとして読める", () => {
    for (const seed of [1, 2, 3, 4]) {
      for (const attacker of [0, 1] as const) {
        const g = generateScenario(spec({ mission: "attack-defense", biome: "mountains", size: "m", seed }), data, biomes, packs, {
          attacker,
          widthScale: 1,
          cards: [],
          features: [
            { kind: "heights", name: "モンテ・カッシーノ" },
            { kind: "river", name: "ラピド川" },
          ],
        });
        const objs = (g.file as unknown as { rules: { objectives: { name: string; x: number }[] } }).rules.objectives;
        const hill = objs.find((o) => o.name === "モンテ・カッシーノ");
        expect(hill, `seed ${seed} attacker ${attacker}`).toBeDefined();
        const w = g.map.roles[0]!.length * 250;
        // 守る側(攻める側の反対)の半分
        expect(attacker === 0 ? hill!.x > w / 2 : hill!.x < w / 2).toBe(true);
        expect(buildScenario(g.file, packs).ok).toBe(true);
      }
    }
  });
  it("遭遇戦は真ん中に置く", () => {
    const g = generateScenario(spec({ mission: "encounter", size: "m", seed: 3 }), data, biomes, packs, { widthScale: 1, cards: [], features: [{ kind: "city", name: "スターリングラード" }] });
    const city = g.map.towns.find((t) => t.name === "スターリングラード")!;
    const w = g.map.roles[0]!.length * 250;
    expect(Math.abs(city.x / w - 0.5)).toBeLessThan(0.12);
    expect((g.file as unknown as { rules: { objectives: { name: string }[] } }).rules.objectives.some((o) => o.name === "スターリングラード")).toBe(true);
  });
});

describe("戦役の地域の史実の地形の並び(data/campaigns の terrain)", () => {
  // 戦役のデータから、地形の並びを書いた地域をみな集める
  const dir = new URL("../../../data/campaigns/", import.meta.url);
  const regions: { id: string; biome: string; era: string; terrain: unknown[] }[] = [];
  for (const f of readdirSync(dir)) {
    const c = JSON.parse(readFileSync(new URL(f, dir), "utf-8"));
    for (const [rid, r] of Object.entries(c.regions as Record<string, { biome: string; terrain?: unknown[] }>))
      if (r.terrain) regions.push({ id: `${c.id}:${rid}`, biome: r.biome, era: c.era, terrain: r.terrain });
  }
  it("どの並びでも、守る側の帯に名前の目標ができ、シナリオとして読めて1ターン解ける", () => {
    expect(regions.length).toBeGreaterThan(50);
    for (const r of regions) {
      const g = generateScenario(spec({ mission: "attack-defense", biome: r.biome, era: r.era, size: "m", seed: 7 }), data, biomes, packs, {
        attacker: 0,
        widthScale: 1,
        cards: [],
        features: r.terrain as never,
      });
      const named = (r.terrain as { kind: string; name?: string; at?: number }[]).filter((f) => f.name && f.kind !== "river" && f.kind !== "pass" && f.kind !== "forest" && (f.at ?? 0.68) >= 0.58);
      const objs = (g.file as unknown as { rules: { objectives: { name: string }[] } }).rules.objectives;
      for (const f of named) expect(objs.map((o) => o.name), `${r.id} ${f.name}`).toContain(f.name);
      const built = buildScenario(g.file, packs);
      expect(built.ok, r.id).toBe(true);
      if (built.ok) resolveTurn(built.value.start(1), [], built.value.ctx);
    }
  }, 120000);
});
