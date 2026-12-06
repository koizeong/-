import { useEffect, useState } from "react";
import type { GameVersion } from "@brigade/protocol";

/**
 * 版のチェックサム(ユーザー判断 2026-12):この画面のビルドに埋めたプログラムの版(vite.config.ts の define)と、
 * ゲームサーバーの版(GET /api/version)。オンライン対戦の部屋に入るときに画面のプログラムの版を送り、違えば入れない
 */
declare const __BRIGADE_BUILD__: { version: string; program: string };

export const clientBuild: { version: string; program: string } = typeof __BRIGADE_BUILD__ === "undefined" ? { version: "?", program: "" } : __BRIGADE_BUILD__;

/** 部屋に入るときに送るプログラムの版。開発用の起動(pnpm dev)では送らない(ソースを直すとゲームサーバーだけ読み直すので食い違う) */
export const programForRoom: string | undefined = import.meta.env.DEV || !clientBuild.program ? undefined : clientBuild.program;

let cached: Promise<GameVersion | null> | null = null;

/** ゲームサーバーの版 */
export function fetchGameVersion(): Promise<GameVersion | null> {
  cached ??= fetch("/api/version")
    .then((r) => (r.ok ? (r.json() as Promise<GameVersion | null>) : null))
    .catch(() => null);
  return cached;
}

export function useGameVersion(): GameVersion | null {
  const [v, setV] = useState<GameVersion | null>(null);
  useEffect(() => {
    let live = true;
    void fetchGameVersion().then((x) => live && setV(x));
    return () => {
      live = false;
    };
  }, []);
  return v;
}

/** 版の短い書き方(版 0.1.0・P1a2b3c4・D5e6f7a8) */
export function versionLabel(v: GameVersion): string {
  return `版 ${v.version}・P${v.program}・D${v.data}${v.mods ? `・M${v.mods}` : ""}`;
}
