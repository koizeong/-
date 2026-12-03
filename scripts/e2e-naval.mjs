import { chromium } from "playwright";
// 海戦を画面で通す確認。先に pnpm dev で起動しておく。使い方: node scripts/e2e-naval.mjs [スクリーンショットの出力先]
// 試験の海戦 → 空母の戦隊は輪形陣 → 巡洋艦の戦隊を単横陣・全速・一斉回頭で前へ、駆逐艦を1隻切り離す → 索敵機を出す → 戦闘機を上空直衛に → 1ターン(途中で止まれば続ける) → 切り離した艦を戻す → 任務部隊の警戒航行序列で1ターン → 任務部隊の欄・基準の戦隊の欄から隷下の戦隊を選ぶ → 分離で1ターン
import { mkdirSync } from "node:fs";
const out = process.argv[2] ?? "test-results";
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium" }).catch(() => chromium.launch());
const page = await browser.newPage({ viewport: { width: 1400, height: 860 } });
const logs = [];
page.on("console", (m) => logs.push(`${m.type()}: ${m.text()}`));
page.on("pageerror", (e) => logs.push(`pageerror: ${e.message}`));
const fail = (msg) => {
  console.error("NG:", msg);
  process.exitCode = 1;
};
await page.goto("http://localhost:5173/?scenario=test-naval&side=w&seed=1");
await page.getByTestId("end-turn").waitFor({ timeout: 15000 });
const map = await page.getByTestId("map").boundingBox();

// 1. 空母の戦隊:輪形陣(はじめから輪形陣)を確かめる
// 自軍の一覧は戦隊ごとにまとまっている(艦は畳んである)
if (await page.getByTestId("unit-w-dd1").count()) fail("戦隊の艦が畳まれていない");
// 部隊を選ぶと右の欄は「命令」のタブになる。一覧を触る前に「自軍の一覧」のタブへ
const toList = () => page.getByTestId("side-tab-units").click();
await page.locator('[data-testid="fleet-sq-w-cvg"] .fleet-row').click();
await page.getByTestId("squadron-controls").waitFor({ timeout: 5000 });
if (!(await page.getByTestId("naval-ring").getAttribute("class"))?.includes("on")) fail("空母の戦隊が輪形陣になっていない");

// 2. 巡洋艦の戦隊:単横陣・全速・一斉回頭にして、海を押して前へ
// 戦隊の2番艦を押すと、先導の艦(w-ca1)が選ばれる(命令は戦隊に出す)
await toList();
await page.getByTestId("fleet-fold-w-crudiv").click();
await page.getByTestId("unit-w-ca2").click();
const picked = await page.getByTestId("unit-panel").innerText();
if (!picked.includes("旗艦 ca1")) fail(`2番艦を押しても先導の艦(戦隊)が選ばれない: ${picked.slice(0, 120)}`);
await page.getByTestId("naval-line_abreast").click();
await page.getByTestId("sea-speed-flank").click();
await page.getByTestId("sea-turn-together").click();
// 反応:敵の艦が見えたら交戦(ターンは止まらないので、敵が現れたときの動きを決めておく)
await page.getByTestId("sea-reaction").selectOption("engage");
await page.mouse.click(map.x + map.width * 0.35, map.y + map.height * 0.5);
// 駆逐艦 dd8 を切り離す
await page.getByTestId("sea-detach-w-dd8").click();

// 3. 索敵機:海を押して索敵
await toList();
await page.getByTestId("unit-w-vs").click();
await page.getByTestId("air-controls").waitFor({ timeout: 5000 });
await page.mouse.click(map.x + map.width * 0.85, map.y + map.height * 0.5);
const note = await page.getByTestId("air-controls").innerText();
if (!note.includes("索敵")) fail(`索敵の命令が出ていない: ${note}`);

// 4. 戦闘機:空母の戦隊の上空直衛
await toList();
await page.getByTestId("unit-w-vf").click();
// 直衛は戦隊・任務部隊の上に出せる。半分の機数だけ出す
await page.getByTestId("air-send").fill("6");
await page.getByTestId("cap-w-cvg").click();
// 反応:敵機が来たら迎撃(直衛に出さなかった残りの機)
await toList();
await page.getByTestId("unit-w-vb").click();
await page.getByTestId("air-reaction-strike").check();
const cap0 = await page.getByTestId("air-reaction").innerText();
if (!cap0.includes("空母")) fail(`攻撃隊の反応が出ていない: ${cap0}`);
await toList();
await page.getByTestId("unit-w-vf").click();
const cap = await page.getByTestId("air-plan").innerText();
if (!cap.includes("6機を分けて") || !cap.includes("帰着")) fail(`直衛の見込みが出ていない: ${cap}`);
await page.screenshot({ path: `${out}/naval-orders.png` });

