import type { DictionarySource } from "./creative-library";
import type { Edition, LocalDictionary } from "./reading-dictionary";
import { simple, sceneWords, sceneByWord } from "./word-scenes";
import { enclosing } from "./reading-text";

export type Suggested = {
  word: string;
  source?: DictionarySource;
  reason: string;
  score: number;
  ai?: boolean;
};
const filler = new Set(
  "一个 一个人 个人 这种 一种 什么 怎么 如何 想要 想写 表达 感觉 描写 形容 有点 有些 东西 时候 那种 这个 可以 能够 那个 人物 一下 说的 不知道 的样子 样子 词语 动词 形容词 突然 想到 但是 却又 他想 看到 她想 那样 一样 想找 写出".split(
    " ",
  ),
);
export function cuesOf(input: string) {
  const phrase = simple(input.trim()).slice(0, 120);
  const chunks = phrase.match(/[\p{Script=Han}]+/gu) ?? [];
  const grams = new Set<string>();
  for (const piece of chunks) {
    if (piece.length === 1 && chunks.length === 1) grams.add(piece);
    for (let size = Math.min(piece.length, 6); size >= 2; size--)
      for (let j = 0; j <= piece.length - size; j++) {
        const g = piece.slice(j, j + size);
        if (
          filler.has(g) ||
          /[我的你他的她它们让个要着里把就吗呢啦呀]+/u.test(g)
        )
          continue;
        grams.add(g);
      }
  }
  return {
    phrase,
    grams: [...grams].sort((a, b) => b.length - a.length).slice(0, 100),
  };
}
// The searchable strings never leave this worker. Only row pointers are
// returned to callers. The UI reads the unmodified entry from the original.
type SearchBook = { volume: Edition; lines: string; starts: number[] };
export async function indexDefinitions(
  editions: Edition[],
  pause?: () => Promise<void>,
) {
  const pages: SearchBook[] = [];
  for (const volume of editions) {
    const { meta, cellsAt } = volume;
    const wanted = ["釋義", "解釋", "相似詞", "近義成語", "用法說明-語義說明"]
      .map((k) => meta.headers.indexOf(k))
      .filter((j) => j >= 0);
    const parts: string[] = [],
      starts: number[] = [];
    let length = 0;
    for (let i = 0; i < meta.titles.length; i++) {
      if (pause && i % 12288 === 0) await pause();
      const cells = cellsAt(i + 2);
      const fragment =
        wanted
          .map((j) => cells[j].split(/如：|例：|△|︰[「『]/u, 1)[0])
          .join("／") + "\n";
      parts.push(simple(fragment));
      starts.push(length);
      length += fragment.length;
    }
    pages.push({ volume, starts, lines: parts.join("") });
  }
  return pages;
}
const themes: [RegExp, string, string[]][] = [
  [
    /(?:天庭|神仙|朝廷|官府).*(?:上班|工作|点名|打卡|办事)|(?:上班|开会).*点名/u,
    "官场事务",
    ["点卯", "主簿", "朱批", "述职", "借调", "俸禄", "旷工"],
  ],
  [
    /推卸.*(?:责任|工作)|互相.*推|踢皮球|不想担责|甩锅/u,
    "官场事务",
    ["推诿", "敷衍"],
  ],
  [
    /装忙|占着.*(?:位置|职位)|只拿.*不干|领.*不干/u,
    "官场事务",
    ["尸位素餐", "敷衍"],
  ],
  [
    /很轻.*(?:脚步|走路)|走.*(?:轻轻|没声音|不出声)|怕.*(?:吵醒|惊动)/u,
    "脚步与姿态",
    ["蹑手蹑脚", "踮"],
  ],
  [
    /话.*(?:吞吞吐吐|吞回|咽下)|嘴(?:唇|巴)?.*(?:抖|颤|动了|微动)|嘴.*张.*没说/u,
    "欲言又止",
    ["翕动", "嗫嚅", "欲言又止"],
  ],
  [
    /太阳.*刚.*(?:出来|升起)|天(?:色)?.*(?:蒙蒙亮|刚亮|微亮)|黎明.*光|(?:微微|微弱).*亮|天边.*(?:亮|光)/u,
    "光影与风物",
    ["熹微"],
  ],
  [
    /灯.*(?:暗淡|稀疏|将尽|快灭)|光.*(?:明暗|树叶|树影|影子)/u,
    "光影与风物",
    ["阑珊", "斑驳"],
  ],
  [
    /见.*尴尬|(?:难过|尴尬|伤心|委屈).*(?:装|笑)|勉强.*笑/u,
    "神情与笑意",
    ["强颜欢笑", "讪笑"],
  ],
  [
    /(?:偷偷|暗地|悄悄|背地).*观察|观察.*(?:脸色|表情)|斜着.*看/u,
    "目光",
    ["觑", "窥伺", "乜斜", "打量"],
  ],
  [
    /(?:害怕|心里|心中).*(?:不安|没底|不踏实)|(?:生怕|担心).*(?:发现|责罚)/u,
    "迟疑与心绪",
    ["忐忑", "惴惴不安"],
  ],
  [
    /偷偷.*笑|(?:想笑|笑意).*(?:忍|憋|不敢)/u,
    "神情与笑意",
    ["窃笑", "忍俊不禁"],
  ],
  [
    /很小的声音|细小.*声|轻微.*声|微弱.*声音|细碎.*声/u,
    "细微声响",
    ["窸窸窣窣", "簌簌", "沙沙", "淅沥"],
  ],
  [
    /(?:偷偷|悄悄|暗中|趁人不注意).*看|偷瞧|偷看/u,
    "目光",
    ["觑", "窥伺", "瞥"],
  ],
  [/生气.*(?:忍|克制|不敢|不露)|压着.*怒/u, "神情与笑意", ["愠色", "蹙眉"]],
  [
    /想(?:要)?(?:开口|说).*(?:不敢|说不出|又不|咽回|没说)|反驳.*(?:说不出|说不出来)|话到嘴边|无法反驳/u,
    "欲言又止",
    ["语塞", "嗫嚅", "欲言又止", "哑口无言", "翕动"],
  ],
  [
    /讨好.*(?:领导|上司|长官|老板)|巴结|奉承|拍马屁/u,
    "奉承与讥讽",
    ["逢迎", "谄媚", "阿谀奉承"],
  ],
  [
    /脚.*不稳|走.*摇摇|走.*摇晃|走.*不稳/u,
    "脚步与姿态",
    ["蹒跚", "踉跄", "趔趄"],
  ],
  [
    /犹豫|拿不定|走走停停|不敢(?:走|上前|进去)|迟疑/u,
    "迟疑与心绪",
    ["踟蹰", "踌躇", "逡巡", "趑趄"],
  ],
  [/^(?:走|走路|状态不稳|步态|脚步|步伐)$/u, "脚步与姿态", []],
  [/^(?:说|说话|开口|语塞)$/u, "欲言又止", []],
  [
    /^(?:看|看看|看了?一眼|看人|看了?看|望|眼神|注视|目光|盯|看着|盯着|瞧)$/u,
    "目光",
    [],
  ],
  [
    /拿东西|手.*拿|^拿$|手指.*捏|拿起|拿着/u,
    "手上动作",
    ["捻", "拈", "攥", "掂量"],
  ],
  [/^(?:笑|微笑|表情|神态)$/u, "神情与笑意", []],
  [/^(?:声音|声响|拟声词|听)$/u, "细微声响", []],
  [/^(?:时间|短暂|很快|过了一会儿|时辰)$/u, "时辰与节奏", []],
  [/^(?:工作|公文|职场|上班|官场|衙门|官员|天庭)$/u, "官场事务", []],
  [/^(?:天气|光线|景色|景物|风景|光影)$/u, "光影与风物", []],
  [/^(?:俗语|谚语|老话)$/u, "俗语与处世", []],
];
// Hand-authored intent cues are proposals, never attributed to a dictionary.
export function recommend(
  input: string,
  dict: LocalDictionary,
  pages: SearchBook[] = [],
  mute = new Set<string>(),
) {
  const { phrase, grams } = cuesOf(input);
  const found = new Map<string, Suggested>();
  const add = (s: Suggested) => {
    const key = simple(s.word);
    if (!s.source || mute.has(key) || !key.trim()) return;
    if ((found.get(key)?.score ?? -1) < s.score) found.set(key, s);
  };
  if (!phrase) return [];
  const exact = dict.exact(input.trim());
  if (exact)
    add({ word: input.trim(), source: exact, reason: "词目相同", score: 2000 });
  const active = themes.filter(([re]) => re.test(phrase));
  const direct = sceneByWord.get(phrase);
  for (const entry of sceneWords) {
    const { word, scene, cues } = entry;
    const matches = cues.filter(
      (c) => phrase.includes(c) || (phrase.length >= 2 && c.includes(phrase)),
    );
    const theme = active.find(
      ([, s, list]) => s === scene && (!list.length || list.includes(word)),
    );
    const same = direct?.scene === scene;
    if (!matches.length && !theme && !same && scene !== phrase) continue;
    const score =
      (matches.length
        ? (active.length && !theme && matches.length === 1 ? 68 : 180) +
          matches.reduce((t, w) => t + Math.min(phrase.length, w.length) * 9, 0)
        : 0) +
      (theme ? (theme[2].length ? 245 : 120) : 0) +
      (same ? 75 : 0) +
      (scene === phrase ? 125 : 0);
    add({
      word,
      score,
      ai: true,
      source: dict.exact(word),
      reason: matches.length
        ? "关联线索「" + matches.slice(0, 2).join("、") + "」"
        : "场景相近 · " + scene,
    });
  }
  // Select the highest-information fragments. Repeated nested matches
  // in one definition must not be mistaken for independent evidence.
  for (const page of pages) {
    const {
      volume: { meta, book },
      lines,
      starts,
    } = page;
    const candidates = grams
      .map((g) => {
        let at = -1,
          n = 0;
        while (n <= 2400 && (at = lines.indexOf(g, at + 1)) !== -1) n++;
        return { g, n };
      })
      .filter((t) => t.n > 0 && t.n <= 2400)
      .sort((a, b) => b.g.length - a.g.length || a.n - b.n);
    const chosen: typeof candidates = [];
    for (const item of candidates) {
      if (chosen.some((o) => o.g.includes(item.g))) continue;
      chosen.push(item);
      if (chosen.length >= 14) break;
    }
    const weights = new Map<number, { score: number; match: string[] }>();
    for (const { g, n } of chosen) {
      let at = -1,
        last = -1;
      while ((at = lines.indexOf(g, at + 1)) !== -1) {
        const i = enclosing(starts, at);
        if (i === last) continue;
        last = i;
        const offset = at - starts[i],
          total = (starts[i + 1] ?? lines.length) - starts[i];
        const v = weights.get(i) ?? { score: 0, match: [] };
        v.match.push(g);
        v.score +=
          ((10 + g.length * 8 + Math.log(2401 / (n + 1)) * 2.7) *
            (1 + (offset < 5 ? 0.7 : 0))) /
          (1 + total / 130);
        weights.set(i, v);
      }
    }
    for (const [i, v] of weights) {
      const head = meta.titles[i];
      if (!/^[\p{Script=Han}，、]{1,20}$/u.test(head)) continue;
      const norm = simple(head);
      const word = sceneByWord.get(norm)?.word ?? head;
      const fragment = !v.match.includes(phrase);
      const matched = new Set(v.match.join("")).size;
      // Reject weak incidental matches when a longer query has a tighter
      // explanation elsewhere. A short overlap does not establish synonymy.
      if (
        fragment &&
        phrase.length >= 4 &&
        matched <= 2 &&
        !v.match.some((g) => head.includes(g)) &&
        (v.score < 35 || (active.length > 0 && v.score < 58))
      )
        continue;
      const score = Math.min(
        170,
        v.score +
          (book === "concised" ? 5 : 0) +
          Math.min(6, v.match.length * 2),
      );
      add({
        word,
        reason:
          (fragment ? "释义或近义栏局部匹配" : "释义或近义栏匹配") +
          "「" +
          v.match.slice(0, 3).join("、") +
          "」",
        score: score + (!fragment && phrase.length >= 4 ? 360 : 0),
        source: { head, term: word, book, row: i + 2, version: meta.version },
      });
    }
  }
  const ranked = [...found.values()].sort((a, b) => b.score - a.score);
  const precise = ranked.some((s) => !s.ai && s.score >= 360 && s.score < 2000);
  return ranked.filter((s) => !precise || s.score >= 140).slice(0, 60);
}
