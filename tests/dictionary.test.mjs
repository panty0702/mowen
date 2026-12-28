import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { runnerImport } from "vite";

const load = async (name) =>
  (await runnerImport("./lib/" + name + ".ts", { configFile: false })).module;
const bytes = (key) =>
  Uint8Array.from(readFileSync("vendor/moe/" + key + ".bin")).buffer;
const corpus = (name) =>
  JSON.parse(gunzipSync(readFileSync("vendor/reading-" + name + ".bin")));
const { bookKeys, books, zipLink, crossCheck, officialLink } =
  await load("reading-authority");
const { openDictionary, createDictionary } = await load("reading-dictionary");
const { indexBook } = await load("reading-index");
const { explain, excerptRows, transferText, noteLabel } =
  await load("reading-annotation");
const { LibrarySchema } = await load("creative-library");
const { locateText } = await load("reading-text");
const { parseInterpretation, readingPrompt } = await load("reading-prompt");
const editions = await Promise.all(
  bookKeys.map((k) => openDictionary(k, bytes(k))),
);
const samples = corpus("passages");
const dict = createDictionary(editions, samples);
const lookup = (s) => dict.query(s).entries;

test("全部预写笔记可定位原始版本代码行，故事链接与预写摘要来源分开", async () => {
  const { guides, passage } = await load("reading-guides");
  const { lessonSource } = await load("reading-authority");
  for (const note of guides) {
    assert.match(
      lessonSource(note.word),
      /v0\.3\.0\/lib\/reading-guides\.ts#L\d+-L\d+$/u,
    );
    if (note.classic) {
      assert.match(
        passage(note.classic).url,
        /^https:\/\/zh\.wikisource\.org\/wiki\//u,
      );
      assert.match(lessonSource(note.classic, true), /#L\d+-L\d+$/u);
    }
  }
});

test("四部官方辞书逐行还原，行号、栏数、标题、署名、授权文件能对应", () => {
  let count = 0;
  const notices = readFileSync("vendor/moe/NOTICE.md", "utf8");
  for (const { book, meta, read } of editions) {
    const m = books[book];
    assert.ok(
      notices.includes(m.title) &&
        notices.includes(m.version) &&
        notices.includes(m.archiveSha256),
    );
    assert.equal(
      readFileSync("vendor/moe/" + m.license).toString("ascii", 0, 5),
      "%PDF-",
    );
    assert.equal(meta.titles.length, m.rows);
    for (let i = 0; i < m.rows; i++) {
      const row = read(i + 2, meta.titles[i], false);
      assert.equal(row.source.head, meta.titles[i]);
      assert.equal(row.source.row, i + 2);
      assert.equal(Object.keys(row.fields).length, m.columns);
      count++;
    }
  }
  assert.equal(count, 219295);
});
test("简繁检索和多音多义保留原词头、原音、原始字词号及不同版本", () => {
  const [r, c] = lookup("蹒跚");
  assert.equal(r.source.head, "蹣跚");
  assert.equal(c.source.head, "蹣跚");
  assert.equal(r.source.row, 23641);
  assert.equal(c.source.row, 4088);
  assert.equal(r.fields.漢語拼音, "pán shān");
  assert.equal(c.fields.漢語拼音, "mán shān");
  assert.equal(r.fields.字詞號, "007220001");
  assert.match(r.fields.釋義, /歪歪斜斜/);
  assert.equal(lookup("行").length, 11);
  assert.ok(
    lookup("行").some((x) => x.source.book === "mini" && x.fields.解釋),
  );
  assert.deepEqual(
    new Set(lookup("发").map((e) => e.source.head)),
    new Set(["發", "髮"]),
  );
  assert.deepEqual(
    new Set(lookup("髮").map((e) => e.source.head)),
    new Set(["髮"]),
  );
  assert.equal(lookup("江山易改本性难移")[0].source.head, "江山易改，本性難移");
  assert.equal(lookup("江山易改,本性难移")[0].source.row, 93868);
  assert.equal(
    officialLink(r),
    "https://dict.revised.moe.edu.tw/search.jsp?word=" +
      encodeURIComponent("蹣跚"),
  );
  assert.equal(
    crossCheck(r),
    "https://www.zdic.net/hans/" + encodeURIComponent("蹒跚"),
  );
  assert.equal(crossCheck({ source: { term: "x/../?" } }), "");
  assert.equal(zipLink({ book: "invalid", version: "2015_20260929" }), "");
  assert.equal(zipLink({ book: "mini", version: "../no" }), "");
});
test("典源、书证、辨析来自官方字段，句中词、无结果与用例不冒充整句的出处", () => {
  const idiom = lookup("一毛不拔")[0];
  assert.equal(idiom.source.book, "idioms");
  assert.equal(idiom.source.row, 2);
  assert.match(idiom.fields.典源文獻名稱, /孟子/);
  for (const key of [
    "典源文獻內容",
    "書證",
    "辨識-同",
    "辨識-異",
    "近義成語",
    "用法說明-例句",
  ])
    assert.ok(idiom.fields[key]?.trim());
  const hint = dict
    .discover("仙官说，一毛不拔。", [])
    .find((x) => x.word === "一毛不拔");
  assert.equal(hint.authority, "I");
  const proverb = editions[0].meta;
  const row = Number(
    Object.keys(proverb.tags).find((r) => proverb.tags[r] === "P"),
  );
  const word = proverb.titles[row - 2];
  assert.ok(
    dict.discover(word, []).some((x) => x.kind === "P" && x.word === word),
  );
  const partial = dict.query("灯火阑珊处");
  assert.ok(
    partial.entries.length && partial.entries.every((x) => x.contained),
  );
  assert.equal(partial.entries[0].source.head, "燈火闌珊");
  assert.ok(partial.examples.some((x) => x.title.includes("辛弃疾")));
  assert.ok(dict.query("踟蹰").examples.some((x) => x.quote.includes("踟躕")));
  assert.equal(dict.query("踟蹰").examples.length, 2);
  assert.deepEqual(dict.query("鳄霜麂穹"), {
    entries: [],
    examples: [],
    unavailable: [],
  });
});
test("校验和损坏、版本不符或缺少词库时拒绝伪造释义，并保留其它来源", async () => {
  const raw = bytes("mini");
  new Uint8Array(raw)[300] ^= 17;
  await assert.rejects(openDictionary("mini", raw), /校验/);
  await assert.rejects(openDictionary("idioms", bytes("mini")), /校验/);
  const local = createDictionary(editions.slice(1), samples).query("踟蹰");
  assert.deepEqual(local.unavailable, ["revised"]);
  assert.ok(local.examples.length > 0);
  assert.deepEqual(
    local.entries.map((e) => e.source.book),
    ["concised"],
  );
});
test("辞书定位、维基、预写笔记、模型记录、我的批注在备份和 CSV 中保持独立", () => {
  const book = { title: "值夜", id: "test", text: "司夜官在门口踟蹰。" };
  const base = indexBook(book.text, corpus("zh"), samples);
  const hits = new Map(base.hits.map((h) => [h.word, h]));
  const a = explain(
    book,
    locateText(book.text),
    { text: "踟蹰", start: book.text.indexOf("踟蹰") },
    hits,
    dict.query("踟蹰"),
  );
  assert.equal(a.provenance.method, "lesson");
  assert.deepEqual(
    a.provenance.glosses.map((g) => g.kind),
    ["lesson", "wiki"],
  );
  assert.equal(a.provenance.dictionaries.length, 2);
  const e = {
    ...a,
    id: "1",
    createdAt: "2026-01-01",
    note: "自己写的试句",
    noteBy: "reader",
    interpretation: {
      engine: "wllama-4.1.0",
      model: "test-model",
      prompt: "reading-1",
      bytes: 9000,
      createdAt: "2026-01-01",
      analysis: "模型语境测试",
      writing: "模型写作测试",
    },
  };
  const restore = (item) =>
    LibrarySchema.parse({ wordStudy: { excerpts: [item] } }).wordStudy
      .excerpts[0];
  assert.deepEqual(restore(e), e);
  const [head, fields] = excerptRows([e]);
  const row = Object.fromEntries(head.map((h, i) => [h, fields[i]]));
  assert.match(row["辞书原文定位（按版本查原表）"], /119376/);
  assert.match(
    row["辞书原文定位（按版本查原表）"],
    /dict_revised_2015_20260929.zip/,
  );
  assert.ok(!row["辞书原文定位（按版本查原表）"].includes("模型语境测试"));
  assert.equal(row["AI 语境解读"], "模型语境测试");
  assert.equal(row["AI 写作启发"], "模型写作测试");
  assert.equal(row["批注"], "自己写的试句");
  assert.match(row["补充材料来源"], /zh.wiktionary.org/);
  assert.match(row["补充材料来源"], /reading-guides.ts/);
  assert.match(transferText(e, e), /模型语境测试/);
  assert.match(transferText(e, e), /119376/);
  const old = restore({
    ...e,
    interpretation: undefined,
    provenance: undefined,
    noteBy: undefined,
  });
  assert.equal(old.note, e.note);
  assert.match(noteLabel(old), /旧版/);
  assert.doesNotMatch(excerptRows([old])[1].join(" "), /119376/);
  const forged = structuredClone(e);
  forged.provenance.dictionaries[0].book = "__proto__";
  assert.throws(() => restore(forged));
});
test("模型只接收选文和本句。空答、复述、缺项、重复与未解析的内容都不能保存", () => {
  const context = "门前云海翻涌，司夜官仍在踟蹰。";
  const msgs = readingPrompt("踟蹰", context);
  assert.ok(msgs.at(-1).content.includes(context));
  assert.doesNotMatch(JSON.stringify(msgs), /詞典原文|119376|https?:/);
  const ok = {
    analysis: "人物在门前犹豫不决。",
    writing: "换作走动会削弱不确定的感觉。",
  };
  assert.deepEqual(parseInterpretation(JSON.stringify(ok), context), ok);
  for (const invalid of [
    "",
    "{}",
    "bad",
    JSON.stringify({ ...ok, analysis: context }),
    JSON.stringify({ ...ok, writing: ok.analysis }),
    JSON.stringify({ ...ok, writing: "" }),
  ])
    assert.throws(() => parseInterpretation(invalid, context));
});
