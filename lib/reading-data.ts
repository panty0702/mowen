import { gunzipSync, strFromU8 } from "fflate";
import type { DictionaryRow } from "./reading-index";
import type { PassageGroup } from "./reading-passages";
import { openDictionary, verifyReadingData } from "./reading-dictionary";
import { bookKeys } from "./reading-authority";
// Only static same-origin assets are fetched. User text never enters a URL.
export async function read(url: URL) {
  const response = await fetch(url, { credentials: "omit" });
  if (!response.ok) throw Error("词库未下载完成");
  return response.arrayBuffer();
}
export async function load<T>(url: URL, hash: string): Promise<T[]> {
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

export function loadWordList() {
  return load<DictionaryRow>(
    new URL("../vendor/reading-zh.bin", import.meta.url),
    "7e9e5167677c42e5049bd65cd6494c56823c873fad5b3e2ae0b028d9f15d0e02",
  );
}
export async function loadSources() {
  const [passages, editions] = await Promise.all([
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
  return { passages, editions: editions.filter((b) => b !== undefined) };
}
