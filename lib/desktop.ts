import type { Workspace } from "./workspace";
import type { ImageConnection } from "./book-cover";
import type { Connection } from "@/components/ai-assistant";
export type DesktopConnections = {
  write: Connection;
  review: Connection;
  image: ImageConnection;
};
export type DesktopInfo = {
  version: string;
  directory: string;
  encrypted: boolean;
  backups: number;
};
declare global {
  interface Window {
    mowenDesktop?: {
      readWorkspace(): Promise<{ data: Workspace | null; recovered: boolean }>;
      writeWorkspace(data: Workspace): Promise<void>;
      prepareRestore(): Promise<void>;
      readConnections(): Promise<DesktopConnections | null>;
      writeConnections(data: DesktopConnections): Promise<void>;
      info(): Promise<DesktopInfo>;
      backupNow(): Promise<void>;
      openDataFolder(): Promise<void>;
      onPrepareClose(callback: () => Promise<void>): () => void;
    };
  }
}
export function desktopBridge() {
  return typeof window === "undefined" ? undefined : window.mowenDesktop;
}
