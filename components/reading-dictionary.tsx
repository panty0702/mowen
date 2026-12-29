import { ArrowUpRight, ChevronDown, LibraryBig, Search } from "lucide-react";
import {
  books,
  bookKeys,
  licenseUrl,
  publicSite,
  zipLink,
  credit,
  officialLink,
  crossCheck,
  lessonSource,
  ruleSource,
  type BookKey,
  type DictionaryEntry,
  type Lookup,
} from "@/lib/reading-authority";
import { passage, wikiLink } from "@/lib/reading-guides";
import { methodName, type Explanation } from "@/lib/reading-annotation";
import {
  exampleLink,
  type Example,
  sourcePeriod,
} from "@/lib/reading-passages";
import type { DictionarySource } from "@/lib/creative-library";

const pdfs = {
  revised: new URL("../vendor/moe/reviseddict_10312.pdf", import.meta.url).href,
  concised: new URL("../vendor/moe/conciseddict_10312.pdf", import.meta.url)
    .href,
  mini: new URL("../vendor/moe/minidict_10312.pdf", import.meta.url).href,
  idioms: new URL("../vendor/moe/idiomsdict_10409.pdf", import.meta.url).href,
};
type Props = {
  result?: Lookup;
  retry: () => void;
  onSearch: (term: string) => void;
};
const origin = [
  "典源文獻名稱",
  "典源文獻內容",
  "典源注解",
  "典源參考資料",
  "典故說明",
];
const evidence = ["書證", "用法說明-例句"];
const usage = [
  "近義成語",
  "相似詞",
  "反義成語",
  "相反詞",
  "辨識-同",
  "辨識-異",
  "辨識-例句",
  "辨識-形音辨誤",
  "參考詞語",
];
const external = { target: "_blank", rel: "noreferrer noopener" } as const;
const keyOf = (s: DictionarySource) => s.book + "-" + s.version + "-" + s.row;
const nonempty = (e: DictionaryEntry, names: string[]) =>
  names.filter((k) => e.fields[k]?.trim());

