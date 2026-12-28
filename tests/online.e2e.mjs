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
async function setup(t) {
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
  return { homepage, app, open, requests, errors };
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
    await page
      .locator(".wc-word", { hasText: /^月老$/ })
      .first()
      .waitFor();
    await button(page, "粘贴文本").click();
    const paste = page.getByRole("dialog");
    await paste.getByLabel("作品标题").fill("云海驿站");
    await paste
      .getByLabel("作品正文")
      .fill("仙鹤捎来一封信，仙鹤又把信衔走了。");
    await button(paste, "生成词云").click();
    await page
      .locator(".wc-word", { hasText: /^仙鹤$/ })
      .first()
      .waitFor();
    await saved(page);
    await page.reload();
    await editor(page);
    await button(page, "词云研习室").click();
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
    await page
      .getByLabel("导入备份文件")
      .setInputFiles({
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
