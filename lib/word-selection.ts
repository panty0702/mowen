import {
  analyze,
  type Category,
  type SourceText,
  type Term,
  type VocabularyOptions,
} from "./vocabulary";
import { sceneByWord, simple, sceneMatch } from "./word-scenes";
import { cueGroups } from "./writing-cues";
import { guides } from "./reading-guides";
import {
  scanWords,
  wordIndex,
  sentenceClues,
  type DictionaryRow,
} from "./reading-index";

export type FrequencyIndex = Map<string, number>;
export type SelectionOptions = VocabularyOptions & {
  asNames?: string[];
  asWriting?: string[];
  characters?: string[];
};

type Evidence = NonNullable<Term["selection"]>;
type Candidate = {
  kind:
    "scene" | "gesture" | "idiom" | "literary" | "usage" | "marked" | "lead";
  reference?: Evidence["reference"];
  head?: string;
};
type Name = { group: string; reason: string; manual?: boolean };
type Count = {
  word: string;
  count: number;
  documents: number;
  last: number;
  occurrences: number;
  anchors?: NonNullable<Term["anchors"]>;
};

// Store centi-Zipf + 1-based physical row in one integer per spelling. A missing
// spelling has no estimate. In particular it does not get a frequency of zero.
export function parseWordfreq(tsv: string) {
  const frequencies: FrequencyIndex = new Map();
  let row = 0;
  for (const line of tsv.split("\n")) {
    if (!line) continue;
    const tab = line.indexOf("\t");
    const value = Number(line.slice(tab + 1));
    if (
      tab < 1 ||
      !Number.isInteger(value) ||
      value < 100 ||
      value > 900 ||
      ++row >= 1_000_000
    )
      throw Error("通用词频表格式错误");
    frequencies.set(line.slice(0, tab), value * 1_000_000 + row);
  }
  return frequencies;
}
function frequency(index: FrequencyIndex, key: string) {
  const code = index.get(key);
  return code === undefined
    ? {}
    : { zipf: Math.floor(code / 1_000_000) / 100, row: code % 1_000_000 };
}

const gestures =
  "觑瞥睨瞟瞪瞠眯窥瞄蹙颦抿咧撇咂啜啐嗅噙噘翕咽嘬舐啄攥掐拈搓捻挽揪抡捋掸蘸揣攒捺攫摁搡掰扼搀掖拢撩蹭抠攀擎擀掬撬掂掷拽弹拂拧挪踱蹿踮踹蹬跺蜷俯倚颤哽噎哆嘶洇沁漾曳坠迸溅淌敛颔掠杵瞰嗔嗫瞅乜瞑嘁";
const gestureSet = new Set(gestures);
const stop = new Set(
  `
  有何不妥 添个 问人 滴雨 讨钱 下推 仙官 维持秩序 熏得 打过 落座 愁滋味 一见 俗话说得好
  什么 这个 这么 那个 那么 大家 但是 他们 所以 知道 自己 时候 大人 姑娘 小姑娘 大爷 王爷 大哥 大姐
  一口气 一时间 一时之间 一点儿 小点儿 几句话 说不出 说不上 一下子 转过身 一会儿 一会 一句话
  再一次 好几次 有点儿 往往 也是 一般来说 说起来 说出来 说实话 说不定 要知道 怪不得 俗话说
  听不清 听说过 看不出 看不到 看不见 看出来 找不到 找不着 转过头 转身 走上前 走过来 走开
  抬起 低头 回头 低下 低下头 低下了头 仰起 转头 伸手 伸出 摇头 点头 笑道 笑着 对着 开口
  出了口气 没人 别人 无人 一动 一点 一眼 一种 眼睛 眼前 嘴里 手里 头上 身上 腿上 身旁 身后
  眨眨眼 看了看 听了听 想了想 认认 说说 点了点头 点点头 通知 突然 良好 大门 东西 左右
  走出来 翻到 凑到 下身 上头 急忙 早上 今早 昨晚 清早 末了 老头 老太太 男子 女子 少年 老人
  人物 读者 故事 各位 更新 本章 章节 第一次 第二天 这时候 再说了 今儿 明儿 今儿个 一个劲
  一动不动 不知不觉 看上去 怎么回事 没想到 原来如此 到时候 用不着 好不好 不一会儿 赶紧
  说不出的 忍不住 不由得 来不及 说到这里 才知道 之所以 吃了饭 淡淡地 回过头 转眼间 上个月
`
    .trim()
    .split(/\s+/u),
);
const noise =
  /^(?:第[一二三四五六七八九十百千万零〇两]+|[一二三四五六七八九十百千万零〇两]+[个年月日次天分秒人章卷回页时岁万两声步遍点本下]|[你我他她它这那谁][们可的有说是想要得也看了一不]|[上下左右前后内外]面$)|(?:起来了|下去了|着呢|的话|了吧|而已|们的|去了|出来了)$/u;
