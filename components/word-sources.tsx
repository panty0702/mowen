import { useId, useMemo, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Bookmark,
  ChevronDown,
  ChevronRight,
  ClipboardPaste,
  Cloud,
  FolderInput,
  FolderPlus,
  FolderTree,
  History,
  LibraryBig,
  LoaderCircle,
  MoreHorizontal,
  PencilLine,
  PenTool,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import type { CreativeLibrary } from "@/lib/creative-library";
import {
  homePage,
  shelfId,
  updateShelf,
  type StudyPage,
  type Navigate,
  type Shelf,
} from "@/lib/book-shelves";
import type { SourceText } from "@/lib/vocabulary";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogHeader,
  DialogDescription,
} from "./ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";

export function ShelfNav({
  page,
  home,
  chosen,
  study,
  saved,
  count,
}: {
  page: StudyPage;
  home: () => void;
  chosen: SourceText[];
  study: () => void;
  saved: () => void;
  count: number;
}) {
  return (
    <>
      <nav className="wc-links" aria-label="研习导航">
        <h3>词汇研习</h3>
        <button
          onClick={home}
          aria-current={page.step === "library" ? "page" : undefined}
        >
          <FolderTree />
          书籍分类
        </button>
        <button onClick={saved}>
          <Bookmark />
          我的收藏{count > 0 && <small>{count}</small>}
        </button>
        <button onClick={study}>
          <PenTool />
          用词研习
        </button>
        {page.step === "analysis" && (
          <div className="wc-analyzed">
            <h3>本次分析 · {chosen.length} 本</h3>
            {chosen.slice(0, 6).map((b) => (
              <span key={b.id} title={b.title}>
                {b.title}
              </span>
            ))}
            {chosen.length > 6 && <span>另有 {chosen.length - 6} 本</span>}
          </div>
        )}
      </nav>
      <div className="wc-sidebar-footer" aria-hidden="true">
        <svg
          viewBox="0 0 250 152"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <linearGradient id="wc-ridge" x1="0" y1="0" x2="0" y2="1">
              <stop stopColor="#91b3a8" />
              <stop offset="1" stopColor="#dae7e0" stopOpacity="0.05" />
            </linearGradient>
            <filter id="wc-paper" x="-10%" y="-10%" width="120%" height="120%">
              <feTurbulence
                baseFrequency=".07 .055"
                numOctaves="4"
                seed="6"
                result="f"
              />
              <feDisplacementMap in="SourceGraphic" in2="f" scale="12" />
            </filter>
          </defs>
          <circle cx="167" cy="54" r="18" fill="#dba07f" opacity=".62" />
          <g fill="url(#wc-ridge)" filter="url(#wc-paper)">
            <path
              opacity=".35"
              d="M-5 100L49 62 58 73 91 57 108 72 130 64 149 72 170 62 188 66 215 52 224 62 256 49V123H-5Z"
            />
            <path
              opacity=".56"
              d="M-8 66L21 57 69 84 89 80 119 100 144 90 155 86 176 79 184 82 211 63 218 78 254 59V130H-8Z"
            />
            <path
              opacity=".65"
              d="M-7 84L26 75 64 92 100 100 127 107 172 114 207 93 224 97 255 88V142H-7Z"
            />
            <path
              opacity=".87"
              d="M-5 74L20 98 51 99 76 111 112 122 178 137 206 115 235 108 256 96V154H-5Z"
            />
          </g>
          <g stroke="#50766b" strokeLinecap="round" strokeWidth="1.1">
            <path d="M73 28q4 0 7 4 1-4 6-6M96 37q3-1 6 2 1-3 4-4M58 41q2 0 4 2 1-3 4-4" />
            <path opacity=".55" d="M136 122h38m-56 6h28m-39 12h12m26-27h33" />
          </g>
        </svg>
      </div>
    </>
  );
}

