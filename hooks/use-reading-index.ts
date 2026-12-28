import { useEffect, useMemo, useState } from "react";
import { indexBook, type BookIndex } from "../lib/reading-index";
import { emptyLookup, type Lookup } from "../lib/reading-authority";

type Session = { result: BookIndex; worker?: Worker };
let sequence = 0;
const missing = emptyLookup();
export function useReadingIndex(text: string) {
  const [session, setSession] = useState<Session>();
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let worker: Worker | undefined;
    let active = true;
    const fallback = () => {
      if (!active) return;
      worker?.terminate();
      setSession({ result: indexBook(text, []) });
    };
    try {
      worker = new Worker(
        new URL("../lib/reading-worker.ts", import.meta.url),
        { type: "module" },
      );
      worker.onmessage = ({ data }) => {
        if (!active) return;
        if (data.type === "index") setSession({ result: data.index, worker });
        else if (data.type === "failed") fallback();
      };
      worker.onerror = fallback;
      worker.onmessageerror = fallback;
      worker.postMessage({ type: "init", text });
    } catch {
      fallback();
    }
    return () => {
      active = false;
      worker?.terminate();
    };
  }, [text, attempt]);
  return {
    session,
    result: session?.result,
    retry: () => {
      setSession(undefined);
      retry((n) => n + 1);
    },
  };
}

export function useReadingLookup(
  session: Session | undefined,
  term: string | undefined,
) {
  const [answer, setAnswer] = useState<{ request: object; result: Lookup }>();
  const request = useMemo(() => ({ session, term }), [session, term]);
  useEffect(() => {
    const worker = session?.worker;
    if (!term || !worker) return;
    const id = ++sequence;
    const receive = ({ data }: MessageEvent) => {
      if (data.type === "lookup" && data.id === id)
        setAnswer({ request, result: data.result });
    };
    worker.addEventListener("message", receive);
    worker.postMessage({ type: "query", text: term, id });
    return () => worker.removeEventListener("message", receive);
  }, [session, term, request]);
  if (!session || !term) return;
  if (!session.worker) return missing;
  return answer?.request === request ? answer.result : undefined;
}
