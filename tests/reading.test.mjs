import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { runnerImport } from "vite";

const get = async (name) =>
  (await runnerImport("./lib/" + name + ".ts", { configFile: false })).module;
const unpack = (name) =>
  JSON.parse(
    gunzipSync(
      readFileSync(
        new URL("../vendor/reading-" + name + ".bin", import.meta.url),
      ),
    ),
  );
const words = unpack("zh");
const passages = unpack("passages");
const { indexBook, readingPicks, wordIndex } = await get("reading-index");
const { explain, excerptRows } = await get("reading-annotation");
const { passage, wikiLink } = await get("reading-guides");
const { exampleLink } = await get("reading-passages");
const {
  locateText,
  contextFor,
  markedPage,
  anchored,
  position,
  anchor,
  snippetAt,
} = await get("reading-text");
const { LibrarySchema, mergeStudy, emptyStudy } = await get("creative-library");
const book = {
  id: "book:b",
  title: "夜班",
  text: [
    "第一章 值夜",
    "傍晚，值日仙官在灯火阑珊处踟蹰。",
    "“磨刀不误砍柴工！”他又说，“吃一堑，长一智。”",
    "朱批只写了一个「准」字。\n\n我却整夜没敢阖眼。",
    "人有悲欢离合，月有阴晴圆缺。",
    "树倒猢狲散。欲速则不达。",
    "老话说，金鸡一叫，俸禄就到。",
    "第二章 下值",
    "一盏灯。灯火阑珊处还有一盏灯。",
    "月影仙君要刨他家屋顶。斑駁。一清二楚。",
    "天生我材必有用,千金散尽还复来。",
    "人生若只如初见。",
    "朝簿落朱，暮簿落霜。",
    "井中有一弯月，像一枚折过的银钩。",
    "路漫漫其修远兮，吾将上下而求索。",
  ].join("\n\n"),
};
const index = locateText(book.text);
const result = indexBook(book.text, words, passages);
const hits = new Map(result.hits.map((h) => [h.word, h]));
const annotation = (text) =>
  explain(book, index, { start: book.text.indexOf(text), text }, hits);
const note = (text, id = "entry") => ({
  ...annotation(text),
  id,
  createdAt: "2026-01-01",
  note: "试写",
});

