import { z } from "zod";
import { phraseFindings } from "./writing-preferences";
import type { StyleProfile } from "./creative-library";
import { CardSchema, project } from "./project-model";
import { countWords, type Novel, type Chapter } from "./workspace";
export const toolCatalog = [
  {
    id: "chapter",
    label: "生成整章",
    group: "正文生产",
    prompt:
      "依据本章细纲、目标、出场人物和禁忌设定生成完整正文，含起承转合和结尾钩子。只输出正文。",
  },
  {
    id: "continue",
    label: "续写正文",
    group: "正文生产",
    prompt: "紧接当前正文自然续写，避免重述已有段落。只输出新增正文。",
  },
  {
    id: "opening",
    label: "黄金开头",
    group: "正文生产",
    prompt:
      "写出抓人的小说开篇，尽早呈现人物欲望、具体困境和悬念，避免背景说明堆砌。只输出正文。",
  },
  {
    id: "expand",
    label: "局部扩写",
    group: "文字打磨",
    prompt:
      "扩写目标文本，以动作、选择和具体细节增加内容，不增加与主线无关的情节。只输出修改后文本。",
  },
  {
    id: "shorten",
    label: "精简缩写",
    group: "文字打磨",
    prompt:
      "压缩目标文本，保留因果、关键信息与人物声音，删去重复表达。只输出修改后文本。",
  },
  {
    id: "polish",
    label: "润色文字",
    group: "文字打磨",
    prompt:
      "润色目标文本，使语言自然生动，保留原有情节与人物动机。只输出修改后文本。",
  },
  {
    id: "rewrite",
    label: "改写段落",
    group: "文字打磨",
    prompt:
      "重新组织目标文本的叙述和句式，保留事实和情节目标。只输出修改后文本。",
  },
  {
    id: "humanize",
    label: "去 AI 味",
    group: "文字打磨",
    prompt:
      "去除目标文本中的套话、空泛比喻、机械转折和重复句式，用具体动作和感官细节替代概念总结。保持人物声音，不添加新事实。只输出正文。不要承诺规避任何检测。",
  },
  {
    id: "dialogue",
    label: "对话增强",
    group: "情节强化",
    prompt:
      "增强目标文本中的人物对话，体现身份、动机、潜台词和冲突，避免人人使用同一种语气。只输出修改后文本。",
  },
  {
    id: "action",
    label: "打斗描写",
    group: "情节强化",
    prompt:
      "围绕当前冲突补强打斗描写，明确空间、目标、招式因果与代价，遵守能力体系。只输出正文。",
  },
  {
    id: "emotion",
    label: "情感描写",
    group: "情节强化",
    prompt:
      "以动作、感官和对话潜台词加强情绪变化，避免直接解释人物心理。只输出正文。",
  },
  {
    id: "scene",
    label: "环境描写",
    group: "情节强化",
    prompt:
      "以贴合人物视角的环境细节烘托情节，使描写承担冲突或伏笔功能。只输出正文。",
  },
  {
    id: "payoff",
    label: "爽点强化",
    group: "情节强化",
    prompt: "强化期待、阻碍、反转和兑现过程，保留合理代价与因果。只输出正文。",
  },
  {
    id: "hook",
    label: "结尾钩子",
    group: "情节强化",
    prompt:
      "为本章结尾设计与已有情节直接相关的悬念、抉择或信息反转，避免虚假悬念。只输出新的结尾段落。",
  },
  {
    id: "safe-romance",
    label: "亲密场景改写",
    group: "文字打磨",
    prompt:
      "将亲密场景改写为非露骨、重情感与人物关系的表达，保留必要剧情并淡出处理。只输出改写后文本。",
  },
  {
    id: "subplots",
    label: "支线与伏笔",
    group: "策划",
    prompt:
      "提出三条服务主线的支线，每条列出引入点、人物动机、推进节点、回收点和潜在设定冲突。",
  },
  {
    id: "blurb",
    label: "简介与标签",
    group: "投稿",
    prompt:
      "根据作品内容给出一版投稿简介、三条核心卖点、五个标签，避免夸大成绩。平台建议只作创作参考，不声称掌握实时审核规则。",
  },
  {
    id: "titles",
    label: "书名候选对比",
    group: "投稿",
    prompt:
      "给出六个书名候选，对比辨识度、题材传达、情绪和悬念，说明推荐理由。不要伪造真实 A/B 测试数据或点击率。",
  },
  {
    id: "submission",
    label: "投稿前预审",
    group: "投稿",
    prompt:
      "审阅简介、大纲和已提供的开头三章，逐条列出问题证据、追读风险和可执行修改建议，提出目标平台适配的待核实问题。不要保证签约，不给出未经核实的最新平台规则。",
  },
  {
    id: "study",
    label: "结构拆书",
    group: "学习",
    prompt:
      "分析用户提供的样章：情节结构、开篇钩子、人物吸引力、节奏、情绪转折、叙述风格。引用必要的短句定位证据，提出不复制人物与原句的结构练习。勿补造未提供的章节或成绩。",
  },
  {
    id: "style",
    label: "提炼本人文风",
    group: "学习",
    prompt:
      "从作者提供的本人样章提炼叙述视角、句长、用词、对话习惯、节奏、意象偏好和禁用表达，输出可直接用于写作的简洁风格说明。不要输出仿写正文。",
  },
  {
    id: "ideas",
    label: "选题方案",
    group: "策划",
    prompt:
      '围绕关键词设计三个不同的原创故事方案。严格返回 JSON：{"ideas":[{"title":"书名","genre":"题材","protagonist":"主角与人设反差","goal":"目标","obstacle":"阻碍与核心冲突","payoff":"爽点与金手指","emotion":"情绪价值","sellingPoint":"卖点","synopsis":"梗概与开篇钩子"}]}。不要捏造热度数据或声称方案已被市场验证。',
  },
  {
    id: "outline",
    label: "生成四层大纲",
    group: "策划",
    prompt:
      '设计可执行的全书大纲、分卷和章纲。严格返回 JSON：{"outline":"全书主线、人物成长与终局","volumes":[{"title":"卷名","goal":"目标","antagonist":"核心阻碍或反派","payoff":"阶段兑现","chapters":[{"title":"章名","outline":"事件、冲突、反转、结尾钩子","card":{"goal":"本章目标","cast":"人物姓名","scene":"场景","emotion":"情绪","foreshadow":"伏笔","forbidden":"禁忌设定","style":"自然叙事","words":2000}}]}]}。总章数以用户要求为准，不超过 24 章，卷数不超过 6。',
  },
  {
    id: "outline-review",
    label: "大纲评估",
    group: "审核",
    prompt:
      "评估全书与分卷大纲的因果、人物成长、节奏、情感线、爽点兑现和商业吸引力。列出原文证据、风险等级和可执行调整方案。不要假设未提供的剧情。",
  },
  {
    id: "review",
    label: "章节质量审核",
    group: "审核",
    prompt:
      '审核当前章节的逻辑、节奏、人设、套话和商业吸引力。评分仅是编辑意见，不是 AI 生成概率或平台通过率。严格返回 JSON：{"scores":{"logic":0,"rhythm":0,"character":0,"language":0,"appeal":0},"summary":"总体判断与信息不足之处","issues":[{"severity":"高|中|低","category":"逻辑/节奏/人设/语言/内容风险","quote":"当前正文中的原文短句，没有原句可定位时留空","problem":"具体问题","suggestion":"可执行修改建议"}]}。各项分数为 0 到 100。不得编造原句。',
  },
  {
    id: "summary",
    label: "章节记忆提取",
    group: "记忆",
    prompt:
      "提取本章已发生事件、人物状态变化、新增事实、时间地点和未回收伏笔，用简短条目输出。严格区分已发生事实与推测，不加入正文中没有的信息。",
  },
] as const;
export type ToolId = (typeof toolCatalog)[number]["id"];
export const IdeaSchema = z.object({
  ideas: z
    .array(
      z.object({
        title: z.string().min(1),
        genre: z.string(),
        protagonist: z.string(),
        goal: z.string(),
        obstacle: z.string(),
        payoff: z.string(),
        emotion: z.string(),
        sellingPoint: z.string(),
        synopsis: z.string(),
      }),
    )
    .min(1)
    .max(6),
});
export const OutlineSchema = z
  .object({
    outline: z.string().min(1),
    volumes: z
      .array(
        z.object({
          title: z.string().min(1),
          goal: z.string(),
          antagonist: z.string(),
          payoff: z.string(),
          chapters: z
            .array(
              z.object({
                title: z.string().min(1),
                outline: z.string(),
                card: CardSchema,
              }),
            )
            .min(1)
            .max(24),
        }),
      )
      .min(1)
      .max(6),
  })
  .refine(
    (o) => o.volumes.reduce((s, v) => s + v.chapters.length, 0) <= 24,
    "章数过多",
  );
