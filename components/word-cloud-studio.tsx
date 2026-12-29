import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  BookOpenText,
  Bookmark,
  Check,
  ChevronDown,
  MoreHorizontal,
  SlidersHorizontal,
  Cloud,
  Download,
  Files,
  LoaderCircle,
  NotebookPen,
  PencilLine,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  emptyStudy,
  type CreativeLibrary,
  type WordStudy,
} from "@/lib/creative-library";
import type { Workspace } from "@/lib/workspace";
import type { Project } from "@/lib/project-model";
import type { SourceText, Term } from "@/lib/vocabulary";
import { vocabularySamples } from "@/lib/vocabulary-samples";
import { readCorpusFile, ACCEPT_CORPUS } from "@/lib/read-corpus";
import { exportRows } from "@/lib/word-export";
import { savedCredit, savedRows } from "@/lib/lab-export";
import { CloudGraph, type Metric, type Filter } from "./cloud-graph";
import { Highlight, WordStudyPanel, type SavedEntry } from "./word-study";
import { WordTable, type Quotes } from "./word-table";
import { ReadingDesk, type ReaderTarget } from "./reading-desk";
import type { LabTarget } from "@/lib/word-scenes";
import { BookShelves, ShelfNav, ShelfPath } from "./word-sources";
import {
  bookGroups,
  containingShelf,
  homePage,
  resolveSources,
  sourceKind,
  type Navigate,
  type StudyPage,
} from "@/lib/book-shelves";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "./ui/dialog";

type Props = {
  page: StudyPage;
  navigate: Navigate;
  onLab: (target: LabTarget) => void;
  labBack?: () => void;
  warning?: string;
  reader?: ReaderTarget;
  setReader: (target?: ReaderTarget) => void;
  sidebar: HTMLDivElement | null;
  library: CreativeLibrary;
  updateLibrary: (fn: (l: CreativeLibrary) => CreativeLibrary) => void;
  workspace: Workspace;
  activeNovel: string;
  addMaterial: (novelId: string, item: Project["materials"][number]) => void;
};
type Book = CreativeLibrary["books"][number];
const labels = {
  writing: "写作选词",
  frequency: "词频统计",
  names: "命名素材",
};
type Mode = keyof typeof labels;
const inactive: SourceText[] = [];
type Analysis = {
  writing: Term[];
  names: Term[];
  totals: Record<Mode, number>;
  warnings: string[];
  terms: Term[];

  quotes: Quotes;
  progress: number;
  error?: string;
};
const initial: Analysis = {
  terms: [],
  writing: [],
  names: [],
  totals: { writing: 0, frequency: 0, names: 0 },
  warnings: [],
  quotes: new Map(),
  progress: 0,
};
const captions = {
  paste: ["粘贴文本", "保存到本机书架。可直接分析，也可以稍后再选书。"],
  settings: [
    "分词与显示设置",
    "常见虚词已自动过滤。词语之间用空格、逗号或换行分隔。",
  ],
  saved: ["我的收藏", "收藏的词语、例句和练习会随墨文作品库一起备份。"],
  practice: ["写一句练习", "试着换个人物或情境，用这个词写出你自己的句子。"],
  send: ["存入素材库", "选择一本小说，保存后可在该书的「素材资料库」中找到。"],
  details: ["词语研读", "查看词语在原文中的用法。"],
};
type Panel = keyof typeof captions;

function useAnalysis(
  sources: SourceText[],
  study: WordStudy,
  characters: string[],
  epoch: number,
) {
  const { custom, ignored, asNames, asWriting } = study;
  const request = useMemo(
    () => ({ sources, custom, ignored, asNames, asWriting, characters, epoch }),
    [sources, custom, ignored, asNames, asWriting, characters, epoch],
  );
  const [result, setResult] = useState<{
    request: typeof request;
    data: Analysis;
  }>();
  useEffect(() => {
    if (!request.sources.length) return;
    let worker: Worker | undefined;
    function fail(message: string) {
      worker?.terminate();
      setResult({ request, data: { ...initial, error: message } });
    }
    try {
      worker = new Worker(new URL("../lib/study-worker.ts", import.meta.url), {
        type: "module",
      });
      worker.onmessage = ({ data }) => {
        if (data.error) return fail(data.error);
        if (data.terms) worker?.terminate();
        setResult({
          request,
          data: {
            ...initial,
            ...data,
            progress: data.terms ? 1 : Math.min(0.99, data.progress),
          },
        });
      };
      worker.onerror = () => fail("分词引擎加载失败，请重新打开墨文或重试。");
      worker.postMessage(request);
    } catch {
      fail("无法启动分词引擎，请重试。");
    }
    return () => worker?.terminate();
  }, [request]);
  return result?.request === request ? result.data : initial;
}