// 5. 1ターン進める(海戦のターンは出来事で途中で止まる。止まれば命令はそのままで続ける)
for (let i = 0; i < 6; i++) {
  await page.getByTestId("end-turn").click();
  await page.waitForFunction(() => document.body.innerText.includes("再生を飛ばす"), null, { timeout: 60000 }).catch(() => {});
  await page.waitForFunction(() => !document.querySelector('[data-testid="end-turn"]')?.hasAttribute("disabled") && !document.body.innerText.includes("再生を飛ばす"), null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  const top = await page.locator("header.topbar").innerText();
  if (top.includes("ターン 2")) break;
  console.log("途中で止まった:", top.replace(/\n/g, " ").slice(0, 160));
}
await toList();
await page.getByTestId("unit-w-vs").click();
const vs = await page.getByTestId("unit-panel").innerText();
console.log("索敵機:", vs.split("\n").slice(0, 3).join(" / "));
await toList();
await page.locator('[data-testid="fleet-sq-w-crudiv"] .fleet-row').click();
const ca = await page.getByTestId("unit-panel").innerText();
if (!ca.includes("単横陣")) fail(`巡洋艦の戦隊が単横陣になっていない: ${ca.slice(0, 200)}`);
await page.screenshot({ path: `${out}/naval-turn2.png` });
// 切り離した dd8:押すと dd8 の1隻の戦隊が選ばれ、「元の戦隊に戻す」が出る
await toList();
await page.locator('[data-testid="fleet-sq-w-dd8"] .fleet-row').click();
await page.getByTestId("sea-rejoin").click();
// 6. 任務部隊:警戒航行序列・基準は巡洋艦の戦隊 → 1ターン → 空母の戦隊が持ち場につく
await toList();
await page.getByTestId("tf-open-w-tf").click();
await page.getByTestId("tf-disposition-cruising").click();
await page.getByTestId("tf-guide").selectOption("w-crudiv");
await page.getByTestId("end-turn").click();
await page.waitForFunction(() => document.querySelector('[data-testid="tf-member-w-cvg"]')?.textContent?.includes("持ち場"), null, { timeout: 90000 }).catch(() => {});
const tfText = await page.getByTestId("tf-controls-w-tf").innerText().catch(() => "");
if (!tfText.includes("持ち場")) fail(`任務部隊の持ち場についていない: ${tfText.slice(0, 200)}`);
await page.screenshot({ path: `${out}/naval-taskforce.png` });
// 6の2. 任務部隊の欄から隷下の空母の戦隊を選び(地図では基準の戦隊しか選べない)、持ち場のまま撃ち方を変える。基準の戦隊の欄からは隷下へ
await toList();
await page.getByTestId("tf-order-w-cvg").click();
const member = await page.getByTestId("squadron-controls").innerText().catch(() => "");
if (!member.includes("持ち場")) fail(`任務部隊の欄から隷下の戦隊を選べない: ${member.slice(0, 160)}`);
await page.getByTestId("sq-to-guide").click();
if (!(await page.getByTestId("sq-tf-members").count())) fail("基準の戦隊の欄に隷下への指示が出ない");
await page.getByTestId("sq-tf-members").getByTestId("tf-order-w-cvg").click();
if (!(await page.getByTestId("sq-on-station").count())) fail("基準の戦隊の欄から隷下の戦隊を選べない");
// 7. 分離:空母の戦隊を任務部隊から外す → 1ターン → 任務部隊は解けて「独立の戦隊」に並ぶ
await toList();
await page.getByTestId("tf-separate-w-cvg").check();
await page.getByTestId("end-turn").click();
await page.waitForFunction(() => document.body.innerText.includes("独立の戦隊"), null, { timeout: 90000 }).catch(() => {});
await toList();
if (!(await page.getByTestId("fleet-list").innerText()).includes("独立の戦隊")) fail("分離した空母の戦隊が独立の戦隊になっていない");
const errs = logs.filter((l) => l.startsWith("pageerror") || l.startsWith("error"));
if (errs.length) fail(errs.join("\n"));
console.log(process.exitCode ? "NG" : "OK");
await browser.close();
