"use client";
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useManuscriptEditor } from "@/components/use-manuscript-editor";
import { emptyImageConnection } from "@/lib/book-cover";
import { useDesktopLifecycle } from "@/components/desktop-integration";
import {
  Feather,
  House as ArrowHome,
  Cloud,
  Library,
  FileText,
  Users,
  Globe2,
  ListTree,
  ImagePlus,
  Settings2,
  Plus,
  ChevronDown,
  ChevronRight,
  Search,
  PanelRightClose,
  PanelRightOpen,
  Download,
  Check,
  Maximize2,
  Minimize2,
  Circle,
} from "lucide-react";
import {
  SidebarProvider,
  Sidebar,
  SidebarContent,
  SidebarHeader,
  SidebarFooter,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Toaster, toast } from "sonner";
import { Books, Characters, Studio } from "@/components/workspace-views";
import { ConnectionSettings, emptyConnection } from "@/components/ai-assistant";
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
import { Trash2, AlertCircle } from "lucide-react";
import {
  seed,
  countWords,
  cover,
  type Workspace,
  type Chapter,
  type Novel,
} from "@/lib/workspace";
import {
  Gauge,
  Lightbulb,
  ShieldCheck,
  BookOpenCheck,
  Database,
  Send,
  History as HistoryIcon,
} from "lucide-react";
import { project, localDay, type Project } from "@/lib/project-model";
import { snapshot } from "@/lib/creation-tools";
import { readWorkspace, writeWorkspace } from "@/lib/persistence";
import { online } from "@/lib/edition";
import { blankWorkspace, ShelfConflict } from "@/lib/online-store";
import {
  BrowserSettings,
  StorageAlert,
  WebTitle,
  WritingNotes,
} from "@/components/online-workspace";
import {
  ProjectOverview,
  Ideas,
  OutlineStudio,
} from "@/components/story-planning";
import { Encyclopedia } from "@/components/story-encyclopedia";
import { Materials, History } from "@/components/review-learning";
import { Publishing } from "@/components/publishing";
import {
  WriterAssistant,
  type TextSelection,
} from "@/components/writer-assistant";
import type { CreationProps, Generation } from "@/components/creation-common";
import {
  library,
  type CreativeLibrary,
  type SettingDraft,
} from "@/lib/creative-library";
import {
  BookStyleLibrary,
  InspirationLibrary,
} from "@/components/creative-library";
import { SettingsAssistant } from "@/components/setting-assistant";
import { ReviewCenter } from "@/components/work-evaluation";
import {
  homePage,
  readPage,
  studyHashes,
  type StudyPage,
  type Navigate,
} from "@/lib/book-shelves";
import { WordCloudStudio } from "@/components/word-cloud-studio";
import type { ReaderTarget } from "@/components/reading-desk";
import { emptyStudy } from "@/lib/creative-library";
import type { LabEdit, LabTarget } from "@/lib/word-scenes";
import { pendingUses, seenWords, noteUsage } from "@/lib/lab-library";
const WordLab = lazy(async () => {
  try {
    const { WordLab } = await import("@/components/word-lab");
    return { default: WordLab };
  } catch {
    return {
      default: ({ close }: { close: () => void }) => (
        <AlertDialog
          open
          onOpenChange={(v) => {
            if (!v) close();
          }}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>用词研习资源未加载</AlertDialogTitle>
              <AlertDialogDescription>
                请先保存作品，再联网刷新页面或重新打开应用。
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel onClick={close}>返回</AlertDialogCancel>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      ),
    };
  }
});
type View =
  | "editor"
  | "books"
  | "outline"
  | "characters"
  | "world"
  | "images"
  | "overview"
  | "ideas"
  | "review"
  | "study"
  | "vocabulary"
  | "materials"
  | "publish"
  | "history"
  | "inspiration";
