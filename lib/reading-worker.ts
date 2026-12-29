import { indexBook } from "./reading-index";
import { createDictionary } from "./reading-dictionary";
import { emptyLookup } from "./reading-authority";
import { loadWordList, loadSources } from "./reading-data";
let dictionary: ReturnType<typeof createDictionary> | undefined;
const missing: ("articles" | "community")[] = [];
async function init(text: string) {
  const [words, { passages, editions }] = await Promise.all([
    loadWordList(),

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
