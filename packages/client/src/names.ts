/**
 * 部隊の表示名。作戦に書いた名前(戦闘の情報の unitNames)があればそれ、なければ ID から陣営の頭(us- など)を除いたもの。
 * 戦闘の情報を受け取ったときに setUnitNames で表を入れる(画面のどこからでも同じ名前を出すため)
 */
let names: Record<string, string> = {};

export function setUnitNames(n: Record<string, string> | undefined): void {
  names = n ?? {};
}

export function unitLabel(id: string): string {
  // 連隊・旅団から分けて出した伏撃班:「元の部隊 伏撃班」
  const a = /^(.*)~ambush$/.exec(id);
  if (a) return `${unitLabel(a[1]!)} 伏撃班`;
  // 航空隊から分けて出した隊(分遣):「元の隊 の分遣N」
  const m = /^(.*)~(\d+)$/.exec(id);
  if (m) return `${unitLabel(m[1]!)} 分遣${m[2]}`;
  return names[id] ?? id.replace(/^[a-z]+-/, "");
}
