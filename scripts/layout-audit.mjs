import { chromium } from "playwright";
// 画面の配置の確かめ(ユーザー判断 2026-11:一般的な PC の画面で、なるべくページ全体をスクロールさせない)。先に pnpm dev で起動しておく。
// 使い方: node scripts/layout-audit.mjs [出力先] [幅x高さ ...]
// 画面ごとに、ページ全体(.paper・body)がスクロールするか、どの部分が中でスクロールするかを出し、スクリーンショットを撮る。
// 「ページ:はみ出し」が 0 なら、メインの画面はいつも見えている(要素の多い一覧などは、その中だけスクロールする)
import { mkdirSync } from "node:fs";
const out = process.argv[2] ?? "test-results/layout";
const sizes = (process.argv.slice(3).length ? process.argv.slice(3) : ["1366x768", "1920x1080"]).map((s) => s.split("x").map(Number));
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium" }).catch(() => chromium.launch());
const base = "http://localhost:5173";

/** 画面の名前 → 開き方 */
const screens = {
  title: async (p) => p.goto(`${base}/`),
  scenarios: async (p) => p.goto(`${base}/?menu=scenarios`),
  briefing: async (p) => {
    await p.goto(`${base}/?menu=scenarios`);
    await p.getByText("バストーニュ攻防戦").first().click();
    await p.getByRole("button", { name: /この陣営で/ }).first().click();
    await p.locator(".briefing").waitFor();
  },
  generate: async (p) => p.goto(`${base}/?menu=generate`),
  campaign: async (p) => p.goto(`${base}/?menu=campaign`),
  campaignMap: async (p) => {
    await p.goto(`${base}/?menu=campaign`);
    await p.evaluate(() => localStorage.removeItem("brigade:campaigns"));
    await p.goto(`${base}/?menu=campaign`);
    await p.getByTestId("campaign-start-exercise-river-blue").click();
    await p.getByTestId("campaign-map").waitFor({ timeout: 15000 });
  },
  war: async (p) => p.goto(`${base}/?menu=war`),
  warMap: async (p) => {
    await p.goto(`${base}/?menu=war`);
    await p.evaluate(() => localStorage.removeItem("brigade.war.v1"));
    await p.goto(`${base}/?menu=war`);
    await p.getByTestId("war-start-ax").first().click();
    await p.waitForTimeout(1500);
  },
  catalog: async (p) => p.goto(`${base}/?menu=catalog`),
  continue: async (p) => p.goto(`${base}/?menu=continue`),
  online: async (p) => p.goto(`${base}/?menu=online`),
  tutorials: async (p) => p.goto(`${base}/?menu=tutorials`),
  packs: async (p) => p.goto(`${base}/?menu=packs`),
  credits: async (p) => p.goto(`${base}/?menu=credits`),
  battle: async (p) => {
    await p.goto(`${base}/?scenario=bastogne-1944-12&side=us&seed=3`);
    await p.getByTestId("end-turn").waitFor({ timeout: 30000 });
  },
  result: async (p) => {
    await p.goto(`${base}/?scenario=test-symmetric&side=us&seed=1`);
    for (let i = 0; i < 12; i++) {
      if (await p.getByTestId("result-screen").isVisible().catch(() => false)) break;
      await p.getByTestId("end-turn").click({ timeout: 30000 });
      await p.getByText("再生を飛ばす").click({ timeout: 30000 });
    }
    await p.getByTestId("result-screen").waitFor({ timeout: 30000 });
  },
  develop: async (p) => p.goto(`${base}/develop.html`),
  editor: async (p) => p.goto(`${base}/editor.html`),
  generator: async (p) => p.goto(`${base}/generator.html`),
};
const only = process.env.SCREENS?.split(",");

for (const [w, h] of sizes) {
  console.log(`== ${w}x${h}`);
  for (const [name, open] of Object.entries(screens)) {
    if (only && !only.includes(name)) continue;
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    try {
      await open(page);
      await page.waitForTimeout(1500);
      const r = await page.evaluate(() => {
        const desc = (el) => el.tagName.toLowerCase() + (el.id ? `#${el.id}` : "") + (typeof el.className === "string" && el.className ? "." + el.className.trim().split(/\s+/).slice(0, 2).join(".") : "");
        // ページ全体:文書と、画面いっぱいの入れ物(.paper・.app)のはみ出し
        const doc = document.scrollingElement;
        const pageOver = Math.max(0, doc.scrollHeight - doc.clientHeight);
        const tops = [...document.querySelectorAll("#root > *, .paper, .app")].filter((e) => e.clientHeight >= innerHeight - 4);
        const isTop = (e) => tops.includes(e);
                const inner = [];
        for (const el of document.querySelectorAll("*")) {
          const st = getComputedStyle(el);
          if (!/(auto|scroll)/.test(st.overflowY)) continue;
          if (el.scrollHeight - el.clientHeight < 4 || el.clientHeight < 40) continue;
          if (isTop(el)) continue;
          inner.push(`${desc(el)}(${el.clientHeight}/${el.scrollHeight})`);
        }
        const wide = Math.max(0, doc.scrollWidth - doc.clientWidth);
        // 見切れ:スクロールする欄の中にない要素が、窓の下にはみ出した量(はみ出しを隠した入れ物の中で見えなくなるもの)
        const scrolls = (el) => /(auto|scroll)/.test(getComputedStyle(el).overflowY) && el.scrollHeight - el.clientHeight >= 4;
        let clipped = 0;
        for (const el of document.querySelectorAll("body *")) {
          const r0 = el.getBoundingClientRect();
          if (r0.height === 0 || r0.width === 0 || getComputedStyle(el).position === "fixed") continue;
          // 閉じた <details> の中身は見えない(大きさだけ持つことがある)
          const closed = el.closest("details:not([open])");
          if (closed && !el.closest("summary")) continue;
          let a = el.parentElement, inside = false;
          while (a && a !== document.body) {
            if (scrolls(a) && !isTop(a)) { inside = true; break; }
            a = a.parentElement;
          }
          if (!inside) clipped = Math.max(clipped, r0.bottom - innerHeight);
        }
        const topScroll = tops.filter((e) => getComputedStyle(e).overflowY !== "hidden");
        const topOver2 = Math.max(0, ...topScroll.map((e) => e.scrollHeight - e.clientHeight));
        return { pageOver: Math.max(pageOver, topOver2), clipped: Math.max(0, Math.round(clipped)), wide, inner: inner.slice(0, 6) };
      });
      console.log(`${name.padEnd(12)} ページ:はみ出し ${String(r.pageOver).padStart(5)}px 見切れ ${String(r.clipped).padStart(4)}px 横 ${r.wide}px  中のスクロール: ${r.inner.join(" ") || "なし"}`);
      await page.screenshot({ path: `${out}/${w}x${h}-${name}.png` });
    } catch (e) {
      console.log(`${name.padEnd(12)} 開けない: ${String(e).split("\n")[0]}`);
    }
    await page.close();
  }
}
await browser.close();
