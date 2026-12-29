import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { runnerImport } from "vite";

const load = async (name) =>
  (await runnerImport("./lib/" + name + ".ts", { configFile: false })).module;
const read = (path) => readFileSync(new URL("../" + path, import.meta.url));
const { bookKeys, books, dictionaryCitation } = await load("reading-authority");
const { openDictionary, createDictionary } = await load("reading-dictionary");
const editions = await Promise.all(
  bookKeys.map((k) =>
    openDictionary(k, Uint8Array.from(read("vendor/moe/" + k + ".bin")).buffer),
  ),
);
const dict = createDictionary(
  editions,
  JSON.parse(gunzipSync(read("vendor/reading-passages.bin"))),
);
const { sceneWords, sceneByWord, sceneLink, scenes, simple, craftCategories } =
  await load("word-scenes");
const { indexDefinitions, recommend } = await load("word-reverse");
const { studyCorpus, frequencyTable, perTenK } = await load("lab-corpus");
const {
  manuscripts,
  seenWords,
  selectCorpus,
  sourceOptions,
  initialScope,
  editCard,
  checkImitation,
  learningStage,
  noteUsage,
  pendingUses,
} = await load("lab-library");
const { visitTokens } = await load("vocabulary");
const { seed } = await load("workspace");
const { emptyStudy, LibrarySchema, mergeStudy } =
  await load("creative-library");
const { savedRows, labExport } = await load("lab-export");
const { encodeRows } = await load("word-export");
const gzip = read("vendor/jieba-frequency.bin");
const contents = gunzipSync(gzip);
const freq = frequencyTable(contents.toString());
const digest = (b) => createHash("sha256").update(b).digest("hex");

function checkSource(source) {
  assert.ok(source);
  const e = editions.find((e) => e.book === source.book);
  assert.equal(source.version, books[source.book].version);
  assert.equal(e.meta.titles[source.row - 2], source.head);
  assert.ok(e.cellsAt(source.row).includes(source.head));
  assert.ok(
    dictionaryCitation(source).includes("原表第 " + source.row + " 行"),
  );
  const query = dict.query(source.term);
  assert.ok(
    query.entries.some(
      (x) =>
        !x.contained &&
        x.source.row === source.row &&
        x.source.book === source.book,
    ),
    source.head,
  );
}
test("场景词全部能指向完整的辞书词条和单独的 AI 例句行", () => {
  const rows = read("lib/word-scenes.json").toString().split(/\r?\n/);
  assert.equal(sceneWords.length, 174);
  assert.equal(sceneByWord.size, sceneWords.length);
  assert.equal(scenes.length, 12);
  for (const e of sceneWords) {
    const row = JSON.parse(rows[e.line - 1].trim().replace(/,$/, ""));
    assert.equal(row, [e.scene, e.word, e.cues.join(" "), e.example].join("|"));
    assert.ok(e.cues.length >= 2);
    assert.ok(e.example.includes(e.word));
    assert.equal(
      sceneLink(e.word),
      "https://github.com/panty0702/mowen/blob/v0.5.0/lib/word-scenes.json#L" +
        e.line,
    );
    checkSource(dict.exact(e.word));
  }
  assert.equal(simple("覷了一眼"), "觑了一眼");
  assert.equal(sceneLink("覷"), sceneLink("觑"));
  assert.equal(sceneLink("未入此课"), "");
});
test("权重保留真实行号，重复词取第一行，未知词不会被视为零频", () => {
  assert.equal(
    digest(gzip),
    "9ba4dd7f31edc3cf8232a7de4e4617f1e0d152a6b64304a7814a7b4ae86c356a",
  );
  assert.equal(
    digest(contents),
    "7197c3211ddd98962b036cdf40324d1ea2bfaa12bd028e68faa70111a88e12a8",
  );
  assert.equal(freq.size, 349045);
  const lines = contents.toString().trim().split(/\r?\n/);
  assert.equal(lines.length, 349046);
  for (const [word, n] of freq)
    assert.equal(lines[n.line - 1], word + " " + n.weight + " " + n.pos);
  assert.equal(freq.get("语塞").weight, 70);
  assert.equal(freq.get("完全未见的假词"), undefined);
  assert.equal(frequencyTable("口气 99 n\n口气 21 v\n").get("口气").weight, 99);
  assert.throws(() => frequencyTable("词 没有权重 n"));
});
test("反查由意图线索和四部辞书两路检索，真实行号可重新打开，局部相关有提示", async () => {
  const pages = await indexDefinitions(editions);
  assert.equal(pages.length, 4);
  for (const [input, word] of [
    ["明明想反驳却说不出话来", "语塞"],
    ["小声犹豫不敢走上前", "踟蹰"],
    ["悄悄看一眼", "觑"],
    ["偷偷观察脸色", "觑"],
    ["天庭上班", "点卯"],
    ["脚步不稳", "踉跄"],
    ["嘴唇微微动了动", "翕动"],
    ["雨后天空放晴", "雨過天晴"],
    ["天色蒙蒙亮", "熹微"],
    ["难过却强装笑脸", "强颜欢笑"],
    ["细碎的声音", "窸窸窣窣"],
  ]) {
    const found = recommend(input, dict, pages);
    assert.ok(
      found.slice(0, 6).some((x) => x.word === word),
      input + " → " + found.slice(0, 6).map((x) => x.word),
    );
    assert.equal(new Set(found.map((x) => simple(x.word))).size, found.length);
    for (const item of found.slice(0, 8)) checkSource(item.source);
  }
  assert.ok(
    recommend("偷偷看一眼", dict, pages).find((e) => e.word === "觑").ai,
  );
  const expanded = recommend("雨后天空放晴", dict, pages).find(
    (e) => e.word === "雨過天晴",
  );
  assert.match(expanded.reason, /匹配「雨后天空放晴」/);
  assert.ok(
    recommend("早晨都在打听消息", dict, pages).some((r) =>
      r.reason.includes("局部匹配"),
    ),
  );
  assert.ok(!expanded.ai);
  assert.ok(
    !recommend("偷看", dict, pages, new Set(["觑"])).some(
      (s) => s.word === "觑",
    ),
  );
  assert.deepEqual(recommend("qwe@#1", dict, pages), []);
  assert.deepEqual(recommend("想反驳却说不出话", createDictionary([], [])), []);
});
const source = (id, text, title = id) => ({ id, text, title });
const passage =
  "第七章 点卯\n星官踟蹰着，朝手心呵了口气，拈起斑驳的纸条。仙官打卡，谁还敢摸鱼？\n常言道，欲速则不达。他又朝手心呵了口气，把纸条压在灯下。斑驳的墨迹里藏着字。";
