import { z } from "zod";
import { coverPath } from "./edition";
import { LibrarySchema } from "./creative-library";
import { CoverSchema } from "./book-cover";
import {
  CardSchema,
  ProfileSchema,
  ProjectSchema,
  project,
} from "./project-model";
export const ChapterSchema = z.object({
  id: z.string(),
  title: z.string(),
  content: z.string(),
  outline: z.string(),
  status: z.enum(["draft", "done"]),
  card: CardSchema.optional(),
  volumeId: z.string().optional(),
  summary: z.string().optional(),
  summarySource: z.string().optional(),
});
export const CharacterSchema = z.object({
  id: z.string(),
  name: z.string(),
  role: z.string(),
  description: z.string(),
  color: z.string(),
  profile: ProfileSchema.optional(),
});
export const NovelSchema = z.object({
  lastChapterId: z.string().optional(),
  cover: CoverSchema.nullable().optional(),
  id: z.string(),
  title: z.string().min(1),
  genre: z.string(),
  synopsis: z.string(),
  world: z.string(),
  outline: z.string(),
  chapters: z.array(ChapterSchema).min(1),
  characters: z.array(CharacterSchema),
  project: ProjectSchema.optional(),
});
export const WorkspaceSchema = z.object({
  version: z.literal(1),
  library: LibrarySchema.optional(),
  novels: z.array(NovelSchema).min(1),
  activeNovel: z.string(),
  activeChapter: z.string(),
  goal: z.number().int().min(100).max(100000),
  assets: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
        image: z
          .string()
          .refine((s) => !s || /^data:image\/(png|jpeg|webp);base64,/.test(s)),
        prompt: z.string(),
      }),
    )
    .default([]),
  workflows: z
    .array(z.object({ id: z.string(), name: z.string(), json: z.string() }))
    .default([]),
});
export type Chapter = z.infer<typeof ChapterSchema>;
export type Character = z.infer<typeof CharacterSchema>;
export type Novel = z.infer<typeof NovelSchema>;
export type Workspace = z.infer<typeof WorkspaceSchema>;
export const STORAGE_KEY = "mowen.workspace.v1";
export const cover = coverPath("xianxia");
export const countWords = (text: string) =>
  (text.match(/[\p{Script=Han}]|[\p{L}\p{N}]+/gu) || []).length;
