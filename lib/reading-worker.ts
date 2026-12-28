import { gunzipSync, strFromU8 } from "fflate";
import { indexBook, type DictionaryRow } from "./reading-index";
import type { PassageGroup } from "./reading-passages";
import {
  openDictionary,
  createDictionary,
  verifyReadingData,
} from "./reading-dictionary";
import { bookKeys, emptyLookup } from "./reading-authority";

// Only static same-origin assets are fetched. User text never enters a URL.
async function read(url: URL) {
  const response = await fetch(url, { credentials: "omit" });
  if (!response.ok) throw Error("词库未下载完成");
  return response.arrayBuffer();
}
async function load<T>(url: URL, hash: string): Promise<T[]> {
  try {
    const data = await read(url);
    await verifyReadingData(data, hash);
    const bytes = new Uint8Array(data);
    return JSON.parse(strFromU8(gunzipSync(bytes)));
  } catch {
    return [];
  }
}
const files = {
  revised: new URL("../vendor/moe/revised.bin", import.meta.url),
  concised: new URL("../vendor/moe/concised.bin", import.meta.url),
  mini: new URL("../vendor/moe/mini.bin", import.meta.url),
  idioms: new URL("../vendor/moe/idioms.bin", import.meta.url),
};
let dictionary: ReturnType<typeof createDictionary> | undefined;
const missing: ("articles" | "community")[] = [];
async function init(text: string) {
  const [words, passages, editions] = await Promise.all([
    load<DictionaryRow>(
      new URL("../vendor/reading-zh.bin", import.meta.url),
      "7e9e5167677c42e5049bd65cd6494c56823c873fad5b3e2ae0b028d9f15d0e02",
    ),
    load<PassageGroup>(
      new URL("../vendor/reading-passages.bin", import.meta.url),
      "7e4fe10beb9204e8894b03c2a23244fbf231b800cabb1ce6bef8995dfce2f31e",
    ),
    Promise.all(
      bookKeys.map(async (key) => {
        try {
          return await openDictionary(key, await read(files[key]));
        } catch {
          return undefined;
        }
      }),
    ),
  ]);
  const index = indexBook(text, words, passages);
  if (!words.length) missing.push("community");
  if (!passages.length) missing.push("articles");
  dictionary = createDictionary(
    editions.filter((b) => b !== undefined),
    passages,
  );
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
