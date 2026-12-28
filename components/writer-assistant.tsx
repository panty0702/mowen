"use client";
import { useState } from "react";
import {
  Sparkles,
  Settings2,
  WandSparkles,
  ScanText,
  Lightbulb,
  ChevronRight,
  ArrowUp,
  Square,
  Plus,
  Copy,
  Replace,
  Loader2,
  Check,
  Columns2,
} from "lucide-react";
import { toast } from "sonner";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
import { CardSchema, project, styles } from "@/lib/project-model";
import {
  toolCatalog,
  buildTaskRequest,
  type ToolId,
} from "@/lib/creation-tools";
import { expandRecipe, phraseFindings } from "@/lib/writing-preferences";
import {
  PromptLibrary,
  RequestPreview,
  WritingContext,
  WritingRules,
  type RecipeProps,
} from "./writing-workbench";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { countWords } from "@/lib/workspace";
import {
  Choice,
  ReferenceChoice,
  Field,
  useTask,
  type CreationProps,
} from "./creation-common";
export type TextSelection = { start: number; end: number; text: string };
export function WriterAssistant(
  props: CreationProps & {
    recipes: RecipeProps["recipes"];
    updateRecipes: RecipeProps["updateRecipes"];
    selection: TextSelection | null;
    append: (text: string) => void;
    replace: (
      text: string,
      source: string,
      selection: TextSelection | null,
    ) => boolean;
  },
) {
  const { novel, chapter, selection } = props;
  const [tab, setTab] = useState("assistant");
  const [tool, setTool] = useState<ToolId>("continue");
  const [prompt, setPrompt] = useState("");
  const [applied, setApplied] = useState(false);
  const [replacing, setReplacing] = useState(false);
  const [comparing, setComparing] = useState(false);
  const [candidateCount, setCandidateCount] = useState(1);
  const [captured, setCaptured] = useState<TextSelection | null>(null);
  const task = useTask(props);
  const card = CardSchema.parse(chapter.card || {});
  const options = {
    preferences: project(novel).contextPreferences,
    candidates: candidateCount,
  };
  let input = "",
    templateError = "";
  try {
    input =
      `目标约 ${card.words} 字；` +
      expandRecipe(prompt, {
        书名: novel.title,
        章节名: chapter.title,
        目标字数: String(card.words),
        平台: project(novel).platform,
      });
  } catch (e) {
    templateError = (e as Error).message;
  }
  const requests = Array.from({ length: candidateCount }, (_, i) =>
    buildTaskRequest(
      novel,
      chapter,
      tool,
      input,
      "",
      selection?.text || "",
      props.styleProfiles.find((s) => s.id === project(novel).activeStyleId),
      options,
      i,
    ),
  );
  const violations = task.result
    ? phraseFindings(task.result.text, project(novel).writingRules.avoid)
    : [];
  const available = toolCatalog.filter((t) =>
    ["正文生产", "文字打磨", "情节强化"].includes(t.group),
  );
  function cardPatch(patch: Partial<typeof card>) {
    props.update({
      chapters: novel.chapters.map((c) =>
        c.id === chapter.id ? { ...c, card: { ...card, ...patch } } : c,
      ),
    });
  }
  function generate() {
    if (templateError) {
      toast.error(templateError);
      return;
    }
    setCaptured(selection);
    setApplied(false);
    task.run(tool, input, "", selection?.text || "", options);
  }
  return (
    <aside className="ai-panel writer-assistant">
      <div className="ai-heading">
        <span>
          <Sparkles size={18} />
          创作助手
        </span>
        <button
          className="icon-button"
          title="模型连接设置"
          aria-label="模型连接设置"
          onClick={props.openSettings}
        >
          <Settings2 size={16} />
        </button>
      </div>
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="assistant-tabs">
          <TabsTrigger value="assistant">写作</TabsTrigger>
          <TabsTrigger value="card">写作卡</TabsTrigger>
          <TabsTrigger value="context">上下文</TabsTrigger>
          <TabsTrigger value="rules">规范</TabsTrigger>
        </TabsList>
      </Tabs>
      <div className="ai-body">
        {tab === "assistant" ? (
          <>
            <div className="ai-intro">
              <div className="sparkle-mark">
                <Sparkles size={24} />
              </div>
              <h2>让灵感，接着往下写。</h2>
              <p>
                {chapter.title} · {project(novel).mode}
              </p>
            </div>
            <div className="ai-commands compact-commands">
              {[
                {
                  id: "chapter",
                  icon: WandSparkles,
                  title: "生成整章",
                  note: "从章纲出发，完成本章初稿",
                },
                {
                  id: "continue",
                  icon: Lightbulb,
                  title: "续写正文",
                  note: "沿着当前情节，自然向前",
                },
                {
                  id: "humanize",
                  icon: ScanText,
                  title: "去 AI 味",
                  note: "减少套话，保留人物声音",
                },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => {
                    setTool(t.id as ToolId);
                    task.clear();
                    setApplied(false);
                  }}
                >
                  <span className="command-icon">
                    <t.icon size={18} />
                  </span>
                  <span>
                    <strong>{t.title}</strong>
                    <small>{t.note}</small>
                  </span>
                  <ChevronRight size={14} />
                </button>
              ))}
            </div>
            <div className="writer-controls">
              <PromptLibrary
                recipes={props.recipes}
                updateRecipes={props.updateRecipes}
                applyRecipe={(r) => {
                  const target = available.find((t) => t.id === r.tool);
                  if (!target) {
                    toast.error("该模板的写作工具不存在");
                    return;
                  }
                  setTool(target.id);
                  setPrompt(r.prompt);
                  task.clear();
                  setApplied(false);
                }}
              />
              <ReferenceChoice
                label="参考书风格"
                value={project(novel).activeStyleId}
                options={props.styleProfiles.map((s) => ({
                  id: s.id,
                  label: s.name + " · " + s.sourceTitle,
                }))}
                onChange={(activeStyleId) =>
                  props.updateProject({ activeStyleId })
                }
              />
              <Choice
                label="写作工具"
                value={toolCatalog.find((t) => t.id === tool)!.label}
                options={available.map((t) => t.label)}
                onChange={(label) => {
                  setTool(available.find((t) => t.label === label)!.id);
                  task.clear();
                  setApplied(false);
                }}
              />
              <Choice
                label="本章文风"
                value={card.style}
                options={styles}
                onChange={(style) => cardPatch({ style })}
              />
              <label className="standalone-label">
                目标字数
                <input
                  type="number"
                  min={100}
                  max={10000}
                  step={100}
                  value={card.words}
                  onChange={(e) => {
                    const n = +e.target.value;
                    if (n >= 100 && n <= 10000) cardPatch({ words: n });
                  }}
                />
              </label>
              <Choice
                label="候选方案"
                value={`${candidateCount} 个方案`}
                options={["1 个方案", "2 个方案", "3 个方案"]}
                onChange={(v) => setCandidateCount(Number(v[0]))}
              />
              {candidateCount > 1 && (
                <small className="context-budget">
                  将依次调用模型 {candidateCount} 次，费用按服务商实际用量计算
                </small>
              )}
              {selection?.text && (
                <div className="selection-badge">
                  已选中 {countWords(selection.text)} 字
                </div>
              )}
            </div>
            {task.busy && (
              <div className="generating" role="status">
                <Loader2 className="animate-spin" size={16} />
                正在生成方案 {task.progress}，请稍候……
              </div>
            )}
            {task.error && (
              <p role="alert" className="generation-error">
                {task.error}
              </p>
            )}
            {task.result && (
              <div className="ai-result">
                <div className="result-title">
                  <Sparkles size={14} />
                  <strong>生成结果 · {countWords(task.result.text)} 字</strong>
                </div>
                {task.candidates.length > 1 && (
                  <div
                    className="candidate-switch"
                    role="group"
                    aria-label="候选结果"
                  >
                    {task.candidates.map((item, i) => (
                      <button
                        key={i}
                        aria-pressed={item === task.result}
                        disabled={applied}
                        onClick={() => task.choose(i)}
                      >
                        方案 {i + 1}
                      </button>
                    ))}
                  </div>
                )}
                <p>{task.result.text}</p>
                {violations.length > 0 && (
                  <div className="generation-error">
                    用语提醒：
                    {violations
                      .map((f) => `“${f.phrase}” ${f.count} 处`)
                      .join("、")}
                  </div>
                )}
                <div className="task-actions">
                  <button
                    className="button secondary"
                    onClick={() => setComparing(true)}
                  >
                    <Columns2 size={14} />
                    原文对照
                  </button>
                  <button
                    className="button primary"
                    disabled={applied || task.busy}
                    onClick={() => {
                      props.append(task.result!.text);
                      setApplied(true);
                      toast.success("已追加，旧版本已保留");
                    }}
                  >
                    {applied ? <Check size={14} /> : <Plus size={14} />}{" "}
                    {applied ? "已采纳" : "追加到正文"}
                  </button>
                  <button
                    className="button secondary"
                    disabled={applied || task.busy}
                    onClick={() => setReplacing(true)}
                  >
                    <Replace size={14} />
                    {captured?.text ? "替换选中文本" : "替换整章"}
                  </button>
                  <button
                    title="复制生成结果"
                    aria-label="复制生成结果"
                    className="icon-button"
                    onClick={() =>
                      navigator.clipboard
                        .writeText(task.result!.text)
                        .then(() => toast.success("已复制"))
                        .catch(() => toast.error("复制失败"))
                    }
                  >
                    <Copy size={14} />
                  </button>
                </div>
              </div>
            )}
          </>
        ) : tab === "card" ? (
          <div className="writer-card">
            <h3>{chapter.title}</h3>
            <Field
              label="章节细纲"
              value={chapter.outline}
              onChange={(outline) =>
                props.update({
                  chapters: novel.chapters.map((c) =>
                    c.id === chapter.id ? { ...c, outline } : c,
                  ),
                })
              }
              rows={5}
            />
            {[
              ["goal", "本章目标"],
              ["cast", "出场人物"],
              ["scene", "场景"],
              ["emotion", "情绪转折"],
              ["foreshadow", "伏笔与钩子"],
              ["forbidden", "禁忌设定"],
            ].map(([key, label]) => (
              <Field
                key={key}
                label={label}
                rows={2}
                value={String(card[key as keyof typeof card])}
                onChange={(value) => cardPatch({ [key]: value })}
              />
            ))}
          </div>
        ) : tab === "context" ? (
          <WritingContext
            {...props}
            tool={tool}
            selection={selection?.text || ""}
          />
        ) : (
          <WritingRules {...props} />
        )}
      </div>
      <div className="ai-compose">
        {!templateError && (
          <RequestPreview requests={requests} model={props.connection.model} />
        )}
        {templateError && (
          <p role="alert" className="generation-error">
            {templateError}
          </p>
        )}
        <button className="connection-status" onClick={props.openSettings}>
          <Settings2 size={13} />
          {props.connection.model
            ? "写作模型 · " + props.connection.model
            : "模型未配置"}
        </button>
        <div className="prompt-box">
          <textarea
            aria-label="对 AI 的要求"
            placeholder="补充本次生成要求……"
            value={prompt}
            maxLength={2000}
            onChange={(e) => setPrompt(e.target.value)}
          />
          <div>
            <span>{toolCatalog.find((t) => t.id === tool)?.label}</span>
            {task.busy ? (
              <button
                title="停止生成"
                aria-label="停止生成"
                onClick={task.stop}
              >
                <Square size={13} />
              </button>
            ) : (
              <button
                title="发送给 AI"
                aria-label="发送给 AI"
                onClick={generate}
              >
                <ArrowUp size={17} />
              </button>
            )}
          </div>
        </div>
        <p className="ai-footnote">生成记录自动保留，采用前可审阅</p>
      </div>
      <Dialog open={comparing} onOpenChange={setComparing}>
        <DialogContent className="workbench-dialog comparison-dialog">
          <DialogHeader>
            <DialogTitle>原文与候选方案</DialogTitle>
            <DialogDescription>
              {chapter.title} · {captured?.text ? "选中段落" : "整章"} ·
              生成时的原文快照
            </DialogDescription>
          </DialogHeader>
          <div
            className="candidate-switch"
            role="group"
            aria-label="对照候选结果"
          >
            {task.candidates.map((item, i) => (
              <button
                key={i}
                disabled={applied}
                aria-pressed={item === task.result}
                onClick={() => task.choose(i)}
              >
                方案 {i + 1} · {countWords(item.text)} 字
              </button>
            ))}
          </div>
          <div className="comparison-columns">
            <section>
              <h3>
                原文 · {countWords(captured?.text || task.result?.source || "")}{" "}
                字
              </h3>
              <p>{captured?.text || task.result?.source || "（空白章节）"}</p>
            </section>
            <section>
              <h3>候选正文</h3>
              <p>{task.result?.text}</p>
            </section>
          </div>
          <div className="task-actions">
            <button
              className="button primary"
              disabled={applied || task.busy || !task.result}
              onClick={() => {
                setComparing(false);
                setReplacing(true);
              }}
            >
              <Replace size={14} />
              {captured?.text ? "替换选中文本" : "替换整章"}
            </button>
          </div>
        </DialogContent>
      </Dialog>
      <AlertDialog open={replacing} onOpenChange={setReplacing}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {captured?.text ? "替换选中的文本？" : "用生成结果替换整章？"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              替换前会自动保存章节版本。若正文已变化，将阻止替换以免覆盖新内容。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (
                  task.result &&
                  props.replace(task.result.text, task.result.source, captured)
                ) {
                  setApplied(true);
                  toast.success("替换完成，可在版本记录中恢复");
                }
                setReplacing(false);
              }}
            >
              确认替换
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </aside>
  );
}
