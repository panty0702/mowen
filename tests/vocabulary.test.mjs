import test from "node:test";
import assert from "node:assert/strict";
import { analyze } from "../lib/vocabulary.ts";
import { inspectWord } from "../lib/vocabulary-context.ts";

const book = (text, id = "main") => ({ id, title: id, text });
const find = (terms, word) => terms.find((t) => t.word === word);

test("分词、词性、停用词和跨书统计", async () => {
  const books = [
    book("我在天庭打卡。天庭的仙官又要加班。仙鹤，仙鹤，仙鹤。"),
    book(
      "“天庭的仙官准时下班，祝您仙途顺遂。”\n朱批。一炷香。目瞪口呆。",
      "second",
    ),
  ];
  const terms = await analyze(books);
  const t = find(terms, "天庭");
  assert.equal(t.count, 3);
  assert.equal(t.documents, 2);
  assert.ok(t.score > find(terms, "仙鹤").score);
  for (const [word, category] of Object.entries({
    天庭: "名词",
    打卡: "动词",
    仙官: "名词",
    一炷香: "名词",
    朱批: "名词",
    目瞪口呆: "短语",
    准时: "形容词",
    顺遂: "形容词",
  }))
    assert.equal(find(terms, word)?.category, category, word);
  assert.equal(find(terms, "祝您"), undefined);
  assert.ok(terms.every((t, i) => !i || t.score <= terms[i - 1].score));
  assert.ok(terms.every((t) => books.some((b) => b.text.includes(t.word))));
  assert.deepEqual(
    await analyze([book("不是，我的，自己。已经，这个，那个。 12345，！")]),
    [],
  );
  assert.deepEqual(await analyze([]), []);
});

test("连续搭配可重复出现，遇到标点或换书时截断", async () => {
  const phrases = await analyze([
    book("准时下班。准时下班！"),
    book("准时下班", "b"),
  ]);
  assert.equal(find(phrases, "准时下班")?.category, "短语");
  assert.equal(find(phrases, "准时下班").count, 3);
  assert.equal(find(phrases, "准时下班").documents, 2);
  const split = await analyze([
    book("准时。下班。准时"),
    book("下班 准时，下班。", "b"),
  ]);
  assert.equal(find(split, "准时下班"), undefined);
  assert.equal(
    find(
      await analyze([book("准时下班。准时下班！")], { ignored: ["下班"] }),
      "准时下班",
    ),
    undefined,
  );
});

test("自定义词最长优先且只影响本次，忽略规则优先", async () => {
  const books = [book("望潮听风阁。望潮听风阁。望潮。仙官。A+B。[手记]。")];
  const before = await analyze(books);
  const terms = await analyze(books, {
    custom: [" 望潮 ", "望潮听风阁", "仙官", "A+B", "[手记]"],
    ignored: ["仙官"],
  });
  assert.equal(find(terms, "望潮听风阁").count, 2);
  assert.equal(find(terms, "望潮").count, 1);
  assert.equal(find(terms, "A+B").count, 1);
  assert.equal(find(terms, "[手记]").count, 1);
  assert.equal(find(terms, "仙官"), undefined);
  assert.deepEqual(await analyze(books), before);
});

test("原句按来源交替、去重，搭配来自同句", async () => {
  const books = [
    book("山水。月老加班。月老加班。月老下凡。湖畔的仙鹤。"),
    book("“酉时了。月老迟到！”🪶", "second"),
  ];
  const terms = await analyze(books);
  const { examples, related } = inspectWord("月老", books, terms);
  assert.deepEqual(examples, [
    { sourceId: "main", text: "月老加班。", start: 3 },
    { sourceId: "second", text: "“酉时了。月老迟到！”", start: 5 },
    { sourceId: "main", text: "月老下凡。", start: 13 },
  ]);
  assert.equal(related[0], "加班");
  assert.ok(related.includes("下凡") && related.includes("迟到"));
  assert.ok(!related.includes("仙鹤") && !related.includes("月老"));
  assert.deepEqual(inspectWord("", books, terms), {
    examples: [],
    related: [],
  });
  assert.deepEqual(inspectWord("未收录", books, terms), {
    examples: [],
    related: [],
  });
});

test("长作品分块时不丢词，进度单调递增，长句按原文截取", async () => {
  const books = [
    book(
      "天庭。".repeat(30000) + "🪶".repeat(80) + "云海楼主" + "🪶".repeat(80),
    ),
  ];
  const progress = [];
  const terms = await analyze(books, { custom: ["云海楼主"] }, (p) =>
    progress.push(p),
  );
  assert.equal(find(terms, "天庭").count, 30000);
  assert.equal(progress[0], 0);
  assert.equal(progress.at(-1), 1);
  assert.ok(
    progress.length > 3 && progress.every((p, i) => !i || p >= progress[i - 1]),
  );
  const [{ text }] = inspectWord("云海楼主", books, terms).examples;
  assert.ok(
    text.length < 140 &&
      text.includes("云海楼主") &&
      books[0].text.includes(text),
  );
  assert.ok(text.isWellFormed());
});
