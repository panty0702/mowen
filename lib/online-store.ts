import { newNovel, type Workspace, type Novel } from "./workspace";
import { ProjectSchema } from "./project-model";

// IndexedDB and site caches have different lifetimes. Keep this name stable
// across deploys and never store a manuscript or a book title in the URL.
const DATABASE = "mowen-online";
const STORE = "workspace";
let connection: IDBDatabase | undefined;
let revision: number | undefined;

export function blankNovel() {
  return {
    ...newNovel("未命名作品", "未设定"),
    id: "web-starter",
    project: ProjectSchema.parse({ mode: "作者主导" }),
  };
}

// Only replace the automatically created, completely untouched placeholder.
// A single edit to the book, its cover, plans or chapters keeps the draft.
export function withoutEmptyStarter(novels: Novel[]) {
  if (novels.length !== 1 || novels[0].id !== "web-starter") return novels;
  const blank = blankNovel();
  blank.chapters[0].id = novels[0].chapters[0].id;
  return JSON.stringify(novels[0]) === JSON.stringify(blank) ? [] : novels;
}

export function blankWorkspace(): Workspace {
  const novel = blankNovel();
  return {
    version: 1,
    activeNovel: novel.id,
    activeChapter: novel.chapters[0].id,
    goal: 3000,
    novels: [novel],
    assets: [],
    workflows: [],
  };
}

export class ShelfConflict extends Error {
  constructor() {
    super(
      "另一个标签页已更新作品库。请先导出当前备份，再刷新页面查看最新版本。",
    );
  }
}

function connect() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    let blocked = false;
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE))
        request.result.createObjectStore(STORE);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => {
      blocked = true;
      reject(new Error("请关闭其他墨文标签页后重试"));
    };
    request.onsuccess = () => {
      const db = request.result;
      if (blocked) {
        db.close();
        return;
      }
      db.onversionchange = () => {
        db.close();
        connection = undefined;
      };
      db.onclose = () => {
        connection = undefined;
      };
      resolve(db);
    };
  });
}

// Read both keys in one transaction. A failed read never enables writes.
export async function loadOnlineWorkspace(parse: (raw: unknown) => Workspace) {
  revision = undefined;
  const db = (connection = await connect());
  return new Promise<Workspace | null>((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const store = tx.objectStore(STORE);
    const main = store.get("main");
    const stamp = store.get("revision");
    tx.onabort = () => reject(tx.error);
    tx.oncomplete = () => {
      try {
        const exists = main.result !== undefined;
        const version = stamp.result;
        if (
          (exists && (!Number.isSafeInteger(version) || version < 1)) ||
          (!exists && version !== undefined)
        )
          throw new Error("作品库版本信息不完整");
        const data = exists ? parse(main.result) : null;
        revision = version ?? 0;
        resolve(data);
      } catch (error) {
        reject(error);
      }
    };
  });
}

// Read-modify-write is serialized across tabs by IndexedDB. A late writer
// must never replace a newer shelf, even if the browser suspended the tab.
function commit(data: Workspace) {
  return new Promise<void>((resolve, reject) => {
    if (!connection || revision === undefined) {
      reject(new Error("本地存储不可用"));
      return;
    }
    const tx = connection.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    const stamp = store.get("revision");
    const expected = revision;
    let failure: unknown;
    stamp.onsuccess = () => {
      if ((stamp.result ?? 0) !== expected) {
        failure = new ShelfConflict();
        tx.abort();
        return;
      }
      try {
        store.put(data, "main");
        store.put(expected + 1, "revision");
      } catch (error) {
        failure = error;
        tx.abort();
      }
    };
    tx.oncomplete = () => {
      revision = expected + 1;
      resolve();
    };
    tx.onabort = () => reject(failure ?? tx.error ?? new Error("本地保存中断"));
  });
}

// Write immediately. When a large reference library takes longer to write
// than a keystroke, persist the most recent update next, without a timer.
let pending: Workspace | undefined;
let writing: Promise<void> | undefined;
async function drain() {
  try {
    while (pending) {
      const current = pending;
      pending = undefined;
      await commit(current);
    }
  } finally {
    pending = undefined;
    writing = undefined;
  }
}
export function saveOnlineWorkspace(data: Workspace) {
  pending = data;
  return (writing ??= drain());
}
