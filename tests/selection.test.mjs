import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { runnerImport } from "vite";

const load = async (name) =>
  (await runnerImport("./lib/" + name + ".ts", { configFile: false })).module;
const read = (file) => readFileSync(new URL("../" + file, import.meta.url));
const { parseWordfreq, studyWords, selectionLexicon } =
  await load("word-selection");
const { firstQuotes } = await load("word-quotes");
const { inspectWord } = await load("vocabulary-context");
const { LibrarySchema, mergeStudy, emptyStudy } =
  await load("creative-library");
const { bookGroups, containingShelf, updateShelf } = await load("book-shelves");
const { vocabularySamples } = await load("vocabulary-samples");
const { termSource } = await load("word-evidence");
const { simple } = await load("word-scenes");
const compressed = read("vendor/wordfreq-zh.bin");
const tsv = gunzipSync(compressed).toString();
const index = parseWordfreq(tsv);
const hints = selectionLexicon(
  JSON.parse(gunzipSync(read("vendor/reading-zh.bin"))),
);
const book = (text, id = "book:1") => ({ text, id, title: "小说" + id });
const study = (txt, options = {}, freq = index) =>
  studyWords(typeof txt === "string" ? [book(txt)] : txt, options, freq, hints);
const words = (terms) => terms.map((t) => t.word);
const find = (terms, w) => terms.find((t) => t.word === w);
const contains = (terms, list) => {
  const actual = new Set(words(terms));
  for (const w of list)
    assert.ok(
      actual.has(w),
      w + " not in " + [...actual].slice(0, 35).join("、"),
    );
};

