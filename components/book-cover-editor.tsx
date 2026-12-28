"use client";
import { online } from "@/lib/edition";
import { useEffect, useRef, useState } from "react";
import {
  BookImage,
  Upload,
  Sparkles,
  Settings2,
  Square,
  Loader2,
  Trash2,
  Check,
} from "lucide-react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Choice, Field } from "./creation-common";
import {
  CoverSchema,
  ImageConnectionSchema,
  buildCoverPrompt,
  type BookCover,
  type ImageConnection,
} from "@/lib/book-cover";
import { normalizeCover } from "@/lib/cover-image";
import { desktopBridge } from "@/lib/desktop";
import { coverPresets, type CoverPreset } from "@/lib/cover-presets";

export function BookCoverEditor({
  title,
  genre,
  story,
  value,
  onChange,
  connection,
  setConnection,
  onBusyChange,
}: {
  title: string;
  genre: string;
  story: string;
  value: BookCover | null | undefined;
  onChange: (cover: BookCover | null) => void;
  connection: ImageConnection;
  setConnection: (connection: ImageConnection) => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const [tab, setTab] = useState(
    value?.source === "upload"
      ? "upload"
      : !online && value?.source === "generated"
        ? "generate"
        : "preset",
  );
  const [source, setSource] = useState<"title" | "outline">(
    story.trim() ? "outline" : "title",
  );
  const [style, setStyle] = useState("电影感插画");
  const [extra, setExtra] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [settings, setSettings] = useState(false);
  const [fit, setFit] = useState<"contain" | "cover">("contain");
  const [original, setOriginal] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const ctrl = useRef<AbortController | null>(null),
    serial = useRef(0);
  const prompt = buildCoverPrompt({
    title,
    genre,
    story,
    source,
    style,
    extra,
  });
  useEffect(() => {
    onBusyChange(busy);
  }, [busy, onBusyChange]);
  useEffect(
    () => () => {
      serial.current++;
      ctrl.current?.abort();
      onBusyChange(false);
    },
    [onBusyChange],
  );
  function stop() {
    const wasGenerating = !!ctrl.current;
    serial.current++;
    ctrl.current?.abort();
    ctrl.current = null;
    setBusy(false);
    setError(
      wasGenerating
        ? "已停止，原封面未改动；服务商可能仍会计费。"
        : "已停止，原封面未改动。",
    );
  }
  async function selectPreset(preset: CoverPreset) {
    if (busy) return;
    const id = ++serial.current;
    setBusy(true);
    setError("");
    try {
      // Embed the local asset so the novel and its backup remain self-contained.
      const image = await normalizeCover(preset.image);
      if (id !== serial.current) return;
      setOriginal("");
      setFit("contain");
      onChange(
        CoverSchema.parse({
          image,
          showTitle: true,
          source: "preset",
          presetId: preset.id,
          createdAt: new Date().toISOString(),
        }),
      );
    } catch (e) {
      if (id === serial.current)
        setError(e instanceof Error ? e.message : "默认封面读取失败，请重试");
    } finally {
      if (id === serial.current) setBusy(false);
    }
  }
  async function upload(image?: File) {
    if (!image || busy) return;
    if (
      !["image/png", "image/jpeg", "image/webp"].includes(image.type) ||
      image.size > 15000000
    ) {
      setError("请选择不超过 15 MB 的 PNG、JPG 或 WebP 图片");
      return;
    }
    const id = ++serial.current,
      url = URL.createObjectURL(image);
    setBusy(true);
    setError("");
    try {
      const normalized = await normalizeCover(url, fit);
      const raw = await new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result));
        r.onerror = reject;
        r.readAsDataURL(image);
      });
      if (id !== serial.current) return;
      setOriginal(raw);
      onChange(
        CoverSchema.parse({
          image: normalized,
          showTitle: false,
          source: "upload",
          createdAt: new Date().toISOString(),
        }),
      );
    } catch (e) {
      if (id === serial.current)
        setError(e instanceof Error ? e.message : "封面读取失败");
    } finally {
      URL.revokeObjectURL(url);
      if (id === serial.current) setBusy(false);
    }
  }
  async function generate() {
    if (online) return;
    if (busy) return;
    if (!title.trim()) {
      setError("请先填写作品名称");
      return;
    }
    if (source === "outline" && !story.trim()) {
      setError("请先填写故事简介或大纲，或改为依据书名生成");
      return;
    }
    if (!ImageConnectionSchema.safeParse(connection).success) {
      setSettings(true);
      setError("请先配置图像服务地址和图像模型名称");
      return;
    }
    const id = ++serial.current;
    ctrl.current = new AbortController();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/cover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ connection, prompt }),
        signal: ctrl.current.signal,
      });
      const data = (await res.json()) as { image?: string; error?: string };
      if (
        !res.ok ||
        typeof data.image !== "string" ||
        !/^data:image\/(png|jpeg|webp);base64,/.test(data.image)
      )
        throw new Error(data.error || "图像返回格式无效");
      const normalized = await normalizeCover(data.image, fit);
      if (id !== serial.current) return;
      setOriginal(data.image);
      onChange(
        CoverSchema.parse({
          image: normalized,
          showTitle: true,
          source: "generated",
          prompt,
          model: connection.model,
          createdAt: new Date().toISOString(),
        }),
      );
    } catch (e) {
      if (id === serial.current)
        setError(e instanceof Error ? e.message : "封面生成失败");
    } finally {
      if (id === serial.current) {
        setBusy(false);
        ctrl.current = null;
      }
    }
  }
  async function refit(next: "contain" | "cover") {
    setFit(next);
    if (!original || !value || busy) return;
    const id = ++serial.current;
    setBusy(true);
    setError("");
    try {
      const image = await normalizeCover(original, next);
      if (id === serial.current) onChange({ ...value, image });
    } catch (e) {
      if (id === serial.current) setError((e as Error).message);
    } finally {
      if (id === serial.current) setBusy(false);
    }
  }
  return (
    <section className="cover-editor">
      <div className="cover-preview-column">
        <div className="cover-preview" aria-label="封面预览">
          {value?.image ? (
            <img src={value.image} alt={`${title || "新作品"}的封面预览`} />
          ) : (
            <BookImage size={38} />
          )}
          {(!value || value.showTitle) && <span>{title || "未命名作品"}</span>}
          {busy && (
            <div className="cover-progress" role="status">
              <Loader2 size={20} className="animate-spin" />
              处理中
            </div>
          )}
        </div>
        <small>2:3 · 600 × 900</small>
        {value && (
          <>
            <label className="cover-checkbox">
              <input
                type="checkbox"
                checked={value.showTitle}
                disabled={busy}
                onChange={(e) =>
                  onChange({ ...value, showTitle: e.target.checked })
                }
              />
              叠加书名
            </label>
            <button
              type="button"
              className="button secondary"
              disabled={busy}
              onClick={() => {
                onChange(null);
                setOriginal("");
              }}
            >
              <Trash2 size={14} />
              移除封面
            </button>
          </>
        )}
      </div>
      <div className="cover-controls">
        <Tabs
          value={tab}
          onValueChange={(next) => {
            setTab(next);
            setError("");
          }}
        >
          <TabsList>
            <TabsTrigger value="preset" disabled={busy}>
              默认封面
            </TabsTrigger>
            <TabsTrigger value="upload" disabled={busy}>
              上传图片
            </TabsTrigger>
            {!online && (
              <TabsTrigger value="generate" disabled={busy}>
                AI 生成
              </TabsTrigger>
            )}
          </TabsList>
        </Tabs>
        {tab === "preset" ? (
          <div
            className="cover-preset-grid"
            role="group"
            aria-label="默认封面风格"
          >
            {coverPresets.map((preset) => {
              const selected =
                value?.source === "preset" && value.presetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  className="cover-preset"
                  aria-label={`使用${preset.name}默认封面`}
                  aria-pressed={selected}
                  disabled={busy}
                  onClick={() => selectPreset(preset)}
                >
                  <img
                    src={preset.image}
                    alt=""
                    loading="lazy"
                    width={1024}
                    height={1536}
                  />
                  <span>{preset.name}</span>
                  {selected && (
                    <Check
                      className="cover-preset-check"
                      size={18}
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>
        ) : tab === "upload" ? (
          <>
            <button
              type="button"
              className="cover-upload"
              disabled={busy}
              onClick={() => file.current?.click()}
            >
              <Upload size={24} />
              <strong>{value ? "更换本地图片" : "选择本地图片"}</strong>
              <small>PNG / JPG / WebP · 最大 15 MB</small>
            </button>
            <input
              ref={file}
              hidden
              type="file"
              accept="image/png,image/jpeg,image/webp"
              aria-label="上传小说封面"
              onChange={(e) => {
                upload(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </>
        ) : online ? null : (
          <>
            <Choice
              label="生成依据"
              value={source === "title" ? "根据书名" : "根据简介或大纲"}
              options={["根据书名", "根据简介或大纲"]}
              onChange={(v) =>
                setSource(v === "根据书名" ? "title" : "outline")
              }
            />
            <Choice
              label="封面画风"
              value={style}
              options={[
                "电影感插画",
                "国风水墨",
                "清新言情插画",
                "悬疑写实",
                "科幻概念艺术",
                "极简意象",
              ]}
              onChange={setStyle}
            />
            <Field
              label="封面补充要求"
              value={extra}
              onChange={setExtra}
              maxLength={1500}
              rows={2}
              placeholder="例如：山间渡口、孤灯，不出现人物正脸"
            />
            <details>
              <summary>封面提示词</summary>
              <textarea
                aria-label="封面提示词"
                readOnly
                value={prompt}
                rows={5}
              />
            </details>
            <button
              type="button"
              className="button secondary"
              onClick={() => setSettings(!settings)}
            >
              <Settings2 size={14} />
              图像模型配置{connection.model ? ` · ${connection.model}` : ""}
            </button>
            {settings && (
              <div className="cover-connection">
                <label className="standalone-label">
                  图像接口地址
                  <input
                    aria-label="图像接口地址"
                    type="url"
                    value={connection.baseUrl}
                    disabled={busy}
                    onChange={(e) =>
                      setConnection({
                        ...connection,
                        baseUrl: e.target.value,
                        apiKey: "",
                      })
                    }
                  />
                </label>
                <label className="standalone-label">
                  图像模型名称
                  <input
                    aria-label="图像模型名称"
                    value={connection.model}
                    disabled={busy}
                    maxLength={200}
                    onChange={(e) =>
                      setConnection({ ...connection, model: e.target.value })
                    }
                    placeholder="服务商提供的图像模型 ID"
                  />
                </label>
                <label className="standalone-label">
                  图像 API Key
                  <input
                    aria-label="图像 API Key"
                    type="password"
                    autoComplete="off"
                    value={connection.apiKey}
                    disabled={busy}
                    onChange={(e) =>
                      setConnection({ ...connection, apiKey: e.target.value })
                    }
                  />
                </label>
                <label className="standalone-label">
                  请求尺寸
                  <select
                    aria-label="请求尺寸"
                    disabled={busy}
                    value={connection.size}
                    onChange={(e) =>
                      setConnection({
                        ...connection,
                        size: e.target.value as ImageConnection["size"],
                      })
                    }
                  >
                    {["1024x1536", "1024x1024", "1024x1792", "auto"].map(
                      (s) => (
                        <option key={s}>{s}</option>
                      ),
                    )}
                  </select>
                </label>
                <label className="standalone-label">
                  返回格式
                  <select
                    aria-label="图像返回格式"
                    disabled={busy}
                    value={connection.responseFormat}
                    onChange={(e) =>
                      setConnection({
                        ...connection,
                        responseFormat: e.target
                          .value as ImageConnection["responseFormat"],
                      })
                    }
                  >
                    <option value="auto">模型默认</option>
                    <option value="b64_json">Base64（兼容服务）</option>
                  </select>
                </label>
                <small>
                  独立图像接口 /images/generations；
                  {desktopBridge()
                    ? "密钥经 Windows 系统加密保存在本机。"
                    : "密钥仅保留在本次页面会话，刷新后清除。"}
                </small>
              </div>
            )}
            <small className="cover-cost">
              点击生成会将书名及所选故事资料发送给图像服务，按服务商用量计费。
            </small>
            <button
              type="button"
              className="button primary"
              disabled={busy}
              onClick={generate}
            >
              <Sparkles size={15} />
              {value ? "重新生成封面" : "生成封面"}
            </button>
          </>
        )}
        {tab !== "preset" && (!value || original) && (
          <Choice
            label="画面适配"
            value={fit === "contain" ? "完整保留" : "居中裁切"}
            options={["完整保留", "居中裁切"]}
            onChange={(v) => {
              if (!busy) refit(v === "完整保留" ? "contain" : "cover");
            }}
          />
        )}
        {busy && (
          <button type="button" className="button secondary" onClick={stop}>
            <Square size={13} />
            停止处理
          </button>
        )}
        {error && (
          <p className="generation-error" role="alert">
            {error}
          </p>
        )}
      </div>
    </section>
  );
}
