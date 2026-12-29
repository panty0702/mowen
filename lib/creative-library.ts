import { z } from "zod";
import { PromptRecipeSchema } from "./writing-preferences";

export const SettingDraftSchema = z.object({
  world: z.string().max(16000),
  characters: z
    .array(
      z.object({
        name: z.string().min(1).max(80),
        role: z.string().max(120),
        description: z.string().max(2000),
        appearance: z.string().max(1000).default(""),
        personality: z.string().max(1000).default(""),
        motivation: z.string().max(1000).default(""),
        secret: z.string().max(1000).default(""),
        arc: z.string().max(1000).default(""),
      }),
    )
    .max(20),
  rules: z
    .array(
      z.object({ title: z.string().max(100), content: z.string().max(2000) }),
    )
    .max(30),
  questions: z.array(z.string().max(500)).max(12).default([]),
});
export type SettingDraft = z.infer<typeof SettingDraftSchema>;
export const StyleDraftSchema = z.object({
  name: z.string().min(1).max(100),
  summary: z.string().max(3000),
  narration: z.string().max(2000),
  language: z.string().max(2000),
  pacing: z.string().max(2000),
  emotion: z.string().max(2000),
  dialogue: z.string().max(2000),
  suitableFor: z.string().max(2000),
  avoid: z.string().max(2000),
  writingPrompt: z.string().min(1).max(5000),
  rewritePrompt: z.string().min(1).max(5000),
});
export const StyleProfileSchema = StyleDraftSchema.extend({
  id: z.string(),
  bookId: z.string(),
  sourceTitle: z.string(),
  createdAt: z.string(),
});
export type StyleProfile = z.infer<typeof StyleProfileSchema>;
export const EvaluationSchema = z.object({
  summary: z.string().max(5000),
  strengths: z.array(z.string().max(1000)).max(10),
  scores: z.object({
    logic: z.number().min(0).max(100),
    continuity: z.number().min(0).max(100),
    motivation: z.number().min(0).max(100),
    emotion: z.number().min(0).max(100),
    detail: z.number().min(0).max(100),
    pacing: z.number().min(0).max(100),
  }),
  issues: z
    .array(
      z.object({
        severity: z.enum(["高", "中", "低"]),
        category: z.string().max(100),
        chapterId: z.string(),
        quote: z.string().max(1500),
        problem: z.string().max(2000),
        suggestion: z.string().max(2000),
        certainty: z.enum(["原文依据", "待作者确认"]),
      }),
    )
    .max(50),
  priorities: z.array(z.string().max(1000)).max(12),
});
export const EvaluationRecordSchema = z.object({
  id: z.string(),
  createdAt: z.string(),
  sourceHash: z.string(),
  scope: z.string(),
  model: z.string(),
  report: EvaluationSchema,
});
// A snapshot keeps the quote useful when the source is edited or removed.
// Store reference keys only. External URLs are constructed from trusted origins.
export const dictionaryIds = ["revised", "concised", "idioms", "mini"] as const;
const SourceRow = z.object({
  book: z.enum(dictionaryIds),
  version: z.string().regex(/^\d{4}_\d{8}$/),
  row: z.number().int().min(2).max(1000000),
  head: z.string().min(1).max(200),
  term: z.string().min(1).max(1000),
});
export type DictionarySource = z.infer<typeof SourceRow>;
const ReadingAI = z.object({
  model: z.string().min(1).max(180),
  engine: z.literal("wllama-4.1.0"),
  prompt: z.literal("reading-1"),
  createdAt: z.string().max(48),
  analysis: z.string().min(1).max(1200),
  writing: z.string().min(1).max(1200),
  bytes: z.number().int().positive(),
});
export type ReadingInterpretation = z.infer<typeof ReadingAI>;
const ExcerptSchema = z.object({
  id: z.string(),
  sourceId: z.string(),
  title: z.string(),
  start: z.number().int().min(0),
  text: z.string().min(1).max(1000),
  context: z.string(),
  location: z.string(),
  meaning: z.string(),
  hint: z.string(),
  classic: z.string(),
  examples: z
    .array(
      z.object({
        file: z.string(),
        line: z.number().int().positive(),
        title: z.string(),
        quote: z.string(),
      }),
    )
    .max(8)
    .default([]),
  references: z.array(z.string().max(64)).max(8),
  // Missing provenance means the record predates source tracking. Never
  // promote old free text, an imported source name or a model output to a
  // dictionary entry. Only our verified local edition supplies that text.
  provenance: z
    .object({
      method: z.enum(["rule", "lead", "lesson"]),
      glosses: z
        .array(
          z.object({
            term: z.string().min(1).max(100),
            kind: z.enum(["wiki", "lesson"]),
            head: z.string().max(100),
            reading: z.string().max(160),
            text: z.string().max(1000),
          }),
        )
        .max(8),
      dictionaries: z.array(SourceRow).max(256),
      unavailable: z.array(z.enum(dictionaryIds)).max(4),
    })
    .optional(),
  interpretation: ReadingAI.optional(),
  studyExample: z.string().max(3000).optional(),
  noteBy: z.literal("reader").optional(),
  note: z.string().default(""),
  createdAt: z.string(),
});
export type Excerpt = z.infer<typeof ExcerptSchema>;
const SavedWordSchema = z.object({
  word: z.string(),
  category: z.string(),
  example: z.string(),
  title: z.string(),
  note: z.string().default(""),
  sourceId: z.string().optional(),
  start: z.number().int().nonnegative().optional(),
  origin: z
    .enum(["reference", "manuscript", "sample", "dictionary", "ai", "reader"])
    .optional(),
  dictionary: SourceRow.optional(),
  location: z.string().optional(),
  actual: z.string().optional(),
  sceneLine: z.number().int().positive().optional(),
});
export type SavedWord = z.infer<typeof SavedWordSchema>;
const LearningCardSchema = z.object({
  word: z.string().min(1).max(256),
  level: z.union([z.literal(0), z.literal(1), z.literal(2)]).default(0),
  added: z.string().max(48),
  material: SavedWordSchema.optional(),
  firstUse: z.string().max(48).optional(),
  draft: z.string().max(6000).optional(),
  labels: z.array(z.string().min(1).max(32)).default([]),
  exercises: z
    .array(
      z.object({
        id: z.string().min(1).max(100),
        text: z.string().min(1).max(6000),
        date: z.string().max(48),
      }),
    )
    .default([]),
});
export type LearningCard = z.infer<typeof LearningCardSchema>;
const WordStudySchema = z.object({
  learning: z.array(LearningCardSchema).default([]),
  excerpts: z.array(ExcerptSchema).default([]),
  bookmarks: z
    .array(
      z.object({
        sourceId: z.string(),
        start: z.number().int().min(0),
      }),
    )
    .default([]),
  selected: z.array(z.string()).default([]),
  shelves: z.array(z.string().trim().min(1).max(32)).default([]),
  asNames: z.array(z.string().min(1).max(90)).default([]),
  asWriting: z.array(z.string().min(1).max(90)).default([]),
  custom: z.array(z.string()).default([]),
  ignored: z.array(z.string()).default([]),
  saved: z.array(SavedWordSchema).default([]),
});
export type WordStudy = z.infer<typeof WordStudySchema>;
export const emptyStudy: WordStudy = WordStudySchema.parse({});

