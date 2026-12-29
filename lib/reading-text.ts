import type { Excerpt } from "./creative-library";
import { scanWords, type WordIndex } from "./reading-index";
import { sceneMatch, simple } from "./word-scenes";

export type Snippet = { start: number; text: string };
export type LocationIndex = ReturnType<typeof locateText>;
export function locateText(text: string) {
  const pages = [0],
    paragraphs: number[] = [],
    headings: { start: number; title: string }[] = [];
  for (const m of text.matchAll(/^[^\S\r\n]*[^\s][^\r\n]*/gm)) {
    const start = m.index;
    paragraphs.push(start);
    if (m[0].length > 100) continue;
    const title = m[0].trim();
    if (
      /^(?:#{1,6}\s+\S|第[零一二三四五六七八九十百千万两〇\d０-９]+[卷章节篇部回節]|卷[一二三四五六七八九十百千万\d]+[ \t　、：.]|(?:chapter|part)\s+\w+|(?:序章|终章|楔子|尾声|后记|前言)(?:\s|$|[：:]))/iu.test(
        title,
      )
    )
      headings.push({ start, title: title.replace(/^#+\s*/u, "") });
  }
  // A page never modifies the source. Prefer paragraph and sentence endings.
  for (let start = 0; start + 2100 < text.length;) {
    const section = text.slice(start + 1100, start + 1900);
    const line = section.lastIndexOf("\n");
    const stop =
      line < 0
        ? Math.max(
            ...Array.from("。！？；.!?").map((p) => section.lastIndexOf(p)),
          )
        : line;
    let end = stop === -1 ? start + 1800 : start + 1100 + stop + 1;
    if (/[\uDC00-\uDFFF]/u.test(text[end])) end++;
    while (/[”’」』）\r\n]/u.test(text[end] ?? "")) end++;
    if (end >= text.length) break;
    pages.push(end);
    start = end;
  }
  return {
    pages,
    paragraphs,
    headings,
    chapterStarts: headings.map((h) => h.start),
  };
}
export function enclosing(starts: number[], at: number) {
  let lo = 0,
    hi = starts.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (starts[mid] <= at) lo = mid + 1;
    else hi = mid;
  }
  return lo - 1;
}
export function position(index: LocationIndex, at: number) {
  const chapter = index.headings[enclosing(index.chapterStarts, at)];
  const p = Math.max(0, enclosing(index.paragraphs, at));
  const offset = at - (index.paragraphs[p] ?? 0);
  return [chapter?.title, "第" + (p + 1) + "段", "段内第" + (offset + 1) + "位"]
    .filter(Boolean)
    .join(" · ");
}
export function contextFor(text: string, { start, text: word }: Snippet) {
  const end = start + word.length;
  const left = text.slice(Math.max(0, start - 150), start);
  const right = text.slice(end, end + 150);
  const before = left
    .split(/[。！？!?；;\n\r]/u)
    .pop()!
    .replace(/^[”’」』]+/u, "");
  const after =
    right.match(/^[^。！？!?；;\n\r]*[。！？!?；;]?[”’」』]*/u)?.[0] ?? "";
  const suffix = /[。！？!?；;][”’」』]*$/u.test(word) ? "" : after;
  const result = (before + word + suffix).trim();
  return (
    (before.length === 150 && start > 150 ? "…" : "") +
    result +
    (suffix.length === 150 && end + 150 < text.length ? "…" : "")
  );
}

// Edited manuscripts can shift offsets. Reattach only when the anchor is
// unambiguous, otherwise keep the saved snapshot without marking another line.
export function anchor(text: string, item: Excerpt) {
  if (
    text.startsWith(item.text, item.start) &&
    contextFor(text, item) === item.context
  )
    return item.start;
  const full = item.context.replace(/^…|…$/gu, "");
  const within = full.indexOf(item.text);
  const at = within >= 0 ? text.indexOf(full) : -1;
  if (
    at >= 0 &&
    text.indexOf(full, at + 1) === -1 &&
    full.lastIndexOf(item.text) === within
  )
    return at + within;
  const first = text.indexOf(item.text);
  return first >= 0 && text.indexOf(item.text, first + 1) === -1 ? first : -1;
}
export function anchored(text: string, items: Excerpt[], sourceId: string) {
  return items
    .filter((e) => e.sourceId === sourceId)
    .map((e) => ({
      item: e,
      start: sourceId.startsWith("draft:")
        ? anchor(text, e)
        : text.startsWith(e.text, e.start)
          ? e.start
          : -1,
    }));
}
export function snippetAt(text: string, start: number, end: number) {
  const raw = text.slice(start, end);
  const selected = raw.trim();
  if (!selected) return null;
  return { start: start + raw.indexOf(selected), text: selected };
}

type Paint = {
  word?: Snippet;
  candidate?: Snippet;
  item?: Excerpt;
  start?: number;
};
export type TextPiece = Paint & { start: number; text: string };
export function markedPage(
  text: string,
  base: number,
  keywords: WordIndex,
  candidates: WordIndex,
  notes: ReturnType<typeof anchored>,
  source?: string,
  positions?: Map<string, Set<number>>,
): TextPiece[] {
  // Each text node appears once even for partial overlaps and nested excerpts.
  // Keep the offsets stable for selections that start or end inside a mark.
  const paint: Paint[] = Array.from({ length: text.length }, () => ({}));
  // The context may straddle a page break. Normalize only this page plus its edges.
  const prior = source && base > 0 ? 1 : 0;
  const context = simple(
    source ? source.slice(base - prior, base + text.length + 3) : text,
  );
  function color(type: "word" | "candidate", word: string, at: number) {
    const valid = positions?.get(word);
    if (
      valid
        ? !valid.has(base + at)
        : word.length <= 2 && !sceneMatch(context, prior + at, simple(word))
    )
      return;
    const span = { start: base + at, text: word };
    for (let i = at; i < at + word.length; i++) {
      const found = paint[i][type];
      if (!found || found.text.length < word.length) paint[i][type] = span;
    }
  }
  scanWords(text, keywords, (w, i) => color("word", w, i));
  scanWords(text, candidates, (w, i) => color("candidate", w, i));
  for (const { start, item } of notes) {
    if (start < 0) continue;
    const lo = Math.max(0, start - base);
    const hi = Math.min(text.length, start - base + item.text.length);
    for (let i = lo; i < hi; i++) if (!paint[i].item) paint[i].item = item;
  }
  const out: TextPiece[] = [];
  for (let i = 0; i < paint.length;) {
    const now = paint[i];
    let j = i + 1;
    while (
      j < paint.length &&
      paint[j].word === now.word &&
      paint[j].candidate === now.candidate &&
      paint[j].item === now.item
    )
      j++;
    out.push({ ...now, start: base + i, text: text.slice(i, j) });
    i = j;
  }
  return out;
}
