import { gunzipSync, strFromU8 } from "fflate";
import { loadWordList, read } from "./reading-data";
import { verifyReadingData } from "./reading-dictionary";
import type { SourceText } from "./vocabulary";
import { firstQuotes } from "./word-quotes";
import {
  parseWordfreq,
  selectionLexicon,
  studyWords,
  type SelectionOptions,
} from "./word-selection";

async function loadFrequency() {
  try {
    const raw = await read(
      new URL("../vendor/wordfreq-zh.bin", import.meta.url),
    );
    await verifyReadingData(
      raw,
      "918caa878c64617e6c93a085ab9b3f29371a798e9bca596c6585b9885af9416a",
    );
    return parseWordfreq(strFromU8(gunzipSync(new Uint8Array(raw))));
  } catch {
    // A cache miss must not cause every unknown spelling to be called rare.
    return new Map<string, number>();
  }
}

self.onmessage = async ({
  data,
}: MessageEvent<SelectionOptions & { sources: SourceText[] }>) => {
  try {
    const [freq, rows] = await Promise.all([loadFrequency(), loadWordList()]);
    const warnings: string[] = [];
    if (!freq.size) warnings.push("通用词频表未加载，已停用通用频率比较");
    if (!rows.length) warnings.push("补充词表未加载，部分熟语可能遗漏");
    const result = await studyWords(
      data.sources,
      data,
      freq,
      selectionLexicon(rows),
      (ratio) => self.postMessage({ progress: ratio }),
    );
    self.postMessage({
      ...result,
      warnings,
      quotes: firstQuotes(data.sources, [
        ...result.writing,
        ...result.names,
        ...result.terms,
      ]),
    });
  } catch (error) {
    self.postMessage({
      error:
        error instanceof Error
          ? error.message
          : "暂时无法分析，请减少作品后重试",
    });
  }
};
