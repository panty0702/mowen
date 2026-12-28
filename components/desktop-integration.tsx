"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { FolderOpen, Archive } from "lucide-react";
import { toast } from "sonner";
import {
  desktopBridge,
  type DesktopConnections,
  type DesktopInfo,
} from "@/lib/desktop";
import type { Workspace } from "@/lib/workspace";
import { writeWorkspace } from "@/lib/persistence";

export function useDesktopLifecycle(
  data: Workspace,
  ready: boolean,
  connections: DesktopConnections,
  apply: (value: DesktopConnections) => void,
) {
  const [loaded, setLoaded] = useState(false);
  const latest = useRef({ data, ready, connections, loaded });
  useLayoutEffect(() => {
    latest.current = { data, ready, connections, loaded };
  }, [data, ready, connections, loaded]);
  const initialApply = useRef(apply);
  const lastSaved = useRef("");
  useEffect(() => {
    const desktop = desktopBridge();
    if (!desktop) return;
    let active = true;
    desktop
      .readConnections()
      .then((value) => {
        if (!active) return;
        if (value) {
          lastSaved.current = JSON.stringify(value);
          initialApply.current(value);
        }
        setLoaded(true);
      })
      .catch(() =>
        toast.error(
          "加密配置读取失败，原密钥文件未覆盖；请检查 Windows 账户或数据目录",
        ),
      );
    const unsubscribe = desktop.onPrepareClose(async () => {
      const state = latest.current;
      if (state.ready) await writeWorkspace(state.data);
      if (state.loaded) await desktop.writeConnections(state.connections);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);
  useEffect(() => {
    const desktop = desktopBridge();
    if (!desktop || !loaded) return;
    const text = JSON.stringify(connections);
    if (text === lastSaved.current) return;
    const timer = setTimeout(() => {
      desktop
        .writeConnections(connections)
        .then(() => {
          lastSaved.current = text;
        })
        .catch(() =>
          toast.error("连接配置保存失败，密钥未以明文写入；本次仍可使用"),
        );
    }, 350);
    return () => clearTimeout(timer);
  }, [connections, loaded]);
}

export function DesktopSettings() {
  const [info, setInfo] = useState<DesktopInfo | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    desktopBridge()
      ?.info()
      .then(setInfo)
      .catch(() => toast.error("无法读取桌面信息"));
  }, []);
  if (!info) return null;
  return (
    <section className="desktop-settings">
      <div>
        <strong>墨文 Windows 内测版</strong>
        <span>v{info.version}</span>
      </div>
      <p>{info.directory}</p>
      <small>
        历史备份 {info.backups} 份 ·{" "}
        {info.encrypted ? "系统加密可用" : "系统加密不可用"}
      </small>
      <div className="form-actions">
        <button
          type="button"
          className="button secondary"
          onClick={() =>
            desktopBridge()
              ?.openDataFolder()
              .catch(() => toast.error("无法打开数据目录"))
          }
        >
          <FolderOpen size={15} />
          数据与备份目录
        </button>
        <button
          type="button"
          className="button secondary"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await desktopBridge()!.backupNow();
              setInfo(await desktopBridge()!.info());
              toast.success("本机备份已创建");
            } catch {
              toast.error("备份失败，请先确认作品已保存");
            } finally {
              setBusy(false);
            }
          }}
        >
          <Archive size={15} />
          立即备份
        </button>
      </div>
    </section>
  );
}