const sound =
  /^(?:淅|沥|窸|簌|窣|瑟瑟|叮|咚|嗒|咔|喀|噼|哗|哐|铿|啷|呜|嗡|潺|汩|啪|嘀|滴答|嘶哑|铮|沙沙|嗖|嘎吱|轰隆|咯噔|咕噜|啾|砰|嘭|噗|哽咽|哼哧|咣)/u;
const locationEnd =
  /(?:州|郡|府|镇|县|乡|坊|村|宫|宗|派|门|洞|谷|山|湖|河|江|寺|阁|庄|院|殿|峰|城|岭|国|关|台|园|楼|岛|街|路|巷|观|桥|馆|湾|寨|洲|堡)$/u;
const knownSites = new Set(
  "天庭 天宫 文昌殿 南天门 大观园 凌霄殿 凌霄宝殿 灵霄宝殿 广寒宫 瑶池 花果山 水帘洞 兜率宫 长安 洛阳 金陵 京城 东海 地府 蟠桃园".split(
    " ",
  ),
);
const knownPersons = new Set(
  "月老 玉帝 玉皇大帝 太白金星 哪吒 二郎神 孙悟空 唐僧 沙僧 猪八戒 太上老君 龙王 河伯 灶王爷 扫帚星 阎王 雷公 电母 九天玄女 嫦娥".split(
    " ",
  ),
);
const falseNames = new Set(
  "太久 栗子 金风玉露 巴掌 小点声 胡子 满嘴 明鉴 梁上积 墨倒 向众 张纸 查得严 开春 方小印 罗衣 铺云路 朱砂 黑亮 梁上 小点儿 小姑娘 印上 岁月 刹那 小心 天色 小时 老头 宁吃 杏眼 窗前 白雪 大人 大夫 白衣 长发 王爷 红衣 美人 旷工 身边 神情 娘子 女子 王子 少爷 微笑 先生 冬天 春天 半晌 心中 眉头 天空 天色".split(
    " ",
  ),
);
const surname =
  /^(?:欧阳|上官|司马|诸葛|皇甫|东方|南宫|慕容|令狐|公孙|尉迟|司徒|宇文|独孤|百里|长孙|夏侯|[赵钱孙李周吴郑王冯陈褚卫蒋沈韩杨朱秦尤许何吕施张孔曹严华金魏陶姜戚谢邹喻柏水窦章云苏潘葛奚范彭郎鲁韦昌马苗凤花方俞任袁柳鲍史唐费薛雷贺倪汤殷罗毕郝安常傅齐康伍余顾孟黄萧尹姚邵汪祁毛禹狄米贝明臧戴宋庞熊纪舒屈项祝董梁杜阮蓝闵席季麻强贾路娄江童颜郭梅盛林钟徐邓高夏蔡田樊胡官陆荣翁丁宣崔程裴左石吉龚文侯牛温肖辛乔叶黎宁白段聂易尉邱廖向穆霍墨楚洛凌闻池邢简莫成卓景庄于龙])[\u3400-\u9fff]{1,2}$/u;
const unlikelyPerson =
  /[了着得过把将在是来去不没让要会能还又站跑瞧点摇递拿倒正强去从就也被想说问看叫见笑走向点的地上下内外间时边里前后从给个只道才便而都却等他她我这是你那]$/u;