test("通用词频可复核，真实缺项不按零处理", async () => {
  const hash = (s) => createHash("sha256").update(s).digest("hex");
  assert.equal(
    hash(compressed),
    "918caa878c64617e6c93a085ab9b3f29371a798e9bca596c6585b9885af9416a",
  );
  assert.equal(
    hash(tsv),
    "d0d9676a9631355c27db8f7bcef350fc19af874815a357e91290cedbec7bec75",
  );
  assert.equal(index.size, 296708);
  assert.throws(() => parseWordfreq("错误\t-2"));
  assert.throws(() => parseWordfreq("翕动"));
  assert.match(read("vendor/wordfreq-zh.md").toString(), /SUBTLEX-CH/);
  const lines = tsv.split("\n");
  const result = await study([
    ...vocabularySamples,
    book("嘴唇翕動。她低眉垂眸，檐下霜华。"),
  ]);
  const picks = result.writing;
  assert.equal(find(picks, "翕動").selection.zipf, 1.07);
  assert.equal(find(picks, "垂眸").selection.zipf, undefined);
  for (const t of [...picks, ...result.names]) {
    const { row, zipf, rareChar, reference } = t.selection;
    if (row)
      assert.equal(
        lines[row - 1],
        simple(t.word) + "\t" + Math.round(zipf * 100),
      );
    if (rareChar)
      assert.equal(
        lines[rareChar.row - 1],
        rareChar.word + "\t" + Math.round(rareChar.zipf * 100),
      );
    assert.match(termSource(t).url, /^https:\/\//u);
    if (["guide", "cue", "scene"].includes(reference))
      assert.match(termSource(t).label, /AI 预写/);
  }
});

test("重复主题词独立计数，偶见写作词和俗语不被高频词淹没", async () => {
  const everyday =
    "他和她一起走进房间。李明在北京，沈砚在杭州。她说话的时候，他看着她。";
  const line =
    "影子斑驳。窗棂下，她觑了一眼，捻起袖口，踟蹰片刻。嘴唇翕动，半晌才道：欲速则不达。树叶簌簌而落，老人步履蹒跚。拄杖蹒跚而行。";
  const source = [
    book(everyday.repeat(150) + line),
    book("踟蹰不前，须臾，窸窸窣窣。", "book:2"),
  ];
  const { writing, terms, names } = await study(source);
  contains(writing, [
    "踟蹰",
    "翕动",
    "斑驳",
    "觑",
    "捻",
    "蹒跚",
    "欲速则不达",
    "窸窸窣窣",
    "簌簌",
    "须臾",
    "半晌",
  ]);
  contains(writing, ["步履蹒跚"]);
  assert.equal(find(writing, "蹒跚").count, 1);
  assert.equal(
    firstQuotes(source, writing).get("蹒跚").start,
    source[0].text.lastIndexOf("蹒跚"),
  );
  assert.equal(find(writing, "踟蹰").count, 2);
  assert.equal(find(writing, "踟蹰").documents, 2);
  assert.equal(find(writing, "翕动").count, 1);
  assert.equal(find(terms, "房间").count, 150);
  assert.ok(terms.every((t, i) => !i || t.count <= terms[i - 1].count));
  assert.ok(writing.every((t, i) => !i || t.score <= writing[i - 1].score));
  for (const w of [
    "房间",
    "说话",
    "走进",
    "看着",
    "时候",
    "他",
    "已经",
    "李明",
    "沈砚",
    "北京",
    "杭州",
  ])
    assert.ok(!find(writing, w), w);
  contains(names, ["李明", "沈砚", "北京", "杭州"]);
  assert.equal(find(names, "北京").selection.group, "地名");
  assert.equal(find(names, "沈砚").selection.group, "人名");
  assert.equal((await study(everyday)).writing.length, 0);
  const quotes = firstQuotes(source, [...writing, ...terms, ...names]);
  for (const t of [...writing, ...terms, ...names]) {
    const q = quotes.get(t.word);
    assert.ok(q.text.includes(t.word));
    assert.ok(
      source.find((b) => b.id === q.sourceId).text.startsWith(t.word, q.start),
    );
  }
});
test("跳过单字的同形干扰，原文引用只取有效位置，长词保留完整", async () => {
  const text =
    "挪威、捻军、呵呵，面面相觑。她挪了半步，捻起袖口，呵了一口气，觑了一眼。灯火阑珊处，树影斑驳。远水解不了近渴。";
  const source = [book(text)];
  const { writing } = await study(source);
  contains(writing, [
    "面面相觑",
    "觑",
    "挪",
    "捻",
    "呵",
    "灯火阑珊",
    "远水解不了近渴",
  ]);
  const quotes = firstQuotes(source, writing);
  for (const w of ["觑", "挪", "捻", "呵"]) {
    const term = find(writing, w);
    assert.equal(term.count, 1, w);
    assert.equal(quotes.get(w).start, text.lastIndexOf(w));
    const contexts = inspectWord(w, source, writing, term.anchors);
    assert.equal(contexts.examples[0].start, text.lastIndexOf(w));
    assert.equal(contexts.examples.length, 1);
  }
  assert.ok(!find(writing, "灯火阑珊处"));
  const separate = await study([book("欲速则"), book("不达。", "book:next")]);
  assert.ok(!find(separate.writing, "欲速则不达"));
});
test("跨分词人名、人物卡及个人改判优先，忽略词不重新出现", async () => {
  const text =
    "叶清秋轻声说，陈平安是大人了。顾长安又看了看谢无忧。沈知微去长安城内看了庙会。林晚在长安。云影微澜行走如风。她嘴唇翕动，望向窗棂。";
  const { names, writing } = await study(text, { characters: ["云影微澜"] });
  contains(names, [
    "叶清秋",
    "陈平安",
    "顾长安",
    "谢无忧",
    "沈知微",
    "长安城",
    "云影微澜",
  ]);
  assert.ok(!find(names, "沈知"));
  assert.equal(find(names, "云影微澜").selection.reason, "所选作品的角色卡");
  contains(writing, ["翕动", "窗棂"]);
  const manual = await study(text, {
    asNames: ["窗棂"],
    asWriting: ["翕动", "叶清秋"],
    ignored: ["陈平安"],
  });
  contains(manual.names, ["窗棂"]);
  contains(manual.writing, ["叶清秋", "翕动"]);
  assert.ok(!find(manual.writing, "翕"));
  assert.ok(!find(manual.writing, "窗棂"));
  assert.ok(!find(manual.names, "叶清秋"));
  assert.ok(!find(manual.names, "陈平安"));
  const custom = await study("他踟蹰了一瞬。值官说，押往云海传信司。", {
    custom: ["云海传信司"],
    ignored: ["踟蹰"],
  });
  assert.equal(
    find(custom.writing, "云海传信司").selection.reason,
    "自定义保留词",
  );
  assert.ok(!find(custom.writing, "踟蹰"));
});

test("缺少频率文件时保留有依据的词，保留繁体字形，不把陌生片段当生僻词", async () => {
  const text =
    "陌生的龘靐齉齾。她躊躇了一會，身影蹣跚，嘴唇翕動。斑駁的燈光下，有道是，欲速則不達。";
  const { writing } = await study(text, {}, new Map());
  contains(writing, ["躊躇", "蹣跚", "翕動", "斑駁", "欲速則不達"]);
  assert.ok(
    writing.every(
      (t) =>
        text.includes(t.word) &&
        t.selection.zipf === undefined &&
        !/[龘靐齉齾]/u.test(t.word),
    ),
  );
  const outside = await study("齉龘靐齾。一块木板，一张桌子。", {});
  assert.ok(outside.writing.every((t) => !/[龘靐齉齾]/u.test(t.word)));
});

test("旧备份自动进入未分类，改名、合并和删除分类保留原书和学习记录", () => {
  const legacy = LibrarySchema.parse({
    books: [
      { id: "one", title: "夜读", text: "翕动", createdAt: "2025" },
      { id: "two", title: "夜读", text: "斑驳", createdAt: "2026" },
    ],
    wordStudy: { selected: ["book:one"], custom: ["笔记"] },
  });
  const groups = {
    book: legacy.books.map((b) => ({ ...b, id: "book:" + b.id })),
    draft: [],
    demo: vocabularySamples,
  };
  const shelf = (lib, id) => bookGroups(groups, lib).find((s) => s.id === id);
  assert.equal(shelf(legacy, "loose").books.length, 2);
  const created = updateShelf(legacy, "", "志怪");
  assert.equal(shelf(created, "ref:志怪").books.length, 0);
  const moved = updateShelf(created, "", "志怪", ["book:one"]);
  const renamed = updateShelf(moved, "志怪", "小说");
  assert.equal(shelf(renamed, "ref:小说").books[0].id, "book:one");
  assert.equal(containingShelf(["book:one"], renamed), "ref:小说");
  assert.equal(containingShelf(["book:one", "book:two"], renamed), "all");
  assert.equal(containingShelf(["demo-1"], renamed), "demo");
  const merged = mergeStudy(
    { ...renamed.wordStudy, asWriting: ["窗棂"] },
    { ...emptyStudy, shelves: ["小说", "随笔"], asNames: ["窗棂", "翕动"] },
  );
  assert.deepEqual(merged.shelves, ["小说", "随笔"]);
  assert.deepEqual(merged.asNames, ["翕动"]);
  assert.deepEqual(merged.asWriting, ["窗棂"]);
  const restored = LibrarySchema.parse(
    JSON.parse(JSON.stringify(updateShelf(renamed, "小说", ""))),
  );
  assert.deepEqual(restored.books, legacy.books);
  assert.deepEqual(restored.wordStudy, legacy.wordStudy);
});
test("高亮和选词使用相同的短词语境，分页边界也能消除误标", async () => {
  const { markedPage } = await load("reading-text");
  const { wordIndex } = await load("reading-index");
  const raw =
    "三年假期在挪威。捻军路过，他呵呵笑。年假快到了，他挪了挪，捻起纸条，呵出一口气。";
  const index = wordIndex(["年假", "捻", "挪", "呵"]);
  const selected = (start, end = raw.length) =>
    markedPage(raw.slice(start, end), start, index, index, [], raw)
      .filter((p) => p.word || p.candidate)
      .map((p) => p.text);
  assert.deepEqual(selected(1, raw.indexOf("威")), []);
  assert.deepEqual(selected(0, raw.indexOf("年假快")), []);
  assert.deepEqual(selected(0), ["年假", "挪", "挪", "捻", "呵"]);
  assert.deepEqual(selected(raw.lastIndexOf("呵"), raw.lastIndexOf("呵") + 1), [
    "呵",
  ]);
});
test("姓名内的名词不参与选词，独立使用的同形词保留准确位置", async () => {
  const line =
    "苏晚晴站在院子里，陆景行急道，且慢。裴照雪追着她。苏晚晴把门带上，陆景行走了。";
  const scoped = await study(line);
  contains(scoped.names, ["苏晚晴", "陆景行", "裴照雪"]);
  assert.ok(!find(scoped.writing, "晚晴"));
  assert.ok(!find(scoped.writing, "陆景"));
  const raw = line + "暮雨转晚晴。";
  const second = await study(raw);
  const term = find(second.writing, "晚晴");
  assert.equal(term.count, 1);
  assert.equal(term.anchors[0].start, raw.lastIndexOf("晚晴"));
  const { markedPage } = await load("reading-text");
  const { wordIndex } = await load("reading-index");
  const idx = wordIndex(["晚晴"]);
  const page = markedPage(
    raw,
    0,
    idx,
    idx,
    [],
    raw,
    new Map([["晚晴", new Set(term.anchors.map((a) => a.start))]]),
  );
  assert.deepEqual(
    page
      .filter((piece) => piece.word || piece.candidate)
      .map((piece) => piece.start),
    [raw.lastIndexOf("晚晴")],
  );
});

test("单字动词使用语料线索，引语保留待考标签且不污染下一本书", async () => {
  const saying = "宁吃开眉粥，不吃皱眉饭";
  const raw =
    "下班以后有点累。老汉睃了我一眼，舐去嘴角的盐霜，半晌又踅回来。谚语道，" +
    saying +
    "。";
  const { writing } = await study(raw);
  contains(writing, ["舐", "睃", "踅", saying]);
  assert.equal(find(writing, saying).selection.group, "引语待考");
  assert.equal(termSource(find(writing, saying)).label, "本机规则");
  assert.ok(!find(writing, "有点累"));
  assert.ok(!find((await study(saying)).writing, saying));
});
