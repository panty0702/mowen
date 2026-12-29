import {
  BookCopy,
  Check,
  ChevronDown,
  Files,
  FileText,
  Plus,
} from "lucide-react";
import type { SourceText } from "@/lib/vocabulary";
import { vocabularySamples } from "@/lib/vocabulary-samples";

export type SourceKind = "demo" | "book" | "draft";
export type SourceGroups = Record<SourceKind, SourceText[]>;
export const groups = {
  book: "拆书与风格库",
  draft: "我的作品",
  demo: "AI 预写示例",
} as const;
export function sourceKind(id: string): SourceKind {
  return id.startsWith("draft:")
    ? "draft"
    : id.startsWith("book:")
      ? "book"
      : "demo";
}
export function resolveSources(sources: SourceGroups, ids: string[]) {
  const key = ids.length ? sourceKind(ids[0]) : "book";
  const keep = new Set(ids);
  const chosen = sources[key].filter((item) => keep.has(item.id));
  if (chosen.length) return chosen;
  return sources.book.length ? sources.book : vocabularySamples;
}
export function SourceSelector({
  sources,
  chosen,
  kind,
  onSelect,
  onBrowse,
  onUpload,
}: {
  sources: SourceText[];
  chosen: SourceText[];
  kind: SourceKind;
  onSelect: (ids: string[]) => void;
  onBrowse: () => void;
  onUpload: () => void;
}) {
  const ids = chosen.map((s) => s.id);
  return (
    <>
      <div className="wc-source-heading">
        <h3>
          分析作品 <span>{chosen.length}</span>
        </h3>
        <button title="选择作品来源" onClick={onBrowse}>
          切换
          <ChevronDown size={13} />
        </button>
      </div>
      <div className="wc-source-name">
        <BookCopy size={15} />
        {kind === "demo" ? (
          <>
            天庭打工日常 <small>AI 预写示例</small>
          </>
        ) : (
          groups[kind]
        )}
      </div>
      <div className="wc-booklist">
        {sources.map((source) => {
          const selected = ids.includes(source.id);
          return (
            <label key={source.id} title={source.title}>
              <input
                type="checkbox"
                checked={selected}
                disabled={selected && ids.length === 1}
                onChange={() =>
                  onSelect(
                    selected
                      ? ids.filter((id) => id !== source.id)
                      : [...ids, source.id],
                  )
                }
              />
              <span>
                <Check />
              </span>
              <b>{source.title}</b>
            </label>
          );
        })}
      </div>
      <button className="wc-add-source" onClick={onUpload}>
        <Plus size={15} />
        添加作品
      </button>
      <div className="wc-sidebar-footer" aria-hidden="true">
        <svg
          viewBox="0 0 250 152"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <linearGradient id="wc-ridge" x1="0" y1="0" x2="0" y2="1">
              <stop stopColor="#91b3a8" />
              <stop offset="1" stopColor="#dae7e0" stopOpacity="0.05" />
            </linearGradient>
            <filter id="wc-paper" x="-10%" y="-10%" width="120%" height="120%">
              <feTurbulence
                baseFrequency=".07 .055"
                numOctaves="4"
                seed="6"
                result="f"
              />
              <feDisplacementMap in="SourceGraphic" in2="f" scale="12" />
            </filter>
          </defs>
          <circle cx="167" cy="54" r="18" fill="#dba07f" opacity=".62" />
          <g fill="url(#wc-ridge)" filter="url(#wc-paper)">
            <path
              opacity=".35"
              d="M-5 100L49 62 58 73 91 57 108 72 130 64 149 72 170 62 188 66 215 52 224 62 256 49V123H-5Z"
            />
            <path
              opacity=".56"
              d="M-8 66L21 57 69 84 89 80 119 100 144 90 155 86 176 79 184 82 211 63 218 78 254 59V130H-8Z"
            />
            <path
              opacity=".65"
              d="M-7 84L26 75 64 92 100 100 127 107 172 114 207 93 224 97 255 88V142H-7Z"
            />
            <path
              opacity=".87"
              d="M-5 74L20 98 51 99 76 111 112 122 178 137 206 115 235 108 256 96V154H-5Z"
            />
          </g>
          <g stroke="#50766b" strokeLinecap="round" strokeWidth="1.1">
            <path d="M73 28q4 0 7 4 1-4 6-6M96 37q3-1 6 2 1-3 4-4M58 41q2 0 4 2 1-3 4-4" />
            <path opacity=".55" d="M136 122h38m-56 6h28m-39 12h12m26-27h33" />
          </g>
        </svg>
      </div>
    </>
  );
}

export function SourcePicker({
  sources,
  chosen,
  kind,
  onSelect,
  onUpload,
}: {
  sources: SourceGroups;
  chosen: SourceText[];
  kind: SourceKind;
  onSelect: (ids: string[]) => void;
  onUpload: () => void;
}) {
  return (
    <div className="wc-picker">
      {(Object.keys(groups) as SourceKind[]).map((k) => (
        <section key={k}>
          <div className="wc-readline">
            <h3>
              {groups[k]} <small>{sources[k].length}</small>
            </h3>
            {sources[k].length > 1 && (
              <button
                className="wc-link"
                onClick={() => onSelect(sources[k].map((s) => s.id))}
              >
                全部分析
              </button>
            )}
          </div>
          {sources[k].map((s) => (
            <button
              className="wc-choice"
              key={s.id}
              onClick={() => onSelect([s.id])}
            >
              <FileText size={15} />
              <span>{s.title}</span>
              <small>{s.text.length.toLocaleString()} 字符</small>
              {k === kind && chosen.some((c) => c.id === s.id) && (
                <Check size={16} />
              )}
            </button>
          ))}
          {!sources[k].length &&
            (k === "book" ? (
              <button className="wc-link" onClick={onUpload}>
                <Files size={14} />
                上传作品
              </button>
            ) : (
              <p className="wc-note">还没有写入正文的小说</p>
            ))}
        </section>
      ))}
    </div>
  );
}