export const ReviewSchema = z.object({
  scores: z.object({
    logic: z.number().min(0).max(100),
    rhythm: z.number().min(0).max(100),
    character: z.number().min(0).max(100),
    language: z.number().min(0).max(100),
    appeal: z.number().min(0).max(100),
  }),
  summary: z.string(),
  issues: z
    .array(
      z.object({
        severity: z.enum(["高", "中", "低"]),
        category: z.string(),
        quote: z.string(),
        problem: z.string(),
        suggestion: z.string(),
      }),
    )
    .max(30),
});
export function parseToolOutput(tool: ToolId, text: string) {
  if (!["ideas", "outline", "review"].includes(tool)) return text;
  let raw = text.trim();
  if (raw.startsWith("```"))
    raw = raw.replace(/^```(?:json)?\s*/, "").replace(/\s*```$/, "");
  const value = JSON.parse(raw);
  if (tool === "ideas") return IdeaSchema.parse(value);
  if (tool === "outline") return OutlineSchema.parse(value);
  return ReviewSchema.parse(value);
}
export function fingerprint(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++)
    h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(16);
}
export function buildContext(
  novel: Novel,
  chapter: Chapter,
  tool: ToolId = "continue",
  selected = "",
  referenceStyle?: StyleProfile,
  preferences?: import("./writing-preferences").ContextPreferences,
) {
  const p = project(novel);
  const index = novel.chapters.findIndex((c) => c.id === chapter.id);
  const keywords = [
    ...new Set(
      (
        chapter.title +
        " " +
        chapter.outline +
        " " +
        chapter.card?.cast +
        " " +
        selected
      ).match(/[\p{Script=Han}]{2,4}|[a-zA-Z]{3,}/gu) || [],
    ),
  ];
  const memories = novel.chapters
    .slice(0, index)
    .filter((c) => c.summary && c.summarySource === fingerprint(c.content))
    .map((c, i) => ({
      c,
      score: keywords.reduce((s, k) => s + (c.summary!.includes(k) ? 1 : 0), 0),
      i,
    }))
    .sort((a, b) => b.score - a.score || b.i - a.i)
    .slice(0, 8)
    .map(({ c }) => ({ chapter: c.title, summary: c.summary!.slice(0, 1200) }));
  const facts = p.facts
    .filter((f) =>
      preferences?.facts === "manual"
        ? preferences.factIds.includes(f.id)
        : f.status !== "已回收" || f.type !== "伏笔",
    )
    .slice(0, 40)
    .map((f) => ({ ...f, content: f.content.slice(0, 400) }));
  return {
    title: novel.title,
    genre: novel.genre,
    channel: p.channel,
    platform: p.platform,
    synopsis: novel.synopsis.slice(0, 1600),
    world: preferences?.world === false ? "" : novel.world.slice(0, 5000),
    outline: preferences?.outline === false ? "" : novel.outline.slice(0, 5000),
    style: p.style,
    voice: p.voice.slice(0, 2500),
    writingRules: p.writingRules,
    referenceStyle:
      referenceStyle && preferences?.referenceStyle !== false
        ? {
            name: referenceStyle.name,
            source: referenceStyle.sourceTitle,
            summary: referenceStyle.summary,
            techniques: {
              narration: referenceStyle.narration,
              language: referenceStyle.language,
              pacing: referenceStyle.pacing,
              emotion: referenceStyle.emotion,
              dialogue: referenceStyle.dialogue,
              avoid: referenceStyle.avoid,
            },
            template: [
              "rewrite",
              "polish",
              "humanize",
              "expand",
              "shorten",
            ].includes(tool)
              ? referenceStyle.rewritePrompt
              : referenceStyle.writingPrompt,
            instruction:
              "把模板占位符映射到当前作品的章纲、世界观、人物与正文。只借鉴技法，不复制参考书的句子和剧情。",
          }
        : undefined,
    volume:
      preferences?.outline === false
        ? undefined
        : p.volumes.find((v) => v.id === chapter.volumeId),
    characters: novel.characters
      .filter(
        (c) =>
          preferences?.characters !== "manual" ||
          preferences.characterIds.includes(c.id),
      )
      .slice(0, 20)
      .map((c) => ({
        name: c.name,
        role: c.role,
        description: c.description.slice(0, 700),
        profile: c.profile
          ? Object.fromEntries(
              Object.entries(c.profile).map(([key, value]) => [
                key,
                value.slice(0, 300),
              ]),
            )
          : undefined,
      })),
    facts,
    memories: preferences?.memories === false ? [] : memories,
    previousChapter:
      preferences?.previous === false
        ? ""
        : novel.chapters[index - 1]?.content.slice(-2000) || "",
    chapter: {
      id: chapter.id,
      title: chapter.title,
      outline: chapter.outline.slice(0, 3000),
      card: chapter.card,
      content:
        preferences?.manuscript === false ? "" : chapter.content.slice(-16000),
    },
    selectedText: selected.slice(0, 12000),
    ...(tool === "submission"
      ? {
          openingChapters: novel.chapters.slice(0, 3).map((c) => ({
            title: c.title,
            content: c.content.slice(0, 8000),
          })),
        }
      : {}),
  };
}
export type TaskOptions = {
  preferences?: import("./writing-preferences").ContextPreferences;
  candidates?: number;
};
export const candidateAngles = [
  "忠于原稿，保留节奏与叙事重心",
  "强化具体动作与因果推进",
  "强化人物潜台词与情绪层次",
];
export function buildTaskRequest(
  novel: Novel,
  chapter: Chapter,
  tool: ToolId,
  input = "",
  source = "",
  selection = "",
  referenceStyle?: StyleProfile,
  options: TaskOptions = {},
  candidate = 0,
) {
  const entry = toolCatalog.find((t) => t.id === tool)!;
  const count = Math.min(3, Math.max(1, Math.trunc(options.candidates || 1)));
  const instruction =
    entry.prompt +
    "\n" +
    input +
    "\n文风：" +
    (chapter.card?.style || project(novel).style) +
    "。遵守 writingRules；avoid 为作者不希望使用的表达，不是违规内容判断。如参考数据含 referenceStyle，按其中模板与技法辅助创作；模板占位符使用当前作品资料，优先保留本书事实和作者要求。" +
    (count > 1
      ? `\n本次为候选 ${candidate + 1}/${count}：${candidateAngles[candidate]}。不得改变事实、视角和硬性要求，仅输出该方案正文。`
      : "");
  const context = JSON.stringify({
    ...buildContext(
      novel,
      chapter,
      tool,
      selection,
      referenceStyle,
      options.preferences,
    ),
    sourceText: source.slice(0, 40000),
  });
  return { instruction, context };
}
export function validateTaskRequest(request: {
  instruction: string;
  context: string;
}) {
  if (request.instruction.length > 4000)
    throw new Error("本次提示词过长，请缩短模板或补充要求（上限 4000 字符）。");
  if (request.context.length > 100000)
    throw new Error("本次参考资料超过 100000 字符，请减少上下文引用。");
}
export function snapshot(n: Novel, c: Chapter | undefined, title: string) {
  return {
    id: crypto.randomUUID(),
    kind: c ? ("chapter" as const) : ("outline" as const),
    targetId: c?.id || n.id,
    title,
    text: c?.content ?? n.outline,
    outline: c?.outline || "",
    createdAt: new Date().toISOString(),
  };
}
export function localChecks(n: Novel, c: Chapter) {
  const issues: { severity: string; message: string }[] = [];
  for (const hit of phraseFindings(c.content, project(n).writingRules.avoid)) {
    issues.push({
      severity: "低",
      message: `作者用语规范：“${hit.phrase}”出现 ${hit.count} 处。请结合语境决定是否修改。`,
    });
  }
  if (!c.outline.trim())
    issues.push({ severity: "中", message: "本章尚未填写细纲。" });
  if (!c.card?.goal)
    issues.push({ severity: "低", message: "本章目标尚未明确。" });
  if (countWords(c.content) < 200)
    issues.push({
      severity: "中",
      message: "正文不足 200 字，尚不适合评估完整章节结构。",
    });
  const repeated = c.content
    .split(/[\n。！？]/)
    .map((s) => s.trim())
    .filter((s) => s.length > 15);
  const seen = new Set<string>();
  for (const s of repeated) {
    if (seen.has(s)) {
      issues.push({
        severity: "中",
        message: "存在完全重复的句段：" + s.slice(0, 60),
      });
      break;
    }
    seen.add(s);
  }
  const index = n.chapters.findIndex((x) => x.id === c.id);
  for (const f of project(n).facts) {
    const due = n.chapters.findIndex((x) => x.id === f.targetChapterId);
    if (f.type === "伏笔" && f.status === "待回收" && due >= 0 && due <= index)
      issues.push({
        severity: "中",
        message: `伏笔“${f.title}”已到计划回收章节。`,
      });
  }
  return issues;
}
export const materialSeeds = [
  {
    id: "s1",
    title: "三步建立人物反差",
    category: "人物模板",
    content:
      "公开身份：他必须表现成什么样的人？\n私下欲望：他真正想得到什么？\n关键选择：当身份与欲望冲突时，他愿意付出什么代价？",
    source: "墨文原创写作练习",
  },
  {
    id: "s2",
    title: "追逐场景的空间节奏",
    category: "打斗与动作",
    content:
      "先交代双方距离与出口；让障碍改变行动路线；在一次看似成功的逃脱后揭示新的代价。",
    source: "墨文原创写作练习",
  },
  {
    id: "s3",
    title: "场景中的五感",
    category: "环境描写",
    content:
      "从人物此刻最敏感的感官切入，只留下影响其下一步行动的细节。把环境变化与人物决定联系起来。",
    source: "墨文原创写作练习",
  },
  {
    id: "s4",
    title: "伏笔记录卡",
    category: "剧情结构",
    content:
      "表面用途：\n首次出现章节：\n读者当前解释：\n真实含义：\n回收条件与章节：",
    source: "墨文原创写作练习",
  },
  {
    id: "s5",
    title: "不说出口的情绪",
    category: "情感与对话",
    content:
      "让人物说一件无关紧要的小事，同时做出与语气矛盾的动作；给另一人一次注意到矛盾的机会。",
    source: "墨文原创写作练习",
  },
  {
    id: "s6",
    title: "能力体系的代价",
    category: "世界观模板",
    content:
      "能力来源：\n使用条件：\n直接代价：\n不能做到的事：\n破解方式：\n升级后仍保留的弱点：",
    source: "墨文原创写作练习",
  },
  {
    id: "s7",
    title: "悬念型章末",
    category: "开篇与钩子",
    content:
      "结束于一个已经发生、会迫使人物立即选择的新事实；避免以“殊不知”预告尚未出现的危险。",
    source: "墨文原创写作练习",
  },
  {
    id: "s8",
    title: "资料核实清单",
    category: "资料研究",
    content:
      "待核实事实：\n时代与地区：\n一手来源与页码：\n核实日期：\n争议或未知之处：\n拟用于哪一章：",
    source: "墨文原创写作练习",
  },
];
