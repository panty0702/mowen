"use client";
import { online } from "@/lib/edition";
import { useState } from "react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { desktopBridge } from "@/lib/desktop";
import { DesktopSettings } from "./desktop-integration";
export type ReasoningEffort = "auto" | "low" | "medium" | "high";
export type Connection = {
  provider?: "openai" | "deepseek" | "custom";
  thinking?: "auto" | "enabled" | "disabled";
  baseUrl: string;
  model: string;
  apiKey: string;
  reasoningEffort: ReasoningEffort;
};
export const emptyConnection: Connection = {
  baseUrl: online ? "" : "https://api.openai.com/v1",
  model: "",
  apiKey: "",
  reasoningEffort: "auto",
  provider: "openai",
  thinking: "auto",
};
export function ConnectionSettings({
  open,
  onOpenChange,
  connection,
  setConnection,
  goal,
  setGoal,
  role = "write",
  onRoleChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  connection: Connection;
  setConnection: (v: Connection) => void;
  goal: number;
  setGoal: (v: number) => void;
  role?: "write" | "review";
  onRoleChange?: (value: "write" | "review") => void;
}) {
  const [draft, setDraft] = useState(connection);
  const [target, setTarget] = useState(String(goal));
  const [source, setSource] = useState({ open, connection, goal, role });
  if (
    source.open !== open ||
    source.connection !== connection ||
    source.goal !== goal ||
    source.role !== role
  ) {
    setSource({ open, connection, goal, role });
    setDraft(connection);
    setTarget(String(goal));
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>创作设置</DialogTitle>
          <DialogDescription>个人工作空间 · 本机保存</DialogDescription>
        </DialogHeader>
        <form
          className="form-stack"
          onSubmit={(e) => {
            e.preventDefault();
            let url: URL;
            try {
              url = new URL(draft.baseUrl);
              if (
                url.protocol !== "https:" &&
                !(
                  url.protocol === "http:" &&
                  ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
                )
              )
                throw new Error();
              if (url.username || url.password) throw new Error();
            } catch {
              toast.error("请输入 HTTPS 接口地址；本地服务可使用 HTTP。");
              return;
            }
            const value = Number(target);
            if (!Number.isInteger(value) || value < 100 || value > 100000) {
              toast.error("字数目标需为 100 到 100000 的整数");
              return;
            }
            setConnection({
              ...draft,
              baseUrl: draft.baseUrl.trim().replace(/\/+$/, ""),
              model: draft.model.trim(),
            });
            setGoal(value);
            onOpenChange(false);
            toast.success(
              draft.model
                ? desktopBridge()
                  ? "连接参数已应用，正在加密保存"
                  : "连接参数已保存到本次会话"
                : "创作设置已保存",
            );
          }}
        >
          <label>
            本章字数目标
            <input
              type="number"
              min={100}
              max={100000}
              step={100}
              required
              value={target}
              onChange={(e) => setTarget(e.target.value)}
            />
          </label>
          <div className="form-divider" />
          {onRoleChange && (
            <Tabs
              value={role}
              onValueChange={(value) =>
                onRoleChange(value as "write" | "review")
              }
            >
              <TabsList className="w-full">
                <TabsTrigger value="write">写作模型</TabsTrigger>
                <TabsTrigger value="review">审稿模型</TabsTrigger>
              </TabsList>
            </Tabs>
          )}
          <label>
            API 服务商
            <select
              aria-label="API 服务商"
              value={draft.provider || "custom"}
              onChange={(e) => {
                const provider = e.target.value as Connection["provider"];
                setDraft({
                  ...draft,
                  provider,
                  apiKey: "",
                  reasoningEffort: "auto",
                  thinking: "auto",
                  baseUrl:
                    provider === "deepseek"
                      ? "https://api.deepseek.com"
                      : provider === "openai"
                        ? "https://api.openai.com/v1"
                        : draft.baseUrl,
                  model: provider === "deepseek" ? "deepseek-flash" : "",
                });
              }}
            >
              <option value="openai">OpenAI</option>
              <option value="deepseek">DeepSeek</option>
              <option value="custom">自定义兼容服务 / 本地模型</option>
            </select>
          </label>
          <label>
            模型接口地址
            <input
              type="url"
              required
              aria-label="模型接口地址"
              value={draft.baseUrl}
              onChange={(e) => setDraft({ ...draft, baseUrl: e.target.value })}
            />
          </label>
          <label>
            模型名称
            <input
              aria-label="模型名称"
              list={
                draft.provider === "deepseek" ? "deepseek-models" : undefined
              }
              value={draft.model}
              placeholder="服务商提供的模型 ID"
              onChange={(e) => setDraft({ ...draft, model: e.target.value })}
            />
          </label>
          {draft.provider === "deepseek" && (
            <>
              <datalist id="deepseek-models">
                <option value="deepseek-flash" />
                <option value="deepseek-v4-pro" />
              </datalist>
              <label>
                DeepSeek 思考模式
                <select
                  aria-label="DeepSeek 思考模式"
                  value={draft.thinking || "auto"}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      thinking: e.target.value as Connection["thinking"],
                    })
                  }
                >
                  <option value="auto">模型默认</option>
                  <option value="enabled">开启深度思考</option>
                  <option value="disabled">关闭深度思考</option>
                </select>
              </label>
              <a
                className="text-link"
                href="https://platform.deepseek.com/api_keys"
                target="_blank"
                rel="noreferrer"
              >
                前往 DeepSeek 获取 API Key
              </a>
            </>
          )}
          <div className="standalone-label">
            <span>推理强度</span>
            <Tabs
              value={draft.reasoningEffort}
              onValueChange={(value) =>
                setDraft({
                  ...draft,
                  reasoningEffort: value as ReasoningEffort,
                })
              }
            >
              <TabsList className="effort-tabs" aria-label="推理强度">
                <TabsTrigger value="auto">自动</TabsTrigger>
                <TabsTrigger value="low">低</TabsTrigger>
                <TabsTrigger value="medium">中</TabsTrigger>
                <TabsTrigger value="high">高</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
          <label>
            API Key
            <input
              aria-label="API Key"
              autoComplete="off"
              type="password"
              value={draft.apiKey}
              placeholder="本地免密服务可留空"
              onChange={(e) => setDraft({ ...draft, apiKey: e.target.value })}
            />
          </label>
          <p className="form-hint">
            兼容 Chat Completions
            接口。写作起草可用低或中，大纲与审稿适合高；服务不支持时请选自动。
            {desktopBridge()
              ? "密钥使用 Windows 系统加密保存在本机，不进入作品备份。"
              : "密钥仅保留在当前页面会话，刷新后清除，不进入作品备份。"}
          </p>
          <button className="button primary" type="submit">
            保存设置
          </button>
        </form>
        <DesktopSettings />
      </DialogContent>
    </Dialog>
  );
}
