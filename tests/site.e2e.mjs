// Render GitHub Pages files in a disposable headless test context. All non-local
// requests are blocked, so the tests never open GitHub or use a signed-in profile.
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { readFile, readdir, mkdir } from "node:fs/promises";
import { chromium } from "playwright-core";

const root = path.resolve(import.meta.dirname, "..");
const docs = path.join(root, "docs");
const out = path.join(root, "work", "site");
const origin = "http://127.0.0.1:49171/mowen/";
const mime = {
  ".html": "text/html;charset=utf-8",
  ".webp": "image/webp",
  ".png": "image/png",
  ".css": "text/css;charset=utf-8",
  ".js": "text/javascript;charset=utf-8",
  ".woff2": "font/woff2",
  ".svg": "image/svg+xml",
};
const { version } = JSON.parse(
  await readFile(path.join(root, "package.json"), "utf8"),
);
const prefix =
  "https://github.com/panty0702/mowen/releases/download/v" + version + "/";
const exampleFiles = await readdir(path.join(root, "示例"));
const books = new Map();
for (const file of exampleFiles.filter((f) => f.endsWith(".txt"))) {
  books.set(
    file.slice(0, -4),
    await readFile(path.join(root, "示例", file), "utf8"),
  );
}
const csv = await readFile(
  path.join(root, "示例", "天庭打工日常-写作选词.csv"),
  "utf8",
);

