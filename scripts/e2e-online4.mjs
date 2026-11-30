import { chromium } from "playwright";
// 4人のオンライン対戦を画面で通す確認。先に pnpm dev で起動しておく。使い方: node scripts/e2e-online4.mjs [スクリーンショットの出力先] [2v2|4vcpu|nb2]
// nb2:バルジの戦い 北部(大地図)を2人で。米軍1人が4つのうち2つ、独軍1人が4つのうち1つを受け持ち、残りの指揮区分は味方の AI が動かす
// ザンクト・フィート(指揮区分つき)で部屋を作り、ほかの3人が席を選んで入り、4人がターン終了して1ターン進む。
// 仲間の受け持ちの部隊は見るだけ(命令の欄に「仲間の受け持ち」)。地図と一覧は指揮区分ごとに同じ系統の違う色
import { mkdirSync } from "node:fs";
const out = process.argv[2] ?? "test-results";
const mode = process.argv[3] ?? "2v2";
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium" }).catch(() => chromium.launch());
const logs = [];
const open = async () => {
  const ctx = await browser.newContext({ viewport: { width: 1300, height: 820 } });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => logs.push(`pageerror: ${e.message}`));
  await page.goto("http://localhost:5173/?menu=online");
  return page;
};
const nb = mode === "nb2";
const players = nb ? 2 : 4;
const pages = [];
for (let i = 0; i < players; i++) pages.push(await open());
const [a, b, c, d] = pages;

// 席の割り当て:2対2=米軍2人(2つずつ)・独軍2人、4人で AI と戦う=米軍の4つを1人1つ
const seats = nb
  ? [
      ["us", ["us-north", "us-center"]],
      ["de", ["de-1ss-pz"]],
    ]
  : mode === "4vcpu"
    ? [
        ["us", ["us-ccb7"]],
        ["us", ["us-ccb9"]],
        ["us", ["us-inf"]],
        ["us", ["us-north"]],
      ]
    : [
        ["us", ["us-ccb7", "us-ccb9"]],
        ["us", ["us-inf", "us-north"]],
        ["de", ["de-18vgd"]],
        ["de", ["de-62vgd", "de-fbb"]],
      ];

await a.getByTestId("online-scenario").selectOption(nb ? "northern-bulge-1944-12-16" : "st-vith-1944-12-20");
await a.getByTestId("online-side").selectOption(seats[0][0]);
await a.getByTestId("online-players").selectOption(String(players));
for (const cmd of seats[0][1]) await a.getByTestId(`online-command-${cmd}`).check();
await a.getByTestId("online-create").click();
const code = (await a.getByTestId("room-code").innerText()).trim();
console.log("room code:", code, "mode:", mode);

for (let i = 1; i < players; i++) {
  const p = pages[i];
  await p.getByTestId("online-code").fill(code);
  await p.getByTestId("online-pick-seat").click();
  await p.getByTestId("online-seat-pick").waitFor({ timeout: 5000 });
  await p.getByTestId("online-seat-side").selectOption(seats[i][0]);
  for (const cmd of seats[i][1]) await p.getByTestId(`online-seat-command-${cmd}`).check();
  if (i === players - 2) await a.screenshot({ path: `${out}/online4-01-lobby.png` });
  await p.getByTestId("online-seat-join").click();
}
for (const p of pages) await p.getByTestId("end-turn").waitFor({ timeout: 20000 });
console.log("A:", (await a.locator(".topbar").innerText()).replace(/\n/g, " | "));
// 指揮区分の色の凡例(自分の受け持ちは陣営の色、仲間は同じ系統の違う色)
console.log("A legend:", (await a.getByTestId("command-legend").innerText()).replace(/\n/g, " / "));

// A の一覧で、仲間の受け持ちの部隊を選ぶと「見るだけ」
// nb2 では、人の座らない米軍の指揮区分(南)の部隊は AI が動かす
const ally = nb ? "us-106-422" : mode === "4vcpu" ? "us-424" : "us-cca7";
await a.getByTestId(`unit-${ally}`).click();
await a.getByTestId("unit-ally").waitFor({ timeout: 5000 });
console.log("A ally panel:", await a.getByTestId("unit-ally").innerText());
await a.screenshot({ path: `${out}/online4-02-ally.png` });

const last = pages[players - 1];
for (const p of pages.slice(0, players - 1)) await p.getByTestId("end-turn").click();
await last.getByText("命令済み").first().waitFor({ timeout: 5000 });
console.log("last sees:", await last.getByTestId("room-status").innerText());
await last.getByTestId("end-turn").click();
for (const p of pages) {
  await p.getByText("再生を飛ばす").waitFor({ timeout: 60000 });
  await p.getByText("再生を飛ばす").click();
  await p.getByTestId("end-turn").waitFor({ timeout: 30000 });
}
console.log("A turn 2:", (await a.locator(".topbar").innerText()).replace(/\n/g, " | "));
await a.screenshot({ path: `${out}/online4-03-turn2.png` });
console.log("browser logs:", logs.join("\n") || "(none)");
await browser.close();