function inferName(
  word: string,
  tag: string,
  custom: boolean,
  hint?: Candidate,
): Name | undefined {
  if (knownSites.has(word)) return { group: "地名", reason: "地点名称线索" };
  if (knownPersons.has(word)) return { group: "人名", reason: "人物称谓线索" };
  if (
    (hint && hint.kind !== "usage") ||
    falseNames.has(word) ||
    stop.has(word) ||
    word.length < 2 ||
    word.length > 20
  )
    return;
  if (/^.{1,4}(?:军|帮|集团|委员会|公司)$/u.test(word) && tag === "n")
    return { group: "机构", reason: "团体名称线索" };
  if (tag === "nt" || tag === "ni")
    return { group: "机构", reason: "分词标为机构名" };
  if (
    tag === "ns" ||
    ((tag === "x" || tag.startsWith("nr") || tag === "nz" || custom) &&
      locationEnd.test(word) &&
      !/^[自的你这就那他她今上从往在到出入去了打满每个一两是跟替与离向半整]/u.test(
        word,
      ))
  )
    return {
      group: "地名",
      reason: tag === "ns" ? "分词标为地名" : "地名后缀线索",
    };
  if (
    tag.startsWith("nr") &&
    !unlikelyPerson.test(word) &&
    (surname.test(word) || word.length > 2 || /^阿.|.儿$/u.test(word))
  )
    return { group: "人名", reason: "分词标为人名" };
  if (
    (tag === "x" || tag === "nz" || custom) &&
    (surname.test(word) || /^阿[\u3400-\u9fff]$/u.test(word)) &&
    !unlikelyPerson.test(word) &&
    !/[上下这那张站走两想正一出]/u.test(word.slice(1))
  )
    return { group: "人名", reason: "姓氏与未登录词线索" };
  if (tag === "j" && word.length === 3 && surname.test(word))
    return { group: "人名", reason: "姓氏与简称线索" };
  if (tag === "nz" && word.length >= 3)
    return { group: "专名", reason: "分词标为专名" };
}
export function selectionLexicon(rows: DictionaryRow[]) {
  const hints = new Map<string, Candidate>();
  function add(word: string, c: Candidate) {
    const key = simple(word);
    if (key.length > 32 || !key || stop.has(key)) return;
    if (
      c.reference === "guide" &&
      hints.get(key)?.reference === "guide" &&
      word !== key
    )
      return;
    hints.set(key, c);
    if (/[，、]/u.test(key)) {
      for (const comma of ["", ",", "，", "；"])
        hints.set(key.replace(/[，、]/gu, comma), c);
    }
  }
  for (const [word, original, kind] of rows) {
    if (word.length < 2) continue;
    // F is a phrase in a tokenizer, not evidence that a phrase is a proverb.
    if (kind === "I" || kind === "P" || kind === "L" || kind === "R")
      add(word, {
        kind: kind === "R" ? "usage" : kind === "L" ? "literary" : "idiom",
        reference: "community",
        head: original || word,
      });
  }
  for (const word of gestureSet) add(word, { kind: "gesture" });
  for (const [word, group] of cueGroups)
    add(word, {
      kind: group === "成语俗语" ? "idiom" : "literary",
      reference: "cue",
      head: word,
    });
  for (const g of guides)
    add(g.word, {
      kind: g.kind === "I" || g.kind === "P" ? "idiom" : "literary",
      reference: "guide",
      head: g.word,
    });
  for (const [word, entry] of sceneByWord)
    add(word, {
      kind:
        entry.scene === "俗语与处世" ||
        (word.length >= 4 && hints.get(word)?.kind === "idiom")
          ? "idiom"
          : "scene",
      reference: "scene",
      head: entry.word,
    });
  return hints;
}

type Features = {
  tag: string;
  category: Category;
  hint?: Candidate;
  key: string;
  frequency: ReturnType<typeof frequency>;
};
function pickGroup({ tag, category, hint, key }: Features) {
  if (hint?.kind === "lead") return "引语待考";
  const scene = sceneByWord.get(key)?.scene;
  if (hint?.kind === "idiom" || (tag === "i" && key.length >= 4))
    return "成语俗语";
  if (cueGroups.has(key)) return cueGroups.get(key)!;
  if (tag === "o" || scene === "细微声响" || sound.test(key)) return "声音";
  if (scene && ["目光", "迟疑与心绪", "欲言又止", "神情与笑意"].includes(scene))
    return "神态心绪";
  if (
    hint?.kind === "gesture" ||
    scene === "手上动作" ||
    scene === "脚步与姿态"
  )
    return "动作";
  if (scene === "光影与风物" || tag === "z" || category === "形容词")
    return "描写";
  if (scene === "官场事务" && category === "其他") return "名物";
  if (scene === "时辰与节奏" || hint?.kind === "literary") return "书面语";
  if (category === "动词") return "动作";
  if (category === "名词") return "名物";
  return "其他";
}

