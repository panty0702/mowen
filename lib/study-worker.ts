import { analyze, type SourceText } from "./vocabulary";
import { firstQuotes } from "./word-quotes";

self.onmessage = async ({
  data,
}: MessageEvent<{
  sources: SourceText[];
  custom: string[];
  ignored: string[];
}>) => {
  try {
    const terms = await analyze(
      data.sources,
      { custom: data.custom, ignored: data.ignored },
      (ratio) => self.postMessage({ progress: ratio }),
    );
    const top = terms.slice(0, 30000);
    self.postMessage({
      terms: top,
      total: terms.length,
      quotes: firstQuotes(data.sources, top),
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
