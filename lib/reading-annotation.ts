import type { Excerpt } from "./creative-library";
import type { SourceText } from "./vocabulary";
import { passage, wikiLink } from "./reading-guides";
import type { ReadingHit } from "./reading-index";
import { relatedExamples, exampleLink } from "./reading-passages";
import {
  dictionaryCitation,
  lessonSource,
  ruleSource,
  modelSource,
  books,
  type Lookup,
} from "./reading-authority";
import {
  contextFor,
  position,
  type Snippet,
  type LocationIndex,
} from "./reading-text";

export type Explanation = Omit<Excerpt, "id" | "note" | "createdAt">;
const trimPunctuation = (s: string) =>
  s.replace(
    /^[\s，。、；：！？：“”‘’「」『』"'.,!?:;—…]+|[\s，。、；：！？：“”‘’「」『』"'.,!?:;—…]+$/gu,
    "",
  );

// Short, inspectable observations about the selected wording. Never invent
// definitions or infer historical provenance from style or the book's filename.
function observation(text: string, context: string) {
  const core = trimPunctuation(text);
  const line = core.length > 7 ? core : context;
  const contrast = line.match(
    /(偏偏|偏又|反倒|倒是|反而|竟然|居然|可是|然而|却|竟)/u,
  );
  if (contrast) {
    const parts = line
      .slice(0, contrast.index)
      .split(/[，。！？、：；\n]/u)
      .map(trimPunctuation)
      .filter(Boolean);
    const subject =
      parts.length > 1 && parts.at(-1)!.length <= 3 ? parts.pop()! : "";
    const before = (parts.at(-1) ?? "")
      .slice(-20)
      .replaceAll("「", "‘")
      .replaceAll("」", "’");
    const after =
      subject +
      trimPunctuation(line.slice(contrast.index! + contrast[0].length))
        .split(/[，。！？、：；\n]/u)[0]
        .slice(0, 18);
    if (before && after)
      return (
        "「" +
        contrast[0] +
        "」让预期转了向。先读「" +
        before +
        "」，再读「" +
        after +
        "」，后半句出乎意料的地方在哪里？"
      );
  }
  const simile = line.match(
    /(?:好像|宛如|仿佛|犹如|如同|像是|像)([^，。；！？“”\n]{2,18})/u,
  );
  if (simile)
    return (
      "「" +
      simile[0] +
      "」引出了一个可供比较的形象。留意人物或事物和「" +
      simile[1] +
      "」相像的是形状、动作，还是感觉。"
    );
  const halves = line
    .split(/[，、；,;。！？\n]/u)
    .map(trimPunctuation)
    .filter(Boolean);
  for (let i = 1; i < halves.length; i++) {
    const a = halves[i - 1],
      b = halves[i];
    if (a.length > 24 || b.length > 24 || a.length < 3 || b.length < 3)
      continue;
    let common = 0;
    while (common < Math.min(a.length, b.length) && a[common] === b[common])
      common++;
    if (common > 0 && common < Math.min(a.length, b.length))
      return (
        "两处都从「" +
        a.slice(0, common) +
        "」起笔。比较后面的「" +
        a.slice(common) +
        "」和「" +
        b.slice(common) +
        "」，重复的句首把变化留在了后半句。"
      );
    if (a.length === b.length)
      return (
        "「" +
        a +
        "」和「" +
        b +
        "」各有 " +
        [...a].length +
        " 字。把两句同一位置的词对起来读，看看哪些互相呼应，哪些彼此相反。"
      );
  }
  const echo = core.match(
    /([\u3400-\u9fff])\1([\u3400-\u9fff])\2|([\u3400-\u9fff]{2})\3|([\u3400-\u9fff])\4/u,
  );
  if (echo)
    return (
      "「" + echo[0] + "」有叠音。把重复的部分收短再读，比较语速和声音的轻重。"
    );
  if (/[？?][”」』]?\s*$/u.test(text))
    return "句尾收在问号上。把这句改成肯定句，再比较说话人的把握和留给对方的回应空间。";
  if (halves.length >= 2) {
    const a = halves[0],
      b = halves[halves.length - 1];
    if (a.length >= b.length * 2 && b.length < 13)
      return (
        "开头铺开了 " +
        [...a].length +
        " 字，收尾只留「" +
        b +
        "」。这个停顿让短句的分量更重。"
      );
    return (
      "这句话从「" +
      a.slice(0, 12) +
      "」写到「" +
      b.slice(-12) +
      "」。试着调换两处的先后，比较哪一处更值得留到句尾。"
    );
  }
  const at = context.indexOf(text);
  if (at >= 0 && core.length <= 10) {
    const left = context
      .slice(0, at)
      .split(/[，。！？、：；\s“”]/u)
      .pop()
      ?.slice(-6);
    const right = context
      .slice(at + text.length)
      .split(/[，。！？、：；\s“”]/u)[0]
      .slice(0, 6);
    if (left || right)
      return (
        "连起来读「" +
        (left || "") +
        text +
        (right || "") +
        "」。试着给「" +
        core +
        "」换一个更常用的说法，比较动作的轻重或人物的语气。"
      );
  }
  return (
    "把「" +
    core.slice(-16) +
    "」放在另一种人物或场景里试写，记下你最想保留的语气。"
  );
}

function lookup(text: string, hits: Map<string, ReadingHit>) {
  const core = trimPunctuation(text);
  const exact = hits.get(text) || hits.get(core);
  if (exact?.meaning) return [exact];
  // Greedy phrase matches before individual words. Cap work per selection.
  const related: ReadingHit[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < core.length; i++) {
    for (let size = Math.min(40, core.length - i); size >= 2; size--) {
      const hit = hits.get(core.slice(i, i + size));
      if (!hit?.meaning || (!hit.kind && !hit.use)) continue;
      if (!seen.has(hit.word)) {
        related.push(hit);
        seen.add(hit.word);
      }
      i += size - 1;
      break;
    }
  }
  const priority = (h: ReadingHit) =>
    Number(!!h.classic) * 8 +
    Number(!!h.use) * 4 +
    Number(!!h.kind) * 2 +
    Number(h.word.length >= 4);
  return related.sort((a, b) => priority(b) - priority(a)).slice(0, 3);
}
export function explain(
  source: SourceText,
  index: LocationIndex,
  span: Snippet,
  hits: Map<string, ReadingHit>,
  lookupResult?: Lookup,
): Explanation {
  const context = contextFor(source.text, span);
  const core = trimPunctuation(span.text);
  const match = hits.get(span.text) ?? hits.get(core);
  const entries = lookup(span.text, hits);
  const exact = !!match?.meaning;
  const notes = entries.map((h) =>
    [!exact ? "「" + h.word + "」" : "", h.reading, h.meaning]
      .filter(Boolean)
      .join("  "),
  );
  const sample = entries.find((e) => e.classic);
  const hint = match?.use || observation(span.text, context);
  const glosses: NonNullable<Excerpt["provenance"]>["glosses"] = [];
  for (const h of entries) {
    if (h.lesson) {
      glosses.push({
        kind: "lesson",
        term: h.word,
        head: h.word,
        reading: h.reading || "",
        text: h.meaning,
      });
    }
    const community = h.community ?? h;
    if (community.wiki && wikiLink(community.wiki)) {
      glosses.push({
        kind: "wiki",
        term: h.word,
        head: community.wiki,
        reading: community.reading || "",
        text: community.meaning,
      });
    }
  }
  const examples = relatedExamples(span.text, hits);
  for (const e of lookupResult?.examples ?? []) {
    if (!examples.some((x) => x.file === e.file && x.line === e.line))
      examples.push(e);
  }
  return {
    sourceId: source.id,
    title: source.title,
    ...span,
    location: position(index, span.start),
    context,
    meaning: notes.length ? (exact ? "" : "句中词义\n") + notes.join("\n") : "",
    hint,
    classic: sample?.classic || "",
    examples,
    references: [
      ...new Set(glosses.filter((g) => g.kind === "wiki").map((g) => g.head)),
    ],
    provenance: {
      method:
        match?.lesson && match?.use ? "lesson" : match?.use ? "lead" : "rule",
      glosses,
      dictionaries: (lookupResult?.entries ?? []).map((e) => e.source),
      unavailable: lookupResult?.unavailable ?? [],
    },
  };
}

const communityCredit =
  "中文维基词典贡献者 · 摘选并转简 · CC BY-SA 4.0 https://creativecommons.org/licenses/by-sa/4.0/";
export function aiCredit(e: Explanation) {
  const ai = e.interpretation;
  return ai
    ? "本机 AI · " +
        ai.model +
        " · " +
        ai.bytes +
        " 字节 · " +
        ai.engine +
        " · " +
        ai.createdAt +
        " · " +
        ai.prompt +
        " " +
        modelSource
    : "";
}
export function methodName(e: Explanation) {
  return !e.provenance
    ? "旧版记录，生成方式未注明"
    : e.provenance.method === "lesson"
      ? "墨文 AI 预写"
      : "墨文 · 本地规则";
}
export function noteLabel(e: Pick<Excerpt, "note" | "noteBy">) {
  return e.note && !e.noteBy ? "旧版批注（作者未记录）" : "我的批注";
}
export function citeGlosses(e: Explanation, kind: "wiki" | "lesson") {
  return (e.provenance?.glosses ?? [])
    .filter((g) => g.kind === kind)
    .map(
      (g) =>
        "「" +
        g.term +
        "」 " +
        [g.reading, g.text].filter(Boolean).join("  ") +
        "\n" +
        (g.kind === "wiki" ? wikiLink(g.head) : lessonSource(g.term)),
    )
    .join("\n");
}
function sourceFields(e: Excerpt) {
  const ref = passage(e.classic);
  const oldLinks = e.references.map(wikiLink).filter(Boolean);
  const wiki = citeGlosses(e, "wiki");
  const lesson = citeGlosses(e, "lesson");
  const ai = e.interpretation;
  const supplement = e.provenance;
  const refs = supplement?.dictionaries ?? [];
  const sources = [
    wiki || oldLinks.length ? communityCredit + "\n" + oldLinks.join("\n") : "",
    ...new Set(
      (supplement?.glosses ?? [])
        .filter((g) => g.kind === "lesson")
        .map((g) => "墨文 AI 预写 · " + lessonSource(g.term)),
    ),
    ref ? "AI 预写故事 · " + lessonSource(e.classic, true) : "",
    supplement && supplement.method !== "lesson"
      ? "本地规则 · " + ruleSource(supplement.method)
      : "",
    !supplement ? "旧版摘录，未逐条标记来源" : "",
  ]
    .filter(Boolean)
    .join("\n");
  return {
    摘录: e.text,
    参考书: e.title,
    书中位置: e.location,
    原句与上下文: e.context,
    "社区简释（摘选并转简）": wiki,
    "AI 预写词义": lesson,
    典籍用例: e.examples
      .map(
        (x) =>
          x.title + " · L" + x.line + "\n" + x.quote + "\n" + exampleLink(x),
      )
      .join("\n"),
    "典故线索（AI 预写）": ref
      ? [ref.title, ref.detail, ref.url].join("\n")
      : "",
    补充材料来源: sources,
    "辞书原文定位（按版本查原表）": refs.map(dictionaryCitation).join("\n\n"),
    未成功加载的辞书:
      supplement?.unavailable.map((k) => books[k].title).join("、") ?? "",
    写作观察来源: methodName(e),
    写作观察: e.hint,
    "AI 语境解读": ai?.analysis ?? "",
    "AI 写作启发": ai?.writing ?? "",
    "AI 模型、时间与方法": aiCredit(e),
    "AI 练习示范": e.studyExample
      ? "《" + e.title + "》随附练习册 · AI 预写\n" + e.studyExample
      : "",
    "旧版释义（来源未分层）": supplement ? "" : e.meaning,
    批注标记: noteLabel(e),
    批注: e.note,
    摘录时间: e.createdAt,
    原句来源: e.sourceId.startsWith("demo-")
      ? "墨文示例 · AI 预写"
      : e.sourceId.startsWith("draft:")
        ? "我的正文"
        : "参考原文",
    本机文本编号: e.sourceId,
  };
}
// Export locators only for the official editions. A detached CSV must not
// become a partial copy of an entry, missing fields or the terms of use.
export function excerptRows(items: Excerpt[]) {
  const data = items.map(sourceFields);
  if (!data.length) return [];
  return [Object.keys(data[0]), ...data.map((e) => Object.values(e))];
}
export function transferText(e: Explanation, saved?: Excerpt) {
  const other = sourceFields({
    ...e,
    id: "",
    note: saved?.note ?? "",
    noteBy: saved?.noteBy,
    createdAt: saved?.createdAt ?? "",
  });
  // Transfer complete references before supplementary text. Never cut an
  // attribution or a URL in the middle to fit the material card.
  const parts = [e.text, "《" + e.title + "》 · " + e.location];
  const candidates = [
    ["辞书原文定位", other["辞书原文定位（按版本查原表）"]],
    ["补充材料来源", other.补充材料来源],
    [other.批注标记, other.批注],
    ["AI 解读来源", other["AI 模型、时间与方法"]],
    ["AI 语境解读", other["AI 语境解读"]],
    ["AI 写作启发", other["AI 写作启发"]],
    ["AI 练习示范", other["AI 练习示范"]],
    [other.写作观察来源, other.写作观察],
    ["AI 预写词义", other["AI 预写词义"]],
    ["社区简释（摘选并转简）", other["社区简释（摘选并转简）"]],
    ["典籍用例", other.典籍用例],
    ["典故线索（AI 预写）", other["典故线索（AI 预写）"]],
    ["旧版释义（来源未分层）", other["旧版释义（来源未分层）"]],
  ];
  for (const [label, value] of candidates) {
    if (!value) continue;
    if (parts.join("\n").length + label.length + value.length > 5950) {
      parts.push("其余内容请在原文研读中查看。");
      break;
    }
    parts.push("【" + label + "】" + value);
  }
  return parts.join("\n");
}