export function IconButton({
  label,
  children,
  onClick,
}: {
  label: string;
  children: React.ReactNode;
  onClick?: () => void;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={label}
          className="icon-button"
          onClick={onClick}
        >
          {children}
        </button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
function DismissMobileNavigation({ selection }: { selection: string }) {
  const { setOpenMobile } = useSidebar();
  useEffect(() => {
    setOpenMobile(false);
  }, [selection, setOpenMobile]);
  return null;
}
export default function Home() {
  const [data, setShelf] = useState<Workspace>(seed);
  const setData = useCallback<React.Dispatch<React.SetStateAction<Workspace>>>(
    (change) => {
      if (!online || typeof change !== "function") {
        setShelf(change);
        return;
      }
      setShelf((previous) => {
        const next = change(previous);
        if (next.activeNovel === previous.activeNovel) return next;
        // When switching books (including after creating/importing one), keep
        // the chapter we just left so every novel can resume independently.
        return {
          ...next,
          novels: next.novels.map((n) =>
            n.id === previous.activeNovel && n.chapters.length > 1
              ? { ...n, lastChapterId: previous.activeChapter }
              : n,
          ),
        };
      });
    },
    [],
  );
  const [ready, setReady] = useState(false);
  const [lastSave, setLastSave] = useState<{
    data?: Workspace;
    status: string;
  }>({ status: "正在读取" });
  const saved = ready && lastSave.data !== data ? "正在保存" : lastSave.status;
  const [trial] = useState(() =>
    online &&
    typeof window !== "undefined" &&
    ["#read", "#dictionary", "#words"].includes(location.hash)
      ? location.hash
      : "",
  );
  const [studyPage, setStudyPage] = useState<StudyPage>(readPage);
  const [view, setView] = useState<View>(() =>
    online &&
    !trial &&
    !(typeof window !== "undefined" && studyHashes.includes(location.hash))
      ? "editor"
      : "vocabulary",
  );
  const [problem, setProblem] = useState<{
    message: string;
    retry: boolean;
  } | null>(null);
  const [retry, setRetry] = useState(0);
  const initialShelf = useRef<Workspace | null>(null);
  const [cloudSidebar, setCloudSidebar] = useState<HTMLDivElement | null>(null);
  const [reader, setReader] = useState<ReaderTarget | undefined>(
    trial && trial !== "#words"
      ? { id: "demo-1", trial: true, dictionary: trial === "#dictionary" }
      : undefined,
  );
  const [openedNovel, setOpenedNovel] = useState<string | null>(null);
  const [lab, setLab] = useState<LabTarget | undefined>(
    trial === "#words" ? { tab: "reverse", trial: true } : undefined,
  );
  const [labEdit, setLabEdit] = useState<LabEdit>();
  const [labReturn, setLabReturn] = useState<{
    target: LabTarget;
    previous?: ReaderTarget;
    editor: boolean;
    edit?: LabEdit;
  }>();
  const navigateStudy: Navigate = (next, replace = false) => {
    const current = history.state ?? {};
    if (view !== "vocabulary") {
      history.replaceState({ ...current, fromStudy: view }, "", location.href);
    }
    // The URL never contains a book title, text, search term or a local ID.
    history[
      replace || (next.step === "library" && location.hash === "#library")
        ? "replaceState"
        : "pushState"
    ]({ ...current, mowenStudy: next }, "", "#" + next.step);
    setStudyPage(next);
    setView("vocabulary");
  };
  useEffect(() => {
    function restore() {
      if (studyHashes.includes(location.hash) || !location.hash) {
        setReader(undefined);
        setLab(undefined);
        setLabReturn(undefined);
        setStudyPage(readPage());
        setView(
          location.hash
            ? "vocabulary"
            : (history.state?.fromStudy ?? (online ? "editor" : "vocabulary")),
        );
      }
    }
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, []);
  useEffect(() => {
    if (view !== "vocabulary" && studyHashes.includes(location.hash))
      history.replaceState(
        { ...history.state, mowenStudy: undefined, fromStudy: view },
        "",
        location.pathname + location.search,
      );
  }, [view]);
  const [assistant, setAssistant] = useState(
    () =>
      typeof window === "undefined" ||
      window.innerWidth >= (online ? 1100 : 980),
  );
  useEffect(() => {
    if (!online) return;
    const compact = window.matchMedia("(max-width: 1099px)");
    const shrink = () => {
      if (compact.matches) setAssistant(false);
    };
    function escape(event: KeyboardEvent) {
      if (
        compact.matches &&
        event.key === "Escape" &&
        !document.querySelector('[role="dialog"]')
      )
        setAssistant(false);
    }
    compact.addEventListener("change", shrink);
    window.addEventListener("keydown", escape);
    return () => {
      compact.removeEventListener("change", shrink);
      window.removeEventListener("keydown", escape);
    };
  }, []);
  const [focus, setFocus] = useState(false);
  const [query, setQuery] = useState("");
  const [fontSize, setFontSize] = useState(17);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [connection, setConnection] = useState(emptyConnection);
  const [reviewConnection, setReviewConnection] = useState(emptyConnection);
  const [imageConnection, setImageConnection] = useState(emptyImageConnection);
  const connections = useMemo(
    () => ({
      write: connection,
      review: reviewConnection,
      image: imageConnection,
    }),
    [connection, reviewConnection, imageConnection],
  );
  useDesktopLifecycle(data, ready, connections, (value) => {
    setConnection(value.write);
    setReviewConnection(value.review);
    setImageConnection(value.image);
  });
  const [editingRole, setEditingRole] = useState<"write" | "review">("write");
  const [selection, setSelection] = useState<TextSelection | null>(null);
  const [extraTools, setExtraTools] = useState(false);
  const [navEpoch, setNavEpoch] = useState(0);
  const saveSequence = useRef(0);
  const documentKey = data.activeNovel + ":" + data.activeChapter;
  const [selectedDocument, setSelectedDocument] = useState(documentKey);
  if (selectedDocument !== documentKey) {
    setSelectedDocument(documentKey);
    setSelection(null);
  }
  const [deleteChapter, setDeleteChapter] = useState(false);
  const latestData = useRef(data);
  useEffect(() => {
    latestData.current = data;
  }, [data]);
  useEffect(() => {
    if (online) return;
    const context = (
      document as Document & {
        modelContext?: {
          registerTool: (
            tool: unknown,
            options: unknown,
          ) => void | Promise<void>;
        };
      }
    ).modelContext;
    if (!context?.registerTool) return;
    const lifecycle = new AbortController();
    try {
      Promise.resolve(
        context.registerTool(
          {
            name: "mowen_list_novels",
            title: "查看墨文作品",
            description:
              "Read the current local novel titles and chapter counts without changing them.",
            inputSchema: {
              type: "object",
              properties: {},
              additionalProperties: false,
            },
            annotations: { readOnlyHint: true, untrustedContentHint: true },
            execute: (input: unknown) => {
              if (
                !input ||
                typeof input !== "object" ||
                Array.isArray(input) ||
                Object.keys(input).length
              )
                throw new Error("Expected an empty object");
              return {
                novels: latestData.current.novels.map((n) => ({
                  id: n.id,
                  title: n.title,
                  chapters: n.chapters.length,
                })),
                activeNovel: latestData.current.activeNovel,
              };
            },
          },
          { signal: lifecycle.signal },
        ),
      ).catch(() => {});
    } catch {}
    return () => lifecycle.abort();
  }, []);
  const novel =
    data.novels.find((n) => n.id === data.activeNovel) || data.novels[0];
  const chapter =
    novel.chapters.find((c) => c.id === data.activeChapter) ||
    novel.chapters[0];
  const inBook =
    openedNovel === novel.id &&
    !["books", "study", "inspiration", "vocabulary"].includes(view);
  const creativeLibrary = useMemo(() => library(data), [data]);
  const { editorRef, scrollRef, inputEvents } = useManuscriptEditor({
    content: chapter.content,
    documentKey: novel.id + ":" + chapter.id,
    layoutKey: `${view}:${fontSize}:${assistant}:${focus}`,
    ready,
  });
  function updateLibrary(fn: (current: CreativeLibrary) => CreativeLibrary) {
    setData((d) => ({ ...d, library: fn(library(d)) }));
  }
  const study = creativeLibrary.wordStudy ?? emptyStudy;
  useEffect(() => {
    if (!ready) return;
    const words = pendingUses(study);
    if (!words.length) return;
    const timer = setTimeout(() => {
      const hits = seenWords(words, [chapter.content]);
      if (!hits.length) return;
      const time = new Date().toISOString();
      setData((d) => {
        const l = library(d),
          current = l.wordStudy ?? emptyStudy;
        const updated = noteUsage(current, hits, time);
        return updated === current
          ? d
          : { ...d, library: { ...l, wordStudy: updated } };
      });
    }, 750);
    return () => clearTimeout(timer);
  }, [ready, chapter.content, study, setData]);
  function openWritingLab() {
    const el = editorRef.current;
    const start = el?.selectionStart ?? chapter.content.length,
      end = el?.selectionEnd ?? start;
    const text = chapter.content.slice(start, end).trim();
    setLabEdit({ key: documentKey, original: chapter.content, start, end });
    setLab({
      tab: "reverse",
      query: text.slice(0, 120) || undefined,
      word: text && text.length <= 18 ? text : undefined,
    });
  }
  function closeLab() {
    if (online && location.hash === "#words")
      history.replaceState(
        history.state,
        "",
        location.pathname + location.search,
      );
    setLab(undefined);
    setLabEdit(undefined);
  }
  function returnFromQuote() {
    if (!labReturn) return;
    setReader(labReturn.previous);
    if (labReturn.editor) setView("editor");
    setLab(labReturn.target);
    setLabEdit(labReturn.edit);
    setLabReturn(undefined);
  }
  function adopt(word: string) {
    if (
      !labEdit ||
      labEdit.key !== documentKey ||
      labEdit.original !== chapter.content
    ) {
      toast.error("章节已变化，请重新选词。");
      return;
    }
    const { start, end, original } = labEdit;
    const content = original.slice(0, start) + word + original.slice(end);
    if (content === original) return;
    updateNovel({
      chapters: novel.chapters.map((c) =>
        c.id === chapter.id ? { ...c, content } : c,
      ),
      project: {
        ...project(novel),
        versions: [
          snapshot(novel, chapter, "用词研习修改前"),
          ...project(novel).versions,
        ],
      },
    });
    setSelection(null);
    closeLab();
    requestAnimationFrame(() => {
      editorRef.current?.focus();
      editorRef.current?.setSelectionRange(
        start + word.length,
        start + word.length,
      );
    });
    toast.success("已写入正文，修改前的章节已留存", {
      action: {
        label: "撤销",
        onClick: () => {
          const d = latestData.current;
          if (
            d.activeNovel !== novel.id ||
            d.activeChapter !== chapter.id ||
            d.novels
              .find((n) => n.id === novel.id)
              ?.chapters.find((c) => c.id === chapter.id)?.content !== content
          ) {
            toast.error("正文已有其他改动，未覆盖。");
            return;
          }
          setData((prev) => ({
            ...prev,
            novels: prev.novels.map((n) =>
              n.id !== novel.id
                ? n
                : {
                    ...n,
                    chapters: n.chapters.map((c) =>
                      c.id !== chapter.id || c.content !== content
                        ? c
                        : { ...c, content: original },
                    ),
                  },
            ),
          }));
        },
      },
    });
  }
  function applySettings(novelId: string, draft: SettingDraft) {
    if (!data.novels.some((n) => n.id === novelId)) {
      toast.error("请选择目标小说");
      return;
    }
    setData((d) => ({
      ...d,
      novels: d.novels.map((n) => {
        if (n.id !== novelId) return n;
        const p = project(n),
          existingNames = new Set(n.characters.map((c) => c.name.trim()));
        const mergeText = (original: string, addition: string) =>
          !addition.trim() || original.includes(addition)
            ? original
            : [original, addition].filter(Boolean).join("\n\n");
        const characters = n.characters.map((c) => {
          const match = draft.characters.find(
            (x) => x.name.trim() === c.name.trim(),
          );
          if (!match) return c;
          return {
            ...c,
            description: mergeText(c.description, match.description),
            role: mergeText(c.role, match.role),
            profile: {
              appearance: mergeText(
                c.profile?.appearance || "",
                match.appearance,
              ),
              personality: mergeText(
                c.profile?.personality || "",
                match.personality,
              ),
              motivation: mergeText(
                c.profile?.motivation || "",
                match.motivation,
              ),
              secret: mergeText(c.profile?.secret || "", match.secret),
              arc: mergeText(c.profile?.arc || "", match.arc),
            },
          };
        });
        const added = draft.characters
          .filter((c) => {
            const name = c.name.trim();
            if (existingNames.has(name)) return false;
            existingNames.add(name);
            return true;
          })
          .map(({ name, role, description, ...profile }) => ({
            id: crypto.randomUUID(),
            name,
            role,
            description,
            profile,
            color: "green",
          }));
        const existingRules = new Set(p.facts.map((f) => f.title));
        const facts = draft.rules
          .filter((r) => {
            if (existingRules.has(r.title)) return false;
            existingRules.add(r.title);
            return true;
          })
          .map((r) => ({
            id: crypto.randomUUID(),
            type: "固定设定" as const,
            title: r.title,
            content: r.content,
            chapterId: "",
            targetChapterId: "",
            fromId: "",
            toId: "",
            status: "待回收" as const,
          }));
        return {
          ...n,
          world:
            draft.world && !n.world.includes(draft.world)
              ? [n.world, draft.world].filter(Boolean).join("\n\n")
              : n.world,
          characters: [...characters, ...added],
          project: {
            ...p,
            facts: [
              ...p.facts.map((f) => {
                const r = draft.rules.find((r) => r.title === f.title);
                return r
                  ? { ...f, content: mergeText(f.content, r.content) }
                  : f;
              }),
              ...facts,
            ],
            updatedAt: new Date().toISOString(),
          },
        };
      }),
    }));
    toast.success("已应用到目标小说，同名条目保留原内容并追加补充");
  }
  const total = novel.chapters.reduce(
    (sum, c) => sum + countWords(c.content),
    0,
  );
  useEffect(() => {
    let active = true;
    readWorkspace()
      .then((stored) => {
        if (!active) return;
        if (online) {
          const shelf = stored || blankWorkspace();
          setData(shelf);
          initialShelf.current = shelf;
          setOpenedNovel(shelf.activeNovel);
          setLastSave({
            data: shelf,
            status: stored ? "已保存到此浏览器" : "浏览器本地自动保存",
          });
        } else if (stored) setData(stored);
        setReady(true);
      })
      .catch(() => {
        if (active) {
          if (online) {
            const draft = blankWorkspace();
            initialShelf.current = draft;
            setData(draft);
            setOpenedNovel(draft.activeNovel);
            setLastSave({ data: draft, status: "读取失败" });
            setProblem({
              message:
                "无法读取浏览器存储，原作品未覆盖。当前只能临时写作，请导出备份后检查网站存储权限并重新打开。",
              retry: false,
            });
            setReady(true);
            return;
          }
          setView("books");
          setLastSave({ status: "读取失败" });
          toast.error("作品读取失败，原有数据未覆盖。请导入备份恢复。");
        }
      });
    return () => {
      active = false;
    };
  }, [setData]);
  useEffect(() => {
    if (!ready) return;
    if (online && data === initialShelf.current) return;
    const seq = ++saveSequence.current;
    writeWorkspace(data)
      .then(() => {
        if (seq === saveSequence.current) {
          if (online) setProblem(null);
          setLastSave({
            data,
            status: online ? "已保存到此浏览器" : "已保存到本机",
          });
        }
      })
      .catch((error: unknown) => {
        if (seq === saveSequence.current) {
          setLastSave({ data, status: "保存失败" });
          if (online) {
            const conflict = error instanceof ShelfConflict;
            const full =
              error instanceof DOMException &&
              error.name === "QuotaExceededError";
            setProblem((previous) =>
              previous && !previous.retry
                ? previous
                : {
                    message: conflict
                      ? error.message
                      : full
                        ? "本地存储空间不足，改动尚未保存。请先导出备份，腾出空间后再试。"
                        : "保存失败。请立即导出备份，再检查浏览器是否允许此网站保存数据。",
                    retry: !conflict,
                  },
            );
          } else toast.error("保存失败，请立即导出完整备份。");
        }
      });
  }, [data, ready, retry]);
  useEffect(() => {
    if (!online || !ready) return;
    const dirty =
      data !== initialShelf.current && (lastSave.data !== data || !!problem);
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    function onKey(event: KeyboardEvent) {
      if (
        !(event.ctrlKey || event.metaKey) ||
        event.altKey ||
        event.key.toLowerCase() !== "s"
      )
        return;
      event.preventDefault();
      if (problem) setSettingsOpen(true);
      else if (dirty) toast.message("正在保存到此浏览器");
      else toast.success("已启用浏览器本地自动保存");
    }
    if (dirty) window.addEventListener("beforeunload", warn);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("beforeunload", warn);
      window.removeEventListener("keydown", onKey);
    };
  }, [ready, data, lastSave.data, problem]);
  function updateChapter(patch: Partial<Chapter>) {
    updateNovel({
      chapters: novel.chapters.map((c) =>
        c.id === chapter.id ? { ...c, ...patch } : c,
      ),
    });
  }
  function updateNovel(patch: Partial<Novel>) {
    setData((d) => ({
      ...d,
      novels: d.novels.map((n) => {
        if (n.id !== novel.id) return n;
        const current = project(n);
        const delta = patch.chapters
          ? patch.chapters.reduce((s, c) => s + countWords(c.content), 0) -
            n.chapters.reduce((s, c) => s + countWords(c.content), 0)
          : 0;
        return {
          ...n,
          ...patch,
          project: {
            ...current,
            ...patch.project,
            daily: {
              ...current.daily,
              [localDay()]: (current.daily[localDay()] || 0) + delta,
            },
            updatedAt: new Date().toISOString(),
          },
        };
      }),
    }));
  }
  function updateProject(
    patch: Partial<Project> | ((current: Project) => Partial<Project>),
  ) {
    setData((d) => ({
      ...d,
      novels: d.novels.map((n) =>
        n.id === novel.id
          ? {
              ...n,
              project: {
                ...project(n),
                ...(typeof patch === "function" ? patch(project(n)) : patch),
                updatedAt: new Date().toISOString(),
              },
            }
          : n,
      ),
    }));
  }
  function record(g: Generation) {
    setData((d) => ({
      ...d,
      novels: d.novels.map((n) =>
        n.id === novel.id
          ? {
              ...n,
              project: {
                ...project(n),
                generations: [g, ...project(n).generations],
              },
            }
          : n,
      ),
    }));
  }
  function appendWithVersion(text: string) {
    updateNovel({
      chapters: novel.chapters.map((c) =>
        c.id === chapter.id
          ? { ...c, content: c.content + (c.content ? "\n\n" : "") + text }
          : c,
      ),
      project: {
        ...project(novel),
        versions: [
          snapshot(novel, chapter, "追加正文前"),
          ...project(novel).versions,
        ],
      },
    });
  }
  function replaceWithVersion(
    text: string,
    source: string,
    selected: TextSelection | null,
  ) {
    if (chapter.content !== source) {
      toast.error("正文已发生变化，请重新生成或复制结果后手动修改");
      return false;
    }
    if (
      selected &&
      chapter.content.slice(selected.start, selected.end) !== selected.text
    ) {
      toast.error("选区已经变化，请重新选择");
      return false;
    }
    const content = selected?.text
      ? chapter.content.slice(0, selected.start) +
        text +
        chapter.content.slice(selected.end)
      : text;
    updateNovel({
      chapters: novel.chapters.map((c) =>
        c.id === chapter.id ? { ...c, content } : c,
      ),
      project: {
        ...project(novel),
        versions: [
          snapshot(novel, chapter, "替换正文前"),
          ...project(novel).versions,
        ],
      },
    });
    setSelection(null);
    return true;
  }
  function openNovel(id: string) {
    setOpenedNovel(id);
    setQuery("");
    setData((d) => {
      const selected = d.novels.find((n) => n.id === id);
      return selected
        ? {
            ...d,
            activeNovel: id,
            activeChapter:
              selected.chapters.find(
                (c) =>
                  c.id ===
                  (online && d.activeNovel !== id
                    ? selected.lastChapterId
                    : d.activeChapter),
              )?.id ?? selected.chapters[0].id,
          }
        : d;
    });
    setView("editor");
  }
  function openChapter(id: string) {
    setOpenedNovel(novel.id);
    setData((d) => ({ ...d, activeChapter: id }));
    setView("editor");
  }
  function addChapter() {
    setQuery("");
    const c: Chapter = {
      id: crypto.randomUUID(),
      title: `第${novel.chapters.length + 1}章`,
      content: "",
      outline: "",
      status: "draft",
    };
    setData((d) => ({
      ...d,
      activeChapter: c.id,
      novels: d.novels.map((n) =>
        n.id === novel.id ? { ...n, chapters: [...n.chapters, c] } : n,
      ),
    }));
    setView("editor");
  }
  function download() {
    const blob = new Blob(
      [
        novel.title +
          "\n\n" +
          novel.chapters.map((c) => c.title + "\n\n" + c.content).join("\n\n"),
      ],
      { type: "text/plain;charset=utf-8" },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = novel.title + ".txt";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast.success("作品已导出");
  }
  const navigation = [
    { id: "overview", label: "作品总览", icon: Gauge },
    { id: "ideas", label: "灵感选题", icon: Lightbulb },
    { id: "editor", label: "正文创作", icon: FileText },
    { id: "outline", label: "故事大纲", icon: ListTree },
    { id: "characters", label: "人物设定", icon: Users },
    { id: "world", label: "世界观", icon: Globe2 },
    { id: "review", label: "AI 编辑室", icon: ShieldCheck },
    { id: "materials", label: "素材资料库", icon: Database },
    { id: "publish", label: "投稿运营", icon: Send },
    { id: "history", label: "版本记录", icon: HistoryIcon },
    { id: "images", label: "灵感画室", icon: ImagePlus },
  ] as const;
  const isReview = ["review", "study", "publish"].includes(view);
  const creationProps: CreationProps = {
    novel,
    chapter,
    update: updateNovel,
    updateProject,
    connection:
      isReview && reviewConnection.model ? reviewConnection : connection,
    openSettings: () => {
      setEditingRole(isReview ? "review" : "write");
      setSettingsOpen(true);
    },
    record,
    openChapter,
    styleProfiles: creativeLibrary.styles,
    applySettings,
  };
  const libraryProps = {
    library: creativeLibrary,
    updateLibrary,
    connection:
      view === "study" && reviewConnection.model
        ? reviewConnection
        : connection,
    openSettings: creationProps.openSettings,
    novels: data.novels,
    applySettings,
  };
  const renderNav = (items: (typeof navigation)[number][]) =>
    items
      .filter(
        (item) => !online || !["ideas", "review", "images"].includes(item.id),
      )
      .map((item) => (
        <button
          key={item.id}
          className={view === item.id ? "active" : ""}
          onClick={() => {
            setView(item.id);
            setNavEpoch((n) => n + 1);
          }}
        >
          <item.icon size={17} />
          {item.label}
          {item.id === "images" && <span className="beta-tag">BETA</span>}
        </button>
      ));
  if (!ready && saved !== "读取失败") {
    return (
      <main className="workspace-loading" role="status">
        <Feather size={28} />
        <h1>墨文</h1>
        <p>{online ? "正在打开浏览器中的作品……" : "正在读取本机作品……"}</p>
      </main>
    );
  }
  return (
    <TooltipProvider delayDuration={250}>
      <SidebarProvider
        open={!focus}
        onOpenChange={(v) => setFocus(!v)}
        className={
          view === "vocabulary" ? "workspace cloud-workspace" : "workspace"
        }
        style={{ "--sidebar-width": "244px" } as React.CSSProperties}
      >
        <Toaster position="top-center" richColors />
        <DismissMobileNavigation
          selection={
            view +
            data.activeChapter +
            data.activeNovel +
            String(settingsOpen) +
            navEpoch
          }
        />
        <Sidebar>
          <SidebarHeader className="brand-header">
            <div className="brand-mark">
              <Feather size={22} />
            </div>
            <span className="brand-name">
              墨文
              <span className="brand-caption">
                {online ? "网页版" : "创作工作台"}
              </span>
            </span>
            {online && (
              <a
                href="../"
                className="web-home"
                aria-label="返回墨文官网"
                title="返回墨文官网"
              >
                <ArrowHome size={16} />
              </a>
            )}
          </SidebarHeader>
          <SidebarContent className="sidebar-content">
            <button
              className="library-link"
              onClick={() => {
                setView("books");
                setOpenedNovel(null);
                setNavEpoch((n) => n + 1);
              }}
            >
              <Library size={17} />
              我的作品
              <ChevronRight size={15} />
            </button>
            <nav className="main-nav global-nav">
              <button
                className={view === "inspiration" ? "active" : ""}
                onClick={() => {
                  setView("inspiration");
                  setNavEpoch((n) => n + 1);
                }}
              >
                <Lightbulb size={17} />
                灵感收集
              </button>
              <button
                className={view === "study" ? "active" : ""}
                onClick={() => {
                  setView("study");
                  setNavEpoch((n) => n + 1);
                }}
              >
                <BookOpenCheck size={17} />
                拆书与风格库
              </button>
              <button
                className={view === "vocabulary" ? "active" : ""}
                onClick={() => {
                  setReader(undefined);
                  setLabReturn(undefined);
                  navigateStudy(homePage);
                  setNavEpoch((n) => n + 1);
                }}
              >
                <Cloud size={17} />
                词云研习室
              </button>
            </nav>
            {view === "vocabulary" && (
              <div className="wc-sources" ref={setCloudSidebar} />
            )}
            {inBook && (
              <>
                <button
                  className="novel-switch"
                  onClick={() => {
                    setView("books");
                    setOpenedNovel(null);
                    setNavEpoch((n) => n + 1);
                  }}
                >
                  {novel.cover ? (
                    <img src={novel.cover.image} alt={novel.title + "的封面"} />
                  ) : novel.id === "n1" && novel.cover === undefined ? (
                    <img src={cover} alt="雾中群山封面" />
                  ) : (
                    <BookOpenCheck
                      className="novel-cover-placeholder"
                      size={34}
                    />
                  )}
                  <span>
                    <strong>{novel.title}</strong>
                    <small>
                      {online
                        ? novel.chapters.length +
                          " 章 · " +
                          total.toLocaleString() +
                          " 字"
                        : novel.genre + " · 连载中"}
                    </small>
                  </span>
                  <ChevronDown size={15} />
                </button>
                <nav className="main-nav">
                  {renderNav([...navigation.slice(0, 7)])}
                </nav>
                <button
                  className="toolbox-toggle"
                  aria-expanded={extraTools}
                  onClick={() => setExtraTools(!extraTools)}
                >
                  <span>创作工具箱</span>
                  <ChevronDown
                    size={14}
                    style={{
                      transform: extraTools ? "rotate(180deg)" : undefined,
                    }}
                  />
                </button>
                {extraTools && (
                  <nav className="main-nav secondary-nav">
                    {renderNav([...navigation.slice(7)])}
                  </nav>
                )}
                <div className="chapter-heading">
                  <span>
                    章节目录 <small>{novel.chapters.length}</small>
                  </span>
                  <IconButton label="新建章节" onClick={addChapter}>
                    <Plus size={16} />
                  </IconButton>
                </div>
                <label className="chapter-search">
                  <Search size={14} />
                  <input
                    aria-label="搜索章节"
                    placeholder="搜索章节"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </label>
                <div className="volume-title">
                  <ChevronDown size={14} />
                  <span>
                    {project(novel).volumes.find(
                      (v) => v.id === chapter.volumeId,
                    )?.title || "章节目录"}
                  </span>
                </div>
                <div className="chapters">
                  {novel.chapters
                    .filter((c) => c.title.includes(query))
                    .map((c) => (
                      <button
                        key={c.id}
                        className={
                          chapter.id === c.id && view === "editor"
                            ? "selected"
                            : ""
                        }
                        onClick={() => {
                          setData((d) => ({ ...d, activeChapter: c.id }));
                          setView("editor");
                          setNavEpoch((n) => n + 1);
                        }}
                      >
                        <span className="chapter-number">
                          {String(novel.chapters.indexOf(c) + 1).padStart(
                            2,
                            "0",
                          )}
                        </span>
                        <span>{c.title}</span>
                        {c.status === "done" ? (
                          <Check size={13} />
                        ) : c.content ? (
                          <span className="draft-dot" />
                        ) : null}
                      </button>
                    ))}
                  {!novel.chapters.some((c) => c.title.includes(query)) && (
                    <p className="empty-small">没有找到章节</p>
                  )}
                </div>
                <button className="add-chapter" onClick={addChapter}>
                  <Plus size={16} />
                  新建章节
                </button>
              </>
            )}
          </SidebarContent>
          <SidebarFooter className="sidebar-footer">
            {inBook && (
              <div className="writing-goal">
                <div>
                  <span>本章目标</span>
                  <small>
                    {countWords(chapter.content).toLocaleString()} /{" "}
                    {data.goal.toLocaleString()} 字
                  </small>
                </div>
                <progress value={countWords(chapter.content)} max={data.goal} />
              </div>
            )}
            <button className="profile" onClick={() => setSettingsOpen(true)}>
              <span className="avatar">我</span>
              <span>
                {online ? "创作空间与备份" : "我的创作空间"}
                <small>{online ? "浏览器本地保存" : "本地个人版"}</small>
              </span>
              <Settings2 size={17} />
            </button>
          </SidebarFooter>
        </Sidebar>
        <main className="main-workspace">
          <header className="topbar">
            <div className="breadcrumbs">
              <SidebarTrigger
                aria-label={online ? "打开作品导航" : undefined}
              />
              <span>{inBook ? novel.title : "我的创作空间"}</span>
              <ChevronRight size={14} />
              <strong>
                {view === "vocabulary"
                  ? "词云研习室"
                  : view === "study"
                    ? "拆书与风格库"
                    : view === "inspiration"
                      ? "灵感收集"
                      : navigation.find((n) => n.id === view)?.label ||
                        "我的作品"}
              </strong>
            </div>
            <div className="top-actions">
              <span
                className={
                  saved.includes("失败")
                    ? "save-state save-failed"
                    : "save-state"
                }
              >
                {saved.includes("失败") ? (
                  <AlertCircle size={14} />
                ) : (
                  <Check size={14} />
                )}
                {saved}
              </span>
              {online && (
                <button
                  className="web-backup-button"
                  aria-label="创作空间与备份"
                  onClick={() => setSettingsOpen(true)}
                >
                  <Database size={15} />
                  <span>备份</span>
                </button>
              )}
              <IconButton
                label={focus ? "退出专注模式" : "专注模式"}
                onClick={() => setFocus(!focus)}
              >
                {focus ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
              </IconButton>
              {inBook && (
                <button
                  className="button secondary export-button"
                  onClick={download}
                >
                  <Download size={15} />
                  {online ? "导出 TXT" : "导出"}
                </button>
              )}
              {inBook && (!online || view === "editor") && (
                <IconButton
                  label={
                    online
                      ? assistant
                        ? "收起写作手记"
                        : "打开写作手记"
                      : assistant
                        ? "收起 AI 助手"
                        : "打开 AI 助手"
                  }
                  onClick={() => setAssistant(!assistant)}
                >
                  {assistant ? (
                    <PanelRightClose size={18} />
                  ) : (
                    <PanelRightOpen size={18} />
                  )}
                </IconButton>
              )}
            </div>
          </header>
          {online && problem && (
            <StorageAlert
              message={problem.message}
              data={data}
              retry={problem.retry ? () => setRetry((n) => n + 1) : undefined}
            />
          )}
          <div className="work-area">
            {view === "editor" ? (
              <section className="editor-area">
                <div className="editor-toolbar">
                  <div className="document-tab">
                    <FileText size={15} />
                    <span>{chapter.title}</span>
                    <span className="draft-badge">
                      {chapter.status === "done" ? "已完成" : "草稿"}
                    </span>
                  </div>
                  <div className="format-tools">
                    <IconButton
                      label="保存章节版本"
                      onClick={() => {
                        updateProject({
                          versions: [
                            snapshot(novel, chapter, "手动章节版本"),
                            ...project(novel).versions,
                          ],
                        });
                        toast.success("已保存章节版本");
                      }}
                    >
                      <HistoryIcon size={15} />
                    </IconButton>
                    {novel.chapters.length > 1 && (
                      <IconButton
                        label="删除当前章节"
                        onClick={() => setDeleteChapter(true)}
                      >
                        <Trash2 size={15} />
                      </IconButton>
                    )}
                    <IconButton
                      label="减小字号"
                      onClick={() => setFontSize((n) => Math.max(14, n - 1))}
                    >
                      <span className="type-icon">A−</span>
                    </IconButton>
                    <span>{fontSize}</span>
                    <IconButton
                      label="增大字号"
                      onClick={() => setFontSize((n) => Math.min(24, n + 1))}
                    >
                      <span className="type-icon">A+</span>
                    </IconButton>
                  </div>
                </div>
                <div className="manuscript-scroll" ref={scrollRef}>
                  <article className="manuscript">
                    <div className="chapter-eyebrow">
                      {online ? (
                        <WebTitle
                          title={novel.title}
                          change={(title) => updateNovel({ title })}
                        />
                      ) : (
                        project(novel).volumes.find(
                          (v) => v.id === chapter.volumeId,
                        )?.title || novel.title
                      )}
                      <span> / </span>第 {novel.chapters.indexOf(chapter) + 1}{" "}
                      章
                    </div>
                    <input
                      className="chapter-title"
                      aria-label="章节标题"
                      value={chapter.title}
                      onChange={(e) => updateChapter({ title: e.target.value })}
                    />
                    <div className="chapter-meta">
                      <span>{countWords(chapter.content)} 字</span>
                      <span>
                        预计阅读{" "}
                        {Math.max(
                          1,
                          Math.ceil(countWords(chapter.content) / 500),
                        )}{" "}
                        分钟
                      </span>
                      <button
                        onClick={() =>
                          updateChapter({
                            status:
                              chapter.status === "done" ? "draft" : "done",
                          })
                        }
                      >
                        {chapter.status === "done" ? (
                          <Check size={13} />
                        ) : (
                          <Circle size={12} />
                        )}{" "}
                        {chapter.status === "done" ? "已完成" : "创作中"}
                      </button>
                      <button
                        className="mw-open-lab"
                        onClick={openWritingLab}
                        title="可选中正文再打开，先预览再换词"
                      >
                        <BookOpenCheck size={15} />
                        用词研习
                      </button>
                    </div>
                    <textarea
                      ref={editorRef}
                      {...inputEvents}
                      onSelect={(e) => {
                        const el = e.currentTarget;
                        setSelection(
                          el.selectionEnd > el.selectionStart
                            ? {
                                start: el.selectionStart,
                                end: el.selectionEnd,
                                text: el.value.slice(
                                  el.selectionStart,
                                  el.selectionEnd,
                                ),
                              }
                            : null,
                        );
                      }}
                      className="manuscript-input"
                      aria-label="章节正文"
                      placeholder="故事，从这里开始……"
                      value={chapter.content}
                      onChange={(e) =>
                        updateChapter({ content: e.target.value })
                      }
                      style={{ fontSize }}
                      spellCheck={false}
                    />
                  </article>
                </div>
                <footer className="editor-status">
                  <span>
                    <span
                      className={
                        saved.includes("失败")
                          ? "status-dot failed-dot"
                          : "status-dot"
                      }
                    />
                    {saved}
                  </span>
                  <span>
                    全书 {total.toLocaleString()} 字{" "}
                    <span className="status-divider">|</span> UTF-8
                  </span>
                </footer>
              </section>
            ) : view === "books" ? (
              <Books
                imageConnection={imageConnection}
                setImageConnection={setImageConnection}
                data={data}
                setData={setData}
                openNovel={openNovel}
                onRecovered={() => setReady(true)}
              />
            ) : view === "characters" ? (
              <Characters
                key={novel.id}
                novel={novel}
                update={updateNovel}
                assistant={
                  !online && (
                    <SettingsAssistant {...creationProps} focus="characters" />
                  )
                }
              />
            ) : view === "images" ? (
              <Studio data={data} setData={setData} />
            ) : view === "overview" ? (
              <ProjectOverview {...creationProps} />
            ) : view === "ideas" ? (
              <Ideas key={novel.id} {...creationProps} />
            ) : view === "outline" ? (
              <OutlineStudio key={novel.id} {...creationProps} />
            ) : view === "world" ? (
              <Encyclopedia key={novel.id + chapter.id} {...creationProps} />
            ) : view === "review" ? (
              <ReviewCenter key={novel.id} {...creationProps} />
            ) : view === "vocabulary" ? (
              <WordCloudStudio
                page={studyPage}
                navigate={navigateStudy}
                onLab={(target) => {
                  setLabEdit(undefined);
                  setLab(target);
                }}
                labBack={labReturn ? returnFromQuote : undefined}
                warning={
                  problem?.message ??
                  (saved.includes("失败") ? saved : undefined)
                }
                reader={reader}
                setReader={(target) => {
                  if (!target && labReturn) {
                    returnFromQuote();
                    return;
                  }
                  if (
                    online &&
                    reader?.trial &&
                    !target?.trial &&
                    ["#read", "#dictionary"].includes(location.hash)
                  ) {
                    history.replaceState(
                      history.state,
                      "",
                      location.pathname + location.search,
                    );
                  }
                  setReader(target);
                }}
                library={creativeLibrary}
                updateLibrary={updateLibrary}
                sidebar={cloudSidebar}
                workspace={data}
                activeNovel={novel.id}
                addMaterial={(novelId, material) =>
                  setData((d) => ({
                    ...d,
                    novels: d.novels.map((entry) => {
                      if (entry.id !== novelId) return entry;
                      const p = project(entry);
                      return {
                        ...entry,
                        project: {
                          ...p,
                          materials: [material, ...p.materials],
                        },
                      };
                    }),
                  }))
                }
              />
            ) : view === "study" ? (
              <BookStyleLibrary
                {...libraryProps}
                studyWords={(id, read) => {
                  setReader(read ? { id: "book:" + id } : undefined);
                  updateLibrary((l) => ({
                    ...l,
                    wordStudy: {
                      ...(l.wordStudy ?? emptyStudy),
                      selected: ["book:" + id],
                    },
                  }));
                  navigateStudy({ step: "analysis", ids: ["book:" + id] });
                }}
              />
            ) : view === "inspiration" ? (
              <InspirationLibrary {...libraryProps} />
            ) : view === "materials" ? (
              <Materials
                key={novel.id}
                {...creationProps}
                insert={(text) => {
                  appendWithVersion(text);
                  setView("editor");
                  toast.success("素材已插入当前章节");
                }}
              />
            ) : view === "publish" ? (
              <Publishing key={novel.id} {...creationProps} />
            ) : (
              <History key={novel.id} {...creationProps} />
            )}
            {online && assistant && !focus && view === "editor" && (
              <>
                <button
                  className="web-notes-shade"
                  aria-label="返回正文"
                  tabIndex={-1}
                  onClick={() => setAssistant(false)}
                />
                <WritingNotes
                  novel={novel}
                  chapter={chapter}
                  edit={(outline) => updateChapter({ outline })}
                  open={(next) => {
                    setView(next);
                    if (window.innerWidth < 1100) setAssistant(false);
                  }}
                  close={() => setAssistant(false)}
                  showBackup={() => setSettingsOpen(true)}
                />
              </>
            )}
            {!online && assistant && !focus && view === "editor" && (
              <WriterAssistant
                recipes={creativeLibrary.recipes}
                updateRecipes={(fn) =>
                  updateLibrary((current) => ({
                    ...current,
                    recipes: fn(current.recipes),
                  }))
                }
                key={novel.id + chapter.id}
                {...creationProps}
                selection={selection}
                append={appendWithVersion}
                replace={replaceWithVersion}
              />
            )}
          </div>
        </main>
        {lab && (
          <Suspense
            fallback={
              <div className="wl-loading" role="status">
                正在打开用词研习…
              </div>
            }
          >
            <WordLab
              target={lab}
              data={data}
              change={(fn) =>
                updateLibrary((l) => ({
                  ...l,
                  wordStudy: fn(l.wordStudy ?? emptyStudy),
                }))
              }
              close={closeLab}
              go={(target, q) => {
                setLabReturn({
                  target,
                  previous: reader,
                  editor: view === "editor",
                  edit: labEdit,
                });
                setLab(undefined);
                setView("vocabulary");
                setReader({
                  id: q.sourceId,
                  span: { start: q.start, text: q.text },
                });
              }}
              edit={view === "editor" ? labEdit : undefined}
              adopt={adopt}
              warning={
                problem?.message ?? (saved.includes("失败") ? saved : undefined)
              }
              openCloud={() => {
                closeLab();
                setReader(undefined);
                setLabReturn(undefined);
                setView("vocabulary");
              }}
            />
          </Suspense>
        )}
        {online && settingsOpen && (
          <BrowserSettings
            data={data}
            setData={setData}
            close={() => setSettingsOpen(false)}
            exportBook={download}
            imported={() => {
              setSettingsOpen(false);
              setOpenedNovel(null);
              setView("books");
              setFocus(false);
            }}
          />
        )}
        {!online && (
          <ConnectionSettings
            open={settingsOpen}
            onOpenChange={setSettingsOpen}
            role={editingRole}
            onRoleChange={setEditingRole}
            connection={
              editingRole === "review" ? reviewConnection : connection
            }
            setConnection={
              editingRole === "review" ? setReviewConnection : setConnection
            }
            goal={data.goal}
            setGoal={(goal) => setData((d) => ({ ...d, goal }))}
          />
        )}
        <AlertDialog open={deleteChapter} onOpenChange={setDeleteChapter}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>删除“{chapter.title}”？</AlertDialogTitle>
              <AlertDialogDescription>
                本章正文和细纲将一起删除。建议先导出作品。
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>取消</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => {
                  if (novel.chapters.length < 2) return;
                  const chapters = novel.chapters.filter(
                    (c) => c.id !== chapter.id,
                  );
                  updateNovel({
                    chapters,
                    project: {
                      ...project(novel),
                      versions: [
                        snapshot(novel, chapter, "删除章节前"),
                        ...project(novel).versions,
                      ],
                    },
                  });
                  setData((d) => ({ ...d, activeChapter: chapters[0].id }));
                  setDeleteChapter(false);
                  toast.success("章节已删除");
                }}
              >
                删除章节
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </SidebarProvider>
    </TooltipProvider>
  );
}
