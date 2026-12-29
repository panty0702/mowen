import { gunzipSync, strFromU8 } from "fflate";
import { loadSources, read } from "./reading-data";
import { createDictionary, verifyReadingData } from "./reading-dictionary";
import {
  frequencyTable,
  studyCorpus,
  type CorpusSummary,
  type Info,
  type Finding,
} from "./lab-corpus";
import type { Lookup } from "./reading-authority";
import type { Corpus } from "./lab-library";
import { indexDefinitions, recommend, type Suggested } from "./word-reverse";

export type LabRequest =
  | { type: "init"; sources: Corpus }
  | { type: "search"; input: string }
  | { type: "info"; word: string }
  | { type: "count"; words: string[] };
export type LabReply =
  | { type: "ready"; summary: CorpusSummary }
  | { type: "progress"; value: number }
  | { type: "found"; input: string; results: Suggested[]; complete: boolean }
  | { type: "detail"; word: string; info: Info; lookup: Lookup }
  | { type: "usage"; words: string[]; records: Finding[] }
  | { type: "error"; message: string };
const reply = (data: LabReply) => self.postMessage(data);
async function readBaseline() {
  try {
    const raw = await read(
      new URL("../vendor/jieba-frequency.bin", import.meta.url),
    );
    await verifyReadingData(
      raw,
      "9ba4dd7f31edc3cf8232a7de4e4617f1e0d152a6b64304a7814a7b4ae86c356a",
    );
    return frequencyTable(strFromU8(gunzipSync(new Uint8Array(raw))));
  } catch {
    return new Map();
  }
}
async function initialize(sources: Corpus) {
  const [{ passages, editions }, freq] = await Promise.all([
    loadSources(),
    readBaseline(),
  ]);
  const dict = createDictionary(editions, passages);
  const study = await studyCorpus(sources, dict, editions, freq, (value) =>
    reply({ type: "progress", value }),
  );
  if (!passages.length) study.summary.warnings.push("典籍用例未加载");
  reply({ type: "ready", summary: study.summary });
  return { study, dict, editions, missing: !passages.length };
}
let session: ReturnType<typeof initialize> | undefined;
let definitions: ReturnType<typeof indexDefinitions> | undefined;
let latest = "",
  complete = false;
self.onmessage = async ({ data }: MessageEvent<LabRequest>) => {
  try {
    if (data.type === "init") {
      session = initialize(data.sources);
      await session;
      return;
    }
    if (!session) return;
    if (data.type === "search") latest = data.input;
    const { study, dict, editions, missing } = await session;
    if (data.type === "search") {
      const { input } = data;
      if (input !== latest) return;
      if (!complete)
        reply({
          type: "found",
          input,
          complete: false,
          results: recommend(input, dict, [], study.muted),
        });
      const pages = await (definitions ??= indexDefinitions(
        editions,
        () => new Promise((r) => setTimeout(r, 0)),
      ));
      complete = true;
      if (input === latest)
        reply({
          type: "found",
          input,
          complete: true,
          results: study.supplement(recommend(input, dict, pages, study.muted)),
        });
    } else if (data.type === "info") {
      const lookup = dict.query(data.word);
      if (missing) lookup.missing = ["articles"];
      reply({
        type: "detail",
        word: data.word,
        lookup,
        info: study.detail(data.word),
      });
    } else {
      reply({
        type: "usage",
        words: data.words,
        records: study.records(data.words),
      });
    }
  } catch (e) {
    reply({
      type: "error",
      message: e instanceof Error ? e.message : "初始化失败",
    });
  }
};
