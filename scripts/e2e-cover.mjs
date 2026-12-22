// 制空の円をドラッグで引く画面の確かめ(CAP2):珊瑚海 5月8日の日本側
//   1) 翔鶴の戦闘機隊に「制空(交代)」を選び、海を押したまま 30km 引く → 半径 30km の円と厚さ
//   2) 瑞鶴の戦闘機隊で瑞鶴の印から 40km 引く → 守る範囲 40km の上空直衛
//   3) 翔鶴の第2戦闘機隊に「制空(全力)」を選び、海を押しただけ → 「詳しく」の半径(20km)の円
//   4) ターンを終えて、飛んでいる隊の欄に厚さが出る
// 使い方:pnpm dev を起動して node scripts/e2e-cover.mjs [出力先]
import { chromium } from "playwright";
import { mkdirSync, readFileSync } from "node:fs";
const out = process.argv[2] ?? "/tmp/claude-0/s/296488944058/scratchpad/cover";
mkdirSync(out, { recursive: true });
const sc = JSON.parse(readFileSync("data/scenarios/coral-sea-1942-05-08.json", "utf8"));
const W = sc.map.rows[0].length * sc.map.cellSizeM, H = sc.map.rows.length * sc.map.cellSizeM;
const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium" });
const page = await browser.newPage({ viewport: { width: 1400, height: 860 } });
const logs = [];
page.on("pageerror", (e) => logs.push(`pageerror: ${e.message}`));
const fail = (m) => { console.error("NG:", m); process.exitCode = 1; };
await page.goto("http://localhost:5173/?scenario=coral-sea-1942-05-08&side=jp&seed=1");
await page.getByTestId("end-turn").waitFor({ timeout: 20000 });
const box = await page.getByTestId("map").boundingBox();
const scale = Math.min(box.width / W, box.height / H) * 0.95;
const at = (x, y) => ({ x: box.x + box.width / 2 + (x - W / 2) * scale, y: box.y + box.height / 2 - (y - H / 2) * scale });
const dragOn = async (from, to) => {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(from.x + ((to.x - from.x) * i) / 8, from.y + ((to.y - from.y) * i) / 8);
  await page.waitForTimeout(100);
  await page.screenshot({ path: `${out}/dragging-${Math.round(from.x)}.png` });
  await page.mouse.up();
};
const pick = async (id) => {
  await page.getByTestId("side-tab-units").click();
  await page.getByTestId(`unit-${id}`).click();
};
// 1) 制空(交代)を 30km
await pick("jp-shokaku-vf");
await page.getByTestId("mission-patrol").click();
await dragOn(at(250000, 300000), at(280000, 300000));
let txt = await page.getByTestId("air-controls").innerText();
console.log("--- 1\n" + txt);
if (!/制空の円 半径 (29|30|31)km・厚さ/.test(txt)) fail("制空(交代)の円の半径・厚さが出ない");
// 2) 瑞鶴の印から 40km 引いて上空直衛
await pick("jp-zuikaku-vf");
const zk = sc.units.find((u) => u.id === "jp-zuikaku");
await dragOn(at(zk.x, zk.y), at(zk.x + 40000, zk.y));
txt = await page.getByTestId("air-controls").innerText();
console.log("--- 2\n" + txt);
if (!/制空の円 半径 (39|40|41)km/.test(txt) || !txt.includes("上空直衛")) fail("上空直衛の守る範囲が出ない");
// 3) 制空(全力)を押しただけ
await pick("jp-shokaku-vf2");
await page.getByTestId("mission-sweep").click();
const c = at(300000, 280000);
await page.mouse.click(c.x, c.y);
txt = await page.getByTestId("air-controls").innerText();
console.log("--- 3\n" + txt);
if (!/制空の円 半径 20km/.test(txt) || !txt.includes("制空(全力)")) fail("制空(全力)の押しただけの円が出ない");
await page.screenshot({ path: `${out}/orders.png` });
await page.getByTestId("end-turn").click();
await page.waitForFunction(() => !document.querySelector('[data-testid="end-turn"]')?.hasAttribute("disabled"), null, { timeout: 60000 });
await page.waitForTimeout(12000);
await pick("jp-shokaku-vf2");
txt = await page.getByTestId("air-controls").innerText();
console.log("--- turn1\n" + txt);
if (!txt.includes("厚さ")) fail("飛んでいる隊の欄に厚さが出ない");
await page.screenshot({ path: `${out}/turn1.png` });
console.log("rejected-mentions", await page.locator("text=弾かれ").count());
console.log(logs.join("\n"));
await browser.close();
