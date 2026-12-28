import { z } from "zod";
import { EvaluationRecordSchema } from "./creative-library";
import {
  ContextPreferencesSchema,
  WritingRulesSchema,
} from "./writing-preferences";
export const CardSchema = z.object({
  goal: z.string().default(""),
  cast: z.string().default(""),
  scene: z.string().default(""),
  emotion: z.string().default(""),
  foreshadow: z.string().default(""),
  forbidden: z.string().default(""),
  style: z.string().default("自然叙事"),
  words: z.number().int().min(100).max(10000).default(2000),
});
export const ProfileSchema = z.object({
  appearance: z.string().default(""),
  personality: z.string().default(""),
  motivation: z.string().default(""),
  secret: z.string().default(""),
  arc: z.string().default(""),
});
export const ProjectSchema = z.object({
  channel: z.string().default("未设定"),
  platform: z.string().default("未设定"),
  targetWords: z.number().int().min(1000).max(10000000).default(300000),
  mode: z.string().default("AI 辅助"),
  style: z.string().default("自然叙事"),
  voice: z.string().default(""),
  activeStyleId: z.string().default(""),
  contextPreferences: ContextPreferencesSchema.default({}),
  writingRules: WritingRulesSchema.default({}),
  evaluations: z.array(EvaluationRecordSchema).default([]),
  volumes: z
    .array(
      z.object({
        id: z.string(),
        title: z.string(),
        goal: z.string(),
        antagonist: z.string(),
        payoff: z.string(),
      }),
    )
    .default([]),
  facts: z
    .array(
      z.object({
        id: z.string(),
        type: z.enum(["固定设定", "能力体系", "时间线", "伏笔", "人物关系"]),
        title: z.string(),
        content: z.string(),
        chapterId: z.string().default(""),
        targetChapterId: z.string().default(""),
        fromId: z.string().default(""),
        toId: z.string().default(""),
        status: z.enum(["待回收", "已回收"]).default("待回收"),
      }),
    )
    .default([]),
  versions: z
    .array(
      z.object({
        id: z.string(),
        kind: z.enum(["chapter", "outline"]),
        targetId: z.string(),
        title: z.string(),
        text: z.string(),
        outline: z.string().default(""),
        createdAt: z.string(),
      }),
    )
    .default([]),
  generations: z
    .array(
      z.object({
        id: z.string(),
        tool: z.string(),
        label: z.string(),
        chapterId: z.string(),
        instruction: z.string(),
        output: z.string(),
        model: z.string(),
        createdAt: z.string(),
      }),
    )
    .default([]),
  materials: z
    .array(
      z.object({
        id: z.string(),
        title: z.string(),
        category: z.string(),
        content: z.string(),
        source: z.string(),
      }),
    )
    .default([]),
  study: z
    .object({
      title: z.string().default(""),
      source: z.string().default(""),
      text: z.string().default(""),
    })
    .default({}),
  plans: z
    .array(
      z.object({
        id: z.string(),
        date: z.string(),
        chapterId: z.string(),
        words: z.number().min(0),
        done: z.boolean(),
      }),
    )
    .default([]),
  metrics: z
    .array(
      z.object({
        id: z.string(),
        date: z.string(),
        reads: z.number().min(0),
        followers: z.number().min(0),
        comments: z.number().min(0),
        revenue: z.number().min(0),
      }),
    )
    .default([]),
  feedback: z
    .array(
      z.object({
        id: z.string(),
        date: z.string(),
        platform: z.string(),
        content: z.string(),
      }),
    )
    .default([]),
  documents: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
        url: z.string(),
        notes: z.string(),
      }),
    )
    .default([]),
  daily: z.record(z.number()).default({}),
  updatedAt: z.string().default(""),
});
export type Project = z.infer<typeof ProjectSchema>;
export type WritingCard = z.infer<typeof CardSchema>;
export const platforms = [
  "未设定",
  "番茄",
  "起点",
  "晋江",
  "七猫",
  "知乎盐选",
  "LOFTER",
  "其他",
];
export const styles = [
  "自然叙事",
  "快节奏爽文",
  "细腻情感",
  "轻松幽默",
  "悬疑克制",
  "热血燃向",
  "古典雅致",
  "作者本人文风",
];
export function localDay(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
export function project(n: { project?: Project }): Project {
  return n.project ?? ProjectSchema.parse({});
}
export function safeDocumentUrl(value: string) {
  try {
    const u = new URL(value);
    return ["http:", "https:"].includes(u.protocol) &&
      !u.username &&
      !u.password
      ? u.href
      : null;
  } catch {
    return null;
  }
}
