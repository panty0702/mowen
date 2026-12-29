import { seed, type Workspace } from "./workspace";
import {
  emptyStudy,
  type LearningCard,
  type WordStudy,
} from "./creative-library";
import { vocabularySamples } from "./vocabulary-samples";
import type { SourceText } from "./vocabulary";
import { simple, sceneMatch, type LabScope, type Capture } from "./word-scenes";
import { scanWords, wordIndex } from "./reading-index";

export type LabSource = SourceText & {
  chapters?: { start: number; title: string; skip?: number }[];
};
export type Corpus = {
  anchor?: Capture;
  refs: LabSource[];
  drafts: LabSource[];
  general?: LabSource;
  muted: string[];
  custom: string[];
  names: string[];
};
const seeds = new Set(
  seed.novels.flatMap((n) => n.chapters.map((c) => c.content).filter(Boolean)),
);
export const untouched = (body: string) => !body.trim() || seeds.has(body);
export function manuscripts(novels: Workspace["novels"]) {
  const drafts: LabSource[] = [];
  for (const n of novels) {
    if (n.chapters.every((c) => untouched(c.content))) continue;
    let start = 0;
    const chapters = n.chapters.map((c) => {
      const v = {
        start,
        title: c.title,
        skip: seeds.has(c.content) ? c.content.length : undefined,
      };
      start += c.content.length + 1;
      return v;
    });
    drafts.push({
      id: "draft:" + n.id,
      title: n.title,
      text: n.chapters.map((c) => c.content).join("\n"),
      chapters,
    });
  }
  return drafts;
}
export function sourceOptions(
  novels: Workspace["novels"],
  booksIn: NonNullable<Workspace["library"]>["books"] | undefined,
) {
  const books = (booksIn ?? []).map((b) => ({
    id: "book:" + b.id,
    title: b.title,
    text: b.text,
  }));
  const names = [
    ...new Set(
      novels
        .flatMap((n) => n.characters.map((c) => c.name.trim()))
        .filter((n) => n.length > 1),
    ),
  ];
  return {
    books,
    demos: vocabularySamples,
    drafts: manuscripts(novels),
    names,
  };
}
export function initialScope(
  options: ReturnType<typeof sourceOptions>,
  selected: string[],
  trial?: boolean,
): LabScope {
  const kind =
    trial || !options.books.length || selected[0]?.startsWith("demo-")
      ? "demos"
      : "books";
  const all = options[kind].map((s) => s.id),
    chosen = all.filter((id) => selected.includes(id));
  return {
    books: !trial && chosen.length ? chosen : all,
    novel:
      !trial &&
      selected.length === 1 &&
      options.drafts.some((d) => d.id === selected[0])
        ? selected[0]
        : "",
    general: "",
  };
}
export function selectCorpus(
  options: ReturnType<typeof sourceOptions>,
  scope: LabScope,
  study: WordStudy,
): Corpus {
  const general = options.books.find((b) => b.id === scope.general);
  const refs = [...options.books, ...options.demos].filter(
    (b) => scope.books.includes(b.id) && b.id !== general?.id,
  );
  return {
    refs,
    drafts: options.drafts.filter((s) => !scope.novel || s.id === scope.novel),
    general,
    names: options.names,
    custom: study.custom,
    muted: study.ignored,
  };
}
export function newCard(word: string): LearningCard {
  return {
    word,
    added: new Date().toISOString(),
    level: 0,
    labels: [],
    exercises: [],
  };
}
export const allWords = (study: WordStudy) => [
  ...new Set([
    ...study.learning.map((c) => c.word),
    ...study.saved.map((c) => c.word),
  ]),
];
export function editCard(
  study: WordStudy,
  word: string,
  fn: (card: LearningCard) => LearningCard,
) {
  const old = study.learning.find((c) => c.word === word);
  const next = fn(old ?? newCard(word));
  return {
    ...study,
    learning: old
      ? study.learning.map((c) => (c === old ? next : c))
      : [next, ...study.learning],
  };
}
// Record when we *observed* a use. Actual usage is recomputed from the
// current chapter text, so deleted passages can never remain as live proof.
export function noteUsage(study: WordStudy, words: string[], when: string) {
  const wanted = new Set(words);
  const known = new Set(study.learning.map((c) => c.word));
  let changed = false;
  const learning = study.learning.map((c) => {
    if (c.firstUse || !wanted.has(c.word)) return c;
    changed = true;
    return { ...c, firstUse: when };
  });
  for (const s of study.saved)
    if (wanted.has(s.word) && s.word.length <= 256 && !known.has(s.word)) {
      known.add(s.word);
      changed = true;
      learning.push({ ...newCard(s.word), material: s, firstUse: when });
    }
  return changed ? { ...study, learning } : study;
}
export function pendingUses(study: WordStudy = emptyStudy) {
  const previous = new Set(
    study.learning.filter((c) => c.firstUse).map((c) => c.word),
  );
  return allWords(study).filter(
    (w) => !previous.has(w) && w.trim() && w.length <= 256,
  );
}
export function seenWords(words: string[], chapters: string[]) {
  if (!words.length) return [];
  const keys = new Set(words.map(simple));
  const short = wordIndex([...keys].filter((w) => w.length <= 90));
  const long = [...keys].filter((w) => w.length > 90);
  const hits = new Set<string>();
  for (const text of chapters) {
    if (untouched(text)) continue;
    const normalized = simple(text);
    scanWords(normalized, short, (word, at) => {
      if (sceneMatch(normalized, at, word)) hits.add(word);
    });
    for (const word of long) if (normalized.includes(word)) hits.add(word);
    if (hits.size === keys.size) break;
  }
  return words.filter((w) => hits.has(simple(w)));
}
export function learningStage(card: LearningCard | undefined, used: number) {
  return used ? 3 : (card?.level ?? 0);
}
export function checkImitation(
  word: string,
  text: string,
  originals: string[],
) {
  const clean = (s: string) => simple(s).replace(/[\s\p{P}…]/gu, "");
  const a = clean(text),
    b = clean(word);
  if (!a || !b || !a.includes(b))
    return "这次试着把「" + word + "」写进句子里。";
  if (a.length <= b.length + 1) return "再补一点情境，写成一句自己的话。";
  if (
    originals.some((s) => {
      const x = clean(s);
      return x === a || (a.length >= 6 && x.includes(a));
    })
  )
    return "和示例相同，试着换个人物、动作或处境。";
  return "";
}
