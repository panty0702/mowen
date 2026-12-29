import { useMemo, useRef, useState } from "react";
import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  LetterText,
  Lightbulb,
  NotebookTabs,
  Search,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type { Excerpt, WordStudy } from "@/lib/creative-library";
import type { SourceText, Term } from "@/lib/vocabulary";
import { readingPicks, wordIndex } from "@/lib/reading-index";
import { useReadingIndex, useReadingLookup } from "@/hooks/use-reading-index";
import { DictionarySearch } from "./reading-dictionary";
import { useReadingModel } from "./reading-ai";
import {
  anchored,
  enclosing,
  locateText,
  markedPage,
  position,
  type Snippet,
} from "@/lib/reading-text";
import { explain, transferText } from "@/lib/reading-annotation";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "./ui/dialog";
import { ReadingPage } from "./reading-page";
import { ExcerptList, ReadingComment, ReadingHints } from "./reading-notes";
import type { SavedEntry } from "./word-study";
import type { LabTarget } from "@/lib/word-scenes";

export type ReaderTarget = {
  id: string;
  span?: Snippet;
  entry?: Excerpt;
  trial?: boolean;
  dictionary?: boolean;
};
type Props = {
  span?: Snippet;
  onLab: (target: LabTarget) => void;
  labBack?: () => void;
  warning?: string;
  source: SourceText;
  sources: SourceText[];
  allSources: SourceText[];
  initial?: Excerpt;
  dictionary?: boolean;
  study: WordStudy;
  change: (patch: Partial<WordStudy>) => void;
  terms: Term[];
  filtered: Term[];
  query: string;
  limit: number;
  switchTo: (next: ReaderTarget) => void;
  close: () => void;
  onFavorite: (item: SavedEntry) => void;
  onSend: (item: SavedEntry) => void;
};
const panels = ["细读提示", "词句注解", "查辞书", "摘录本"] as const;
type Pane = (typeof panels)[number];