export function mergeStudy(
  current?: WordStudy,
  incoming?: WordStudy,
  sources = new Map<string, string>(),
): WordStudy | undefined {
  if (!incoming) return current;
  current ??= emptyStudy;
  const same = new Set(current.saved.map((s) => s.word));
  const remap = (id: string) => sources.get(id) ?? id;
  const existing = new Set(current.bookmarks.map((b) => b.sourceId));
  const key = (entry: Excerpt) =>
    JSON.stringify([entry.sourceId, entry.start, entry.text, entry.note]);
  const known = new Set(current.excerpts.map(key));
  const cards = new Map<string, LearningCard>();
  const mapSaved = (s: SavedWord) =>
    s.sourceId ? { ...s, sourceId: remap(s.sourceId) } : s;
  const added = (incoming.learning ?? []).map((c) =>
    c.material ? { ...c, material: mapSaved(c.material) } : c,
  );
  for (const c of [...(current.learning ?? []), ...added]) {
    const other = cards.get(c.word);
    if (!other) {
      cards.set(c.word, c);
      continue;
    }
    const exercises = [...other.exercises];
    for (const ex of c.exercises) {
      if (
        exercises.some(
          (item) =>
            (item.id === ex.id || item.date === ex.date) &&
            item.text === ex.text,
        )
      )
        continue;
      exercises.push(
        exercises.some((item) => item.id === ex.id)
          ? { ...ex, id: crypto.randomUUID() }
          : ex,
      );
    }
    cards.set(c.word, {
      ...other,
      material: other.material ?? c.material,
      draft: other.draft || c.draft,
      level: other.level > c.level ? other.level : c.level,
      labels: [...new Set([...other.labels, ...c.labels])],
      exercises,
      firstUse: [other.firstUse, c.firstUse].filter(Boolean).sort()[0],
    });
  }
  return {
    ...current,
    learning: [...cards.values()],
    shelves: [
      ...new Set([...(current.shelves ?? []), ...(incoming.shelves ?? [])]),
    ],
    asNames: [
      ...new Set([
        ...(current.asNames ?? []),
        ...(incoming.asNames ?? []).filter(
          (w) => !current.asWriting?.includes(w),
        ),
      ]),
    ],
    asWriting: [
      ...new Set([
        ...(current.asWriting ?? []),
        ...(incoming.asWriting ?? []).filter(
          (w) => !current.asNames?.includes(w),
        ),
      ]),
    ],
    bookmarks: [
      ...current.bookmarks,
      ...incoming.bookmarks
        .map((b) => ({ ...b, sourceId: remap(b.sourceId) }))
        .filter((b) => !existing.has(b.sourceId)),
    ],
    excerpts: [
      ...current.excerpts,
      ...incoming.excerpts
        .map((e) => ({
          ...e,
          id: crypto.randomUUID(),
          sourceId: remap(e.sourceId),
        }))
        .filter((e) => !known.has(key(e))),
    ],
    custom: [...new Set([...current.custom, ...incoming.custom])],
    ignored: [...new Set([...current.ignored, ...incoming.ignored])],
    saved: [
      ...current.saved,
      ...incoming.saved.filter((s) => !same.has(s.word)).map(mapSaved),
    ],
  };
}
export const LibrarySchema = z.object({
  wordStudy: WordStudySchema.optional(),
  recipes: z.array(PromptRecipeSchema).default([]),
  books: z
    .array(
      z.object({
        id: z.string(),
        title: z.string(),
        source: z.string().default(""),
        shelf: z.string().trim().max(32).optional(),
        text: z.string().max(3000000),
        notes: z.array(z.string()).default([]),
        createdAt: z.string(),
      }),
    )
    .default([]),
  styles: z.array(StyleProfileSchema).default([]),
  ideas: z
    .array(
      z.object({
        id: z.string(),
        title: z.string(),
        text: z.string(),
        tags: z.string().default(""),
        draft: SettingDraftSchema.optional(),
        createdAt: z.string(),
        updatedAt: z.string(),
      }),
    )
    .default([]),
});
export type CreativeLibrary = z.infer<typeof LibrarySchema>;
export function library(data: { library?: CreativeLibrary }): CreativeLibrary {
  return data.library || LibrarySchema.parse({});
}