function OtherBooks({ type, fill }: { type: string; fill: string }) {
  if (type === "draft")
    return (
      <>
        <g transform="rotate(-8 76 57)">
          <path
            d="M27 19h88v78H27q-3 0-3-3V22q0-3 3-3Z"
            fill="currentColor"
            opacity=".55"
          />
          <path
            d="M30 14h84v78H30z"
            fill="#fafbf7"
            stroke="currentColor"
            strokeWidth="1.6"
          />
          <path d="M31 21H114M31 87H114" stroke="currentColor" opacity=".62" />
          {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
            <path
              key={i}
              d={"M" + (38 + 8 * i) + " 21v66"}
              stroke="currentColor"
              opacity=".23"
            />
          ))}
          {[39, 31, 42, 37, 30, 16].map((h, i) => (
            <path
              key={i}
              d={"M" + (98 - i * 8) + " 30v" + h}
              stroke="currentColor"
              opacity=".7"
              strokeWidth="3.8"
              strokeDasharray="4 2"
            />
          ))}
          <rect
            x="40"
            y="37"
            width="9"
            height="12"
            fill="#be6e50"
            opacity=".88"
          />
          <path d="M42 39h5v2h-4v5h3v-3" stroke="#fffaf5" opacity=".8" />
        </g>
        <g transform="rotate(29 111 55)">
          <rect x="107" y="3" width="8" height="68" rx="3" fill={fill} />
          <path
            d="M107 63h8m-8-3h8m-8-47h8"
            stroke="#efd2a0"
            strokeWidth="1.5"
          />
          <path
            d="M107 69Q100 78 110 95Q119 79 115 69Z"
            fill="#f9f3e4"
            stroke="#617777"
          />
          <path
            d="M104.5 80q6.5 4 12 .5Q114.5 88 110 96Q106 90 104.5 80"
            fill="#344e50"
          />
        </g>
      </>
    );
  if (type === "demo")
    return (
      <>
        <circle cx="108" cy="30" r="18" fill="#dc8255" opacity=".8" />
        <path
          d="M25 44Q33 29 42 31C43 14 71 12 75 31Q88 27 92 44Z"
          fill="#fffef9"
        />
        <path
          d="M22 44h58m-45 5h7m14 0h29M100 35h34m-20 6h28"
          stroke="currentColor"
          strokeLinecap="round"
          opacity=".55"
        />
        <path
          d="M33 14q4-2 8 2q1-5 6-5M18 24q5-2 8 2q2-4 6-4"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        {[0, 1, 2].map((i) => (
          <g
            key={i}
            transform={
              "translate(" + (i === 1 ? 23 : 16) + " " + (51 + i * 16) + ")"
            }
            opacity={[1, 0.75, 0.9][i]}
          >
            <path d="M7 0H115V14H7Q-3 7 7 0Z" fill="currentColor" />
            <path d="M69 2H114V12H69Q64 7 69 2Z" fill="#fff8e7" />
            <path
              d="M73 5H114M78 9h33"
              stroke="currentColor"
              strokeOpacity=".34"
            />
            <path
              d="M12 0v14m4-14v14m38-14v14m4-14v14"
              stroke="#ffedc9"
              strokeOpacity=".9"
            />
            <path d="M25 7h20" stroke="#ffeed8" strokeWidth="5" />
          </g>
        ))}
        <path d="M109 59h9v23l-4-3-5 3Z" fill="#b94f36" />
      </>
    );
  return (
    <>
      <path
        d="M23 39h53l11-14h44v66a7 7 0 0 1-7 7H28a5 5 0 0 1-5-5Z"
        fill="currentColor"
        opacity=".52"
      />
      <g transform="rotate(-8 78 57)">
        <rect
          x="39"
          y="15"
          width="72"
          height="72"
          rx="3"
          fill="#faf9f2"
          stroke="currentColor"
        />
        <path
          d="M48 25h44m-44 6h35m-35 6h51m-51 6h46"
          stroke="currentColor"
          strokeWidth="2"
          opacity=".5"
        />
      </g>
      <path d="M18 35h42l10 12h67l-6 46q-1 6-6 6H27q-5 0-6-6Z" fill={fill} />
      <rect x="60" y="61" width="38" height="14" rx="2" fill="#f7f6ec" />
      <path
        d="M68 68h22"
        stroke="currentColor"
        strokeWidth="2"
        strokeDasharray="2 1"
      />
    </>
  );
}

