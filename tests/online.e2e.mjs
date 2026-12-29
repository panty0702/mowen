// Test the shipped static site with a temporary, unsigned-in browser profile.
// The server only serves public files under /mowen/. No GitHub login is used.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import path from "node:path";
import { readFile, mkdir, mkdtemp, realpath, rm } from "node:fs/promises";
import { chromium } from "playwright-core";

const root = path.resolve(import.meta.dirname, "..");
const output = path.join(root, "work/online");
const docs = path.resolve(
  root,
  process.env.MOWEN_VERIFY_PAGES === "1" ? "work/pages-online" : "docs",
);
const mime = {
  ".pdf": "application/pdf",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".wasm": "application/wasm",
  ".woff2": "font/woff2",
  ".png": "image/png",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
};
async function setup(t, { oldCache = false } = {}) {
  await mkdir(output, { recursive: true });
  const errors = [];
  const requests = [];
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://127.0.0.1");
    requests.push(url.pathname);
    if (
      req.method !== "GET" ||
      url.search ||
      !url.pathname.startsWith("/mowen/")
    ) {
      errors.push("Unexpected request " + req.method + " " + url.pathname);
      res.writeHead(403).end();
      return;
    }
    let sub = decodeURIComponent(url.pathname.slice("/mowen/".length));
    if (sub === "" || sub.endsWith("/")) sub += "index.html";
    if (oldCache && sub === "app/sw.js") {
      // The previous worker fetched fresh HTML but served its older shell on
      // disconnection. Keep a tab open while we publish the current build.
      res
        .writeHead(200, {
          "Content-Type": "application/javascript",
          "Cache-Control": "no-store",
        })
        .end(
          [
            'self.addEventListener("activate", e=>e.waitUntil(self.clients.claim()));',
            'self.addEventListener("fetch", e=>{ if(e.request.mode==="navigate") e.respondWith(fetch(e.request).catch(()=>new Response("OLD SHELL"))); });',
          ].join("\n"),
        );
      return;
    }
    const file = path.resolve(docs, sub);
    if (!file.startsWith(docs + path.sep)) {
      res.writeHead(403).end();
      return;
    }
    try {
      const body = await readFile(file);
      res
        .writeHead(200, {
          "Content-Type":
            mime[path.extname(file)] || "application/octet-stream",
          "Cache-Control": "no-store",
        })
        .end(body);
    } catch {
      errors.push("Missing public file " + sub);
      res.writeHead(404).end();
    }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  const origin = "http://127.0.0.1:" + server.address().port;
  const homepage = origin + "/mowen/";
  const app = homepage + "app/";
  const profile = await mkdtemp(path.join(output, "profile-"));
  const contexts = new Set();
  t.after(async () => {
    await Promise.all([...contexts].map((c) => c.close()));
    const resolved = await realpath(profile);
    if (
      path.dirname(resolved) === (await realpath(output)) &&
      /^profile-[a-zA-Z0-9]{6}$/.test(path.basename(resolved))
    ) {
      await rm(resolved, { recursive: true, maxRetries: 5 });
    }
  });
  const open = async (dir = profile) => {
    const context = await chromium.launchPersistentContext(dir, {
      channel: "chrome",
      headless: true,
      serviceWorkers: "allow",
      acceptDownloads: true,
      locale: "zh-CN",
      viewport: { width: 1440, height: 920 },
      reducedMotion: "reduce",
    });
    contexts.add(context);
    context.on("close", () => contexts.delete(context));
    context.setDefaultTimeout(8000);
    await context.route("**/*", (r) => {
      const url = new URL(r.request().url());
      if (url.origin === origin || ["blob:", "data:"].includes(url.protocol))
        return r.continue();
      errors.push("Off-site request " + url.origin);
      return r.abort();
    });
    const observe = (page) => {
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("console", (m) => {
        if (
          m.type() === "error" &&
          !m.text().includes("net::ERR_INTERNET_DISCONNECTED")
        )
          errors.push(m.text().slice(0, 185));
      });
    };
    context.on("page", observe);
    const page = context.pages()[0];
    observe(page);
    return { page, context };
  };
  return {
    homepage,
    app,
    open,
    requests,
    errors,
    upgrade: () => {
      oldCache = false;
    },
  };
}
const button = (area, name) => area.getByRole("button", { name, exact: true });
const body = (page) => page.getByRole("textbox", { name: "章节正文" });
const editor = async (page) => body(page).waitFor();
const saved = async (page) =>
  page
    .locator(".save-state", { hasText: "已保存到此浏览器" })
    .waitFor({ state: "attached" });
const capture = (page, name) =>
  page.screenshot({
    path: path.join(output, name + ".png"),
    animations: "disabled",
  });
