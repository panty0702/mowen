import type { SourceText, Term } from "./vocabulary";

export type VocabularyContext = {
  examples: { sourceId: string; text: string; start: number }[];
  related: string[];
};

const ends = /[。！？!?；;\r\n]/u;
const closes = /[”’」』）】]/u;
const maxExamples = 8;

// Return a literal slice of the source, including closing quotes. Clip only
// very long sentences, keeping the complete match even for custom phrases.
function sentence(text: string, at: number, length: number) {
  let start = at;
  let end = at + length;
  const min = Math.max(0, start - 65);
  const max = Math.min(text.length, end + 65);
  while (start > min && !ends.test(text[start - 1])) start--;
  while (start < at && closes.test(text[start])) start++;
  while (end < max && !ends.test(text[end])) end++;
  while (end < max && /[。！？!?；;”’」』）】"']/u.test(text[end])) end++;
  if (start && /[\udc00-\udfff]/.test(text[start])) start--;
  if (/[\ud800-\udbff]/.test(text[end - 1])) end++;
  return { start, end };
}

function excerpt(text: string, start: number, end: number) {
  const line = text.slice(start, end);
  // If the sentence is part of a short dialogue, keep the quotation intact.
  if (line.includes("“") && !line.includes("”")) {
    const rest = text.slice(end, end + 48).match(/^[^“”\r\n]*”/u);
    if (rest) end += rest[0].length;
  } else if (line.includes("”") && !line.includes("“")) {
    const rest = text
      .slice(Math.max(0, start - 48), start)
      .match(/“[^“”\r\n]*$/u);
    if (rest) start -= rest[0].length;
  }
  return text.slice(start, end).trim();
}

function neighbors(
  fragment: string,
  left: boolean,
  dictionary: Set<string>,
  scores: Map<string, number>,
) {
  for (let i = 0; i < fragment.length - 1; i++) {
    // Longest-match on both sides avoids counting the same letters repeatedly.
    for (let n = Math.min(12, fragment.length - i); n >= 2; n--) {
      const candidate = fragment.slice(i, i + n);
      if (!dictionary.has(candidate)) continue;
      const distance = left ? fragment.length - i - n : i;
      scores.set(
        candidate,
        (scores.get(candidate) ?? 0) + 1 / (1 + distance / 4),
      );
      i += n - 1;
      break;
    }
  }
}

/** Fast literal lookup on the main thread. No model, WASM or network required. */
export function inspectWord(
  word: string,
  sources: SourceText[],
  terms: Term[],
  anchors?: Term["anchors"],
): VocabularyContext {
  const examples: VocabularyContext["examples"] = [];
  if (!word) return { examples, related: [] };
  const dictionary = new Set(
    terms
      .map((term) => term.word)
      .filter((w) => !word.includes(w) && !w.includes(word)),
  );
  const scores = new Map<string, number>();
  const bySource: VocabularyContext["examples"][] = [];
  const perSource = Math.max(
    maxExamples,
    Math.min(128, Math.floor(512 / sources.length)),
  );

  for (const { id, text } of sources) {
    const unique = new Map<string, number>();
    const positions = anchors?.filter((a) => a.sourceId === id);
    let from = 0;
    for (let i = 0; i < perSource; i++) {
      const at = positions
        ? (positions[i]?.start ?? -1)
        : text.indexOf(word, from);
      if (at < 0) break;
      const { start, end } = sentence(text, at, word.length);
      const after = at + word.length;
      neighbors(
        text.slice(Math.max(start, at - 24), at),
        true,
        dictionary,
        scores,
      );
      neighbors(
        text.slice(after, Math.min(end, after + 24)),
        false,
        dictionary,
        scores,
      );
      if (unique.size < maxExamples) {
        const quote = excerpt(text, start, end);
        if (!unique.has(quote)) unique.set(quote, at);
      }
      from = after;
    }
    if (unique.size)
      bySource.push(
        Array.from(unique, ([text, start]) => ({ sourceId: id, text, start })),
      );
  }
  // Interleave examples so a long first book doesn't crowd out the others.
  for (let i = 0; i < maxExamples && examples.length < maxExamples; i++) {
    for (const source of bySource) {
      if (source[i]) examples.push(source[i]);
      if (examples.length === maxExamples) break;
    }
  }
  const related = [...scores]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([w]) => w);
  return { examples, related };
}