function BookArt({ tone, type }: { tone: number; type?: string }) {
  const id = useId();
  return (
    <svg
      className={"wc-books-art tone-" + tone}
      viewBox="0 0 154 112"
      aria-hidden="true"
      fill="none"
    >
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="currentColor" stopOpacity=".73" />
          <stop offset="1" stopColor="currentColor" />
        </linearGradient>
      </defs>
      <path d="M4 101h146" stroke="currentColor" opacity=".15" />
      <ellipse
        cx="79"
        cy="99"
        rx="67"
        ry="5"
        fill="currentColor"
        opacity=".08"
      />
      {type && ["demo", "draft", "loose"].includes(type) ? (
        <OtherBooks type={type} fill={"url(#" + id + ")"} />
      ) : (
        [
          { x: 15, y: 31, r: -3, w: 30, h: 68 },
          { x: 43, y: 12, r: 0, w: 40, h: 87 },
          { x: 86, y: 29, r: -1, w: 23, h: 70 },
          { x: 109, y: 18, r: 12, w: 24, h: 81 },
        ].map(({ x, y, r, w, h }, i) => (
          <g
            key={x}
            transform={`translate(${x} ${y}) rotate(${r} 0 ${h})`}
            opacity={[0.68, 1, 0.53, 0.82][i]}
          >
            <rect y=".7" width={w} height={h} rx="3" fill={`url(#${id})`} />
            <path
              d={`M 4 2 V ${h - 1} M ${w - 3} 2 V ${h - 1}`}
              stroke="white"
              strokeOpacity=".2"
            />
            <path
              d={`M 0 5 H ${w} M0 8 H ${w} M0 ${h - 7} H ${w} M0 ${h - 4} H ${w}`}
              stroke="#faf0d2"
              strokeOpacity=".6"
            />
            <rect
              x={w / 2 - 5}
              y="15"
              width="10"
              height={h * 0.43}
              rx=".5"
              fill="#fff8e9"
            />
            <path
              d={`M ${w / 2} 19 v ${h * 0.29}`}
              stroke="currentColor"
              strokeWidth="2.5"
              strokeDasharray="3 1.2"
            />
            {i === 1 && (
              <rect x={w / 2 - 2} y="45" width="4" height="4" fill="#bb6244" />
            )}
          </g>
        ))
      )}
    </svg>
  );
}

export function ShelfPath({
  shelf,
  analysis,
  home,
  back,
}: {
  shelf: Shelf;
  analysis?: boolean;
  home: () => void;
  back?: () => void;
}) {
  return (
    <nav className="wc-path" aria-label="研习路径">
      <button onClick={home}>
        <LibraryBig />
        书籍分类
      </button>
      <ChevronRight />
      {analysis ? (
        <>
          <button
            onClick={back}
            title={shelf.name}
            aria-label={"返回选书 · " + shelf.name}
          >
            {shelf.name}
          </button>
          <ChevronRight />
          <span>词云分析</span>
        </>
      ) : (
        <span>选书</span>
      )}
    </nav>
  );
}

type Props = {
  library: CreativeLibrary;
  updateLibrary: (fn: (l: CreativeLibrary) => CreativeLibrary) => void;
  page: StudyPage;
  navigate: Navigate;
  shelf: Shelf;
  shelves: Shelf[];
  upload: () => void;
  busy: boolean;
  paste: () => void;
  read: (id: string) => void;
  analyze: (ids: string[], shelf?: string) => void;
  last: SourceText[];
  tools: React.ReactNode;
};

