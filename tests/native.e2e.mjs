import { _electron as electron } from "playwright-core";
import { mkdtemp, readFile, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import assert from "node:assert/strict";

const work = path.resolve("work");
await mkdir(work, { recursive: true });
const directory = await mkdtemp(path.join(work, "native-"));
// A synthetic pre-0.2 library. No real user profile or key file is involved.
const legacy = {
  version: 1,
  activeNovel: "old-novel",
  activeChapter: "old-chapter",
  goal: 3000,
  assets: [],
  workflows: [],
  novels: [
    {
      id: "old-novel",
      title: "旧书测试",
      genre: "仙侠",
      synopsis: "",
      world: "",
      outline: "",
      characters: [],
      chapters: [
        {
          id: "old-chapter",
          title: "开篇",
          content: "原有正文不能修改。",
          outline: "",
          status: "draft",
        },
      ],
    },
  ],
  library: { recipes: [], books: [], styles: [], ideas: [] },
};
await mkdir(path.join(directory, "data"));
await writeFile(
  path.join(directory, "data/workspace.json"),
  JSON.stringify(legacy),
);
const executablePath = path.resolve("release/win-unpacked/Mowen.exe");
const app = await electron.launch({
  executablePath,
  args: ["--user-data-dir=" + directory],
  env: { ...process.env, MOWEN_DESKTOP_TEST: "1", MOWEN_TEST_DATA: directory },
  timeout: 20000,
});
let page;
try {
  page = await app.firstWindow({ timeout: 15000 });
  page.setDefaultTimeout(10000);
  page.on("pageerror", (e) => console.error(e));
  page.on("console", (m) => {
    if (m.type() === "error") console.error(m.text());
  });
  page.on("requestfailed", (r) =>
    console.error("failed", r.url().slice(0, 100), r.failure()),
  );
  const button = (name) => page.getByRole("button", { name, exact: true });
  const frequency = () => button("词频统计").dispatchEvent("click");
  const expand = async () =>
    reader.locator(".rd-full > summary").dispatchEvent("click");
  await page
    .locator(".wc-shelf-card", { hasText: "AI 预写示例" })
    .dispatchEvent("click");
  await page.getByLabel("全选当前列表").dispatchEvent("click");
  await button("开始分析").dispatchEvent("click");
  await page.locator(".wc-word").first().waitFor();
  const info = await page.evaluate(() => window.mowenDesktop.info());
  assert.equal(path.resolve(info.directory), path.join(directory, "data"));
  const manifest = JSON.parse(await readFile("package.json", "utf8"));
  assert.equal(info.version, manifest.version);
  console.log(
    "Isolated native bridge",
    info.version,
    info.encrypted,
    await page.locator(".wc-meta").innerText(),
  );
  // The test window stays hidden. Chromium may suspend animation frames, so
  // avoid actions that wait for paint or the screenshot compositor.
  const cloudTerm = (word) =>
    page.locator(".wc-word").filter({ hasText: new RegExp("^" + word + "$") });
  await cloudTerm("洋洋洒洒").dispatchEvent("click");
  assert.equal(await cloudTerm("月老").count(), 0);
  assert.equal(await page.locator(".wc-inspector .wc-reason").count(), 1);
  await page
    .locator(".wc-inspector .wc-reason > summary")
    .dispatchEvent("click");
  assert.match(
    await page.locator(".wc-inspector .wc-reason").innerText(),
    /Zipf [0-9]+\.[0-9]{2}/,
  );
  await button("命名素材").dispatchEvent("click");
  await cloudTerm("月老").waitFor();
  assert.equal(await cloudTerm("洋洋洒洒").count(), 0);
  await frequency();
  await page.locator(".wc-word", { hasText: /^天庭$/ }).dispatchEvent("click");
  await button("收藏词语").dispatchEvent("click");
  await button("阅读原文").dispatchEvent("click");
  const reader = page.locator(".rd-frame");
  await reader
    .locator(".rd-tip", { hasText: "洋洋洒洒" })
    .dispatchEvent("click");
  await reader.locator(".rd-brief[data-origin=dictionary]").waitFor();
  assert.equal(
    await reader.locator(".rd-dict-card").first().isVisible(),
    false,
  );
  await expand();
  await reader.locator(".rd-dict-card").first().waitFor();
  assert.equal(await reader.locator(".rd-dict-card").count(), 2);
  assert.match(
    await reader.locator(".rd-dict-card").first().innerText(),
    /洋洋灑灑/,
  );
  await reader
    .getByRole("button", { name: "划线并保存" })
    .dispatchEvent("click");
  await reader.getByText("已收入摘录本").waitFor();
  await reader.getByLabel("我的批注").fill("篇幅和事由的反差。");
  await reader
    .locator(".rd-tabs button", { hasText: "查辞书" })
    .dispatchEvent("click");
  await button("一毛不拔").dispatchEvent("click");
  await expand();
  await reader.locator(".rd-dict-card", { hasText: "孟子" }).first().waitFor();
  assert.equal(await reader.locator(".rd-dict-card").count(), 3);
  assert.match(
    await reader.locator("[data-layer=usage] .rd-doc").first().textContent(),
    /辨識-異/,
  );
  await reader
    .locator(".rd-tabs button", { hasText: "词句注解" })
    .dispatchEvent("click");
  await expand();
  if (process.env.MOWEN_TEST_MODEL) {
    await reader
      .getByLabel("选择本机 GGUF 模型")
      .setInputFiles(process.env.MOWEN_TEST_MODEL);
    await button("解读这句话").dispatchEvent("click", undefined, {
      timeout: 80000,
    });
    await reader.locator(".rd-ai-preview").waitFor({ timeout: 130000 });
    await button("保存这次解读").dispatchEvent("click");
    await button("移除已存解读").waitFor();
    await button("卸载模型").dispatchEvent("click");
    console.log("Native local GGUF, preview and acceptance passed");
  }
  await button("关闭阅读").dispatchEvent("click");
  await reader.waitFor({ state: "detached" });
  await button("词云研习室").dispatchEvent("click");
  await button("新建分类").dispatchEvent("click");
  await page.getByLabel("分类名称").fill("来稿");
  await button("保存分类").dispatchEvent("click");
  await page.locator("h1", { hasText: "来稿" }).waitFor();
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles([
      "tests/fixtures/tingban.docx",
      "tests/fixtures/taoyuan.epub",
    ]);
  await button("开始分析").dispatchEvent("click");
  await frequency();
  await page.locator(".wc-word", { hasText: /^星官$/ }).waitFor();
  await page.locator(".save-state", { hasText: "已保存到本机" }).waitFor();
  await page.reload();
  await frequency();
  await page.locator(".wc-word", { hasText: /^星官$/ }).waitFor();
  await page.locator(".wc-links button", { hasText: /我的收藏\s*1/ }).waitFor();
  const data = JSON.parse(
    await readFile(path.join(directory, "data/workspace.json"), "utf8"),
  );
  assert.equal(data.library.books.length, 2);
  assert.ok(data.library.books.every((b) => b.shelf === "来稿"));
  assert.deepEqual(data.library.wordStudy.shelves, ["来稿"]);
  assert.equal(data.library.wordStudy.saved[0].word, "天庭");
  assert.equal(data.library.wordStudy.excerpts[0].text, "洋洋洒洒");
  assert.equal(data.library.wordStudy.excerpts[0].note, "篇幅和事由的反差。");
  const excerpt = data.library.wordStudy.excerpts[0];
  assert.equal(excerpt.provenance.dictionaries[0].row, 155187);
  assert.equal(excerpt.provenance.dictionaries[0].version, "2015_20260929");
  assert.equal(excerpt.noteBy, "reader");
  if (process.env.MOWEN_TEST_MODEL)
    assert.equal(excerpt.interpretation.engine, "wllama-4.1.0");
  assert.deepEqual(data.novels, legacy.novels);
  console.log("Native storage, WASM, import and reload passed");
  await button("词云研习室").dispatchEvent("click");
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles({
      name: "读书.txt",
      mimeType: "text/plain",
      buffer: Buffer.from(
        "傍晚，横笛吹起。人有悲欢离合，月有阴晴圆缺。仙官说道，磨刀不误砍柴工。",
        "utf8",
      ),
    });
  await button("开始分析").dispatchEvent("click");
  await frequency();
  await page.locator(".wc-word", { hasText: "仙官" }).first().waitFor();
  await button("阅读原文").dispatchEvent("click");
  await reader
    .locator(".rd-tip", { hasText: "人有悲欢离合" })
    .first()
    .dispatchEvent("click");
  await expand();
  await reader.locator(".rd-example a", { hasText: "苏轼" }).waitFor();
  await reader
    .locator(".rd-prose mark", { hasText: "傍晚" })
    .first()
    .dispatchEvent("click");
  await expand();
  await reader.locator(".rd-cites").waitFor();
  await button("关闭阅读").dispatchEvent("click");
  await reader.waitFor({ state: "detached" });
  console.log("Native reading notes, dictionary and classical passages passed");

  const lab = page.locator(".wl-frame");
  const pickTab = async (name) =>
    lab.getByRole("button", { name, exact: true }).dispatchEvent("click");
  await button("用词研习").first().dispatchEvent("click");
  await lab
    .locator(".wl-proof", { hasText: "語塞" })
    .waitFor({ timeout: 28000 });
  await lab
    .locator(".wl-tally")
    .filter({ hasNotText: /正在查|查找中/ })
    .waitFor({ timeout: 25000 });
  assert.match(await lab.locator(".wl-rates").innerText(), /结巴权重/);
  assert.match(await lab.locator(".wl-demo").innerText(), /AI 预写/);
  await pickTab("场景词库");
  await lab.locator('.wl-item[data-word="觑"]').dispatchEvent("click");
  await lab.locator(".wl-proof", { hasText: "覷" }).waitFor();
  await pickTab("练一句");
  const imitation = "他觑了天官一眼，把半截奏折塞回袖里。";
  await lab.getByLabel("我的仿写", { exact: true }).fill(imitation);
  await pickTab("保存仿写");
  await lab.locator(".wl-written", { hasText: imitation }).waitFor();
  await pickTab("精彩搭配");
  await lab.locator(".wl-method").first().waitFor();
  await pickTab("用词对比");
  await lab.locator(".wl-quote", { hasText: "读书" }).first().waitFor();
  await lab
    .getByRole("button", { name: /^回到原文 / })
    .first()
    .dispatchEvent("click");
  await reader.locator(".rd-note h3").first().waitFor({ timeout: 22000 });
  await reader
    .locator(".rd-note .rd-faint[role=status]")
    .first()
    .waitFor({ state: "detached", timeout: 22000 });
  await button("返回研习").dispatchEvent("click");
  await lab.locator(".wl-quote").first().waitFor({ timeout: 22000 });
  await pickTab("关闭用词研习");
  await lab.waitFor({ state: "detached" });
  await page.locator(".save-state", { hasText: "已保存到本机" }).waitFor();
  await page.reload();
  await frequency();
  await page.locator(".wc-word").first().waitFor();
  await button("用词研习").first().dispatchEvent("click");
  await pickTab("仿写本");
  await lab
    .locator('.wl-item[data-word="觑"]')
    .dispatchEvent("click", { timeout: 20000 });
  await lab.locator(".wl-written", { hasText: imitation }).waitFor();
  await pickTab("关闭用词研习");
  await lab.waitFor({ state: "detached" });
  const afterStudy = JSON.parse(
    await readFile(path.join(directory, "data/workspace.json"), "utf8"),
  );
  const course = afterStudy.library.wordStudy.learning.find(
    (c) => c.word === "觑",
  );
  assert.equal(course?.exercises[0].text, imitation);
  assert.equal(course?.material.origin, "ai");
  assert.equal(course?.material.dictionary.head, "覷");
  assert.deepEqual(afterStudy.novels, legacy.novels);
  console.log("Native word lab, original citations and 5 study views passed");
  await button("词云研习室").dispatchEvent("click");
  const start = Date.now();
  const text = "天庭打卡。".repeat(600000);
  assert.equal(text.length, 3000000);
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles({
      name: "长篇测试.txt",
      mimeType: "text/plain",
      buffer: Buffer.from(text, "utf8"),
    });
  await button("开始分析").dispatchEvent("click");
  await frequency();
  await page.locator(".wc-meta", { hasText: "3,000,000" }).waitFor();
  await page
    .locator(".wc-word", { hasText: /^天庭$/ })
    .waitFor({ timeout: 60000 });
  assert.ok(
    (
      await page
        .locator(".wc-word", { hasText: /^天庭$/ })
        .getAttribute("title")
    ).includes("600000"),
  );
  await page.locator(".save-state", { hasText: "已保存到本机" }).waitFor();
  console.log(
    "3M characters, word count verified in",
    Date.now() - start,
    "ms",
  );
  await button("用词研习").first().dispatchEvent("click");
  await pickTab("用词对比");
  await lab
    .locator('.wl-item[data-word="打卡"]')
    .dispatchEvent("click", { timeout: 60000 });
  await lab
    .locator(".wl-counters strong", { hasText: "600,000" })
    .first()
    .waitFor({ timeout: 24000 });
  await pickTab("关闭用词研习");
  console.log("Native 3M reference and word lab frequency passed");
} catch (e) {
  console.error(
    await page
      ?.locator(".wc-meta")
      .innerText({ timeout: 2000 })
      .catch(() => ""),
  );
  throw e;
} finally {
  await app.close();
}
