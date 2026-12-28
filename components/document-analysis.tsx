"use client";
import { online } from "@/lib/edition";
import { useEffect, useRef, useState } from "react";
import { Loader2, Square, Sparkles, Settings2 } from "lucide-react";
import type { Connection } from "./ai-assistant";
import { splitDocument } from "@/lib/creative-library";

export async function requestAnalysis(
  connection: Connection,
  instruction: string,
  context: unknown,
  signal: AbortSignal,
) {
  if (online) throw new Error("网页版不发送模型请求");
  const response = await fetch("/api/ai", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      connection,
      instruction,
      context: JSON.stringify(context),
    }),
    signal,
  });
  const payload = (await response.json()) as { text?: string; error?: string };
  if (!response.ok || typeof payload.text !== "string")
    throw new Error(payload.error || "模型未返回内容");
  signal.throwIfAborted();
  return payload.text as string;
}
export function useDocumentAnalysis<T>(
  connection: Connection,
  openSettings: () => void,
  schema: { parse: (value: unknown) => T },
) {
  const [busy, setBusy] = useState(false),
    [progress, setProgress] = useState(""),
    [error, setError] = useState("");
  const [result, setResult] = useState<T | null>(null),
    [raw, setRaw] = useState("");
  const controller = useRef<AbortController | null>(null),
    serial = useRef(0);
  useEffect(
    () => () => {
      serial.current++;
      controller.current?.abort();
      controller.current = null;
    },
    [connection],
  );
  const [activeConnection, setActiveConnection] = useState(connection);
  if (activeConnection !== connection) {
    setActiveConnection(connection);
    setBusy(false);
    setResult(null);
    setProgress("");
    setRaw("");
    setError("");
  }
  async function run(options: {
    text: string;
    segments?: string[];
    chunkPrompt: string;
    finalPrompt: string;
    context?: unknown;
    notes?: string[];
    onNote?: (notes: string[]) => void;
    onComplete?: (value: T) => void;
  }) {
    if (controller.current) return;
    if (!connection.model) {
      openSettings();
      return;
    }
    if (!options.text.trim()) {
      setError("请先添加要分析的内容");
      return;
    }
    const ctrl = new AbortController();
    controller.current = ctrl;
    const seq = ++serial.current;
    setBusy(true);
    setError("");
    setResult(null);
    setRaw("");
    const active = () => {
      ctrl.signal.throwIfAborted();
      if (seq !== serial.current)
        throw new DOMException("已停止", "AbortError");
    };
    try {
      const chunks = options.segments || splitDocument(options.text),
        notes = [...(options.notes || [])].slice(0, chunks.length);
      for (let i = notes.length; i < chunks.length; i++) {
        active();
        setProgress(`逐段分析 ${i + 1} / ${chunks.length}`);
        const note = await requestAnalysis(
          connection,
          options.chunkPrompt +
            "\n保留段落编号、章节ID、必要的原文短引和反例。输出不超过 1500 字的分析笔记，不要重复整段原文。",
          {
            part: i + 1,
            total: chunks.length,
            text: chunks[i],
            reference: options.context,
          },
          ctrl.signal,
        );
        active();
        if (note.length > 6000)
          throw new Error("分段笔记过长，请降低输出篇幅后继续");
        notes.push(note);
        options.onNote?.([...notes]);
      }
      let summaries = notes.map((note, i) => `片段 ${i + 1}：\n${note}`),
        round = 0;
      while (summaries.length > 8) {
        const reduced: string[] = [];
        round++;
        for (let i = 0; i < summaries.length; i += 8) {
          active();
          setProgress(
            `汇总第 ${round} 轮 · ${Math.floor(i / 8) + 1} / ${Math.ceil(summaries.length / 8)}`,
          );
          const note = await requestAnalysis(
            connection,
            options.chunkPrompt +
              "\n合并以下连续笔记，保留具体技法、矛盾、章节ID、原文短引、待确认事项和跨片段变化。输出不超过 1500 字。",
            { notes: summaries.slice(i, i + 8) },
            ctrl.signal,
          );
          active();
          if (note.length > 6000) throw new Error("汇总笔记过长，请重试");
          reduced.push(note);
        }
        summaries = reduced;
      }
      active();
      setProgress("生成完整报告与可用模板");
      const text = await requestAnalysis(
        connection,
        options.finalPrompt,
        {
          notes: summaries,
          reference: options.context,
          coverage: {
            characters: options.text.length,
            parts: chunks.length,
            method: "完整分段分析后归纳",
          },
        },
        ctrl.signal,
      );
      active();
      setRaw(text);
      let value: T;
      try {
        value = schema.parse(
          JSON.parse(
            text
              .trim()
              .replace(/^```(?:json)?\s*/i, "")
              .replace(/\s*```$/, ""),
          ),
        );
      } catch {
        throw new Error(
          "报告格式不完整，未采用。可展开原始结果核对后重新生成。",
        );
      }
      setResult(value);
      setProgress(
        `已完成 ${chunks.length} 段，共 ${options.text.length.toLocaleString()} 字符`,
      );
      options.onComplete?.(value);
    } catch (e) {
      if (seq === serial.current)
        setError(
          e instanceof Error && e.name === "AbortError"
            ? "已暂停，本次未生成最终报告"
            : e instanceof Error
              ? e.message
              : "分析失败",
        );
    } finally {
      if (seq === serial.current) {
        controller.current = null;
        setBusy(false);
      }
    }
  }
  return {
    busy,
    progress,
    error,
    result,
    raw,
    run,
    stop: () => controller.current?.abort(),
  };
}
export function AnalysisControls({
  task,
  label,
  onRun,
  connection,
  openSettings,
  disabled = false,
}: {
  task: {
    busy: boolean;
    progress: string;
    error: string;
    raw: string;
    stop: () => void;
  };
  label: string;
  onRun: () => void;
  connection: Connection;
  openSettings: () => void;
  disabled?: boolean;
}) {
  return (
    <div className="analysis-controls">
      <div className="task-actions">
        <button
          className="button primary"
          disabled={disabled || task.busy}
          onClick={onRun}
        >
          {task.busy ? (
            <Loader2 size={15} className="animate-spin" />
          ) : (
            <Sparkles size={15} />
          )}{" "}
          {label}
        </button>
        {task.busy && (
          <button className="button secondary" onClick={task.stop}>
            <Square size={14} />
            暂停分析
          </button>
        )}
        <button className="model-link" onClick={openSettings}>
          <Settings2 size={13} />
          {connection.model || "配置模型"}
        </button>
      </div>
      {task.progress && (
        <p role="status" className="analysis-progress">
          {task.progress}
        </p>
      )}
      {task.error && (
        <p role="alert" className="generation-error">
          {task.error}
        </p>
      )}
      {task.error && task.raw && (
        <details>
          <summary>原始结果</summary>
          <pre className="prose-result">{task.raw}</pre>
        </details>
      )}
    </div>
  );
}