const titles = {
  new: "新建分类",
  rename: "重命名分类",
  move: "移动到分类",
  remove: "删除分类",
};
export function BookShelves({
  page,
  navigate,
  library,
  updateLibrary,
  shelves,
  shelf,
  busy,
  upload,
  paste,
  read,
  analyze,
  last,
  tools,
}: Props) {
  const root = page.step === "library";
  const canAdd = root || shelf.kind === "book";
  const [operation, show] = useState<keyof typeof titles>();
  const [name, setName] = useState("");
  const [to, setTo] = useState("");
  const query = page.filter?.trim().toLowerCase() || "";
  const rows = useMemo(
    () => shelf.books.filter((b) => b.title.toLowerCase().includes(query)),
    [shelf.books, query],
  );
  const files = useMemo(
    () => new Map(library.books.map((b) => ["book:" + b.id, b])),
    [library.books],
  );
  const checked = new Set(page.ids);
  const selected = shelf.books
    .filter((b) => checked.has(b.id))
    .map((b) => b.id);
  const all = rows.length > 0 && rows.every((b) => checked.has(b.id));
  const categories = shelves.filter((s) => s.custom);
  function openManage(op: keyof typeof titles) {
    setName(op === "rename" ? shelf.name : "");
    setTo(shelf.id === "loose" ? (categories[0]?.id ?? "create") : "loose");
    show(op);
  }
  function pick(ids: string[]) {
    navigate({ ...page, ids }, true);
  }
  function apply() {
    const target =
      operation === "remove"
        ? ""
        : operation === "move" && to !== "create"
          ? (shelves.find((s) => s.id === to)?.name ?? "")
          : name.trim();
    const title = operation === "move" && to === "loose" ? "" : target;
    const fresh =
      operation === "new" ||
      operation === "rename" ||
      (operation === "move" && to === "create");
    if (fresh && (!title || title.length > 32))
      return toast.error("请填写 1 到 32 个字的分类名");
    if (
      (fresh &&
        shelves.some(
          (s) =>
            s.name === title && !(operation === "rename" && shelf.id === s.id),
        )) ||
      (fresh && title === "未分类")
    )
      return toast.error("已有同名分类，请换一个名字");
    const was =
      operation === "remove" || operation === "rename" ? shelf.name : "";
    updateLibrary((lib) =>
      updateShelf(lib, was, title, operation === "move" ? selected : undefined),
    );
    if (operation === "remove") navigate(homePage, true);
    else
      navigate(
        {
          step: "shelf",
          shelf: shelfId(title),
          ids: operation === "new" ? [] : selected,
        },
        !root,
      );
    show(undefined);
    if (operation === "move")
      toast.success(
        "已将 " + selected.length + " 本书移入「" + (title || "未分类") + "」",
      );
    if (operation === "remove") toast.success("已删除分类，书籍和批注已保留");
  }

  const importer = (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={
          "wc-button" + (root || !shelf.books.length ? " wc-primary" : "")
        }
        disabled={busy}
      >
        {busy ? <LoaderCircle className="animate-spin" /> : <Upload />}
        {busy ? "正在读取" : "导入书籍"}
        <ChevronDown size={14} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={upload}>
          <Upload />
          上传作品
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={paste}>
          <ClipboardPaste />
          粘贴文本
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
  const options = (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="wc-button wc-icon-button"
        aria-label="更多书架操作"
        title="更多书架操作"
      >
        <MoreHorizontal />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {shelf.custom && (
          <>
            <DropdownMenuItem onSelect={() => openManage("rename")}>
              <PencilLine />
              重命名分类
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => openManage("remove")}>
              <Trash2 />
              删除分类
            </DropdownMenuItem>
          </>
        )}
        {tools}
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return (
    <>
      {!root && <ShelfPath shelf={shelf} home={() => navigate(homePage)} />}
      <header className="wc-intro wc-shelf-head">
        <div>
          <h1 tabIndex={-1}>{root ? "书籍分类" : shelf.name}</h1>
          <p>
            {root
              ? "先打开一个分类，再选择要分析的书。"
              : shelf.books.length +
                " 本 · " +
                (shelf.kind === "demo"
                  ? "示例为 AI 预写，可直接试读"
                  : shelf.kind === "draft"
                    ? "只显示已有正文的作品"
                    : "选一本细读，或勾选多本一起分析")}
          </p>
        </div>
        <div className="wc-actions">
          {root && (
            <button className="wc-button" onClick={() => openManage("new")}>
              <FolderPlus />
              新建分类
            </button>
          )}
          {canAdd && importer}
          <div className={shelf.custom ? "" : "wc-mobile-menu"}>{options}</div>
        </div>
      </header>
      {root ? (
        <>
          <div className="wc-shelf-grid" aria-label="书架分类">
            {shelves.map((c, i) => {
              const tone =
                c.id === "demo"
                  ? 2
                  : c.id === "draft"
                    ? 1
                    : c.id === "all"
                      ? 0
                      : c.id === "loose"
                        ? 3
                        : [4, 5, 3, 1, 2, 0][(i - 1) % 6];
              return (
                <button
                  className={"wc-shelf-card tone-" + tone}
                  key={c.id}
                  onClick={() =>
                    navigate({ step: "shelf", shelf: c.id, ids: [] })
                  }
                  aria-label={c.name + "，" + c.books.length + " 本"}
                >
                  <span className="wc-books-paint">
                    <BookArt tone={tone} type={c.id} />
                  </span>
                  <span className="wc-shelf-caption">
                    <b>{c.name}</b>
                    <span>
                      {c.books.length} 本<ArrowRight />
                    </span>
                    <small>
                      {c.books.length
                        ? c.books
                            .slice(0, 2)
                            .map((b) => "《" + b.title + "》")
                            .join(" ")
                        : c.kind === "draft"
                          ? "写下正文后可在这里分析"
                          : "可导入或移动参考书到这里"}
                    </small>
                  </span>
                </button>
              );
            })}
          </div>
          {last.length > 0 && (
            <button
              className="wc-last"
              onClick={() => analyze(last.map((b) => b.id))}
            >
              <History />
              <span>上次分析</span>
              <b>
                {last[0].title}
                {last.length > 1 && " 等 " + last.length + " 本"}
              </b>
              <span>
                查看词云
                <ChevronRight />
              </span>
            </button>
          )}
          <p className="wc-library-note">
            可拖入 TXT、Markdown、DOCX 或 EPUB。每本不超过 15 MB、300
            万字符，内容保存在本机。
          </p>
        </>
      ) : (
        <>
          {shelf.books.length ? (
            <div className="wc-books-list">
              <div className="wc-book-tools">
                <label>
                  <input
                    type="checkbox"
                    aria-label="全选当前列表"
                    checked={all}
                    disabled={!rows.length}
                    ref={(el) => {
                      if (el)
                        el.indeterminate =
                          !all && rows.some((b) => checked.has(b.id));
                    }}
                    onChange={() => {
                      const updated = new Set(selected);
                      for (const b of rows)
                        if (all) updated.delete(b.id);
                        else updated.add(b.id);
                      pick([...updated]);
                    }}
                  />
                  全选{query ? "搜索结果" : ""}
                </label>
                <label className="wc-search">
                  <Search size={15} />
                  <input
                    type="search"
                    placeholder="搜索书名"
                    aria-label="搜索书名"
                    value={page.filter ?? ""}
                    onChange={(e) =>
                      navigate({ ...page, filter: e.target.value }, true)
                    }
                  />
                </label>
              </div>
              {rows.map((b, i) => {
                const file = files.get(b.id);
                const snippet = b.text
                  .slice(0, 120)
                  .trim()
                  .replace(/\s+/gu, " ");
                return (
                  <div
                    className="wc-book-row"
                    data-picked={checked.has(b.id)}
                    key={b.id}
                  >
                    <label>
                      <input
                        type="checkbox"
                        checked={checked.has(b.id)}
                        aria-label={"选择《" + b.title + "》"}
                        onChange={(e) =>
                          pick(
                            e.target.checked
                              ? [...selected, b.id]
                              : selected.filter((id) => id !== b.id),
                          )
                        }
                      />
                      <span
                        aria-hidden="true"
                        className={"wc-mini-book tone-" + (i % 6)}
                      >
                        <i />
                      </span>
                      <span className="wc-book-copy">
                        <b>{b.title}</b>
                        <small>{snippet}</small>
                        <span>
                          {shelf.id === "all" &&
                            (file?.shelf || "未分类") + " · "}
                          {b.text.length.toLocaleString()} 字符
                          {file?.createdAt &&
                            " · " + file.createdAt.substring(0, 10)}
                        </span>
                      </span>
                    </label>
                    <button
                      className="wc-row-read"
                      aria-label={"阅读《" + b.title + "》"}
                      title="阅读原文"
                      onClick={() => read(b.id)}
                    >
                      <BookOpen />
                      <span>阅读</span>
                    </button>
                  </div>
                );
              })}
              {!rows.length && <div className="wc-no-rows">没有匹配的书名</div>}
            </div>
          ) : (
            <div className="wc-blank-shelf">
              <BookArt tone={3} />
              <h2>
                {shelf.kind === "draft"
                  ? "还没有写入正文的作品"
                  : "书架还是空的"}
              </h2>
              <p>
                {shelf.kind === "draft"
                  ? "在「我的作品」中写下正文，就能在这里分析。"
                  : shelf.custom
                    ? "在这里导入书籍，或从「全部参考书」勾选后移入。"
                    : "拖入文件，或通过「导入书籍」上传作品、粘贴文本。"}
              </p>
              {shelf.custom && library.books.length > 0 && (
                <button
                  className="wc-link"
                  onClick={() => navigate({ step: "shelf", shelf: "all" })}
                >
                  去全部参考书选书
                </button>
              )}
            </div>
          )}
          {shelf.books.length > 0 && (
            <div className="wc-selection">
              <div>
                <b aria-live="polite">已选 {selected.length} 本</b>
                {selected.length > 0 && (
                  <button onClick={() => pick([])}>清空</button>
                )}
              </div>
              <div>
                {shelf.kind === "book" && !!selected.length && (
                  <button
                    className="wc-button"
                    onClick={() => openManage("move")}
                  >
                    <FolderInput />
                    移动到分类
                  </button>
                )}
                <button
                  className="wc-button wc-primary"
                  disabled={!selected.length}
                  onClick={() => analyze(selected, shelf.id)}
                >
                  <Cloud />
                  开始分析
                </button>
              </div>
            </div>
          )}
        </>
      )}
      <Dialog
        open={!!operation}
        onOpenChange={(open) => {
          if (!open) show(undefined);
        }}
      >
        <DialogContent className="wc-dialog">
          <DialogHeader>
            <DialogTitle>{operation && titles[operation]}</DialogTitle>
            <DialogDescription>
              {operation === "remove"
                ? "删除「" +
                  shelf.name +
                  "」后，" +
                  shelf.books.length +
                  " 本书将移入「未分类」，保留所有原文和批注。"
                : operation === "move"
                  ? "为已选的 " + selected.length + " 本书选择一个分类。"
                  : "可以按题材、作者或写作风格整理参考书。"}
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              apply();
            }}
          >
            {operation === "move" && (
              <label>
                目标分类
                <select value={to} onChange={(e) => setTo(e.target.value)}>
                  {categories
                    .filter((c) => c.id !== shelf.id)
                    .map((c) => (
                      <option value={c.id} key={c.id}>
                        {c.name}
                      </option>
                    ))}
                  {shelf.id !== "loose" && (
                    <option value="loose">未分类</option>
                  )}
                  <option value="create">＋ 新建分类</option>
                </select>
              </label>
            )}
            {operation !== "remove" &&
              (operation !== "move" || to === "create") && (
                <label>
                  分类名称
                  <input
                    placeholder="例如，古风志怪"
                    value={name}
                    required
                    maxLength={32}
                    onChange={(e) => setName(e.target.value)}
                  />
                </label>
              )}
            <div className="wc-end">
              <button
                type="button"
                className="wc-button"
                onClick={() => show(undefined)}
              >
                取消
              </button>
              <button className="wc-button wc-primary" type="submit">
                {operation === "remove"
                  ? "确认删除分类"
                  : operation === "move"
                    ? "确认移动"
                    : "保存分类"}
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
