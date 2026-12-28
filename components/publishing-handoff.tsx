"use client";
import { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Copy,
  Download,
  ExternalLink,
} from "lucide-react";
import { toast } from "sonner";
import { countWords, type Novel } from "@/lib/workspace";
import {
  defaultPublishingPlatform,
  manuscriptFilename,
  manuscriptText,
  publishingPlatforms,
} from "@/lib/publishing-handoff";
import { saveDownload } from "./workspace-views";

export function PublishingHandoff({
  novel,
  platform,
  chapterId,
}: {
  novel: Novel;
  platform: string;
  chapterId: string;
}) {
  const [destination, setDestination] = useState(
    defaultPublishingPlatform(platform),
  );
  const [selected, setSelected] = useState<string[]>(
    novel.chapters
      .filter((c) => c.id === chapterId && c.content.trim())
      .map((c) => c.id),
  );
  const [previewId, setPreviewId] = useState(chapterId);
  const [copying, setCopying] = useState(false);
  const target = publishingPlatforms.find((p) => p.id === destination)!;
  const chapters = novel.chapters.filter(
    (c) => selected.includes(c.id) && c.content.trim(),
  );
  const current = chapters.find((c) => c.id === previewId) || chapters[0];
  const index = current ? chapters.indexOf(current) : -1;
  const words = chapters.reduce((sum, c) => sum + countWords(c.content), 0);
  async function copy(text: string, label: string) {
    if (copying || !text.trim()) return;
    setCopying(true);
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${label}已复制`);
    } catch {
      toast.error("剪贴板不可用，请下载 TXT 稿件或从预览中手动复制");
    } finally {
      setCopying(false);
    }
  }
  function download(all: boolean) {
    const chosen = all ? chapters : current ? [current] : [];
    if (!chosen.length) return;
    saveDownload(
      "\uFEFF" + manuscriptText(chosen),
      manuscriptFilename(
        all ? novel.title : `${novel.title}-${current!.title}`,
      ),
      "text/plain;charset=utf-8",
    );
  }
  return (
    <div className="publishing-handoff">
      <div className="handoff-toolbar">
        <label className="standalone-label">
          投稿平台
          <select
            aria-label="投稿平台"
            value={destination}
            onChange={(e) => setDestination(e.target.value)}
          >
            {publishingPlatforms.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <span className="genre-tag">手动投稿 · API 未接入</span>
        <a
          className="button secondary"
          href={target.url}
          target="_blank"
          rel="noopener noreferrer"
        >
          <ExternalLink size={15} />
          打开{target.name}作家后台
        </a>
      </div>
      <div className="handoff-layout">
        <section className="handoff-chapters" aria-label="投稿章节">
          <div className="handoff-selection">
            <strong>已选 {chapters.length} 章</strong>
            <button
              className="text-link"
              onClick={() =>
                setSelected(
                  novel.chapters
                    .filter((c) => c.content.trim())
                    .map((c) => c.id),
                )
              }
            >
              全选正文
            </button>
            <button
              className="text-link"
              disabled={!chapters.length}
              onClick={() => setSelected([])}
            >
              清空选择
            </button>
          </div>
          <div className="handoff-chapter-list">
            {novel.chapters.map((c) => (
              <div
                className="handoff-chapter"
                key={c.id}
                data-current={current?.id === c.id}
              >
                <input
                  type="checkbox"
                  aria-label={`选中投稿章节 ${c.title}`}
                  disabled={!c.content.trim()}
                  checked={selected.includes(c.id) && !!c.content.trim()}
                  onChange={(e) => {
                    setSelected((ids) =>
                      e.target.checked
                        ? [...ids, c.id]
                        : ids.filter((id) => id !== c.id),
                    );
                    if (e.target.checked) setPreviewId(c.id);
                  }}
                />
                <button
                  disabled={!selected.includes(c.id) || !c.content.trim()}
                  onClick={() => setPreviewId(c.id)}
                  aria-label={`预览投稿章节 ${c.title}`}
                >
                  <span>{c.title}</span>
                  <small>
                    {c.content.trim()
                      ? `${countWords(c.content).toLocaleString()} 字`
                      : "无正文"}
                  </small>
                </button>
              </div>
            ))}
          </div>
          <div className="handoff-export">
            <span>{words.toLocaleString()} 字</span>
            <button
              className="button primary"
              disabled={!chapters.length}
              onClick={() => download(true)}
            >
              <Download size={15} />
              导出所选章节 TXT
            </button>
          </div>
        </section>
        <section className="handoff-preview" aria-label="投稿预览">
          {current ? (
            <>
              <div className="handoff-preview-heading">
                <h2>{current.title}</h2>
                <button
                  className="icon-button"
                  title="复制章节标题"
                  aria-label="复制章节标题"
                  disabled={copying}
                  onClick={() => copy(current.title, "章节标题")}
                >
                  <Copy size={16} />
                </button>
              </div>
              <textarea
                aria-label="投稿正文预览"
                readOnly
                value={current.content}
              />
              <div className="handoff-preview-actions">
                <button
                  className="button secondary"
                  disabled={copying}
                  onClick={() => copy(current.content, "章节正文")}
                >
                  <Copy size={15} />
                  复制正文
                </button>
                <button
                  className="icon-button"
                  title="下载当前章节"
                  aria-label="下载当前章节"
                  onClick={() => download(false)}
                >
                  <Download size={16} />
                </button>
                <span>
                  {index + 1} / {chapters.length}
                </span>
                <button
                  className="icon-button"
                  title="上一投稿章节"
                  aria-label="上一投稿章节"
                  disabled={index <= 0}
                  onClick={() => setPreviewId(chapters[index - 1].id)}
                >
                  <ArrowLeft size={16} />
                </button>
                <button
                  className="icon-button"
                  title="下一投稿章节"
                  aria-label="下一投稿章节"
                  disabled={index >= chapters.length - 1}
                  onClick={() => setPreviewId(chapters[index + 1].id)}
                >
                  <ArrowRight size={16} />
                </button>
              </div>
            </>
          ) : (
            <div className="empty-state compact">
              <h2>尚未选择投稿章节</h2>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
