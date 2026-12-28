import { STORAGE_KEY, WorkspaceSchema, type Workspace } from "./workspace";
import { desktopBridge } from "./desktop";
import { online } from "./edition";
import { loadOnlineWorkspace, saveOnlineWorkspace } from "./online-store";
import { toast } from "sonner";
function upgradeWorkspace(raw: unknown): Workspace {
  const value = WorkspaceSchema.parse(raw);
  if (!value.library)
    value.library = {
      recipes: [],
      books: value.novels.flatMap((n) =>
        n.project?.study.text.trim()
          ? [
              {
                id: crypto.randomUUID(),
                title: n.project.study.title || n.title + "的学习样章",
                source: n.project.study.source,
                text: n.project.study.text,
                notes: [],
                createdAt: new Date().toISOString(),
              },
            ]
          : [],
      ),
      styles: [],
      ideas: [],
    };
  return value;
}
let database: Promise<IDBDatabase> | undefined;
function openDatabase() {
  if (!database)
    database = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("mowen-local", 1);
      request.onupgradeneeded = () =>
        request.result.createObjectStore("workspace");
      request.onerror = () => {
        database = undefined;
        reject(request.error);
      };
      request.onsuccess = () => resolve(request.result);
    });
  return database;
}
export async function readWorkspace(): Promise<Workspace | null> {
  if (online) return loadOnlineWorkspace(upgradeWorkspace);
  const desktop = desktopBridge();
  if (desktop) {
    const result = await desktop.readWorkspace();
    if (result.recovered)
      toast.warning("已从本机备份恢复作品，损坏的原文件已保留");
    return result.data ? upgradeWorkspace(result.data) : null;
  }
  const db = await openDatabase();
  const stored = await new Promise<unknown>((resolve, reject) => {
    const request = db
      .transaction("workspace")
      .objectStore("workspace")
      .get("main");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  if (stored) return upgradeWorkspace(stored);
  const old = localStorage.getItem(STORAGE_KEY);
  if (!old) return null;
  const migrated = upgradeWorkspace(JSON.parse(old));
  await writeWorkspace(migrated);
  return migrated;
}
let desktopPending: Workspace | undefined;
let desktopTimer: ReturnType<typeof setTimeout> | undefined;
let desktopWaiters: { resolve: () => void; reject: (error: unknown) => void }[] = [];
function queueDesktopWrite(value: Workspace): Promise<void> {
  desktopPending = value;
  if (desktopTimer) clearTimeout(desktopTimer);
  return new Promise((resolve, reject) => {
    desktopWaiters.push({ resolve, reject });
    // Coalesce typing bursts; graceful exit awaits this same durable write.
    desktopTimer = setTimeout(() => {
      const current = desktopPending!, waiters = desktopWaiters;
      desktopPending = undefined;
      desktopWaiters = [];
      desktopTimer = undefined;
      desktopBridge()!.writeWorkspace(current).then(
        () => waiters.forEach((w) => w.resolve()),
        (error) => waiters.forEach((w) => w.reject(error)),
      );
    }, 400);
  });
}
export async function writeWorkspace(value: Workspace) {
  if (online) return saveOnlineWorkspace(value);
  const desktop = desktopBridge();
  if (desktop) return queueDesktopWrite(value);
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction("workspace", "readwrite");
    transaction.objectStore("workspace").put(value, "main");
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () =>
      reject(transaction.error || new Error("保存中断"));
  });
}
