import books from "../vendor/moe/books.json";
import lines from "./reading-note-lines.json";
import type { DictionarySource } from "./creative-library";
import type { Example } from "./reading-passages";
export { books };
export type BookKey = keyof typeof books;
export type DictionaryEntry = {
  source: DictionarySource;
  // Values correspond to whole spreadsheet cells, including embedded markup.
  fields: Record<string, string>;
  contained: boolean;
};
export type Lookup = {
  entries: DictionaryEntry[];
  examples: Example[];
  unavailable: BookKey[];
  missing?: ("articles" | "community")[];
};
export const bookKeys = Object.keys(books) as BookKey[];
export const licenseUrl =
  "https://creativecommons.org/licenses/by-nd/3.0/tw/legalcode.zh-hant";
export const publisher = "中華民國教育部（Ministry of Education, R.O.C.）";
export const publicSite =
  "https://language.moe.gov.tw/001/Upload/Files/site_content/M0001/respub/";
// The prewritten notes and line numbers are pinned to the version in
// which they first shipped, independent of future code formatting.
export function lessonSource(key: string, story = false) {
  const index: Record<string, number[]> = story ? lines.stories : lines.lessons;
  const entry = key.replace(/[，、,； ]/gu, "");
  const range = Object.hasOwn(index, entry) ? index[entry] : undefined;
  return (
    "https://github.com/panty0702/mowen/blob/" +
    lines.version +
    "/lib/reading-guides.ts" +
    (range ? "#L" + range[0] + "-L" + range[1] : "")
  );
}
export function ruleSource(method: string) {
  return method === "lead"
    ? "https://github.com/panty0702/mowen/blob/v0.6.0/lib/reading-index.ts"
    : "https://github.com/panty0702/mowen/blob/v0.4.0/lib/reading-annotation.ts";
}
export const modelSource =
  "https://github.com/panty0702/mowen/blob/v0.4.0/lib/reading-inference.ts";
export function credit(book: BookKey, version = books[book].version) {
  return (
    publisher +
    "。《" +
    books[book].title +
    "》（版本編號：" +
    version +
    "）網址：http://dict." +
    book +
    ".moe.edu.tw/"
  );
}
export function zipLink(source: DictionarySource) {
  // The archive URL always uses a known host and a validated edition number.
  if (
    !Object.hasOwn(books, source.book) ||
    !/^\d{4}_\d{8}$/.test(source.version)
  )
    return "";
  return (
    publicSite + "download/dict_" + source.book + "_" + source.version + ".zip"
  );
}
export function dictionaryCitation(source: DictionarySource) {
  const { book, head, version, term, row } = source;
  return [
    term + " → 《" + books[book].title + "》「" + head + "」",
    credit(book, version),
    (version === books[book].version ? books[book].sheet + " · " : "") +
      "原表第 " +
      row +
      " 行",
    zipLink(source),
    "CC BY-ND 3.0 TW " + licenseUrl,
    "使用說明 " + publicSite + books[book].license,
  ].join("\n");
}
// Current web IDs and spreadsheet numbers do not agree. Do not infer an
// entry ID from an Excel row. Only pass an actual published headword.
export function officialLink({ source: { book, head } }: DictionaryEntry) {
  const root = "https://dict." + book + ".moe.edu.tw/";
  if (book === "revised" || book === "concised")
    return root + "search.jsp?word=" + encodeURIComponent(head);
  return root;
}
// Only the matched term is submitted, on an explicit click. Never embed
// external page content or put an unmatched quote into a search URL.
export function crossCheck({ source: { term } }: DictionaryEntry) {
  return /^\p{Script=Han}{1,24}$/u.test(term)
    ? "https://www.zdic.net/hans/" + encodeURIComponent(term)
    : "";
}
export function emptyLookup(): Lookup {
  return {
    entries: [],
    examples: [],
    unavailable: [...bookKeys],
    missing: ["articles", "community"],
  };
}