const cases = {
  refs: [
    source("book:1", passage),
    source("book:2", "迟迟不敢进门，主簿踟蹰了片刻。"),
  ],
  drafts: [source("draft:3", "名册翻完，他哑口无言。")],
  general: source("book:4", "踟蹰，踟蹰，踟蹰。"),
  custom: ["纸条", "星官"],
  muted: ["灯下"],
  names: ["星官"],
};
test("选书、隔离示例、章节偏移、名字过滤、使用计数与真实落点", async () => {
  const options = sourceOptions(
    [],
    [
      { id: "a", title: "一", text: "本书" },
      { id: "b", title: "二", text: "对照" },
    ],
  );
  const initial = initialScope(options, ["book:a", "book:b"]);
  assert.deepEqual(initial.books, ["book:a", "book:b"]);
  const input = selectCorpus(
    options,
    { ...initial, general: "book:b" },
    emptyStudy,
  );
  assert.deepEqual(
    input.refs.map((x) => x.id),
    ["book:a"],
  );
  assert.equal(input.general.id, "book:b");
  assert.ok(
    initialScope(options, ["book:a"], true).books.every((s) =>
      s.startsWith("demo-"),
    ),
  );
  assert.deepEqual(manuscripts(seed.novels), []);
  const chapter = seed.novels
    .flatMap((n) => n.chapters)
    .find((c) => c.content.trim());
  const draft = manuscripts([
    {
      id: "x",
      title: "草稿",
      chapters: [chapter, { title: "新章", content: "🪶他覷了一眼。" }],
    },
  ])[0];
  const state = await studyCorpus(
    {
      ...cases,
      drafts: [draft],
      anchor: {
        sourceId: "book:1",
        text: "呵",
        start: passage.lastIndexOf("呵"),
      },
    },
    dict,
    editions,
    freq,
  );
  const { summary, detail } = state;
  assert.equal(summary.draftSize, "🪶他覷了一眼。".length);
  assert.equal(summary.anchor.start, passage.lastIndexOf("呵"));
  assert.equal(summary.anchor.text, "呵");
  const use = detail("觑").drafts[0];
  assert.equal(use.text, "覷");
  assert.equal(use.start, chapter.content.length + 4);
  assert.match(use.location, /新章/);
  const n = detail("踟蹰").finding.count;
  assert.deepEqual([n.refs, n.docs, n.drafts, n.base], [2, 2, 0, 3]);
  assert.equal(perTenK(4, 100), "400");
  assert.equal(perTenK(0, 0), "—");
  assert.ok(!summary.gap.some((e) => ["星官", "灯下"].includes(e.word)));
  const actual = [...cases.refs, cases.general, draft];
  const validate = (q) => {
    const text = actual.find((d) => d.id === q.sourceId).text;
    assert.ok(text.startsWith(q.text, q.start), q.text);
    assert.ok(text.includes(q.context.replace(/^…|…$/gu, "")));
  };
  for (const e of [...summary.gap, ...summary.craft, ...summary.scene]) {
    if (e.quote) validate(e.quote);
    if (e.pair) validate(e.pair);
  }
  assert.equal(summary.scene.length, 174);
  assert.deepEqual(state.usage(["觑", "覷", "语塞", "新章"]), [1, 1, 0, 0]);
  assert.deepEqual(state.usage(["觑", "觑", "覷"]), [1, 1, 1]);
  const tracked = state.records(["纸条", "一眼", "呵", "姓名不详", "他覷了"]);
  assert.equal(tracked[2].count.refs, 2);
  assert.equal(tracked.at(-1).count.drafts, 1);
  assert.equal(state.records(["他覷了"])[0].count.drafts, 1);
});