export function newNovel(title: string, genre: string): Novel {
  return {
    id: crypto.randomUUID(),
    title,
    genre,
    synopsis: "",
    world: "",
    outline: "",
    characters: [],
    chapters: [
      {
        id: crypto.randomUUID(),
        title: "第一章",
        content: "",
        outline: "",
        status: "draft",
      },
    ],
  };
}
export function cloneNovel(n: Novel): Novel {
  const novelId = crypto.randomUUID();
  const p = project(n);
  const chapterIds = new Map(
    n.chapters.map((c) => [c.id, crypto.randomUUID()]),
  );
  const characterIds = new Map(
    n.characters.map((c) => [c.id, crypto.randomUUID()]),
  );
  const volumeIds = new Map(p.volumes.map((v) => [v.id, crypto.randomUUID()]));
  const factIds = new Map(p.facts.map((f) => [f.id, crypto.randomUUID()]));
  return {
    ...n,
    id: novelId,
    lastChapterId: n.lastChapterId
      ? chapterIds.get(n.lastChapterId)
      : undefined,
    title: n.title + "（导入）",
    chapters: n.chapters.map((c) => ({
      ...c,
      id: chapterIds.get(c.id)!,
      volumeId: c.volumeId ? volumeIds.get(c.volumeId) : undefined,
    })),
    characters: n.characters.map((c) => ({
      ...c,
      id: characterIds.get(c.id)!,
    })),
    project: {
      ...p,
      contextPreferences: {
        ...p.contextPreferences,
        characterIds: p.contextPreferences.characterIds.flatMap(
          (id) => characterIds.get(id) || [],
        ),
        factIds: p.contextPreferences.factIds.flatMap(
          (id) => factIds.get(id) || [],
        ),
      },
      evaluations: p.evaluations.map((r) => ({
        ...r,
        id: crypto.randomUUID(),
        sourceHash: "",
        report: {
          ...r.report,
          issues: r.report.issues.map((i) => ({
            ...i,
            chapterId: chapterIds.get(i.chapterId) || "",
          })),
        },
      })),
      volumes: p.volumes.map((v) => ({ ...v, id: volumeIds.get(v.id)! })),
      facts: p.facts.map((f) => ({
        ...f,
        id: factIds.get(f.id)!,
        chapterId: chapterIds.get(f.chapterId) || "",
        targetChapterId: chapterIds.get(f.targetChapterId) || "",
        fromId: characterIds.get(f.fromId) || "",
        toId: characterIds.get(f.toId) || "",
      })),
      versions: p.versions.map((v) => ({
        ...v,
        id: crypto.randomUUID(),
        targetId:
          v.kind === "outline"
            ? novelId
            : chapterIds.get(v.targetId) || v.targetId,
      })),
      generations: p.generations.map((g) => ({
        ...g,
        id: crypto.randomUUID(),
        chapterId: chapterIds.get(g.chapterId) || g.chapterId,
      })),
      plans: p.plans.map((plan) => ({
        ...plan,
        id: crypto.randomUUID(),
        chapterId: chapterIds.get(plan.chapterId) || "",
      })),
    },
  };
}
export const seed: Workspace = {
  version: 1,
  activeNovel: "n1",
  activeChapter: "c3",
  goal: 3000,
  assets: [],
  workflows: [],
  novels: [
    {
      id: "n1",
      title: "长夜渡山河",
      genre: "东方玄幻",
      synopsis: "一封寄给死人的信，让渡口少年卷入一场横跨百年的山河旧事。",
      world:
        "大胤末年，山河之间散落着七座渡口。渡人者收银，渡魂者收忆。\n\n灵力来自记忆，每一次施术都会失去一段过往。只有守灯人能在长夜中辨认归途。\n\n青石渡：北境旧渡口。每逢初七，河上会响起无人敲击的钟声。",
      outline:
        "第一卷 · 风起青萍\n沈砚在青石渡收到一封写给亡父的信，循线进入山城，与守灯人陆青辞相遇。\n\n第二卷 · 山河旧梦\n两人寻找七座渡口，逐渐发现父辈隐瞒的旧约。施术的代价开始侵蚀他们的记忆。\n\n第三卷 · 长夜将明\n最后一盏渡灯熄灭之前，沈砚必须在记住所爱之人和救下整座山城之间做出选择。",
      characters: [
        {
          id: "p1",
          name: "沈砚",
          role: "主角",
          description:
            "十七岁，青石渡摆渡少年。话少，观察敏锐，习惯在紧张时摩挲掌心的旧铜钱。寻找父亲失踪的真相。",
          color: "green",
        },
        {
          id: "p2",
          name: "陆青辞",
          role: "守灯人",
          description:
            "山城最后一位守灯人。表面散漫，极守承诺。每次点灯都会忘记一个人的模样。",
          color: "blue",
        },
        {
          id: "p3",
          name: "陈伯",
          role: "引路人",
          description:
            "青石渡老船工，沈砚父亲的故交。知道信件的来历，却始终不肯说破。",
          color: "ochre",
        },
      ],
      chapters: [
        {
          id: "c1",
          title: "青石渡",
          status: "done",
          outline: "介绍渡口和主角，建立父亲失踪的悬念。",
          content:
            "青石渡的雾，总比别处来得早。\n\n沈砚撑着竹篙，将最后一位客人送过河。对岸的灯火已经亮了，只有他家的那一盏，三年来从未有人点起。\n\n陈伯说，等一个人，也得先把自己的日子过下去。\n\n沈砚没有回答。他把船拴好，摸了摸胸前那枚旧铜钱。铜钱还是温的，像父亲离开那日留在他肩头的手。",
        },
        {
          id: "c2",
          title: "故人来信",
          status: "done",
          outline: "陌生人送来信件，信封上是父亲的名字。",
          content:
            "那封信是在黄昏送来的。\n\n来人披着蓑衣，站在渡口的最后一级石阶上。沈砚看不清他的脸，只看见一双沾满泥水的旧靴。\n\n“沈长川住这里？”\n\n竹篙停在半空。沈砚已经三年没有听陌生人念出这个名字。\n\n“他不在。”\n\n来人将信搁在船头，转身走进雾里。信纸没有打湿，上面的字迹却像刚刚写就。\n\n那是父亲的笔迹。",
        },
        {
          id: "c3",
          title: "山雨欲来",
          status: "draft",
          outline:
            "沈砚拆开来信，发现约定地点是荒废的山神庙。陈伯认出信上的印记，阻止沈砚上山。以河中传来的钟声收尾。",
          content:
            "暮色像一滴浓墨，缓缓洇开在青石渡的水面上。\n\n沈砚把那封信翻来覆去看了三遍，最终还是没有拆开。信封的封口压着一枚暗红色的印记，像半片沉入水中的月亮。\n\n父亲从不用火漆。\n\n他记得很清楚。小时候替父亲送信，封口总是用米糊粘的，薄薄一层，透着米香。有时他跑得急，信封就会自己散开，露出里面歪歪扭扭的字。\n\n而这封信上的字，工整得近乎陌生。\n\n“还没回去？”\n\n陈伯的声音从身后传来。老人提着一盏风灯，灯芯剪得短，光只能照亮脚边两三块石板。\n\n沈砚将信往袖里收了收：“再等一会儿。”\n\n陈伯没接话。他把灯挂上木桩，俯身去解船绳。粗糙的手指在绳结上停了一下。\n\n“你袖子里，是什么？”\n\n风忽然停了。\n\n河对岸的芦苇不再摇晃，连水声也像被什么东西压低了。沈砚抬头，发现陈伯正盯着自己露在袖外的一角信封。\n\n老人脸上的神情，是他从未见过的。\n\n“谁给你的？”\n\n那声音很轻，却让沈砚下意识地攥紧了信。\n\n“一个过河的人。”他顿了顿，“他说，认识我爹。”\n\n陈伯慢慢直起身。远处山脊上，最后一线天光收了进去，整座青石渡像一条悄然沉没的船。",
        },
        {
          id: "c4",
          title: "夜叩山门",
          status: "draft",
          outline: "沈砚夜探山神庙，遇见守灯人陆青辞。",
          content: "",
        },
        {
          id: "c5",
          title: "灯下旧约",
          status: "draft",
          outline: "第一条关于父亲的线索出现。",
          content: "",
        },
      ],
    },
  ],
};
