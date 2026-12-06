import { chromium } from "playwright";
// 足した手引き(海戦・航空支援と砲撃・工兵)を画面で最後近くまで進める確認。先に pnpm dev で起動しておく。
// 使い方: node scripts/e2e-tutorials.mjs [スクリーンショットの出力先]
import { mkdirSync } from "node:fs";
const out = process.argv[2] ?? "test-results";
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium" }).catch(() => chromium.launch());
const errs = [];
async function open(id) {
  const page = await b.newPage({ viewport: { width: 1400, height: 900 } });
  page.on("pageerror", (e) => errs.push(String(e)));
  await page.goto("http://localhost:5173/?menu=tutorials");
  await page.getByTestId(`tutorial-${id}`).click();
  await page.getByTestId("end-turn").waitFor({ timeout: 30000 });
  const box = await page.getByTestId("map").boundingBox();
  const W = 9750, H = 10000;
  const at = (p) => { const k = Math.min(box.width / W, box.height / H) * 0.95; return { x: box.x + box.width / 2 + (p.x - W / 2) * k, y: box.y + box.height / 2 - (p.y - H / 2) * k }; };
  const click = async (p) => { const q = at(p); await page.mouse.click(q.x, q.y); await page.waitForTimeout(400); };
  const title = async () => page.locator("[data-testid=tutorial] h4").innerText();
  const next = async () => { await page.getByTestId("tutorial-next").click(); };
  return { page, click, title, next };
}
{
  const { page, click, title, next } = await open("air-support");
  console.log("A1", await title()); await next();
  await page.getByTestId("side-tab-orders").click();
  console.log("A2", await title()); await next();
  console.log("A3", await title()); await page.getByTestId("air-request-recon-us-af").click(); await page.waitForTimeout(300);
  console.log("A4", await title()); await page.getByTestId("air-request-oncall-us-af").click(); await click({ x: 8000, y: 5125 });
  console.log("A5", await title()); await page.getByTestId("side-tab-units").click(); await page.getByTestId("unit-us-art").click(); await page.waitForTimeout(300);
  console.log("A6", await title()); await page.getByTestId("formation-deploy").click(); await page.waitForTimeout(300);
  console.log("A7", await title()); await page.getByTestId("side-tab-units").click(); await page.getByTestId("unit-us-rec").click(); await page.getByTestId("side-tab-orders").click(); await page.getByTestId("patrol").click(); await click({ x: 7000, y: 6000 });
  console.log("A8", await title()); await page.getByTestId("end-turn").click();
  await page.waitForFunction(() => document.querySelector("[data-testid=tutorial] h4")?.textContent === "要請の結果", null, { timeout: 90000 });
  console.log("A9", await title()); await next();
  console.log("A10", await title()); await page.getByTestId("side-tab-units").click(); await page.getByTestId("unit-us-art").click(); await page.getByTestId("side-tab-orders").click(); await page.getByTestId("fire-mission-us-art").click(); await click({ x: 6500, y: 5125 });
  console.log("A11", await title());
  await page.screenshot({ path: `${out}/tut-air.png` });
}
{
  const { page, click, title, next } = await open("engineers");
  console.log("E1", await title()); await next();
  console.log("E2", await title()); await page.getByTestId("side-tab-units").click(); await page.getByTestId("unit-us-eng").click(); await page.waitForTimeout(300);
  console.log("E3", await title()); await next();
  console.log("E4", await title()); await page.getByTestId("eng-mines").click(); await click({ x: 6000, y: 4400 }); await click({ x: 6000, y: 5900 });
  console.log("E5", await title());
  await page.screenshot({ path: `${out}/tut-eng.png` });
}
{
  const page = await b.newPage({ viewport: { width: 1400, height: 900 } });
  page.on("pageerror", (e) => errs.push(String(e)));
  await page.goto("http://localhost:5173/?menu=tutorials");
  await page.getByTestId("tutorial-savo-night").click();
  await page.getByTestId("end-turn").waitFor({ timeout: 30000 });
  const title = () => page.locator("[data-testid=tutorial] h4").innerText();
  const next = () => page.getByTestId("tutorial-next").click();
  const box = await page.getByTestId("map").boundingBox();
  const W = 80000, H = 60000;
  const toScreen = (p) => { const k = Math.min(box.width / W, box.height / H) * 0.95; return { x: box.x + box.width / 2 + (p.x - W / 2) * k, y: box.y + box.height / 2 - (p.y - H / 2) * k }; };
  console.log(1, await title()); await next();
  console.log(2, await title());
  await page.getByTestId("side-tab-units").click().catch(() => {});
  await page.locator('[data-testid="fleet-sq-jp-8f"] .fleet-row').click(); await page.waitForTimeout(300);
  console.log(3, await title()); await next();
  console.log(4, await title());
  let p = toScreen({ x: 34000, y: 33000 }); await page.mouse.click(p.x, p.y); await page.waitForTimeout(400);
  console.log(5, await title());
  await page.getByTestId("sea-speed-battle").click(); await page.waitForTimeout(300);
  console.log(6, await title());
  await page.getByTestId("sea-fire-band").click(); await page.waitForTimeout(300);
  console.log(7, await title());
  p = toScreen({ x: 39233, y: 35267 }); await page.mouse.click(p.x, p.y); await page.waitForTimeout(400);
  console.log(8, await title());
  await page.screenshot({ path: `${out}/tut-savo.png` });
}
console.log("errors", errs);
if (errs.length) process.exitCode = 1;
await b.close();