test("低频须有词汇证据，长熟语不受最低词频及切分影响", () => {
  assert.ok(words.filter((w) => w[3]).length > 44000);
  assert.ok(passages.reduce((n, p) => n + p[2].length, 0) > 26000);
  assert.equal(result.complete, true);
  const picks = readingPicks(result.hits, new Set(["斑駁"]), ["树倒猢狲散"]);
  const set = new Set(picks.map((h) => h.word));
  for (const phrase of [
    "踟蹰",
    "磨刀不误砍柴工",
    "吃一堑，长一智",
    "灯火阑珊处",
    "金鸡一叫，俸禄就到",
    "斑駁",
  ])
    assert.ok(set.has(phrase), phrase);
  assert.equal(hits.get("灯火阑珊处").count, 2);
  assert.equal(hits.get("金鸡一叫，俸禄就到").kind, "S");
  assert.ok(!set.has("树倒猢狲散") && !set.has("家屋") && !set.has("月影仙君"));
  const one = { word: "试读", kind: "R", start: 0, count: 1, meaning: "" };
  assert.equal(readingPicks([one], new Set(), []).length, 0);
  assert.equal(readingPicks([one], new Set(["试读"]), []).length, 1);
  assert.equal(
    readingPicks([{ ...one, count: 3 }], new Set(["试读"]), []).length,
    0,
  );
});
test("未知的俗语和自创句不编造出处，书名位置与典籍依据分离", () => {
  const a = annotation("踟蹰");
  assert.equal(a.title, "夜班");
  assert.match(a.meaning, /chí chú.*犹豫/);
  assert.match(a.location, /第一章 值夜 · 第2段/);
  assert.match(a.hint, /停下/);
  assert.equal(a.context, "傍晚，值日仙官在灯火阑珊处踟蹰。");
  assert.equal(passage(a.classic), undefined);
  const guess = annotation("金鸡一叫，俸禄就到");
  assert.match(guess.hint, /老话说/);
  assert.equal(guess.classic, "");
  assert.deepEqual(guess.examples, []);
  const custom = annotation("朝簿落朱，暮簿落霜。");
  assert.match(custom.hint, /各有 4 字/);
  assert.equal(custom.classic, "");
  assert.deepEqual(custom.examples, []);
  const quote = annotation("朱批只写了一个「准」字。\n\n我却整夜没敢阖眼。");
  assert.ok(!quote.meaning.includes("「一个」"));
  assert.match(quote.meaning, /朱批/);
  assert.match(quote.hint, /却/);
  assert.match(annotation("井中有一弯月，像一枚折过的银钩。").hint, /银钩/);
});
test("文集比对保留卷篇和可核对的原行，接受标点差异，短前缀不触发", () => {
  const a = annotation("灯火阑珊处");
  assert.match(passage(a.classic).title, /辛弃疾/);
  assert.match(a.examples[0].quote, /灯火阑珊/);
  for (const [line, author] of [
    ["人有悲欢离合，月有阴晴圆缺。", "苏轼"],
    ["天生我材必有用,千金散尽还复来。", "李白"],
    ["人生若只如初见", "纳兰性德"],
  ]) {
    const note = annotation(line);
    assert.ok(note.examples[0].title.includes(author));
    assert.match(
      exampleLink(note.examples[0]),
      /^https:\/\/github.com\/chinese-poetry\/chinese-poetry\/blob\/[a-f\d]{40}\/.+#L[1-9]\d*$/,
    );
  }
  assert.equal(annotation("人有悲欢").examples.length, 0);
  assert.equal(exampleLink({ file: "__proto__", line: 1 }), "");
  assert.equal(passage("constructor"), undefined);
  assert.equal(wikiLink("https://invalid.test"), "");
  const item = note("傍晚");
  assert.ok(item.references.length > 0);
  assert.match(excerptRows([item])[1][8], /CC BY-SA 4\.0/);
  assert.equal(lookupUnrecognized("天生你材必有用"), false);
  function lookupUnrecognized(text) {
    return indexBook(text, [], passages).hits.some((h) => h.examples);
  }
});
test("省略词典仍支持人工划线与内置辨析", () => {
  const fallback = indexBook("月老踟蹰。星官说，磨刀不误砍柴工。", []);
  assert.equal(fallback.complete, false);
  assert.ok(fallback.hits.some((e) => e.word === "踟蹰" && e.use));
  assert.ok(fallback.hits.some((e) => e.kind === "P"));
});
test("跨段、叠标和重复词句保留原文偏移，分页不切开表情", () => {
  const first = note("灯火阑珊处");
  const second = {
    ...first,
    id: "second",
    start: book.text.lastIndexOf(first.text),
  };
  const within = note("阑珊", "third");
  const selected = anchored(book.text, [first, second, within], book.id);
  assert.equal(selected.length, 3);
  const layout = markedPage(
    book.text,
    0,
    wordIndex(["灯火", "阑珊处", "踟蹰"]),
    wordIndex(["阑珊", "踟蹰"]),
    selected,
  );
  assert.equal(layout.map((p) => p.text).join(""), book.text);
  assert.ok(layout.some((p) => p.word && p.candidate && p.item));
  assert.equal(
    new Set(layout.filter((p) => p.item).map((p) => p.item.id)).size,
    2,
  );
  assert.match(position(index, second.start), /第二章/);
  const long = "灯".repeat(1799) + "🌕" + "。".repeat(250) + "云".repeat(5000);
  const { pages } = locateText(long);
  assert.ok(pages.length >= 3);
  for (const p of pages) assert.ok(!/[\uDC00-\uDFFF]/u.test(long[p]));
  assert.equal(pages.map((s, i) => long.slice(s, pages[i + 1])).join(""), long);
  const range = snippetAt("云 \n  月下。  ", 1, 10);
  assert.deepEqual(range, { start: 5, text: "月下。" });
});
test("草稿移动后只重定位唯一上下文，原句已变或重复时保留快照", () => {
  const entry = note("灯火阑珊处");
  const edit = "序章\n这是一句新添的文字。\n" + book.text;
  assert.equal(anchor(edit, entry), edit.indexOf(entry.text));
  assert.equal(anchor("其他人也在灯火阑珊处，又到灯火阑珊处。", entry), -1);
  assert.equal(anchor("本章重写。", entry), -1);
  assert.equal(contextFor(book.text, entry), entry.context);
});
test("旧库兼容，导入副本的参考书和稿件使用新编号，批注与进度仍相连", () => {
  const old = LibrarySchema.parse({ wordStudy: { saved: [] } }).wordStudy;
  assert.deepEqual(old.excerpts, []);
  const entry = note("踟蹰");
  const incoming = {
    ...emptyStudy,
    selected: ["book:b"],
    excerpts: [entry, { ...entry, id: "draft", sourceId: "draft:old" }],
    bookmarks: [{ sourceId: "book:b", start: 108 }],
  };
  const idMap = new Map([
    ["book:b", "book:new"],
    ["draft:old", "draft:copy"],
  ]);
  const imported = mergeStudy(undefined, incoming, idMap);
  assert.equal(imported.excerpts[0].sourceId, "book:new");
  assert.equal(imported.excerpts[1].sourceId, "draft:copy");
  assert.notEqual(imported.excerpts[0].id, entry.id);
  assert.equal(imported.excerpts[0].note, entry.note);
  assert.equal(imported.bookmarks[0].sourceId, "book:new");
  assert.deepEqual(imported.selected, []);
  assert.equal(mergeStudy(imported, incoming, idMap).excerpts.length, 2);
});