function parseWords(value: string) {
  return [...new Set(value.split(/[，、,；;\s]+/u).filter(Boolean))];
}

export function WordCloudStudio({
  page,
  navigate,
  onLab,
  labBack,
  warning,
  reader,
  setReader,
  sidebar,
  library,
  updateLibrary,
  workspace,
  activeNovel,
  addMaterial,
}: Props) {
  const { novels } = workspace;
  const study = library.wordStudy ?? emptyStudy;
  function change(patch: Partial<WordStudy>) {
    updateLibrary((l) => ({
      ...l,
      wordStudy: { ...(l.wordStudy ?? emptyStudy), ...patch },
    }));
  }
  const book = useMemo(
    () =>
      library.books.map((b) => ({
        id: "book:" + b.id,
        title: b.title,
        text: b.text,
      })),
    [library.books],
  );
  const draftBooks = useMemo(
    () =>
      novels
        .map((n) => ({
          id: "draft:" + n.id,
          title: n.title,
          text: n.chapters.map((c) => c.content).join("\n"),
        }))
        .filter((s) => s.text.trim()),
    [novels],
  );

  const groups = useMemo(
    () => ({ demo: vocabularySamples, book, draft: draftBooks }),
    [book, draftBooks],
  );
  const shelves = useMemo(() => bookGroups(groups, library), [groups, library]);
  const ids = page.ids ?? study.selected;
  const inferred = containingShelf(ids, library);
  const shelf =
    shelves.find((s) => s.id === page.shelf) ??
    shelves.find((s) => s.id === inferred) ??
    shelves[0];
  const last = useMemo(() => {
    const wanted = new Set(study.selected);
    return groups[sourceKind(study.selected[0] ?? "book:")].filter((s) =>
      wanted.has(s.id),
    );
  }, [groups, study.selected]);
  const chosen = useMemo(() => {
    const wanted = new Set(ids);
    return groups[sourceKind(ids[0] ?? "book:")].filter((s) =>
      wanted.has(s.id),
    );
  }, [groups, ids]);
  const analysis = page.step === "analysis" && chosen.length > 0;
  const screen = page.step === "analysis" && !analysis ? homePage : page;
  const sources = useMemo(() => {
    if (reader?.trial) return vocabularySamples;
    if (reader && (!analysis || !chosen.some((b) => b.id === reader.id)))
      return resolveSources(groups, [reader.id]);
    return chosen;
  }, [analysis, chosen, groups, reader]);
  const kind = sourceKind(sources[0]?.id ?? "book:");
  const characters = useMemo(
    () =>
      sources.reduce((total, s) => total + s.text.replace(/\s/g, "").length, 0),
    [sources],
  );
  const characterNames = useMemo(() => {
    if (kind !== "draft") return emptyStudy.asNames;
    const active = new Set(sources.map((s) => s.id));
    return novels
      .filter((n) => active.has("draft:" + n.id))
      .flatMap((n) => n.characters.map((c) => c.name.trim()).filter(Boolean));
  }, [kind, novels, sources]);
  const [epoch, setEpoch] = useState(0);
  const {
    terms: frequency,
    writing,
    names,
    quotes,
    progress,
    error,
    totals,
    warnings,
  } = useAnalysis(
    (analysis || reader) && sources.length ? sources : inactive,
    study,
    characterNames,
    epoch,
  );
  const [mode, setMode] = useState<Mode>("writing");
  const [facet, setFacet] = useState("");
  const [metric, setMetric] = useState<Metric>("score");
  const results = { writing, frequency, names };
  const terms = results[mode];
  const total = totals[mode];
  const allTerms = useMemo(
    () => [...frequency, ...writing, ...names],
    [frequency, writing, names],
  );
  const facets = useMemo(() => {
    const set = new Map<string, number>();
    for (const t of terms) {
      const group = t.selection?.group;
      if (group) set.set(group, (set.get(group) ?? 0) + 1);
    }
    return [...set].sort((a, b) => b[1] - a[1]);
  }, [terms]);
  const currentFacet =
    facet === "once" || facet === "rare" || facets.some(([v]) => v === facet)
      ? facet
      : "";
  const scroller = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = scroller.current;
    if (el) {
      el.scrollTop = 0;
      el.querySelector("h1")?.focus({ preventScroll: true });
    }
  }, [page.step, shelf.id]);
  const [category, setCategory] = useState<Filter>("全部");
  const [limit, setLimit] = useState(60);
  const [minCount, setMinCount] = useState(1);
  const [query, setQuery] = useState("");
  const [pick, setPick] = useState("");
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [entry, setEntry] = useState<SavedEntry | null>(null);
  const [draft, setDraft] = useState("");
  const [title, setTitle] = useState("");
  const [target, setTarget] = useState(activeNovel);
  const [custom, setCustom] = useState("");
  const [ignored, setIgnored] = useState("");
  const [problems, setProblems] = useState<string[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const words = useMemo(
    () =>
      terms.filter(
        (t) =>
          t.count >= minCount &&
          (!currentFacet ||
            (currentFacet === "once"
              ? t.count === 1
              : currentFacet === "rare"
                ? (t.selection?.zipf ?? Infinity) <= 3
                : t.selection?.group === currentFacet)),
      ),
    [terms, minCount, currentFacet],
  );
  const filtered = useMemo(() => {
    const needle = query.toLowerCase().trim();
    return words
      .filter(
        (t) =>
          (category === "全部" || t.category === category) &&
          t.word.toLowerCase().includes(needle),
      )
      .sort((a, b) => b[metric] - a[metric]);
  }, [words, metric, category, query]);
  const selected = filtered.find((t) => t.word === pick) ?? filtered[0];
  const saved = useMemo(
    () => new Set(study.saved.map((s) => s.word)),
    [study.saved],
  );
  function reset() {
    setFacet("");
    setQuery("");
    setPick("");
    setCategory("全部");
    setMinCount(1);
  }

  function changeMode(next: Mode) {
    setMode(next);
    setMetric(next === "writing" ? "score" : "count");
    reset();
  }
  function select(ids: string[], from?: string) {
    if (!ids.length) return;
    change({ selected: ids });
    changeMode("writing");
    setPanel(null);
    navigate({
      step: "analysis",
      shelf: from ?? containingShelf(ids, library),
      ids,
      filter: page.step === "shelf" ? page.filter : undefined,
    });
  }
  function paste() {
    setTitle("");
    setDraft("");
    setPanel("paste");
  }
  function classify(word: string, next: "writing" | "names" | "auto") {
    const restore = { asNames: study.asNames, asWriting: study.asWriting };
    const names = study.asNames.filter((w) => w !== word);
    const writing = study.asWriting.filter((w) => w !== word);
    if (next === "writing") writing.push(word);
    if (next === "names") names.push(word);
    change({ asNames: names, asWriting: writing });
    setPick("");
    setPanel(null);
    toast.success(
      "「" +
        word +
        "」" +
        (next === "names"
          ? "已归入命名素材"
          : next === "writing"
            ? "已归入写作选词"
            : "已恢复自动归类"),
      { action: { label: "撤销", onClick: () => change(restore) } },
    );
  }
  function openStudy() {
    onLab({ tab: "reverse" });
  }
  const tools = (
    <>
      <DropdownMenuItem onSelect={() => setPanel("saved")}>
        <Bookmark />
        我的收藏{saved.size > 0 ? " " + saved.size : ""}
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={openStudy}>
        <PencilLine />
        用词研习
      </DropdownMenuItem>
    </>
  );
  function showWord(word: string, open = false) {
    if (!filtered.some((t) => t.word === word)) reset();
    setPick(word);
    if (open || window.matchMedia("(max-width: 1090px)").matches)
      setPanel("details");
  }
  function store(newBooks: Book[], immediate = false) {
    const target =
      page.step === "shelf" && shelf.custom ? shelf.name : undefined;
    const ids: string[] = [];
    const fresh: Book[] = [];
    for (const book of newBooks) {
      const known =
        library.books.find((b) => b.text === book.text) ??
        fresh.find((b) => b.text === book.text);
      if (!known) fresh.push({ ...book, shelf: target });
      const id = "book:" + (known ?? book).id;
      if (!ids.includes(id)) ids.push(id);
    }
    // Use the same byte limit as DesktopStore and JSON backup import. Never
    // swap an existing readable library for one that cannot be persisted.
    const merge = (l: CreativeLibrary) => ({
      ...l,
      books: [...fresh, ...l.books],
      wordStudy: immediate
        ? { ...(l.wordStudy ?? emptyStudy), selected: ids }
        : l.wordStudy,
    });
    if (
      new Blob([JSON.stringify({ ...workspace, library: merge(library) })])
        .size > 150_000_000
    ) {
      toast.error(
        "本批作品会使墨文作品库超过 150 MB，未导入。请选择更少的作品。",
      );
      return;
    }
    updateLibrary(merge);
    const destination = containingShelf(ids, merge(library));
    navigate({
      step: immediate ? "analysis" : "shelf",
      shelf: destination,
      ids,
    });
    changeMode("writing");
    setPanel(null);
    toast.success(
      "已选择 " +
        ids.length +
        " 本书" +
        (fresh.length < newBooks.length ? "，相同正文已去重" : ""),
    );
  }
  async function load(files: File[]) {
    if (busy || !files.length) return;
    setBusy(true);
    const bookList: Book[] = [];
    const errors: string[] = [];
    try {
      for (const file of files) {
        try {
          const result = await readCorpusFile(file);
          bookList.push({
            ...result,
            id: crypto.randomUUID(),
            source: file.name,
            notes: [],
            createdAt: new Date().toISOString(),
          });
        } catch (e) {
          errors.push(file.name + " · " + (e as Error).message);
        }
      }
      if (bookList.length) store(bookList);
      setProblems(errors);
    } finally {
      setBusy(false);
    }
  }
  function toggle(entry: SavedEntry) {
    if (saved.has(entry.word)) {
      change({ saved: study.saved.filter((s) => s.word !== entry.word) });
      const old = study.saved.find((s) => s.word === entry.word)!;
      toast("已取消收藏", {
        action: {
          label: "撤销",
          onClick: () =>
            updateLibrary((l) => {
              const ws = l.wordStudy ?? emptyStudy;
              return ws.saved.some((s) => s.word === old.word)
                ? l
                : { ...l, wordStudy: { ...ws, saved: [old, ...ws.saved] } };
            }),
        },
      });
    } else {
      change({ saved: [entry, ...study.saved] });
      toast.success("已收藏「" + entry.word + "」和例句");
    }
  }
  function edit(item: SavedEntry) {
    setEntry(item);
    setDraft(item.note);
    setPanel("practice");
  }
  function send(item: SavedEntry) {
    setEntry(item);
    setTarget(activeNovel);
    setDraft(item.note || item.word);
    setPanel("send");
  }
  function settings() {
    setCustom(study.custom.join("、"));
    setIgnored(study.ignored.join("、"));
    setPanel("settings");
  }
  function ignore(word: string) {
    change({
      ignored: [...study.ignored, word],
      custom: study.custom.filter((w) => w !== word),
    });
    setPanel(null);
    setPick("");
    toast("已忽略「" + word + "」，可在分词设置中恢复", {
      action: {
        label: "撤销",
        onClick: () =>
          updateLibrary((l) => {
            const ws = l.wordStudy ?? emptyStudy;
            return {
              ...l,
              wordStudy: {
                ...ws,
                ignored: ws.ignored.filter((w) => w !== word),
                custom: study.custom.includes(word)
                  ? [...new Set([...ws.custom, word])]
                  : ws.custom,
              },
            };
          }),
      },
    });
  }
  const upload = () => {
    setPanel(null);
    input.current?.click();
  };
  const reading = (
    <WordStudyPanel
      key={selected?.word ?? ""}
      term={selected}
      sources={sources}
      terms={terms}
      saved={study.saved.find((s) => s.word === selected?.word)}
      onPick={(w) => showWord(w)}
      onSave={toggle}
      onStudy={(word, anchor) => {
        setPanel(null);
        onLab({
          tab: "reverse",
          word,
          query: word,
          anchor,
          trial: kind === "demo",
        });
      }}
      onIgnore={ignore}
      onRead={(id, start, word) => {
        setPanel(null);
        setReader({ id, span: { start, text: word } });
      }}
      onClassify={classify}
      assigned={
        selected
          ? study.asNames.includes(selected.word)
            ? "names"
            : study.asWriting.includes(selected.word)
              ? "writing"
              : undefined
          : undefined
      }
      mode={mode}
      onEdit={edit}
      onSend={send}
    />
  );
  return (
    <section
      className="wc-page"
      ref={scroller}
      aria-label="词云研习室"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) {
          e.preventDefault();
          setDragging(true);
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null))
          setDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        void load([...e.dataTransfer.files]);
      }}
    >
      {sidebar &&
        createPortal(
          <ShelfNav
            home={() => navigate(homePage)}
            page={screen}
            chosen={chosen}
            count={saved.size}
            study={openStudy}
            saved={() => setPanel("saved")}
          />,
          sidebar,
        )}
      <input
        type="file"
        hidden
        multiple
        ref={input}
        accept={ACCEPT_CORPUS}
        aria-label="选择作品文件"
        onChange={(e) => {
          void load([...(e.target.files || [])]);
          e.target.value = "";
        }}
      />
      {dragging && (
        <div className="wc-drop">
          <Files />
          松开以导入作品
          <small>TXT / MD / DOCX / EPUB · 单篇最多 15 MB、300 万字符</small>
        </div>
      )}
      <div
        className={"wc-content " + (analysis ? "wc-analysis" : "wc-library")}
      >
        {!!problems.length && (
          <div className="wc-warning" role="alert">
            <div>
              {problems.map((e, i) => (
                <p key={i}>{e}</p>
              ))}
            </div>
            <button onClick={() => setProblems([])}>关闭</button>
          </div>
        )}

        {!analysis ? (
          <BookShelves
            page={screen}
            navigate={navigate}
            library={library}
            updateLibrary={updateLibrary}
            shelves={shelves}
            shelf={shelf}
            upload={upload}
            busy={busy}
            paste={paste}
            read={(id) => setReader({ id })}
            analyze={select}
            last={last}
            tools={tools}
          />
        ) : (
          <>
            <ShelfPath
              shelf={shelf}
              analysis
              home={() => navigate(homePage)}
              back={() =>
                navigate({
                  step: "shelf",
                  shelf: shelf.id,
                  ids: chosen.map((s) => s.id),
                  filter: page.filter,
                })
              }
            />
            <header className="wc-intro wc-result-head">
              <div>
                <h1 tabIndex={-1} title={chosen.map((s) => s.title).join("、")}>
                  {chosen[0].title}
                  {chosen.length > 1 && " 等 " + chosen.length + " 本"}
                </h1>
                <div className="wc-meta">
                  {chosen.length} 本<i />
                  {characters.toLocaleString()} 字符
                  <i />
                  {progress === 1
                    ? total.toLocaleString() + " 个词"
                    : error
                      ? "分析失败"
                      : "正在分析"}
                  {kind === "demo" && <span>AI 预写示例</span>}
                </div>
              </div>
              <div className="wc-actions">
                <button
                  className="wc-button wc-primary"
                  onClick={() => setReader({ id: sources[0].id })}
                >
                  <BookOpenText />
                  阅读原文
                </button>
                <DropdownMenu>
                  <DropdownMenuTrigger
                    className="wc-button wc-icon-button"
                    title="更多分析操作"
                    aria-label="更多分析操作"
                  >
                    <MoreHorizontal />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onSelect={settings}>
                      <SlidersHorizontal />
                      分词与显示设置
                    </DropdownMenuItem>
                    {tools}
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </header>
            <div className="wc-modes">
              <div role="group" aria-label="词云类型">
                {(Object.keys(labels) as Mode[]).map((k) => (
                  <button
                    key={k}
                    aria-label={labels[k]}
                    aria-pressed={k === mode}
                    onClick={() => changeMode(k)}
                  >
                    {labels[k]}
                    <span>
                      {progress === 1 ? totals[k].toLocaleString() : ""}
                    </span>
                  </button>
                ))}
              </div>
              <label className="wc-select" title="同时筛选词云和词表">
                <select
                  value={currentFacet}
                  aria-label="用词筛选"
                  onChange={(e) => {
                    setFacet(e.target.value);
                    setPick("");
                    setQuery("");
                    setCategory("全部");
                    setMinCount(1);
                  }}
                >
                  <option value="">
                    {mode === "names" ? "全部命名" : "全部用词"}
                  </option>
                  <option value="once">只出现一次</option>
                  {mode === "writing" && (
                    <option value="rare">通用低频 · Zipf ≤ 3</option>
                  )}
                  {facets.map(([kind, count]) => (
                    <option key={kind} value={kind}>
                      {kind} · {count}
                    </option>
                  ))}
                </select>
                <ChevronDown />
              </label>
            </div>
            <p className="wc-mode-info">
              {mode === "writing"
                ? "结合通用词频和表达线索选词，只出现一次的词也能入选。"
                : mode === "names"
                  ? "人名、地名等由本机推测。选中词语，在「词语操作」中可以纠正。"
                  : "按书中出现次数排列，保留高频主题词及专名，已过滤常见虚词。"}
              {minCount > 1 && " 当前只看出现至少 " + minCount + " 次的词。"}
            </p>
            {warnings.length > 0 && (
              <div className="wc-warning" role="status">
                {warnings.join("。")}。
                <button onClick={() => setEpoch((n) => n + 1)}>重试</button>
              </div>
            )}

            <div className="wc-panels">
              <CloudGraph
                list={filtered}
                mode={mode}
                selected={selected?.word || ""}
                onPick={(w) => showWord(w)}
                metric={metric}
                onMetric={(m) => {
                  setMetric(m);
                  setPick("");
                }}
                category={category}
                onCategory={(c) => {
                  setCategory(c);
                  setPick("");
                }}
                limit={limit}
              >
                {error ? (
                  <div className="wc-empty">
                    <p>{error}</p>
                    <button
                      className="wc-link"
                      onClick={() => setEpoch((n) => n + 1)}
                    >
                      重试
                    </button>
                  </div>
                ) : progress < 1 ? (
                  <div className="wc-empty" role="status">
                    <LoaderCircle className="animate-spin" />
                    <p>正在本机提取关键词 {Math.round(progress * 100)}%</p>
                  </div>
                ) : !filtered.length ? (
                  <div className="wc-empty">
                    <Cloud />
                    <p>
                      {terms.length
                        ? "没有符合筛选条件的词语"
                        : mode === "writing"
                          ? "这次没有找到合适的写作用词"
                          : mode === "names"
                            ? "没有识别到命名素材"
                            : "未提取到词语，试试添加自定义词"}
                    </p>
                    <button
                      className="wc-link"
                      onClick={
                        terms.length
                          ? reset
                          : mode !== "frequency"
                            ? () => changeMode("frequency")
                            : settings
                      }
                    >
                      {terms.length
                        ? "清除筛选"
                        : mode !== "frequency"
                          ? "查看词频统计"
                          : "分词设置"}
                    </button>
                  </div>
                ) : null}
              </CloudGraph>
              <div className="wc-inspector">{reading}</div>
            </div>
            <WordTable
              mode={mode}
              key={
                mode + "-" + currentFacet + sources.map((s) => s.id).join(",")
              }
              filter={query}
              setFilter={setQuery}
              terms={words}
              quotes={quotes}
              total={minCount === 1 && !currentFacet ? total : words.length}
              category={category}
              onCategory={(c) => {
                setCategory(c);
                setPick("");
              }}
              onPick={(w) => showWord(w, true)}
              onBookmark={(t) => {
                const q = quotes.get(t.word);
                toggle({
                  word: t.word,
                  category: t.category,
                  title: q?.title || "",
                  example: q?.text || "",
                  sourceId: q?.sourceId,
                  start: q?.start,
                  origin:
                    kind === "demo"
                      ? "sample"
                      : kind === "book"
                        ? "reference"
                        : "manuscript",
                  note: "",
                });
              }}
              saved={saved}
              selected={selected?.word}
            />
            <p className="wc-page-end">
              本机分析 · 例句可回到所选书籍的原文核对。
            </p>
          </>
        )}
      </div>
      {reader && (
        <ReadingDesk
          warning={warning}
          key={
            reader.id +
            "#" +
            (reader.span?.start ?? "") +
            "#" +
            (reader.span?.text ?? "")
          }
          source={
            [...book, ...draftBooks, ...vocabularySamples].find(
              (s) => s.id === reader.id,
            ) ?? sources[0]
          }
          sources={
            sources.some((s) => s.id === reader.id)
              ? sources
              : groups[sourceKind(reader.id)]
          }
          onLab={onLab}
          labBack={labBack}
          span={reader.span}
          allSources={[...book, ...draftBooks, ...vocabularySamples]}
          initial={reader.entry}
          dictionary={reader.dictionary}
          study={study}
          change={change}
          terms={allTerms}
          filtered={filtered}
          query={query}
          limit={limit}
          switchTo={(next) => {
            setReader({
              ...next,
              trial: reader.trial && next.id.startsWith("demo-"),
            });
          }}
          onFavorite={toggle}
          onSend={send}
          close={() => setReader()}
        />
      )}
      <Dialog
        open={!!panel}
        onOpenChange={(v) => {
          if (!v) setPanel(null);
        }}
      >
        <DialogContent
          className={"wc-dialog" + (panel === "details" ? " wc-popover" : "")}
        >
          {panel && (
            <DialogHeader className={panel === "details" ? "sr-only" : ""}>
              <DialogTitle>{captions[panel][0]}</DialogTitle>
              <DialogDescription>{captions[panel][1]}</DialogDescription>
            </DialogHeader>
          )}
          {panel === "details" && reading}

          {panel === "paste" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!draft.trim() || draft.length > 3000000) return;
                store(
                  [
                    {
                      title:
                        title.trim() ||
                        "粘贴文本 " + (library.books.length + 1),
                      text: draft.trim(),
                      id: crypto.randomUUID(),
                      source: "粘贴文本",
                      createdAt: new Date().toISOString(),
                      notes: [],
                    },
                  ],
                  (e.nativeEvent as SubmitEvent).submitter?.getAttribute(
                    "value",
                  ) === "analyze",
                );
                setProblems([]);
              }}
            >
              <input
                aria-label="作品标题"
                placeholder="作品标题（选填）"
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
              <textarea
                aria-label="作品正文"
                placeholder="在这里粘贴正文…"
                rows={9}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
              />
              <div className="wc-end">
                <small>{draft.length.toLocaleString()} / 3,000,000 字符</small>
                <button
                  type="submit"
                  className="wc-button"
                  disabled={!draft.trim() || draft.length > 3000000}
                >
                  保存到书架
                </button>
                <button
                  type="submit"
                  value="analyze"
                  className="wc-button wc-primary"
                  disabled={!draft.trim() || draft.length > 3000000}
                >
                  生成词云
                </button>
              </div>
            </form>
          )}
          {panel === "settings" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const fields = new FormData(e.currentTarget);
                const c = parseWords(custom),
                  i = parseWords(ignored);
                if (c.length > 1000 || [...c, ...i].some((w) => w.length > 32))
                  return toast.error(
                    "请将专有词控制在 1000 个以内，每个词不超过 32 个字符",
                  );
                if (c.some((w) => i.includes(w)))
                  return toast.error("同一个词不能同时保留和忽略");
                setLimit(Number(fields.get("limit")));
                setMinCount(Number(fields.get("minimum")));
                setCategory("全部");
                const auto = new Set(fields.getAll("restore"));
                if (
                  auto.size ||
                  custom !== study.custom.join("、") ||
                  ignored !== study.ignored.join("、")
                )
                  change({
                    custom: c,
                    ignored: i,
                    asNames: study.asNames.filter((w) => !auto.has(w)),
                    asWriting: study.asWriting.filter((w) => !auto.has(w)),
                  });
                setPanel(null);
              }}
            >
              <div className="wc-form-pair">
                <label>
                  云图显示上限
                  <select defaultValue={limit} name="limit">
                    {[30, 60, 90, 120].map((n) => (
                      <option value={n} key={n}>
                        {n} 个词
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  最低词频
                  <input
                    name="minimum"
                    type="number"
                    defaultValue={minCount}
                    min={1}
                    max={3000000}
                  />
                </label>
              </div>
              <label>
                专有词 · 保留为完整短语
                <textarea
                  value={custom}
                  onChange={(e) => setCustom(e.target.value)}
                  rows={3}
                  placeholder="例如，功德考核司、飞升申请表"
                />
              </label>
              <label>
                忽略词 · 从统计中剔除
                <textarea
                  value={ignored}
                  onChange={(e) => setIgnored(e.target.value)}
                  rows={3}
                  placeholder="例如，常见人名、口头禅"
                />
              </label>
              <p className="wc-note">
                写作选词参考通用词频、用字与场景线索。词频统计按分词和连续搭配计数。分类可能有误。自定义词、忽略词和手动归类对所有书生效。
              </p>
              {(study.asWriting.length > 0 || study.asNames.length > 0) && (
                <details className="wc-corrections">
                  <summary>
                    手动归类 · {study.asWriting.length + study.asNames.length}
                  </summary>
                  <p>勾选想恢复自动归类的词，再点「应用设置」。</p>
                  {[...study.asWriting, ...study.asNames].map((w) => (
                    <label key={w} className="wc-button">
                      <input type="checkbox" name="restore" value={w} />
                      {w} · {study.asWriting.includes(w) ? "写作" : "命名"}
                    </label>
                  ))}
                </details>
              )}
              <div className="wc-end">
                <button className="wc-button wc-primary">应用设置</button>
              </div>
            </form>
          )}
          {panel === "saved" &&
            (saved.size ? (
              <>
                <div className="wc-saved-list">
                  {study.saved.map((s) => (
                    <article key={s.word}>
                      <div className="wc-readline">
                        <strong>{s.word}</strong>
                        <div className="wc-tools">
                          <button
                            title="编辑练习"
                            aria-label={"编辑练习" + s.word}
                            onClick={() => edit(s)}
                          >
                            <PencilLine />
                          </button>
                          <button
                            title="存入素材库"
                            aria-label={"存入素材库" + s.word}
                            onClick={() => send(s)}
                          >
                            <NotebookPen />
                          </button>
                          <button
                            title="取消收藏"
                            aria-label={"取消收藏" + s.word}
                            onClick={() => toggle(s)}
                          >
                            <Trash2 />
                          </button>
                        </div>
                      </div>
                      <p>
                        <Highlight text={s.example} word={s.word} />
                      </p>
                      <small>{savedCredit(s)}</small>
                      {s.word.length <= 256 && (
                        <button
                          className="wc-button"
                          onClick={() => {
                            setPanel(null);
                            onLab({ tab: "practice", word: s.word });
                          }}
                        >
                          查看出处与仿写
                        </button>
                      )}
                      {s.note && <p className="wc-practice">{s.note}</p>}
                    </article>
                  ))}
                </div>
                <div className="wc-end">
                  <button
                    className="wc-button"
                    onClick={() =>
                      exportRows(savedRows(study.saved), "墨文-我的收藏")
                    }
                  >
                    <Download />
                    导出收藏
                  </button>
                </div>
              </>
            ) : (
              <div className="wc-empty">
                <Bookmark />
                <p>点击词语旁的收藏图标，留住值得练习的用法。</p>
              </div>
            ))}
          {(panel === "practice" || panel === "send") && entry && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (panel === "practice") {
                  change({
                    saved: [
                      { ...entry, note: draft.trim() },
                      ...study.saved.filter((s) => s.word !== entry.word),
                    ],
                  });
                  toast.success("已保存到我的收藏");
                } else {
                  if (!draft.trim()) return;
                  addMaterial(target, {
                    id: crypto.randomUUID(),
                    category: "词汇练习",
                    title: entry.word,
                    content: draft.trim(),
                    source: "词云研习室 · " + savedCredit(entry),
                  });
                  toast.success(
                    "已存入《" +
                      novels.find((n) => n.id === target)?.title +
                      "》的素材资料库",
                  );
                }
                setPanel(null);
              }}
            >
              <div className="wc-prompt">
                <b>{entry.word}</b>
                <p>
                  <Highlight text={entry.example} word={entry.word} />
                </p>
                <small>{savedCredit(entry)}</small>
              </div>
              {panel === "send" && (
                <label>
                  目标小说
                  <select
                    value={target}
                    onChange={(e) => setTarget(e.target.value)}
                  >
                    {novels.map((n) => (
                      <option value={n.id} key={n.id}>
                        {n.title}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label>
                {panel === "send" ? "素材内容" : "我的练习"}
                <textarea
                  placeholder="写下自己的句子或用法笔记…"
                  rows={4}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  maxLength={6000}
                />
              </label>
              <div className="wc-end">
                <button
                  className="wc-button wc-primary"
                  disabled={panel === "send" && !draft.trim()}
                >
                  <Check />
                  {panel === "send" ? "确认存入" : "保存到收藏"}
                </button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
