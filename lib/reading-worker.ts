import { indexBook, type DictionaryRow } from "./reading-index";
import { createDictionary } from "./reading-dictionary";
import { emptyLookup } from "./reading-authority";
import { load, loadSources } from "./reading-data";
let dictionary: ReturnType<typeof createDictionary> | undefined;
const missing: ("articles" | "community")[] = [];
async function init(text: string) {
  const [words, { passages, editions }] = await Promise.all([
    load<DictionaryRow>(
      new URL("../vendor/reading-zh.bin", import.meta.url),
      "7e9e5167677c42e5049bd65cd6494c56823c873fad5b3e2ae0b028d9f15d0e02",
    ),

    loadSources(),
  ]);
  const index = indexBook(text, words, passages);
  if (!words.length) missing.push("community");
  if (!passages.length) missing.push("articles");
  dictionary = createDictionary(editions, passages);
  const hits = dictionary.discover(text, index.hits);
  self.postMessage({
    type: "index",
    index: { hits, complete: index.complete && !dictionary.unavailable.length },
  });
}
self.onmessage = ({
  data,
}: MessageEvent<{ type: "init" | "query"; text: string; id?: number }>) => {
  if (data.type === "init") {
    void init(data.text).catch(() => self.postMessage({ type: "failed" }));
    return;
  }
  try {
    self.postMessage({
      type: "lookup",
      id: data.id,
      result: dictionary
        ? { ...dictionary.query(data.text), missing }
        : emptyLookup(),
    });
  } catch {
    self.postMessage({ type: "lookup", id: data.id, result: emptyLookup() });
  }
};