// Score only candidates with positive lexical evidence. A rare spelling by
// itself (e.g. a new character's name or an accidental pair) is not enough.
function selectWriting(
  frequencies: FrequencyIndex,
  item: Pick<Term, "word" | "count" | "documents" | "anchors">,
  f: Features,
  manual: boolean,
): Term | undefined {
  const { key, tag, category, hint, frequency: freq } = f;
  const { zipf } = freq;
  const { count, documents, word, anchors } = item;
  const group = pickGroup(f);
  const scene = sceneByWord.get(key);
  let rareChar: Evidence["rareChar"];
  if (!hint && key.length <= 4 && tag && tag !== "x") {
    for (const ch of key) {
      const v = frequency(frequencies, ch);
      if (
        v.zipf !== undefined &&
        v.row !== undefined &&
        v.zipf < (rareChar?.zipf ?? 2.97)
      )
        rareChar = { word: ch, zipf: v.zipf, row: v.row };
    }
  }
  const marked = hint?.kind === "marked";
  const idiom = group === "成语俗语";
  const phrase =
    tag === "l" &&
    key.length >= 4 &&
    !/(?:起来|下来|下去|上来|出来|上去|进去|过去|不清|不了|的话|时候|着|一下)$/u.test(
      key,
    ) &&
    !/^(?:[一二两三四五六七八九十几你我他这那里是的有没不那了])/u.test(key);
  const rare =
    rareChar &&
    (tag.startsWith("v") || tag.startsWith("a") || tag === "n" || tag === "t");
  const expressive =
    phrase || tag === "z" || tag === "o" || group === "声音" || idiom;
  const notable =
    scene ||
    idiom ||
    hint?.kind === "literary" ||
    hint?.kind === "gesture" ||
    hint?.kind === "lead";
  if (!manual && !marked) {
    if (
      stop.has(key) ||
      (!hint &&
        /^(?:有点|有些|有个|一点|看起来|只见|只听|说完|忽然|他又|可能会|显得|很是|十分)/u.test(
          key,
        )) ||
      noise.test(key) ||
      !/^[\u3400-\u9fff，、,；]+$/u.test(key)
    )
      return;
    if (
      !notable &&
      !hint &&
      !rare &&
      (!tag ||
        tag === "x" ||
        tag.startsWith("nr") ||
        tag === "ns" ||
        tag === "nt" ||
        tag === "nz" ||
        tag === "d" ||
        tag === "t" ||
        tag === "s")
    )
      return;
    if (
      !notable &&
      !expressive &&
      !rare &&
      !hint &&
      (tag === "l" || category === "其他" || key.length > 4)
    )
      return;
    if (!notable && !expressive && !rare && zipf === undefined && !hint) return;
    if (
      !notable &&
      !hint &&
      category === "名词" &&
      /^(?:过|把|了|去|往|哪|得|就|很|个|着|是|这|那|有|上|下|而|其|某|打|想|给|些)/u.test(
        key,
      )
    )
      return;
    if (
      !notable &&
      !expressive &&
      !rare &&
      category === "名词" &&
      (zipf === undefined || zipf > 2.36 || count > Math.max(3, documents * 2))
    )
      return;
    // Strong clues allow slightly more familiar words. Common terms stay in
    // the frequency view, even if they repeat in every chapter.
    const limit = scene
      ? 4.28
      : idiom
        ? 3.85
        : notable || expressive
          ? 3.65
          : rare
            ? 3.35
            : hint
              ? 3.2
              : category === "形容词"
                ? 3.05
                : 2.78;
    if (zipf !== undefined && zipf > limit) return;
    if (!notable && !expressive && !hint && count > Math.max(6, documents * 4))
      return;
    if (
      !notable &&
      !expressive &&
      !hint &&
      /(?:点儿|起来|下来|上去|出来|过来|进去|到了|上来|下去|回去|了一|说着|过去|一下|不了|不住|一声|开了|着|的|上|里|了|们|些|儿)$/u.test(
        key,
      )
    )
      return;
  }
  const reason = manual
    ? "手动选入"
    : hint?.kind === "lead"
      ? "引语提示词 · 出处待考"
      : marked
        ? "自定义保留词"
        : scene
          ? scene.scene
          : hint?.reference === "cue"
            ? group + "线索"
            : idiom
              ? "熟语线索"
              : hint?.kind === "literary"
                ? "书面用词线索"
                : hint?.kind === "gesture"
                  ? "单字动作"
                  : hint?.kind === "usage"
                    ? "低频用词线索"
                    : phrase
                      ? "固定搭配线索"
                      : rareChar
                        ? "含少见用字「" + rareChar.word + "」"
                        : tag === "o"
                          ? "拟声词"
                          : tag === "z"
                            ? "状态描写"
                            : group === "声音"
                              ? "声音线索"
                              : "通用语料中较少见";
  // One Zipf step is a factor of ten. Repetition contributes only a small,
  // bounded tie breaker. It can never turn a generic noun into a top pick.
  const rarity =
    zipf === undefined ? 0 : Math.max(-13, Math.min(34, (3.65 - zipf) * 16));
  const signal = manual
    ? 105
    : marked
      ? 80
      : scene
        ? 52
        : idiom
          ? 50
          : hint?.kind === "literary"
            ? 46
            : hint?.kind === "lead"
              ? 40
              : hint?.kind === "gesture"
                ? 42
                : expressive
                  ? 37
                  : rare
                    ? 29
                    : hint
                      ? 31
                      : category === "名词"
                        ? 9
                        : 22;
  const score =
    signal +
    rarity +
    Math.min(4, Math.log2(documents) * 2) +
    Math.min(2, Math.log2(count)) -
    Math.min(22, Math.max(0, Math.log2(count / documents) - 1.4) * 6) -
    (scene?.scene === "官场事务" && (category === "名词" || category === "其他")
      ? 8
      : 0);
  return {
    word,
    count,
    documents,
    category: idiom ? "短语" : category,
    score: Math.max(1, Math.round(score * 100) / 100),
    anchors,
    selection: {
      group,
      reason,
      reference: hint?.reference,
      head: hint?.head,
      ...freq,
      rareChar,
      manual,
    },
  };
}

