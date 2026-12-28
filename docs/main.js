// This page uses only local assets. All downloads are ordinary public links.
const get = (selector) => document.querySelector(selector);
const menu = get(".menu");
const mobile = window.matchMedia("(max-width: 780px)");
function setMenu(open) {
  menu.setAttribute("aria-expanded", String(open));
  menu.setAttribute("aria-label", open ? "收起导航" : "展开导航");
}
menu.hidden = false;
menu.addEventListener("click", () =>
  setMenu(menu.getAttribute("aria-expanded") !== "true"),
);
get("#nav").addEventListener("click", () => setMenu(false));
document.addEventListener("click", (event) => {
  if (!event.target.closest(".header-in")) setMenu(false);
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && menu.getAttribute("aria-expanded") === "true") {
    setMenu(false);
    menu.focus();
  }
});
mobile.addEventListener("change", () => setMenu(false));

// The static links still open the corresponding screenshots without JavaScript.
const tabs = Array.from(document.querySelectorAll(".tab"));
const preview = get("#preview");
const image = get("#screen-image");
const screenLink = get(".screen");
const viewer = get("#viewer");
const large = get("#large");
const magnify = get("#magnify");
let current = 0;
get(".tabs").setAttribute("role", "tablist");
preview.setAttribute("role", "tabpanel");

function selectTab(index, moveFocus = false) {
  current = (index + tabs.length) % tabs.length;
  const tab = tabs[current];
  tabs.forEach((item) => {
    item.classList.toggle("selected", item === tab);
    item.setAttribute("aria-selected", String(item === tab));
    item.tabIndex = item === tab ? 0 : -1;
  });
  preview.setAttribute("aria-labelledby", tab.id);
  get("#caption").textContent = tab.dataset.description;
  image.src = tab.href;
  image.alt = tab.dataset.alt;
  screenLink.href = tab.href;
  screenLink.setAttribute(
    "aria-label",
    "放大查看" + tab.textContent.trim() + "界面",
  );
  if (moveFocus) tab.focus();
}
tabs.forEach((tab, index) => {
  tab.setAttribute("role", "tab");
  tab.setAttribute("aria-controls", "preview");
  tab.addEventListener("click", (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
      return;
    event.preventDefault();
    selectTab(index);
  });
  tab.addEventListener("keydown", (event) => {
    const destinations = {
      ArrowRight: index + 1,
      ArrowLeft: index - 1,
      Home: 0,
      End: tabs.length - 1,
      " ": index,
    };
    if (!Object.hasOwn(destinations, event.key)) return;
    event.preventDefault();
    selectTab(destinations[event.key], true);
  });
});
selectTab(0);
function zoom(on) {
  get(".viewer-in").classList.toggle("zoom", on);
  magnify.textContent = on ? "适应窗口" : "查看原尺寸";
  magnify.setAttribute("aria-pressed", String(on));
  const box = get(".picture");
  box.scrollLeft = on ? (box.scrollWidth - box.clientWidth) / 2 : 0;
  box.scrollTop = 0;
}
screenLink.addEventListener("click", (event) => {
  if (
    !viewer.showModal ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey ||
    event.altKey
  )
    return;
  event.preventDefault();
  large.src = image.src;
  large.alt = image.alt;
  get("#view-name").textContent = tabs[current].textContent.trim();
  zoom(false);
  viewer.showModal();
});
magnify.addEventListener("click", () =>
  zoom(!get(".viewer-in").classList.contains("zoom")),
);
get("#dismiss").addEventListener("click", () => viewer.close());
viewer.addEventListener("click", (event) => {
  if (event.target === viewer) viewer.close();
});
viewer.addEventListener("close", () =>
  screenLink.focus({ preventScroll: true }),
);

