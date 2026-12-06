import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { appVersion, programHash } from "../../scripts/program-hash.mjs";

export default defineConfig({
  plugins: [react()],
  // 版のチェックサム:ビルドした画面のプログラムの版(オンライン対戦の部屋の入り口でゲームサーバーと照らす)
  define: { __BRIGADE_BUILD__: JSON.stringify({ version: appVersion(), program: programHash() }) },
  // ゲームの画面(index.html)・装備編成(develop.html)・地図の生成(generator.html)。
  // 編制エディター(editor.html)は data/ を書き換える開発用の道具なので、開発用の起動(pnpm dev)でだけ使い、ビルドには入れない
  build: { rollupOptions: { input: { main: "index.html", develop: "develop.html", generator: "generator.html" } } },
  server: {
    port: 5173,
    // LAN=1 pnpm dev で、同じネットワークのほかのマシンから開けるようにする(オンライン対戦)
    host: process.env.LAN === "1",
    // ゲームサーバー(WebSocket)へ中継する
    proxy: {
      "/ws": { target: "ws://localhost:8787", ws: true, rewrite: (p) => p.replace(/^\/ws/, ""), xfwd: true },
      // 編制エディターの HTTP の口(パックの読み込みと保存)
      // xfwd:元の送り主を x-forwarded-for で渡す(編制エディターの保存は localhost からだけ。LAN=1 で公開しても守る)
      "/api": { target: "http://localhost:8787", xfwd: true },
    },
  },
});
