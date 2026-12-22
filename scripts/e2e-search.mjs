import { chromium } from "playwright";
// 経路の索敵・区域の索敵を画面で通す確認。先に pnpm dev で起動しておく。使い方: node scripts/e2e-search.mjs [スクリーンショットの出力先]
// 試験の海戦 → 索敵機に「経路の索敵」:Shift+クリックで経由点を2つ・遠すぎる経由点は弾く・海を押して終わり → 戦闘機を区域の索敵?(索敵機の残り)
// → 艦攻に「区域の索敵」:海を押したまま引いて円 → 1ターン
import { mkdirSync } from "node:fs";
const out = process.argv[2] ?? "test-results";
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium" }).catch(() => chromium.launch());
const page = await browser.newPage({ viewport: { width: 1400, height: 860 } });
const logs = [];
page.on("pageerror", (e) => logs.push(`pageerror: ${e.message}`));
const fail = (msg) => {
  console.error("NG:", msg);
  process.exitCode = 1;
};
await page.goto("http://localhost:5173/?scenario=test-naval&side=w&seed=1");
await page.getByTestId("end-turn").waitFor({ timeout: 15000 });
const map = await page.getByTestId("map").boundingBox();
const at = (fx, fy) => ({ x: map.x + map.width * fx, y: map.y + map.height * fy });
const toList = () => page.getByTestId("side-tab-units").click();

// 1. 索敵機:経路の索敵
await toList();
await page.getByTestId("unit-w-vs").click();
await page.getByTestId("air-controls").waitFor({ timeout: 5000 });
await page.getByTestId("mission-routeSearch").click();
for (const [fx, fy] of [[0.6, 0.25], [0.8, 0.35]]) {
  const p = at(fx, fy);
  await page.keyboard.down("Shift");
  await page.mouse.click(p.x, p.y);
  await page.keyboard.up("Shift");
}
let p = at(0.8, 0.7);
await page.mouse.click(p.x, p.y);
const plan = await page.getByTestId("air-plan").innerText();
console.log("経路の索敵:", plan.replace(/\n/g, " / "));
if (!plan.includes("経由点 2つ")) fail(`経由点が命令に入っていない: ${plan}`);
if (!plan.includes("航続の余り")) fail(`航続の余りが出ていない: ${plan}`);
await page.screenshot({ path: `${out}/search-route.png` });

// 2. 艦攻:区域の索敵(押したまま引いて円)
await toList();
await page.getByTestId("unit-w-vb").click();
await page.getByTestId("air-controls").waitFor({ timeout: 5000 });
if (!(await page.getByTestId("mission-areaSearch").count())) fail("区域の索敵の札がない");
else {
  await page.getByTestId("mission-areaSearch").click();
  const c = at(0.75, 0.5);
  const e = at(0.82, 0.5);
  await page.mouse.move(c.x, c.y);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(c.x + ((e.x - c.x) * i) / 8, c.y);
  await page.mouse.up();
  const plan2 = await page.getByTestId("air-plan").innerText();
  console.log("区域の索敵:", plan2.replace(/\n/g, " / "));
  if (!plan2.includes("区域の索敵")) fail(`区域の索敵の命令が出ていない: ${plan2}`);
  await page.screenshot({ path: `${out}/search-area.png` });
}

// 3. 1ターン
await page.getByTestId("end-turn").click();
const ok = page.locator(".modal button.primary");
if (await ok.count()) await ok.first().click().catch(() => {});
await page.getByTestId("end-turn").waitFor({ timeout: 90000 }).catch(async () => {
  const skip = page.getByTestId("skip-replay");
  if (await skip.count()) await skip.click();
  await page.getByTestId("end-turn").waitFor({ timeout: 60000 });
});
const rej = await page.locator(".rejected, [data-testid=rejected]").allInnerTexts().catch(() => []);
if (rej.join("").includes("索敵")) fail(`弾かれた: ${rej.join(" ")}`);
await page.screenshot({ path: `${out}/search-turn.png` });
if (logs.length) fail(logs.join("\n"));
await browser.close();
console.log(process.exitCode ? "NG" : "OK");