export function ReadingDesk({
  span,
  onLab,
  labBack,
  warning,
  source,
  sources,
  allSources,
  initial,
  dictionary,
  study,
  change,
  terms,
  filtered,
  query,
  limit,
  switchTo,
  close,
  onFavorite,
  onSend,
}: Props) {
  const { id, text } = source;
  const { result, retry, session } = useReadingIndex(text);
  const model = useReadingModel();
  const [dictionaryWord, setDictionaryWord] = useState(
    dictionary ? "一毛不拔" : "",
  );
  const index = useMemo(() => locateText(text), [text]);
  const { pages, headings, chapterStarts } = index;
  const local = useMemo(
    () => anchored(text, study.excerpts, id),
    [text, study.excerpts, id],
  );
  const anchorSpan =
    span && text.startsWith(span.text, span.start) ? span : undefined;
  const savedAt = initial
    ? (local.find((m) => m.item.id === initial.id)?.start ?? -1)
    : (anchorSpan?.start ?? -1);
  const [focus, setFocus] = useState<Snippet | undefined>(() =>
    savedAt >= 0 && initial
      ? { start: savedAt, text: initial.text }
      : anchorSpan,
  );
  const [activeId, setActiveId] = useState(initial?.id);
  const [page, setPage] = useState(() =>
    Math.max(
      0,
      enclosing(
        pages,
        savedAt >= 0
          ? savedAt
          : (study.bookmarks.find((b) => b.sourceId === id)?.start ?? 0),
      ),
    ),
  );
  const [extra, setExtra] = useState(0);
  const [seek, setSeek] = useState<number>();
  const searchField = useRef<HTMLInputElement>(null);
  const [size, setSize] = useState(18);
  const [mode, setMode] = useState<"cloud" | "table" | "saved">(
    query.trim() ? "table" : "cloud",
  );
  const [keywords, setKeywords] = useState(true);
  const [clues, setClues] = useState(true);
  const [pane, setPane] = useState<Pane>(
    dictionary ? "查辞书" : initial || anchorSpan ? "词句注解" : "细读提示",
  );
  const [reveal, setReveal] = useState(!!(initial || dictionary || anchorSpan));
  const info = useRef<HTMLDivElement>(null);
  const [find, setFind] = useState("");
  const [searching, setSearching] = useState(false);
  const byWord = useMemo(
    () => new Map(result?.hits.map((h) => [h.word, h])),
    [result],
  );
  const picks = useMemo(
    () =>
      readingPicks(
        result?.hits ?? [],
        new Set(terms.map((t) => t.word)),
        study.ignored,
      ),
    [terms, study.ignored, result],
  );
  const list = useMemo(() => {
    if (mode === "saved") return study.saved.map((s) => s.word);
    if (mode === "cloud") return filtered.slice(0, limit).map((t) => t.word);
    return filtered.map((t) => t.word);
  }, [mode, filtered, limit, study.saved]);
  const positions = useMemo(() => {
    const map = new Map<string, Set<number>>();
    // Use positions only when the entire hit list is available. Some high
    // frequency entries keep a sample of examples to bound memory usage.
    if (mode !== "saved")
      for (const term of filtered) {
        if (term.anchors?.length === term.count)
          map.set(
            term.word,
            new Set(
              term.anchors.filter((a) => a.sourceId === id).map((a) => a.start),
            ),
          );
      }
    return map;
  }, [mode, filtered, id]);
  const wordSet = useMemo(
    () => wordIndex(keywords ? list : []),
    [keywords, list],
  );
  const tips = useMemo(
    () => wordIndex(clues ? picks.map((h) => h.word) : []),
    [clues, picks],
  );
  const base = pages[page];
  const last = Math.min(pages.length - 1, page + extra);
  const end = Math.min(
    text.length,
    Math.max(
      pages[last + 1] ?? text.length,
      focus ? focus.start + focus.text.length : 0,
    ),
  );
  const pieces = useMemo(
    () =>
      markedPage(
        text.slice(base, end),
        base,
        wordSet,
        tips,
        local,
        text,
        positions,
      ),
    [wordSet, tips, base, end, text, local, positions],
  );
  const saved = activeId
    ? study.excerpts.find((e) => e.id === activeId)
    : focus
      ? local.find((a) => a.start === focus.start && a.item.text === focus.text)
          ?.item
      : undefined;
  const stale = !!saved && !focus;
  const lookup = useReadingLookup(session, saved?.text ?? focus?.text);
  const standalone = useReadingLookup(
    session,
    pane === "查辞书" ? dictionaryWord : undefined,
  );
  const annotation = useMemo(
    () => (focus ? explain(source, index, focus, byWord, lookup) : undefined),
    [source, index, focus, byWord, lookup],
  );
  const shown = saved || annotation;
  const match = focus ? byWord.get(focus.text) : undefined;
  // A dictionary's low weight alone cannot establish rarity in this book.
  const hit = match?.kind === "R" && !picks.includes(match) ? undefined : match;
  const valid = focus && positions.get(focus.text);
  const occurrences =
    valid && valid.has(focus!.start)
      ? [...valid].sort((a, b) => a - b)
      : undefined;
  const other =
    focus &&
    (occurrences
      ? occurrences.length > 1
      : text.indexOf(focus.text) !== focus.start ||
        text.indexOf(focus.text, focus.start + focus.text.length) >= 0);
  function compareOccurrence(direction: number) {
    if (!focus) return;
    if (!occurrences) return search(focus.text, direction);
    const index = occurrences.indexOf(focus.start);
    const target =
      (index + direction + occurrences.length) % occurrences.length;
    jump({ start: occurrences[target], text: focus.text });
  }
  function show(next: Pane) {
    setPane(next);
    setReveal(true);
    if (info.current) info.current.scrollTop = 0;
  }
  function go(next: number, selection?: Snippet, entry?: Excerpt) {
    if (next < 0 || next >= pages.length) return;
    setSeek(undefined);
    if (!selection || selection.start < base || selection.start >= end)
      setExtra(0);
    if (next !== page) {
      setPage(next);
      change({
        bookmarks: [
          { sourceId: id, start: pages[next] },
          ...study.bookmarks.filter((b) => b.sourceId !== id),
        ],
      });
    }
    setFocus(selection);
    setActiveId(entry?.id);
    if (selection || entry) show("词句注解");
    else {
      setReveal(false);
      if (pane === "词句注解") setPane("细读提示");
    }
  }
  function jump(span: Snippet, entry?: Excerpt) {
    const next =
      span.start >= base && span.start < end
        ? page
        : enclosing(pages, span.start);
    go(next, { start: span.start, text: span.text }, entry);
  }
  function read(entry: Excerpt) {
    if (
      entry.sourceId !== id &&
      allSources.some((s) => s.id === entry.sourceId)
    ) {
      switchTo({ id: entry.sourceId, entry });
      return;
    }
    const at = local.find((m) => m.item.id === entry.id)?.start ?? -1;
    if (at < 0) go(page, undefined, entry);
    else jump({ start: at, text: entry.text }, entry);
  }
  function search(term: string, direction: number) {
    const word = term.trim();
    if (!word) return;
    const from =
      focus?.text === word ? focus.start : direction === 1 ? -1 : text.length;
    let at =
      direction === 1
        ? text.indexOf(word, from + 1)
        : from === 0
          ? -1
          : text.lastIndexOf(word, from - 1);
    if (at < 0)
      at = direction === 1 ? text.indexOf(word) : text.lastIndexOf(word);
    if (at < 0) {
      toast("本篇没有找到这段文字");
      return;
    }
    jump({ start: at, text: word });
  }
  function save() {
    if (!annotation || saved || !result || !lookup) return;
    const entry = {
      ...annotation,
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      note: "",
      noteBy: "reader" as const,
    };
    change({ excerpts: [entry, ...study.excerpts] });
    setActiveId(entry.id);
  }
  function remove() {
    if (!saved) return;
    change({ excerpts: study.excerpts.filter((e) => e.id !== saved.id) });
    setActiveId(undefined);
    setFocus(undefined);
    show("摘录本");
  }
  function transfer(asNote: boolean) {
    if (!shown) return;
    const note = transferText(shown, saved);
    const item = {
      word: shown.text,
      title: shown.title,
      category: "阅读摘录",
      example: shown.context,
      sourceId: shown.sourceId,
      start: shown.start,
      location: shown.location,
      dictionary: lookup?.entries.find((e) => !e.contained)?.source,
      origin: shown.sourceId.startsWith("demo-")
        ? ("sample" as const)
        : shown.sourceId.startsWith("draft:")
          ? ("manuscript" as const)
          : ("reference" as const),
      note,
    };
    if (asNote)
      onSend({
        ...item,
        word:
          shown.text.length > 42 ? shown.text.slice(0, 40) + "…" : shown.text,
      });
    else onFavorite(item);
  }
  function patchSaved(
    patch: Partial<Pick<Excerpt, "interpretation" | "note" | "noteBy">>,
  ) {
    if (saved)
      change({
        excerpts: study.excerpts.map((e) =>
          e.id === saved.id ? { ...e, ...patch } : e,
        ),
      });
  }
  function consult(word: string) {
    setDictionaryWord(word);
    show("查辞书");
  }
  function studyAction(word: string, fromText = false) {
    return (
      <button
        className="rd-open-lab"
        onClick={() =>
          onLab({
            tab: "reverse",
            query: word.slice(0, 120),
            word: word.length <= 64 ? word : undefined,
            trial: id.startsWith("demo-"),
            anchor:
              fromText && focus && focus.text === word
                ? { sourceId: id, ...focus }
                : undefined,
            scope: !id.startsWith("draft:")
              ? { books: [id], general: "", novel: "" }
              : undefined,
          })
        }
      >
        <NotebookTabs size={15} />
        用词研习 · 比用法、练一句
      </button>
    );
  }
  const heading = enclosing(chapterStarts, focus?.start ?? seek ?? base);
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) close();
      }}
    >
      <DialogContent
        className="rd-frame"
        showCloseButton={false}
        onKeyDown={(event) => {
          if (
            (event.ctrlKey || event.metaKey) &&
            event.key.toLowerCase() === "f"
          ) {
            event.preventDefault();
            setSearching(true);
            searchField.current?.select();
          }
        }}
        onEscapeKeyDown={(event) => {
          if (searching) {
            event.preventDefault();
            setSearching(false);
          } else if (reveal && matchMedia("(max-width:820px)").matches) {
            event.preventDefault();
            setReveal(false);
          }
        }}
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          (e.currentTarget as HTMLElement)?.focus();
        }}
      >
        <DialogTitle className="sr-only">原文研读 · {source.title}</DialogTitle>
        <DialogDescription className="sr-only">
          选中原文自动查词和生成注解，保存喜欢的词句。阅读和查词均在本机完成。
        </DialogDescription>
        <header className="rd-head">
          <div className="rd-brand">
            <BookOpen size={19} />
            {labBack ? (
              <button className="rd-lab-back" onClick={labBack}>
                返回研习
              </button>
            ) : (
              <strong>原文研读</strong>
            )}
          </div>
          {sources.length > 1 ? (
            <label className="rd-picker">
              <select
                aria-label="选择阅读作品"
                value={id}
                onChange={(e) => switchTo({ id: e.target.value })}
              >
                {sources.map((s) => (
                  <option value={s.id} key={s.id}>
                    {s.title}
                  </option>
                ))}
              </select>
              <ChevronDown size={14} />
            </label>
          ) : (
            <strong className="rd-title">{source.title}</strong>
          )}
          <div className="rd-tools">
            <button
              title="查找原文"
              aria-label="查找原文"
              aria-pressed={searching}
              onClick={() => setSearching((v) => !v)}
            >
              <Search size={16} />
            </button>
            <button
              title={"正文字号 " + size + "，点击切换"}
              aria-label="切换正文字号"
              onClick={() => setSize(size === 18 ? 21 : size === 21 ? 16 : 18)}
            >
              <LetterText size={18} />
            </button>
            <button title="关闭阅读" aria-label="关闭阅读" onClick={close}>
              <X size={20} />
            </button>
          </div>
        </header>
        {warning && (
          <div role="alert" className="rd-warn rd-problem">
            {warning} 请关闭阅读后导出完整备份。
          </div>
        )}
        <div className="rd-body">
          <div className="rd-main">
            <div className="rd-bar">
              <button
                className="rd-switch rd-green"
                aria-label="标出筛选词"
                title="标出筛选词"
                aria-pressed={keywords}
                onClick={() => setKeywords(!keywords)}
              >
                <span>{keywords && <Check size={11} />}</span>筛选词
              </button>
              <label className="rd-picker rd-scope">
                <select
                  aria-label="标词范围"
                  value={mode}
                  onChange={(e) => {
                    setMode(e.target.value as typeof mode);
                    setKeywords(true);
                  }}
                >
                  <option value="cloud">
                    词云前 {Math.min(limit, filtered.length)}
                  </option>
                  <option value="table">
                    词频表{query.trim() ? "搜索结果" : "全部"}
                  </option>
                  <option value="saved">我的收藏</option>
                </select>
                <ChevronDown size={13} />
              </label>
              <button
                className="rd-switch rd-gold"
                title="标出值得细读的词句"
                aria-pressed={clues}
                onClick={() => setClues(!clues)}
              >
                <span>{clues && <Check size={11} />}</span>细读提示
              </button>
              <small>
                {keywords ? list.length.toLocaleString() + " 个筛选词 · " : ""}
                选中任意词句查看注解
              </small>
            </div>
            {searching && (
              <form
                className="rd-search"
                onSubmit={(e) => {
                  e.preventDefault();
                  search(find, 1);
                }}
              >
                <Search size={14} />
                <input
                  autoFocus
                  ref={searchField}
                  type="search"
                  placeholder="在本篇查找…"
                  aria-label="在本篇查找"
                  value={find}
                  maxLength={1000}
                  onChange={(e) => setFind(e.target.value)}
                />
                <button
                  type="button"
                  disabled={!find.trim()}
                  onClick={() => search(find, -1)}
                >
                  上一个
                </button>
                <button disabled={!find.trim()}>下一个</button>
                <button
                  type="button"
                  aria-label="关闭查找"
                  onClick={() => setSearching(false)}
                >
                  <X size={15} />
                </button>
              </form>
            )}
            <ReadingPage
              title={source.title}
              first={!page}
              base={base}
              size={size}
              focus={pane === "词句注解" && reveal ? focus : undefined}
              seek={seek}
              pieces={pieces}
              onChoose={(s) => jump(s)}
              onRead={read}
            />
            <div className="rd-bottom">
              {headings.length > 0 ? (
                <label className="rd-picker">
                  <select
                    aria-label="跳转章节"
                    value={heading}
                    onChange={(e) => {
                      const chapter = headings[Number(e.target.value)];
                      const at = chapter?.start ?? 0;
                      go(enclosing(pages, at));
                      setSeek(at);
                    }}
                  >
                    <option value={-1}>篇首</option>
                    {headings.slice(0, 5000).map((h, i) => (
                      <option value={i} key={h.start}>
                        {h.title}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={13} />
                </label>
              ) : (
                <span>
                  第 {Math.max(1, enclosing(index.paragraphs, base) + 1)} 段起
                </span>
              )}
              <div className="rd-pager">
                <button
                  aria-label="上一页原文"
                  disabled={page === 0}
                  onClick={() => go(page - 1)}
                >
                  <ChevronLeft size={17} />
                </button>
                <input
                  key={page}
                  className="rd-page-field"
                  aria-label="跳转页码"
                  type="number"
                  min={1}
                  max={pages.length}
                  defaultValue={page + 1}
                  onFocus={(e) => e.currentTarget.select()}
                  onBlur={(e) => {
                    const n = Number(e.target.value);
                    if (
                      n !== page + 1 &&
                      Number.isInteger(n) &&
                      n >= 1 &&
                      n <= pages.length
                    )
                      go(n - 1);
                    else e.target.value = String(page + 1);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") e.currentTarget.blur();
                  }}
                />
                {last !== page && "–" + (last + 1)} / {pages.length}
                <button
                  disabled={last === pages.length - 1}
                  aria-label="下一页原文"
                  onClick={() => go(last + 1)}
                >
                  <ChevronRight size={17} />
                </button>
              </div>
              {last < pages.length - 1 && extra < 2 ? (
                <button
                  className="rd-extend"
                  title="接上下一页，方便跨页划线"
                  onClick={() => setExtra((n) => n + 1)}
                >
                  接下页
                </button>
              ) : (
                <span className="rd-desk-only">本机研读</span>
              )}
            </div>
            <div className="rd-mobile-tabs">
              <button onClick={() => show("细读提示")}>
                <Lightbulb size={15} />
                细读提示
              </button>
              <button onClick={() => show("词句注解")}>词句注解</button>
              <button onClick={() => show("查辞书")}>查辞书</button>
              <button onClick={() => show("摘录本")}>
                <NotebookTabs size={15} />
                摘录本 {local.length}
              </button>
            </div>
          </div>
          <aside
            className={"rd-side" + (reveal ? " rd-visible" : "")}
            aria-label="研读笔记"
          >
            <div className="rd-tabs">
              {panels.map((name) => (
                <button
                  key={name}
                  aria-pressed={name === pane}
                  onClick={() => show(name)}
                >
                  {name}
                  {name === "摘录本" && local.length > 0 && (
                    <em>{local.length}</em>
                  )}
                </button>
              ))}
              <button
                aria-label="收起笔记"
                className="rd-dismiss"
                onClick={() => setReveal(false)}
              >
                <X size={17} />
              </button>
            </div>
            <div className="rd-info" ref={info}>
              {id.startsWith("demo-") && pane === "细读提示" && (
                <small className="rd-origin-demo">墨文示例原文 · AI 预写</small>
              )}
              {pane === "细读提示" && (
                <ReadingHints
                  picks={picks}
                  onJump={(h) => jump({ start: h.start, text: h.word })}
                  loading={!result}
                  retry={result && !result.complete ? retry : undefined}
                />
              )}
              {pane === "查辞书" && (
                <DictionarySearch
                  term={dictionaryWord}
                  result={standalone}
                  retry={retry}
                  onSearch={consult}
                  suggested={shown?.text}
                />
              )}

              {pane === "查辞书" &&
                dictionaryWord &&
                studyAction(dictionaryWord)}
              {pane === "词句注解" && (
                <ReadingComment
                  studyAction={shown ? studyAction(shown.text, true) : null}
                  key={
                    saved?.id ??
                    (focus ? focus.start + "-" + focus.text : "intro")
                  }
                  entry={shown}
                  hit={
                    hit && occurrences
                      ? { ...hit, count: occurrences.length }
                      : hit
                  }
                  saved={saved}
                  onCreate={save}
                  onRemove={remove}
                  onNote={(note) => patchSaved({ note, noteBy: "reader" })}
                  onInterpretation={(interpretation) =>
                    patchSaved({ interpretation })
                  }
                  model={model}
                  lookup={lookup}
                  retry={retry}
                  onConsult={consult}
                  onJump={other ? compareOccurrence : undefined}
                  onFavorite={() => transfer(false)}
                  onSend={() => transfer(true)}
                  favorite={study.saved.some((s) => s.word === shown?.text)}
                  loading={!result || !lookup}
                  stale={stale}
                  location={focus ? position(index, focus.start) : undefined}
                />
              )}
              {pane === "摘录本" && (
                <ExcerptList
                  items={study.excerpts}
                  sourceId={id}
                  onRead={read}
                />
              )}
            </div>
          </aside>
        </div>
      </DialogContent>
    </Dialog>
  );
}
