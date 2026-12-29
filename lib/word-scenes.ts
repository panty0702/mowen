import rows from "./word-scenes.json";
import groups from "../vendor/moe/variants.json";

// A normalized search copy only. Offsets and evidence always use the actual text.
const simplified = new Map<string, string>();
for (const group of groups)
  for (const c of group)
    if (c !== group.at(-1) && c.length === group.at(-1)!.length)
      simplified.set(c, group.at(-1)!);
const variant = new RegExp(
  "[" + Array.from(simplified.keys()).join("") + "]",
  "gu",
);
export function simple(s: string) {
  return s.replace(variant, (c) => simplified.get(c) ?? c);
}
export const methodRoot = "https://github.com/panty0702/mowen/blob/v0.5.0/";
export const frequencyRoot =
  "https://github.com/fxsjy/jieba/blob/67fa2e36e72f69d9134b8a1037b83fbb070b9775/jieba/dict.txt";
export const sceneWords = rows.map((row, i) => {
  const [scene, word, cues, example] = row.split("|");
  return { scene, word, cues: cues.split(" "), example, line: i + 2 };
});
export const sceneByWord = new Map(sceneWords.map((s) => [simple(s.word), s]));
export const scenes = Array.from(new Set(sceneWords.map((s) => s.scene)));
export function sceneLink(word: string) {
  const source = sceneByWord.get(simple(word));
  return source ? methodRoot + "lib/word-scenes.json#L" + source.line : "";
}
export const sceneWordList = [...sceneByWord.keys()];
export function sceneMatch(text: string, at: number, word: string) {
  if (
    word === "年假" &&
    /[十百千两一二三四五六七八九\d]/u.test(text[at - 1] ?? "")
  )
    return false;
  if (word === "呵")
    return /^呵(?:了|着|出|口|一|气|手|上|在|冷|热|几)/u.test(
      text.slice(at, at + 3),
    );
  if (word === "挪" && text.startsWith("挪威", at)) return false;
  if (word === "捻" && text.startsWith("捻军", at)) return false;
  return true;
}
export type WordTab = "reverse" | "gap" | "scenes" | "craft" | "practice";
export type LabTarget = {
  tab: WordTab;
  word?: string;
  query?: string;
  trial?: boolean;
  scope?: LabScope;
  kind?: string;
  filter?: string;
  anchor?: Capture;
};
export type LabScope = { books: string[]; general: string; novel: string };
export type LabEdit = {
  key: string;
  original: string;
  start: number;
  end: number;
};
export type Capture = { sourceId: string; start: number; text: string };
export const levelNames = [
  "初次遇见",
  "理解词义",
  "能够仿写",
  "已在作品中使用",
] as const;
export const craftCategories = [
  "动作细节",
  "动宾搭配",
  "修饰语",
  "熟语与化用",
  "双关线索",
  "前后呼应",
  "古今反差",
] as const;
export type CraftCategory = (typeof craftCategories)[number];
export const craftExplain: Record<CraftCategory, string> = {
  动作细节: "动作落在哪个身体部位或物件上？换成普通动词再读一句。",
  动宾搭配: "留意动词把什么当成了宾语。分词可能有误，请对照原文。",
  修饰语: "去掉修饰语试读，看看具体的质感、速度或声音是否还在。",
  熟语与化用: "比一比人物说法和辞书原句。提示语只能提供线索，不能证明出处。",
  双关线索: "这句话能否同时按字面和另一层意思来读？这里只标候选。",
  前后呼应: "同一动作或措辞在两处出现。对照前后，人物的处境变了吗？",
  古今反差: "旧称谓或衙门用语与现代口吻在附近出现。两者放在一起有什么效果？",
};