// Render the publisher's layout hints as typography only. Keep the original
// cell, with separators, in the full worksheet view below every extract.
function PhoneticText({ value }: { value: string }) {
  return (
    <span className="rd-phonetic">
      {value.split(/(&&)/u).map((part, i) => {
        if (part === "&&")
          return (
            <span key={i} hidden aria-hidden>
              {part}
            </span>
          );
        const split = part.match(/^(\p{Script=Han})([ㄅ-ㄩˇˉˊˋ˙]+)([\s\S]*)$/u);
        return split ? (
          <span key={i}>
            <ruby>
              {split[1]}
              <rt>{split[2]}</rt>
            </ruby>
            {split[3]}
          </span>
        ) : (
          part
        );
      })}
    </span>
  );
}
function EvidenceCell({ name, value }: { name: string; value: string }) {
  if (name === "辨識-例句" && value.includes("\t")) {
    const rows = value.split(/\r\n?|\n/u).map((row) => row.split("\t"));
    const width = Math.max(...rows.map((r) => r.length));
    if (rows.length > 1 && width <= 5 && rows[0].length === width - 1) {
      return (
        <table className="rd-comparison" aria-label={name}>
          <thead>
            <tr>
              {rows[0].map((cell, i) => (
                <th scope="col" key={i}>
                  {cell}
                </th>
              ))}
              <th scope="col">例句</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(1).map((r, i) => (
              <tr key={i}>
                {r.map((cell, j) => (
                  <td key={j}>{cell}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      );
    }
  }
  if (name === "典源文獻內容") {
    return (
      <span className="rd-original-text">
        {value
          .split(/(\*\d+\*)/u)
          .map((part, i) => (i % 2 ? <sup key={i}>{part}</sup> : part))}
      </span>
    );
  }
  return <>{value}</>;
}
function RecordFields({
  entry,
  names,
}: {
  entry: DictionaryEntry;
  names?: string[];
}) {
  return (
    <dl className="rd-field-list" lang="zh-Hant">
      {(names ? nonempty(entry, names) : Object.keys(entry.fields)).map(
        (name) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>
              {names ? (
                <EvidenceCell name={name} value={entry.fields[name]} />
              ) : (
                entry.fields[name]
              )}
            </dd>
          </div>
        ),
      )}
    </dl>
  );
}

function License({ book }: { book: BookKey }) {
  return (
    <div className="rd-licence">
      <small lang="zh-Hant">{credit(book)}</small>
      <div className="rd-source-links">
        <a href={licenseUrl} {...external}>
          CC BY-ND 3.0 TW
        </a>
        <a href={pdfs[book]} download={books[book].license}>
          使用说明 PDF
        </a>
        <a href={books[book].page} {...external}>
          官方发布页
        </a>
      </div>
    </div>
  );
}

function RowSource({ entry }: { entry: DictionaryEntry }) {
  const { book, version, row } = entry.source;
  const check = crossCheck(entry);
  return (
    <div className="rd-origin">
      <div className="rd-source-links">
        <a
          href={zipLink(entry.source)}
          {...external}
          title={books[book].archive}
        >
          {version} · 原表第 {row} 行 <ArrowUpRight size={11} />
        </a>
        <a href={officialLink(entry)} {...external}>
          {book === "revised" || book === "concised" ? "官网查词" : "辞书官网"}{" "}
          <ArrowUpRight size={11} />
        </a>
        {check && (
          <a
            href={check}
            title={"在汉典查询「" + entry.source.term + "」"}
            {...external}
          >
            汉典对照 <ArrowUpRight size={11} />
          </a>
        )}
      </div>
      <details>
        <summary>原条目全部 {books[book].columns} 栏与授权</summary>
        <small>
          下载上方版本的文字数据库，打开工作表「{books[book].sheet}」第 {row}{" "}
          行。官网现行版本可能不同。空栏、音读和编辑符号按原表保留。汉典仅供站外对照。
        </small>
        <License book={book} />
        <RecordFields entry={entry} />
      </details>
    </div>
  );
}

function DictionaryCard({
  entry,
  first,
}: {
  entry: DictionaryEntry;
  first: boolean;
}) {
  const {
    source: { book, head, term },
    fields,
  } = entry;
  const reading = fields["漢語拼音"];
  const symbols = fields["注音一式"] || fields["注音"];
  return (
    <details className="rd-dict-card" open={first}>
      <summary>
        <span>
          <b lang="zh-Hant">{head}</b>
          <small>《{books[book].title}》</small>
        </span>
        <ChevronDown size={15} />
      </summary>
      <div className="rd-dict-body">
        {(entry.contained || term !== head) && (
          <small className="rd-match">
            {entry.contained ? "句中词" : "检索词"}「{term}」
            {term !== head ? " · 字形或标点匹配，请核对义项" : ""}
          </small>
        )}
        <div className="rd-sound" lang="zh-Hant">
          {reading && <span>{reading}</span>}
          {symbols && <span>{symbols}</span>}
        </div>
        <p className="rd-verbatim" lang="zh-Hant">
          {book === "mini" ? (
            <PhoneticText value={fields["解釋"]} />
          ) : (
            fields["釋義"]
          )}
        </p>
        <RowSource entry={entry} />
      </div>
    </details>
  );
}

function Evidence({
  entry,
  names,
}: {
  entry: DictionaryEntry;
  names: string[];
}) {
  const { book, head, row } = entry.source;
  return (
    <details className="rd-doc">
      <summary>
        《{books[book].title}》{head} · 第 {row} 行
      </summary>
      <RecordFields entry={entry} names={names} />
      <RowSource entry={entry} />
    </details>
  );
}

function Examples({ examples }: { examples: Example[] }) {
  return (
    <>
      {examples.map((e) => (
        <div className="rd-example" key={e.file + "-" + e.line}>
          {exampleLink(e) ? (
            <a className="rd-ref" href={exampleLink(e)} {...external}>
              {sourcePeriod(e.file)}
              {e.title} · L{e.line}
              <ArrowUpRight size={12} />
            </a>
          ) : (
            <small>旧摘录 · {e.title}（未能核实链接）</small>
          )}
          <blockquote>{e.quote}</blockquote>
        </div>
      ))}
    </>
  );
}

function FieldLayer({
  title,
  rows,
  names,
  empty,
}: {
  title: string;
  rows: DictionaryEntry[];
  names: string[];
  empty: string;
}) {
  return (
    <>
      {rows.length ? (
        <>
          <small className="rd-layer-info">{title}</small>
          {rows.map((e) => (
            <Evidence key={keyOf(e.source)} entry={e} names={names} />
          ))}
        </>
      ) : (
        <p className="rd-faint">{empty}</p>
      )}
    </>
  );
}
export function DictionaryLayers({
  result,
  classic = "",
  examples = [],
  retry,
  onSearch,
  recorded = [],
  legacy = false,
}: Props & {
  classic?: string;
  examples?: Example[];
  recorded?: DictionarySource[];
  legacy?: boolean;
}) {
  const entries = result?.entries ?? [];
  const origins = entries.filter((e) => nonempty(e, origin).length);
  const cited = entries.filter((e) => nonempty(e, evidence).length);
  const compared = entries.filter((e) => nonempty(e, usage).length);
  const related = [
    ...new Set(
      compared.flatMap((e) =>
        ["相似詞", "近義成語"].flatMap((k) =>
          (e.fields[k] || "")
            .split(/[、，；\r\n]/u)
            .map((s) => s.trim().replace(/^\[似\]/, ""))
            .filter((s) => /^\p{Script=Han}{2,16}$/u.test(s)),
        ),
      ),
    ),
  ].slice(0, 7);
  const story = passage(classic);
  const old = recorded.filter(
    (s) =>
      !entries.some(
        (e) => keyOf(e.source) === keyOf(s) && e.source.head === s.head,
      ),
  );
  const matches = examples.slice();
  for (const e of result?.examples ?? [])
    if (!matches.some((a) => a.file === e.file && a.line === e.line))
      matches.push(e);
  return (
    <>
      <section className="rd-dictionaries" data-layer="dictionary">
        <h4>
          辞书原文 <span className="rd-chip rd-trusted">教育部 · 繁体</span>
        </h4>
        {!result ? (
          <p className="rd-faint" role="status">
            正在本机核对四部辞书…
          </p>
        ) : (
          <>
            {!!result.unavailable.length && (
              <div className="rd-warn" role="alert">
                {result.unavailable
                  .map((k) => "《" + books[k].title + "》")
                  .join("、")}
                未加载或校验失败。
                <button onClick={retry}>重试</button>
              </div>
            )}
            {!!result.missing?.length && (
              <div className="rd-warn" role="alert">
                {result.missing
                  .map((m) => (m === "articles" ? "典籍用例" : "社区简释"))
                  .join("、")}
                未加载或校验失败。
                {!result.unavailable.length && (
                  <button onClick={retry}>重试</button>
                )}
              </div>
            )}
            {!!entries[0]?.contained && (
              <p className="rd-faint">
                未查到整段词条。下列释义只对应选文中的词。
              </p>
            )}
            {entries.length > 0 ? (
              <div className="rd-cards">
                {entries.map((e, i) => (
                  <DictionaryCard key={keyOf(e.source)} entry={e} first={!i} />
                ))}
              </div>
            ) : (
              <p className="rd-faint">
                {result.unavailable.length === 4
                  ? "暂时无法查阅辞书。"
                  : "已加载的辞书中未找到对应词条。"}
              </p>
            )}
            {entries.length > 1 && (
              <small>可展开对读。读音和义项按各自版本保留。</small>
            )}
          </>
        )}
        {result && old.length > 0 && (
          <details className="rd-doc">
            <summary>摘录时另存的原表位置</summary>
            {old.map((s) => (
              <a key={keyOf(s)} href={zipLink(s)} {...external}>
                《{books[s.book].title}》{s.head} · {s.version} · 第 {s.row} 行
              </a>
            ))}
          </details>
        )}
      </section>
      <section data-layer="origin">
        <h4>典故出处</h4>
        {result && (
          <FieldLayer
            rows={origins}
            names={origin}
            title="辞书原文 · 典源与典故说明"
            empty="暂无独立典源栏。释义中所引文献可按原条目核对。"
          />
        )}
        {story && (
          <div className="rd-story">
            <a className="rd-ref" href={story.url} {...external}>
              {story.title}
              <ArrowUpRight size={13} />
            </a>
            <p>
              <a
                className="rd-chip rd-violet"
                href={lessonSource(classic, true)}
                {...external}
              >
                AI 预写 · 故事提要
              </a>{" "}
              {story.detail}
            </p>
          </div>
        )}
      </section>
      <section data-layer="examples">
        <h4>历代用例</h4>
        {!!cited.length && (
          <FieldLayer
            rows={cited}
            names={evidence}
            title="辞书原文 · 书证与例句"
            empty=""
          />
        )}
        {matches.length > 0 && (
          <>
            <small>典籍文本 · 按字面匹配，点篇名可核对原行。</small>
            {legacy && examples.length > 0 && (
              <small>旧摘录的用例可能已转简，请以来源行核对。</small>
            )}
            <Examples examples={matches} />
          </>
        )}
        {result &&
          (!cited.length && !matches.length ? (
            <p className="rd-faint">
              {result.missing?.includes("articles")
                ? "典籍文本暂不可用。"
                : "所查文集中暂无匹配用例。"}
            </p>
          ) : (
            <small>
              用例只证明相关文本中有这种写法，不能据此断定最早出处。
            </small>
          ))}
      </section>
      <section data-layer="usage">
        <h4>近义辨析</h4>
        {result && (
          <FieldLayer
            rows={compared}
            names={usage}
            title="辞书原文 · 相近、相反或辨异栏"
            empty="没有对应的辨析栏或近反义词。"
          />
        )}
        {related.length > 0 && (
          <div className="rd-related">
            另查{" "}
            {related.map((word) => (
              <button key={word} onClick={() => onSearch(word)}>
                {word}
              </button>
            ))}
          </div>
        )}
      </section>
    </>
  );
}

// Show one unmodified dictionary field. Long fields only have a visual
// line clamp; the full worksheet text and the original row are still available.
export function BriefMeaning({
  result,
  term,
  entry,
}: {
  result?: Lookup;
  term: string;
  entry?: Explanation;
}) {
  if (!result)
    return (
      <p className="rd-faint" role="status">
        正在本机查词…
      </p>
    );
  const direct = result.entries.filter((e) => !e.contained);
  const definition = (e: DictionaryEntry) =>
    e.fields[e.source.book === "mini" ? "解釋" : "釋義"];
  const candidate =
    direct.find((e) => e.source.book === "concised" && definition(e)) ??
    direct.find((e) => e.source.book === "idioms" && definition(e)) ??
    direct.find(definition);
  if (candidate) {
    const { book, head, version, row } = candidate.source;
    const sounds = new Set(
      direct.map((e) => e.fields["漢語拼音"]).filter(Boolean),
    );
    const reading = candidate.fields["漢語拼音"];
    return (
      <div className="rd-brief" data-origin="dictionary">
        <div className="rd-brief-head">
          <span>辞书原文</span>
          {head !== term && <b lang="zh-Hant">{head}</b>}
          {reading && <span lang="zh-Hant">{reading}</span>}
        </div>
        <p lang="zh-Hant" className="rd-brief-text">
          {book === "mini" ? (
            <PhoneticText value={definition(candidate)} />
          ) : (
            definition(candidate)
          )}
        </p>
        <a
          className="rd-brief-credit"
          href={zipLink(candidate.source)}
          {...external}
          title={credit(book, version)}
        >
          教育部《{books[book].title}》· 原表第 {row} 行{" "}
          <ArrowUpRight size={11} />
        </a>
        {sounds.size > 1 && <small>有多个读音，展开核对义项。</small>}
      </div>
    );
  }
  const exact = entry?.provenance?.glosses.filter((g) => g.term === term);
  const gloss = exact?.find((g) => g.kind === "wiki") ?? exact?.[0];
  if (gloss) {
    const ai = gloss.kind === "lesson";
    return (
      <div className="rd-brief" data-origin={gloss.kind}>
        <div className="rd-brief-head">
          <span>{ai ? "墨文 AI 预写" : "社区简释"}</span>
          {gloss.reading}
        </div>
        <p className="rd-brief-text">{gloss.text}</p>
        <a
          className="rd-brief-credit"
          href={ai ? lessonSource(gloss.term) : wikiLink(gloss.head)}
          {...external}
        >
          {ai ? "墨文研读笔记" : "中文维基词典贡献者 · 摘选转简 · CC BY-SA 4.0"}{" "}
          <ArrowUpRight size={11} />
        </a>
      </div>
    );
  }
  const inside = result.entries.find(
    (e) => e.contained && e.source.term.length >= 2 && definition(e),
  );
  const method = entry?.provenance?.method;
  if (entry?.hint && method && (term.length > 6 || !inside)) {
    const lesson = entry.provenance?.glosses.find((g) => g.kind === "lesson");
    return (
      <div className="rd-brief" data-origin={method}>
        <div className="rd-brief-head">
          <span>{methodName(entry)}</span>写作观察
        </div>
        <p className="rd-brief-text">{entry.hint}</p>
        <a
          className="rd-brief-credit"
          href={
            method === "lesson"
              ? lessonSource(lesson?.term ?? entry.text)
              : ruleSource(method)
          }
          {...external}
        >
          查看依据 <ArrowUpRight size={11} />
        </a>
      </div>
    );
  }
  if (inside) {
    const { book, head, row } = inside.source;
    return (
      <div className="rd-brief" data-origin="contained">
        <div className="rd-brief-head">
          <span>仅释句中词</span>
          <b>「{head}」</b>
        </div>
        <p lang="zh-Hant" className="rd-brief-text">
          {definition(inside)}
        </p>
        <a
          className="rd-brief-credit"
          href={zipLink(inside.source)}
          {...external}
        >
          教育部《{books[book].title}》· 原表第 {row} 行{" "}
          <ArrowUpRight size={11} />
        </a>
      </div>
    );
  }
  return (
    <p className="rd-faint">
      {result.unavailable.length
        ? "部分辞书未加载，展开可重试。"
        : "未找到整条释义。可换一个更短的词查询。"}
    </p>
  );
}

export function FullNote({
  children,
  label = "完整注解",
}: {
  children: React.ReactNode;
  label?: string;
}) {
  return (
    <details className="rd-full">
      <summary>
        {label}
        <ChevronDown size={16} />
      </summary>
      {children}
    </details>
  );
}

export function DictionarySearch({
  term,
  result,
  retry,
  onSearch,
  suggested,
}: Props & { term: string; suggested?: string }) {
  return (
    <div className="rd-note rd-standalone">
      <div className="rd-summary">
        <LibraryBig size={16} /> 四部辞书 · 本机检索
      </div>
      <form
        className="rd-find"
        onSubmit={(e) => {
          e.preventDefault();
          const word = String(
            new FormData(e.currentTarget).get("term") ?? "",
          ).trim();
          if (word) onSearch(word);
        }}
      >
        <Search size={15} />
        <input
          key={term}
          type="search"
          aria-label="查询辞书词目"
          name="term"
          defaultValue={term}
          maxLength={100}
          placeholder="输入简体或繁体词语"
        />
        <button>查词</button>
      </form>
      {!term && (
        <div className="rd-related">
          {[
            ...new Set([
              ...(suggested && suggested.length <= 12 ? [suggested] : []),
              "踟蹰",
              "一毛不拔",
              "塞翁失马",
              "墨",
            ]),
          ].map((word) => (
            <button key={word} onClick={() => onSearch(word)}>
              {word}
            </button>
          ))}
        </div>
      )}
      {term ? (
        <>
          <h3>{term}</h3>
          <BriefMeaning result={result} term={term} />
          <FullNote key={term}>
            <DictionaryLayers
              key={term}
              result={result}
              retry={retry}
              onSearch={onSearch}
            />
          </FullNote>
        </>
      ) : (
        <p className="rd-faint">
          输入词语或选择示例，就能对读释义、典故、用例和近义词。查询不会改动书中划线。
        </p>
      )}
      <details className="rd-footnote">
        <summary>版本、署名与使用说明</summary>
        <p>
          简繁匹配只用于查找。辞书文字、注音和编辑标记保留发布版原貌。每条可查官方工作表和行号。
          <a href={publicSite + "index.html"} {...external}>
            公众授权网
          </a>
        </p>
        {bookKeys.map((k) => (
          <div key={k}>
            <b>
              《{books[k].title}》 · {books[k].rows.toLocaleString()} 行
            </b>
            <License book={k} />
          </div>
        ))}
      </details>
    </div>
  );
}
