import { guides, type TeachingEntry, type Signal } from "./reading-guides";
import {
  matchPassages,
  type Example,
  type PassageGroup,
} from "./reading-passages";

export type DictionaryRow = [string, string, Signal, string, string];
export type ReadingHit = TeachingEntry & {
  start: number;
  count: number;
  authority?: "I" | "P" | "R";
  examples?: Example[];
};
export type BookIndex = { hits: ReadingHit[]; complete: boolean };

// A literal matcher (no user regular expressions). Indexing lengths by initial
// avoids running tens of thousands of substring searches over an entire book.
export function wordIndex(words: Iterable<string>) {
  const groups = new Map<string, { lengths: number[]; words: Set<string> }>();
  for (const word of words) {
    if (!word || word.length > 90) continue;
    let group = groups.get(word[0]);
    if (!group)
      groups.set(word[0], (group = { lengths: [], words: new Set() }));
    group.words.add(word);
    if (!group.lengths.includes(word.length)) group.lengths.push(word.length);
  }
  for (const group of groups.values()) group.lengths.sort((a, b) => b - a);
  return groups;
}
export type WordIndex = ReturnType<typeof wordIndex>;
export function scanWords(
  text: string,
  index: WordIndex,
  found: (word: string, start: number) => void,
) {
  for (let i = 0; i < text.length; i++) {
    const group = index.get(text[i]);
    if (!group) continue;
    for (const length of group.lengths) {
      if (i + length > text.length) continue;
      const word = text.slice(i, i + length);
      if (group.words.has(word)) found(word, i);
    }
  }
}
function variants(word: string) {
  if (!/[，、]/u.test(word)) return [word];
  return [
    word,
    ...["", ",", "，", "；", "， ", ", "].map((s) =>
      word.replace(/[，、]/gu, s),
    ),
  ];
}

export function prepareEntries(rows: DictionaryRow[]) {
  const lexicon = new Map<string, TeachingEntry>();
  for (const [simple, original, kind, meaning, reading] of rows) {
    for (const form of original ? [simple, original] : [simple]) {
      for (const word of variants(form)) {
        const old = lexicon.get(word);
        if (old && (old.wiki === word || kind === "F")) continue;
        lexicon.set(word, {
          word,
          kind,
          meaning,
          reading,
          wiki: kind === "F" ? undefined : original || simple,
        });
      }
    }
  }
  for (const lesson of guides) {
    for (const word of variants(lesson.word)) {
      const existing = lexicon.get(word);
      // A writing lesson and a contributor gloss may refer to the same word.
      // Preserve both and never attach the wiki URL to generated prose.
      const community = existing?.wiki
        ? {
            wiki: existing.wiki,
            meaning: existing.meaning,
            reading: existing.reading,
          }
        : existing?.community;
      lexicon.set(word, { ...lesson, word, lesson: true, community });
    }
  }
  return lexicon;
}

// Speech markers are clues, not evidence for identifying an author or idiom.
export function sentenceClues(text: string) {
  const leads =
    /(?:俗[话話語语][说說讲講道]|老[话話][说說]|常言道|正所[谓謂]|有[句一]老[话話]|正道是|有道是|古人云|[谚諺][语語][说說道云])(?:得好)?[：:，, 　“「『"‘]*([^\r\n。？！!?；;“”「」『』"‘’]{4,38})(?=[。？！!?；;”」』"’\r\n]|$)/gu;
  const hits = new Map<string, ReadingHit>();
  for (const m of text.matchAll(leads)) {
    const word = m[1].trim();
    if (!/[\u3400-\u9fff]{2}/.test(word)) continue;
    const old = hits.get(word);
    if (old) old.count++;
    else if (hits.size < 1500)
      hits.set(word, {
        word,
        start: m.index + m[0].lastIndexOf(m[1]) + m[1].indexOf(word),
        count: 1,
        kind: "S",
        meaning: "",
        use:
          "前文用了「" +
          m[0]
            .slice(0, m[0].lastIndexOf(m[1]))
            .replace(/[：:，, 　“「『"‘]+$/u, "") +
          "」引出这句话。它可能是俗语，也可能是人物自己的说法，值得结合说话人的身份再读一遍。",
      });
  }
  return hits;
}
export function indexBook(
  text: string,
  rows: DictionaryRow[],
  passages: PassageGroup[] = [],
): BookIndex {
  const lexicon = prepareEntries(rows);
  const found = new Map<string, ReadingHit>();
  scanWords(text, wordIndex(lexicon.keys()), (word, start) => {
    const entry = found.get(word);
    if (entry) entry.count++;
    else found.set(word, { ...lexicon.get(word)!, start, count: 1 });
  });
  for (const [word, signal] of sentenceClues(text)) {
    const old = found.get(word);
    if (!old || old.kind === "F") found.set(word, signal);
  }
  matchPassages(text, passages, found);
  return {
    hits: [...found.values()],
    complete: rows.length > 0 && passages.length > 0,
  };
}

export const reason: Record<Signal, string> = {
  C: "辞书收录的场景词，分组由墨文 AI 预写",
  "": "离线词典收录",
  Q: "有关联的典籍原文可查",
  I: "词典或研读笔记收录的熟语",
  P: "词典或研读笔记收录的俗语",
  L: "有书面语标签或用词辨析",
  R: "在结巴词典中频次较低，本篇仅见一两次",
  F: "结巴词表收录的短语，需结合原句判断",
  S: "由引语提示词发现，出处待考",
};
export function readingPicks(
  hits: ReadingHit[],
  terms: Set<string>,
  ignored: string[],
) {
  const muted = new Set(ignored);
  const priority: Record<Signal, number> = {
    C: 5,
    Q: 10,
    P: 9,
    I: 7,
    L: 6,
    S: 5,
    R: 4,
    F: 2,
    "": 0,
  };
  const picks = hits.filter(({ kind, count, word, use }) => {
    if (!kind || muted.has(word)) return false;
    if (kind === "R") return count <= 2 && terms.has(word);
    if (kind === "L")
      return count <= 3 && (!!use || word.length >= 3 || terms.has(word));
    return true;
  });
  const rank = (hit: ReadingHit) =>
    priority[hit.kind] + Number(!!hit.use) + 1 / Math.max(1, hit.count);
  // Suppress shorter alternatives only if each occurs just once in the same span.
  const shorter = new Set<string>();
  const single = new Map<number, ReadingHit[]>();
  for (const h of picks) {
    if (h.count !== 1) continue;
    const row = single.get(h.start) ?? [];
    row.push(h);
    single.set(h.start, row);
  }
  for (const h of picks) {
    if (h.word.length < 3 || h.kind === "F" || h.kind === "S") continue;
    for (let i = h.start; i < h.start + h.word.length; i++) {
      for (const sub of single.get(i) ?? []) {
        if (
          sub.word.length < h.word.length &&
          i + sub.word.length <= h.start + h.word.length &&
          rank(sub) <= rank(h)
        )
          shorter.add(sub.word);
      }
    }
  }
  return picks
    .filter((h) => !shorter.has(h.word))
    .sort(
      (a, b) =>
        rank(b) - rank(a) || a.start - b.start || b.word.length - a.word.length,
    );
}
