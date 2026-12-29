import { useMemo, useState } from "react";
import {
  BookOpen,
  Bookmark,
  BookmarkCheck,
  ChevronLeft,
  ChevronRight,
  Copy,
  Highlighter,
  MoreHorizontal,
  EyeOff,
  PenLine,
  NotebookPen,
  ArrowUpRight,
} from "lucide-react";
import { toast } from "sonner";
import type { WordStudy } from "@/lib/creative-library";
import type { SourceText, Term } from "@/lib/vocabulary";
import { inspectWord } from "@/lib/vocabulary-context";
import { CategoryTag } from "./cloud-graph";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";

export type SavedEntry = WordStudy["saved"][number];

export function Highlight({ text, word }: { text: string; word: string }) {
  return text.split(word).map((part, index) => (
    <span key={index}>
      {index > 0 && <mark>{word}</mark>}
      {part}
    </span>
  ));
}

export function WordStudyPanel({
  term,
  sources,
  terms,
  saved,
  onPick,
  onSave,
  onIgnore,
  onEdit,
  onSend,
  onStudy,
}: {
  term?: Term;
  sources: SourceText[];
  terms: Term[];
  saved?: SavedEntry;
  onPick: (word: string) => void;
  onSave: (entry: SavedEntry) => void;
  onIgnore: (word: string) => void;
  onEdit: (entry: SavedEntry) => void;
  onSend: (entry: SavedEntry) => void;
  onStudy: (
    word: string,
    anchor?: { sourceId: string; start: number; text: string },
  ) => void;
}) {
  const [index, setIndex] = useState(0);
  const { examples, related } = useMemo(
    () =>
      term
        ? inspectWord(term.word, sources, terms)
        : { examples: [], related: [] },
    [term, sources, terms],
  );
  if (!term)
    return (
      <aside className="wc-card wc-reading">
        <h2>
          <BookOpen />
          词语研读
        </h2>
        <div className="wc-empty">
          <BookOpen />
          <p>选择词云或表格中的词，查看原句</p>
        </div>
      </aside>
    );
  const { word, count, documents } = term;
  const example = examples[index];
  const title = sources.find((s) => s.id === example?.sourceId)?.title || "";
  const entry = {
    word,
    category: term.category,
    example: example?.text || "",
    title,
    sourceId: example?.sourceId,
    start: example?.start,
    origin: example?.sourceId.startsWith("demo-")
      ? ("sample" as const)
      : example?.sourceId.startsWith("draft:")
        ? ("manuscript" as const)
        : ("reference" as const),
    note: saved?.note || "",
  };
  return (
    <aside
      className="wc-card wc-reading"
      aria-label="词语研读"
      aria-live="polite"
    >
      <div className="wc-card-head">
        <h2>
          <BookOpen />
          词语研读
        </h2>
        <div className="wc-tools">
          <button
            className={saved ? "wc-bookmarked" : ""}
            title={saved ? "取消收藏" : "收藏词语与本条例句"}
            aria-label={saved ? "取消收藏" : "收藏词语"}
            aria-pressed={!!saved}
            onClick={() => onSave(entry)}
          >
            {saved ? <BookmarkCheck /> : <Bookmark />}
          </button>
          <DropdownMenu>
            <DropdownMenuTrigger aria-label="词语操作" title="词语操作">
              <MoreHorizontal />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                onSelect={() =>
                  navigator.clipboard
                    .writeText(word)
                    .then(() => toast.success("已复制词语"))
                    .catch(() => toast.error("复制失败"))
                }
              >
                <Copy />
                复制词语
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => onIgnore(word)}>
                <EyeOff />
                忽略这个词
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      <div className="wc-keyword">
        <strong>{word}</strong>
        <CategoryTag category={term.category} />
      </div>
      <div className="wc-stats">
        出现 <b>{count.toLocaleString()}</b> 次<span />
        覆盖 <b>{documents}</b> 篇作品
      </div>
      <div className="wc-readline">
        <h3>原文例句</h3>
        {examples.length > 1 && (
          <div className="wc-step">
            <button
              aria-label="上一条例句"
              onClick={() =>
                setIndex((index + examples.length - 1) % examples.length)
              }
            >
              <ChevronLeft />
            </button>
            <span>
              {index + 1} / {examples.length}
            </span>
            <button
              aria-label="下一条例句"
              onClick={() => setIndex((index + 1) % examples.length)}
            >
              <ChevronRight />
            </button>
          </div>
        )}
      </div>
      {example ? (
        <blockquote>
          <p>
            <Highlight text={example.text} word={word} />
          </p>
          <cite title={title}>
            {entry.origin === "sample" ? "AI 预写示例 · " : ""}《{title}》 ·
            位置 {example.start + 1}
          </cite>
        </blockquote>
      ) : (
        <p className="wc-note">未找到例句</p>
      )}
      {related.length > 0 && (
        <div className="wc-related">
          <h3 title="在该词的上下文里一同出现的词">常见共现词</h3>
          <div>
            {related.slice(0, 6).map((w) => (
              <button key={w} onClick={() => onPick(w)}>
                {w}
              </button>
            ))}
          </div>
        </div>
      )}
      {saved?.note && (
        <p className="wc-practice">
          <Highlighter size={13} /> {saved.note}
        </p>
      )}
      <div className="wc-read-actions">
        <button
          className="wc-learn"
          onClick={() =>
            onStudy(
              word,
              example
                ? {
                    sourceId: example.sourceId,
                    start: example.start,
                    text: word,
                  }
                : undefined,
            )
          }
          aria-label={"研习「" + word + "」"}
        >
          找近义词
        </button>
        <button onClick={() => onEdit(saved || entry)}>
          <PenLine />
          {saved?.note ? "编辑笔记" : "写练习"}
        </button>
        <button onClick={() => onSend(saved || entry)}>
          <NotebookPen />
          存入素材库
          <ArrowUpRight />
        </button>
      </div>
    </aside>
  );
}
