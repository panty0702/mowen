"use client";
import { online } from "@/lib/edition";
import { useEffect, useRef, useState } from "react";
import { Sparkles, Loader2, Square, Copy, Check } from "lucide-react";
import { toast } from "sonner";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  toolCatalog,
  buildTaskRequest,
  validateTaskRequest,
  type TaskOptions,
  parseToolOutput,
  type ToolId,
} from "@/lib/creation-tools";
import { project, type Project } from "@/lib/project-model";
import type { Novel, Chapter } from "@/lib/workspace";
import type { Connection } from "./ai-assistant";
import type { SettingDraft, StyleProfile } from "@/lib/creative-library";
export type Generation = Project["generations"][number];
export type CreationProps = {
  novel: Novel;
  chapter: Chapter;
  update: (patch: Partial<Novel>) => void;
  updateProject: (
    patch: Partial<Project> | ((current: Project) => Partial<Project>),
  ) => void;
  connection: Connection;
  openSettings: () => void;
  record: (g: Generation) => void;
  openChapter: (id: string) => void;
  styleProfiles: StyleProfile[];
  applySettings: (novelId: string, draft: SettingDraft) => void;
};
export function ReferenceChoice({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { id: string; label: string }[];
  onChange: (value: string) => void;
}) {
  return (
    <label className="choice-field">
      <span>{label}</span>
      <Select
        value={value || "__none"}
        onValueChange={(v) => onChange(v === "__none" ? "" : v)}
      >
        <SelectTrigger className="w-full" aria-label={label}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="__none">未指定</SelectItem>
          {options.map((o) => (
            <SelectItem key={o.id} value={o.id}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </label>
  );
}
export function Choice({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
}) {
  return (
    <label className="choice-field">
      <span>{label}</span>
      <Select value={value || options[0]} onValueChange={onChange}>
        <SelectTrigger className="w-full" aria-label={label}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o} value={o}>
              {o}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </label>
  );
}
export function Field({
  label,
  value,
  onChange,
  rows = 3,
  placeholder = "",
  maxLength,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  rows?: number;
  placeholder?: string;
  maxLength?: number;
}) {
  return (
    <label className="standalone-label">
      {label}
      <textarea
        aria-label={label}
        rows={rows}
        value={value}
        maxLength={maxLength}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
      />
    </label>
  );
}
export function useTask(
  props: Pick<
    CreationProps,
    | "novel"
    | "chapter"
    | "connection"
    | "openSettings"
    | "record"
    | "styleProfiles"
  >,
) {
  const [result, setResult] = useState<{
    text: string;
    value: unknown;
    valid: boolean;
    tool: ToolId;
    source: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [candidates, setCandidates] = useState<NonNullable<typeof result>[]>(
    [],
  );
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const ctrl = useRef<AbortController | null>(null);
  const serial = useRef(0);
  const conn = props.connection;
  useEffect(
    () => () => {
      serial.current++;
      ctrl.current?.abort();
      ctrl.current = null;
    },
    [props.novel.id, props.chapter.id, conn],
  );
  const [context, setContext] = useState({
    novel: props.novel.id,
    chapter: props.chapter.id,
    conn,
  });
  if (
    context.novel !== props.novel.id ||
    context.chapter !== props.chapter.id ||
    context.conn !== conn
  ) {
    setContext({ novel: props.novel.id, chapter: props.chapter.id, conn });
    setBusy(false);
    setResult(null);
    setCandidates([]);
    setProgress(0);
    setError("");
  }
  async function run(
    tool: ToolId,
    input = "",
    source = "",
    selection = "",
    options: TaskOptions = {},
  ) {
    if (online || (ctrl.current && !ctrl.current.signal.aborted)) return;
    if (!conn.model) {
      props.openSettings();
      return;
    }
    const entry = toolCatalog.find((t) => t.id === tool)!;
    const id = ++serial.current;
    ctrl.current = new AbortController();
    setBusy(true);
    setResult(null);
    setCandidates([]);
    setError("");
    try {
      const count = Math.min(
        3,
        Math.max(1, Math.trunc(options.candidates || 1)),
      );
      for (let candidate = 0; candidate < count; candidate++) {
        if (ctrl.current.signal.aborted || id !== serial.current) break;
        setProgress(candidate + 1);
        const request = buildTaskRequest(
          props.novel,
          props.chapter,
          tool,
          input,
          source,
          selection,
          props.styleProfiles.find(
            (s) => s.id === project(props.novel).activeStyleId,
          ),
          options,
          candidate,
        );
        validateTaskRequest(request);
        const { instruction } = request;
        const response = await fetch("/api/ai", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            connection: conn,
            ...request,
          }),
          signal: ctrl.current.signal,
        });
        const payload = (await response.json()) as {
          text?: string;
          error?: string;
        };
        if (!response.ok || typeof payload.text !== "string")
          throw new Error(payload.error || "生成失败");
        if (id !== serial.current) return;
        let value: unknown = payload.text;
        let valid = true;
        try {
          value = parseToolOutput(tool, payload.text);
        } catch {
          valid = false;
          setError("模型返回的结构不完整，暂不能采用。可查看原文或重新生成。");
        }
        props.record({
          id: crypto.randomUUID(),
          tool,
          label: entry.label + (count > 1 ? ` · 方案 ${candidate + 1}` : ""),
          chapterId: props.chapter.id,
          instruction,
          output: payload.text,
          model: conn.model,
          createdAt: new Date().toISOString(),
        });
        const completed = {
          text: payload.text,
          value,
          valid,
          tool,
          source: props.chapter.content,
        };
        setCandidates((items) => [...items, completed]);
        setResult((current) => current || completed);
      }
    } catch (e) {
      if (id === serial.current)
        setError(
          e instanceof Error && e.name === "AbortError"
            ? "本次生成已停止"
            : e instanceof Error
              ? e.message
              : "生成失败",
        );
    } finally {
      if (id === serial.current) {
        setBusy(false);
        ctrl.current = null;
      }
    }
  }
  return {
    result,
    candidates,
    progress,
    choose: (index: number) => {
      if (candidates[index]) setResult(candidates[index]);
    },
    busy,
    error,
    run,
    stop: () => ctrl.current?.abort(),
    clear: () => {
      serial.current++;
      ctrl.current?.abort();
      ctrl.current = null;
      setBusy(false);
      setResult(null);
      setCandidates([]);
      setError("");
    },
  };
}
export function TaskPanel(props: React.ComponentProps<typeof TaskForm>) {
  return <TaskForm key={props.tool} {...props} />;
}
function TaskForm({
  tool,
  input = "",
  source = "",
  onApply,
  applyLabel = "采用结果",
  render,
  ...props
}: CreationProps & {
  tool: ToolId;
  input?: string;
  source?: string;
  onApply?: (value: unknown, text: string) => void;
  applyLabel?: string;
  render?: (value: unknown) => React.ReactNode;
}) {
  const task = useTask(props);
  const [used, setUsed] = useState(false);
  return (
    <section className="task-panel">
      <div className="task-actions">
        <button
          className="button primary"
          disabled={task.busy}
          onClick={() => {
            setUsed(false);
            task.run(tool, input, source);
          }}
        >
          {task.busy ? (
            <Loader2 className="animate-spin" size={15} />
          ) : (
            <Sparkles size={15} />
          )}{" "}
          {toolCatalog.find((t) => t.id === tool)?.label}
        </button>
        {task.busy && (
          <button className="button secondary" onClick={task.stop}>
            <Square size={13} />
            停止生成
          </button>
        )}
        <button className="model-link" onClick={props.openSettings}>
          {props.connection.model || "配置模型"}
        </button>
      </div>
      {task.error && (
        <p className="generation-error" role="alert">
          {task.error}
        </p>
      )}
      {task.result && (
        <div className="task-result">
          {task.result.valid && render ? (
            render(task.result.value)
          ) : (
            <div className="prose-result">{task.result.text}</div>
          )}
          <div className="task-actions result-actions">
            {onApply && task.result.valid && (
              <button
                className="button primary"
                disabled={used}
                onClick={() => {
                  try {
                    onApply(task.result!.value, task.result!.text);
                    setUsed(true);
                    toast.success("已采用，生成记录已保留");
                  } catch (e) {
                    toast.error(
                      e instanceof Error ? e.message : "未能采用结果",
                    );
                  }
                }}
              >
                {used ? <Check size={15} /> : <Sparkles size={15} />}{" "}
                {used ? "已采用" : applyLabel}
              </button>
            )}
            <button
              className="button secondary"
              onClick={() =>
                navigator.clipboard
                  .writeText(task.result!.text)
                  .then(() => toast.success("已复制"))
                  .catch(() => toast.error("复制失败"))
              }
            >
              <Copy size={14} />
              复制结果
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
export function PageTitle({
  eyebrow,
  title,
  children,
}: {
  eyebrow: string;
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <span className="eyebrow">{eyebrow}</span>
        <h1>{title}</h1>
      </div>
      {children}
    </div>
  );
}