test("七类写法均保留原句和成对位置，近似熟语降为线索，误分词不会进入结果", async () => {
  const text =
    passage +
    "\n许多人排了长长一队。墨迹里吹来一阵风。天庭批了三百年假，呵呵。人浮于食。刻舟求假。";
  const { summary, detail } = await studyCorpus(
    { ...cases, refs: [source("book:1", text)] },
    dict,
    editions,
    freq,
  );
  const hits = summary.craft;
  for (const name of craftCategories)
    assert.ok(
      hits.some((t) => t.kind === name),
      name,
    );
  const call = hits.find((h) => h.kind === "前后呼应" && h.word === "呵了口气");
  assert.ok(call?.pair.start > call?.quote.start);
  assert.equal(call?.pair.text, call?.quote.text);
  assert.ok(hits.some((h) => h.kind === "动宾搭配" && h.word === "呵了口气"));
  assert.ok(hits.some((h) => h.kind === "修饰语" && h.word === "斑驳的墨迹"));
  assert.ok(
    !hits.some((h) => ["排了长长", "斑驳的墨迹里", "年假"].includes(h.word)),
  );
  assert.equal(detail("呵").finding.count.refs, 2);
  assert.equal(detail("年假").finding.count.refs, 0);
  const registered = hits.find((h) => h.word === "人浮于食");
  assert.equal(registered.source.row, 133778);
  assert.ok(!registered.reason.includes("改写或巧合"));
  const proverb = hits.find((h) => h.word === "刻舟求假");
  assert.ok(proverb);
  assert.match(proverb.reason, /可能是改写或巧合/);
  assert.equal(simple(proverb.related), "刻舟求剑");
  assert.ok(!proverb.source);
  checkSource(proverb.relatedSource);
  const lifted = hits.find((h) => h.kind === "古今反差" && h.word === "打卡");
  assert.ok(lifted?.pair && lifted.quote.sourceId === lifted.pair.sourceId);
  const rows = labExport(
    hits,
    emptyStudy,
    new Map(),
    summary,
    "craft",
    "",
    "测试",
  );
  const csv = encodeRows(rows);
  for (const key of [
    "对读来源",
    "呵了口气",
    "第七章",
    "全文位置",
    "book:1",
    "AI 预写来源",
  ])
    assert.ok(csv.includes(key), key);
  assert.ok(rows.every((r) => r.length === rows[0].length));
  const other = await studyCorpus(
    {
      ...cases,
      refs: [
        source("book:a", "朝掌心呵了口气。"),
        source("book:b", "朝掌心呵了口气。"),
      ],
      drafts: [],
    },
    dict,
    editions,
    new Map(),
  );
  assert.ok(!other.summary.craft.some((h) => h.kind === "前后呼应"));
  assert.equal(other.summary.draftSize, 0);
  assert.match(other.summary.warnings.join(""), /通用词表不可用/);
});
test("学习、仿写、来源快照可独立恢复，正文删词后应取消使用标记", () => {
  const entry = {
    word: "觑",
    title: "殿中",
    example: "他觑了一眼。",
    category: "目光",
    sourceId: "book:1",
    origin: "reference",
    start: 1,
    dictionary: dict.exact("觑"),
    note: "=测试",
  };
  const now = "2026-05-11T20:00:00Z";
  const old = { ...emptyStudy, saved: [entry] };
  assert.deepEqual(
    seenWords(["呵", "挪", "年假"], ["呵呵，挪威，三百年假。"]),
    [],
  );
  assert.deepEqual(seenWords(["觑", "挪", "年假"], ["他覷了一眼。"]), ["觑"]);
  assert.deepEqual(pendingUses(old), ["觑"]);
  const used = noteUsage(old, ["觑"], now);
  assert.deepEqual(pendingUses(used), []);
  assert.equal(noteUsage(used, ["觑"], now), used);
  assert.equal(learningStage(used.learning[0], 1), 3);
  assert.equal(learningStage(used.learning[0], 0), 0);
  assert.equal(learningStage({ level: 2 }, 0), 2);
  assert.equal(used.learning[0].material.sourceId, entry.sourceId);
  assert.match(checkImitation("觑", "今天收到信了。", []), /写进句子/);
  assert.match(
    checkImitation("觑", "他覷了一眼！", [entry.example]),
    /和示例相同/,
  );
  assert.equal(
    checkImitation("觑", "天官抬手，偷觑了他一眼。", [entry.example]),
    "",
  );
  const card = editCard(used, "觑", (c) => ({
    ...c,
    level: 2,
    draft: "觑了半天",
    labels: ["开会"],
    exercises: [{ date: now, id: "id1", text: "他觑了一眼天色。" }],
  }));
  const incoming = LibrarySchema.parse({
    wordStudy: JSON.parse(JSON.stringify(card)),
  }).wordStudy;
  const remap = mergeStudy(
    undefined,
    incoming,
    new Map([["book:1", "book:45"]]),
  );
  assert.equal(remap.learning[0].material.sourceId, "book:45");
  assert.equal(remap.saved[0].sourceId, "book:45");
  const newer = editCard(remap, "觑", (c) => ({
    ...c,
    labels: ["公事"],
    exercises: [{ date: now, id: "id1", text: "他觑了一眼人群。" }],
  }));
  const merged = mergeStudy(newer, remap);
  assert.deepEqual(merged.learning[0].labels, ["公事", "开会"]);
  assert.equal(merged.learning[0].exercises.length, 2);
  assert.equal(mergeStudy(merged, remap).learning[0].exercises.length, 2);
  assert.equal(
    LibrarySchema.parse({ wordStudy: {} }).wordStudy.learning.length,
    0,
  );
  const csv = encodeRows(
    savedRows([
      entry,
      { ...entry, origin: "sample" },
      { ...entry, origin: undefined },
    ]),
  );
  for (const key of ["'=测试", "AI 预写", "旧收藏，来源未核实", "覷", "book:1"])
    assert.ok(csv.includes(key));
});
test("分块切词跨行、表情和生僻字保留 UTF-16 下标，三百万字符仍能核对词频", async () => {
  const line =
    "🕯𠮷\\r\\n他呵了口气，悄悄觑了一眼。老主簿不肯批假，自己却要去天庭打卡。\\n"
      .replaceAll("\\r", "\r")
      .replaceAll("\\n", "\n");
  const raw = line.repeat(Math.ceil(3000000 / line.length)).slice(0, 3000000);
  let end = 0;
  await visitTokens(raw.slice(0, 71000), (w, t, at) => {
    assert.equal(at, end);
    assert.equal(raw.slice(at, at + w.length), w);
    end += w.length;
  });
  assert.equal(end, 71000);
  const lab = await studyCorpus(
    { ...cases, refs: [source("book:3", raw)], drafts: [] },
    dict,
    editions,
    freq,
  );
  const n = (raw.match(/觑/g) ?? []).length;
  assert.equal(lab.summary.gap.find((t) => t.word === "觑").count.refs, n);
  const view = lab.detail("觑");
  assert.equal(view.finding.count.refs, n);
  assert.equal(view.refs[0].start, raw.indexOf("觑"));
  assert.equal(view.refs[0].origin, "reference");
  assert.ok(view.refs.length <= 10);
});
