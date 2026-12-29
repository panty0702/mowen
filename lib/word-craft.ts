import type { LocalDictionary, Edition } from "./reading-dictionary";
import { visitTokens } from "./vocabulary";
import { scanWords, wordIndex } from "./reading-index";
import {
  sceneByWord,
  sceneMatch,
  simple,
  type CraftCategory,
} from "./word-scenes";
import { guides } from "./reading-guides";

export type Span = { start: number; text: string };
export type CraftHit = {
  kind: CraftCategory;
  main: Span;
  pair?: Span;
  related?: string;
  reason: string;
  weight: number;
};
const gesture =
  /^(?:捻|拈|掖|挪|攥|搓|抠|揣|掬|擎|抡|踮|叩|攀|蹭|拂|抿|捋|蘸|拾|攒|憋|颤|挑|扯|揉|扭|抚|抹|瞟|瞥|蹙|瞪|瞧|端详|踱|摩挲|捧|啄|拎|拽|捏|掂|眯|攥紧|抬手|仰头|低头|跺脚|扼|咬|歪|推|挤|托|翻|嚼|仰|揪|攥住|拧|撇|蹲|攒|举|捶|掀|拽|觑|眺望|凝视|踉跄|蹒跚|翕动|摇头|点头|摆手|咳嗽|囁嚅|嗫嚅)$/u;
const particles =
  /^(?:了|起|着|过|的|地|下|上|一|个|把|口|把|两|几|半|只|把|点|张|份|颗|圈|块|眼|阵|些|片|足)$/u;
const verbStop =
  /^(?:是|有|说|想|要|觉得|问|知道|给|叫|去|看|听|来|做|在|成|到|对|让|都|为|又|能|会|没|得|被|从|像|当|也|算|好|还|着|了|过|将|就|可|于|用|却|等|便|打|下|上|把|才|太|及|拿|指|道|跟|叫|比|回|住|不是|没有|发现|只见|看见|起来|下去|这样|什么|他们|这个|我们)$/u;
const classic =
  /主簿|小吏|官差|衙门|衙役|奏折|仙官|上仙|员外|御史|门神|朝廷|天庭|天宫|天帝|南天门|玉帝|龙王|判官|雷公|天条|文昌殿|奉旨|领旨|月老|阎王|俸禄|禄米|太守|小的|朱批|点卯|王爷|微臣|陛下|本官|圣旨|掌柜/gu;
const modern =
  /考勤|打卡|绩效|借调|请假|调休|旷工|周报|工资|年终奖|加班|下班|上班|调岗|报销|审批|员工|同事|全勤|开会|职称|摸鱼|背锅|甩锅|复盘|排班|工位|裁员|劝退|奖金|提成|补贴|合同|辞职|请示|手机|快递|外卖|报表|年假|流程|部门|单位|主管|工牌|内卷|通勤|公积金|加急|电梯|业绩|[Kk][Pp][Ii]/gu;
const twist =
  /(?:俗话说(?:得好)?|老话说|常言道|古人云|有道是|正所谓|有句老话(?:说)?|俗语说|都说)[“「《、，：: \t]*([^。！？!\n\r；;”」》]{3,28})/gu;
const hinge =
  /(?:一语双关|话里有话|弦外之音|言外之意|谐音|同音|顾名思义|名副其实|字面意思|另有所指|一语两关|说的就是|可不就是|照字面|取其谐音|一语双意|断句|牵线|画饼|画大饼|背锅|甩锅|摸鱼|拍马屁|吃土|抬杠|穿小鞋|打水漂|开天窗|放鸽子|一毛不拔|铁饭碗|过桥拆板|骑虎难下|走后门|天花板|加薪|炒鱿鱼)/gu;

