// Worker-only code. Keep compressed blocks and a headword index in memory.
// Opening a card decompresses at most one block for each matching row.
import { gunzipSync, strFromU8 } from "fflate";
import groups from "../vendor/moe/variants.json";
import {
  books,
  bookKeys,
  type BookKey,
  type DictionaryEntry,
  type Lookup,
} from "./reading-authority";
import type { ReadingHit } from "./reading-index";
import { scanWords, wordIndex } from "./reading-index";
import type { PassageGroup } from "./reading-passages";
import { sceneWordList, sceneMatch, simple } from "./word-scenes";

type Tag = "I" | "R" | "P";
type Metadata = {
  book: BookKey;
  version: string;
  block: number;
  headers: string[];
  head: number;
  titles: string[];
  tags: Record<number, Tag>;
  sizes: number[];
};
const equivalent = new Map<string, string>();
const explicit = new Set<string>();
for (const group of groups) {
  for (const c of group) equivalent.set(c, group[0]);
  for (const c of group.slice(0, -1)) explicit.add(c);
}
// 发 can mean either 發 or 髮. Once a reader types 髮, don't mix in 發.
function compatible(term: string, head: string) {
  const written = term.replace(/[,，]/gu, "");
  const original = head.replace(/[,，]/gu, "").trim();
  for (let i = 0; i < written.length; i++) {
    if (explicit.has(written[i]) && written[i] !== original[i]) return false;
  }
  return true;
}
function fold(word: string) {
  let key = "";
  for (let n = 0; n < word.length; n++) {
    const c = word[n];
    key += c === "," ? "，" : (equivalent.get(c) ?? c);
  }
  return key;
}
function trimSelection(s: string) {
  return s.replace(
    /^[\s，。、；：！？“”‘’「」『』"'.,!?:;—…]+|[\s，。、；：！？“”‘’「」『』"'.,!?:;—…]+$/gu,
    "",
  );
}
function unpack<T>(bytes: Uint8Array): T {
  return JSON.parse(strFromU8(gunzipSync(bytes))) as T;
}
export async function verifyReadingData(buffer: ArrayBuffer, expected: string) {
  const checksum = await crypto.subtle.digest("SHA-256", buffer);
  const hex = Array.from(new Uint8Array(checksum), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
  if (hex !== expected) throw Error("辞书版本或内容校验不符");
}
export async function openDictionary(book: BookKey, buffer: ArrayBuffer) {
  await verifyReadingData(buffer, books[book].sha256);
  const bytes = new Uint8Array(buffer);
  const end = 4 + new DataView(buffer).getUint32(0, true);
  const meta = unpack<Metadata>(bytes.subarray(4, end));
  if (
    meta.book !== book ||
    meta.version !== books[book].version ||
    meta.titles.length !== books[book].rows ||
    meta.headers.length !== books[book].columns
  )
    throw Error("辞书标识不符");
  const positions = [end];
  for (const size of meta.sizes)
    positions.push(positions[positions.length - 1] + size);
  if (positions.at(-1) !== bytes.length) throw Error("辞书分块不完整");
  let recent = -1,
    block: string[][] = [];
  function cellsAt(row: number) {
    const index = row - 2;
    const number = Math.floor(index / meta.block);
    if (number !== recent) {
      block = unpack(bytes.subarray(positions[number], positions[number + 1]));
      recent = number;
    }
    const cells = block[index % meta.block];
    const head = meta.titles[index];
    if (cells?.length !== meta.headers.length || cells[meta.head] !== head)
      throw Error("词条位置不符");
    return cells;
  }
  function read(
    row: number,
    term: string,
    contained: boolean,
  ): DictionaryEntry {
    const cells = cellsAt(row);
    const head = meta.titles[row - 2];
    return {
      source: { book, version: meta.version, row, head, term },
      contained,
      fields: Object.fromEntries(
        meta.headers.map((name, i) => [name, cells[i]]),
      ),
    };
  }
  return { book, meta, read, cellsAt };
}
export type Edition = Awaited<ReturnType<typeof openDictionary>>;
const strength = { I: 3, P: 4, R: 1 };
const isSingle = (s: string) => [...s].length === 1;
export function createDictionary(
  editions: Edition[],
  passages: PassageGroup[],
) {
  // Multiplex book position and worksheet row as a small integer. Values
  // never become a source until the row has been checked against its title.
  const keys = new Map<string, number | number[]>(),
    tag = new Map<string, Tag>();
  let maxLength = 1;
  const unavailable = bookKeys.filter(
    (b) => !editions.some((d) => d.book === b),
  );
  editions.forEach(({ meta }, i) => {
    meta.titles.forEach((title, n) => {
      const row = n + 2,
        value = row * 8 + i;
      const key = fold(title.trim());
      const add = (s: string) => {
        if (!s) return;
        const prev = keys.get(s);
        if (prev === undefined) keys.set(s, value);
        else if (typeof prev === "number") keys.set(s, [prev, value]);
        else prev.push(value);
        maxLength = Math.max(maxLength, s.length);
        const old = tag.get(s),
          signal = meta.tags[row];
        if (signal && (!old || strength[signal] > strength[old]))
          tag.set(s, signal);
      };
      add(key);
      if (key.includes("，")) add(key.replaceAll("，", ""));
    });
  });
  function rowsFor(key: string, term: string) {
    const ids = keys.get(key);
    if (ids === undefined) return [];
    return (typeof ids === "number" ? [ids] : ids).filter((id) =>
      compatible(term, editions[id % 8].meta.titles[Math.floor(id / 8) - 2]),
    );
  }
  function exact(term: string) {
    const id = rowsFor(fold(term), term)[0];
    if (id === undefined) return;
    const edition = editions[id % 8];
    const row = Math.floor(id / 8);
    return {
      book: edition.book,
      version: edition.meta.version,
      row,
      head: edition.meta.titles[row - 2],
      term,
    };
  }
  function discover(text: string, hits: ReadingHit[]) {
    const found = new Map(hits.map((h) => [h.word, h]));
    const counted = new Set<string>();
    scanWords(fold(text), wordIndex(tag.keys()), (key, start) => {
      const word = text.slice(start, start + key.length);
      const old = found.get(word);
      if (!old?.authority && !rowsFor(key, word).length) return;
      const kind = tag.get(key)!;
      if (!old) {
        found.set(word, {
          word,
          start,
          count: 1,
          kind,
          meaning: "",
          authority: kind,
        });
        counted.add(word);
      } else if (counted.has(word)) {
        old.count++;
      } else {
        old.authority = kind;
        if (!old.kind || old.kind === "F" || (kind !== "R" && old.kind !== "Q"))
          old.kind = kind;
      }
    });
    const normalized = simple(text);
    scanWords(normalized, wordIndex(sceneWordList), (key, start) => {
      if (!sceneMatch(normalized, start, key)) return;
      const word = text.slice(start, start + key.length);
      const old = found.get(word);
      if (old?.kind === "C") {
        old.count++;
        return;
      }
      if (old?.kind && old.kind !== "F" && old.kind !== "R") return;
      if (!exact(word)) return;
      found.set(word, {
        ...old,
        word,
        start,
        count: 1,
        kind: "C",
        meaning: old?.meaning ?? "",
      });
    });
    return [...found.values()];
  }
  function terms(core: string) {
    const literal = fold(core);
    if (rowsFor(literal, core).length)
      return [{ key: literal, term: core, contained: false }];
    // Only show multi-character words actually inside the selection. Do not
    // silently attribute a sentence to a shorter match.
    const seen = new Set<string>();
    const words: {
      key: string;
      term: string;
      contained: boolean;
      score: number;
    }[] = [];
    for (let i = 0; i < core.length; i++) {
      for (
        let len = Math.min(core.length - i, maxLength, 48);
        len >= 2;
        len--
      ) {
        const key = literal.slice(i, i + len);
        if (
          !keys.has(key) ||
          isSingle(key) ||
          !rowsFor(key, core.slice(i, i + len)).length
        )
          continue;
        const signal = tag.get(key);
        if (!seen.has(key))
          words.push({
            key,
            term: core.slice(i, i + len),
            contained: true,
            score: (signal ? strength[signal] * 4 : 0) + len,
          });
        seen.add(key);
        i += len - 1;
        break;
      }
    }
    return words.sort((a, b) => b.score - a.score).slice(0, 3);
  }
  const lines = passages.map(([file, title, group]) => ({
    file,
    title,
    quotes: group.map(([line, simple, original]) => ({
      line,
      quote: original || simple,
      match: fold(original || simple),
    })),
  }));
  function examplesFor(word: string) {
    const key = fold(word);
    if (!/^\p{Script=Han}{2,25}$/u.test(key)) return [];
    const examples: Lookup["examples"] = [];
    const others: Lookup["examples"] = [];
    const files = new Set<string>();
    for (const { file, title, quotes } of lines) {
      const match = quotes.find((l) => {
        for (
          let at = l.match.indexOf(key);
          at >= 0;
          at = l.match.indexOf(key, at + 1)
        ) {
          if (compatible(word, l.quote.slice(at, at + key.length))) return true;
        }
        return false;
      });
      if (!match) continue;
      const example = { file, title, line: match.line, quote: match.quote };
      if (!files.has(file)) {
        examples.push(example);
        files.add(file);
        if (examples.length === 5) break;
      } else if (others.length < 5) others.push(example);
    }
    return examples.concat(others).slice(0, 5);
  }
  function query(selection: string): Lookup {
    const core = trimSelection(selection);
    const entries: DictionaryEntry[] = [];
    for (const { key, term, contained } of terms(core)) {
      const values = rowsFor(key, term);
      const list = values.map((id) =>
        editions[id % 8].read(Math.floor(id / 8), term, contained),
      );
      const priority = (e: DictionaryEntry) =>
        Number(e.source.head === term) * 2 + Number(e.source.book === "idioms");
      entries.push(...list.sort((a, b) => priority(b) - priority(a)));
    }
    return { entries, examples: examplesFor(core), unavailable };
  }
  return { query, discover, unavailable, exact };
}
export type LocalDictionary = ReturnType<typeof createDictionary>;
