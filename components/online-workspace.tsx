"use client";
import { useEffect, useState, type Dispatch, type SetStateAction } from "react";
import {
  ArrowUpRight,
  BookOpen,
  Bookmark,
  Check,
  ChevronRight,
  Download,
  FileText,
  HardDrive,
  NotebookPen,
  PencilLine,
  Users,
  X,
  ShieldCheck,
  RefreshCw,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { project } from "@/lib/project-model";
import { offlineWorker } from "@/lib/edition";
import type { Novel, Workspace, Chapter } from "@/lib/workspace";
import { backupWorkspace, ImportBackup } from "./workspace-views";

export function WebTitle({
  title,
  change,
}: {
  title: string;
  change: (value: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(title);
  return (
    <>
      <button
        type="button"
        className="web-title"
        onClick={() => {
          setDraft(title);
          setEditing(true);
        }}
        aria-label="修改作品名称"
      >
        <span>{title}</span>
        <PencilLine size={14} />
      </button>
      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogContent className="web-dialog">
          <DialogHeader>
            <DialogTitle>修改作品名称</DialogTitle>
            <DialogDescription>
              新书名将同步显示在书架和正文导出文件中。
            </DialogDescription>
          </DialogHeader>
          <form
            className="web-name-form"
            onSubmit={(event) => {
              event.preventDefault();
              if (!draft.trim()) return;
              change(draft.trim());
              setEditing(false);
            }}
          >
            <input
              required
              aria-label="作品名称"
              maxLength={60}
              value={draft}
              onFocus={(event) => event.currentTarget.select()}
              onChange={(event) => setDraft(event.target.value)}
            />
            <button
              type="submit"
              className="button primary"
              disabled={!draft.trim()}
            >
              <Check size={16} />
              确定
            </button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

type Location = "characters" | "world" | "outline";

export function WritingNotes({
  novel,
  chapter,
  edit,
  open,
  close,
  showBackup,
}: {
  novel: Novel;
  chapter: Chapter;
  edit: (outline: string) => void;
  open: (view: Location) => void;
  close: () => void;
  showBackup: () => void;
}) {
  const future = project(novel).facts.filter(
    (f) => f.type === "伏笔" && f.status === "待回收",
  );
  return (
    <aside className="web-notes" aria-label="写作手记">
      <div className="web-notes-heading">
        <NotebookPen size={18} />
        <h2>写作手记</h2>
        <button
          type="button"
          aria-label="关闭写作手记"
          className="icon-button"
          onClick={close}
        >
          <X size={15} />
        </button>
      </div>
      <div className="web-notes-body">
        <section>
          <div className="web-section-title">
            <label htmlFor="chapter-notes">本章细纲</label>
            <button onClick={() => open("outline")}>
              全书大纲 <ChevronRight size={13} />
            </button>
          </div>
          <textarea
            id="chapter-notes"
            placeholder="这一章要发生什么？记下冲突、转折，或留给下一章的悬念。"
            spellCheck={false}
            value={chapter.outline}
            onChange={(e) => edit(e.target.value)}
          />
        </section>
        <section>
          <div className="web-section-title">
            <h3>
              <Users size={16} />
              人物 <small>{novel.characters.length}</small>
            </h3>
            <button onClick={() => open("characters")}>
              人物设定 <ChevronRight size={13} />
            </button>
          </div>
          {novel.characters.length === 0 ? (
            <button className="web-empty" onClick={() => open("characters")}>
              添加人物，写作时随手查阅。
            </button>
          ) : (
            novel.characters.map((c) => (
              <details key={c.id}>
                <summary>
                  {c.name}
                  <small>{c.role}</small>
                </summary>
                <p>
                  {c.description || c.profile?.motivation || "暂未填写人物小传"}
                </p>
              </details>
            ))
          )}
        </section>
        <section>
          <div className="web-section-title">
            <h3>
              <Bookmark size={16} />
              待回收伏笔 <small>{future.length}</small>
            </h3>
            <button onClick={() => open("world")}>
              世界观 <ChevronRight size={13} />
            </button>
          </div>
          {future.length === 0 ? (
            <button className="web-empty" onClick={() => open("world")}>
              在世界观的伏笔库里记录线索。
            </button>
          ) : (
            future.map((f) => (
              <details key={f.id}>
                <summary>{f.title}</summary>
                <p>{f.content}</p>
              </details>
            ))
          )}
        </section>
      </div>
      <div className="web-local-tip">
        <strong>
          <ShieldCheck size={16} />
          作品仅存于此浏览器
        </strong>
        <p>
          清除网站数据或关闭无痕窗口可能丢失作品。请定期
          <button onClick={showBackup}>导出备份</button>。
        </p>
      </div>
    </aside>
  );
}

export function StorageAlert({
  message,
  data,
  retry,
}: {
  message: string;
  data: Workspace;
  retry?: () => void;
}) {
  return (
    <div className="web-storage-alert" role="alert">
      <span>{message}</span>
      <div>
        <button onClick={() => backupWorkspace(data)}>
          <Download size={14} />
          导出当前备份
        </button>
        {retry && (
          <button onClick={retry}>
            <RefreshCw size={14} />
            重试保存
          </button>
        )}
      </div>
    </div>
  );
}

export function BrowserSettings({
  data,
  setData,
  close,
  imported,
  exportBook,
}: {
  data: Workspace;
  setData: Dispatch<SetStateAction<Workspace>>;
  close: () => void;
  imported: () => void;
  exportBook: () => void;
}) {
  const [goal, setGoal] = useState(String(data.goal));
  const [offline, setOffline] = useState(() =>
    Boolean(offlineWorker()?.controller),
  );
  useEffect(() => {
    const workers = offlineWorker();
    if (!workers) return;
    const update = () => setOffline(Boolean(workers.controller));
    workers.addEventListener("controllerchange", update);
    return () => workers.removeEventListener("controllerchange", update);
  }, []);
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) close();
      }}
    >
      <DialogContent className="web-dialog web-backups">
        <DialogHeader>
          <DialogTitle>创作空间与备份</DialogTitle>
          <DialogDescription>
            网页版 ·{" "}
            {offline
              ? "离线资源已就绪，可收藏本页后离线打开"
              : "离线资源尚未就绪，请保持联网"}
          </DialogDescription>
        </DialogHeader>
        <div className="web-privacy">
          <HardDrive size={20} />
          <div>
            <strong>仅保存在这台设备的这个浏览器里</strong>
            <p>
              作品不会上传或跨设备同步。无痕窗口关闭、清理网站数据或浏览器回收存储空间都可能让作品丢失。
            </p>
          </div>
        </div>
        <div className="web-backup-block">
          <h3>
            完整作品库 <small>{data.novels.length} 部作品</small>
          </h3>
          <p>
            JSON
            备份包含正文、设定、参考书和研习收藏。可与桌面版互相导入，导入时会创建副本。请妥善保管明文文件。
          </p>
          <div>
            <button
              className="button primary"
              onClick={() => backupWorkspace(data)}
            >
              <Download size={15} />
              导出完整备份
            </button>
            <ImportBackup setData={setData} onRecovered={imported} />
          </div>
        </div>
        <div className="web-option">
          <span>
            <BookOpen size={16} />
            当前作品
          </span>
          <button className="button secondary" onClick={exportBook}>
            <FileText size={15} />
            导出正文 TXT
          </button>
        </div>
        <form
          className="web-option"
          onSubmit={(e) => {
            e.preventDefault();
            const amount = Number(goal);
            if (Number.isInteger(amount) && amount >= 100 && amount <= 100000)
              setData((d) => ({ ...d, goal: amount }));
          }}
        >
          <label htmlFor="chapter-goal">每章目标字数</label>
          <div>
            <input
              id="chapter-goal"
              type="number"
              min={100}
              max={100000}
              step={1}
              required
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
            />
            <button
              type="submit"
              className="button secondary"
              disabled={Number(goal) === data.goal}
            >
              {Number(goal) === data.goal ? "已设定" : "设定"}
            </button>
          </div>
        </form>
        <div className="web-info-links">
          <a href="../">
            返回墨文官网 <ArrowUpRight size={13} />
          </a>
          <a href="./THIRD-PARTY-NOTICES.txt" target="_blank" rel="noreferrer">
            开源许可 <ArrowUpRight size={13} />
          </a>
        </div>
      </DialogContent>
    </Dialog>
  );
}