test(
  "项目主页在 /mowen/ 下的布局、导航、截图、下载与原句",
  { timeout: 100000 },
  async (t) => {
    await mkdir(out, { recursive: true });
    const browser = await chromium.launch({
      headless: true,
      channel: "chrome",
    });
    t.after(() => browser.close());
    const errors = [];
    async function open(width, height, js = true) {
      const page = await browser.newPage({
        locale: "zh-CN",
        serviceWorkers: "block",
        viewport: { width, height },
        javaScriptEnabled: js,
        reducedMotion: "reduce",
      });
      page.setDefaultTimeout(4500);
      page.on("pageerror", (e) => errors.push(e.message));
      await page.route("**/*", async (route) => {
        const url = route.request().url();
        if (!url.startsWith(origin)) {
          errors.push("Unexpected external request " + url);
          return route.abort();
        }
        const sub = decodeURIComponent(
          new URL(url).pathname.slice("/mowen/".length),
        );
        const target = path.resolve(docs, sub || "index.html");
        if (!target.startsWith(docs + path.sep)) return route.abort();
        try {
          const body = await readFile(target);
          return route.fulfill({
            contentType: mime[path.extname(target)],
            body,
          });
        } catch {
          errors.push("Missing file " + target);
          return route.abort();
        }
      });
      await page.goto(origin);
      await page.evaluate(() => document.fonts.ready);
      return page;
    }
    const page = await open(1440, 960);
    const shot = async (label, fullPage = false) =>
      page.screenshot({
        path: path.join(out, label + ".png"),
        animations: "disabled",
        fullPage,
      });
    for (const width of [
      1440, 1280, 1024, 900, 800, 768, 600, 430, 390, 360, 320, 1920,
    ]) {
      const height = width < 800 ? 844 : 960;
      await page.setViewportSize({ width, height });
      if ([1440, 1024, 800, 768, 390, 320].includes(width))
        await shot("home-" + width);
      if ([1280, 390].includes(width)) await shot("full-" + width, true);
      const layout = await page.evaluate(() => ({
        content: document.documentElement.scrollWidth,
        viewport: innerWidth,
        images: [...document.images]
          .filter((i) => i.hasAttribute("src") && !i.naturalWidth)
          .map((i) => i.src),
        fonts: document.fonts.check('100px "Ma Shan Zheng"', "墨文"),
        clipped: [
          ...document.querySelectorAll(
            ".btn,.file,.cluster,.tab,.cloud,.term-row,h1,.hero-in,nav,.version",
          ),
        ]
          .filter((el) => el.scrollWidth > el.clientWidth + 1)
          .map((el) => el.className),
      }));
      t.diagnostic(width + " " + JSON.stringify(layout));
      assert.equal(layout.viewport, layout.content);
      assert.deepEqual(layout.images, []);
      assert.equal(layout.fonts, true);
      assert.deepEqual(layout.clipped, []);
    }
    await page.setViewportSize({ width: 1440, height: 960 });
    const files = await page
      .locator('a[href*="releases/download/"]')
      .evaluateAll((items) => items.map((a) => a.href));
    for (const [name, n] of [
      ["Mowen-Setup-" + version + "-x64.exe", 2],
      ["Mowen-Portable-" + version + "-x64.zip", 2],
      ["SHA256SUMS.txt", 1],
    ]) {
      assert.equal(
        files.filter((href) => href === prefix + name).length,
        n,
        name,
      );
    }
    assert.equal(files.length, 5);
    assert.equal(
      await page
        .getByRole("link", { name: "在线使用", exact: true })
        .getAttribute("href"),
      "./app/",
    );
    assert.ok(
      (await page.locator(".version").innerText()).includes("v" + version),
    );
    for (const name of ["故事大纲", "人物设定", "词云研习", "正文创作"]) {
      const tab = page.getByRole("tab", { name });
      await tab.click();
      await page.locator("#screen-image").evaluate((i) => i.decode());
      assert.equal(await tab.getAttribute("aria-selected"), "true");
      assert.equal(
        await page.locator(".screen").getAttribute("href"),
        await page.locator("#screen-image").getAttribute("src"),
      );
      await page.locator(".screen").click();
      await page.getByRole("dialog").waitFor();
      assert.equal(await page.locator("#view-name").innerText(), name);
      await page.getByRole("button", { name: "查看原尺寸" }).click();
      await page.getByRole("button", { name: "适应窗口" }).click();
      await page.keyboard.press("Escape");
      await page.locator("#viewer").waitFor({ state: "hidden" });
    }
    await page.locator("#tab-editor").focus();
    await page.keyboard.press("ArrowLeft");
    assert.equal(
      await page.locator("#tab-study").getAttribute("aria-selected"),
      "true",
    );
    await page.keyboard.press("Home");
    assert.equal(
      await page.locator("#tab-editor").getAttribute("aria-selected"),
      "true",
    );
    assert.equal(
      await page.locator('a.read-demo[href="./app/#words"]').count(),
      1,
    );
    assert.match(
      await page.locator(".quote-credit").innerText(),
      /AI 预写示例/,
    );
    assert.equal(
      await page.locator('a.read-demo[href="./app/#library"]').count(),
      1,
    );
    assert.equal(await page.locator("#term").innerText(), "洋洋洒洒");
    assert.equal(await page.locator("#another").isVisible(), false);
    const words = await page.locator("#cloud-demo button").all();
    let singleUse = 0,
      compare = 0;
    assert.equal(words.length, 13);
    for (const w of words) {
      await w.click();
      const label = await w.textContent();
      assert.equal(await page.locator("#term").textContent(), label);
      const [, kind, count, bookCount] = (
        await page.locator("#stats").textContent()
      ).match(/^(.+) · 出现 (\d+) 次 · (\d+) 篇$/);
      assert.ok(
        csv.includes(
          [label, kind, count, bookCount].map((v) => '"' + v + '"').join(","),
        ),
      );
      const seen = new Set();
      for (let i = 0; i < 3; i++) {
        const quote = await page.locator("#example").textContent();
        const title = (await page.locator("#source").textContent()).slice(
          1,
          -1,
        );
        assert.ok(books.get(title)?.includes(quote), title + " " + quote);
        assert.ok(quote.includes(label));
        seen.add(quote);
        if (await page.locator("#another").isHidden()) break;
        await page.locator("#another").click();
      }
      if (count === "1") {
        assert.equal(seen.size, 1);
        singleUse++;
      }
      if (seen.size > 1) compare++;
    }
    assert.ok(singleUse >= 4 && compare >= 4);
    for (const item of await page.locator("details").all()) {
      await item.locator("summary").click();
      await item.locator("p").first().waitFor();
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator(".menu").click();
    await page.locator('nav [href="#workspace"]').click();
    assert.equal(
      await page.locator(".menu").getAttribute("aria-expanded"),
      "false",
    );
    await page.locator(".screen").click();
    await page.locator("#magnify").click();
    assert.ok(
      await page
        .locator(".picture")
        .evaluate((el) => el.scrollWidth > el.clientWidth),
    );
    await page.locator("#dismiss").click();
    const basic = await open(390, 844, false);
    assert.ok(await basic.locator("nav").isVisible());
    assert.ok(await basic.locator(".buttons a").first().isVisible());
    assert.ok(await basic.locator("#screen-image").isVisible());
    assert.deepEqual(errors, []);
  },
);
