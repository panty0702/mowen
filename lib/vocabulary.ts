import * as jieba from "jieba-wasm";

export type SourceText = { id: string; title: string; text: string };
export type Category = "名词" | "动词" | "形容词" | "短语" | "其他";
export type Term = {
  word: string;
  count: number;
  documents: number;
  score: number;
  category: Category;
  selection?: {
    group: string;
    reason: string;
    reference?: "scene" | "guide" | "community" | "jieba" | "cue";
    head?: string;
    zipf?: number;
    row?: number;
    rareChar?: { word: string; zipf: number; row: number };
    manual?: boolean;
  };
  // Validated positions for readings which cannot be found with indexOf alone.
  anchors?: { sourceId: string; start: number }[];
};
export type VocabularyOptions = { custom?: string[]; ignored?: string[] };

// These supplement Jieba's older general dictionary. A dictionary entry has
// no weight of its own and is only counted when encountered in a source.
const supplement = {
  n: "仙官 仙君 上仙 小仙 仙家 仙俸 仙班 仙籍 星官 星君 众仙 月老 天规 仙途 灵力 灵根 仙门 掌门 道侣 道友 仙尊 天劫 功德簿 姻缘簿 凌霄宝殿 打工人 社畜 工牌 工位 薪资 年假 全勤奖 考勤 牛马 守将 朱批 朱印 一炷香",
  v: "摸鱼 摆烂 内卷 调休 签退 复盘 背锅 甩锅 加薪 催更 划水 摊手 挑眉 冷笑 排队 低头 旷工 上朝 下旨 值守 当值 腾云 御剑 飞升",
  t: "早朝",
  i: "行云布雨 腾云驾雾 维持秩序 有何不妥",
  a: "准时 顺遂 油亮",
};
const extraTags = new Map(
  Object.entries(supplement).flatMap(([tag, entries]) =>
    entries.split(" ").map((word) => [word, tag] as const),
  ),
);

let ready: Promise<void> | undefined;
async function initialize() {
  // The Node export is already initialized. The web export loads a local asset.
  if (typeof jieba.default === "function") await jieba.default();
  for (const [word, tag] of extraTags)
    jieba.add_word(word, word === "众仙" ? 100 : 2000, tag);
}

const stop = new Set(
  `
  一个 一种 一下 一些 一样 一直 一声 一会 一会儿 一切 一起 一般 一边 第一 第二 第三
  怎么 怎么样 这样 这个 这次 这时 这下 这里 这些 这么 那个 那么 那些 那里 那天 那儿 这儿
  什么 为什么 自己 他们 我们 你们 咱们 大家 对方 别人 谁也 人家 其中 彼此
  已经 还有 没有 不能 可以 能够 应该 需要 可能 不会 必须 只要 只是 还是 但是 要是 就是 算是
  于是 以及 终于 仿佛 似乎 如果 不过 其实 其实是 再次 以后 之前 之后 然后 因为 所以 虽然
  却是 便是 正是 全都 根本 完全 特别 甚至 简直 总是 直接 所有 只有 当然 不然 不仅 一定
  此时 当时 现在 今天 明天 昨天 今日 刚刚 刚才 刚好 早已 如今 每天 开始 时候 时候了
  事情 东西 地方 问题 知道 不知道 觉得 明白 感觉 以为 看来 看到 看见 发现 看着 望着 听到 听见
  说道 说着 说完 说话 说起 问道 看了看 好像 变得 变成 原来 看起来 不得不 只见
  上面 下面 里面 外面 前面 后面 面前 眼前 身边 两个 三个 整个 不少 很多 这么多 越来越
  起来 下来 过来 过去 出去 出来 上去 进去 回来 回去 进来 上来 留下 到了 到底 到时候
  章节 正文 本章 本书 未完待续 阅读 作者 目录 全文 小说 最新章节
  祝您 祝你 头一回 干什么 做什么 这阵子 那阵子 算不算 请问 怎么办
`
    .trim()
    .split(/\s+/),
);

const lexical = /^[\p{Script=Han}\p{L}\d]+$/u;
const han = /\p{Script=Han}/u;
const filler =
  /^[我你他她它您这那一就会也没是把给有从在很的地了着被要还向外]|[着得个了们上下里吧吗呢啊嘛过来去的]$/u;
const suffix =
  /^[官师楼阁单堂司房殿榜簿台石器塔镜城卷剑书会符丹牌宫阵印笔录令局岛派门诀税]$/u;

function classify(word: string, tag: string): Category | undefined {
  if (
    word.length < 2 ||
    word.length > 32 ||
    stop.has(word) ||
    !lexical.test(word)
  )
    return;
  if (tag === "i" || tag === "l") return "短语";
  if (tag.startsWith("n") || tag === "s" || tag === "t" || tag === "j")
    return "名词";
  if (tag.startsWith("v")) return "动词";
  if (tag.startsWith("a") || tag === "z" || tag === "b") return "形容词";
  if (tag === "eng" && /[a-z]/i.test(word)) return "其他";
  if (
    tag === "d" ||
    tag === "o" ||
    (tag === "x" && han.test(word) && !filler.test(word))
  )
    return "其他";
}

type Weighted = Omit<Term, "score"> & { factor: number };
// Same tokenizer and boundaries as the cloud. A second consumer needs
// single-character verbs, punctuation and true source offsets as well.
export async function visitTokens(
  text: string,
  visit: (
    word: string,
    tag: string,
    offset: number,
    category?: Category,
  ) => void,
) {
  await (ready ??= initialize());
  let offset = 0;
  while (offset < text.length) {
    const boundary = Math.min(text.length, offset + 16384);
    const chunk = text.slice(offset, Math.min(boundary + 64, text.length));
    for (const tok of jieba.tag(chunk, true)) {
      const tag = extraTags.get(tok.word) ?? tok.tag;
      visit(tok.word, tag, offset, classify(tok.word, tag));
      offset += tok.word.length;
      if (offset >= boundary) break;
    }
  }
}
type Stat = Weighted & { last: number };
type Pair = {
  left: Stat;
  right?: Stat;
  count: number;
  documents: number;
  last: number;
};

