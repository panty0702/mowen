import { useState } from "react";
import { ArrowUpRight, BookOpenText, ChevronDown } from "lucide-react";
import { books, zipLink, type Lookup } from "@/lib/reading-authority";
import {
  type Info,
  type QuoteRef,
  type CorpusSummary,
  type Technique,
  type Finding,
  perTenK,
} from "@/lib/lab-corpus";
import type { Suggested } from "@/lib/word-reverse";
import {
  sceneByWord,
  simple,
  sceneLink,
  craftExplain,
  frequencyRoot,
  methodRoot,
} from "@/lib/word-scenes";
import { DictionaryLayers, BriefMeaning, FullNote } from "./reading-dictionary";
import { Highlight, type SavedEntry } from "./word-study";
import type { WordStudy } from "@/lib/creative-library";
export type LabRow = (Suggested | Finding | Technique) & { key?: string };
export type ChangeStudy = (edit: (current: WordStudy) => WordStudy) => void;
export function isCraft(row: LabRow): row is Technique {
  return "kind" in row;
}
import { savedCredit } from "@/lib/lab-export";
export const quoteSource = {
  reference: "参考书原文",
  sample: "墨文示例 · AI 预写",
  manuscript: "我的正文",
};
const ext = { target: "_blank", rel: "noopener noreferrer" };
const exactKey = (s: QuoteRef) => s.sourceId + ":" + s.start;
export function SourceQuote({
  q,
  go,
  title,
}: {
  q: QuoteRef;
  go: (q: QuoteRef) => void;
  title?: string;
}) {
  return (
    <div className="wl-quote">
      <div className="wl-row">
        <span className={q.origin === "sample" ? "wl-ai" : "wl-source"}>
          {title ?? quoteSource[q.origin]}
          {title && q.origin === "sample" ? " · AI 预写" : ""}
        </span>
        <button
          onClick={() => go(q)}
          aria-label={"回到原文 " + q.title + " " + q.location}
        >
          <BookOpenText size={14} />
          回到原文
        </button>
      </div>
      <blockquote>
        <Highlight text={q.context} word={q.text} />
      </blockquote>
      <small>
        《{q.title}》 · {q.location}
      </small>
    </div>
  );
}
export function metricsText(s: CorpusSummary, n: Info["finding"]["count"]) {
  return (
    "参考 " + n.refs + " 次 · 正文 " + (s.draftSize ? n.drafts + " 次" : "未写")
  );
}
function Usages({ s, info }: { s: CorpusSummary; info: Info }) {
  const n = info.finding.count;
  return (
    <section className="wl-rates" aria-label="三方用词对比">
      <div className="wl-counters">
        <div>
          <span>参考作品</span>
          <strong>
            {n.refs.toLocaleString()}
            <i> 次</i>
          </strong>
          <small>
            {n.docs} 篇 · 每万字 {perTenK(n.refs, s.refSize)}
          </small>
        </div>
        <div>
          <span>我的正文</span>
          <strong>
            {s.draftSize ? n.drafts.toLocaleString() : "—"}
            {s.draftSize > 0 && <i> 次</i>}
          </strong>
          <small>
            {s.draftSize
              ? n.works + " 部 · 每万字 " + perTenK(n.drafts, s.draftSize)
              : "暂无可比正文"}
          </small>
        </div>
        {s.baseSize ? (
          <div title={s.generalName}>
            <span>自选对照</span>
            <strong>
              {n.base ?? 0}
              <i> 次</i>
            </strong>
            <small>每万字 {perTenK(n.base ?? 0, s.baseSize)}</small>
          </div>
        ) : (
          <div>
            <span>通用词表</span>
            <strong>{n.freq ? n.freq.weight.toLocaleString() : "—"}</strong>
            <small>
              {!s.freqReady ? (
                "校验失败"
              ) : n.freq ? (
                <>
                  <a href={frequencyRoot + "#L" + n.freq.line} {...ext}>
                    结巴权重 · 行 {n.freq.line} ↗
                  </a>
                  <details>
                    <summary>原词表记录</summary>
                    <code>
                      {simple(info.finding.word)} {n.freq.weight} {n.freq.pos}
                    </code>
                    <p>分词词典中的权重，只用于对照，不能换算成每万字频率。</p>
                  </details>
                </>
              ) : (
                "未收录，权重未知"
              )}
            </small>
          </div>
        )}
      </div>
      {s.generalName && (
        <small>
          对照《{s.generalName}》 · {s.baseSize.toLocaleString()} 字符
        </small>
      )}
    </section>
  );
}
export function Evidence({
  row,
  info,
  lookup,
  go,
  search,
  summary,
  retry,
  saved,
  material,
  mode,
}: {
  row: LabRow;
  info: Info;
  lookup: Lookup;
  go: (q: QuoteRef) => void;
  search: (word: string) => void;
  summary: CorpusSummary;
  retry: () => void;
  saved?: SavedEntry;
  material?: SavedEntry;
  mode: string;
}) {
  const [more, setMore] = useState(false);
  const [showDraft, setShowDraft] = useState(false);
  const scene = sceneByWord.get(simple(row.word));
  const chosen = "quote" in row && row.quote ? row.quote : info.refs[0];
  const craft = isCraft(row) ? row : undefined;
  const extra = info.refs.filter(
    (q) =>
      (!chosen || exactKey(q) !== exactKey(chosen)) &&
      (!craft?.pair || exactKey(q) !== exactKey(craft.pair)),
  );
  const ordered = row.source
    ? {
        ...lookup,
        entries: lookup.entries
          .slice()
          .sort(
            (x, y) =>
              Number(
                y.source.book === row.source?.book &&
                  y.source.row === row.source.row,
              ) -
              Number(
                x.source.book === row.source?.book &&
                  x.source.row === row.source.row,
              ),
          ),
      }
    : lookup;
  const first = ordered.entries.find((e) => !e.contained)?.source;
  const aiSample = scene ? (
    <div className="wl-demo">
      <a className="wl-ai" href={sceneLink(row.word)} {...ext}>
        AI 预写 · 练习例句与场景词 <ArrowUpRight size={12} />
      </a>
      <p>
        <Highlight text={scene.example} word={scene.word} />
      </p>
      <small>
        {scene.scene} · {scene.cues.join(" / ")} · 墨文 L{scene.line}
      </small>
    </div>
  ) : null;
  const layers = (
    <div className="rd-note wl-authority">
      <BriefMeaning term={row.word} result={ordered} />
      <FullNote key={row.word}>
        <DictionaryLayers result={ordered} onSearch={search} retry={retry} />
      </FullNote>
    </div>
  );
  return (
    <>
      {first && (
        <div className="wl-proof">
          <span className="wl-source">辞书收录</span>
          <a href={zipLink(first)} {...ext}>
            《{books[first.book].title}》{first.head} · {first.version} · 原表第{" "}
            {first.row} 行 ↗
          </a>
        </div>
      )}
      {!first && (
        <p className="wl-tip">
          {lookup.unavailable.length === 4
            ? "辞书不可用，不能确认词条。"
            : "未找到完整词条。句中词的释义仅供对照。"}
        </p>
      )}
      {mode !== "practice" && <Usages s={summary} info={info} />}
      {chosen && (
        <SourceQuote
          q={chosen}
          go={go}
          title={craft?.pair ? "原文一" : undefined}
        />
      )}
      {craft?.pair && <SourceQuote q={craft.pair} go={go} title="原文二" />}
      {craft && (
        <div className="wl-method">
          <a href={methodRoot + "lib/word-craft.ts"} {...ext}>
            本机规则 · {craft.kind} ↗
          </a>
          　{craft.reason}
          <p>
            <a
              className="wl-ai"
              href={methodRoot + "lib/word-scenes.ts"}
              {...ext}
            >
              AI 预写提问
            </a>{" "}
            {craftExplain[craft.kind]}
          </p>
          {craft.relatedSource && (
            <div>
              <a href={zipLink(craft.relatedSource)} {...ext}>
                对照词《{books[craft.relatedSource.book].title}》
                {craft.relatedSource.head} · {craft.relatedSource.version} ·
                原表第 {craft.relatedSource.row} 行 ↗
              </a>
            </div>
          )}
          {craft.related && simple(craft.related) !== simple(row.word) && (
            <button className="wl-link" onClick={() => search(craft.related!)}>
              核对相近原词「{craft.related}」
            </button>
          )}
        </div>
      )}
      {extra.length > 0 && (
        <button
          className="wl-link"
          aria-expanded={more}
          onClick={() => setMore(!more)}
        >
          {more ? "收起其余例句" : "再读 " + extra.length + " 处参考原文"}{" "}
          <ChevronDown size={13} />
        </button>
      )}
      {more &&
        extra.map((q) => <SourceQuote key={exactKey(q)} q={q} go={go} />)}
      {info.drafts.length > 0 && chosen?.origin !== "manuscript" && (
        <>
          <SourceQuote q={info.drafts[0]} go={go} />
          {info.drafts.length > 1 && (
            <button
              className="wl-link"
              aria-expanded={showDraft}
              onClick={() => setShowDraft(!showDraft)}
            >
              {showDraft
                ? "收起其他正文"
                : "另看 " + (info.drafts.length - 1) + " 处正文用法"}
            </button>
          )}
          {showDraft &&
            info.drafts
              .slice(1)
              .map((q) => <SourceQuote key={exactKey(q)} q={q} go={go} />)}
        </>
      )}
      {info.general.length > 0 && (
        <SourceQuote q={info.general[0]} go={go} title="自选对照原文" />
      )}
      {[saved, material].map((entry, i) => {
        if (
          !entry?.example ||
          (entry.origin === "ai" && scene?.example === entry.example) ||
          (i &&
            entry.sourceId === saved?.sourceId &&
            entry.start === saved?.start &&
            entry.example === saved?.example)
        )
          return null;
        const live = [...info.refs, ...info.drafts, ...info.general].find(
          (q) =>
            q.sourceId === entry.sourceId &&
            q.start === entry.start &&
            q.context === entry.example,
        );
        if (
          live &&
          (chosen === live || (chosen && exactKey(chosen) === exactKey(live)))
        )
          return null;
        return (
          <div key={i} className="wl-snapshot">
            <small>
              {i ? "练习原句快照" : "收藏快照"} · {savedCredit(entry)}
            </small>
            <p>{entry.example}</p>
            {live ? (
              <button className="wl-link" onClick={() => go(live)}>
                回到原文
              </button>
            ) : (
              <small>未在当前显示的原句中核实此快照。</small>
            )}
          </div>
        );
      })}
      {saved?.note && (
        <div className="wl-snapshot">
          <small>原有收藏笔记 · 保留原文</small>
          <p>{saved.note}</p>
        </div>
      )}
      {!chosen && !aiSample && !info.drafts.length && (
        <p className="wl-tip">
          所选参考书和正文中暂无原句，可查看下方辞书的书证与典籍用例。
        </p>
      )}
      {aiSample}
      {mode === "practice" && <Usages s={summary} info={info} />}
      {layers}
    </>
  );
}
