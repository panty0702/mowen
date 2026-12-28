"use client";
import { useState } from "react";
import { BookMarked, Plus, Save, Trash2, Copy, Eye, Info } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { project } from "@/lib/project-model";
import {
  buildContext,
  type ToolId,
  toolCatalog,
  validateTaskRequest,
} from "@/lib/creation-tools";
import {
  PromptRecipeSchema,
  expandRecipe,
  recipeSeeds,
  phraseFindings,
  type ContextPreferences,
  type PromptRecipe,
} from "@/lib/writing-preferences";
import { Choice, Field, type CreationProps } from "./creation-common";

export type RecipeProps = {
  recipes: PromptRecipe[];
  updateRecipes: (fn: (current: PromptRecipe[]) => PromptRecipe[]) => void;
  applyRecipe: (r: PromptRecipe) => void;
};
export function PromptLibrary(props: RecipeProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<PromptRecipe>({
    id: "",
    name: "",
    tool: "continue",
    prompt: "",
  });
  const [deleting, setDeleting] = useState(false);
  const available = toolCatalog.filter((t) =>
    ["正文生产", "文字打磨", "情节强化"].includes(t.group),
  );
  const custom = props.recipes.some((r) => r.id === draft.id);
  function save() {
    try {
      const recipe = PromptRecipeSchema.parse({
        ...draft,
        id: custom ? draft.id : crypto.randomUUID(),
      });
      expandRecipe(recipe.prompt, {
        书名: "",
        章节名: "",
        目标字数: "",
        平台: "",
      });
      props.updateRecipes((items) =>
        custom
          ? items.map((r) => (r.id === recipe.id ? recipe : r))
          : [...items, recipe],
      );
      setDraft(recipe);
      toast.success("模板已保存到个人库");
    } catch (e) {
      toast.error(
        e instanceof Error && !e.message.startsWith("[")
          ? e.message
          : "请填写模板名称和提示词",
      );
    }
  }
  return (
    <>
      <button className="button secondary" onClick={() => setOpen(true)}>
        <BookMarked size={14} />
        提示词模板
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="workbench-dialog">
          <DialogHeader>
            <DialogTitle>个人提示词库</DialogTitle>
            <DialogDescription>
              跨作品共用 · 内置模板为墨文原创
            </DialogDescription>
          </DialogHeader>
          <div className="recipe-layout">
            <div className="recipe-list">
              <button
                className="button secondary"
                onClick={() => {
                  setDraft({ id: "", name: "", tool: "continue", prompt: "" });
                  setDeleting(false);
                }}
              >
                <Plus size={14} />
                新建模板
              </button>
              {[...recipeSeeds, ...props.recipes].map((r) => (
                <button
                  key={r.id}
                  aria-pressed={draft.id === r.id}
                  onClick={() => {
                    setDraft(r);
                    setDeleting(false);
                  }}
                >
                  <strong>{r.name}</strong>
                  <small>
                    {r.id.startsWith("builtin-") ? "内置" : "个人"} ·{" "}
                    {toolCatalog.find((t) => t.id === r.tool)?.label ||
                      "续写正文"}
                  </small>
                </button>
              ))}
            </div>
            <div className="recipe-editor">
              <label className="standalone-label">
                模板名称
                <input
                  aria-label="模板名称"
                  maxLength={60}
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                />
              </label>
              <Choice
                label="模板对应工具"
                value={
                  available.find((t) => t.id === draft.tool)?.label ||
                  available[0].label
                }
                options={available.map((t) => t.label)}
                onChange={(label) =>
                  setDraft({
                    ...draft,
                    tool: available.find((t) => t.label === label)!.id,
                  })
                }
              />
              <Field
                label="模板提示词"
                value={draft.prompt}
                maxLength={1800}
                rows={9}
                onChange={(prompt) => setDraft({ ...draft, prompt })}
              />
              <div className="template-variables">
                <span title="生成时替换为当前作品资料">
                  <Info size={14} />
                  变量
                </span>
                <code>{"{{书名}} {{章节名}} {{目标字数}} {{平台}}"}</code>
              </div>
              <div className="task-actions">
                <button className="button primary" onClick={save}>
                  <Save size={14} />
                  {custom ? "保存修改" : "存为个人模板"}
                </button>
                <button
                  className="button secondary"
                  disabled={!draft.prompt.trim()}
                  onClick={() => {
                    props.applyRecipe(draft);
                    setOpen(false);
                  }}
                >
                  用于本次写作
                </button>
                {custom && (
                  <button
                    className="icon-button"
                    title="删除个人模板"
                    aria-label="删除个人模板"
                    onClick={() => setDeleting(true)}
                  >
                    <Trash2 size={15} />
                  </button>
                )}
              </div>
              {deleting && (
                <div className="inline-confirm" role="alert">
                  删除“{draft.name}”？
                  <button
                    className="button secondary"
                    onClick={() => setDeleting(false)}
                  >
                    取消
                  </button>
                  <button
                    className="button danger"
                    onClick={() => {
                      props.updateRecipes((items) =>
                        items.filter((r) => r.id !== draft.id),
                      );
                      setDraft({
                        id: "",
                        name: "",
                        tool: "continue",
                        prompt: "",
                      });
                      setDeleting(false);
                    }}
                  >
                    确认删除
                  </button>
                </div>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function RequestPreview({
  requests,
  model,
}: {
  requests: { instruction: string; context: string }[];
  model: string;
}) {
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const selected = Math.min(index, requests.length - 1);
  const request = requests[selected];
  let error = "";
  try {
    validateTaskRequest(request);
  } catch (e) {
    error = (e as Error).message;
  }
  const text = JSON.stringify(request, null, 2);
  return (
    <>
      <button className="button secondary" onClick={() => setOpen(true)}>
        <Eye size={14} />
        请求预览
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="workbench-dialog">
          <DialogHeader>
            <DialogTitle>本次请求</DialogTitle>
            <DialogDescription>
              {model || "模型未配置"} · {requests.length} 次独立请求 · 不含 API
              Key。发送后资料将交由已配置的模型服务处理。
            </DialogDescription>
          </DialogHeader>
          {requests.length > 1 && (
            <div
              className="candidate-switch"
              role="group"
              aria-label="预览候选请求"
            >
              {requests.map((_, i) => (
                <button
                  key={i}
                  aria-pressed={selected === i}
                  onClick={() => setIndex(i)}
                >
                  方案 {i + 1}
                </button>
              ))}
            </div>
          )}
          <div className="preview-meta">
            <span>
              提示词 {request.instruction.length.toLocaleString()} 字符
            </span>
            <span>
              参考资料 {request.context.length.toLocaleString()} / 100,000 字符
            </span>
          </div>
          {error && (
            <p className="generation-error" role="alert">
              {error}
            </p>
          )}
          <textarea
            className="request-source"
            aria-label="请求内容"
            readOnly
            value={text}
          />
          <button
            className="button secondary"
            onClick={() =>
              navigator.clipboard
                .writeText(text)
                .then(() => toast.success("已复制请求"))
                .catch(() => toast.error("复制失败"))
            }
          >
            <Copy size={14} />
            复制请求
          </button>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function WritingContext(
  props: CreationProps & { tool: ToolId; selection: string },
) {
  const p = project(props.novel),
    prefs = p.contextPreferences;
  const context = buildContext(
    props.novel,
    props.chapter,
    props.tool,
    props.selection,
    props.styleProfiles.find((s) => s.id === p.activeStyleId),
    prefs,
  );
  const patch = (change: Partial<ContextPreferences>) =>
    props.updateProject((current) => ({
      contextPreferences: { ...current.contextPreferences, ...change },
    }));
  const toggle = (
    key: "characterIds" | "factIds",
    id: string,
    checked: boolean,
  ) =>
    props.updateProject((current) => ({
      contextPreferences: {
        ...current.contextPreferences,
        [key]: checked
          ? [...new Set([...current.contextPreferences[key], id])]
          : current.contextPreferences[key].filter((v) => v !== id),
      },
    }));
  return (
    <div className="context-controls">
      <h3>本书写作上下文</h3>
      <div className="context-toggle-list">
        {(
          [
            ["world", "世界观"],
            ["outline", "全书与分卷大纲"],
            ["memories", "有效前文摘要"],
            ["previous", "上一章末尾"],
            ["manuscript", "当前章节正文"],
            ["referenceStyle", "参考书风格"],
          ] as const
        ).map(([key, label]) => (
          <label key={key}>
            <input
              type="checkbox"
              checked={prefs[key]}
              onChange={(e) => patch({ [key]: e.target.checked })}
            />
            {label}
          </label>
        ))}
      </div>
      <Choice
        label="人物引用"
        value={prefs.characters === "auto" ? "默认引用" : "手动选择"}
        options={["默认引用", "手动选择"]}
        onChange={(v) =>
          patch({ characters: v === "默认引用" ? "auto" : "manual" })
        }
      />
      {prefs.characters === "manual" && (
        <div className="context-checklist">
          {props.novel.characters.length ? (
            props.novel.characters.map((c) => (
              <label key={c.id}>
                <input
                  type="checkbox"
                  checked={prefs.characterIds.includes(c.id)}
                  onChange={(e) =>
                    toggle("characterIds", c.id, e.target.checked)
                  }
                />
                {c.name}
              </label>
            ))
          ) : (
            <p>暂无人物档案</p>
          )}
        </div>
      )}
      <small className="context-budget">
        引用 {context.characters.length} 人 / 上限 20 人
      </small>
      <Choice
        label="设定条目引用"
        value={prefs.facts === "auto" ? "默认引用" : "手动选择"}
        options={["默认引用", "手动选择"]}
        onChange={(v) => patch({ facts: v === "默认引用" ? "auto" : "manual" })}
      />
      {prefs.facts === "manual" && (
        <div className="context-checklist">
          {p.facts.length ? (
            p.facts.map((f) => (
              <label key={f.id}>
                <input
                  type="checkbox"
                  checked={prefs.factIds.includes(f.id)}
                  onChange={(e) => toggle("factIds", f.id, e.target.checked)}
                />
                {f.title}
              </label>
            ))
          ) : (
            <p>暂无设定条目</p>
          )}
        </div>
      )}
      <small className="context-budget">
        引用 {context.facts.length} 条 / 上限 40 条
      </small>
      <dl className="context-summary">
        <dt>前文摘要</dt>
        <dd>{context.memories.map((m) => m.chapter).join("、") || "无"}</dd>
        <dt>本章正文</dt>
        <dd>
          {context.chapter.content.length.toLocaleString()} 字符 / 末尾最多
          16,000
        </dd>
        <dt>选中文字</dt>
        <dd>
          {context.selectedText.length.toLocaleString()} 字符 / 最多 12,000
        </dd>
      </dl>
      <details>
        <summary>已引用人物与条目</summary>
        <p>{context.characters.map((c) => c.name).join("、") || "无人物"}</p>
        <p>{context.facts.map((f) => f.title).join("、") || "无条目"}</p>
      </details>
    </div>
  );
}

export function WritingRules(props: CreationProps) {
  const rules = project(props.novel).writingRules;
  const findings = phraseFindings(props.chapter.content, rules.avoid);
  const patch = (change: Partial<typeof rules>) =>
    props.updateProject((p) => ({
      writingRules: { ...p.writingRules, ...change },
    }));
  return (
    <div className="writing-rules">
      <h3>本书写作规范</h3>
      <Choice
        label="叙述视角"
        value={rules.pov}
        options={["沿用正文", "第一人称", "第三人称有限视角", "全知视角"]}
        onChange={(pov) => patch({ pov: pov as typeof rules.pov })}
      />
      <Field
        label="用词、节奏与人物声音"
        rows={4}
        maxLength={1500}
        value={rules.guidelines}
        onChange={(guidelines) => patch({ guidelines })}
      />
      <Field
        label="避免的表达（每行一条）"
        rows={4}
        maxLength={1200}
        value={rules.avoid}
        onChange={(avoid) => patch({ avoid })}
      />
      <div className="phrase-findings">
        <strong>本章用语检查</strong>
        {findings.length ? (
          findings.map((f) => (
            <p key={f.phrase}>
              “{f.phrase}” · {f.count} 处
            </p>
          ))
        ) : (
          <p>
            {rules.avoid.trim() ? "未命中所列用语" : "尚未设置需避免的表达"}
          </p>
        )}
      </div>
    </div>
  );
}
