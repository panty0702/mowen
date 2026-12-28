import { gunzipSync, strFromU8 } from "fflate";
import { indexBook, type DictionaryRow } from "./reading-index";
import type { PassageGroup } from "./reading-passages";

// Only static same-origin assets are fetched. User text never enters a URL.
async function load<T>(url: URL): Promise<T[]> {
  try {
    const response = await fetch(url, { credentials: "omit" });
    if (!response.ok) return [];
    const bytes = new Uint8Array(await response.arrayBuffer());
    return JSON.parse(strFromU8(gunzipSync(bytes)));
  } catch {
    // If either index is unavailable, the other and the built-in notes still work.
    return [];
  }
}
self.onmessage = async ({ data: text }: MessageEvent<string>) => {
  const [words, passages] = await Promise.all([
    load<DictionaryRow>(new URL("../vendor/reading-zh.bin", import.meta.url)),
    load<PassageGroup>(
      new URL("../vendor/reading-passages.bin", import.meta.url),
    ),
  ]);
  self.postMessage(indexBook(text, words, passages));
};
