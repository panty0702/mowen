import {
  levelNames,
  simple,
  sceneByWord,
  sceneLink,
  methodRoot,
  frequencyRoot,
  type WordTab,
} from "./word-scenes";
import type { Suggested } from "./word-reverse";
import type { Finding, Technique, QuoteRef, CorpusSummary } from "./lab-corpus";
import type { WordStudy, SavedWord } from "./creative-library";
import { dictionaryCitation } from "./reading-authority";
import { learningStage } from "./lab-library";

export function savedOrigin(entry: SavedWord) {
  if (entry.origin === "ai") return "墨文 · AI 预写";
  if (entry.origin === "sample" || entry.sourceId?.startsWith("demo-"))
    return "墨文示例 · AI 预写";
  if (entry.origin === "dictionary") return "辞书位置";
  if (entry.origin === "manuscript") return "我的正文";
  if (entry.origin === "reference") return "参考原文";
  if (entry.origin === "reader") return "我的查词";
  return "旧收藏，来源未核实";
}
export function savedCredit(entry: SavedWord) {
  const title =
    entry.origin === "ai" ||
    entry.origin === "dictionary" ||
    entry.origin === "reader"
      ? entry.title
      : "《" + entry.title + "》";
  return [
    savedOrigin(entry),
    title,
    entry.location,
    entry.start === undefined ? "" : "位置 " + (entry.start + 1),
  ]
    .filter(Boolean)
    .join(" · ");
}
export function savedRows(items: SavedWord[]) {
  return [
    [
      "词语",
      "词性或场景",
      "例句",
      "出处",
      "练习",
      "来源类型",
      "原文位置（从 1 起）",
      "本机文本编号",
      "辞书定位快照",
      "AI 预写来源",
    ],
    ...items.map((s) => [
      s.word,
      s.category,
      s.example,
      s.title,
      s.note,
      savedOrigin(s),
      s.start === undefined ? "" : s.start + 1,
      s.sourceId ?? "",
      s.dictionary ? dictionaryCitation(s.dictionary) : "",
      s.sceneLine ? methodRoot + "lib/word-scenes.json#L" + s.sceneLine : "",
    ]),
  ];
}
function snapshotCredit(item?: SavedWord) {
  if (!item) return "";
  return [
    savedCredit(item),
    item.sourceId,
    item.dictionary ? dictionaryCitation(item.dictionary) : "",
    item.sceneLine
      ? methodRoot + "lib/word-scenes.json#L" + item.sceneLine
      : "",
  ]
    .filter(Boolean)
    .join("\n");
}

export function describeQuote(q?: QuoteRef) {
  if (!q) return "";
  return [
    q.origin === "sample"
      ? "墨文示例 · AI 预写"
      : q.origin === "manuscript"
        ? "我的作品"
        : "参考原文",
    "《" + q.title + "》",
    q.location,
    "全文位置 " + (q.start + 1),
  ].join(" · ");
}
export function labExport(
  rows: (Suggested | Finding | Technique)[],
  study: WordStudy,
  used: Map<string, number>,
  summary: CorpusSummary,
  tab: WordTab,
  query: string,
  range: string,
) {
  const saved = new Map(study.saved.map((s) => [s.word, s]));
  const cards = new Map(study.learning.map((c) => [c.word, c]));
  return [
    [
      "词语",
      "范围",
      "反查描述",
      "筛选或推荐依据",
      "方法",
      "辞书原文定位",
      "参考次数",
      "覆盖篇数",
      "正文次数",
      "自选对照次数",
      "结巴词表权重",
      "词表原行",
      "例句原文",
      "例句来源",
      "对读原文",
      "对读来源",
      "AI 预写场景",
      "AI 预写练习句",
      "AI 预写来源",
      "我的场景",
      "学习状态",
      "正文首次记录",
      "我的仿写",
      "收藏快照",
      "收藏快照来源",
      "收藏笔记",
      "练习原句快照",
      "练习原句快照来源",
      "例句本机文本编号",
      "对读本机文本编号",
      "近似词定位（只作对照）",
    ],
    ...rows.map((r) => {
      const key = simple(r.word),
        scene = sceneByWord.get(key),
        q = "quote" in r ? r.quote : undefined,
        b = "pair" in r ? r.pair : undefined;
      const n = "count" in r ? r.count : undefined,
        entry = saved.get(r.word),
        card = cards.get(r.word);
      const tag =
        tab === "reverse"
          ? "word-reverse"
          : tab === "craft"
            ? "word-craft"
            : tab === "practice"
              ? "lab-library"
              : "lab-corpus";
      return [
        r.word,
        range,
        tab === "reverse" ? query : "",
        (r.ai ? "AI 预写线索 · " : "") +
          ("kind" in r ? r.kind + " · " : "") +
          r.reason,
        methodRoot + "lib/" + tag + ".ts",
        r.source ? dictionaryCitation(r.source) : "",
        n?.refs ?? "",
        n?.docs ?? "",
        summary.draftSize ? (n?.drafts ?? used.get(r.word) ?? "") : "",
        n?.base ?? "",
        n?.freq?.weight ?? "",
        n?.freq ? frequencyRoot + "#L" + n.freq.line : "",
        q?.context ?? "",
        describeQuote(q),
        b?.context ?? "",
        describeQuote(b),
        scene?.scene ?? "",
        scene?.example ?? "",
        sceneLink(r.word),
        card?.labels.join(" / ") ?? "",
        card || entry
          ? levelNames[learningStage(card, used.get(r.word) ?? n?.drafts ?? 0)]
          : "",
        card?.firstUse ?? "",
        card?.exercises.map((ex) => ex.date + " · " + ex.text).join("\n") ?? "",
        entry?.example ?? "",
        snapshotCredit(entry),
        entry?.note ?? "",
        card?.material?.example ?? "",
        snapshotCredit(card?.material),
        q?.sourceId ?? "",
        b?.sourceId ?? "",
        "relatedSource" in r && r.relatedSource
          ? dictionaryCitation(r.relatedSource)
          : "",
      ];
    }),
  ];
}
