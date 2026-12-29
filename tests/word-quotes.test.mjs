import assert from "node:assert/strict";
import test from "node:test";
import { firstQuotes } from "../lib/word-quotes.ts";

function quotes(sources, words) {
  return firstQuotes(
    sources.map((text, i) => ({ id: String(i), title: "卷" + i, text })),
    words.map((word) => ({
      word,
      count: 1,
      score: 1,
      documents: 1,
      category: "名词",
    })),
  );
}

test("keeps the earliest source and sentence, with punctuation and closing quotes", () => {
  const result = quotes(
    [
      "昨夜风急。  “今早谁去南天门点卯？！”星官抬起眼皮。\r\n我不想点卯。",
      "点卯时下起了雨。\n　　还有休沐吗？",
    ],
    ["点卯", "星官", "休沐", "未出现"],
  );
  assert.deepEqual(result.get("点卯"), {
    title: "卷0",
    text: "“今早谁去南天门点卯？！”",
    sourceId: "0",
    start: 15,
  });
  assert.deepEqual(result.get("星官"), {
    title: "卷0",
    text: "星官抬起眼皮。",
    sourceId: "0",
    start: 20,
  });
  assert.deepEqual(result.get("休沐"), {
    title: "卷1",
    text: "还有休沐吗？",
    sourceId: "1",
    start: 13,
  });
  assert.equal(result.has("未出现"), false);
});

test("finds overlapping literal terms and shared prefixes without leaking across books", () => {
  const result = quotes(
    ["仙官值夜。仙", "班！仙官退朝。KPI+1。"],
    ["仙官值夜", "仙官", "官值", "值夜", "仙班", "仙官", "", "KPI+1", "KPI."],
  );
  assert.equal(result.size, 5);
  for (const word of ["仙官值夜", "仙官", "官值", "值夜"]) {
    assert.equal(result.get(word).text, "仙官值夜。");
  }
  assert.deepEqual(result.get("KPI+1"), {
    title: "卷1",
    text: "KPI+1。",
    sourceId: "1",
    start: 7,
  });
  assert.equal(quotes([], ["上班"]).size, 0);
  assert.equal(quotes(["上班"], []).size, 0);
});

test("long sentences keep the match, cut only omitted sides, and preserve surrogate pairs", () => {
  const text =
    "开工" + "🪶".repeat(51) + "天庭值日" + "𠮷".repeat(51) + "收工！”";
  const result = quotes([text], ["开工", "天庭值日", "收工"]);
  assert.match(result.get("开工").text, /^开工.*…$/u);
  assert.match(result.get("天庭值日").text, /^….*天庭值日.*…$/u);
  assert.match(result.get("收工").text, /^….*收工！”$/u);
  for (const [word, quote] of result) {
    assert.ok(quote.text.length <= 64);
    assert.ok(quote.text.isWellFormed());
    assert.ok(quote.text.includes(word));
    assert.equal(quote.start, text.indexOf(word));
    assert.ok(text.includes(quote.text.replace(/^…|…$/gu, "")));
  }
});

test("indexes a large set in one manuscript and handles the final unpunctuated line", () => {
  const words = Array.from(
    { length: 30_000 },
    (_, i) => "工号" + String(i).padStart(5, "0"),
  );
  const result = quotes(
    ["云".repeat(2_760_000) + "。" + words.join("。")],
    words,
  );
  assert.equal(result.size, words.length);
  assert.equal(result.get("工号10000").text, "工号10000。");
  assert.equal(result.get("工号29999").text, "工号29999");
});
