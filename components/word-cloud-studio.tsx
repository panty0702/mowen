import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  BookOpenText,
  Bookmark,
  Check,
  ChevronDown,
  ClipboardPaste,
  Cloud,
  Download,
  Files,
  LoaderCircle,
  NotebookPen,
  PencilLine,
  Trash2,
  Upload,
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
import {
  SourcePicker,
  SourceSelector,
  resolveSources,
  sourceKind,
} from "./word-sources";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "./ui/dialog";

type Props = {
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
type Analysis = {
  terms: Term[];
  total: number;
  quotes: Quotes;
  progress: number;
  error?: string;
};
const initial: Analysis = {
  terms: [],
  total: 0,
  quotes: new Map(),
  progress: 0,
};
const captions = {
  paste: ["粘贴文本", "保存到本机的拆书与风格库，并立即分析。"],
  choose: [
    "选择分析作品",
    "点击作品单独研读，也可以全部分析后在侧栏勾选多篇。",
  ],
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
  custom: string[],
  ignored: string[],
  epoch: number,
) {
  const request = useMemo(
    () => ({ sources, custom, ignored, epoch }),
    [sources, custom, ignored, epoch],
  );
  const [result, setResult] = useState<{
    request: typeof request;
    data: Analysis;
  }>();
  useEffect(() => {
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
  const groups = { demo: vocabularySamples, book, draft: draftBooks };
  const drafts = study.selected[0]?.startsWith("draft:")
    ? draftBooks
    : undefined;
  const sources = useMemo(
    () =>
      reader?.trial
        ? vocabularySamples
        : resolveSources(
            { demo: vocabularySamples, book, draft: drafts ?? [] },
            study.selected,
          ),
    [book, drafts, study.selected, reader?.trial],
  );
  const kind = sourceKind(sources[0].id);
  const characters = useMemo(
    () =>
      sources.reduce((total, s) => total + s.text.replace(/\s/g, "").length, 0),
    [sources],
  );
  const [epoch, setEpoch] = useState(0);
  const { terms, quotes, progress, error, total } = useAnalysis(
    sources,
    study.custom,
    study.ignored,
    epoch,
  );
  const [metric, setMetric] = useState<Metric>("score");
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
    () => terms.filter((t) => t.count >= minCount),
    [terms, minCount],
  );
  const filtered = useMemo(
    () =>
      words
        .filter((t) => category === "全部" || t.category === category)
        .sort((a, b) => b[metric] - a[metric]),
    [words, metric, category],
  );
  const selected = filtered.find((t) => t.word === pick) ?? filtered[0];
  const saved = useMemo(
    () => new Set(study.saved.map((s) => s.word)),
    [study.saved],
  );
  function reset() {
    setQuery("");
    setPick("");
    setCategory("全部");
    setMinCount(1);
  }
  function select(ids: string[]) {
    change({ selected: ids });
    reset();
    setPanel(null);
  }
  function showWord(word: string, open = false) {
    if (!filtered.some((t) => t.word === word)) reset();
    setPick(word);
    if (open || window.matchMedia("(max-width: 1090px)").matches)
      setPanel("details");
  }
  function store(newBooks: Book[]) {
    const ids: string[] = [];
    const fresh: Book[] = [];
    for (const book of newBooks) {
      const known =
        library.books.find((b) => b.text === book.text) ??
        fresh.find((b) => b.text === book.text);
      if (!known) fresh.push(book);
      const id = "book:" + (known ?? book).id;
      if (!ids.includes(id)) ids.push(id);
    }
    // Use the same byte limit as DesktopStore and JSON backup import. Never
    // swap an existing readable library for one that cannot be persisted.
    const merge = (l: CreativeLibrary) => ({
      ...l,
      books: [...fresh, ...l.books],
      wordStudy: { ...(l.wordStudy ?? emptyStudy), selected: ids },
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
    reset();
    setPanel(null);
    toast.success(
      "已选择 " +
        ids.length +
        " 篇作品" +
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
      onEdit={edit}
      onSend={send}
    />
  );
  return (
    <section
      className="wc-page"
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
          <SourceSelector
            sources={groups[kind]}
            chosen={sources}
            kind={kind}
            onSelect={select}
            onBrowse={() => setPanel("choose")}
            onUpload={upload}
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
      <div className="wc-content">
        <header className="wc-intro">
          <div>
            <h1>词云研习室</h1>
            <div className="wc-meta">
              <button
                title="选择要分析的作品"
                onClick={() => setPanel("choose")}
              >
                {sources.length} 篇作品
                <ChevronDown size={14} />
              </button>
              <i />
              {characters.toLocaleString()} 字符
              <i />
              {progress === 1
                ? total.toLocaleString() + " 个关键词"
                : error
                  ? "分析失败"
                  : "正在分析"}
              {kind === "demo" && <span>AI 预写示例</span>}
            </div>
          </div>
          <div className="wc-actions">
            <button
              className="wc-button wc-learn"
              onClick={() => onLab({ tab: "reverse" })}
            >
              <PencilLine />
              用词研习
            </button>
            <button
              className="wc-button wc-read-button"
              onClick={() => setReader({ id: sources[0].id })}
            >
              <BookOpenText />
              阅读原文
            </button>
            <button className="wc-button" onClick={() => setPanel("saved")}>
              <Bookmark />
              我的收藏{saved.size > 0 ? " " + saved.size : ""}
            </button>
            <button
              className="wc-button"
              onClick={() => {
                setTitle("");
                setDraft("");
                setPanel("paste");
              }}
            >
              <ClipboardPaste />
              粘贴文本
            </button>
            <button
              disabled={busy}
              className="wc-button wc-primary"
              onClick={upload}
              title="可多选或拖入 TXT、Markdown、DOCX、EPUB，每篇不超过 15 MB、300 万字符"
            >
              {busy ? <LoaderCircle className="animate-spin" /> : <Upload />}
              {busy ? "正在读取" : "上传作品"}
            </button>
          </div>
        </header>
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
        <div className="wc-panels">
          <CloudGraph
            list={filtered}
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
            onSettings={settings}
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
                    : "未提取到关键词，试试添加专有词或导入更长的文本"}
                </p>
                <button
                  className="wc-link"
                  onClick={terms.length ? reset : settings}
                >
                  {terms.length ? "清除筛选" : "分词设置"}
                </button>
              </div>
            ) : null}
          </CloudGraph>
          <div className="wc-inspector">{reading}</div>
        </div>
        <WordTable
          key={sources.map((s) => s.id).join(",")}
          filter={query}
          setFilter={setQuery}
          terms={words}
          quotes={quotes}
          total={minCount === 1 ? total : words.length}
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
          本机分析 · 可拖入 TXT、Markdown、DOCX 或 EPUB，单篇最多 15 MB、300
          万字符。上传和粘贴的原文可在「拆书与风格库」管理。
        </p>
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
          terms={terms}
          filtered={filtered}
          query={query}
          limit={limit}
          switchTo={(next) => {
            if (!sources.some((s) => s.id === next.id)) select([next.id]);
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
          {panel === "choose" && (
            <SourcePicker
              sources={groups}
              chosen={sources}
              kind={kind}
              onSelect={select}
              onUpload={upload}
            />
          )}
          {panel === "paste" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!draft.trim() || draft.length > 3000000) return;
                store([
                  {
                    title:
                      title.trim() || "粘贴文本 " + (library.books.length + 1),
                    text: draft.trim(),
                    id: crypto.randomUUID(),
                    source: "粘贴文本",
                    createdAt: new Date().toISOString(),
                    notes: [],
                  },
                ]);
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
                if (
                  custom !== study.custom.join("、") ||
                  ignored !== study.ignored.join("、")
                )
                  change({ custom: c, ignored: i });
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
                综合权重参考词频、篇数、词长和搭配紧密程度。分词和词性由本机自动判断，可能有误。自定义词和忽略词对所有作品生效。
              </p>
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
