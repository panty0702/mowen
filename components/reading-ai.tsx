import { useEffect, useRef, useState } from "react";
import { CircleStop, FileUp, Sparkles, X } from "lucide-react";
import type { Excerpt, ReadingInterpretation } from "@/lib/creative-library";
import type { LocalReader } from "@/lib/reading-inference";
import { modelGuide, readingPrompt } from "@/lib/reading-prompt";
import { modelSource } from "@/lib/reading-authority";

export function useReadingModel() {
  const controller = useRef<AbortController | null>(null);
  const [model, setModel] = useState<LocalReader>();
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => () => controller.current?.abort(), []);
  function unload() {
    controller.current?.abort();
    setModel(undefined);
    setError("");
    setOpening(false);
  }
  async function load(file: File) {
    unload();
    const c = new AbortController();
    controller.current = c;
    setOpening(true);
    try {
      const { loadReadingModel } = await import("@/lib/reading-inference");
      const result = await loadReadingModel(file, c.signal);
      if (!c.signal.aborted) setModel(result);
    } catch {
      if (!c.signal.aborted)
        setError(
          "加载失败。请检查是否为 2 GiB 以内的完整 GGUF 对话模型，以及本机可用内存。",
        );
    } finally {
      if (!c.signal.aborted) setOpening(false);
    }
  }
  return { model, opening, error, load, unload };
}
export type ModelState = ReturnType<typeof useReadingModel>;

function Output({
  result,
  saved,
}: {
  result: ReadingInterpretation;
  saved: Excerpt;
}) {
  return (
    <div className="rd-ai-output">
      <h5>语境分析</h5>
      <p>{result.analysis}</p>
      <h5>写作启发</h5>
      <p>{result.writing}</p>
      <details>
        <summary>生成依据 · {result.model}</summary>
        <small>
          本机 GGUF · {result.bytes.toLocaleString()} 字节
          <br />
          {result.engine} · {new Date(result.createdAt).toLocaleString("zh-CN")}
          <br />
          选段来自《{saved.title}》 · {saved.location}
          <br />
          <a href={modelSource} target="_blank" rel="noreferrer">
            查看生成方法 · {result.prompt}
          </a>
        </small>
        {readingPrompt(saved.text, saved.context).map((part, i) => (
          <div key={i} className="rd-prompt">
            <b>{["任务", "提问示例", "回答示例", "本次输入"][i]}</b>
            <p>{part.content}</p>
          </div>
        ))}
      </details>
    </div>
  );
}

export function ReadingAI({
  saved,
  state,
  onChange,
}: {
  saved?: Excerpt;
  state: ModelState;
  onChange: (v?: ReadingInterpretation) => void;
}) {
  const [preview, setPreview] = useState<ReadingInterpretation>();
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const [remove, setRemove] = useState(false);
  const job = useRef<AbortController | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const { model, opening, load, unload } = state;
  useEffect(() => () => job.current?.abort(), []);
  const large =
    saved && (saved.text.length > 300 || saved.context.length > 600);
  async function run() {
    if (!model || !saved || large || running) return;
    const c = new AbortController();
    job.current = c;
    setRunning(true);
    setError("");
    setRemove(false);
    try {
      const value = await model.run(saved.text, saved.context, c.signal);
      if (!c.signal.aborted) setPreview(value);
    } catch {
      if (!c.signal.aborted)
        setError(
          "模型未返回两段完整的中文解读。本次结果未保存，可重试或改用其他模型。",
        );
    } finally {
      if (!c.signal.aborted) setRunning(false);
    }
  }
  return (
    <section className="rd-ai">
      <h4>
        <Sparkles size={15} /> AI 解读{" "}
        <span className="rd-chip rd-violet">本机生成</span>
      </h4>
      <small>只读选文和上下文。模型可能误读语义，请对照辞书和原句判断。</small>
      {saved?.interpretation && (
        <>
          <Output result={saved.interpretation} saved={saved} />
          <div className="rd-ai-actions">
            {remove ? (
              <>
                <button
                  onClick={() => {
                    onChange(undefined);
                    setRemove(false);
                  }}
                >
                  确认移除 AI 解读
                </button>
                <button onClick={() => setRemove(false)}>取消</button>
              </>
            ) : (
              <button onClick={() => setRemove(true)}>移除已存解读</button>
            )}
          </div>
        </>
      )}
      {saved && preview && (
        <div className="rd-ai-preview">
          <strong>预览 · 尚未保存</strong>
          <Output result={preview} saved={saved} />
          <div className="rd-ai-actions">
            <button
              className="rd-ai-accept"
              onClick={() => {
                onChange(preview);
                setPreview(undefined);
              }}
            >
              {saved.interpretation ? "用本次解读替换" : "保存这次解读"}
            </button>
            <button onClick={() => setPreview(undefined)}>放弃预览</button>
          </div>
        </div>
      )}
      {!saved ? (
        <p className="rd-faint">
          划线并保存后，可用本机模型分析这句话，试着换词比较。
        </p>
      ) : large ? (
        <p className="rd-faint">选段较长，请选中 300 字内的一处词句。</p>
      ) : (
        <>
          <div className="rd-ai-actions">
            {!opening && !model && (
              <>
                <input
                  ref={file}
                  hidden
                  type="file"
                  aria-label="选择本机 GGUF 模型"
                  accept=".gguf"
                  onChange={(e) => {
                    const selected = e.currentTarget.files?.[0];
                    e.currentTarget.value = "";
                    if (selected) {
                      setError("");
                      void load(selected);
                    }
                  }}
                />
                <button onClick={() => file.current?.click()}>
                  <FileUp size={14} />
                  选择本机模型
                </button>
              </>
            )}
            {opening && (
              <>
                <span role="status">正在加载模型…</span>
                <button onClick={unload}>取消加载</button>
              </>
            )}
            {model && !running && (
              <>
                {!preview && (
                  <button onClick={run}>
                    <Sparkles size={14} />
                    {saved.interpretation ? "重新解读" : "解读这句话"}
                  </button>
                )}
                <button
                  onClick={() => {
                    unload();
                    setError("");
                  }}
                >
                  <X size={13} />
                  卸载模型
                </button>
              </>
            )}
            {running && (
              <>
                <span role="status">本机解读中…</span>
                <button
                  onClick={() => {
                    job.current?.abort();
                    setRunning(false);
                  }}
                >
                  <CircleStop size={14} />
                  停止
                </button>
              </>
            )}
          </div>
          {model && <small>已加载 {model.name}</small>}
          {(state.error || error) && (
            <p className="rd-warn" role="alert">
              {state.error || error}
            </p>
          )}
          <details className="rd-model-help">
            <summary>怎样使用本机 AI？</summary>
            <p>
              1. 从可信来源下载支持中文的 GGUF 对话模型，选择单个不超过 2 GiB
              的文件。例如{" "}
              <a href={modelGuide} target="_blank" rel="noreferrer">
                Qwen2.5 1.5B 指令模型（约 1.12 GB）
              </a>
              。建议在有充足内存的电脑上运行。
            </p>
            <p>
              2.
              选择文件后点「解读这句话」。模型在本机运行，关闭研读时释放。只会随摘录保存你确认的解读和生成记录。
            </p>
            <p>
              3.
              对照原句看一遍，满意后保存。结果不会用于填补辞书释义或典故出处。
            </p>
          </details>
        </>
      )}
    </section>
  );
}
