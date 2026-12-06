// 版のチェックサム:プログラムとデータの中身からハッシュを作る(版の違いを見分ける。改ざん防止ではない)。
// ゲームサーバー(開発・本番)・Vite の設定・デスクトップ版のビルドで共通に使う。
// 改行は LF にそろえて読む(Windows の取り出しで CRLF になっても同じ値になるように)。
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

export const repoRoot = fileURLToPath(new URL("../", import.meta.url));

/** プログラムに数えるパッケージ(試験は入れない) */
const PROGRAM_DIRS = ["sim-core", "ai", "campaign", "generator", "protocol", "server", "client"].map((p) => `packages/${p}/src`);
const TEXT = /\.(ts|tsx|mts|mjs|js|cjs|css|html|json|ya?ml|md|txt|svg)$/i;

function listFiles(dir) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const name of readdirSync(dir)) {
    if (name.startsWith(".") || name === "node_modules") continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...listFiles(p));
    else out.push(p);
  }
  return out;
}

/** フォルダの並びの中身のハッシュ(16進8桁)。パスは base からの相対で、区切りは / */
export function hashDirs(dirs, base = repoRoot) {
  const files = dirs.flatMap((d) => listFiles(d)).map((p) => ({ p, rel: relative(base, p).split(sep).join("/") }));
  files.sort((a, b) => (a.rel < b.rel ? -1 : a.rel > b.rel ? 1 : 0));
  const h = createHash("sha256");
  for (const f of files) {
    let body = readFileSync(f.p);
    if (TEXT.test(f.rel)) body = Buffer.from(body.toString("utf8").replace(/\r\n/g, "\n"), "utf8");
    h.update(f.rel).update("\0").update(String(body.length)).update("\0").update(body);
  }
  return h.digest("hex").slice(0, 8);
}

/** プログラムのハッシュ。ビルドで埋めた値(環境変数 BRIGADE_PROGRAM_HASH)があればそれを使う */
export function programHash() {
  const fixed = typeof process !== "undefined" ? process.env.BRIGADE_PROGRAM_HASH : undefined;
  if (fixed) return fixed;
  return hashDirs(PROGRAM_DIRS.map((d) => join(repoRoot, d)));
}

/** 版の名前(リポジトリの package.json の version)。ビルドで埋めた値(BRIGADE_APP_VERSION)があればそれ */
export function appVersion() {
  const fixed = typeof process !== "undefined" ? process.env.BRIGADE_APP_VERSION : undefined;
  if (fixed) return fixed;
  try {
    return JSON.parse(readFileSync(join(repoRoot, "package.json"), "utf8")).version ?? "0.0.0";
  } catch {
    return "0.0.0";
  }
}
