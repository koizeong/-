// 攻撃の仕方を兵装の欄で選ぶ確かめ(珊瑚海 5月8日の日本側 → 翔鶴の艦攻隊 → 任務の札に雷撃などがない → 兵装の欄で水平爆撃(積み替え)
// → 敵を押して命令 → 攻撃隊の「詳しく」の攻撃の仕方)。pnpm dev で起動した状態で
import { chromium } from "playwright";
import { mkdirSync, readFileSync } from "node:fs";
const out = process.argv[2] ?? "/tmp/claude-0/s/296488944058/scratchpad/method";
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
await page.getByTestId("side-tab-units").click();
await page.getByTestId("unit-jp-shokaku-vt").click();
const cards = await page.getByTestId("air-missions").innerText();
console.log("任務:", cards);
for (const n of ["雷撃", "急降下爆撃", "水平爆撃"]) if (cards.includes(n)) fail(`任務の札に ${n} が残っている`);
const methods = await page.getByTestId("air-methods").innerText();
console.log("攻撃の仕方:", methods);
if (!methods.includes("水平爆撃")) fail("兵装の欄に水平爆撃がない");
await page.getByTestId("method-level").click();
const lex = sc.units.find((u) => u.id === "us-lexington");
const yk = sc.units.find((u) => u.id === "us-yorktown");
for (const u of [lex, yk]) {
  const t = at(u.x, u.y);
  await page.mouse.click(t.x, t.y);
  if (await page.getByTestId("air-plan").count()) break;
}
const plan = (await page.getByTestId("air-plan").count()) ? await page.getByTestId("air-plan").innerText() : "";
console.log(plan);
if (!plan.includes("水平爆撃")) fail(`命令が水平爆撃でない: ${plan}`);
await page.screenshot({ path: `${out}/method.png` });
// 攻撃隊の詳しく
await page.getByTestId("air-plan").getByText("取り消す").click();
await page.getByTestId("pkg-start").click();
await page.getByTestId("pkg-member-jp-shokaku-vb").check();
await page.getByTestId("pkg-draft").locator("summary").first().click();
const sel = page.getByTestId("pkg-mission-jp-shokaku-vt");
const opts = await sel.locator("option").allInnerTexts();
console.log("攻撃隊の攻撃の仕方:", opts.join(" / "));
if (!opts.some((o) => o.includes("急降下"))) fail("攻撃隊の詳しくに攻撃の仕方がない");
await page.screenshot({ path: `${out}/package.png` });
if (logs.length) fail(logs.join("\n"));
await browser.close();
