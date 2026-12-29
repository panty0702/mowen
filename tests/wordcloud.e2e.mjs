// npm run desktop:build && node --test tests/wordcloud.e2e.mjs
// Tests the built renderer in a disposable Chrome context with no native bridge.
import assert from "node:assert/strict";
import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { once } from "node:events";
import path from "node:path";
import test from "node:test";
import { chromium } from "playwright-core";

const root = path.resolve(import.meta.dirname, "..");
const renderer = path.join(root, "desktop-dist", "renderer");
const output = path.join(root, "work", "e2e");
const mime = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".js": "text/javascript",
  ".wasm": "application/wasm",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".woff2": "font/woff2",
};

async function serve(t) {
  await access(path.join(renderer, "index.html")).catch(() => {
    throw new Error("Run npm run desktop:build before the renderer test.");
  });
  // Keep index.html's embedded production CSP in effect, including the WASM policy.
  const server = createServer(async (req, res) => {
    try {
      const pathname = decodeURIComponent(
        new URL(req.url, "http://127.0.0.1").pathname,
      );
      const file = path.resolve(
        renderer,
        pathname === "/" ? "index.html" : "." + pathname,
      );
      if (!file.startsWith(renderer + path.sep))
        return res.writeHead(403).end();
      const body = await readFile(file);
      res.writeHead(200, {
        "Content-Type": mime[path.extname(file)] || "application/octet-stream",
      });
      res.end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  return "http://127.0.0.1:" + server.address().port;
}

test(
  "墨文词云 · 作品导入、研读、导出和素材复用",
  { timeout: 120000 },
  async (t) => {
    const origin = await serve(t);
    await mkdir(output, { recursive: true });
    const browser = await chromium.launch({
      channel: "chrome",
      headless: true,
      downloadsPath: output,
    });
    t.after(() => browser.close());
    const context = await browser.newContext({
      viewport: { width: 1500, height: 960 },
      locale: "zh-CN",
      serviceWorkers: "block",
    });
    const errors = [];
    await context.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.origin === origin || url.protocol === "data:")
        return route.continue();
      errors.push("Off-origin request: " + url.origin);
      return route.abort();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("response", (response) => {
      if (response.status() >= 400)
        errors.push(response.status() + " " + response.url());
    });
    const button = (name, scope = page) =>
      scope.getByRole("button", { name, exact: true });
    const meta = page.locator(".wc-meta");
    const cloud = page.getByRole("group", { name: "选择词语查看原文" });
    const reader = page.locator(".wc-inspector");
    const table = page.getByRole("region", { name: "词频表" });
    const search = table.getByLabel("搜索词语");
    const dialog = page.getByRole("dialog");
    // Radix keeps the portal and focus trap mounted during the exit animation.
    // Wait for both to unmount before opening another dialog or changing views.
    const waitForClose = () =>
      page
        .locator('[data-slot="dialog-overlay"],[data-slot="dialog-content"]')
        .first()
        .waitFor({ state: "detached" });
    const screenshot = (file) =>
      page.screenshot({
        path: path.join(output, file),
        animations: "disabled",
      });
    const menu = (name) => page.getByRole("menuitem", { name, exact: true });
    async function chooseCategory(label, title) {
      await page.locator(".wc-shelf-card", { hasText: label }).click();
      if (title)
        await page
          .getByRole("checkbox", { name: "选择《" + title + "》", exact: true })
          .check();
      else await page.getByLabel("全选当前列表").check();
      await button("开始分析").click();
    }
    async function analysis(count, word) {
      await meta.filter({ hasText: count + " 本" }).waitFor();
      await button(word, cloud).waitFor();
      assert.match(await meta.innerText(), /个词/);
    }
    async function download(label, name) {
      const [file] = await Promise.all([
        page.waitForEvent("download"),
        button(label).click(),
      ]);
      assert.equal(file.suggestedFilename(), name);
      const dest = path.join(output, name);
      await file.saveAs(dest);
      await file.delete();
      return readFile(dest);
    }

    try {
      await page.goto(origin);
      await chooseCategory("AI 预写示例");
      await analysis(3, "洋洋洒洒");
      await screenshot("writing.png");
      const writingCSV = await download("导出词表 CSV", "墨文-词频表.csv");
      assert.match(writingCSV.toString(), /通用词频表行号/);
      assert.match(writingCSV.toString(), /AI 预写/);
      // Reference CSVs are exported by the browser edition from the same
      // public stories. Keep the two builds in sync, including provenance.
      const verifySample = async (bytes, title) => {
        const expected = await readFile(
          path.join(root, "示例", "天庭打工日常-" + title + ".csv"),
          "utf8",
        );
        assert.ok(
          bytes.toString().replaceAll("\r\n", "\n") ===
            expected.replaceAll("\r\n", "\n"),
          title + "应与网页版导出的公开示例一致",
        );
      };
      await verifySample(writingCSV, "写作选词");
      await button("词频统计").click();
      await analysis(3, "加班");
      assert.match(await meta.innerText(), /示例/);
      await screenshot("demo.png");
      const demoCsv = await download("导出词表 CSV", "墨文-词频表.csv");
      await verifySample(demoCsv, "词频表");
      const demoPng = await download("下载词云 PNG", "墨文-关键词云.png");
      assert.match(demoCsv.toString(), /"月老","名词","20","3"/);
      await writeFile(path.join(output, "demo.csv"), demoCsv);
      await writeFile(path.join(output, "demo-cloud.png"), demoPng);
      await button("加班", cloud).click();
      assert.equal(
        await reader.locator(".wc-keyword strong").innerText(),
        "加班",
      );
      assert.equal(await reader.locator("mark").first().innerText(), "加班");
      const first = await reader.locator("blockquote").innerText();
      await button("下一条例句", reader).click();
      assert.notEqual(await reader.locator("blockquote").innerText(), first);
      await page.getByLabel("词云权重").selectOption("score");
      await page.getByLabel("词云权重").selectOption("count");
      await button("重新排布").click();
      const png = await download("下载词云 PNG", "墨文-关键词云.png");
      assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
      assert.ok(png.readUInt32BE(16) > 800 && png.readUInt32BE(20) > 500);
      t.diagnostic("示例、词云选词、切换例句和 PNG 下载通过");

      await button("词云研习室").click();
      await button("导入书籍").click();
      const [chooser] = await Promise.all([
        page.waitForEvent("filechooser"),
        menu("上传作品").click(),
      ]);
      assert.ok(chooser.isMultiple());
      await chooser.setFiles(
        ["tingban.docx", "taoyuan.epub"].map((name) =>
          path.join(import.meta.dirname, "fixtures", name),
        ),
      );
      await button("开始分析").click();
      await button("词频统计").click();
      await analysis(2, "星官");
      assert.doesNotMatch(await meta.innerText(), /示例/);
      await button("星官", cloud).click();
      assert.deepEqual(await reader.locator(".wc-stats b").allTextContents(), [
        "3",
        "2",
      ]);
      assert.match(await reader.locator("cite").innerText(), /tingban/);
      await button("下一条例句", reader).click();
      assert.match(await reader.locator("cite").innerText(), /taoyuan/);
      const csv = await download("导出词表 CSV", "墨文-词频表.csv");
      assert.equal(csv.subarray(0, 3).toString("hex"), "efbbbf");
      assert.match(csv.toString(), /"天庭","名词","3","2"/);
      assert.doesNotMatch(csv.toString(), /月老|金鸡|打卡/);
      await table.getByLabel("筛选词性").selectOption("名词");
      assert.equal(await button("名词").getAttribute("aria-pressed"), "true");
      await search.fill("星官");
      assert.equal(await table.locator("tbody tr").count(), 1);
      await button("星官", table).click();
      await dialog.locator("mark").first().waitFor();
      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "hidden" });
      await search.fill("");
      await button("名词").click();
      await button("词频", table).click();
      await button("词频", table).click();
      assert.equal(
        await table.locator("th[aria-sort=descending]").innerText(),
        "词频",
      );
      t.diagnostic(
        "DOCX 与 EPUB 合并统计、示例隔离、CSV、筛选、搜索及表格研读通过",
      );

      const title = "云海驿站";
      const phrase = "云海传信司";
      const note = "云海传信司的信鸽申请了带薪换羽。";
      await button("词云研习室").click();
      await button("导入书籍").click();
      await menu("粘贴文本").click();
      await dialog.getByLabel("作品标题").fill(title);
      await dialog
        .getByLabel("作品正文")
        .fill(
          "云海传信司的信鸽落在窗台。云海传信司又派信鸽送信。窗台上的信鸽不肯走。",
        );
      await button("生成词云", dialog).click();
      await waitForClose();
      await button("词频统计").click();
      await analysis(1, "信鸽");
      await button("更多分析操作").click();
      await menu("分词与显示设置").click();
      await dialog.getByLabel(/专有词/).fill(phrase);
      await dialog.getByLabel(/忽略词/).fill("窗台");
      await button("应用设置", dialog).click();
      await waitForClose();
      await analysis(1, phrase);
      await button(phrase, cloud).click();
      assert.deepEqual(await reader.locator(".wc-stats b").allTextContents(), [
        "2",
        "1",
      ]);
      assert.equal(await button("窗台", table).count(), 0);
      await button("收藏词语", reader).click();
      await button("词语操作", reader).click();
      await menu("写练习").click();
      await dialog.getByLabel("我的练习").fill(note);
      await button("保存到收藏", dialog).click();
      await waitForClose();
      await reader.getByText(note).waitFor();
      await button("词语操作", reader).click();
      await menu("存入素材库").click();
      assert.equal(await dialog.getByLabel("素材内容").inputValue(), note);
      const novel = await dialog.locator("option:checked").textContent();
      await button("确认存入", dialog).click();
      await waitForClose();
      await page.locator(".save-state", { hasText: "已保存到本机" }).waitFor();
      await page.reload();
      await analysis(1, phrase);
      await page.locator(".wc-links button", { hasText: "我的收藏" }).click();
      await dialog.getByText(note).waitFor();
      const saved = await download("导出收藏", "墨文-我的收藏.csv");
      assert.ok(
        saved.toString().includes(title) && saved.toString().includes(note),
      );
      await page.keyboard.press("Escape");
      await waitForClose();
      t.diagnostic(
        "粘贴、专有词和忽略词、收藏、练习、本机持久化和导出收藏通过",
      );

      await button("拆书与风格库").click();
      await page.getByRole("heading", { name: title }).waitFor();
      await button("查看词云").click();
      await analysis(1, phrase);
      await button("我的作品").click();
      await button(
        "继续创作",
        page.locator("article", { hasText: novel }),
      ).click();
      // Use only the built-in fictional novel for screenshots and navigation
      // regression checks. All model calls and off-origin traffic are blocked.
      await page.locator(".editor-area").waitFor();
      await page.mouse.move(0, 0);
      await page.locator(".save-state", { hasText: "已保存到本机" }).waitFor();
      await screenshot("editor.png");
      for (const [name, file] of [
        ["故事大纲", "outline.png"],
        ["人物设定", "characters.png"],
        ["作品总览", "overview.png"],
        ["AI 编辑室", "review.png"],
      ]) {
        await button(name).click();
        await page.locator(".breadcrumbs").getByText(name).waitFor();
        await page.mouse.move(0, 0);
        await screenshot(file);
      }
      await button("创作工具箱").click();
      await button("素材资料库").click();
      const card = page.locator(".material-item", { hasText: note });
      await card.waitFor();
      const sourceNotice = await card.innerText();
      assert.ok(
        sourceNotice.includes("词云研习室 · 参考原文 · 《" + title + "》"),
      );
      assert.match(sourceNotice, /位置 \d+/u);
      await button("插入当前章节", card).click();
      await page.locator(".breadcrumbs").getByText("正文创作").waitFor();
      await button("词云研习室").click();
      await chooseCategory("我的作品", novel);
      await analysis(1, phrase);
      assert.ok((await reader.locator("cite").innerText()).includes(novel));
      t.diagnostic("拆书库跳转、素材库、章节插入、按小说正文重新分析通过");

      await page.setViewportSize({ width: 390, height: 844 });
      await page.reload();
      await button("书籍分类").first().click();
      await chooseCategory("全部参考书", title);
      await analysis(1, phrase);
      await screenshot("narrow.png");
      await button(phrase, cloud).click();
      await dialog.locator("mark").first().waitFor();
      assert.ok((await dialog.locator("cite").innerText()).includes(title));
      await screenshot("narrow-reader.png");
      t.diagnostic("窄屏选择语料、点击云图和弹窗研读通过");
      assert.deepEqual(errors, []);
    } catch (error) {
      await screenshot("failure.png").catch(() => {});
      t.diagnostic("Page errors: " + JSON.stringify(errors));
      t.diagnostic((await page.locator("body").innerText()).slice(0, 650));
      throw error;
    }
  },
);
