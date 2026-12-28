import manifest from "./reading-sources.json";
import type { ReadingHit } from "./reading-index";
import type { Excerpt } from "./creative-library";
export type Example = Excerpt["examples"][number];
export type PassageGroup = [string, string, [number, string, string][]];

// Keep multi-period anthologies unlabelled rather than dating each work by
// the year its collection was edited.
const periods = new Map<string, string>([
  ["shijing", "先秦"],
  ["lunyu", "先秦"],
  ["mengzi", "先秦"],
  ["唐诗三百首", "唐"],
  ["poetrys", "五代"],
  ["宋词三百首", "宋"],
  ["纳兰性德诗集", "清"],
]);
export function sourcePeriod(file: string) {
  const era = periods.get(file);
  return era ? era + " · " : "";
}

export function exampleLink(example: Example) {
  if (!Object.hasOwn(manifest.files, example.file)) return "";
  const file = manifest.files[example.file as keyof typeof manifest.files];
  return (
    "https://github.com/chinese-poetry/chinese-poetry/blob/" +
    manifest.commit +
    "/" +
    file.split("/").map(encodeURIComponent).join("/") +
    "#L" +
    example.line
  );
}

// Match whole clauses or neighboring pairs of clauses. The first four
// characters are only an index. Never return a citation on a partial match.
function referenceIndex(groups: PassageGroup[]) {
  const map = new Map<string, Map<string, Example[]>>();
  function add(literal: string, use: Example) {
    if (literal.length < 5 || literal.length > 36) return;
    const prefix = literal.slice(0, 4);
    let entries = map.get(prefix);
    if (!entries) map.set(prefix, (entries = new Map()));
    const examples = entries.get(literal) ?? [];
    if (examples.length < 3 && !examples.some((e) => e.title === use.title)) {
      examples.push(use);
      entries.set(literal, examples);
    }
  }
  for (const [file, title, lines] of groups) {
    for (const [line, quote, original] of lines) {
      const example = { file, title, line, quote: original || quote };
      for (const variant of original ? [quote, original] : [quote]) {
        const pieces = variant.split(/[^\u3400-\u9fff]+/u).filter(Boolean);
        for (let j = 0; j < pieces.length; j++) {
          add(pieces[j], example);
          if (
            j > 0 &&
            pieces[j - 1].length >= 2 &&
            pieces[j].length >= 2 &&
            pieces[j - 1].length + pieces[j].length >= 6
          )
            add(pieces[j - 1] + pieces[j], example);
        }
      }
    }
  }
  return map;
}
export function matchPassages(
  text: string,
  groups: PassageGroup[],
  found: Map<string, ReadingHit>,
) {
  if (!groups.length) return;
  const dict = referenceIndex(groups);
  const added = new Set<string>();
  // Offsets are in the untouched source. Avoid joining unrelated words
  // across paragraphs, English, numbers, or missing characters.
  const breaks = /[，,。！!?？、：:；;「」『』“”‘’"'　 \t]/gu;
  const offsets = new Uint32Array(text.length);
  let pos = 0,
    retained = 0;
  const normalized = text.replace(breaks, (_, at: number) => {
    for (; pos < at; pos++) offsets[retained++] = pos;
    pos++;
    return "";
  });
  for (; pos < text.length; pos++) offsets[retained++] = pos;
  for (let i = 0; i <= normalized.length - 5; i++) {
    const keys = dict.get(normalized.slice(i, i + 4));
    if (!keys) continue;
    for (const [pattern, examples] of keys) {
      if (!normalized.startsWith(pattern, i)) continue;
      const start = offsets[i],
        end = offsets[i + pattern.length - 1] + 1;
      if (end - start - pattern.length > 5) continue;
      const word = text.slice(start, end);
      const previous = found.get(word);
      if (previous?.examples) {
        if (added.has(word)) previous.count++;
        continue;
      }
      if (previous) {
        previous.kind = "Q";
        previous.examples = examples;
      } else {
        added.add(word);
        found.set(word, {
          word,
          start,
          kind: "Q",
          meaning: "",
          count: 1,
          examples,
        });
      }
    }
  }
}
export function relatedExamples(text: string, hits: Map<string, ReadingHit>) {
  const results: Example[] = [];
  for (let i = 0; i < text.length && results.length < 3; i++) {
    for (let size = Math.min(41, text.length - i); size >= 5; size--) {
      const hit = hits.get(text.slice(i, i + size));
      if (!hit?.examples) continue;
      for (const entry of hit.examples)
        if (results.length < 3 && !results.some((a) => a.title === entry.title))
          results.push(entry);
      i += size - 1;
      break;
    }
  }
  return results;
}
