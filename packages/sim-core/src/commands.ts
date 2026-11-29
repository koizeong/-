/**
 * 指揮区分(ユーザー判断:オンライン対戦で1つの陣営を何人かで分けて受け持つ)。シナリオの commands から、部隊がどの指揮区分に入るかを決める。
 * ルールには効かない(誰が命令を出せるかを決めるだけ)。
 */

export interface CommandDef {
  id: string;
  side: string;
  name: string;
  formations: readonly string[];
  units: readonly string[];
}

interface ScenarioLike {
  sides: readonly { id: string; name: string }[];
  commands?: readonly CommandDef[];
  formations?: Readonly<Record<string, { side: string; parent?: string | undefined; units: readonly string[] }>>;
}

/** 陣営の指揮区分(書かれていなければ、陣営まるごと1つ。ID は陣営の ID) */
export function sideCommands(def: ScenarioLike, side: string): CommandDef[] {
  const list = (def.commands ?? []).filter((c) => c.side === side);
  if (list.length) return [...list];
  const s = def.sides.find((x) => x.id === side);
  return s ? [{ id: side, side, name: s.name, formations: [], units: [] }] : [];
}

/** 分遣・艦載の航空隊(ID~番号、艦~fp)は元の部隊の指揮区分に入る */
function baseId(unitId: string): string {
  const i = unitId.indexOf("~");
  return i < 0 ? unitId : unitId.slice(0, i);
}

/** 部隊の指揮区分の ID(部隊 units → 上級部隊を下から上へ → 陣営の最初の指揮区分) */
export function unitCommand(def: ScenarioLike, unitId: string, side: string): string {
  const cmds = sideCommands(def, side);
  const id = baseId(unitId);
  const direct = cmds.find((c) => c.units.includes(id));
  if (direct) return direct.id;
  const fs = def.formations ?? {};
  // 部隊を隷下に持つ上級部隊から、上へたどる(いちばん近い上級部隊を持つ指揮区分)
  for (const [fid, f] of Object.entries(fs)) {
    if (f.side !== side || !f.units.includes(id)) continue;
    let cur: string | undefined = fid;
    for (let depth = 0; cur !== undefined && depth < 16; depth++) {
      const hit = cmds.find((c) => c.formations.includes(cur!));
      if (hit) return hit.id;
      cur = fs[cur]?.parent;
    }
  }
  return cmds[0]?.id ?? side;
}

/** 指揮区分の ID の集まりが受け持つ部隊か */
export function inCommands(def: ScenarioLike, unitId: string, side: string, commands: ReadonlySet<string> | readonly string[]): boolean {
  const set = commands instanceof Set ? commands : new Set(commands);
  return set.has(unitCommand(def, unitId, side));
}
