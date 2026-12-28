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
import { type Excerpt } from "@/lib/creative-library";
import { excerptRows, type Explanation } from "@/lib/reading-annotation";
import { passage, signalNames, wikiLink } from "@/lib/reading-guides";
import { reason, type ReadingHit } from "@/lib/reading-index";
import { exportRows } from "@/lib/word-export";
import { exampleLink } from "@/lib/reading-passages";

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
    ["LR", "用词"],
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
              {h.meaning || h.examples?.[0]?.title || h.use || reason[h.kind]}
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
          数字按本篇的字面匹配次数统计。低频用词需同时满足本篇只出现一两次、分词识别、结巴词典频次较低且有释义。书面用词另参考辞书标签和墨文笔记，最多出现三次。
        </p>
        <p>
          长短语会单独比对。引语提示和短语词表只能给出线索，不能证明一句话是谚语。搭配恰不恰当，仍要读原句。
        </p>
      </details>
    </>
  );
}

export function ReadingComment({
  entry,
  saved,
  hit,
  onCreate,
  onRemove,
  onNote,
  onJump,
  onSend,
  onFavorite,
  favorite,
  loading,
  stale,
  location,
}: {
  entry?: Explanation;
  saved?: Excerpt;
  hit?: ReadingHit;
  onCreate: () => void;
  onRemove: () => void;
  onNote: (s: string) => void;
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
  const ref = passage(entry.classic);
  const links = entry.references.filter(wikiLink);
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
      {!saved && hit && <p className="rd-reason">{reason[hit.kind]}</p>}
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
      <section>
        <h4>释义</h4>
        <p className="rd-definition">
          {entry.meaning ||
            (loading
              ? "正在查询本地词典…"
              : "没有匹配到可靠释义。可在批注里记下自己的理解。")}
        </p>
        {links.length > 0 && (
          <div className="rd-cites">
            中文维基词典贡献者 · 简释经选取和转简 ·{" "}
            <a
              href="https://creativecommons.org/licenses/by-sa/4.0/"
              target="_blank"
              rel="noopener noreferrer"
            >
              CC BY-SA 4.0
            </a>
            <div>
              {links.map((w) => (
                <a
                  key={w}
                  href={wikiLink(w)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {w}
                  <ArrowUpRight size={12} />
                </a>
              ))}
            </div>
          </div>
        )}
      </section>
      <section>
        <h4>写作观察</h4>
        <p>{entry.hint}</p>
      </section>
      <section>
        <h4>典籍用例与相关故事</h4>
        {ref && (
          <>
            <a
              className="rd-ref"
              href={ref.url}
              target="_blank"
              rel="noopener noreferrer"
            >
              {ref.title}
              <ArrowUpRight size={14} />
            </a>
            <p>{ref.detail}</p>
          </>
        )}
        {entry.examples.map((e) => (
          <div className="rd-example" key={e.file + e.line}>
            {exampleLink(e) ? (
              <a
                className="rd-ref"
                href={exampleLink(e)}
                target="_blank"
                rel="noopener noreferrer"
              >
                {e.title}
                <ArrowUpRight size={14} />
              </a>
            ) : (
              e.title
            )}
            <blockquote>{e.quote}</blockquote>
          </div>
        ))}
        {ref || entry.examples.length ? (
          <small>相关用例供核对，版本文字可能有异，不断定最早出处。</small>
        ) : (
          <p className="rd-faint">暂未收录可核对的典籍出处。</p>
        )}
      </section>
      <section>
        <h4>书中位置</h4>
        <p className="rd-cite">
          《{entry.title}》 · {location ?? entry.location}
        </p>
        <blockquote>{entry.context}</blockquote>
      </section>
      {saved && (
        <label>
          我的批注
          <textarea
            placeholder="这个词好在哪里？换个情境写一句…"
            value={saved.note}
            rows={3}
            onChange={(e) => onNote(e.target.value)}
          />
        </label>
      )}
      <div className="rd-links">
        {entry.text.length <= 32 && (
          <button disabled={favorite} onClick={onFavorite}>
            <Bookmark size={14} />
            {favorite ? "已收藏词语" : "收藏词语"}
          </button>
        )}
        <button onClick={onSend}>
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
        [e.title, e.text, e.note, e.meaning]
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
            <small>
              <BookOpen size={13} />《{e.title}》 · {e.location}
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