function countHit(
  found: Map<string, Count>,
  word: string,
  doc: number,
  sourceId: string,
  start: number,
) {
  let x = found.get(word);
  if (!x) {
    x = { word, count: 0, documents: 0, last: -1, occurrences: 0 };
    found.set(word, x);
  }
  x.count++;
  if (x.last !== doc) {
    x.last = doc;
    x.documents++;
    x.occurrences = 0;
  }
  // Keep room for different books. The panel displays up to eight distinct sentences.
  if (++x.occurrences <= 16 && (x.anchors?.length ?? 0) < 128)
    (x.anchors ??= []).push({ sourceId, start });
}
function categoryFor(hint: Candidate, key: string): Category {
  if (hint.kind === "idiom" || hint.kind === "marked" || hint.kind === "lead")
    return "短语";
  if (key.length === 1) return "动词";
  const scene = sceneByWord.get(key)?.scene;
  if (scene === "细微声响") return "其他";
  if (scene === "手上动作" || scene === "脚步与姿态" || scene === "目光")
    return "动词";
  if (scene === "光影与风物" || scene === "神情与笑意") return "形容词";
  return "其他";
}
export async function studyWords(
  sources: SourceText[],
  opts: SelectionOptions,
  frequencies: FrequencyIndex,
  lexicon: ReturnType<typeof selectionLexicon>,
  onProgress?: (ratio: number) => void,
) {
  // A hint derived from this manuscript must never leak into the next one.
  const hints = new Map(lexicon);
  const localVerbs = new Set<string>();
  for (const { text } of sources) {
    for (const word of sentenceClues(text).keys()) {
      const key = simple(word);
      if (key.length <= 32 && !hints.has(key)) hints.set(key, { kind: "lead" });
    }
  }
  const ignored = new Set(opts.ignored);
  const forceWriting = new Set(opts.asWriting);
  const custom = new Set(opts.custom);
  const nameHints = new Map<string, Name>();
  const tags = new Map<string, string>();
  const fits = sources.map(() => new Set<number>());
  const tokenSizes = sources.map(({ text }) => new Uint8Array(text.length));
  const supported = new Set<string>();
  const explicit = new Set([...(opts.asNames ?? []), ...forceWriting]);
  const setName = (word: string, label: Name) => {
    if (!ignored.has(word) && !forceWriting.has(word) && !nameHints.has(word))
      nameHints.set(word, label);
  };
  // Jieba can separate a surname from its given name (李 / 明说),
  // or split a name before an ordinary word. Require syntactic context.
  const splitName = (text: string, start: number, tag: string) => {
    const next = simple(text.slice(start, start + 7));
    if (!surname.test(next.slice(0, 2))) return;
    if (
      tag !== "nr" &&
      tag !== "x" &&
      !/^[顾任谢张陆白沈苏叶陈李]$/u.test(next[0])
    )
      return;
    const before = text[start - 1] ?? "";
    if (
      before &&
      tag !== "nr" &&
      !/[\s“「。，、！？；：…与和是向从被见找问给着看过叫对跟]/u.test(before)
    )
      return;
    const context =
      /^(?:轻声|忽然|笑了|笑道|疑惑|不禁|答道|急道|追着|忍不住|大声|转身|皱眉|回头|抬头|站起|走到|说道|问道|看着|摇头|点头|推开|没说|长叹|叹了|说|问|喊|瞧|道|叫|对|答|去|从|跟|在|又|和|是|也|看|望|走|站|却|把|被|向)/u;
    for (const n of [2, 3, 4]) {
      const key = next.slice(0, n);
      if (
        key.length !== n ||
        !surname.test(key) ||
        unlikelyPerson.test(key) ||
        falseNames.has(key) ||
        stop.has(key) ||
        hints.has(key) ||
        knownSites.has(key) ||
        locationEnd.test(key)
      )
        continue;
      if (
        !context.test(next.slice(n)) &&
        !(
          n === 3 &&
          /[向着给看问叫对见]/u.test(before) &&
          (!next[n] || /^[，。！？：；”」]/u.test(next[n]))
        )
      )
        continue;
      if (
        /[上下对的和这在没都向给一了他她我又就看说]/u.test(key.slice(1)) ||
        (frequency(frequencies, key).zipf ?? 0) > 3.7
      )
        continue;
      if (tag !== "nr" && (n < 3 || /[衣头手口声脚心眼]$/u.test(key))) continue;
      setName(text.slice(start, start + n), {
        group: "人名",
        reason: "姓氏与句中动作线索",
      });
      return;
    }
  };
  for (const w of opts.asNames ?? [])
    setName(w, { group: "专名", reason: "手动归入命名素材", manual: true });
  for (const w of opts.characters ?? [])
    if (w.length >= 2 && w.length <= 32)
      setName(w, { group: "人名", reason: "所选作品的角色卡" });
  for (const w of knownSites)
    setName(w, { group: "地名", reason: "地点名称线索" });
  for (const w of knownPersons)
    setName(w, { group: "人名", reason: "人物称谓线索" });
  const terms = await analyze(
    sources,
    opts,
    (r) => onProgress?.(0.12 + r * 0.55),
    (word, tag, doc, start, category) => {
      if (word.length === 1) {
        const key = simple(word);
        const verb = tag === "v" || tag === "vg";
        if (
          verb &&
          !hints.has(key) &&
          (frequency(frequencies, key).zipf ?? Infinity) <= 2.5
        ) {
          hints.set(key, { kind: "gesture" });
          localVerbs.add(key);
        }
        if (hints.has(key) && (verb || !localVerbs.has(key)))
          fits[doc].add(start);
        if (tag === "nr" || /^[顾任谢张陆白沈苏叶陈李]$/u.test(word))
          splitName(sources[doc].text, start, tag);
        return;
      }
      if (word.length > 32) return;
      if (category) tokenSizes[doc][start] = word.length;
      const key = simple(word);
      if (category || tag === "x") {
        if (!tags.has(word) || tag !== "x") tags.set(word, tag);
        const n = inferName(key, tag, custom.has(word), hints.get(key));
        const before = sources[doc].text[start - 1] ?? "";
        const tail = simple(
          sources[doc].text.slice(start + word.length, start + word.length + 4),
        );
        if (
          tag === "n" &&
          key.length === 2 &&
          surname.test(key) &&
          !hints.has(key) &&
          !falseNames.has(key) &&
          (frequency(frequencies, key).zipf ?? Infinity) < 2.25 &&
          /^[一-龥](?:急道|说道|问道|笑道|走了|转身|回头|抬头|答道|摇头|点头)/u.test(
            tail,
          ) &&
          !unlikelyPerson.test(key + tail[0]) &&
          !/^[却就才也又忽便对朝一]/u.test(tail)
        )
          setName(word + sources[doc].text[start + word.length], {
            group: "人名",
            reason: "姓氏与句中动作线索",
          });
        if (tag === "x" && /^[问找看向对见给跟]/u.test(key))
          splitName(sources[doc].text, start + word.length - 1, tag);
        const short = word.slice(0, -1);
        if (
          (tag === "x" || tag.startsWith("nr")) &&
          word.length >= 3 &&
          /[来去向给找站说笑道问答叹想看走把在对低抬正又被拿时跟和与也就跑]$/u.test(
            key,
          ) &&
          surname.test(simple(short)) &&
          !unlikelyPerson.test(simple(short)) &&
          !falseNames.has(key) &&
          !hints.has(key)
        )
          setName(short, { group: "人名", reason: "姓氏与后续动词线索" });
        else if (
          n &&
          !(
            /^[张方]/u.test(key) &&
            /[一二三四五六七八九十几多那这两]/u.test(before)
          )
        ) {
          const full = key + tail[0];
          if (
            n.group === "人名" &&
            word.length === 2 &&
            tag === "x" &&
            /^[一-龥](回头|抬头|扭头|转身|说|点头|摇头|走进|站在|笑道|皱眉|问道|轻声|急道|追着|去|从|跟)/u.test(
              tail,
            ) &&
            !unlikelyPerson.test(full) &&
            !/^[却就才也又忽便对朝一]/u.test(tail)
          )
            setName(word + sources[doc].text[start + word.length], n);
          else if (
            n.group === "地名" &&
            !locationEnd.test(key) &&
            /^[宗殿宫城阁堡]/u.test(tail)
          )
            setName(word + sources[doc].text[start + word.length], n);
          else setName(word, n);
        }
      }
      if (hints.has(key)) supported.add(word);
      // HMM can absorb the gesture in an unknown word, or in a verb with a
      // directional complement. Never extract an arbitrary letter of a name.
      if (
        tag === "x" ||
        (word.length <= 3 &&
          /^(?:[^\s](?:起|住|到|紧|着|出|动|嘴|眼|开|去|来|过|手|下|头|了|眉|上|身|出|脚|气|口|在|向|进))$/u.test(
            key,
          ))
      ) {
        for (let j = 0; j < word.length; j++)
          if (gestureSet.has(key[j]) || hints.has(key[j]))
            fits[doc].add(start + j);
      }
    },
  );

  // Scan the unbroken text for dictionary phrases and actions missed by
  // tokenization. Longest matches take precedence, never join across books.
  const documents = sources.length;
  const names = new Map<string, Count>();
  const hits = new Map<string, Count>();
  const index = wordIndex(hints.keys());
  const nameIndex = wordIndex(nameHints.keys());
  const manualIndex = wordIndex(forceWriting);
  const raw = new Map(terms.map((t) => [t.word, t]));
  const protectedWords = new Set<string>();
  // Once a longer name has been confirmed, count its parts only where they
  // also occur as independent tokens. Preserve these positions for citations.
  const fragments = new Set<string>();
  const spans = new Map<string, Set<string>>();
  for (const [doc, { text, id }] of sources.entries()) {
    const normalized = simple(text);
    const occupied = new Uint8Array(text.length);
    let end = 0;
    if (manualIndex.size)
      scanWords(text, manualIndex, (word, start) => {
        if (!ignored.has(word)) {
          occupied.fill(1, start, start + word.length);
          countHit(hits, word, doc, id, start);
        }
      });
    scanWords(text, nameIndex, (word, start) => {
      if (start < end && !explicit.has(word)) return;
      end = start + word.length;
      occupied.fill(1, start, end);
      const sizes = tokenSizes[doc];
      for (let n = start; n < end; n++) {
        const length = sizes[n];
        if (!length || (n === start && length === word.length)) continue;
        const part = text.slice(n, n + length);
        if (!custom.has(part) && !explicit.has(part)) {
          fragments.add(part);
          sizes[n] = 0;
        }
      }
      countHit(names, word, doc, id, start);
    });
    end = 0;
    scanWords(normalized, index, (key, start) => {
      const word = text.slice(start, start + key.length),
        hint = hints.get(key)!;
      // Prefer a whole token to an extension that just adds a locative suffix.
      if (
        hint.reference === "guide" &&
        /[处时]/u.test(key) &&
        hints.has(key.slice(0, -1)) &&
        raw.has(word.slice(0, -1))
      )
        return;
      const manual = explicit.has(word);
      if (ignored.has(word) || manual || !sceneMatch(normalized, start, key))
        return;
      if (
        key.length === 1 &&
        !fits[doc].has(start) &&
        (localVerbs.has(key) ||
          !/^.(?:着|了|过|住|起|紧|下|上|出|一|两|几|嘴|眼|去|来|手|眉|脚|头|身|口|气|在|向)/u.test(
            normalized.slice(start, start + 2),
          ))
      )
        return;
      if (
        (start < end || occupied[start] || occupied[start + key.length - 1]) &&
        !custom.has(word)
      ) {
        if (!hits.has(word)) protectedWords.add(word);
        return;
      }
      if (
        (hint.kind === "usage" ||
          (hint.kind === "literary" &&
            hint.reference === "community" &&
            key.length === 2)) &&
        !supported.has(word)
      )
        return;
      end = start + key.length;
      if (key.length >= 3) {
        for (let offset = 0; offset <= word.length - 2; offset++)
          for (
            let size = 2;
            size <= Math.min(5, word.length - offset);
            size++
          ) {
            const sub = word.slice(offset, offset + size);
            if (sub === word || !raw.has(sub)) continue;
            let larger = spans.get(sub);
            if (!larger) spans.set(sub, (larger = new Set()));
            larger.add(word);
          }
      }
      countHit(hits, word, doc, id, start);
    });

    onProgress?.(0.67 + (0.21 * (doc + 1)) / documents);
  }
  if (fragments.size) {
    for (const [doc, { id, text }] of sources.entries()) {
      const sizes = tokenSizes[doc];
      for (let i = 0; i < sizes.length; i++) {
        if (!sizes[i]) continue;
        const part = text.slice(i, i + sizes[i]);
        if (fragments.has(part) && !hints.has(simple(part)))
          countHit(hits, part, doc, id, i);
      }
    }
  }
  const candidates = new Map<string, Term>();
  function consider(t: Term) {
    const { word } = t;
    if (ignored.has(word) || names.has(word)) return;
    if (
      spans.has(word) &&
      !forceWriting.has(word) &&
      !custom.has(word) &&
      !hits.has(word) &&
      [...spans.get(word)!].some(
        (long) => (hits.get(long)?.count ?? 0) >= t.count,
      )
    )
      return;
    const key = simple(word);
    const flag = custom.has(word) || forceWriting.has(word);
    const hint = custom.has(word)
      ? { kind: "marked" as const }
      : hints.get(key);
    if (
      hint &&
      !hits.has(word) &&
      !flag &&
      (protectedWords.has(word) ||
        hint.reference === "scene" ||
        !sceneMatch(key, 0, key))
    )
      return;
    const tag = tags.get(word) ?? "";
    if (!hint && !flag && !tag) return;
    if (
      !flag &&
      !hint &&
      key.length > 2 &&
      /[着地了]/u.test(key) &&
      hints.has(key.slice(0, -1))
    )
      return;
    if (
      !hint &&
      !flag &&
      key.length === 2 &&
      gestureSet.has(key[0]) &&
      hits.has(word[0]) &&
      /[起紧手嘴住脚眼上下来出]/u.test(key[1])
    )
      return;
    const pick = selectWriting(
      frequencies,
      t,
      {
        key,
        tag,
        hint,
        category: t.category,
        frequency: frequency(frequencies, key),
      },
      forceWriting.has(word),
    );
    if (pick) candidates.set(word, pick);
  }
  for (const t of terms) if (!fragments.has(t.word)) consider(t);
  for (const [word, { count, documents, anchors }] of hits) {
    const category =
      raw.get(word)?.category ??
      categoryFor(hints.get(simple(word)) ?? { kind: "marked" }, simple(word));
    consider({ word, count, documents, anchors, category, score: 0 });
  }
  const named: Term[] = [];
  for (const [word, { count, documents, anchors }] of names) {
    const n = nameHints.get(word)!;
    named.push({
      word,
      count,
      documents,
      anchors,
      score: count,
      category: "名词",
      selection: { ...n, ...frequency(frequencies, simple(word)) },
    });
  }
  const picks = [...candidates.values()].sort(
    (a, b) => b.score - a.score || b.documents - a.documents,
  );
  named.sort((a, b) => b.count - a.count || b.documents - a.documents);
  // Keep independent limits. A single occurrence can still be selected from
  // below the 30,000th most frequent token of a long novel.
  terms.sort((a, b) => b.count - a.count || b.score - a.score);
  const totals = {
    writing: picks.length,
    frequency: terms.length,
    names: named.length,
  };
  onProgress?.(0.94);
  return {
    terms: terms.slice(0, 30000),
    writing: picks.slice(0, 30000),
    names: named.slice(0, 30000),
    totals,
  };
}
