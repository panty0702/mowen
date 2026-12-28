import type { Excerpt } from "./creative-library";
import type { SourceText } from "./vocabulary";
import { passage, wikiLink } from "./reading-guides";
import type { ReadingHit } from "./reading-index";
import { relatedExamples, exampleLink } from "./reading-passages";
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
  return {
    sourceId: source.id,
    title: source.title,
    ...span,
    location: position(index, span.start),
    context,
    meaning: notes.length ? (exact ? "" : "句中词义\n") + notes.join("\n") : "",
    hint,
    classic: sample?.classic || "",
    examples: relatedExamples(span.text, hits),
    references: [...new Set(entries.flatMap((h) => (h.wiki ? [h.wiki] : [])))],
  };
}

export function excerptRows(items: Excerpt[]) {
  return [
    [
      "摘录",
      "参考书",
      "书中位置",
      "原句与上下文",
      "读音与释义",
      "写作观察",
      "典籍用例或相关故事",
      "文献链接",
      "释义来源",
      "我的批注",
      "摘录时间",
    ],
    ...items.map((e) => {
      const ref = passage(e.classic);
      const links = e.references.map(wikiLink).filter(Boolean);
      return [
        e.text,
        e.title,
        e.location,
        e.context,
        e.meaning,
        e.hint,
        [
          ref ? ref.title + " " + ref.detail : "",
          ...e.examples.map((x) => x.title + " " + x.quote),
        ]
          .filter(Boolean)
          .join("\n"),
        [ref?.url, ...e.examples.map(exampleLink)].filter(Boolean).join("\n"),
        links.length
          ? "中文维基词典贡献者，简释经选取和转简（CC BY-SA 4.0 https://creativecommons.org/licenses/by-sa/4.0/）\n" +
            links.join("\n")
          : e.meaning
            ? "墨文研读笔记"
            : "",
        e.note,
        e.createdAt,
      ];
    }),
  ];
}
