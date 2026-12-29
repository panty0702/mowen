import { useEffect, useMemo, useRef, useState } from "react";
import type { LabRequest, LabReply } from "@/lib/lab-worker";
import type { Corpus } from "@/lib/lab-library";
import type { CorpusSummary } from "@/lib/lab-corpus";

type Found = Extract<LabReply, { type: "found" }>;
type Detail = Extract<LabReply, { type: "detail" }>;
type Usage = Extract<LabReply, { type: "usage" }>;
type Response = {
  error?: string;
  progress?: number;
  summary?: CorpusSummary;
  found?: Found;
  detail?: Detail;
  usage?: Usage;
};
export function useWordLab(corpus: Corpus, input: string, words: string[]) {
  const [epoch, bump] = useState(0);
  const session = useMemo(() => ({ corpus, epoch }), [corpus, epoch]);
  const [state, set] = useState<Response & { session?: object }>({});
  const worker = useRef<Worker | undefined>(undefined);
  const active = state.session === session ? state : {};
  useEffect(() => {
    let alive = true;
    function fail() {
      if (alive)
        set({
          session,
          error: "本机分析未能启动。请检查离线资源，或减少本次选书。",
        });
    }
    try {
      const w = new Worker(new URL("../lib/lab-worker.ts", import.meta.url), {
        type: "module",
      });
      worker.current = w;
      w.onerror = fail;
      w.onmessageerror = fail;
      w.onmessage = ({ data }: MessageEvent<LabReply>) => {
        if (!alive) return;
        let patch: Response;
        switch (data.type) {
          case "error":
            patch = { error: data.message };
            break;
          case "ready":
            patch = { summary: data.summary, progress: 100 };
            break;
          case "progress":
            patch = { progress: data.value };
            break;
          case "found":
            patch = { found: data };
            break;
          case "detail":
            patch = { detail: data };
            break;
          case "usage":
            patch = { usage: data };
            break;
        }
        set((old) => ({
          ...(old.session === session ? old : {}),
          session,
          ...patch,
        }));
      };
      w.postMessage({ type: "init", sources: corpus } satisfies LabRequest);
    } catch {
      fail();
    }
    return () => {
      alive = false;
      worker.current?.terminate();
      worker.current = undefined;
    };
  }, [session, corpus]);
  useEffect(() => {
    if (!input) return;
    const t = setTimeout(
      () =>
        worker.current?.postMessage({
          type: "search",
          input,
        } satisfies LabRequest),
      160,
    );
    return () => clearTimeout(t);
  }, [session, input]);
  const signature = JSON.stringify(words);
  useEffect(() => {
    worker.current?.postMessage({
      type: "count",
      words: JSON.parse(signature) as string[],
    } satisfies LabRequest);
  }, [session, signature]);
  const tracked = useMemo(
    () => new Map(active.usage?.records.map((row) => [row.word, row]) ?? []),
    [active.usage],
  );
  const used = useMemo(() => {
    const counts = active.usage;
    return new Map(counts?.records.map((r) => [r.word, r.count.drafts]) ?? []);
  }, [active.usage]);
  return {
    ...active,
    used,
    tracked,
    trackingReady:
      !!active.usage && JSON.stringify(active.usage.words) === signature,
    found: active.found?.input === input ? active.found : undefined,
    worker,
    session,
    retry: () => bump((v) => v + 1),
  };
}
export function useWordDetail(
  lab: ReturnType<typeof useWordLab>,
  word: string,
) {
  const { worker, session } = lab;
  useEffect(() => {
    if (word)
      worker.current?.postMessage({ type: "info", word } satisfies LabRequest);
  }, [session, word, worker]);
  return lab.detail?.word === word ? lab.detail : undefined;
}