// The counts and excerpts come from 示例/天庭打工日常-词频表.csv and the three
// stories in 示例/. The full local app performs segmentation and ranking.
const sample = {
  月老: {
    kind: "名词",
    count: 20,
    books: 3,
    examples: [
      [
        "状纸是月老代写的，洋洋洒洒两大张，末尾按了个油亮的爪印。",
        "金鸡告了我一状",
      ],
      ["“走啊，”月老冲我招手，“南天门外新开了家烤栗子铺。”", "奉旨准时下班"],
      ["月老递来一张加班单，事由一栏填了四个字。", "月老的加班单"],
    ],
  },
  打卡: {
    kind: "动词",
    count: 17,
    books: 3,
    examples: [
      ["事情得从天庭新换的打卡石说起。", "金鸡告了我一状"],
      ["电母说她还没打卡，雷公把她那只手也按在石头上了。", "奉旨准时下班"],
      [
        "回南天门打卡时，我在加班单的查验意见里写道，所报属实，另有兼差。",
        "月老的加班单",
      ],
    ],
  },
  功德: {
    kind: "名词",
    count: 12,
    books: 3,
    examples: [
      [
        "如今换了打卡石，往上一按，姓名、时辰、当月还剩多少功德，一清二楚。",
        "金鸡告了我一状",
      ],
      ["“恭喜您，本月加班功德位列天庭第一。”", "奉旨准时下班"],
      [
        "上月有位仙官借口巡视银河，领了八十点加班功德，叫人在下游捞着了。",
        "月老的加班单",
      ],
    ],
  },
  加班: {
    kind: "动词",
    count: 12,
    books: 3,
    examples: [
      [
        "可鸡还没叫，打卡石就认作前一天，反倒给它记了一笔加班。",
        "金鸡告了我一状",
      ],
      ["掌印仙官捧着朱印立在旁边，问我这会儿算不算加班。", "奉旨准时下班"],
      ["月老递来一张加班单，事由一栏填了四个字。", "月老的加班单"],
    ],
  },
  天庭: {
    kind: "名词",
    count: 11,
    books: 3,
    examples: [
      ["我在天庭管考勤。", "金鸡告了我一状"],
      ["玉帝下旨，天庭从今日起，酉时一到，所有仙官准时下班。", "奉旨准时下班"],
      ["天庭这阵子查得严。", "月老的加班单"],
    ],
  },
  南天门: {
    kind: "名词",
    count: 9,
    books: 3,
    examples: [
      [
        "上任第三天，南天门那只报晓的金鸡就把我告到了玉帝跟前。",
        "金鸡告了我一状",
      ],
      ["“走啊，”月老冲我招手，“南天门外新开了家烤栗子铺。”", "奉旨准时下班"],
      [
        "回南天门打卡时，我在加班单的查验意见里写道，所报属实，另有兼差。",
        "月老的加班单",
      ],
    ],
  },
  仙官: {
    kind: "名词",
    count: 10,
    books: 3,
    examples: [
      [
        "我把考勤簿翻到第一页，“照天条，凡当值的仙官，须在头一声鸡鸣之前，来南天门打卡。”",
        "金鸡告了我一状",
      ],
      ["玉帝下旨，天庭从今日起，酉时一到，所有仙官准时下班。", "奉旨准时下班"],
      [
        "上月有位仙官借口巡视银河，领了八十点加班功德，叫人在下游捞着了。",
        "月老的加班单",
      ],
    ],
  },
  红线: {
    kind: "名词",
    count: 8,
    books: 2,
    examples: [
      ["“瞧见他俩手腕上的红线没有？”", "月老的加班单"],
      [
        "最后一张挂在檐角，月老踩着我的肩膀，拿红线套了三回才把它摘下来。",
        "奉旨准时下班",
      ],
      [
        "两根红线从袖口里探出来，毛茸茸的线头挨得极近，中间只差一粒芝麻。",
        "月老的加班单",
      ],
    ],
  },
  考勤: {
    kind: "名词",
    count: 6,
    books: 3,
    examples: [
      ["我在天庭管考勤。", "金鸡告了我一状"],
      ["圣旨送到考勤房时，离酉时还剩一炷香。", "奉旨准时下班"],
      ["次日早饭，考勤房每人多了碗馄饨。", "月老的加班单"],
    ],
  },
  玉帝: {
    kind: "名词",
    count: 7,
    books: 2,
    examples: [
      [
        "上任第三天，南天门那只报晓的金鸡就把我告到了玉帝跟前。",
        "金鸡告了我一状",
      ],
      ["玉帝下旨，天庭从今日起，酉时一到，所有仙官准时下班。", "奉旨准时下班"],
      ["玉帝拎起来闻了闻。", "金鸡告了我一状"],
    ],
  },
  打卡石: {
    kind: "短语",
    count: 8,
    books: 2,
    examples: [
      ["事情得从天庭新换的打卡石说起。", "金鸡告了我一状"],
      ["“朕记得，天庭有块打卡石？”", "奉旨准时下班"],
      [
        "如今换了打卡石，往上一按，姓名、时辰、当月还剩多少功德，一清二楚。",
        "金鸡告了我一状",
      ],
    ],
  },
  下班: {
    kind: "动词",
    count: 6,
    books: 1,
    examples: [
      ["玉帝下旨，天庭从今日起，酉时一到，所有仙官准时下班。", "奉旨准时下班"],
      ["一炷香后，天庭下班了。", "奉旨准时下班"],
    ],
  },
  迟到: {
    kind: "动词",
    count: 4,
    books: 1,
    examples: [
      ["“您已迟到。扣三点功德。祝您仙途顺遂。”", "金鸡告了我一状"],
      ["迟到一回，扣三点功德。", "金鸡告了我一状"],
    ],
  },
};
const groups = [
  ["仙官", "功德", "打卡石", "南天门"],
  ["加班", "月老", "打卡", "天庭"],
  ["红线", "迟到", "考勤", "玉帝", "下班"],
];
const cloud = get("#cloud-demo");
const another = get("#another");
let active;
let position = 0;
function readWord(word, index = 0) {
  active = word;
  const { kind, count, books, examples } = sample[word];
  position = index % examples.length;
  const [line, title] = examples[position];
  get("#term").textContent = word;
  get("#stats").textContent =
    kind + " · 出现 " + count + " 次 · " + books + " 篇";
  get("#source").textContent = "《" + title + "》";
  const quote = get("#example");
  quote.replaceChildren();
  line.split(word).forEach((text, i) => {
    if (i > 0) {
      const mark = document.createElement("mark");
      mark.textContent = word;
      quote.append(mark);
    }
    quote.append(text);
  });
  for (const button of cloud.querySelectorAll("button")) {
    button.setAttribute("aria-pressed", String(word === button.textContent));
  }
  another.hidden = examples.length < 2;
}
for (const group of groups) {
  const row = document.createElement("div");
  row.className = "cluster";
  for (const word of group) {
    const button = document.createElement("button");
    const { kind, count } = sample[word];
    button.type = "button";
    button.textContent = word;
    button.dataset.kind = kind;
    button.style.setProperty(
      "--weight",
      (1.18 + count * 0.117).toFixed(2) + "em",
    );
    button.addEventListener("click", () =>
      readWord(word, word === active ? position + 1 : 0),
    );
    row.append(button);
  }
  cloud.append(row);
}
another.addEventListener("click", () => readWord(active, position + 1));
readWord("打卡石");
cloud.hidden = false;