function rank(term: Weighted): Term {
  const { word, count, documents, category, factor } = term;
  // Sublinear frequency, cross-document recurrence and a small length bonus.
  const score =
    Math.pow(count, 0.76) *
    Math.pow(documents, 0.3) *
    (1 + 0.12 * Math.min(3, word.length - 2)) *
    factor;
  return {
    word,
    count,
    documents,
    category,
    score: Math.round(score * 1000) / 1000,
  };
}

function customPattern(custom: string[]) {
  const sorted = [...new Set(custom.map((w) => w.trim()).filter(Boolean))].sort(
    (a, b) => b.length - a.length,
  );
  const escaped = sorted.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return escaped.length ? new RegExp(escaped.join("|"), "gu") : undefined;
}

export async function analyze(
  sources: SourceText[],
  { custom = [], ignored = [] }: VocabularyOptions = {},
  onProgress?: (ratio: number) => void,
  observe?: (
    word: string,
    tag: string,
    doc: number,
    start: number,
    category?: Category,
  ) => void,
): Promise<Term[]> {
  onProgress?.(0);
  await (ready ??= initialize());
  const ignoredWords = new Set(ignored.map((w) => w.trim()));
  const pattern = customPattern(custom);
  const terms = new Map<string, Stat>();
  const pairs = new Map<string, Pair>();
  const total = sources.reduce((sum, source) => sum + source.text.length, 0);
  let done = 0;
  let lastProgress = 0;

  for (const [doc, { text }] of sources.entries()) {
    let previous: Stat | undefined;
    function record(word: string, rawTag: string, pinned = false) {
      const tag = extraTags.get(word) ?? rawTag;
      const left = previous;
      previous = undefined;
      if (ignoredWords.has(word)) return;
      // HMM sometimes absorbs a noun suffix into the following particle,
      // such as “藏书阁上” tokenized as “藏书 / 阁上”.
      if (
        left &&
        tag === "x" &&
        word.length === 2 &&
        suffix.test(word[0]) &&
        /[上下里时前后边亮]/u.test(word[1])
      ) {
        word = word[0];
        if (ignoredWords.has(word)) return;
      }
      const category = pinned ? "短语" : classify(word, tag);
      observe?.(word, tag, doc, offset, category);
      if (category) {
        let stat = terms.get(word);
        if (!stat) {
          const factor = pinned
            ? 1.25
            : tag === "x"
              ? 0.55
              : tag === "d"
                ? 0.65
                : category === "短语"
                  ? 1.1
                  : 1;
          stat = { word, category, count: 0, documents: 0, last: -1, factor };
          terms.set(word, stat);
        }
        stat.count++;
        if (stat.last !== doc) {
          stat.last = doc;
          stat.documents++;
        }
        previous = stat;
      }

      // A pair must be contiguous in the manuscript. Whitespace, punctuation,
      // ignored words, function words and document boundaries all break a pair.
      if (
        !left ||
        left.word === word ||
        left.category === "短语" ||
        left.word.length + word.length > 8
      )
        return;
      const compound =
        category === "名词" ||
        (category === "动词" && left.category !== "名词") ||
        (category === "形容词" && left.category === "名词");
      if (!compound && !suffix.test(word)) return;
      const phrase = left.word + word;
      let pair = pairs.get(phrase);
      if (!pair) {
        pair = { left, right: previous, count: 0, documents: 0, last: -1 };
        pairs.set(phrase, pair);
      }
      pair.count++;
      if (pair.last !== doc) {
        pair.last = doc;
        pair.documents++;
      }
    }

    let offset = 0;
    function segment(end: number) {
      // Keep WASM allocations small. Read past each soft boundary and stop
      // at a token boundary, so a word straddling the block isn't truncated.
      while (offset < end) {
        const boundary = Math.min(end, offset + 16384);
        const chunk = text.slice(offset, Math.min(boundary + 64, end));
        for (const { word, tag } of jieba.tag(chunk, true)) {
          record(word, tag);
          offset += word.length;
          if (offset >= boundary) break;
        }
        const ratio = (0.92 * (done + offset)) / total;
        if (ratio >= lastProgress + 0.01) {
          lastProgress = ratio;
          onProgress?.(ratio);
        }
      }
    }
    // User phrases have longest-match priority and never leak into later
    // analyses through the process-wide Jieba dictionary.
    if (pattern) {
      for (const match of text.matchAll(pattern)) {
        segment(match.index);
        record(match[0], "", true);
        offset += match[0].length;
      }
    }
    segment(text.length);
    done += text.length;
  }

  const result = Array.from(terms.values(), rank);
  for (const [word, { left, right, count, documents }] of pairs) {
    if (
      count < 2 ||
      ignoredWords.has(word) ||
      terms.has(word) ||
      stop.has(word)
    )
      continue;
    const association = count / Math.sqrt(left.count * (right?.count ?? count));
    if (association < 0.16) continue;
    result.push(
      rank({
        word,
        count,
        documents,
        category: "短语",
        factor: 0.55 + 0.3 * association,
      }),
    );
  }
  result.sort(
    (a, b) =>
      b.score - a.score || b.documents - a.documents || b.count - a.count,
  );
  onProgress?.(1);
  return result;
}
