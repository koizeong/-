import { createHash } from "node:crypto";
import { dirname } from "node:path";
import type { GameVersion } from "@brigade/protocol";
import { appVersion, hashDirs, programHash } from "../../../scripts/program-hash.mjs";

/**
 * ゲームの版のチェックサム(ユーザー判断 2026-12):プログラムとデータの中身のハッシュで版の違いを見分ける。
 * 起動のときに1度だけ作り(boot)、記録・/api/version・オンライン対戦の部屋の入り口で使う。
 * 試験などで作っていなければ undefined(記録に build を書かず、部屋の入り口でも照らさない)
 */
let current: GameVersion | undefined;

export function computeGameVersion(dataDir: string, modDirs: readonly string[] = []): GameVersion {
  return {
    version: appVersion(),
    program: programHash(),
    data: hashDirs([dataDir], dataDir),
    ...(modDirs.length ? { mods: modsHash(modDirs) } : {}),
  };
}

/** シナリオパックの中身のハッシュ:パックごとに(フォルダの名前から下の中身で)ハッシュし、並べてもう一度 */
function modsHash(dirs: readonly string[]): string {
  const each = dirs.map((d) => hashDirs([d], dirname(d))).sort();
  return createHash("sha256").update(each.join(",")).digest("hex").slice(0, 8);
}

export function setGameVersion(v: GameVersion | undefined) {
  current = v;
}

export function gameVersion(): GameVersion | undefined {
  return current;
}

/** 画面から届いたプログラムの版がゲームサーバーと違えば、知らせる言葉(同じか、照らせなければ null) */
export function programMismatch(program: string | undefined): string | null {
  if (!program || !current || program === current.program) return null;
  return `ゲームの版が違うので入れません(この画面のプログラム ${program}、部屋のゲームサーバー ${current.program}・版 ${current.version})。画面を読み込み直すか、同じ版のゲームにそろえてください`;
}
