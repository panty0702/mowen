import { type Edition, type LocalDictionary } from "./reading-dictionary";
import type { Corpus, LabSource } from "./lab-library";
import {
  type CraftHit,
  extractCraft,
  idiomMatcher,
  type Span,
} from "./word-craft";
import { type Suggested } from "./word-reverse";
import {
  simple,
  sceneByWord,
  sceneMatch,
  sceneWordList,
  craftCategories,
} from "./word-scenes";
import { scanWords, wordIndex } from "./reading-index";
import { contextFor, enclosing, position, locateText } from "./reading-text";

export type Freq = { weight: number; line: number; pos: string };
export function frequencyTable(text: string) {
  const data = new Map<string, Freq>();
  let line = 0;
  for (const record of text.split(/\r?\n/u)) {
    line++;
    if (!record) continue;
    const [word, n, pos] = record.split(" ");
    if (!word || !pos || !Number.isSafeInteger(Number(n)))
      throw Error("词频表格式无法识别");
    // Same spelling can occur twice; the first real line is the one we cite.
    if (!data.has(word)) data.set(word, { weight: Number(n), line, pos });
  }
  return data;
}
type Frequency = ReturnType<typeof frequencyTable>;
export type QuoteRef = Span & {
  sourceId: string;
  title: string;
  location: string;
  context: string;
  origin: "reference" | "sample" | "manuscript";
};
export type Count = {
  refs: number;
  drafts: number;
  base?: number;
  docs: number;
  works: number;
  freq?: Freq;
};
export type Finding = Suggested & {
  count: Count;
  quote?: QuoteRef;
  related?: string;
  relatedSource?: Suggested["source"];
};
export type Technique = Finding & { kind: CraftHit["kind"]; pair?: QuoteRef };
export type CorpusSummary = {
  anchor?: QuoteRef;
  gap: Finding[];
  craft: Technique[];
  scene: Finding[];
  generalName?: string;
  freqReady: boolean;
  refSize: number;
  draftSize: number;
  baseSize: number;
  excluded: number;
  gapTotal: number;
  warnings: string[];
};
export type Info = {
  finding: Finding;
  refs: QuoteRef[];
  drafts: QuoteRef[];
  general: QuoteRef[];
};
function prepare(src: LabSource) {
  const starts = src.chapters?.map((c) => c.start);
  // Leave offsets unchanged so citations still point into the full manuscript.
  let searchable = src.text;
  for (const c of src.chapters ?? [])
    if (c.skip)
      searchable =
        searchable.slice(0, c.start) +
        " ".repeat(c.skip) +
        searchable.slice(c.start + c.skip);
  const text = simple(searchable);
  const size = text.replace(/\s/gu, "").length;
  let index: ReturnType<typeof locateText> | undefined;
  function cite({ start, text: actual }: Span): QuoteRef {
    if (!src.text.startsWith(actual, start)) throw Error("原文位置已经变化");
    index ??= locateText(src.text);
    const chapter = starts
      ? src.chapters?.[enclosing(starts, start)]
      : undefined;
    const location =
      (chapter?.title ? chapter.title + " · " : "") + position(index, start);
    return {
      text: actual,
      start,
      sourceId: src.id,
      title: src.title,
      location,
      context: contextFor(src.text, { start, text: actual }),
      origin: src.id.startsWith("draft:")
        ? "manuscript"
        : src.id.startsWith("demo-")
          ? "sample"
          : "reference",
    };
  }
  return { src, text, size, cite };
}
type Prepared = ReturnType<typeof prepare>;
const numbers = (general: boolean): Count => ({
  refs: 0,
  drafts: 0,
  base: general ? 0 : undefined,
  docs: 0,
  works: 0,
});
function rate(total: number, size: number) {
  return (total / Math.max(size, 1)) * 10000;
}
export function perTenK(total: number, size: number) {
  return size
    ? Number(rate(total, size).toFixed(2)).toLocaleString("zh-CN", {
        maximumFractionDigits: 2,
      })
    : "—";
}
export async function studyCorpus(
  input: Corpus,
  dict: LocalDictionary,
  editions: Edition[],
  freq: Frequency,
  progress?: (n: number) => void,
) {
  const muted = new Set(input.muted.map(simple)),
    names = new Set(input.names.map(simple)),
    labels = new Map<string, string>();
  const refs = input.refs.map(prepare),
    drafts = input.drafts.map(prepare),
    base = input.general ? [prepare(input.general)] : [];
  const refSize = refs.reduce((n, r) => n + r.size, 0),
    draftSize = drafts.reduce((n, r) => n + r.size, 0),
    baseSize = base[0]?.size ?? 0;
  const excluded = new Set<string>();
  const custom = new Set(input.custom.map(simple));
  const candidates = new Map<string, ReturnType<typeof dict.exact>>();
  const match = idiomMatcher(editions);
  const sceneIndex = wordIndex(
    [...sceneWordList, ...custom].filter((w) => w.length <= 32),
  );
  const expected = new Set<string>();
  const shots: { doc: Prepared; hit: CraftHit }[] = [];
  function add(word: string, tag: string) {
    if (muted.has(word) || !word.trim() || word.length > 32) return;
    if (candidates.has(word)) return;
    const row = sceneByWord.get(word);
    if (
      names.has(word) ||
      (!row &&
        !custom.has(word) &&
        (/^(?:nr|ns|nt)/u.test(tag) ||
          /^(?:nr|ns|nt)/u.test(freq.get(word)?.pos ?? "")))
    ) {
      excluded.add(word);
      return;
    }
    if (!row && !custom.has(word) && tag !== "i" && word.length < 2) return;
    if (!/^[\p{Script=Han}，、]{1,32}$/u.test(word)) return;
    const source = dict.exact(word);
    if (!source && !custom.has(word)) return;
    candidates.set(word, source);
    labels.set(
      word,
      row
        ? "场景词"
        : custom.has(word)
          ? "自定义词"
          : tag === "i"
            ? "熟语"
            : /^v/.test(tag)
              ? "动词"
              : /^[abz]/.test(tag)
                ? "描写词"
                : "原文用词",
    );
  }
  for (const [idx, doc] of refs.entries()) {
    scanWords(doc.text, sceneIndex, (w, at) => {
      if (sceneMatch(doc.text, at, w)) {
        add(w, "");
        expected.add(w);
      }
    });
    for (const hit of await extractCraft(
      doc.src.text,
      doc.text,
      dict,
      match,
      add,
      muted,
    )) {
      shots.push({ doc, hit });
    }
    progress?.(Math.round((60 * (idx + 1)) / refs.length));
  }
  const words = new Set([
    ...candidates.keys(),
    ...sceneWordList,
    ...shots.map((s) => simple(s.hit.main.text)),
  ]);
  const index = wordIndex(words);
  const counts = new Map<string, Count>();
  const first = new Map<string, { doc: Prepared; at: number }>();
  function getCount(k: string) {
    let c = counts.get(k);
    if (!c) {
      c = { ...numbers(!!base.length), freq: freq.get(k) };
      counts.set(k, c);
    }
    return c;
  }
  function countAll(
    doc: Prepared,
    field: "refs" | "drafts" | "base",
    matcher = index,
  ) {
    const distinct = new Set<string>();
    scanWords(doc.text, matcher, (k, at) => {
      if (!sceneMatch(doc.text, at, k)) return;
      const n = getCount(k);
      if (field === "base") {
        n.base = (n.base ?? 0) + 1;
        return;
      }
      n[field]++;
      if (distinct.has(k)) return;
      distinct.add(k);
      if (field === "refs") {
        n.docs++;
        if (!first.has(k)) first.set(k, { doc, at });
      } else n.works++;
    });
  }
  for (const doc of refs) countAll(doc, "refs");
  for (const doc of drafts) countAll(doc, "drafts");
  for (const doc of base) countAll(doc, "base");
  progress?.(88);
  const quick = (word: string) => {
    const k = simple(word);
    const loc = first.get(k);
    return {
      count: getCount(k),
      quote: loc?.doc.cite({
        start: loc.at,
        text: loc.doc.src.text.slice(loc.at, loc.at + k.length),
      }),
    };
  };
  function findDirect(word: string) {
    const k = simple(word),
      n = numbers(!!base.length);
    const result: QuoteRef[][] = [];
    n.freq = freq.get(k);
    for (const [group, field] of [
      [refs, "refs"],
      [drafts, "drafts"],
      [base, "base"],
    ] as const) {
      const primary: QuoteRef[] = [],
        extra: QuoteRef[] = [];
      for (const doc of group) {
        let at = -1,
          total = 0;
        if (!k) continue;
        while ((at = doc.text.indexOf(k, at + 1)) !== -1) {
          if (!sceneMatch(doc.text, at, k)) continue;
          if (
            (total === 0 && primary.length < 10) ||
            (total > 0 && extra.length < 10)
          ) {
            const q = doc.cite({
              start: at,
              text: doc.src.text.slice(at, at + k.length),
            });
            if (
              ![...primary, ...extra].some(
                (z) => z.sourceId === q.sourceId && z.context === q.context,
              )
            )
              (total === 0 ? primary : extra).push(q);
          }
          total++;
        }
        if (total && field === "refs") {
          n.docs++;
          if (!first.has(k) && primary[0])
            first.set(k, { doc, at: primary[0].start });
        }
        if (total && field === "drafts") n.works++;
        n[field] = (n[field] ?? 0) + total;
      }
      result.push([...primary, ...extra].slice(0, 10));
    }
    counts.set(k, n);
    return { count: n, refs: result[0], drafts: result[1], general: result[2] };
  }
  const gaps: Suggested[] = [];
  for (const [word, source] of candidates) {
    const n = getCount(word);
    if (!n.refs || !first.has(word)) continue;
    if (sceneByWord.has(word) && !expected.has(word)) continue;
    const rf = rate(n.refs, refSize),
      df = rate(n.drafts, draftSize),
      bf = rate(n.base ?? 0, baseSize);
    const relative = draftSize ? Math.log2((rf + 0.3) / (df + 0.3)) : 0;
    const rarity = baseSize
      ? Math.log2((rf + 0.3) / (bf + 0.3))
      : n.freq
        ? Math.max(-4, Math.min(4, Math.log2(200 / n.freq.weight)))
        : 0;
    const score =
      2 * Math.log2(1 + n.docs) +
      Math.log2(1 + n.refs) +
      relative * 1.3 +
      rarity * 0.7 +
      (sceneByWord.has(word) ? 1.2 : 0) +
      (custom.has(word) ? 0.5 : 0) -
      (n.drafts ? 2 : 0);
    const reason = [
      labels.get(word),
      !draftSize
        ? "暂无正文"
        : !n.drafts
          ? "正文未用"
          : rf > df
            ? "正文密度较低"
            : "正文已用",
      baseSize
        ? rf > bf
          ? "对照中较少"
          : "对照中常见"
        : n.freq && n.freq.weight <= 80
          ? "词表低频"
          : "",
    ]
      .filter(Boolean)
      .join(" · ");
    gaps.push({ word, source, score, reason, ai: sceneByWord.has(word) });
  }
  gaps.sort((a, b) => b.score - a.score);
  const gap = gaps.slice(0, 800).map((s) => ({ ...s, ...quick(s.word) }));
  const craft: Technique[] = [];
  for (const category of craftCategories) {
    const bucket = shots
      .filter((s) => s.hit.kind === category)
      .sort((a, b) => b.hit.weight - a.hit.weight);
    for (const { hit, doc } of bucket.slice(0, 120)) {
      const word = hit.main.text;
      craft.push({
        word,
        source: dict.exact(word),
        reason: hit.reason,
        score: hit.weight,
        count: getCount(simple(word)),
        kind: category,
        quote: doc.cite(hit.main),
        pair: hit.pair ? doc.cite(hit.pair) : undefined,
        related: hit.related,
        relatedSource:
          hit.related && simple(hit.related) !== simple(word)
            ? dict.exact(hit.related)
            : undefined,
      });
    }
  }
  const scene: Finding[] = [];
  for (const key of sceneWordList) {
    const entry = sceneByWord.get(key)!;
    const source = dict.exact(entry.word);
    if (!source || muted.has(key)) continue;
    const data = quick(entry.word);
    scene.push({
      word: entry.word,
      reason: entry.cues.slice(0, 3).join(" · "),
      score: data.count.refs,
      source,
      ...data,
      ai: true,
    });
  }
  const warnings = [
    ...dict.unavailable.map((k) => "辞书未加载（" + k + "）"),
    ...(!freq.size ? ["通用词表不可用，未参与排序"] : []),
  ];
  const anchor = input.anchor;
  const target =
    anchor && [...refs, ...drafts].find((d) => d.src.id === anchor.sourceId);
  const summary: CorpusSummary = {
    anchor:
      target &&
      anchor &&
      anchor.start >= 0 &&
      anchor.text.trim() &&
      target.src.text.startsWith(anchor.text, anchor.start) &&
      target.text.startsWith(simple(anchor.text), anchor.start)
        ? target.cite(anchor)
        : undefined,
    gap,
    craft,
    scene,
    refSize,
    draftSize,
    baseSize,
    generalName: input.general?.title,
    freqReady: !!freq.size,
    excluded: excluded.size,
    gapTotal: gaps.length,
    warnings,
  };
  function detail(word: string): Info {
    const data = findDirect(word);
    return {
      ...data,
      finding: {
        word,
        reason: "按字面查找",
        source: dict.exact(word),
        count: data.count,
        quote: data.refs[0],
        score: 0,
      },
    };
  }
  // A new reverse query or a new card needs at most one additional pass per
  // source. Reuse counts across tabs and edits, never across corpus changes.
  function supplement(rows: Suggested[]): Finding[] {
    const extra = new Set(
      rows
        .map((r) => simple(r.word))
        .filter((k) => k && !words.has(k) && !counts.has(k)),
    );
    if (extra.size) {
      const idx = wordIndex(extra);
      if (idx.size) {
        for (const doc of refs) countAll(doc, "refs", idx);
        for (const doc of drafts) countAll(doc, "drafts", idx);
        for (const doc of base) countAll(doc, "base", idx);
      }
      for (const k of extra) if (k.length > 90) findDirect(k);
    }
    return rows.map((r) => ({
      ...r,
      ...quick(r.word),
      source: r.source ?? dict.exact(r.word),
    }));
  }
  function records(rawWords: string[]) {
    return supplement(
      rawWords.map((word) => ({ word, reason: "本机记录", score: 0 })),
    );
  }
  return {
    summary,
    detail,
    usage: (items: string[]) => records(items).map((r) => r.count.drafts),
    records,
    supplement,
    muted,
    quick,
  };
}
