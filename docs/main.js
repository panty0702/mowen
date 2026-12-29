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

// Actual scores, counts and citations from 示例/天庭打工日常-写作选词.csv
// and the three AI-written stories in 示例/. The app computes them locally.
const sample = {
  朱批: {
    kind: "名词",
    count: 2,
    books: 1,
    score: 69.32,
    examples: [
      ["纸背上多了一行朱批。", "奉旨准时下班"],
      ["我捧着朱批，美滋滋地去南天门打卡。", "奉旨准时下班"],
    ],
  },
  一炷香: {
    kind: "名词",
    count: 3,
    books: 1,
    score: 75.6,
    examples: [
      ["圣旨送到考勤房时，离酉时还剩一炷香。", "奉旨准时下班"],
      ["一炷香后，天庭下班了。", "奉旨准时下班"],
      ["又一炷香后，整个天庭都挤在了我的窗户底下。", "奉旨准时下班"],
    ],
  },
  卯时: {
    kind: "名词",
    count: 1,
    books: 1,
    score: 74.48,
    examples: [
      ["“请于明日卯时，向众仙官分享准时下班的心得。”", "奉旨准时下班"],
    ],
  },
  甜滋滋: {
    kind: "形容词",
    count: 2,
    books: 1,
    score: 72,
    examples: [
      ["金鸡头一回打卡，石头里传出一道甜滋滋的女声。", "金鸡告了我一状"],
      ["背后忽然响起一道甜滋滋的女声。", "金鸡告了我一状"],
    ],
  },
  捻: {
    kind: "动词",
    count: 2,
    books: 1,
    score: 62.6,
    examples: [
      [
        "掌管天条的仙官捻了捻胡子，提议在东海另立一块打卡石。",
        "金鸡告了我一状",
      ],
    ],
  },
  檐角: {
    kind: "名词",
    count: 1,
    books: 1,
    score: 80,
    examples: [
      [
        "最后一张挂在檐角，月老踩着我的肩膀，拿红线套了三回才把它摘下来。",
        "奉旨准时下班",
      ],
    ],
  },
  洋洋洒洒: {
    kind: "短语",
    count: 1,
    books: 1,
    score: 78,
    examples: [
      [
        "状纸是月老代写的，洋洋洒洒两大张，末尾按了个油亮的爪印。",
        "金鸡告了我一状",
      ],
    ],
  },
  洇: {
    kind: "动词",
    count: 1,
    books: 1,
    score: 74.96,
    examples: [
      ["次日天边才洇开一线鱼肚白，东海传来一声嘹亮的鸡鸣。", "金鸡告了我一状"],
    ],
  },
  鸡鸣: {
    kind: "名词",
    count: 3,
    books: 1,
    score: 62.96,
    examples: [
      [
        "我把考勤簿翻到第一页，“照天条，凡当值的仙官，须在头一声鸡鸣之前，来南天门打卡。”",
        "金鸡告了我一状",
      ],
      ["“臣也觉得妥当。只是这头一声鸡鸣，得它去东海叫。”", "金鸡告了我一状"],
      ["次日天边才洇开一线鱼肚白，东海传来一声嘹亮的鸡鸣。", "金鸡告了我一状"],
    ],
  },
  蘸: {
    kind: "动词",
    count: 2,
    books: 1,
    score: 57.64,
    examples: [
      ["月老端详片刻，蘸了蘸墨，在底下添上一行小字。", "月老的加班单"],
    ],
  },
  顺遂: {
    kind: "形容词",
    count: 2,
    books: 1,
    score: 48,
    examples: [
      ["“您已迟到。扣三点功德。祝您仙途顺遂。”", "金鸡告了我一状"],
      ["“打卡成功。祝您仙途顺遂。”", "金鸡告了我一状"],
    ],
  },
  扑棱: {
    kind: "动词",
    count: 1,
    books: 1,
    score: 65,
    examples: [
      ["金鸡扑棱着翅膀飞回来，在南天门绕了足足八圈。", "金鸡告了我一状"],
    ],
  },
  蓑衣: {
    kind: "名词",
    count: 1,
    books: 1,
    score: 67.6,
    examples: [
      [
        "守将眼神不好，月老披着蓑衣来上班，他给扫帚星画了半年的圈。",
        "金鸡告了我一状",
      ],
    ],
  },
};
const groups = [
  ["朱批", "一炷香", "卯时", "甜滋滋"],
  ["捻", "檐角", "洋洋洒洒", "洇"],
  ["鸡鸣", "蘸", "顺遂", "扑棱", "蓑衣"],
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
    const { kind, score } = sample[word];
    button.type = "button";
    button.textContent = word;
    button.dataset.kind = kind;
    button.style.setProperty(
      "--weight",
      (1.24 + (score - 48) * 0.039).toFixed(2) + "em",
    );
    button.addEventListener("click", () =>
      readWord(word, word === active ? position + 1 : 0),
    );
    row.append(button);
  }
  cloud.append(row);
}
another.addEventListener("click", () => readWord(active, position + 1));
readWord("洋洋洒洒");
cloud.hidden = false;