async function download(page, area, label) {
  const [d] = await Promise.all([
    page.waitForEvent("download"),
    button(area, label).click(),
  ]);
  const bytes = await readFile(await d.path());
  return { bytes, name: d.suggestedFilename() };
}
async function importMenu(p, item = "粘贴文本") {
  await button(p, "导入书籍").click();
  await p.getByRole("menuitem", { name: item, exact: true }).click();
}
async function demoBooks(p) {
  await p.locator(".wc-shelf-card", { hasText: "AI 预写示例" }).click();
  await p.getByLabel("全选当前列表").check();
  await button(p, "开始分析").click();
}
async function expand(r) {
  const more = r.locator(".rd-full");
  await more.locator(":scope > summary").waitFor();
  if (!(await more.evaluate((el) => el.open)))
    await more.locator(":scope > summary").click();
}
async function actions(r) {
  await r.locator(".rd-more-actions > summary").click();
}
async function frequencyView(p) {
  await button(p, "词频统计").click();
}
async function previousAnalysis(p) {
  await p.locator(".wc-last").click();
}
test("官网在线入口、写作与本地存储", { timeout: 115000 }, async (t) => {
  const { open, homepage, app, errors, requests } = await setup(t);
  let { page, context } = await open();
  try {
    await page.goto(homepage);
    await page.getByRole("link", { name: "在线使用", exact: true }).click();
    await editor(page);
    assert.equal(page.url(), app);
    assert.equal(await body(page).inputValue(), "");
    await capture(page, "blank");
    t.diagnostic("官网直达空白编辑器");
    const title = "西门值夜簿";
    const chapterOne = "第一章 值夜";
    const prose =
      "西天门的灯一亮，掌事仙官把簿子翻到了明天。\n\n“明天的假，得在昨天请。”";
    await button(page, "修改作品名称").click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("作品名称").fill(title);
    await button(dialog, "确定").click();
    await dialog.waitFor({ state: "detached" });
    await page.getByLabel("章节标题").fill(chapterOne);
    await body(page).fill(prose);
    await page.getByLabel("本章细纲").fill("考勤簿每天自己翻一页。");
    await saved(page);
    await capture(page, "editor");
    await page.reload();
    await editor(page);
    assert.equal(await body(page).inputValue(), prose);
    assert.equal(await page.getByLabel("章节标题").inputValue(), chapterOne);
    assert.equal(
      await page.getByLabel("本章细纲").inputValue(),
      "考勤簿每天自己翻一页。",
    );
    assert.ok((await page.locator(".web-title").innerText()).includes(title));
    t.diagnostic("书名、章节、中文多段正文和章纲已跨刷新保存");
    await button(page, "创作空间与备份").first().click();
    await dialog.waitFor();
    await capture(page, "backup");
    const backup = await download(page, dialog, "导出完整备份");
    assert.ok(backup.name.endsWith(".json"));
    assert.equal(JSON.parse(backup.bytes).novels[0].chapters[0].content, prose);
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "detached" });
    const txt = await download(page, page, "导出 TXT");
    assert.equal(txt.name, title + ".txt");
    assert.ok(txt.bytes.toString().includes(prose));
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    t.diagnostic("TXT 和 JSON 内容、离线资源安装通过");
    assert.ok(requests.includes("/mowen/app/sw.js"));
    await button(page, "新建章节").first().click();
    await page.getByLabel("章节标题").fill("第二章 月俸");
    const continuation = "仙吏把月光切成了十二份。";
    await body(page).fill(continuation);
    await saved(page);
    await context.close();
    ({ page, context } = await open());
    await page.goto(app);
    await editor(page);
    assert.equal(await body(page).inputValue(), continuation);
    assert.equal(await page.getByLabel("章节标题").inputValue(), "第二章 月俸");
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    t.diagnostic("完整关闭浏览器，重启后找到上次编辑的第二章");
    await context.setOffline(true);
    await page.reload();
    await editor(page);
    assert.equal(await body(page).inputValue(), continuation);
    await body(page).press("End");
    const extra = "说是按月发放。";
    await page.keyboard.insertText(extra);
    await saved(page);
    await page.reload();
    await editor(page);
    assert.equal(await body(page).inputValue(), continuation + extra);
    await button(page, "词云研习室").click();
    await demoBooks(page);
    await button(page, "命名素材").click();
    await page
      .locator(".wc-word", { hasText: /^月老$/ })
      .first()
      .waitFor();
    await button(page, "词云研习室").click();
    await importMenu(page);
    const paste = page.getByRole("dialog");
    await paste.getByLabel("作品标题").fill("云海驿站");
    await paste
      .getByLabel("作品正文")
      .fill("仙鹤捎来一封信，仙鹤又把信衔走了。");
    await button(paste, "生成词云").click();
    await frequencyView(page);
    await page
      .locator(".wc-word", { hasText: /^仙鹤$/ })
      .first()
      .waitFor();
    await saved(page);
    await page.reload();
    assert.match(page.url(), /#analysis$/u);
    await button(page, "写作选词").waitFor();
    await button(page, "词云研习室").click();
    await previousAnalysis(page);
    await frequencyView(page);
    await page
      .locator(".wc-word", { hasText: /^仙鹤$/ })
      .first()
      .waitFor();
    await button(page, "我的作品").click();
    await page.getByRole("heading", { name: title }).waitFor();
    await button(page, "新建作品").click();
    const create = page.getByRole("dialog");
    await create.getByPlaceholder("给故事取个名字").fill("离线试写");
    await button(create, "使用国风仙侠默认封面").click();
    await button(create, "移除封面").waitFor();
    await button(create, "创建作品").click();
    await editor(page);
    await body(page).fill("断网时的书稿");
    await saved(page);
    await context.setOffline(false);
    await page.reload();
    await editor(page);
    assert.equal(await body(page).inputValue(), "断网时的书稿");
    assert.ok(
      (await page.locator(".novel-switch img").getAttribute("src")).startsWith(
        "data:image/jpeg",
      ),
    );
    t.diagnostic("断网刷新、继续写作、本地词云、预设封面和多作品隔离通过");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator(".web-notes").waitFor({ state: "hidden" });
    await capture(page, "mobile");
    await button(page, "打开写作手记").click();
    await page.getByLabel("本章细纲").fill("移动端细纲");
    await button(page, "关闭写作手记").click();
    await button(page, "打开作品导航").click();
    await button(page, "我的作品").click();
    await page.getByRole("heading", { name: title }).waitFor();
    await page
      .getByRole("button", { name: "打开作品 " + title, exact: true })
      .click();
    assert.equal(await body(page).inputValue(), continuation + extra);
    await capture(page, "mobile-writing");
    for (const width of [320, 360, 390, 600, 768, 980, 1100, 1300]) {
      await page.setViewportSize({ width, height: 844 });
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth),
        width,
      );
      assert.ok(
        await body(page).evaluate(
          (el) => el.getBoundingClientRect().width >= 250,
        ),
      );
    }
    t.diagnostic("移动导航、写作手记和多屏宽排版通过");
    await saved(page);
    const second = await context.newPage();
    await second.goto(app);
    await editor(second);
    const latest = "新标签写入的记录";
    await body(second).fill(latest);
    await saved(second);
    await body(page).fill("不能覆盖新版本");
    await page.getByRole("alert").filter({ hasText: "另一个标签页" }).waitFor();
    const rescue = await download(page, page, "导出当前备份");
    assert.ok(rescue.bytes.toString().includes("不能覆盖新版本"));
    await second.reload();
    await editor(second);
    assert.equal(await body(second).inputValue(), latest);
    t.diagnostic("旧标签无法覆盖新稿，当前改动能独立导出");
    await context.close();
    ({ page, context } = await open(""));
    await page.goto(app);
    await editor(page);
    assert.equal(await body(page).inputValue(), "");
    await page.locator(".web-backup-button").click();
    await page.getByLabel("导入备份文件").setInputFiles({
      name: backup.name,
      mimeType: "application/json",
      buffer: backup.bytes,
    });
    await page.locator(".book-item").first().waitFor();
    assert.equal(await page.locator(".book-item").count(), 1);
    await button(page, "继续创作").first().click();
    assert.equal(await body(page).inputValue(), prose);
    assert.equal(
      await page.getByLabel("本章细纲").inputValue(),
      "考勤簿每天自己翻一页。",
    );
    await saved(page);
    await page.reload();
    await editor(page);
    assert.equal(await body(page).inputValue(), prose);
    t.diagnostic("另一浏览器上下文独立，完整备份恢复并持久化");
    assert.ok(!requests.some((url) => /\/api\/|[?]/.test(url)));
    assert.deepEqual(errors, []);
  } catch (e) {
    t.diagnostic(JSON.stringify(errors.slice(0, 6)));
    await capture(page, "failure").catch(() => {});
    throw e;
  }
});

test(
  "浏览器存储不可用、配额用尽和损坏时保护原稿",
  { timeout: 65000 },
  async (t) => {
    const { app, open, errors } = await setup(t);
    const { page, context } = await open("");
    try {
      await page.setViewportSize({ width: 375, height: 790 });
      await page.goto(app);
      await editor(page);
      await page.locator(".web-notes").waitFor({ state: "hidden" });
      const original = "已保存的测试内容";
      await body(page).fill(original);
      await saved(page);
      await page.evaluate(() => {
        const put = IDBObjectStore.prototype.put;
        IDBObjectStore.prototype.put = function (value, key) {
          if (key === "main" && this.name === "workspace")
            throw new DOMException("模拟空间不足", "QuotaExceededError");
          return put.call(this, value, key);
        };
        window.restoreTestStorage = () => {
          IDBObjectStore.prototype.put = put;
        };
      });
      const changed = "配额用尽后，仍能导出的文字";
      await body(page).fill(changed);
      await page.getByRole("alert").filter({ hasText: "空间不足" }).waitFor();
      await capture(page, "quota");
      const rescue = await download(page, page, "导出当前备份");
      assert.equal(
        JSON.parse(rescue.bytes).novels[0].chapters[0].content,
        changed,
      );
      const other = await context.newPage();
      await other.goto(app);
      await editor(other);
      assert.equal(await body(other).inputValue(), original);
      await other.close();
      await page.evaluate(() => window.restoreTestStorage());
      await button(page, "重试保存").click();
      await saved(page);
      await page.reload();
      await editor(page);
      assert.equal(await body(page).inputValue(), changed);
      t.diagnostic("配额失败没有损坏原稿，可导出，解除限制后重试成功");
      const blocked = await context.newPage();
      await blocked.addInitScript(() => {
        Object.defineProperty(window, "indexedDB", {
          get: () => {
            throw new DOMException("禁止站点存储", "SecurityError");
          },
        });
        Object.defineProperty(navigator, "serviceWorker", {
          get: () => {
            throw new DOMException("禁止离线缓存", "SecurityError");
          },
        });
      });
      await blocked.goto(app);
      await editor(blocked);
      await blocked
        .getByRole("alert")
        .filter({ hasText: "无法读取" })
        .waitFor();
      await body(blocked).fill("存储被禁用时的临时稿");
      const temporary = await download(blocked, blocked, "导出当前备份");
      assert.ok(temporary.bytes.toString().includes("存储被禁用时的临时稿"));
      await blocked.locator(".web-backup-button").click();
      await blocked
        .getByRole("dialog")
        .getByText(/离线资源尚未就绪/)
        .waitFor();
      await blocked.close();
      await page.reload();
      await editor(page);
      assert.equal(await body(page).inputValue(), changed);
      t.diagnostic("存储被禁止时可临时写作并导出，不改写已存数据");
      await page.evaluate(
        () =>
          new Promise((resolve, reject) => {
            const req = indexedDB.open("mowen-online");
            req.onsuccess = () => {
              const tx = req.result.transaction("workspace", "readwrite");
              tx.objectStore("workspace").put(
                { version: 99, invalid: "保留的损坏记录" },
                "main",
              );
              tx.oncomplete = () => {
                req.result.close();
                resolve();
              };
              tx.onabort = () => reject(tx.error);
            };
          }),
      );
      await page.reload();
      await editor(page);
      await page.getByRole("alert").filter({ hasText: "无法读取" }).waitFor();
      await body(page).fill("错误恢复临时稿");
      await page
        .locator(".save-state", { hasText: "失败" })
        .waitFor({ state: "attached" });
      const stored = await page.evaluate(
        () =>
          new Promise((resolve) => {
            const req = indexedDB.open("mowen-online");
            req.onsuccess = () => {
              const get = req.result
                .transaction("workspace")
                .objectStore("workspace")
                .get("main");
              get.onsuccess = () => {
                req.result.close();
                resolve(get.result);
              };
            };
          }),
      );
      assert.equal(stored.invalid, "保留的损坏记录");
      assert.deepEqual(errors, []);
    } catch (e) {
      t.diagnostic(JSON.stringify(errors.slice(0, 6)));
      await capture(page, "failed-storage").catch(() => {});
      throw e;
    }
  },
);
// Programmatic DOM selection exercises the same selectionchange path as
// keyboard or touch selection, without assuming font metrics on the host.
async function selectQuote(page, text) {
  const node = page.locator(".rd-prose");
  await node.evaluate((root, quote) => {
    const start = root.textContent.indexOf(quote);
    if (start < 0)
      throw new Error("Test selection is not present on this page");
    const end = start + quote.length;
    const words = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    let count = 0;
    while (words.nextNode()) {
      const here = words.currentNode;
      const length = here.textContent.length;
      if (count <= start && start < count + length)
        range.setStart(here, start - count);
      if (count < end && end <= count + length) {
        range.setEnd(here, end - count);
        break;
      }
      count += length;
    }
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  }, text);
  await page.waitForFunction(
    (str) => document.querySelector(".rd-note h3")?.textContent === str,
    text,
  );
}

