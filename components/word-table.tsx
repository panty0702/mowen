import { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Bookmark,
  BookmarkCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Search,
  Table2,
} from "lucide-react";
import type { Term } from "@/lib/vocabulary";
import { termSource, frequencyNote } from "@/lib/word-evidence";
import { exportRows } from "@/lib/word-export";
import { CategoryTag, categories, type Filter } from "./cloud-graph";
import { Highlight } from "./word-study";

import type { Quote } from "@/lib/word-quotes";
export type Quotes = Map<string, Quote>;
type Sort = "score" | "count" | "documents";
const PAGE = 12;
export function WordTable({
  mode,
  filter,
  setFilter,
  terms,
  quotes,
  total,
  category,
  onCategory,
  onPick,
  onBookmark,
  saved,
  selected,
}: {
  mode: "writing" | "frequency" | "names";
  filter: string;
  setFilter: (value: string) => void;
  terms: Term[];
  quotes: Quotes;
  total: number;
  category: Filter;
  onCategory: (c: Filter) => void;
  onPick: (word: string) => void;
  onBookmark: (term: Term) => void;
  saved: Set<string>;
  selected?: string;
}) {
  const [sort, setSort] = useState<Sort>(
    mode === "writing" ? "score" : "count",
  );
  const [desc, setDesc] = useState(true);
  const [page, setPage] = useState(0);
  const rows = useMemo(() => {
    const q = filter.toLowerCase().trim();
    return terms
      .filter(
        (t) =>
          (category === "全部" || category === t.category) &&
          t.word.toLowerCase().includes(q),
      )
      .sort((a, b) => (desc ? -1 : 1) * (a[sort] - b[sort]));
  }, [terms, category, filter, sort, desc]);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const current = Math.min(page, pages - 1);
  const start = current * PAGE;
  const max = Math.max(1, ...terms.map((t) => t.count));
  function header(by: Sort, label: string) {
    const Icon = by !== sort ? ArrowUpDown : desc ? ArrowDown : ArrowUp;
    return (
      <th aria-sort={by !== sort ? "none" : desc ? "descending" : "ascending"}>
        <button
          onClick={() => {
            setDesc(sort === by ? !desc : true);
            setSort(by);
            setPage(0);
          }}
        >
          {label}
          <Icon size={12} />
        </button>
      </th>
    );
  }
  function download() {
    exportRows(
      [
        [
          "排名",
          "词语",
          "词性",
          "出现次数",
          "覆盖作品数",
          mode === "writing"
            ? "选词分"
            : mode === "frequency"
              ? "综合权重"
              : "命名频次",
          "例句",
          "例句出处",
          "已收藏",
          "来源类型",
          "原文位置（从 1 起）",
          "本机文本编号",
          "用途",
          "入选理由",
          "线索来源",
          "核对链接",
          "通用词频 Zipf",
          "通用词频表行号",
          "少见用字",
          "用字 Zipf",
          "用字行号",
          "频率数据说明",
        ],
        ...rows.map((t, i) => {
          const quote = quotes.get(t.word);
          return [
            i + 1,
            t.word,
            t.category,
            t.count,
            t.documents,
            t.score,
            quote?.text || "",
            quote?.title || "",
            saved.has(t.word) ? "是" : "否",
            !quote
              ? ""
              : quote.sourceId.startsWith("demo-")
                ? "墨文示例 · AI 预写"
                : quote.sourceId.startsWith("draft:")
                  ? "我的正文"
                  : "参考原文",
            quote ? quote.start + 1 : "",
            quote?.sourceId ?? "",
            t.selection?.group ?? "词频统计",
            t.selection?.reason ?? "分词及连续搭配",
            termSource(t).label,
            termSource(t).url,
            t.selection?.zipf ?? "",
            t.selection?.row ?? "",
            t.selection?.rareChar?.word ?? "",
            t.selection?.rareChar?.zipf ?? "",
            t.selection?.rareChar?.row ?? "",
            t.selection ? frequencyNote : "",
          ];
        }),
      ],
      "墨文-词频表",
    );
  }
  return (
    <section className="wc-card wc-table" aria-label="词频表">
      <div className="wc-card-head">
        <h2>
          <Table2 />
          词频表 <small>{rows.length.toLocaleString()}</small>
        </h2>
        <div className="wc-filters">
          <label className="wc-search">
            <Search size={15} />
            <input
              placeholder="搜索词语"
              type="search"
              aria-label="搜索词语"
              value={filter}
              onChange={(e) => {
                setFilter(e.target.value);
                setPage(0);
              }}
            />
          </label>
          <label className="wc-select">
            <select
              aria-label="筛选词性"
              value={category}
              onChange={(e) => {
                onCategory(e.target.value as Filter);
                setPage(0);
              }}
            >
              <option value="全部">全部词性</option>
              {categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <ChevronDown />
          </label>
          <button
            className="wc-button"
            disabled={!rows.length}
            onClick={download}
            aria-label="导出词表 CSV"
            title="导出全部筛选结果为 CSV"
          >
            <Download />
            <span>导出词表</span>
          </button>
        </div>
      </div>
      {total > terms.length && (
        <p className="wc-note">
          已提取 {total.toLocaleString()} 个词，显示和导出本页排序前{" "}
          {terms.length.toLocaleString()} 个。
        </p>
      )}
      <div className="wc-table-scroll">
        <table>
          <thead>
            <tr>
              <th>排名</th>
              <th>词语</th>
              <th>词性</th>
              {header("count", "词频")}
              {header("documents", "篇数")}
              {mode === "names" ? (
                <th>类别</th>
              ) : (
                header("score", mode === "writing" ? "选词分" : "权重")
              )}
              <th>原文例句</th>
              <th>收藏</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(start, start + PAGE).map((t, i) => {
              const quote = quotes.get(t.word);
              return (
                <tr
                  key={t.word}
                  data-selected={t.word === selected}
                  onClick={() => onPick(t.word)}
                >
                  <td>{String(start + i + 1).padStart(2, "0")}</td>
                  <td>
                    <button>{t.word}</button>
                  </td>
                  <td>
                    <CategoryTag category={t.category} />
                  </td>
                  <td>
                    <div className="wc-frequency">
                      <span>{t.count.toLocaleString()}</span>
                      <i>
                        <b style={{ width: (100 * t.count) / max + "%" }} />
                      </i>
                    </div>
                  </td>
                  <td>{t.documents}</td>
                  <td>
                    {mode === "names" ? t.selection?.group : t.score.toFixed(2)}
                  </td>
                  <td>
                    <div className="wc-excerpt" title={quote?.text}>
                      {quote && <Highlight text={quote.text} word={t.word} />}
                    </div>
                  </td>
                  <td>
                    <button
                      className={saved.has(t.word) ? "wc-bookmarked" : ""}
                      aria-label={
                        (saved.has(t.word) ? "取消收藏" : "收藏") + t.word
                      }
                      aria-pressed={saved.has(t.word)}
                      onClick={(e) => {
                        e.stopPropagation();
                        onBookmark(t);
                      }}
                    >
                      {saved.has(t.word) ? (
                        <BookmarkCheck size={16} />
                      ) : (
                        <Bookmark size={16} />
                      )}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {!rows.length ? (
        <div className="wc-no-rows">没有符合条件的词语</div>
      ) : (
        <div className="wc-pages">
          <span>
            第 {start + 1}–{Math.min(start + PAGE, rows.length)} 项，共{" "}
            {rows.length.toLocaleString()} 项
          </span>
          <div className="wc-step">
            <button
              aria-label="上一页"
              disabled={!current}
              onClick={() => setPage(current - 1)}
            >
              <ChevronLeft />
            </button>
            <span>
              {current + 1} / {pages}
            </span>
            <button
              aria-label="下一页"
              disabled={current >= pages - 1}
              onClick={() => setPage(current + 1)}
            >
              <ChevronRight />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