export function idiomMatcher(editions: Edition[]) {
  const words = new Map<string, string>();
  const halves = new Map<string, string[]>();
  for (const e of editions)
    for (const [row, tag] of Object.entries(e.meta.tags)) {
      if (tag !== "I" && tag !== "P") continue;
      const head = e.meta.titles[Number(row) - 2].trim();
      const w = simple(head);
      if (w.length < 4 || w.length > 24) continue;
      words.set(w, head);
    }
  for (const w of words.keys())
    if (w.length === 4) {
      for (const key of ["p" + w.slice(0, 2), "s" + w.slice(2)]) {
        const a = halves.get(key) ?? [];
        a.push(w);
        halves.set(key, a);
      }
    }
  const known = wordIndex(
    [
      ...new Set([
        ...guides
          .filter((g) => g.kind === "I" || g.kind === "P")
          .map((g) => simple(g.word)),
        ...[...sceneByWord]
          .filter(([, s]) => s.scene === "俗语与处世")
          .map(([k]) => k),
      ]),
    ].filter((w) => w.length >= 4),
  );
  const index = wordIndex(words.keys());
  return (
    text: string,
    emit: (at: number, length: number, word: string, near: boolean) => void,
  ) => {
    scanWords(text, index, (w, i) => emit(i, w.length, words.get(w)!, false));
    scanWords(text, known, (w, i) => {
      if (!words.has(w)) emit(i, w.length, w, false);
    });
    // Candidate substitution of one Han character only; the same prefix
    // or suffix by itself is insufficient. This never assigns an origin.
    for (let i = 0; i <= text.length - 4; i++) {
      const p = halves.get("p" + text.slice(i, i + 2)),
        s = halves.get("s" + text.slice(i + 2, i + 4));
      if (!p && !s) continue;
      const part = text.slice(i, i + 4);
      if (!/^\p{Script=Han}{4}$/u.test(part) || words.has(part)) continue;
      if (
        !/[\s，。！？「」“”‘’：；、,.!?]/u.test(text[i - 1] ?? " ") &&
        !/[\s，。！？「」“”‘’：；、,.!?]/u.test(text[i + 4] ?? " ")
      )
        continue;
      for (const candidate of [...(p ?? []), ...(s ?? [])]) {
        if (
          +(part[0] !== candidate[0]) +
            +(part[1] !== candidate[1]) +
            +(part[2] !== candidate[2]) +
            +(part[3] !== candidate[3]) ===
          1
        ) {
          emit(i, 4, words.get(candidate)!, true);
          break;
        }
      }
    }
  };
}