test(
  "原文研读、断网查词、跨段划线、导出和恢复",
  { timeout: 95000 },
  async (t) => {
    const { app, open, errors, requests } = await setup(t);
    let { page, context } = await open();
    const quote = "朱批只写了一个「准」字。\n\n我却整夜没敢阖眼。";
    const text = [
      "第一章 迟到的灯",
      "南天门的灯火阑珊处，值日仙官在门外踟蹰。",
      "月老说：“磨刀不误砍柴工。”",
      "傍晚，树影斑驳。有人拎着一盏琉璃灯。",
      quote,
      "灯还亮着。",
      "第二章 三更",
      "老话说，金鸡一叫，俸禄就到。",
      "司夜官翻了翻案卷，没人敢催。".repeat(250),
      "第三章 归途",
      "倏忽之间，重门尽开。",
    ].join("\n\n");
    const title = "南天门值夜簿";
    const rd = () => page.locator(".rd-frame");
    const saveMark = async () => {
      await button(rd(), "划线并保存").click();
      await rd().getByText("已收入摘录本").waitFor();
    };
    try {
      await page.goto(app);
      await editor(page);
      await page.waitForFunction(() => !!navigator.serviceWorker.controller);
      await context.setOffline(true);
      await page.reload();
      await editor(page);
      await button(page, "词云研习室").click();
      await page.getByLabel("选择作品文件").setInputFiles({
        name: title + ".txt",
        mimeType: "text/plain",
        buffer: Buffer.from(text),
      });
      await button(page, "开始分析").click();
      await frequencyView(page);
      await page.locator(".wc-meta").filter({ hasText: /个词/ }).waitFor();
      await page
        .locator(".wc-word")
        .filter({ hasText: "案卷" })
        .first()
        .waitFor();
      await capture(page, "reader-cloud");
      await button(page, "阅读原文").click();
      await rd()
        .locator(".rd-tip")
        .filter({ hasText: "磨刀不误砍柴工" })
        .waitFor();
      await rd().locator(".rd-note").waitFor({ state: "hidden" });
      await capture(page, "reader-hints");
      assert.ok(await rd().locator("mark.rd-word").count());
      assert.ok(await rd().locator("mark.rd-candidate").count());
      const first = await rd().locator(".rd-prose").textContent();
      assert.ok(text.startsWith(first));
      await button(rd(), "标出筛选词").click();
      assert.equal(await rd().locator("mark.rd-word").count(), 0);
      await button(rd().locator(".rd-bar"), "细读提示").click();
      assert.equal(await rd().locator("mark").count(), 0);
      assert.equal(await rd().locator(".rd-prose").textContent(), first);
      await button(rd(), "标出筛选词").click();
      await button(rd().locator(".rd-bar"), "细读提示").click();
      await rd()
        .locator(".rd-tip")
        .filter({ hasText: "灯火阑珊处" })
        .first()
        .click();
      await expand(rd());
      await rd()
        .locator(".rd-ref")
        .filter({ hasText: "辛弃疾《青玉案·元夕》" })
        .waitFor();
      assert.match(
        await rd().locator(".rd-ref").first().getAttribute("href"),
        /^https:\/\/zh\.wikisource\.org\//,
      );
      assert.match(
        await rd().locator(".rd-example a").first().getAttribute("href"),
        /^https:\/\/github\.com\/chinese-poetry\/.+#L\d+$/,
      );
      await saveMark();
      await rd().getByLabel("我的批注").fill("用四周的喧闹来衬出安静。");
      await capture(page, "reader-source");
      await selectQuote(page, "踟蹰");
      await rd().locator(".rd-brief-text").waitFor();
      await expand(rd());
      assert.match(
        await rd().locator(".rd-definition").textContent(),
        /chí chú.*犹豫/,
      );
      await selectQuote(page, "傍晚");
      await expand(rd());
      await rd().locator(".rd-cites").waitFor();
      assert.match(
        await rd().locator(".rd-cites a").last().getAttribute("href"),
        /^https:\/\/zh\.wiktionary\.org\//,
      );
      await capture(page, "reader-dictionary");
      await selectQuote(page, quote);
      await saveMark();
      await expand(rd());
      assert.ok(
        !(await rd().locator(".rd-definition").textContent()).includes(
          "「一个」",
        ),
      );
      await rd().getByLabel("我的批注").fill("拿一个字和一整夜对照。");
      await capture(page, "reader-selection");
      await button(rd(), "词句注解").waitFor();
      await rd().locator(".rd-tabs button", { hasText: "摘录本" }).click();
      const csv = await download(page, rd(), "导出 CSV");
      const table = csv.bytes.toString("utf8");
      assert.ok(
        table.includes(quote) &&
          table.includes("辛弃疾") &&
          table.includes("一整夜对照"),
      );
      t.diagnostic(
        "断网导入文件和查词，开关高亮，词典、典故、跨段划线和 CSV 导出通过",
      );
      await button(rd(), "查找原文").click();
      await rd().getByLabel("在本篇查找").fill("倏忽");
      await button(rd(), "下一个").click();
      await rd()
        .locator(".rd-brief-location")
        .filter({ hasText: "第三章" })
        .waitFor();
      assert.ok(Number(await rd().getByLabel("跳转页码").inputValue()) > 1);
      await saveMark();
      await button(rd(), "关闭查找").click();
      await button(rd(), "关闭阅读").click();
      await saved(page);
      await page.reload();
      await button(page, "写作选词").waitFor();
      await button(page, "拆书与风格库").click();
      await button(page, "阅读原文").click();
      await rd().locator(".rd-prose").filter({ hasText: "倏忽" }).waitFor();
      await rd().locator(".rd-saved").first().click();
      await rd().getByText("已收入摘录本").waitFor();
      await button(rd(), "关闭阅读").click();
      await page.locator(".web-backup-button").first().click();
      const backup = await download(
        page,
        page.getByRole("dialog"),
        "导出完整备份",
      );
      const shelf = JSON.parse(backup.bytes.toString("utf8"));
      assert.equal(shelf.library.wordStudy.excerpts.length, 3);
      for (const item of shelf.library.wordStudy.excerpts) {
        assert.equal(
          item.text,
          text.slice(item.start, item.start + item.text.length),
        );
        assert.ok(item.context.includes(item.text));
      }
      await context.close();
      ({ page, context } = await open(""));
      await page.goto(app);
      await editor(page);
      await page.locator(".web-backup-button").click();
      await page.getByLabel("导入备份文件").setInputFiles({
        name: backup.name,
        mimeType: "application/json",
        buffer: backup.bytes,
      });
      await page.locator(".book-item").first().waitFor();
      await button(page, "继续创作").first().click();
      await button(page, "拆书与风格库").click();
      await button(page, "阅读原文").click();
      await rd().locator(".rd-saved").first().waitFor();
      await rd().locator(".rd-tabs button", { hasText: "摘录本" }).click();
      await rd().getByLabel("搜索摘录").fill("一整夜");
      await rd().locator(".rd-tip").click();
      assert.equal(await rd().locator(".rd-note h3").textContent(), quote);
      assert.equal(
        await rd().getByLabel("我的批注").inputValue(),
        "拿一个字和一整夜对照。",
      );
      await rd().locator(".rd-saved").first().waitFor();
      await capture(page, "reader-restored");
      t.diagnostic("跨页查找、记住进度、刷新及独立浏览器备份恢复后定位正确");
      for (const width of [820, 600, 390, 360, 320, 940, 1280]) {
        await page.setViewportSize({ width, height: 812 });
        await page.waitForTimeout(80);
        const fit = await rd().evaluate((root) =>
          [
            root,
            ...root.querySelectorAll(
              ".rd-body,.rd-main,.rd-info,.rd-tabs,.rd-head,.rd-bar,.rd-bottom,.rd-mobile-tabs,.rd-side,.rd-prose",
            ),
          ]
            .filter((e) => e.clientWidth && e.scrollWidth > e.clientWidth + 1)
            .map((e) => [e.className, e.clientWidth, e.scrollWidth]),
        );
        assert.deepEqual(
          fit,
          [],
          "reader overflow at " + width + " " + JSON.stringify(fit),
        );
        if (width === 390) {
          await capture(page, "reader-mobile-note");
          await button(rd(), "收起笔记").click();
          await capture(page, "reader-mobile");
          await selectQuote(page, "磨刀不误砍柴工");
          await saveMark();
          await actions(rd());
          await button(rd(), "删除划线").click();
          await button(rd(), "确认删除划线和批注").click();
          await rd()
            .locator(".rd-summary")
            .filter({ hasText: "3 条摘录" })
            .waitFor();
        }
      }
      assert.ok(!requests.some((url) => /\/api\/|[?]/.test(url)));
      assert.deepEqual(errors, []);
      t.diagnostic("320 至 1280 像素布局、手机划线与删除通过，无站外请求");
    } catch (e) {
      t.diagnostic(JSON.stringify(errors.slice(0, 5)));
      await capture(page, "reader-failure").catch(() => {});
      throw e;
    }
  },
);
test(
  "官网试读直达示例，不覆盖书稿和原有选书",
  { timeout: 52000 },
  async (t) => {
    const { homepage, app, open, errors } = await setup(t);
    const { page } = await open("");
    try {
      await page.goto(app);
      await editor(page);
      await body(page).fill("保留我的书稿。");
      await button(page, "词云研习室").click();
      await page.getByLabel("选择作品文件").setInputFiles({
        name: "自选参考书.txt",
        mimeType: "text/plain",
        buffer: Buffer.from("窗前有一只仙鹤。仙鹤背上是一盏青灯。"),
      });
      await button(page, "开始分析").click();
      await frequencyView(page);
      await page.locator(".wc-word", { hasText: "仙鹤" }).first().waitFor();
      await saved(page);
      await page.goto(homepage);
      await page.getByRole("link", { name: /试读天庭短篇/ }).click();
      const reader = page.locator(".rd-frame");
      await reader
        .locator(".rd-column h2", { hasText: "金鸡告了我一状" })
        .waitFor();
      await reader.locator(".rd-tip", { hasText: "洋洋洒洒" }).click();
      await reader.locator(".rd-brief-text").waitFor();
      await expand(reader);
      await reader.getByText("写作观察").waitFor();
      await reader.locator(".rd-verbatim").first().waitFor();
      await capture(page, "reader-demo");
      await button(reader, "划线并保存").click();
      await actions(reader);
      await button(reader, "收藏词语").click();
      await button(reader, "存入素材库").click();
      const send = page.getByRole("dialog", { name: "存入素材库" });
      assert.match(await send.getByLabel("素材内容").inputValue(), /洋洋洒洒/);
      await send.getByRole("button", { name: "确认存入" }).click();
      await send.waitFor({ state: "detached" });
      await reader.getByLabel("选择阅读作品").selectOption("demo-2");
      await reader.locator(".rd-prose").waitFor();
      assert.equal(
        await reader.getByLabel("选择阅读作品").inputValue(),
        "demo-2",
      );
      await button(reader, "关闭阅读").click();
      await page
        .locator(".wc-last")
        .filter({ hasText: "自选参考书" })
        .waitFor();
      assert.equal(page.url(), app);
      await saved(page);
      await page.reload();
      await editor(page);
      assert.equal(await body(page).inputValue(), "保留我的书稿。");
      await button(page, "词云研习室").click();
      await previousAnalysis(page);
      await frequencyView(page);
      await page.locator(".wc-word", { hasText: "仙鹤" }).first().waitFor();
      await button(page, "阅读原文").click();
      await reader.locator(".rd-tabs button", { hasText: "摘录本" }).click();
      await button(reader, "全部作品").click();
      await reader.locator(".rd-tip", { hasText: "洋洋洒洒" }).click();
      await reader.getByText("已收入摘录本").waitFor();
      assert.deepEqual(errors, []);
    } catch (e) {
      t.diagnostic(JSON.stringify(errors.slice(0, 6)));
      await capture(page, "reader-trial-failure").catch(() => {});
      throw e;
    }
  },
);
test(
  "旧标签未关闭时升级离线缓存，刷新后仍能读到新划线",
  { timeout: 43000 },
  async (t) => {
    const { app, open, upgrade, errors } = await setup(t, { oldCache: true });
    const { page, context } = await open("");
    await page.goto(app);
    await editor(page);
    const original = "旧版本里写下的第一句。";
    await body(page).fill(original);
    await saved(page);
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    upgrade();
    await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.getRegistration();
      const switched = new Promise((resolve) =>
        navigator.serviceWorker.addEventListener(
          "controllerchange",
          () => resolve(true),
          { once: true },
        ),
      );
      await reg.update();
      await switched;
    });
    await button(page, "词云研习室").click();
    await demoBooks(page);
    await button(page, "阅读原文").click();
    const reader = page.locator(".rd-frame");
    await reader.locator(".rd-tip", { hasText: "洋洋洒洒" }).click();
    await button(reader, "划线并保存").click();
    await button(reader, "关闭阅读").click();
    await saved(page);
    await context.setOffline(true);
    await page.reload();
    await button(page, "写作选词").waitFor();
    await page.goto(app);
    await editor(page);
    assert.equal(await body(page).inputValue(), original);
    await button(page, "词云研习室").click();
    await previousAnalysis(page);
    await button(page, "阅读原文").click();
    await reader.locator(".rd-saved").first().waitFor();
    assert.deepEqual(errors, []);
  },
);
test(
  "分层注解、原表定位、离线多音与本机 AI 预览",
  { timeout: 220000 },
  async (t) => {
    const { app, open, errors, requests } = await setup(t);
    const { page, context } = await open();
    const r = page.locator(".rd-frame");
    const panel = r.locator(".rd-tabs");
    const cards = r.locator(".rd-dict-card");
    const search = async (word) => {
      await r.getByLabel("查询辞书词目").fill(word);
      await button(r, "查词").click();
      await expand(r);
    };
    try {
      await page.goto(app + "#dictionary");
      await r.locator(".rd-brief-text").waitFor();
      assert.equal(await cards.first().isVisible(), false);
      await expand(r);
      await cards.first().filter({ hasText: "《成語典》" }).waitFor();
      assert.equal(await r.getByLabel("查询辞书词目").inputValue(), "一毛不拔");
      await capture(page, "reader-idiom");
      await button(panel, "细读提示").click();
      await r.locator(".rd-tip", { hasText: "洋洋洒洒" }).waitFor();
      await page.waitForFunction(() => !!navigator.serviceWorker.controller);
      await context.setOffline(true);
      await page.reload();
      await r.getByLabel("查询辞书词目").waitFor();
      await button(panel, "细读提示").click();
      await r.locator(".rd-tip", { hasText: "洋洋洒洒" }).click();
      await expand(r);
      await r.locator(".rd-verbatim").first().waitFor();
      assert.equal(await cards.count(), 2);
      assert.ok((await cards.first().innerText()).includes("洋洋灑灑"));
      await button(r, "划线并保存").click();
      await r.getByLabel("我的批注").fill("我自己的句子");
      await button(panel, "查辞书").click();
      await search("一毛不拔");
      await cards.first().filter({ hasText: "孟子" }).waitFor();
      assert.equal(await cards.count(), 3);
      const primary = cards.first();
      assert.match(
        await primary.locator(".rd-origin a").first().getAttribute("href"),
        /respub\/download\/dict_idioms_2020_20260929\.zip$/,
      );
      assert.match(
        await primary
          .getByRole("link", { name: "汉典对照" })
          .getAttribute("href"),
        /^https:\/\/www\.zdic\.net\/hans\//,
      );
      await primary.locator(".rd-origin summary").click();
      assert.equal(await primary.locator("dt").count(), 22);
      const pdf = primary.getByRole("link", { name: "使用说明 PDF" });
      const fetched = await pdf.evaluate(async (el) => {
        const r = await fetch(el.href);
        return (await r.blob()).slice(0, 5).text();
      });
      assert.equal(fetched, "%PDF-");
      await primary.locator(".rd-origin summary").click();
      for (const [layer, field] of [
        ["origin", "典源文獻名稱"],
        ["examples", "書證"],
        ["usage", "辨識-異"],
      ]) {
        const sec = r.locator("[data-layer=" + layer + "]");
        await sec.locator(".rd-doc>summary").first().click();
        await sec.locator("dt").filter({ hasText: field }).first().waitFor();
        if (layer === "usage") {
          await sec.getByRole("table", { name: "辨識-例句" }).waitFor();
          await sec
            .getByRole("table", { name: "辨識-例句" })
            .evaluate((el) => el.scrollIntoView({ block: "center" }));
          await capture(page, "reader-synonyms");
          await page.setViewportSize({ width: 320, height: 720 });
          assert.ok(
            await r
              .locator(".rd-info")
              .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
          );
          await page.setViewportSize({ width: 1440, height: 920 });
        }
      }
      await search("踟蹰");
      await r.locator(".rd-example", { hasText: "静女" }).waitFor();
      assert.ok((await cards.first().innerText()).includes("踟躕"));
      await r.locator(".rd-info").evaluate((el) => (el.scrollTop = 0));
      await capture(page, "reader-official");
      await search("蹒跚");
      await cards.first().filter({ hasText: "蹣跚" }).waitFor();
      assert.ok((await cards.first().innerText()).includes("pán shān"));
      await cards.last().locator("summary").first().click();
      assert.ok((await cards.last().innerText()).includes("mán shān"));
      await search("墨");
      const mini = cards.filter({ hasText: "《國語小字典》" });
      await mini.locator("summary").first().click();
      await mini.locator("ruby rt").first().waitFor();
      assert.match(
        await mini.locator(".rd-verbatim").textContent(),
        /&&文ㄨㄣˊ/,
      );
      assert.ok(
        !(await mini.locator(".rd-verbatim").innerText()).includes("&&"),
      );
      await mini.evaluate((el) => el.scrollIntoView({ block: "center" }));
      await capture(page, "reader-ruby");
      await search("行");
      await cards.nth(10).waitFor();
      assert.equal(await cards.count(), 11);
      assert.equal(
        await cards.filter({ hasText: "《國語小字典》" }).count(),
        3,
      );
      await search("鳄霜麂穹");
      await r.getByText("已加载的辞书中未找到对应词条。").waitFor();
      assert.equal(await cards.count(), 0);
      await button(panel, "词句注解").click();
      assert.equal(await r.locator(".rd-dictionaries .rd-warn").count(), 0);
      await expand(r);
      await button(r.locator(".rd-toc"), "AI 解读").click();
      assert.equal(await r.getByLabel("我的批注").inputValue(), "我自己的句子");
      const input = r.getByLabel("选择本机 GGUF 模型");
      await input.setInputFiles({
        name: "invalid.gguf",
        mimeType: "application/octet-stream",
        buffer: Buffer.from("invalid"),
      });
      await r.locator(".rd-ai [role=alert]").waitFor();
      assert.equal(await r.locator(".rd-ai-output").count(), 0);
      if (process.env.MOWEN_TEST_MODEL) {
        await input.setInputFiles(process.env.MOWEN_TEST_MODEL);
        await button(r, "解读这句话").click({ timeout: 80000 });
        await r.locator(".rd-ai-preview").waitFor({ timeout: 120000 });
        assert.match(
          await r.locator(".rd-ai-output p").first().textContent(),
          /\p{Script=Han}/u,
        );
        await capture(page, "reader-local-ai");
        await button(r, "保存这次解读").click();
        await button(r, "移除已存解读").waitFor();
        await button(r, "卸载模型").click();
        t.diagnostic("真实 GGUF 模型在断网网页完成推理，预览、保留和卸载通过");
      }
      await panel.locator("button", { hasText: "摘录本" }).click();
      const csv = (await download(page, r, "导出 CSV")).bytes.toString("utf8");
      for (const value of [
        "我自己的句子",
        "155187",
        "dict_revised_2015_20260929.zip",
        "AI 预写词义",
        "CC BY-SA 4.0",
      ]) {
        assert.ok(csv.includes(value), value);
      }
      if (process.env.MOWEN_TEST_MODEL) assert.ok(csv.includes("wllama-4.1.0"));
      await button(r, "关闭阅读").click();
      await saved(page);
      await page.reload();
      await editor(page);
      await button(page, "词云研习室").click();
      await demoBooks(page);
      await button(page, "阅读原文").click();
      await r.locator(".rd-tabs button", { hasText: "摘录本" }).click();
      await button(r, "全部作品").click();
      await r.locator(".rd-tip", { hasText: "洋洋洒洒" }).click();
      await expand(r);
      await cards.first().waitFor();
      assert.equal(await r.getByLabel("我的批注").inputValue(), "我自己的句子");
      if (process.env.MOWEN_TEST_MODEL)
        await button(r, "移除已存解读").waitFor();
      assert.deepEqual(errors, []);
      assert.ok(!requests.some((u) => /\/api\/|[?]/.test(u)));
    } catch (e) {
      t.diagnostic(JSON.stringify(errors.slice(0, 6)));
      await capture(page, "reader-lookup-failure").catch(() => {});
      throw e;
    }
  },
);
test(
  "用词研习在示例中反查、核对来源、标记进度、遮词和离线续写",
  { timeout: 140000 },
  async (t) => {
    const { app, open, errors, requests } = await setup(t);
    const { page: p, context } = await open();
    const wl = p.locator(".wl-frame");
    const click = (name) => button(wl, name).click();
    const row = (word) =>
      wl.locator('.wl-item[data-word="' + word + '"]').first();
    const detail = async (w) => {
      await row(w).click();
      await wl.locator(".wl-top h3").getByText(w, { exact: true }).waitFor();
      await wl.locator(".wl-text").waitFor({ timeout: 15000 });
    };
    const filter = wl.getByLabel("选择分组"),
      query = wl.getByLabel("反向查词描述");
    try {
      await p.goto(app + "#words");
      await wl.locator(".wl-proof").waitFor({ timeout: 30000 });
      await wl
        .locator(".wl-tally")
        .filter({ hasNotText: /查找中|正在查/ })
        .waitFor({ timeout: 24000 });
      assert.ok(
        await wl
          .locator(".wl-proof")
          .getByText(/重編國語辭典修訂本.*語塞.*原表第/)
          .count(),
      );
      assert.match(
        await wl.locator(".wl-demo a").getAttribute("href"),
        /word-scenes\.json#L\d+/,
      );
      assert.match(
        await wl.locator(".wl-rates a").first().getAttribute("href"),
        /jieba.*dict\.txt#L\d+/,
      );
      assert.ok(
        await wl
          .locator(".wl-authority")
          .getByText(/形容說不出話來/)
          .count(),
      );
      await capture(p, "lab-reverse");
      const result = (await download(p, wl, "导出 CSV")).bytes.toString();
      assert.match(result, /AI 预写练习句/);
      assert.match(result, /語塞/);
      assert.match(result, /word-scenes.json#L/);
      assert.doesNotMatch(result, /形容說不出話來/);
      await query.fill("xyz%@");
      await wl.getByText(/没找到有依据的词/).waitFor();
      await query.fill("雨后天空放晴");
      await detail("雨過天晴");
      assert.match(await wl.locator(".wl-proof").innerText(), /雨過天晴/);
      await query.fill("偷偷看一眼");
      await detail("觑");
      await click("收藏");
      await click("＋ 我的场景");
      await wl.getByLabel("新场景名称").fill("殿前偷看");
      await wl.getByLabel("新场景名称").press("Enter");
      await button(wl, "移除分组 殿前偷看").waitFor();
      await click("场景词库");
      await filter.selectOption({ label: "我的 · 殿前偷看" });
      assert.equal(await wl.locator(".wl-item").count(), 1);
      await detail("觑");
      await click("练一句");
      await click("标为已理解");
      await wl
        .locator('.wl-steps [aria-current="step"]')
        .filter({ hasText: "理解词义" })
        .waitFor();
      await click("遮词自测");
      const recall = wl.locator(".wl-recall");
      assert.doesNotMatch(await recall.locator("blockquote").innerText(), /觑/);
      await wl.getByLabel("我的填空答案").fill("覷");
      await click("核对答案");
      await wl.getByText("和原文一致。").waitFor();
      await click("回去仿写");
      const writing = wl.getByLabel("我的仿写", { exact: true });
      await writing.fill("他站在门口，一言不发。");
      await click("保存仿写");
      await wl.getByRole("alert").filter({ hasText: "写进句子" }).waitFor();
      await writing.fill(await wl.locator(".wl-demo p").innerText());
      await click("保存仿写");
      await wl.getByText(/和示例相同/).waitFor();
      const sentence = "他从袖口觑了太白一眼，悄悄收回辞呈。";
      await writing.fill(sentence);
      await click("保存仿写");
      await wl.locator(".wl-written").filter({ hasText: sentence }).waitFor();
      await wl
        .locator('.wl-steps [aria-current="step"]')
        .filter({ hasText: "能够仿写" })
        .waitFor();
      await writing.fill("觑一眼月老");
      await click("已收藏");
      await saved(p);
      const csv = (await download(p, wl, "导出 CSV")).bytes.toString();
      for (const target of [
        sentence,
        "殿前偷看",
        "AI 预写",
        "练习原句快照来源",
        "覷",
        "能够仿写",
      ])
        assert.ok(csv.includes(target), target);
      await p.evaluate(() => navigator.serviceWorker.ready.then(() => true));
      await p.waitForFunction(() => !!navigator.serviceWorker.controller);
      await context.setOffline(true);
      await p.reload();
      await wl.locator(".wl-proof").waitFor({ timeout: 25000 });
      await click("仿写本");
      await detail("觑");
      assert.equal(await writing.inputValue(), "觑一眼月老");
      assert.equal(
        await wl.locator(".wl-written").getByText(sentence).count(),
        1,
      );
      await capture(p, "lab-practice");
      await p.setViewportSize({ width: 320, height: 650 });
      await capture(p, "lab-narrow-detail");
      await click("选词列表");
      await click("反向词典");
      await wl.locator(".wl-item").first().waitFor();
      await capture(p, "lab-narrow");
      for (const [width, height] of [
        [320, 650],
        [375, 580],
        [667, 335],
        [782, 540],
        [1024, 768],
      ]) {
        await p.setViewportSize({ width, height });
        await click("场景词库");
        await filter.selectOption({ label: "目光" });
        await detail("觑");
        const over = await wl
          .locator(
            ".wl-frame, .wl-top, .wl-right, .wl-left, .wl-counters, .wl-authority, .wl-proof, .wl-chips, .wl-tabs",
          )
          .evaluateAll((els) =>
            els
              .filter(
                (el) => el.clientWidth && el.scrollWidth > el.clientWidth + 1,
              )
              .map((e) => e.className),
          );
        assert.deepEqual(over, [], String(width));
        await button(wl, "选词列表")
          .isVisible()
          .then((visible) => (visible ? click("选词列表") : null));
      }
      await p.setViewportSize({ width: 1440, height: 920 });
      await click("用词对比");
      await detail("打卡");
      await capture(p, "lab-compare");
      assert.match(
        await wl.locator(".wl-quote").first().innerText(),
        /AI 预写/,
      );
      await wl
        .getByRole("button", { name: /^回到原文 / })
        .first()
        .click();
      const rd = p.locator(".rd-frame");
      await rd
        .locator(".rd-note h3")
        .getByText("打卡", { exact: true })
        .waitFor({ timeout: 20000 });
      await rd.getByText(/墨文示例原文 · AI 预写/).waitFor();
      await button(rd, "返回研习").click();
      await wl.locator(".wl-quote").first().waitFor({ timeout: 20000 });
      assert.equal(await wl.locator(".wl-top h3").innerText(), "打卡");
      await click("精彩搭配");
      await filter.selectOption({ label: "古今反差" });
      await wl
        .getByText(/原文二/)
        .first()
        .waitFor();
      await capture(p, "lab-craft");
      for (const option of [
        "动作细节",
        "动宾搭配",
        "修饰语",
        "熟语与化用",
        "双关线索",
        "前后呼应",
        "古今反差",
      ]) {
        await filter.selectOption({ label: option });
        await wl.locator(".wl-item").first().waitFor();
        await wl
          .locator(".wl-method")
          .filter({ hasText: option })
          .first()
          .waitFor();
      }
      await click("关闭用词研习");
      await context.setOffline(false);
      assert.deepEqual(errors, []);
      assert.ok(requests.find((s) => s.includes("jieba-frequency")));
    } catch (e) {
      await capture(p, "lab-one-error");
      t.diagnostic(JSON.stringify(errors.slice(0, 5)));
      t.diagnostic(
        (await wl.innerText({ timeout: 1000 }).catch(() => "")).slice(0, 320),
      );
      throw e;
    }
  },
);

test(
  "三方语料独立计数，词云联动阅读，预览后写入作品，备份可带走进度和来源",
  { timeout: 175000 },
  async (t) => {
    const { app, open, errors } = await setup(t);
    let { page: p, context } = await open();
    const original = "值官看了一眼簿子，一时语塞。",
      changed = "值官觑了一眼簿子，一时语塞。";
    const ref =
      "第三章 迟到\n他隔帘觑了天官一眼，心中踟蹰。庭上点卯，他又觑了门外一眼。\n他朝掌心呵了口气，把斑驳的墨迹遮住。有人说，仙官打卡也要按时。散朝之后，他又朝掌心呵了口气。";
    const comp = "天官点卯之前，先点卯一次。众人都在议论点卯。";
    const sentence = "主簿从檐下觑了值官一眼。";
    const wl = () => p.locator(".wl-frame"),
      click = (n) => button(wl(), n).click(),
      row = (w) =>
        wl()
          .locator('.wl-item[data-word="' + w + '"]')
          .first(),
      proof = () => wl().locator(".wl-text").waitFor({ timeout: 28000 });
    const choose = async (w) => {
      await row(w).click({ timeout: 24000 });
      await wl().locator(".wl-top h3").filter({ hasText: w }).waitFor();
      await proof();
    };
    const counts = () => wl().locator(".wl-counters strong").allTextContents();
    const paste = async (title, text) => {
      if (await p.locator(".wc-analysis").count())
        await button(p, "词云研习室").click();
      await importMenu(p);
      const dialog = p.getByRole("dialog");
      await dialog.getByLabel("作品标题").fill(title);
      await dialog.getByLabel("作品正文").fill(text);
      await button(dialog, "生成词云").click();
      await dialog.waitFor({ state: "hidden" });
      await frequencyView(p);
      await p.locator(".wc-word").first().waitFor();
      await saved(p);
    };
    try {
      await p.goto(app);
      await editor(p);
      await body(p).fill(original);
      await p.getByLabel("本章细纲").fill("觑觑觑，点卯");
      await saved(p);
      await button(p, "词云研习室").click();
      await paste("点卯细则", comp);
      await paste("巡天札记", ref);
      await button(p, "用词研习").first().click();
      await click("设置对照范围");
      const form = wl().locator(".wl-scope");
      await form.getByRole("checkbox", { name: "巡天札记" }).check();
      await form
        .getByLabel(/通用词频/)
        .selectOption({ label: "对照《点卯细则》" });
      await capture(p, "lab-books");
      await click("应用范围");
      await click("用词对比");
      await choose("点卯");
      assert.deepEqual(await counts(), ["1 次", "0 次", "3 次"]);
      await choose("觑");
      assert.deepEqual(await counts(), ["2 次", "0 次", "0 次"]);
      await click("展开对比词云");
      const cloud = wl().getByRole("group", { name: "选择对比词查看原文" });
      await button(cloud, "觑").click();
      await p
        .locator("[data-sonner-toast]")
        .first()
        .waitFor({ state: "detached" });
      await capture(p, "lab-cloud");
      const png = await download(p, wl(), "下载对比云图 PNG");
      assert.ok(png.name.endsWith(".png") && png.bytes.length > 1200);
      await click("收起对比词云");
      await wl().getByLabel("选择分组").selectOption({ label: "正文未用" });
      await choose("觑");
      await click("收藏");
      await click("加入词云专有词");
      await button(wl(), "移出专有词").waitFor({ timeout: 25000 });
      await proof();
      const exported = (await download(p, wl(), "导出 CSV")).bytes.toString();
      for (const piece of [
        "巡天札记",
        "点卯细则",
        "他隔帘觑了天官一眼",
        "第2段",
        "对照次数",
        "覷",
        "参考原文",
        "原表",
      ])
        assert.ok(exported.includes(piece), piece);
      await wl()
        .getByRole("button", { name: /回到原文 巡天札记/ })
        .first()
        .click();
      const rd = p.locator(".rd-frame");
      await rd
        .locator(".rd-note h3")
        .filter({ hasText: "觑" })
        .waitFor({ timeout: 24000 });
      assert.match(await rd.locator(".rd-note").innerText(), /巡天札记/);
      await capture(p, "lab-reader");
      await actions(rd);
      await rd.locator(".rd-open-lab").click();
      await proof();
      assert.equal(await wl().locator(".wl-top h3").innerText(), "觑");
      assert.match(
        await wl().locator(".wl-quote").first().innerText(),
        /他隔帘/,
      );
      await click("关闭用词研习");
      await button(rd, "返回研习").click();
      await proof();
      assert.deepEqual(await counts(), ["2 次", "0 次", "0 次"]);
      await click("精彩搭配");
      await wl().getByLabel("选择分组").selectOption({ label: "前后呼应" });
      await choose("呵了口气");
      const q = wl().locator(".wl-quote");
      assert.match(await q.nth(0).innerText(), /斑驳/);
      assert.match(await q.nth(1).innerText(), /散朝之后/);
      await click("练一句");
      await proof();
      await click("标为已理解");
      await click("关闭用词研习");
      await button(p, "我的收藏 1").click();
      const fav = p.getByRole("dialog");
      await fav.getByText(/参考原文.*巡天札记/).waitFor();
      const favorite = (await download(p, fav, "导出收藏")).bytes.toString();
      assert.ok(favorite.includes("巡天札记") && favorite.includes("覷"));
      await button(fav, "查看出处与仿写").click();
      await proof();
      assert.equal(await wl().locator(".wl-top h3").innerText(), "觑");
      await wl().getByLabel("我的仿写", { exact: true }).fill(sentence);
      await click("保存仿写");
      await wl().locator(".wl-written").waitFor();
      await click("关闭用词研习");
      await saved(p);
      await p.reload();
      await p.goto(app);
      await editor(p);
      assert.equal(await body(p).inputValue(), original);
      const selectLook = async () => {
        await body(p).focus();
        await body(p).evaluate((e) => {
          const at = e.value.indexOf("看");
          e.setSelectionRange(at, at + 1);
        });
        await p.locator(".mw-open-lab").click();
        await proof();
        assert.equal(await wl().getByLabel("反向查词描述").inputValue(), "看");
        await choose("觑");
      };
      await selectLook();
      await click("预览替换");
      await wl()
        .locator(".wl-preview del")
        .getByText("看", { exact: true })
        .waitFor();
      await capture(p, "lab-replace");
      await click("取消");
      await click("关闭用词研习");
      await editor(p);
      assert.equal(await body(p).inputValue(), original);
      await selectLook();
      await click("预览替换");
      await click("确认替换");
      await editor(p);
      assert.equal(await body(p).inputValue(), changed);
      await button(p, "撤销").first().click();
      assert.equal(await body(p).inputValue(), original);
      await selectLook();
      await click("预览替换");
      await click("确认替换");
      await saved(p);
      assert.equal(await body(p).inputValue(), changed);
      await p.locator(".mw-open-lab").click();
      await click("仿写本");
      await choose("觑");
      await wl()
        .locator('.wl-steps [aria-current="step"]')
        .filter({ hasText: "已在作品中使用" })
        .waitFor();
      assert.match(
        await wl().locator(".wl-quote").last().innerText(),
        /值官觑/,
      );
      await click("预览写入");
      assert.equal(
        await wl().locator(".wl-preview mark").innerText(),
        sentence,
      );
      await click("取消");
      await click("关闭用词研习");
      await saved(p);
      await p.locator(".web-backup-button").click();
      const backup = await download(p, p.getByRole("dialog"), "导出完整备份");
      const ws = JSON.parse(backup.bytes);
      const study = ws.library.wordStudy;
      const target = study.learning.find((c) => c.word === "觑");
      assert.ok(target.firstUse);
      assert.equal(target.exercises[0].text, sentence);
      assert.equal(target.material.start, ref.indexOf("觑"));
      assert.equal(
        study.learning.find((c) => c.word === "呵了口气").material.start,
        ref.indexOf("呵了口气"),
      );
      assert.ok(
        ws.novels[0].project.versions.some((v) =>
          JSON.stringify(v).includes(original),
        ),
      );
      await context.close();
      ({ page: p, context } = await open(""));
      await p.goto(app);
      await editor(p);
      await p.locator(".web-backup-button").click();
      await p.getByLabel("导入备份文件").setInputFiles({
        name: backup.name,
        mimeType: "application/json",
        buffer: backup.bytes,
      });
      await button(p, "继续创作").first().click();
      await editor(p);
      assert.equal(await body(p).inputValue(), changed);
      await body(p).fill(original);
      await saved(p);
      await p.locator(".mw-open-lab").click();
      await click("仿写本");
      await choose("觑");
      assert.ok(
        (
          await wl().locator('.wl-steps [aria-current="step"]').innerText()
        ).includes("能够仿写"),
      );
      assert.ok(
        (await wl().locator(".wl-written").innerText()).includes(sentence),
      );
      assert.match(
        await wl().locator(".wl-quote").first().innerText(),
        /巡天札记/,
      );
      assert.deepEqual(errors, []);
    } catch (e) {
      await capture(p, "lab-two-error");
      t.diagnostic(JSON.stringify(errors.slice(0, 3)));
      t.diagnostic(
        (
          await wl()
            .innerText({ timeout: 500 })
            .catch(() => "")
        ).slice(0, 230),
      );
      throw e;
    }
  },
);

test(
  "从词云中的第二个用例打开研习，保留当前选句与同一书中位置",
  { timeout: 65000 },
  async (t) => {
    const { app, open, errors } = await setup(t);
    const { page: p } = await open();
    await p.goto(app);
    await editor(p);
    await button(p, "词云研习室").click();
    await importMenu(p);
    const dialog = p.getByRole("dialog");
    await dialog.getByLabel("作品标题").fill("一夜");
    const raw = "仙官早早锁了门。仙官半夜又回来取伞。";
    await dialog.getByLabel("作品正文").fill(raw);
    await button(dialog, "生成词云").click();
    await dialog.waitFor({ state: "hidden" });
    await frequencyView(p);
    const word = p.locator(".wc-word", { hasText: /^仙官$/ }).first();
    await word.click();
    await button(p, "下一条例句").click();
    await p
      .locator(".wc-reading blockquote")
      .filter({ hasText: "半夜又回来" })
      .waitFor();
    await button(p, "研习「仙官」").click();
    const wl = p.locator(".wl-frame");
    await wl
      .locator(".wl-quote")
      .first()
      .filter({ hasText: "半夜又回来" })
      .waitFor({ timeout: 18000 });
    await wl
      .getByRole("button", { name: /^回到原文 / })
      .first()
      .click();
    const rd = p.locator(".rd-frame");
    await rd
      .locator(".rd-note h3")
      .filter({ hasText: "仙官" })
      .waitFor({ timeout: 20000 });
    await expand(rd);
    await rd
      .locator(".rd-note blockquote")
      .filter({ hasText: "半夜又回来" })
      .first()
      .waitFor();
    await p.setViewportSize({ width: 320, height: 690 });
    await capture(p, "lab-mobile-jump");
    assert.equal(
      await rd.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      true,
    );
    await button(rd, "返回研习").click();
    await wl
      .locator(".wl-quote")
      .first()
      .filter({ hasText: "半夜又回来" })
      .waitFor({ timeout: 20000 });
    await button(wl, "收藏").click();
    await button(wl, "关闭用词研习").click();
    await p.setViewportSize({ width: 1440, height: 920 });
    await saved(p);
    await p.locator(".web-backup-button").click();
    const backup = await download(p, p.getByRole("dialog"), "导出完整备份");
    const entry = JSON.parse(backup.bytes).library.wordStudy.saved.find(
      (e) => e.word === "仙官",
    );
    assert.equal(entry.start, raw.lastIndexOf("仙官"));
    assert.equal(entry.example, "仙官半夜又回来取伞。");
    assert.deepEqual(errors, []);
  },
);
test("导入、分类、选词、保存与返回", async (t) => {
  const { app, open, errors } = await setup(t);
  const { page: p } = await open();
  p.setDefaultTimeout(13000);
  const workers = [];
  p.on("worker", (w) => workers.push(w.url()));
  const d = p.getByRole("dialog").last(),
    menu = (name) => p.getByRole("menuitem", { name, exact: true });
  const click = async (n, a = p) => button(a, n).click();
  const fill = async (title, text) => {
    await click("导入书籍");
    await menu("粘贴文本").click();
    await d.getByLabel("作品标题").fill(title);
    await d.getByLabel("作品正文").fill(text);
    await click("保存到书架", d);
    await p.locator(".wc-book-row", { hasText: title }).waitFor();
  };

  await p.goto(app + "#library");
  await click("新建分类");
  await d.getByLabel("分类名称").fill("志怪小说");
  await click("保存分类", d);
  await fill(
    "人间旧事",
    "第一章 春回燕归\n林晚从北京出发，沈砚在杭州。她踟蹰又踟蹰，停了一会，嘴唇翕动，抬手掖了掖衣角。桃花簌簌，光影斑驳。须臾，门开了。\n她觑了一眼。\n众人面面相觑。\n她又觑了一眼。",
  );
  await fill("笺上", "忽而窸窸窣窣，门外人步履蹒跚。");
  await click("更多书架操作");
  await menu("重命名分类").click();
  await d.getByLabel("分类名称").fill("古风志怪");
  await click("保存分类", d);
  await p.locator("h1", { hasText: "古风志怪" }).waitFor();

  await click("移动到分类");
  await d.getByLabel("目标分类").selectOption("create");
  await d.getByLabel("分类名称").fill("短篇");
  await click("确认移动", d);
  await p.locator("h1", { hasText: "短篇" }).waitFor();
  await click("更多书架操作");
  await menu("删除分类").click();
  await click("确认删除分类", d);
  await p.locator(".wc-shelf-card", { hasText: "未分类" }).waitFor();
  await p.locator(".wc-shelf-card", { hasText: "古风志怪" }).click();
  assert.equal(await p.locator(".wc-book-row").count(), 1);
  assert.deepEqual(
    workers.filter((n) => n.includes("study-worker")),
    [],
  );
  await p.getByRole("checkbox", { name: "选择《人间旧事》" }).check();
  await click("开始分析");
  const word = (w) =>
    p.locator(".wc-word").filter({ hasText: new RegExp("^" + w + "$") });

  assert.equal(new URL(p.url()).hash, "#analysis");
  const sel = p.getByLabel("用词筛选");
  await word("翕动").waitFor();
  await word("踟蹰").waitFor();
  assert.equal(await word("北京").count(), 0);
  assert.equal(await word("窸窸窣窣").count(), 0);
  const csv = (await download(p, p, "导出词表 CSV")).bytes.toString();
  assert.match(csv, /通用词频 Zipf/);
  assert.match(csv, /翕动.*人间旧事.*https:.*1\.07/);
  assert.doesNotMatch(csv, /窸窸窣窣|笺上/);
  await sel.selectOption("once");
  await word("踟蹰").waitFor({ state: "hidden" });
  await word("翕动").waitFor();
  await sel.selectOption("声音");
  await word("簌簌").waitFor();
  assert.equal(await word("翕动").count(), 0);
  await sel.selectOption("rare");
  await word("翕动").waitFor();
  await sel.selectOption("");
  const search = p.getByLabel("搜索词语");
  await search.fill("踟蹰");
  await word("翕动").waitFor({ state: "hidden" });
  assert.equal(await p.locator(".wc-word").count(), 1);
  await search.clear();
  await word("觑").click();
  await click("查看原文注解");
  await p.locator(".rd-brief-text").waitFor();
  const citation = p.locator(".rd-brief-location");
  assert.match(await citation.innerText(), /第3段/);
  await click("下一处", p.locator(".rd-hop"));
  await citation.filter({ hasText: "第5段" }).waitFor();
  await click("下一处", p.locator(".rd-hop"));
  await citation.filter({ hasText: "第3段" }).waitFor();
  await p.keyboard.press("Escape");
  await word("翕动").click();
  await p.locator(".wc-inspector .wc-reason>summary").click();
  assert.match(
    await p.locator(".wc-inspector .wc-reason").innerText(),
    /1\.07/,
  );
  await click("查看原文注解");
  await p.locator(".rd-brief-text").waitFor();
  assert.equal(await p.locator(".rd-note .rd-toc").isVisible(), false);
  await click("划线并保存");
  await p.locator(".rd-note textarea").first().fill("细看唇形与语气。");
  await saved(p);
  await p.locator(".rd-full>summary").click();
  await p.locator(".rd-verbatim").first().waitFor();
  await p.keyboard.press("Escape");
  await click("词语操作", p.locator(".wc-inspector"));
  await menu("移入命名素材").click();
  await click("命名素材");
  await word("翕动").click();
  await click("词语操作", p.locator(".wc-inspector"));
  await menu("移入写作选词").click();
  await click("写作选词");
  await word("翕动").click();
  await saved(p);
  await p.locator(".web-backup-button").click();
  const restored = JSON.parse(
    (await download(p, d, "导出完整备份")).bytes,
  ).library;
  assert.equal(restored.books.length, 2);
  assert.equal(
    restored.books.find((b) => b.title === "人间旧事").shelf,
    "古风志怪",
  );
  assert.ok(!restored.books.find((b) => b.title === "笺上").shelf);
  assert.deepEqual(restored.wordStudy.shelves, ["古风志怪"]);
  assert.deepEqual(restored.wordStudy.asWriting, ["翕动"]);
  assert.deepEqual(restored.wordStudy.asNames, []);
  assert.equal(restored.wordStudy.excerpts[0].text, "翕动");
  await p.reload();
  await word("翕动").click();
  await click("查看原文注解");
  await p.locator(".rd-brief-text").waitFor();
  assert.equal(
    await p.locator(".rd-note textarea").first().inputValue(),
    "细看唇形与语气。",
  );
  await p.setViewportSize({ width: 320, height: 820 });
  await click("收起笔记");
  await p.keyboard.press("Escape");
  await p.goBack();
  await p.locator(".wc-book-row").waitFor();

  assert.equal(
    await p.getByRole("checkbox", { name: "选择《人间旧事》" }).isChecked(),
    true,
  );
  const noOverflow = async () =>
    assert.equal(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
    );
  await noOverflow();
  await p.goForward();
  await word("翕动").click();
  await p.locator(".wc-popover").waitFor();
  await noOverflow();
  await click("查看原文注解", p.locator(".wc-popover"));
  await p.locator(".rd-brief-text").waitFor();
  await noOverflow();
  assert.deepEqual(errors, []);
});