// Chunk boundaries retain every character; no silent sampling of a whole book.
export function splitDocument(text: string, limit = 12000): string[] {
  const chunks: string[] = [];
  let start = 0;
  while (start < text.length) {
    let end = Math.min(start + limit, text.length);
    if (end < text.length) {
      const boundary = text.lastIndexOf("\n", end);
      if (boundary > start + limit / 2) end = boundary + 1;
    }
    chunks.push(text.slice(start, end));
    start = end;
  }
  return chunks;
}
export async function readTextDocument(file: File) {
  if (!/\.(txt|md)$/i.test(file.name))
    throw new Error("请选择 TXT 或 Markdown 文本文件");
  if (file.size > 15000000) throw new Error("文件不能超过 15 MB");
  const bytes = await file.arrayBuffer();
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    text = new TextDecoder("gb18030").decode(bytes);
  }
  text = text.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  if (!text.trim()) throw new Error("文件中没有可分析的文字");
  if (text.length > 3000000)
    throw new Error("单本书最多支持 300 万字符，请按卷拆分上传");
  if (text.includes("\u0000"))
    throw new Error("文件不是可识别的文本，请另存为 UTF-8 TXT");
  return text;
}
export const SETTINGS_PROMPT = `输出严格 JSON，不加 Markdown：{"world":"世界背景、规则、势力、能力代价","characters":[{"name":"姓名","role":"身份","description":"小传","appearance":"外貌","personality":"性格","motivation":"动机","secret":"秘密","arc":"成长弧光"}],"rules":[{"title":"规则名","content":"具体规则"}],"questions":["需要作者确认的设定"]}。从作者原始想法建立自洽且可扩展的小说设定，保留原文约束，新增构思必须在 questions 标注为建议。最多 12 个人物。只生成用户指定的人物或世界观时，另一部分返回空数组或空字符串。`;
export const STYLE_PROMPT = `输出严格 JSON，不加 Markdown：{"name":"风格名称","summary":"整体风格","narration":"视角与叙事距离","language":"句式、词汇、意象","pacing":"节奏与场景转换","emotion":"情感表现手法","dialogue":"对话特点","suitableFor":"适用题材和场景","avoid":"禁忌与不适用场景","writingPrompt":"可直接用于辅助原创写作的提示词模板","rewritePrompt":"可直接用于润色的提示词模板"}。归纳跨全书反复出现的技法和变化；样本不足须注明。不复制原句、人物、专有名词或剧情。模板使用 {{chapter_outline}}、{{world}}、{{characters}}、{{current_text}} 作为占位符，写出具体的可执行约束。`;
export const EVALUATION_PROMPT = `输出严格 JSON，不加 Markdown：{"summary":"整体评估","strengths":["优点"],"scores":{"logic":0,"continuity":0,"motivation":0,"emotion":0,"detail":0,"pacing":0},"issues":[{"severity":"高或中或低","category":"逻辑漏洞/设定冲突/人物动机/情感层次/细节质感/节奏/内容边界","chapterId":"原始章节ID","quote":"原文短引，无法确定则空字符串","problem":"具体缺陷与影响","suggestion":"可以执行的修改方案","certainty":"原文依据或待作者确认"}],"priorities":["按优先级排序的修改步骤"]}。分数 0-100，评价当前提供的内容。检查时间线、因果、能力规则、情感递进、人物关系、细节与内容边界；合理区分虚构冲突描写和可能的平台问题，不能编造违禁规则、保证过审或推断作者心理。缺少信息时用待作者确认，不把未知当漏洞。保留章节ID和原文依据。`;