export async function extractCraft(
  raw: string,
  text: string,
  dict: LocalDictionary,
  matchIdioms: ReturnType<typeof idiomMatcher>,
  candidate: (word: string, kind: string) => void,
  muted: Set<string>,
) {
  const groups = new Map<CraftCategory, Map<string, CraftHit>>();
  const actions = new Map<string, Span>();
  const span = (i: number, n: number) => ({
    start: i,
    text: raw.slice(i, i + n),
  });
  function put(
    kind: CraftCategory,
    main: Span,
    reason: string,
    weight = 1,
    pair?: Span,
    related?: string,
  ) {
    const key = main.text;
    if (muted.has(simple(key)) || key.length > 48 || !key.trim()) return;
    let set = groups.get(kind);
    if (!set) {
      set = new Map();
      groups.set(kind, set);
    }
    if (!set.has(key) && set.size >= 700) return;
    if ((set.get(key)?.weight ?? 0) >= weight) return;
    set.set(key, { kind, main, pair, reason, weight, related });
  }
  const action = (part: Span, score: number) => {
    if (!part.text.trim() || muted.has(simple(part.text))) return;
    put("动作细节", part, "动作词与附近的对象", score);
    const previous = actions.get(part.text);
    if (!previous) {
      if (actions.size < 12000) actions.set(part.text, part);
      return;
    }
    if (part.start - previous.start < 12 || part.text.length < 2) return;
    put("前后呼应", previous, "同一措辞在同一篇中再次出现", score + 2, part);
  };
  type Token = { w: string; tag: string; at: number };
  let left: Token | undefined;
  const connectors: string[] = [];
  await visitTokens(text, (w, tag, at, category) => {
    const scene = sceneByWord.get(w);
    if (tag === "i" && w.length >= 4 && dict.exact(w))
      put(
        "熟语与化用",
        span(at, w.length),
        "分词标为熟语，辞书收录对应词目",
        4,
      );
    if (
      (scene && sceneMatch(text, at, w)) ||
      (category &&
        !/^(nr|ns|nt|nz|m|r|p|x)/u.test(tag) &&
        !verbStop.test(w) &&
        w.length <= 12)
    ) {
      candidate(w, tag);
    }
    if (!/^\p{Script=Han}{1,14}$/u.test(w)) {
      left = undefined;
      connectors.length = 0;
      return;
    }
    const isAction =
      gesture.test(w) ||
      (w === "呵" && sceneMatch(text, at, w)) ||
      (scene && ["手上动作", "脚步与姿态"].includes(scene.scene));
    if (isAction) {
      const tail = text
        .slice(at, at + 10)
        .match(
          /^(?:呵(?:了)?(?:一|几|两)?口气|捻起|蘸(?:足|了)?朱砂|攥紧|仰起脸|推开|打了个趔趄|[一-鿿]{1,2}了[一两]下|摸出|点了点头|摇了摇头|拍了拍|捋了捋|袖手旁观)/u,
        )?.[0];
      action(span(at, tail?.length ?? w.length), tail ? 7 : 3);
    }
    if (
      left &&
      connectors.length < 4 &&
      (particles.test(w) || /^[uqm]/.test(tag)) &&
      w.length <= 2
    ) {
      connectors.push(w);
      return;
    }
    if (
      left &&
      w !== left.w &&
      at > left.at &&
      at - left.at + w.length <= 14 &&
      !muted.has(left.w) &&
      !muted.has(w)
    ) {
      const part = span(left.at, at - left.at + w.length);
      const object =
        /^n(?![rst])/u.test(tag) ||
        /^(气|头|手|眼|口|纸|字|印|笔|灯|嘴|门|脸|腰|肩|袖|茶|雪|雨|风|火|夜|水|线|声|账|剑|纸条|眼神|目光)$/u.test(
          w,
        );
      const isVerb =
        /^v/u.test(left.tag) || gesture.test(left.w) || left.w === "呵";
      if (
        object &&
        !/^(?:长长|许多|好多|一些|一点|一下|几句|个人|一声|可能|时候|今天|现在|明天|时间|此刻|地方|一下子|半天|自己|两侧|一个|东西|这时)$/u.test(
          w,
        ) &&
        isVerb &&
        !/^(?:剩|走|见|完|应该|需要|表示|希望|开始|不敢|继续|准备|决定|进行|离开|不要|听见|所谓|露出过|以为|出来|过去|下来|进去|还能|好像)$/u.test(
          left.w,
        ) &&
        !verbStop.test(left.w) &&
        !connectors.some((x) =>
          /^(?:的|地|之|们|吗|吧|呢|跟|把|就|得)$/u.test(x),
        )
      ) {
        const precise = !!sceneByWord.get(left.w) || gesture.test(left.w);
        put(
          "动宾搭配",
          part,
          "动词「" + left.w + "」和名词「" + w + "」",
          precise ? 6 : 2,
        );
        if (precise) action(part, 5);
      } else if (
        (object &&
          (/^(?:a|z|b|o)/u.test(left.tag) ||
            (connectors.includes("的") && /^(?:vn|d)/u.test(left.tag)))) ||
        (/^v/u.test(tag) &&
          (/^(?:a|z)/u.test(left.tag) ||
            connectors.includes("地") ||
            /^(?:悄悄|偷偷|暗暗|轻轻|缓缓|渐渐|默默|猛然|忽然|倏然|使劲|远远|重重|紧紧|急忙|连忙|微微|慢慢|冷冷|来回|反复|细细|小心|仔细|高声|低声)$/u.test(
              left.w,
            )))
      ) {
        if (!verbStop.test(left.w) && left.w.length >= 2)
          put(
            "修饰语",
            part,
            "「" + left.w + "」与「" + w + "」相邻",
            connectors.length ? 6 : 2,
          );
      }
    }
    left = { w, tag, at };
    connectors.length = 0;
  });
  // Keep the literal source span even when the tokenizer joined two words.
  for (const m of text.matchAll(
    /呵(?:了)?(?:一|几|两)?口气|蘸(?:足|了)?朱砂|捻起|攥紧|捋了捋|翻了翻|摇了摇头|点了点头|(?:低|抬)(?:了)?(?:一|下)?头|(?:眨|眯|瞪)(?:了)?(?:一|两)?(?:下)?眼|(?:抬|抖|拂|伸|缩|抽|拍|挥)(?:起|过|了)?(?:手|袖|肩|腿)/gu,
  )) {
    action(span(m.index, m[0].length), 8);
  }
  for (const m of text.matchAll(
    /([\p{Script=Han}]{2,4})(的|地)([\p{Script=Han}]{1,4})(?=[，。！？；\s“”])/gu,
  )) {
    if (
      !/(?:斑驳|油亮|干净|端正|细细|轻轻|重重|晶莹|漆黑|沉沉|雪白|金黄|黯淡|斑斓|陈旧|昏暗|温热|冰冷|苍白|干瘪|滚烫|破旧|苍老|凛冽|颤巍巍|窣窣)$/u.test(
        m[1],
      )
    )
      continue;
    const n =
      m[1].length === 4 && m[1][0] === m[1][1]
        ? 4
        : m[1].length === 3 && m[1][1] === m[1][2]
          ? 3
          : 2;
    const object = m[3].replace(/[里间上中下旁边前后去过着了的]$/u, "");
    if (!object || /^(?:那|这|什么|一样|自己|他|她|我|你|它)$/u.test(object))
      continue;
    put(
      "修饰语",
      span(m.index + m[1].length - n, n + 1 + object.length),
      "修饰词和「" + m[2] + "」后的落点",
      4,
    );
  }
  matchIdioms(text, (at, n, head, near) => {
    const s = span(at, n);
    if (!dict.exact(head)) return;
    put(
      "熟语与化用",
      s,
      near
        ? "与「" + head + "」相差一字，可能是改写或巧合"
        : "辞书收有同形或对应字形的熟语",
      near ? 8 : 5,
      undefined,
      head,
    );
    if (!near) candidate(text.slice(at, at + n), "i");
  });
  for (const m of text.matchAll(twist)) {
    const s = span(m.index + m[0].length - m[1].length, m[1].length);
    put(
      "熟语与化用",
      s,
      dict.exact(s.text) ? "有引语提示和对应词条" : "引语提示，出处待考",
      7,
    );
  }
  for (const m of text.matchAll(hinge)) {
    put(
      "双关线索",
      span(m.index, m[0].length),
      "可能兼有字面与引申含义，需回看语境",
      4,
    );
  }
  for (const m of text.matchAll(/红线|姻缘|绷直|打结/gu)) {
    if (
      m[0] === "红线" &&
      /(?:打了?个结|系|绷直|套了|牵|理清)/u.test(
        text.slice(m.index, m.index + 28),
      )
    )
      put(
        "双关线索",
        span(m.index, 2),
        "红线与实际拉扯、系结的动作相遇，试读两层意思",
        6,
      );
  }
  const old = [...text.matchAll(classic)].map((m) =>
    span(m.index, m[0].length),
  );
  let i = 0;
  for (const m of text.matchAll(modern)) {
    if (
      m[0] === "年假" &&
      /[十百千两一二三四五六七八九\d]/u.test(text[m.index - 1] ?? "")
    )
      continue;
    if (!old.length) break;
    while (
      i + 1 < old.length &&
      Math.abs(old[i + 1].start - m.index) < Math.abs(old[i].start - m.index)
    )
      i++;
    const d = Math.abs(old[i].start - m.index);
    if (d <= 75 && !muted.has(simple(old[i].text)))
      put(
        "古今反差",
        span(m.index, m[0].length),
        "旧称「" + old[i].text + "」与现代用语相距 " + d + " 字位",
        d < 19 ? 7 : 3,
        old[i],
      );
  }
  return [...groups.values()].flatMap((g) =>
    [...g.values()]
      .sort((a, b) => b.weight - a.weight || a.main.start - b.main.start)
      .slice(0, 150),
  );
}
