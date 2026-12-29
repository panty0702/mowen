import { useEffect, useMemo, useRef, useState } from "react";
import {
  Bookmark,
  BookmarkCheck,
  Check,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Copy,
  Download,
  Feather,
  Layers3,
  Library,
  LoaderCircle,
  NotebookPen,
  PenLine,
  Quote,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "./ui/dialog";
import { emptyStudy, type WordStudy } from "@/lib/creative-library";
import type { Workspace } from "@/lib/workspace";
import {
  sourceOptions,
  initialScope,
  selectCorpus,
  editCard,
  learningStage,
  noteUsage,
} from "@/lib/lab-library";
import { useWordLab, useWordDetail } from "@/hooks/use-word-lab";
import {
  scenes,
  sceneByWord,
  simple,
  sceneLink,
  craftCategories,
  methodRoot,
  frequencyRoot,
  levelNames,
  type WordTab,
  type LabTarget,
  type LabScope,
  type LabEdit,
} from "@/lib/word-scenes";
import type { QuoteRef, Finding } from "@/lib/lab-corpus";
import { CompareCloud } from "./compare-cloud";
import { books } from "@/lib/reading-authority";
import { exportRows } from "@/lib/word-export";
import { labExport } from "@/lib/lab-export";
import {
  Evidence,
  isCraft,
  type ChangeStudy,
  type LabRow,
} from "./lab-evidence";
import {
  Practice,
  Recall,
  WordLabels,
  ReplacePanel,
  type Cloze,
} from "./lab-practice";

const tabs = [
  ["reverse", "反向词典", Search],
  ["gap", "用词对比", Layers3],
  ["scenes", "场景词库", Library],
  ["craft", "精彩搭配", Quote],
  ["practice", "仿写本", NotebookPen],
] as const;
const examples = [
  "想反驳却说不出话",
  "偷偷看一眼",
  "犹豫不前",
  "天庭上班",
  "雨后天空放晴",
];
const gapKinds = [
  "全部",
  "正文未用",
  "正文用得少",
  "多篇出现",
  "词表低频",
  "单字动作",
];
const linkProps = { target: "_blank", rel: "noopener noreferrer" };
const name = (r: LabRow) =>
  isCraft(r)
    ? [r.kind, r.quote?.sourceId, r.quote?.start, r.word].join(":")
    : r.word;
const choices = (study: WordStudy) =>
  Array.from(
    new Set([
      ...study.learning.map((c) => c.word),
      ...study.saved.map((c) => c.word),
    ]),
  ).filter((w) => w.trim() && w.length <= 256);
const fmt = (n: number) => n.toLocaleString("zh-CN");
type Props = {
  target: LabTarget;
  data: Workspace;
  change: ChangeStudy;
  close: () => void;
  go: (target: LabTarget, quote: QuoteRef) => void;
  edit?: LabEdit;
  adopt: (s: string) => void;
  warning?: string;
  openCloud: () => void;
};
function SourceForm({
  options,
  initial,
  onApply,
  onCancel,
  upload,
}: {
  options: ReturnType<typeof sourceOptions>;
  initial: LabScope;
  onApply: (s: LabScope) => void;
  onCancel: () => void;
  upload: () => void;
}) {
  const [scope, set] = useState(initial);
  const [demo, showDemo] = useState(
    !!scope.books[0]?.startsWith("demo-") || !options.books.length,
  );
  const shown = demo ? options.demos : options.books;
  const refs = scope.books.filter((s) => s !== scope.general);
  return (
    <div className="wl-scope">
      <div className="wl-row">
        <h3>设置对照范围</h3>
        <button className="wl-link" onClick={onCancel}>
          取消
        </button>
      </div>
      <label>参考作品</label>
      <div className="wl-actions">
        {!!options.books.length && (
          <button
            className="wl-chip"
            aria-pressed={!demo}
            onClick={() => {
              showDemo(false);
              set({ ...scope, books: options.books.map((b) => b.id) });
            }}
          >
            拆书与风格库
          </button>
        )}
        <button
          className="wl-chip"
          aria-pressed={demo}
          onClick={() => {
            showDemo(true);
            set({ ...scope, books: options.demos.map((b) => b.id) });
          }}
        >
          AI 预写示例
        </button>
        {!options.books.length && (
          <button className="wl-link" onClick={upload}>
            去词云导入参考书
          </button>
        )}
      </div>
      <div className="wl-book-checks">
        {shown.map((b) => (
          <label key={b.id}>
            <input
              type="checkbox"
              disabled={scope.general === b.id}
              checked={refs.includes(b.id)}
              onChange={(e) =>
                set({
                  ...scope,
                  books: e.target.checked
                    ? [...scope.books, b.id]
                    : scope.books.filter((id) => id !== b.id),
                })
              }
            />
            {b.title}
            {b.id === scope.general ? "（对照）" : ""}
          </label>
        ))}
      </div>
      <label>
        通用词频或单独的对照书
        <select
          value={scope.general}
          onChange={(e) => set({ ...scope, general: e.target.value })}
        >
          <option value="">结巴通用词表 · 权重</option>
          {options.books.map((s) => (
            <option key={s.id} value={s.id}>
              对照《{s.title}》
            </option>
          ))}
        </select>
      </label>
      <small>
        对照书单独计数，不再计入参考作品。正文只统计章节内容，完整未改的内置样书不参与。
      </small>
      <label>
        我的作品
        <select
          value={scope.novel}
          onChange={(e) => set({ ...scope, novel: e.target.value })}
        >
          <option value="">所有有正文的作品（{options.drafts.length}）</option>
          {options.drafts.map((s) => (
            <option key={s.id} value={s.id}>
              {s.title}
            </option>
          ))}
        </select>
      </label>
      <div className="wl-actions">
        <button
          className="wl-btn wl-primary"
          disabled={!refs.length}
          onClick={() => onApply({ ...scope, books: refs })}
        >
          <Check size={14} />
          应用范围
        </button>
        {!refs.length && <small>还需要至少一篇参考作品。</small>}
      </div>
    </div>
  );
}

export function WordLab({
  target,
  data,
  change,
  close,
  go,
  edit,
  adopt,
  warning,
  openCloud,
}: Props) {
  const study = data.library?.wordStudy ?? emptyStudy;
  const booksIn = data.library?.books;
  const options = useMemo(
    () => sourceOptions(data.novels, booksIn),
    [data.novels, booksIn],
  );
  const [scope, setScope] = useState(
    () => target.scope ?? initialScope(options, study.selected, target.trial),
  );
  const [setting, showSettings] = useState(false);
  const [tab, setTab] = useState<WordTab>(target.tab);
  const [input, setInput] = useState(target.query ?? examples[0]);
  const [filter, setFilter] = useState(target.filter ?? "");
  const [kind, setKind] = useState(target.kind ?? "");
  const [active, choose] = useState(target.word ?? "");
  const [explicit, pin] = useState(target.word ?? "");
  const [detailOpen, reveal] = useState(Boolean(target.word));
  const [limit, setLimit] = useState(48);
  const [showCloud, setShowCloud] = useState(false);
  const [quiz, start] = useState<Cloze>();
  const [writeBack, preview] = useState("");
  const [confirm, setConfirm] = useState(false);
  const left = useRef<HTMLDivElement>(null),
    right = useRef<HTMLDivElement>(null);
  const prefs = useMemo(
    () => ({ ...emptyStudy, custom: study.custom, ignored: study.ignored }),
    [study.custom, study.ignored],
  );
  const corpus = useMemo(
    () => ({ ...selectCorpus(options, scope, prefs), anchor: target.anchor }),
    [options, scope, prefs, target.anchor],
  );
  const words = useMemo(() => choices(study), [study]);
  const lab = useWordLab(corpus, tab === "reverse" ? input.trim() : "", words);
  const { summary: s, found, used, tracked } = lab;
  const cards = useMemo(
    () => new Map(study.learning.map((c) => [c.word, c])),
    [study.learning],
  );
  const savedMap = useMemo(
    () => new Map(study.saved.map((s) => [s.word, s])),
    [study.saved],
  );
  const myGroups = useMemo(
    () => [...new Set(study.learning.flatMap((c) => c.labels))],
    [study.learning],
  );
  const sample = corpus.refs[0]?.id.startsWith("demo-");
  const range =
    (sample ? "AI 预写示例" : "参考作品") +
    "《" +
    corpus.refs.map((b) => b.title).join("》《") +
    "》 · " +
    (scope.novel ? (corpus.drafts[0]?.title ?? "无正文") : "我的全部正文") +
    " · " +
    (corpus.general?.title ?? "结巴词表");
  const matches = useMemo(() => {
    let rows: LabRow[] = [];
    if (!s) return rows;
    const own = (w: string): LabRow => ({
      word: w,
      score: 0,
      ...tracked.get(w),
      reason: cards.get(w)?.labels.join(" · ") || "本机记录",
    });
    switch (tab) {
      case "reverse":
        rows = found?.results ?? [];
        if (explicit && !rows.some((t) => t.word === explicit))
          rows = [
            { word: explicit, reason: "当前选词 · 查证原文", score: 0 },
            ...rows,
          ];
        break;
      case "scenes":
        rows = kind.startsWith("我的 · ")
          ? study.learning
              .filter((c) => c.labels.includes(kind.slice(5)))
              .map((c) => own(c.word))
          : s.scene.filter(
              (t) => !kind || sceneByWord.get(simple(t.word))?.scene === kind,
            );
        break;
      case "craft":
        rows = s.craft.filter((t) => !kind || kind === t.kind);
        break;
      case "gap":
        rows = s.gap.filter(
          (r) =>
            !kind ||
            kind === "全部" ||
            (kind === "正文未用" && s.draftSize > 0 && !r.count.drafts) ||
            (kind === "正文用得少" &&
              s.draftSize > 0 &&
              r.count.refs * s.draftSize > r.count.drafts * s.refSize) ||
            (kind === "多篇出现" && r.count.docs >= 2) ||
            (kind === "词表低频" &&
              !!r.count.freq &&
              r.count.freq.weight <= 80) ||
            (kind === "单字动作" && r.word.length === 1),
        );
        break;
      case "practice":
        rows = words
          .filter(
            (w) =>
              !kind ||
              levelNames[learningStage(cards.get(w), used.get(w) ?? 0)] ===
                kind,
          )
          .map(own);
        break;
    }
    if (s.anchor && tab !== "craft") {
      const quote = s.anchor;
      rows = rows.map((r) =>
        simple(r.word) === simple(quote.text) ? { ...r, quote } : r,
      );
    }
    const key = simple(filter.trim());
    return tab === "reverse" || !key
      ? rows
      : rows.filter(
          (r) =>
            simple(r.word).includes(key) ||
            simple(r.reason).includes(key) ||
            ("quote" in r && r.quote && simple(r.quote.context).includes(key)),
        );
  }, [
    s,
    tab,
    found,
    explicit,
    kind,
    filter,
    words,
    cards,
    used,
    tracked,
    study.learning,
  ]);
  const selected =
    matches.find((r) => name(r) === active) ??
    matches.find((r) => r.word === active) ??
    matches[0];
  const word = selected?.word ?? "";
  const detail = useWordDetail(lab, word);
  const saved = savedMap.get(word),
    card = cards.get(word);
  const stage =
    levelNames[
      learningStage(
        card,
        detail?.info.finding.count.drafts ?? used.get(word) ?? 0,
      )
    ];
  const evidence =
    selected && "quote" in selected ? selected.quote : detail?.info.refs[0];
  const identity = selected ? name(selected) : "";
  const scene = sceneByWord.get(simple(word));
  const rowCount = matches.length;
  const headings =
    tab === "scenes"
      ? [...scenes, ...myGroups.map((g) => "我的 · " + g)]
      : tab === "craft"
        ? craftCategories
        : tab === "practice"
          ? levelNames
          : gapKinds.slice(1);
  const caption =
    tab === "reverse"
      ? "描述你想写的动作、情绪或画面"
      : tab === "gap"
        ? "优先看参考书常用、你少用的词"
        : tab === "scenes"
          ? "按描写场景选词"
          : tab === "craft"
            ? "从原句中看写法"
            : "从遇见一个词，到用进正文";
  useEffect(() => {
    if (!scope.novel && used.size) {
      const pending = [...used].filter(
        ([w, n]) => n > 0 && !cards.get(w)?.firstUse,
      );
      if (!pending.length) return;
      const time = new Date().toISOString();
      change((study) =>
        noteUsage(
          study,
          pending.map(([w]) => w),
          time,
        ),
      );
    }
  }, [used, cards, scope.novel, change]);
  useEffect(() => {
    if (right.current) right.current.scrollTop = 0;
  }, [identity, tab]);
  function reset() {
    start(undefined);
    setConfirm(false);
    preview("");
    setLimit(48);
    reveal(false);
    choose("");
    pin("");
    if (left.current) left.current.scrollTop = 0;
  }
  function switchTab(next: WordTab) {
    reset();
    setTab(next);
    setFilter("");
    setKind("");
    showSettings(false);
  }
  function search(q: string) {
    switchTab("reverse");
    setInput(q);
    pin(q);
    choose(q);
    reveal(true);
  }
  function select(row: LabRow) {
    choose(name(row));
    reveal(true);
    setConfirm(false);
    preview("");
  }
  function jump(q: QuoteRef) {
    go(
      {
        tab,
        query: input,
        word: identity,
        scope,
        kind,
        filter,
        anchor: target.anchor,
      },
      q,
    );
  }
  function changeQuery(value: string) {
    reset();
    setInput(value);
  }
  function material() {
    const hit =
      selected?.source ??
      detail?.lookup.entries.find((e) => !e.contained)?.source;
    const q = evidence ?? detail?.info.drafts[0];
    const entry: WordStudy["saved"][number] = {
      word,
      category:
        scene?.scene ?? (isCraft(selected) ? selected.kind : "用词研习"),
      title:
        q?.title ??
        (scene
          ? "AI 预写例句 · 墨文第 " + scene.line + " 行"
          : hit
            ? books[hit.book].title +
              " · " +
              hit.version +
              " 第 " +
              hit.row +
              " 行"
            : "我的查词"),
      example: q?.context ?? scene?.example ?? "",
      origin: q?.origin ?? (scene ? "ai" : hit ? "dictionary" : "reader"),
      sourceId: q?.sourceId,
      start: q?.start,
      actual: q?.text,
      location: q?.location,
      dictionary: hit,
      sceneLine: scene?.line,
      note: "",
    };
    return entry;
  }
  function addToPractice() {
    if (!word || word.length > 256) return;
    const record = material();
    const when = detail?.info.finding.count.drafts
      ? new Date().toISOString()
      : undefined;
    change((ws) =>
      editCard(ws, word, (c) => ({
        ...c,
        material: c.material ?? record,
        firstUse: c.firstUse ?? when,
      })),
    );
    switchTab("practice");
    choose(word);
    reveal(true);
  }
  function favorite() {
    if (saved) {
      change((ws) => ({
        ...ws,
        saved: ws.saved.filter((x) => x.word !== word),
      }));
      toast("已取消收藏，已有的仿写记录独立保留。");
      return;
    }
    const entry = material();
    change((ws) => ({ ...ws, saved: [entry, ...ws.saved] }));
    toast.success("已加入词云收藏和仿写本");
  }
  const ifPractice = tab === "practice";
  const changeCard = (fn: Parameters<typeof editCard>[2]) =>
    change((ws) =>
      editCard(ws, word, (c) =>
        fn({ ...c, material: c.material ?? saved ?? material() }),
      ),
    );
  const searchBusy = tab === "reverse" && !!input.trim() && !found;
  const noScope = !!s && !s.draftSize;
  const inactive = tab === "reverse" && !input.trim();
  const note =
    tab === "reverse"
      ? inactive
        ? "试试描述人物在做什么，或选择上方例子。"
        : "没找到有依据的词。可以简写成“犹豫”“说不出话”等线索。"
      : ifPractice && !words.length
        ? "从词云收藏一个词，或在任一结果里点「练一句」。"
        : tab === "gap" && noScope && kind.startsWith("正文")
          ? "暂时没有自己的正文可对比。"
          : "当前范围下没有匹配项。试试切换分组、改选参考书或清空筛选。";
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) close();
      }}
    >
      <DialogContent
        className="wl-frame"
        showCloseButton={false}
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          (e.currentTarget as HTMLElement)?.focus();
        }}
        onEscapeKeyDown={(e) => {
          if (quiz) {
            e.preventDefault();
            start(undefined);
          } else if (setting) {
            e.preventDefault();
            showSettings(false);
          } else if (detailOpen && matchMedia("(max-width:760px)").matches) {
            e.preventDefault();
            reveal(false);
          }
        }}
      >
        <header className="wl-header">
          <DialogTitle>
            <Feather size={19} />
            用词研习
          </DialogTitle>
          <DialogDescription className="sr-only">
            从参考作品和四部辞书找词，比较用法，分场景积累，记录仿写。
          </DialogDescription>
          <div className="wl-actions">
            <button
              className="wl-scope-btn"
              title={range}
              aria-label="设置对照范围"
              aria-expanded={setting}
              onClick={() => {
                showSettings(!setting);
                start(undefined);
              }}
            >
              <SlidersHorizontal size={15} />
              <span>
                {sample ? "AI 示例" : "参考书"} {corpus.refs.length} · 正文{" "}
                {corpus.drafts.length}
              </span>
              <span className="wl-small-only">范围</span>
            </button>
            <button
              className="wl-icon"
              onClick={close}
              aria-label="关闭用词研习"
            >
              <X size={20} />
            </button>
          </div>
        </header>
        <div className="wl-tabs" role="group" aria-label="研习方式">
          {tabs.map(([id, text, Icon]) => (
            <button
              key={id}
              aria-pressed={tab === id}
              onClick={() => switchTab(id)}
            >
              <Icon size={16} />
              {text}
            </button>
          ))}
        </div>
        {warning && (
          <div className="wl-alert" role="alert">
            {warning}
          </div>
        )}
        {lab.error && (
          <div className="wl-alert" role="alert">
            分析暂时不可用。{lab.error}{" "}
            <button className="wl-link" onClick={lab.retry}>
              重试
            </button>
          </div>
        )}
        {setting ? (
          <SourceForm
            initial={scope}
            options={options}
            onApply={(v) => {
              setScope(v);
              showSettings(false);
              reset();
              setKind("");
              setFilter("");
            }}
            onCancel={() => showSettings(false)}
            upload={openCloud}
          />
        ) : quiz ? (
          <Recall item={quiz} close={() => start(undefined)} />
        ) : (
          <div className={"wl-body" + (detailOpen ? " wl-expanded" : "")}>
            <aside aria-label="选词列表" className="wl-left">
              <div className="wl-filter">
                <h3>{caption}</h3>
                <div className="wl-search">
                  <Search size={16} />
                  <input
                    aria-label={
                      tab === "reverse" ? "反向查词描述" : "筛选研习结果"
                    }
                    maxLength={120}
                    placeholder={
                      tab === "reverse"
                        ? "试着输入“想反驳又说不出话”"
                        : "筛选词语、原句或线索"
                    }
                    value={tab === "reverse" ? input : filter}
                    onChange={(e) => {
                      if (tab === "reverse") changeQuery(e.target.value);
                      else {
                        setFilter(e.target.value);
                        reset();
                      }
                    }}
                    onKeyDown={(e) => {
                      if (
                        e.key === "Enter" &&
                        !e.nativeEvent.isComposing &&
                        !searchBusy &&
                        selected
                      )
                        select(selected);
                    }}
                  />
                  {(tab === "reverse" ? input : filter) && (
                    <button
                      aria-label="清空检索"
                      onClick={() => {
                        if (tab === "reverse") changeQuery("");
                        else {
                          setFilter("");
                          reset();
                        }
                      }}
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>
                {tab === "reverse" ? (
                  <div className="wl-chips" aria-label="AI 预写检索示例">
                    <small>AI 示例</small>
                    {examples
                      .filter((t) => t !== input)
                      .slice(0, 3)
                      .map((t) => (
                        <button
                          key={t}
                          className="wl-chip"
                          onClick={() => changeQuery(t)}
                        >
                          {t}
                        </button>
                      ))}
                  </div>
                ) : (
                  <div className="wl-kind">
                    <select
                      aria-label="选择分组"
                      value={kind}
                      onChange={(e) => {
                        setKind(e.target.value);
                        reset();
                      }}
                    >
                      <option value="">
                        全部
                        {tab === "scenes"
                          ? "内置场景"
                          : tab === "craft"
                            ? "写法"
                            : ifPractice
                              ? "进度"
                              : "候选"}
                      </option>
                      {headings.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                    {tab === "scenes" && <small>AI 预写分类</small>}
                    {tab === "craft" && <small>本机规则 · 待判断</small>}
                    {tab === "gap" && (
                      <button
                        className="wl-chip"
                        aria-pressed={showCloud}
                        onClick={() => {
                          setShowCloud(!showCloud);
                          if (left.current) left.current.scrollTop = 0;
                        }}
                      >
                        <Cloud size={14} />
                        {showCloud ? "收起对比词云" : "展开对比词云"}
                      </button>
                    )}
                    {ifPractice && (
                      <small>
                        正文用过 {words.filter((w) => !!used.get(w)).length} /{" "}
                        {words.length}
                      </small>
                    )}
                  </div>
                )}
                <div className="wl-row wl-tally">
                  <small aria-live="polite">
                    {!s
                      ? "本机整理中" +
                        (lab.progress ? " " + lab.progress + "%" : "")
                      : searchBusy
                        ? "查找中…"
                        : tab === "reverse" && found && !found.complete
                          ? "已找到 " + rowCount + " 项 · 正在查原表…"
                          : rowCount +
                            " 项" +
                            (sample
                              ? " · AI 预写示例库"
                              : " · 参考书 " + corpus.refs.length + " 篇")}
                  </small>
                  <button
                    className="wl-link"
                    disabled={
                      !s ||
                      !rowCount ||
                      (tab === "reverse" && !found?.complete) ||
                      ((ifPractice || kind.startsWith("我的 · ")) &&
                        !lab.trackingReady)
                    }
                    onClick={() => {
                      if (s)
                        exportRows(
                          labExport(matches, study, used, s, tab, input, range),
                          "墨文-" + tabs.find((t) => t[0] === tab)?.[1],
                        );
                    }}
                  >
                    <Download size={13} />
                    导出 CSV
                  </button>
                </div>
                {tab === "gap" && s && !s.draftSize && (
                  <small>没有可比正文，暂按参考作品与通用对照排序。</small>
                )}
              </div>
              <div className="wl-results" ref={left}>
                {showCloud && tab === "gap" && s && !!matches.length && (
                  <CompareCloud
                    rows={matches as Finding[]}
                    selected={word}
                    pick={select}
                    hasDraft={!!s.draftSize}
                    sample={!!sample}
                  />
                )}
                {s?.warnings.length ? (
                  <div role="alert" className="wl-alert">
                    {s.warnings.join(" · ")}{" "}
                    <button onClick={lab.retry}>重试</button>
                  </div>
                ) : null}
                {!s || (searchBusy && !rowCount) ? (
                  <div className="wl-empty" role="status">
                    <LoaderCircle className="animate-spin" size={19} />
                    正在本机整理语料
                  </div>
                ) : (
                  matches.slice(0, limit).map((row) => {
                    const n = "count" in row ? row.count : undefined;
                    const badge = ifPractice
                      ? levelNames[
                          learningStage(
                            cards.get(row.word),
                            used.get(row.word) ?? 0,
                          )
                        ]
                      : isCraft(row)
                        ? row.kind
                        : tab === "gap" && n
                          ? "参 " +
                            n.refs +
                            " · 稿 " +
                            (s.draftSize ? n.drafts : "—")
                          : tab === "scenes"
                            ? (sceneByWord.get(simple(row.word))?.scene ??
                              "自建场景")
                            : row.source
                              ? books[row.source.book].title
                                  .replace("重編國語辭典修訂本", "重編")
                                  .replace("國語辭典簡編本", "簡編")
                              : "我的选词";
                    const picked = name(row) === identity;
                    return (
                      <button
                        key={name(row)}
                        data-word={row.word}
                        className="wl-item"
                        aria-pressed={picked}
                        onClick={() => select(row)}
                      >
                        <div>
                          <strong>{row.word}</strong>
                          <span>{badge}</span>
                        </div>
                        <small>
                          {row.ai && tab === "reverse"
                            ? "AI 线索 · "
                            : row.ai && tab === "scenes"
                              ? "AI 预写 · "
                              : ""}
                          {row.reason}
                          {ifPractice && cards.get(row.word)?.exercises.length
                            ? " · 仿写 " +
                              cards.get(row.word)?.exercises.length +
                              " 句"
                            : ""}
                        </small>
                        {isCraft(row) && row.quote && (
                          <div className="wl-clip">{row.quote.context}</div>
                        )}
                      </button>
                    );
                  })
                )}
                {!!s && !searchBusy && !rowCount && (
                  <div className="wl-empty">
                    <p>{note}</p>
                    <button
                      className="wl-link"
                      onClick={() =>
                        ifPractice
                          ? switchTab("scenes")
                          : tab === "reverse"
                            ? changeQuery(examples[0])
                            : showSettings(true)
                      }
                    >
                      {ifPractice
                        ? "浏览场景词库"
                        : tab === "reverse"
                          ? "试用示例"
                          : "设置对照范围"}
                    </button>
                  </div>
                )}
                {rowCount > limit && (
                  <button
                    className="wl-more"
                    onClick={() => setLimit((l) => l + 50)}
                  >
                    再看 {Math.min(50, rowCount - limit)} 项
                  </button>
                )}
              </div>
              <details className="wl-how">
                <summary>词语、例句和排序从哪里来？</summary>
                <div>
                  <p>{range}</p>
                  <p>
                    参考 {fmt(s?.refSize ?? 0)} 字符，正文{" "}
                    {fmt(s?.draftSize ?? 0)}{" "}
                    字符。简繁对应字按字面计数，含词内和同形用法，未判定具体义项。每万字以非空白字符数计算。
                  </p>
                  <p>
                    优先推荐参考书覆盖广、正文少用、对照中少见的词。过滤已知角色名、疑似专名和忽略词。通用权重缺失时不加稀有分。对比保留前
                    800 项，搭配每类最多 120 项，反查最多 60 项。
                  </p>
                  <p>
                    反向词典先匹配 AI
                    预写场景，再查四部辞书的释义与近义栏。局部命中不保证同义。原文位置按当前文本定位，AI
                    例句由墨文预写，不会填入辞书。
                  </p>
                  <p>
                    <a href={frequencyRoot} {...linkProps}>
                      结巴原词表
                    </a>{" "}
                    ·{" "}
                    <a href={methodRoot + "lib/lab-corpus.ts"} {...linkProps}>
                      对比算法
                    </a>{" "}
                    ·{" "}
                    <a href={methodRoot + "lib/word-reverse.ts"} {...linkProps}>
                      反查规则
                    </a>{" "}
                    ·{" "}
                    <a
                      href={methodRoot + "vendor/moe/NOTICE.md"}
                      {...linkProps}
                    >
                      辞书版本与授权
                    </a>
                  </p>
                </div>
              </details>
            </aside>
            <section aria-label="用词详情" className="wl-right" ref={right}>
              <button className="wl-mobile-back" onClick={() => reveal(false)}>
                <ChevronLeft size={15} />
                选词列表
              </button>
              {!selected ? (
                <div className="wl-empty">
                  <Feather size={26} />
                  {searchBusy || !s
                    ? "正在找有据可查的词…"
                    : "选择左侧结果，查看用法和出处"}
                </div>
              ) : (
                <>
                  <div className="wl-top">
                    <div className="wl-row">
                      <h3>{word}</h3>
                      <div className="wl-actions">
                        <button
                          className="wl-icon"
                          title="复制词语"
                          aria-label="复制当前词语"
                          onClick={() =>
                            navigator.clipboard.writeText(word).then(
                              () => toast.success("已复制词语"),
                              () =>
                                toast.error("复制失败，请选中词语手动复制。"),
                            )
                          }
                        >
                          <Copy size={16} />
                        </button>
                        <button
                          className="wl-btn"
                          onClick={favorite}
                          disabled={!detail}
                          aria-pressed={!!saved}
                        >
                          {saved ? (
                            <BookmarkCheck size={16} />
                          ) : (
                            <Bookmark size={16} />
                          )}
                          {saved ? "已收藏" : "收藏"}
                        </button>
                        {!ifPractice && (
                          <button
                            className="wl-btn wl-primary"
                            disabled={!detail}
                            onClick={addToPractice}
                          >
                            <PenLine size={15} />
                            练一句
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="wl-context">
                      {scene && (
                        <a
                          className="wl-ai"
                          href={sceneLink(word)}
                          {...linkProps}
                        >
                          AI 预写场景 · {scene.scene}
                        </a>
                      )}
                      {tab !== "practice" && (card || saved) && (
                        <span>{stage}</span>
                      )}
                      {tab === "reverse" && (
                        <span>
                          {selected.ai ? "AI 预写线索 · " : "本机检索 · "}
                          {selected.reason}
                        </span>
                      )}
                      {tab === "gap" && <span>{selected.reason}</span>}
                      {tab === "craft" && isCraft(selected) && (
                        <span>本机筛选 · {selected.kind}</span>
                      )}
                    </div>
                    <div className="wl-actions wl-quick">
                      {tab !== "reverse" && (
                        <button
                          className="wl-link"
                          onClick={() => search(word)}
                        >
                          <Search size={13} />
                          反查近义
                        </button>
                      )}
                      <WordLabels
                        card={card}
                        update={changeCard}
                        study={study}
                      />
                      {word.length <= 32 &&
                        /^[\p{Script=Han}]+$/u.test(word) &&
                        !study.ignored.includes(word) && (
                          <button
                            className="wl-link"
                            aria-pressed={study.custom.includes(word)}
                            onClick={() => {
                              change((ws) => ({
                                ...ws,
                                custom: ws.custom.includes(word)
                                  ? ws.custom.filter((w) => w !== word)
                                  : [...ws.custom, word],
                              }));
                              toast.success(
                                study.custom.includes(word)
                                  ? "已移出专有词"
                                  : "已加入词云专有词，仅在原文出现时计数",
                              );
                            }}
                          >
                            <Cloud size={14} />
                            {study.custom.includes(word)
                              ? "移出专有词"
                              : "加入词云专有词"}
                          </button>
                        )}
                      {edit && (
                        <ReplacePanel
                          key={word + "-" + writeBack}
                          word={writeBack || word}
                          sentence={!!writeBack}
                          onDismiss={() => preview("")}
                          edit={edit}
                          adopt={adopt}
                        />
                      )}
                    </div>
                  </div>
                  {detail && s ? (
                    <div key={identity + "-" + tab} className="wl-text">
                      {ifPractice && (
                        <Practice
                          change={change}
                          study={study}
                          word={word}
                          quote={evidence}
                          info={detail.info}
                          start={start}
                          go={jump}
                          adopt={
                            edit
                              ? (t) => {
                                  preview(t);
                                  right.current?.scrollTo(0, 0);
                                }
                              : undefined
                          }
                        />
                      )}
                      <Evidence
                        row={selected}
                        summary={s}
                        info={detail.info}
                        lookup={detail.lookup}
                        retry={lab.retry}
                        go={jump}
                        search={search}
                        saved={saved}
                        material={card?.material}
                        mode={tab}
                      />
                      {ifPractice && (
                        <div className="wl-actions wl-end">
                          <button
                            className="wl-link"
                            onClick={() => {
                              const i = matches.findIndex(
                                (r) => r.word === word,
                              );
                              if (rowCount) select(matches[(i + 1) % rowCount]);
                            }}
                            disabled={rowCount < 2}
                          >
                            下一词 <ChevronRight size={14} />
                          </button>
                          <button
                            className="wl-link"
                            onClick={() => {
                              if (!confirm) {
                                setConfirm(true);
                                return;
                              }
                              change((ws) => ({
                                ...ws,
                                learning: ws.learning.filter(
                                  (c) => c.word !== word,
                                ),
                                saved: ws.saved.filter((c) => c.word !== word),
                              }));
                              reset();
                            }}
                          >
                            {confirm
                              ? "确认移除收藏、场景标签和所有仿写"
                              : "移出仿写本"}
                          </button>
                          {confirm && (
                            <button
                              className="wl-link"
                              onClick={() => setConfirm(false)}
                            >
                              取消
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="wl-empty" role="status">
                      正在核对原文和辞书…
                    </p>
                  )}
                </>
              )}
            </section>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
