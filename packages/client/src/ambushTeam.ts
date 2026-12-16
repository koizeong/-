import type { ScenarioInfo } from "@brigade/protocol";

type Vec2 = { x: number; y: number };

/** 地図の位置の地形 ID(行は北から並ぶ。sim-core の TerrainMap と同じ升の決め方) */
export function terrainIdAt(info: ScenarioInfo, p: Vec2): string | undefined {
  const rows = info.map.rows;
  const size = info.map.cellSizeM;
  const cols = [...(rows[0] ?? "")].length;
  const col = Math.min(cols - 1, Math.max(0, Math.floor(p.x / size)));
  const rowFromSouth = Math.min(rows.length - 1, Math.max(0, Math.floor(p.y / size)));
  const ch = [...(rows[rows.length - 1 - rowFromSouth] ?? "")][col];
  return ch === undefined ? undefined : info.map.legend[ch];
}

/** 伏撃班を出せる地点か。だめなら理由(サーバーも同じことを確かめる) */
export function ambushTeamPointError(info: ScenarioInfo, from: Vec2, p: Vec2): string | null {
  const rule = info.ambushTeam;
  if (!rule) return "この時代のルールでは伏撃班を出せません";
  if (Math.hypot(p.x - from.x, p.y - from.y) > rule.rangeM) return `部隊から ${(rule.rangeM / 1000).toFixed(1)}km の内で選んでください`;
  const t = terrainIdAt(info, p);
  if (!t || !rule.coverTerrains.includes(t)) return "隠れられる地形(森・町など)を選んでください";
  return null;
}
