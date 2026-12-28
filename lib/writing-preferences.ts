import { z } from "zod";

export const ContextPreferencesSchema = z.object({
  world: z.boolean().default(true),
  outline: z.boolean().default(true),
  memories: z.boolean().default(true),
  previous: z.boolean().default(true),
  manuscript: z.boolean().default(true),
  referenceStyle: z.boolean().default(true),
  characters: z.enum(["auto", "manual"]).default("auto"),
  characterIds: z.array(z.string()).default([]),
  facts: z.enum(["auto", "manual"]).default("auto"),
  factIds: z.array(z.string()).default([]),
});
export const WritingRulesSchema = z.object({
  pov: z
    .enum(["沿用正文", "第一人称", "第三人称有限视角", "全知视角"])
    .default("沿用正文"),
  guidelines: z.string().max(1500).default(""),
  avoid: z.string().max(1200).default(""),
});
export const PromptRecipeSchema = z.object({
  id: z.string(),
  name: z.string().trim().min(1).max(60),
  tool: z.string(),
  prompt: z.string().trim().min(1).max(1800),
});
export type ContextPreferences = z.infer<typeof ContextPreferencesSchema>;
export type PromptRecipe = z.infer<typeof PromptRecipeSchema>;
export const recipeSeeds: PromptRecipe[] = [
  {
    id: "builtin-emotion",
    name: "情绪潜台词",
    tool: "emotion",
    prompt:
      "为《{{书名}}》的{{章节名}}增强情绪，目标约{{目标字数}}字。以当前选段为优先对象；没有选段则处理本章。用动作、停顿和言不由衷的对话表达情绪，保留事件顺序与人物动机，不直接堆叠情绪形容词。只输出正文。",
  },
  {
    id: "builtin-opening",
    name: "冲突型开头",
    tool: "opening",
    prompt:
      "为《{{书名}}》写{{章节名}}开头，目标约{{目标字数}}字。先给主角一个当下必须解决的问题，以行动交代身份，让一次选择暴露代价。遵守章纲，避免先介绍世界历史。只输出正文。",
  },
  {
    id: "builtin-hook",
    name: "因果型章末钩子",
    tool: "hook",
    prompt:
      "改写{{章节名}}的结尾。新的悬念必须由本章已发生的事件引出，不能突然引入没有依据的敌人或能力。不以旁白预告未来。保留既有事实，只输出改写后的结尾。",
  },
  {
    id: "builtin-polish",
    name: "克制去套话",
    tool: "humanize",
    prompt:
      "润色《{{书名}}》的选段，没有选段则润色本章。保留专名、事件、信息和叙述视角；减少重复解释与机械转折，用人物可观察的行为替代空泛感叹。遵守 writingRules，不追求规避检测。只输出正文。",
  },
];
export function expandRecipe(prompt: string, values: Record<string, string>) {
  return prompt.replace(/\{\{([^{}]+)\}\}/g, (_, key: string) => {
    if (!Object.hasOwn(values, key)) throw new Error(`未知模板变量：${key}`);
    return values[key];
  });
}
export function phraseFindings(text: string, avoid: string) {
  return [
    ...new Set(
      avoid
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  ]
    .filter((phrase) => text.includes(phrase))
    .map((phrase) => ({ phrase, count: text.split(phrase).length - 1 }));
}
