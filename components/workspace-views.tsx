"use client";
import { useRef, useState } from "react";
import { library, mergeStudy } from "@/lib/creative-library";
import { desktopBridge } from "@/lib/desktop";
import { online } from "@/lib/edition";
import { blankNovel, withoutEmptyStarter } from "@/lib/online-store";
import { BookCoverEditor } from "./book-cover-editor";
import type { BookCover, ImageConnection } from "@/lib/book-cover";
import {
  Plus,
  Download,
  Upload,
  ArrowRight,
  BookOpen,
  Trash2,
  Users,
  ImagePlus,
  Workflow,
  Plug,
  FileJson,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from "@/components/ui/alert-dialog";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { toast } from "sonner";
import {
  cover,
  countWords,
  newNovel,
  cloneNovel,
  WorkspaceSchema,
  type Workspace,
  type Novel,
  type Character,
} from "@/lib/workspace";
import { ProjectSchema, ProfileSchema, platforms } from "@/lib/project-model";
import { Choice } from "@/components/creation-common";

export function saveDownload(
  content: string,
  name: string,
  type = "application/json",
) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
type Props = {
  data: Workspace;
  setData: React.Dispatch<React.SetStateAction<Workspace>>;
  openNovel: (id: string) => void;
  onRecovered: () => void;
  imageConnection: ImageConnection;
  setImageConnection: (connection: ImageConnection) => void;
};
export function backupWorkspace(data: Workspace) {
  saveDownload(
    JSON.stringify(data),
    "墨文备份-" + new Date().toISOString().slice(0, 10) + ".json",
  );
}

export function ImportBackup({
  setData,
  onRecovered,
}: Pick<Props, "setData" | "onRecovered">) {
  const file = useRef<HTMLInputElement>(null);
  async function restore(f?: File) {
    if (!f) return;
    try {
      if (f.size > 150_000_000) throw new Error("备份不能超过 150 MB");
      const imported = WorkspaceSchema.parse(JSON.parse(await f.text()));
      await desktopBridge()?.prepareRestore();
      const incoming = library(imported),
        bookIds = new Map(
          incoming.books.map((b) => [b.id, crypto.randomUUID()]),
        ),
        styleIds = new Map(
          incoming.styles.map((s) => [s.id, crypto.randomUUID()]),
        );
      const novels = imported.novels.map((n) => {
        const copy = cloneNovel(n);
        if (copy.project)
          copy.project.activeStyleId =
            styleIds.get(copy.project.activeStyleId) || "";
        return copy;
      });
      const sources = new Map<string, string>();
      for (const [before, after] of bookIds)
        sources.set("book:" + before, "book:" + after);
      imported.novels.forEach((n, i) =>
        sources.set("draft:" + n.id, "draft:" + novels[i].id),
      );
      const activeIndex = online
        ? Math.max(
            0,
            imported.novels.findIndex((n) => n.id === imported.activeNovel),
          )
        : 0;
      const chapterIndex = online
        ? Math.max(
            0,
            imported.novels[activeIndex].chapters.findIndex(
              (c) => c.id === imported.activeChapter,
            ),
          )
        : 0;
      setData((d) => ({
        ...d,
        library: {
          wordStudy: mergeStudy(
            library(d).wordStudy,
            incoming.wordStudy,
            sources,
          ),
          recipes: [
            ...library(d).recipes,
            ...incoming.recipes.map((r) => ({ ...r, id: crypto.randomUUID() })),
          ],
          books: [
            ...library(d).books,
            ...incoming.books.map((b) => ({ ...b, id: bookIds.get(b.id)! })),
          ],
          styles: [
            ...library(d).styles,
            ...incoming.styles.map((s) => ({
              ...s,
              id: styleIds.get(s.id)!,
              bookId: bookIds.get(s.bookId) || s.bookId,
            })),
          ],
          ideas: [
            ...library(d).ideas,
            ...incoming.ideas.map((i) => ({ ...i, id: crypto.randomUUID() })),
          ],
        },
        novels: [
          ...(online ? withoutEmptyStarter(d.novels) : d.novels),
          ...novels,
        ],
        assets: [
          ...d.assets,
          ...imported.assets.map((a) => ({ ...a, id: crypto.randomUUID() })),
        ],
        workflows: [
          ...d.workflows,
          ...imported.workflows.map((w) => ({ ...w, id: crypto.randomUUID() })),
        ],
        activeNovel: novels[activeIndex].id,
        activeChapter: novels[activeIndex].chapters[chapterIndex].id,
      }));
      onRecovered();
      toast.success(`已导入 ${novels.length} 部作品`);
    } catch {
      toast.error("备份格式无效或文件过大，现有作品未改动。");
    } finally {
      if (file.current) file.current.value = "";
    }
  }

  return (
    <>
      <button
        className="button secondary"
        onClick={() => file.current?.click()}
      >
        <Upload size={15} />
        导入备份
      </button>
      <input
        ref={file}
        hidden
        type="file"
        accept=".json"
        aria-label="导入备份文件"
        onChange={(e) => restore(e.target.files?.[0])}
      />
    </>
  );
}

export function Books({
  data,
  setData,
  openNovel,
  onRecovered,
  imageConnection,
  setImageConnection,
}: Props) {
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState("");
  const [genre, setGenre] = useState("东方玄幻");
  const [platform, setPlatform] = useState("未设定");
  const [channel, setChannel] = useState("未设定");
  const [synopsis, setSynopsis] = useState("");
  const [outline, setOutline] = useState("");
  const [newCover, setNewCover] = useState<BookCover | null>(null);
  const [coverBusy, setCoverBusy] = useState(false);
  const [editingCover, setEditingCover] = useState<string | null>(null);
  const [coverDraft, setCoverDraft] = useState<BookCover | null | undefined>(
    undefined,
  );
  const coverNovel = data.novels.find((n) => n.id === editingCover);
  const [deleting, setDeleting] = useState<string | null>(null);
  return (
    <section className="collection-page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">WORKSPACE</span>
          <h1>
            我的作品<span className="heading-count">{data.novels.length}</span>
          </h1>
        </div>
        <button
          className="button primary"
          onClick={() => {
            setTitle("");
            setSynopsis("");
            setOutline("");
            setNewCover(null);
            setCreating(true);
          }}
        >
          <Plus size={16} />
          新建作品
        </button>
      </div>
      <div className="collection-tools">
        <span>全部作品</span>
        <div>
          <button
            className="button secondary"
            onClick={() => backupWorkspace(data)}
          >
            <Download size={15} />
            备份
          </button>
          <ImportBackup setData={setData} onRecovered={onRecovered} />
        </div>
      </div>
      <div className="book-grid">
        {data.novels.map((n) => (
          <article className="book-item" key={n.id}>
            <button
              className={"book-cover" + (n.cover ? " custom-cover" : "")}
              aria-label={"打开作品 " + n.title}
              onClick={() => openNovel(n.id)}
            >
              {n.cover ? (
                <img src={n.cover.image} alt={n.title + "的封面"} />
              ) : n.id === "n1" && n.cover === undefined ? (
                <img src={cover} alt="长夜渡山河的山川封面" />
              ) : (
                <div className="plain-cover">
                  <BookOpen size={40} />
                </div>
              )}
              {(!n.cover || n.cover.showTitle) && <span>{n.title}</span>}
            </button>
            <div className="book-information">
              <div>
                <span className="genre-tag">{n.genre}</span>
                <button
                  className="icon-button"
                  aria-label={"设置封面 " + n.title}
                  title="设置封面"
                  onClick={() => {
                    setCoverDraft(n.cover);
                    setEditingCover(n.id);
                  }}
                >
                  <ImagePlus size={15} />
                </button>
                <button
                  aria-label={"删除作品 " + n.title}
                  disabled={!online && data.novels.length === 1}
                  onClick={() => setDeleting(n.id)}
                  className="icon-button"
                >
                  <Trash2 size={15} />
                </button>
              </div>
              <h2>{n.title}</h2>
              <p>{n.synopsis || "暂无简介"}</p>
              <div className="book-meta">
                {n.chapters.length} 章 ·{" "}
                {countWords(
                  n.chapters.map((c) => c.content).join(" "),
                ).toLocaleString()}{" "}
                字
              </div>
              <button
                className="continue-writing"
                onClick={() => openNovel(n.id)}
              >
                继续创作
                <ArrowRight size={16} />
              </button>
            </div>
          </article>
        ))}
      </div>
      <Dialog open={creating} onOpenChange={setCreating}>
        <DialogContent className="novel-create-dialog">
          <DialogHeader>
            <DialogTitle>新建作品</DialogTitle>
            <DialogDescription>开始一个新的故事</DialogDescription>
          </DialogHeader>
          <form
            className="form-stack"
            onSubmit={(e) => {
              e.preventDefault();
              if (!title.trim() || coverBusy) return;
              const n = newNovel(title.trim(), genre);
              n.synopsis = synopsis;
              n.outline = outline;
              n.cover = newCover;
              n.project = ProjectSchema.parse({
                platform,
                channel,
                mode: online ? "作者主导" : undefined,
              });
              setData((d) => ({
                ...d,
                novels: [
                  ...(online ? withoutEmptyStarter(d.novels) : d.novels),
                  n,
                ],
                activeNovel: n.id,
                activeChapter: n.chapters[0].id,
              }));
              setCreating(false);
              setTitle("");
              openNovel(n.id);
            }}
          >
            <div className="new-book-fields">
              <label>
                作品名称
                <input
                  autoFocus
                  required
                  maxLength={60}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="给故事取个名字"
                />
              </label>
              <label>
                作品类型
                <Select value={genre} onValueChange={setGenre}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {[
                      "东方玄幻",
                      "仙侠修真",
                      "都市现实",
                      "悬疑推理",
                      "科幻未来",
                      "古代言情",
                      "现代言情",
                      "其他",
                    ].map((g) => (
                      <SelectItem key={g} value={g}>
                        {g}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </label>
              <Choice
                label="频道"
                value={channel}
                options={["未设定", "男频", "女频", "不限频道"]}
                onChange={setChannel}
              />
              <Choice
                label="目标平台"
                value={platform}
                options={platforms}
                onChange={setPlatform}
              />
            </div>
            <label>
              故事简介（可选）
              <textarea
                aria-label="新作品简介"
                rows={2}
                maxLength={3000}
                value={synopsis}
                onChange={(e) => setSynopsis(e.target.value)}
              />
            </label>
            <details className="new-book-outline">
              <summary>故事大纲（可选）</summary>
              <textarea
                aria-label="新作品大纲"
                rows={4}
                maxLength={16000}
                value={outline}
                onChange={(e) => setOutline(e.target.value)}
              />
            </details>
            {online && (
              <p className="web-hint">
                仅保存在此浏览器。清理网站数据或更换设备前，请先导出完整备份。
              </p>
            )}
            <BookCoverEditor
              title={title}
              genre={genre}
              story={[synopsis, outline].filter(Boolean).join("\n\n")}
              value={newCover}
              onChange={setNewCover}
              connection={imageConnection}
              setConnection={setImageConnection}
              onBusyChange={setCoverBusy}
            />
            <div className="cover-dialog-actions">
              <button
                className="button primary"
                type="submit"
                disabled={coverBusy}
              >
                创建作品
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog
        open={!!coverNovel}
        onOpenChange={(open) => !open && setEditingCover(null)}
      >
        <DialogContent className="novel-cover-dialog">
          <DialogHeader>
            <DialogTitle>设置小说封面</DialogTitle>
            <DialogDescription>
              {coverNovel?.title} · 保存前不会修改书架封面
            </DialogDescription>
          </DialogHeader>
          {coverNovel && (
            <BookCoverEditor
              key={coverNovel.id}
              title={coverNovel.title}
              genre={coverNovel.genre}
              story={[coverNovel.synopsis, coverNovel.outline]
                .filter(Boolean)
                .join("\n\n")}
              value={coverDraft}
              onChange={setCoverDraft}
              connection={imageConnection}
              setConnection={setImageConnection}
              onBusyChange={setCoverBusy}
            />
          )}
          <div className="task-actions cover-dialog-actions">
            <button
              type="button"
              className="button secondary"
              onClick={() => setEditingCover(null)}
            >
              取消
            </button>
            <button
              type="button"
              className="button primary"
              disabled={coverBusy}
              onClick={() => {
                setData((d) => ({
                  ...d,
                  novels: d.novels.map((n) =>
                    n.id === editingCover ? { ...n, cover: coverDraft } : n,
                  ),
                }));
                setEditingCover(null);
                toast.success("小说封面已更新");
              }}
            >
              保存封面
            </button>
          </div>
        </DialogContent>
      </Dialog>
      <AlertDialog
        open={!!deleting}
        onOpenChange={(v) => !v && setDeleting(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>删除这部作品？</AlertDialogTitle>
            <AlertDialogDescription>
              正文、人物和设定将一起删除。建议先导出备份。
              {online &&
                data.novels.length === 1 &&
                "删除后将打开一部空白作品。"}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setData((d) => {
                  const novels = d.novels.filter((n) => n.id !== deleting);
                  if (online && !novels.length) novels.push(blankNovel());
                  if (!novels.length) return d;
                  const active =
                    novels.find((n) => n.id === d.activeNovel) || novels[0];
                  return {
                    ...d,
                    novels,
                    activeNovel: active.id,
                    activeChapter:
                      active.id === d.activeNovel &&
                      active.chapters.some((c) => c.id === d.activeChapter)
                        ? d.activeChapter
                        : (active.chapters.find(
                            (c) => online && c.id === active.lastChapterId,
                          )?.id ?? active.chapters[0].id),
                  };
                });
                setDeleting(null);
                toast.success("作品已删除");
              }}
            >
              删除作品
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
export function StorySettings({
  view,
  novel,
  update,
  openChapter,
}: {
  view: "outline" | "world";
  novel: Novel;
  update: (patch: Partial<Novel>) => void;
  openChapter: (id: string) => void;
}) {
  return (
    <section className="collection-page settings-page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">
            {view === "outline" ? "STORY STRUCTURE" : "WORLDBUILDING"}
          </span>
          <h1>{view === "outline" ? "故事大纲" : "世界观"}</h1>
        </div>
        <span className="genre-tag">{novel.title}</span>
      </div>
      {view === "world" ? (
        <div className="form-stack">
          <label>
            一句话故事
            <textarea
              value={novel.synopsis}
              onChange={(e) => update({ synopsis: e.target.value })}
              placeholder="这个故事最重要的事是什么？"
              rows={3}
            />
          </label>
          <label>
            世界设定
            <textarea
              className="long-textarea"
              value={novel.world}
              onChange={(e) => update({ world: e.target.value })}
              placeholder="时代背景、力量体系、地域与规则……"
            />
          </label>
        </div>
      ) : (
        <>
          <label className="standalone-label">
            全书大纲
            <textarea
              className="long-textarea"
              value={novel.outline}
              onChange={(e) => update({ outline: e.target.value })}
              placeholder="写下故事的起点、转折与终点……"
            />
          </label>
          <div className="subsection-heading">
            <h2>章节细纲</h2>
            <span>{novel.chapters.length} 章</span>
          </div>
          <div className="outline-list">
            {novel.chapters.map((c, i) => (
              <div className="outline-row" key={c.id}>
                <span className="outline-index">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <div>
                  <button onClick={() => openChapter(c.id)}>
                    {c.title}
                    <ArrowRight size={14} />
                  </button>
                  <textarea
                    aria-label={c.title + "细纲"}
                    rows={3}
                    value={c.outline}
                    placeholder="本章的目标、冲突和悬念……"
                    onChange={(e) =>
                      update({
                        chapters: novel.chapters.map((item) =>
                          item.id === c.id
                            ? { ...item, outline: e.target.value }
                            : item,
                        ),
                      })
                    }
                  />
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
export function Characters({
  novel,
  update,
  assistant,
}: {
  novel: Novel;
  update: (patch: Partial<Novel>) => void;
  assistant?: React.ReactNode;
}) {
  const [editing, setEditing] = useState<Character | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  return (
    <section className="collection-page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">CHARACTERS</span>
          <h1>
            人物设定
            <span className="heading-count">{novel.characters.length}</span>
          </h1>
        </div>
        <button
          className="button primary"
          onClick={() =>
            setEditing({
              id: crypto.randomUUID(),
              name: "",
              role: "",
              description: "",
              color: "green",
            })
          }
        >
          <Plus size={16} />
          新建人物
        </button>
      </div>
      {assistant && (
        <details className="ai-settings-entry">
          <summary>AI 生成人物 / 从想法文件提取</summary>
          {assistant}
        </details>
      )}
      <div className="character-grid">
        {novel.characters.map((c) => (
          <article className="character-item" key={c.id}>
            <div className="character-top">
              <button
                className={"character-avatar " + c.color}
                onClick={() => setEditing({ ...c })}
                aria-label={"编辑人物 " + c.name}
              >
                {c.name.slice(0, 1)}
              </button>
              <button
                className="icon-button"
                aria-label={"删除人物 " + c.name}
                onClick={() => setDeleting(c.id)}
              >
                <Trash2 size={15} />
              </button>
            </div>
            <button
              className="character-name"
              onClick={() => setEditing({ ...c })}
            >
              {c.name}
            </button>
            <span className="role-tag">{c.role || "未设定身份"}</span>
            <p>{c.description || "暂无人物小传"}</p>
            <button className="text-link" onClick={() => setEditing({ ...c })}>
              编辑设定
              <ArrowRight size={14} />
            </button>
          </article>
        ))}
      </div>
      {!novel.characters.length && (
        <div className="empty-state">
          <Users size={38} />
          <h2>人物尚未登场</h2>
          <button
            className="button secondary"
            onClick={() =>
              setEditing({
                id: crypto.randomUUID(),
                name: "",
                role: "",
                description: "",
                color: "green",
              })
            }
          >
            <Plus size={16} />
            新建人物
          </button>
        </div>
      )}
      <Dialog open={!!editing} onOpenChange={(v) => !v && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>人物设定</DialogTitle>
            <DialogDescription>{novel.title}</DialogDescription>
          </DialogHeader>
          {editing && (
            <form
              className="form-stack"
              onSubmit={(e) => {
                e.preventDefault();
                if (!editing.name.trim()) return;
                const character = { ...editing, name: editing.name.trim() };
                update({
                  characters: novel.characters.some((c) => c.id === editing.id)
                    ? novel.characters.map((c) =>
                        c.id === editing.id ? character : c,
                      )
                    : [...novel.characters, character],
                });
                setEditing(null);
              }}
            >
              <label>
                姓名
                <input
                  required
                  maxLength={40}
                  value={editing.name}
                  onChange={(e) =>
                    setEditing({ ...editing, name: e.target.value })
                  }
                />
              </label>
              <label>
                身份
                <input
                  maxLength={60}
                  value={editing.role}
                  onChange={(e) =>
                    setEditing({ ...editing, role: e.target.value })
                  }
                />
              </label>
              <label>
                人物小传
                <textarea
                  rows={6}
                  value={editing.description}
                  onChange={(e) =>
                    setEditing({ ...editing, description: e.target.value })
                  }
                />
              </label>
              {(
                [
                  ["appearance", "外貌特征"],
                  ["personality", "性格与说话习惯"],
                  ["motivation", "核心动机"],
                  ["secret", "秘密"],
                  ["arc", "角色成长弧光"],
                ] as const
              ).map(([key, label]) => (
                <label key={key}>
                  {label}
                  <textarea
                    aria-label={label}
                    rows={3}
                    value={editing.profile?.[key] || ""}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        profile: {
                          ...ProfileSchema.parse(editing.profile || {}),
                          [key]: e.target.value,
                        },
                      })
                    }
                  />
                </label>
              ))}
              <button type="submit" className="button primary">
                保存人物
              </button>
            </form>
          )}
        </DialogContent>
      </Dialog>
      <AlertDialog
        open={!!deleting}
        onOpenChange={(v) => !v && setDeleting(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>删除人物设定？</AlertDialogTitle>
            <AlertDialogDescription>
              正文中已有的人物描写将保留。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                update({
                  characters: novel.characters.filter((c) => c.id !== deleting),
                });
                setDeleting(null);
              }}
            >
              删除人物
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
export function Studio({
  data,
  setData,
}: {
  data: Workspace;
  setData: React.Dispatch<React.SetStateAction<Workspace>>;
}) {
  const [draft, setDraft] = useState("");
  const [name, setName] = useState("");
  const upload = useRef<HTMLInputElement>(null);
  const workflowInput = useRef<HTMLInputElement>(null);
  async function importImage(f?: File) {
    if (!f) return;
    if (
      !["image/png", "image/jpeg", "image/webp"].includes(f.type) ||
      f.size > 1_000_000
    ) {
      toast.error("请选择 1 MB 以内的 PNG、JPG 或 WebP 图片");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const asset = {
        id: crypto.randomUUID(),
        name: f.name,
        image: String(reader.result),
        prompt: "",
      };
      setData((d) => ({ ...d, assets: [asset, ...d.assets] }));
      toast.success("素材已添加");
    };
    reader.readAsDataURL(f);
    if (upload.current) upload.current.value = "";
  }
  async function importWorkflow(f?: File) {
    if (!f) return;
    try {
      if (f.size > 1_000_000) throw new Error();
      const raw = JSON.parse(await f.text());
      if (
        !raw ||
        typeof raw !== "object" ||
        Array.isArray(raw) ||
        !Object.values(raw).some(
          (n) => n && typeof n === "object" && "class_type" in n,
        )
      )
        throw new Error();
      setData((d) => ({
        ...d,
        workflows: [
          ...d.workflows,
          { id: crypto.randomUUID(), name: f.name, json: JSON.stringify(raw) },
        ],
      }));
      toast.success("工作流已保存，执行连接尚未开放");
    } catch {
      toast.error("请选择 ComfyUI 导出的 API 格式 JSON 工作流");
    } finally {
      if (workflowInput.current) workflowInput.current.value = "";
    }
  }
  return (
    <section className="collection-page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">VISUAL STUDIO</span>
          <h1>灵感画室</h1>
        </div>
        <button
          className="button secondary"
          onClick={() => upload.current?.click()}
        >
          <Upload size={16} />
          导入图片
        </button>
        <input
          ref={upload}
          hidden
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={(e) => importImage(e.target.files?.[0])}
        />
      </div>
      <div className="provider-band">
        <div>
          <span className="provider-icon">
            <Workflow size={22} />
          </span>
          <span>
            <strong>ComfyUI</strong>
            <small>待接入</small>
          </span>
        </div>
        <div>
          <span className="provider-icon blue">
            <ImagePlus size={22} />
          </span>
          <span>
            <strong>即梦 AI</strong>
            <small>待接入</small>
          </span>
        </div>
      </div>
      <div className="studio-layout">
        <div className="form-stack">
          <label>
            画面名称
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="例如：青石渡 · 黄昏"
            />
          </label>
          <label>
            画面描述
            <textarea
              rows={6}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="主体、场景、光线和画面风格……"
            />
          </label>
          <div className="form-actions">
            <button
              className="button primary"
              disabled={!draft.trim()}
              onClick={() => {
                setData((d) => ({
                  ...d,
                  assets: [
                    {
                      id: crypto.randomUUID(),
                      name: name.trim() || "未命名灵感",
                      prompt: draft,
                      image: "",
                    },
                    ...d.assets,
                  ],
                }));
                setDraft("");
                setName("");
                toast.success("灵感已保存");
              }}
            >
              保存灵感
            </button>
            <button className="button secondary" disabled>
              <Plug size={15} />
              生成图片 · 待接入
            </button>
          </div>
        </div>
        <div className="workflow-library">
          <h2>工作流模板</h2>
          <button
            className="button secondary"
            onClick={() => workflowInput.current?.click()}
          >
            <FileJson size={16} />
            导入工作流
          </button>
          <input
            ref={workflowInput}
            hidden
            type="file"
            accept=".json"
            onChange={(e) => importWorkflow(e.target.files?.[0])}
          />
          {data.workflows.map((w) => (
            <div className="workflow-row" key={w.id}>
              <FileJson size={16} />
              <span>{w.name}</span>
              <button
                className="icon-button"
                aria-label={"导出 " + w.name}
                onClick={() => saveDownload(w.json, w.name)}
              >
                <Download size={15} />
              </button>
              <button
                className="icon-button"
                aria-label={"删除 " + w.name}
                onClick={() =>
                  setData((d) => ({
                    ...d,
                    workflows: d.workflows.filter((item) => item.id !== w.id),
                  }))
                }
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))}
          {!data.workflows.length && <p className="muted-text">暂无工作流</p>}
        </div>
      </div>
      <div className="subsection-heading">
        <h2>我的素材</h2>
        <span>{data.assets.length} 项</span>
      </div>
      <div className="asset-grid">
        {data.assets.map((a) => (
          <article className="asset-item" key={a.id}>
            {a.image ? (
              <img src={a.image} alt={a.name} />
            ) : (
              <div className="asset-note">
                <NotebookText />
                {a.prompt}
              </div>
            )}
            <div>
              <strong>{a.name}</strong>
              <button
                aria-label={"删除素材 " + a.name}
                className="icon-button"
                onClick={() => {
                  setData((d) => ({
                    ...d,
                    assets: d.assets.filter((item) => item.id !== a.id),
                  }));
                  toast("素材已移除", {
                    action: {
                      label: "撤销",
                      onClick: () =>
                        setData((d) => ({ ...d, assets: [a, ...d.assets] })),
                    },
                  });
                }}
              >
                <Trash2 size={15} />
              </button>
            </div>
          </article>
        ))}
      </div>
      {!data.assets.length && (
        <div className="empty-state compact">
          <ImagePlus size={30} />
          <p>暂无素材</p>
        </div>
      )}
    </section>
  );
}
function NotebookText() {
  return <BookOpen size={22} />;
}
