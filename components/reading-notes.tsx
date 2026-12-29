import { useState } from "react";
import {
  ArrowUpRight,
  BookOpen,
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Highlighter,
  NotebookPen,
  Search,
  Trash2,
} from "lucide-react";
import {
  type Excerpt,
  type ReadingInterpretation,
} from "@/lib/creative-library";
import {
  excerptRows,
  noteLabel,
  methodName,
  type Explanation,
} from "@/lib/reading-annotation";
import { signalNames, wikiLink } from "@/lib/reading-guides";
import { reason, type ReadingHit } from "@/lib/reading-index";
import { exportRows } from "@/lib/word-export";
import { BriefMeaning, FullNote, DictionaryLayers } from "./reading-dictionary";
import { ReadingAI, type ModelState } from "./reading-ai";
import { lessonSource, ruleSource, type Lookup } from "@/lib/reading-authority";

export function ReadingHints({
  picks,
  onJump,
  loading,
  retry,
}: {
  picks: ReadingHit[];
  onJump: (h: ReadingHit) => void;
  loading: boolean;
  retry?: () => void;
}) {
  const [filter, setFilter] = useState("");
  const [limit, setLimit] = useState(40);
  const filters = [
    ["", "全部"],
    ["LRC", "用词"],
    ["IPQ", "熟语与典故"],
    ["FS", "其他线索"],
  ];
  const list = picks.filter((item) => !filter || filter.includes(item.kind));
  return (
    <>
      <div className="rd-chooser">
        {filters.map(([key, label]) => (
          <button
            key={key}
            aria-pressed={filter === key}
            onClick={() => {
              setFilter(key);
              setLimit(40);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="rd-summary">
        {loading
          ? "正在本机查词…"
          : "本篇找到 " + list.length + " 个候选，点击回到原句。"}
      </div>
      {retry && (
        <p className="rd-warn">
          离线词典暂时不可用，仍可划线和查阅内置笔记。
          <button onClick={retry}>重新加载</button>
        </p>
      )}
      <div className="rd-list">
        {list.slice(0, limit).map((h) => (
          <button
            key={h.word}
            className="rd-tip"
            onClick={() => onJump(h)}
            title={reason[h.kind]}
          >
            <span>
              <b>{h.word}</b>
              <small>
                {signalNames[h.kind]} · {h.count} 次
              </small>
            </span>
            <span className="rd-preview">
              {h.meaning
                ? (h.lesson ? "AI 预写 · " : "维基简释 · ") + h.meaning
                : h.examples?.[0]?.title ||
                  (h.authority
                    ? (h.authority === "I"
                        ? "《成語典》"
                        : "《重編國語辭典修訂本》") + " · 查看原条目"
                    : h.use
                      ? "本地提示 · " + h.use
                      : reason[h.kind])}
            </span>
          </button>
        ))}
        {!loading && !list.length && (
          <div className="rd-quiet">
            这类词句暂时没有匹配。遇到喜欢的表达，直接选中原文也可以做注解。
          </div>
        )}
      </div>
      {list.length > limit && (
        <button className="rd-more" onClick={() => setLimit(limit + 40)}>
          再看 {Math.min(40, list.length - limit)} 条
        </button>
      )}
      <details className="rd-footnote">
        <summary>这些提示怎么选出来的？</summary>
        <p>
          数字按本篇的字面匹配次数统计。低频用词需同时满足本篇只出现一两次、分词识别、结巴词典频次较低且有释义。书面用词另参考辞书标签和墨文
          AI 预写笔记，最多出现三次。
        </p>
        <p>
          长短语会单独比对。《成語典》收词和《重編》标为谚语的条目也可直接触发提示。引语提示和短语词表只能给出线索，不能证明一句话是谚语。搭配恰不恰当，仍要读原句。
        </p>
      </details>
    </>
  );
}

export function ReadingComment({
  studyAction,
  entry,
  saved,
  hit,
  onCreate,
  onRemove,
  onNote,
  onInterpretation,
  model,
  lookup,
  retry,
  onConsult,
  onJump,
  onSend,
  onFavorite,
  favorite,
  loading,
  stale,
  location,
}: {
  studyAction: React.ReactNode;
  entry?: Explanation;
  saved?: Excerpt;
  hit?: ReadingHit;
  onCreate: () => void;
  onRemove: () => void;
  onNote: (s: string) => void;
  onInterpretation: (v?: ReadingInterpretation) => void;
  model: ModelState;
  lookup?: Lookup;
  retry: () => void;
  onConsult: (word: string) => void;
  onJump?: (step: number) => void;
  onSend: () => void;
  onFavorite: () => void;
  favorite: boolean;
  loading: boolean;
  stale: boolean;
  location?: string;
}) {
  const [confirm, setConfirm] = useState(false);
  if (!entry)
    return (
      <div className="rd-quiet">
        <Highlighter size={24} />
        <b>选一段喜欢的文字</b>
        用鼠标拖选，或在手机上长按选词。点击彩色词语也能查看注解，再按「划线并保存」收入摘录本。
      </div>
    );
  const wiki = entry.provenance?.glosses.filter((g) => g.kind === "wiki") ?? [];
  const lesson =
    entry.provenance?.glosses.filter((g) => g.kind === "lesson") ?? [];
  const links = entry.references.filter(wikiLink);
  const method = entry.provenance?.method;
  const jumpTo = (target: string) => {
    const panel = document.querySelector(".rd-note");
    const el = panel?.querySelector<HTMLElement>(target);
    el?.scrollIntoView({ block: "start", behavior: "instant" });
    if (el?.matches("label"))
      el.querySelector("textarea")?.focus({ preventScroll: true });
  };
  return (
    <div className="rd-note">
      <div className="rd-summary">
        {saved ? "我的划线" : hit ? signalNames[hit.kind] : "选中原文"}
        {onJump && (
          <span className="rd-hop">
            <button
              title="上一处"
              aria-label="上一处"
              onClick={() => onJump(-1)}
            >
              <ChevronLeft size={15} />
            </button>
            {hit?.count ? hit.count + " 处" : "同文"}
            <button
              title="下一处"
              aria-label="下一处"
              onClick={() => onJump(1)}
            >
              <ChevronRight size={15} />
            </button>
          </span>
        )}
      </div>
      <h3>{entry.text}</h3>
      <BriefMeaning result={lookup} term={entry.text} entry={entry} />
      <div className="rd-brief-location">
        {entry.sourceId.startsWith("demo-") && (
          <span>墨文示例原文 · AI 预写 · </span>
        )}
        《{entry.title}》 · {location ?? entry.location}
      </div>
      {lookup &&
        (lookup.unavailable.length > 0 || !!lookup.missing?.length) && (
          <p className="rd-warn">部分资料未加载，展开完整注解可重试。</p>
        )}
      {stale && (
        <p className="rd-warn">
          原书已移除或正文位置无法确认，以下保留摘录时的原句和批注。
        </p>
      )}
      {!saved ? (
        <button className="rd-primary" disabled={loading} onClick={onCreate}>
          <Highlighter size={16} />
          {loading ? "正在查词…" : "划线并保存"}
        </button>
      ) : (
        <div className="rd-check">
          <Check size={15} /> 已收入摘录本
        </div>
      )}
      {saved && (
        <label>
          {noteLabel(saved)}
          <textarea
            placeholder="这个词好在哪里？换个情境写一句…"
            value={saved.note}
            rows={3}
            onChange={(e) => onNote(e.target.value)}
          />
        </label>
      )}
      <FullNote>
        {!saved && hit && <p className="rd-reason">{reason[hit.kind]}</p>}
        <nav className="rd-toc" aria-label="注解分层导航">
          {[
            ["辞书", "[data-layer=dictionary]"],
            ["典故", "[data-layer=origin]"],
            ["用例", "[data-layer=examples]"],
            ["辨析", "[data-layer=usage]"],
            ["AI 解读", ".rd-ai"],
            [saved ? "批注" : "写批注", saved ? "label" : ".rd-primary"],
          ].map(([label, target]) => (
            <button
              key={target}
              disabled={target === ".rd-primary" && loading}
              title={
                target === ".rd-primary" ? "划线并保存，开始写批注" : label
              }
              onClick={() => {
                if (target !== ".rd-primary") return jumpTo(target);
                onCreate();
                requestAnimationFrame(() => jumpTo("label"));
              }}
            >
              {label}
            </button>
          ))}
        </nav>
        <DictionaryLayers
          result={lookup}
          retry={retry}
          classic={entry.classic}
          examples={entry.examples}
          onSearch={onConsult}
          recorded={entry.provenance?.dictionaries}
          legacy={!entry.provenance}
        />
        {(wiki.length > 0 || lesson.length > 0 || !entry.provenance) && (
          <section className="rd-supplement">
            <h4>补充简释</h4>
            {!entry.provenance && (
              <>
                <small>
                  旧版摘录 · 释义来源未逐条记录，可能混有 AI 预写内容。
                </small>
                <p className="rd-definition">
                  {entry.meaning || "旧版未留释义。"}
                </p>
              </>
            )}
            {wiki.length > 0 && (
              <>
                <div className="rd-chip rd-community">社区编辑 · 维基词典</div>
                {wiki.map((g) => (
                  <p key={g.term} className="rd-gloss">
                    <a href={wikiLink(g.head)} target="_blank" rel="noreferrer">
                      {g.term}
                    </a>
                    　{[g.reading, g.text].filter(Boolean).join("  ")}
                  </p>
                ))}
              </>
            )}
            {!!links.length && (
              <div className="rd-cites">
                中文维基词典贡献者 · 简释经选取和转简 ·{" "}
                <a
                  href="https://creativecommons.org/licenses/by-sa/4.0/"
                  target="_blank"
                  rel="noreferrer"
                >
                  CC BY-SA 4.0
                </a>
                <div>
                  {links.map((w) => (
                    <a
                      key={w}
                      href={wikiLink(w)}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {w}
                      <ArrowUpRight size={12} />
                    </a>
                  ))}
                </div>
              </div>
            )}
            {lesson.length > 0 && (
              <>
                <span className="rd-chip rd-violet">墨文 AI 预写</span>
                <p className="rd-definition">
                  {lesson.map((g) => (
                    <span key={g.term} style={{ display: "block" }}>
                      <a
                        href={lessonSource(g.term)}
                        target="_blank"
                        rel="noreferrer"
                      >
                        「{g.term}」<ArrowUpRight size={11} />
                      </a>{" "}
                      {[g.reading, g.text].filter(Boolean).join("  ")}
                    </span>
                  ))}
                </p>
              </>
            )}
          </section>
        )}
        <section className="rd-guidance">
          <h4>写作观察</h4>
          {method ? (
            <a
              href={
                method === "lesson"
                  ? lessonSource(lesson[0]?.term ?? entry.text)
                  : ruleSource(method)
              }
              className={
                "rd-chip " + (method === "lesson" ? "rd-violet" : "rd-local")
              }
              target="_blank"
              rel="noreferrer"
            >
              {methodName(entry)} <ArrowUpRight size={11} />
            </a>
          ) : (
            <small>{methodName(entry)}</small>
          )}
          <p>{entry.hint}</p>
          {entry.studyExample && (
            <>
              <span className="rd-chip rd-violet">AI 预写 · 练习示范</span>
              <p>{entry.studyExample}</p>
              <small>来自《{entry.title}》随附练习册</small>
            </>
          )}
        </section>
        <ReadingAI saved={saved} state={model} onChange={onInterpretation} />
        <section>
          <h4>书中位置</h4>
          <p className="rd-cite">
            {entry.sourceId.startsWith("demo-") && "墨文示例 · AI 预写 · "}《
            {entry.title}》 · {location ?? entry.location}
          </p>
          <blockquote>{entry.context}</blockquote>
        </section>
      </FullNote>
      <details className="rd-more-actions">
        <summary>更多操作</summary>
        {studyAction}
        <div className="rd-links">
          {entry.text.length <= 32 && (
            <button disabled={favorite || loading} onClick={onFavorite}>
              <Bookmark size={14} />
              {favorite ? "已收藏词语" : "收藏词语"}
            </button>
          )}
          <button disabled={loading} onClick={onSend}>
            <NotebookPen size={14} />
            存入素材库
          </button>
          {saved &&
            (confirm ? (
              <>
                <button className="rd-danger" onClick={onRemove}>
                  确认删除划线和批注
                </button>
                <button onClick={() => setConfirm(false)}>取消</button>
              </>
            ) : (
              <button onClick={() => setConfirm(true)}>
                <Trash2 size={14} />
                删除划线
              </button>
            ))}
        </div>
      </details>
    </div>
  );
}

export function ExcerptList({
  items,
  sourceId,
  onRead,
}: {
  items: Excerpt[];
  sourceId: string;
  onRead: (item: Excerpt) => void;
}) {
  const [all, setAll] = useState(false);
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(35);
  const q = query.trim().toLowerCase();
  const rows = items.filter(
    (e) =>
      (all || e.sourceId === sourceId) &&
      (!q ||
        [
          e.title,
          e.text,
          e.note,
          e.meaning,
          e.interpretation?.analysis,
          e.interpretation?.writing,
          e.studyExample,
          ...(e.provenance?.dictionaries.map((s) => s.head) ?? []),
        ]
          .join(" ")
          .toLowerCase()
          .includes(q)),
  );
  return (
    <>
      <div className="rd-chooser">
        <button aria-pressed={!all} onClick={() => setAll(false)}>
          本篇
        </button>
        <button aria-pressed={all} onClick={() => setAll(true)}>
          全部作品
        </button>
        <button
          className="rd-export"
          disabled={!rows.length}
          onClick={() => exportRows(excerptRows(rows), "墨文-阅读摘录")}
        >
          <Download size={14} />
          导出 CSV
        </button>
      </div>
      <label className="rd-find">
        <Search size={15} />
        <input
          type="search"
          placeholder="搜索摘录、书名和批注"
          aria-label="搜索摘录"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      <p className="rd-summary">{rows.length} 条摘录 · 随作品库一起备份</p>
      <div className="rd-list">
        {rows.slice(0, limit).map((e) => (
          <button className="rd-tip" key={e.id} onClick={() => onRead(e)}>
            <span className="rd-quote">{e.text}</span>
            {e.note && <span className="rd-preview">{e.note}</span>}
            {(e.interpretation || e.studyExample) && (
              <span className="rd-chip rd-violet">
                {e.interpretation ? "含本机 AI 解读" : "含 AI 示范"}
              </span>
            )}
            <small>
              <BookOpen size={13} />
              {e.sourceId.startsWith("demo-") && "墨文示例原文 · AI 预写 · "}《
              {e.title}》 · {e.location}
            </small>
          </button>
        ))}
      </div>
      {rows.length > limit && (
        <button className="rd-more" onClick={() => setLimit(limit + 35)}>
          继续查看
        </button>
      )}
      {!rows.length && (
        <div className="rd-quiet">
          {q
            ? "没有找到匹配的摘录。"
            : "选中正文里的词句，按「划线并保存」，就能在这里回看和导出。"}
        </div>
      )}
    </>
  );
}
