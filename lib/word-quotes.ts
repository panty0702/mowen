import type { SourceText, Term } from "./vocabulary";

export type Quote = {
  title: string;
  text: string;
  sourceId: string;
  start: number;
};
type Branch = { children?: Map<number, Branch>; word?: string };
const stop = /[。？！；!?;\r\n\u2028\u2029]/u;
const closing = /[”’」』）】》〉〕]/u;
const tail = /[。？！；!?;”’」』）】》〉〕"']/u;
const limit = 64;

function excerpt(text: string, at: number, length: number) {
  const after = at + length;
  let left = at;
  let right = after;
  // Bounded scans also work for manuscripts with no punctuation at all.
  while (left > 0 && at - left <= limit && !stop.test(text[left - 1])) left--;
  while (left < at && closing.test(text[left])) left++;
  while (left < at && /\s/u.test(text[left])) left++;
  while (
    right < text.length &&
    right - after <= limit &&
    !stop.test(text[right])
  )
    right++;
  while (
    right < text.length &&
    right - after <= limit &&
    tail.test(text[right])
  )
    right++;
  while (right > after && /\s/u.test(text[right - 1])) right--;
  if (right - left <= limit) return text.slice(left, right);

  // Keep the full literal match. Near a sentence edge, give the unused
  // space to the other side. Never split a supplementary character.
  const width = Math.max(length, limit - 2);
  const centered = at - Math.floor((width - length) / 2);
  let start = Math.max(left, Math.min(centered, right - width));
  let end = start + width;
  if (start < at && /[\udc00-\udfff]/.test(text[start])) start++;
  if (end > after && /[\ud800-\udbff]/.test(text[end - 1])) end--;
  return (
    (start > left ? "…" : "") +
    text.slice(start, end) +
    (end < right ? "…" : "")
  );
}

/** Index literal first occurrences in source order, including overlapping words. */
export function firstQuotes(
  sources: SourceText[],
  terms: Term[],
): Map<string, Quote> {
  const quotes = new Map<string, Quote>();
  const root: Branch = {};
  let pending = 0;
  const texts = new Map(sources.map((s) => [s.id, s]));
  for (const { word, anchors } of terms) {
    if (!word || quotes.has(word)) continue;
    const a = anchors?.[0];
    const src = a && texts.get(a.sourceId);
    if (a && src?.text.startsWith(word, a.start)) {
      quotes.set(word, {
        title: src.title,
        sourceId: src.id,
        start: a.start,
        text: excerpt(src.text, a.start, word.length),
      });
      continue;
    }
    let branch = root;
    for (let i = 0; i < word.length; i++) {
      const key = word.charCodeAt(i);
      branch.children ??= new Map();
      let next = branch.children.get(key);
      if (!next) {
        next = {};
        branch.children.set(key, next);
      }
      branch = next;
    }
    if (!branch.word) pending++;
    branch.word = word;
  }
  if (!pending) return quotes;

  // Walk only matching prefixes at each offset, instead of searching the
  // entire corpus once per vocabulary row. Retire each terminal on first hit.
  for (const { id, title, text } of sources) {
    for (let at = 0; at < text.length; at++) {
      let branch: Branch | undefined = root;
      for (let i = at; i < text.length; i++) {
        branch = branch.children?.get(text.charCodeAt(i));
        if (!branch) break;
        const word = branch.word;
        if (word) {
          quotes.set(word, {
            title,
            sourceId: id,
            start: at,
            text: excerpt(text, at, word.length),
          });
          branch.word = undefined;
          if (--pending === 0) return quotes;
        }
        if (!branch.children) break;
      }
    }
  }
  return quotes;
}
