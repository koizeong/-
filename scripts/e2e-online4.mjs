import { chromium } from "playwright";
// 4人のオンライン対戦を画面で通す確認。先に pnpm dev で起動しておく。使い方: node scripts/e2e-online4.mjs [スクリーンショットの出力先] [2v2|4vcpu]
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
const [a, b, c, d] = [await open(), await open(), await open(), await open()];

// 席の割り当て:2対2=米軍2人(2つずつ)・独軍2人、4人で AI と戦う=米軍の4つを1人1つ
const seats =
  mode === "4vcpu"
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

await a.getByTestId("online-scenario").selectOption("st-vith-1944-12-20");
await a.getByTestId("online-side").selectOption(seats[0][0]);
await a.getByTestId("online-players").selectOption("4");
for (const cmd of seats[0][1]) await a.getByTestId(`online-command-${cmd}`).check();
await a.getByTestId("online-create").click();
const code = (await a.getByTestId("room-code").innerText()).trim();
console.log("room code:", code, "mode:", mode);

const pages = [a, b, c, d];
for (let i = 1; i < 4; i++) {
  const p = pages[i];
  await p.getByTestId("online-code").fill(code);
  await p.getByTestId("online-pick-seat").click();
  await p.getByTestId("online-seat-pick").waitFor({ timeout: 5000 });
  await p.getByTestId("online-seat-side").selectOption(seats[i][0]);
  for (const cmd of seats[i][1]) await p.getByTestId(`online-seat-command-${cmd}`).check();
  if (i === 2) await a.screenshot({ path: `${out}/online4-01-lobby.png` });
  await p.getByTestId("online-seat-join").click();
}
for (const p of pages) await p.getByTestId("end-turn").waitFor({ timeout: 20000 });
console.log("A:", (await a.locator(".topbar").innerText()).replace(/\n/g, " | "));
// 指揮区分の色の凡例(自分の受け持ちは陣営の色、仲間は同じ系統の違う色)
console.log("A legend:", (await a.getByTestId("command-legend").innerText()).replace(/\n/g, " / "));

// A の一覧で、仲間の受け持ちの部隊を選ぶと「見るだけ」
const ally = mode === "4vcpu" ? "us-424" : "us-cca7";
await a.getByTestId(`unit-${ally}`).click();
await a.getByTestId("unit-ally").waitFor({ timeout: 5000 });
console.log("A ally panel:", await a.getByTestId("unit-ally").innerText());
await a.screenshot({ path: `${out}/online4-02-ally.png` });

for (const p of pages.slice(0, 3)) await p.getByTestId("end-turn").click();
await d.getByText("命令済み").first().waitFor({ timeout: 5000 });
console.log("D sees:", await d.getByTestId("room-status").innerText());
await d.getByTestId("end-turn").click();
for (const p of pages) {
  await p.getByText("再生を飛ばす").waitFor({ timeout: 60000 });
  await p.getByText("再生を飛ばす").click();
  await p.getByTestId("end-turn").waitFor({ timeout: 30000 });
}
console.log("A turn 2:", (await a.locator(".topbar").innerText()).replace(/\n/g, " | "));
await a.screenshot({ path: `${out}/online4-03-turn2.png` });
console.log("browser logs:", logs.join("\n") || "(none)");
await browser.close();
