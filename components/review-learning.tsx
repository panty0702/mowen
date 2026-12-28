"use client";
import { useRef, useState } from "react";
import { z } from "zod";
import {
  Upload,
  ArrowRight,
  Search,
  Plus,
  Trash2,
  Download,
  RotateCcw,
  Check,
  AlertCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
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
import { project, type Project } from "@/lib/project-model";
import {
  localChecks,
  ReviewSchema,
  materialSeeds,
  snapshot,
  type ToolId,
} from "@/lib/creation-tools";
import {
  PageTitle,
  TaskPanel,
  Field,
  Choice,
  type CreationProps,
} from "./creation-common";
import { saveDownload } from "./workspace-views";
export function ReviewRoom(props: CreationProps) {
  const [kind, setKind] = useState("章节质量审核");
  const [request, setRequest] = useState("");
  const checks = localChecks(props.novel, props.chapter);
  const tools: Record<string, ToolId> = {
    章节质量审核: "review",
    大纲结构审核: "outline-review",
    投稿前预审: "submission",
  };
  return (
    <section className="collection-page">
      <PageTitle eyebrow="EDITORIAL ROOM" title="AI 编辑室" />
      <div className="context-strip">
        <strong>{props.chapter.title}</strong>
        <span>{project(props.novel).platform}</span>
      </div>
      <div className="local-audit">
        <div className="subsection-heading">
          <h2>基础检查</h2>
          <span>本地规则 · 无模型评分</span>
        </div>
        {checks.length ? (
          checks.map((c, i) => (
            <div key={i} className="audit-line">
              <AlertCircle size={15} />
              <span className="severity">{c.severity}</span>
              <span>{c.message}</span>
            </div>
          ))
        ) : (
          <div className="audit-line">
            <Check size={15} />
            未发现基础规则问题；不代表内容审核通过。
          </div>
        )}
      </div>
      <div className="project-fields">
        <Choice
          label="审核范围"
          value={kind}
          options={Object.keys(tools)}
          onChange={setKind}
        />
      </div>
      <Field
        label="重点审核要求"
        value={request}
        onChange={setRequest}
        maxLength={2000}
        placeholder="例如：主角动机是否成立，结尾是否有追读点"
      />
      <TaskPanel
        {...props}
        tool={tools[kind]}
        input={request}
        render={
          tools[kind] === "review"
            ? (value) => {
                const review = value as z.infer<typeof ReviewSchema>;
                const labels = {
                  logic: "逻辑",
                  rhythm: "节奏",
                  character: "人设",
                  language: "语言",
                  appeal: "吸引力",
                };
                return (
                  <div>
                    <div className="score-band">
                      {Object.entries(review.scores).map(([key, score]) => (
                        <div key={key}>
                          <strong>
                            {score}
                            <small>/100</small>
                          </strong>
                          <span>{labels[key as keyof typeof labels]}</span>
                        </div>
                      ))}
                    </div>
                    <p className="review-summary">{review.summary}</p>
                    <p className="form-hint">
                      AI 编辑意见，不代表平台通过率、签约概率或 AI 生成概率。
                    </p>
                    {review.issues.map((issue, i) => (
                      <article className="review-issue" key={i}>
                        <div className="inline-heading">
                          <span
                            className={"severity severity-" + issue.severity}
                          >
                            {issue.severity}
                          </span>
                          <strong>{issue.category}</strong>
                          <small>
                            {issue.quote
                              ? props.chapter.content.includes(issue.quote)
                                ? "原句已定位"
                                : "原句未匹配，请核对"
                              : "无原句定位"}
                          </small>
                        </div>
                        {issue.quote && <blockquote>{issue.quote}</blockquote>}
                        <h3>{issue.problem}</h3>
                        <p>{issue.suggestion}</p>
                        <button
                          className="text-link"
                          onClick={() => props.openChapter(props.chapter.id)}
                        >
                          返回正文修改
                          <ArrowRight size={14} />
                        </button>
                      </article>
                    ))}
                  </div>
                );
              }
            : undefined
        }
      />
    </section>
  );
}
export function StudyRoom(props: CreationProps) {
  const p = project(props.novel);
  const [mode, setMode] = useState("结构拆书");
  const [notes, setNotes] = useState("");
  const file = useRef<HTMLInputElement>(null);
  async function upload(f?: File) {
    if (!f) return;
    try {
      if (f.size > 160000) throw new Error();
      const text = await f.text();
      if (text.length > 40000) throw new Error();
      props.updateProject({ study: { ...p.study, title: f.name, text } });
      toast.success("样章已载入");
    } catch {
      toast.error("请选择不超过 40000 字符的 UTF-8 文本文件");
    } finally {
      if (file.current) file.current.value = "";
    }
  }
  return (
    <section className="collection-page">
      <PageTitle eyebrow="READ & LEARN" title="拆书与文风学习">
        <button
          className="button secondary"
          onClick={() => file.current?.click()}
        >
          <Upload size={15} />
          上传样章
        </button>
        <input
          ref={file}
          hidden
          type="file"
          accept=".txt,.md"
          onChange={(e) => upload(e.target.files?.[0])}
        />
      </PageTitle>
      <div className="project-fields">
        <label className="standalone-label">
          样章名称
          <input
            value={p.study.title}
            onChange={(e) =>
              props.updateProject({
                study: { ...p.study, title: e.target.value },
              })
            }
          />
        </label>
        <label className="standalone-label">
          作者与来源
          <input
            value={p.study.source}
            onChange={(e) =>
              props.updateProject({
                study: { ...p.study, source: e.target.value },
              })
            }
          />
        </label>
      </div>
      <Field
        label="样章原文"
        rows={10}
        maxLength={40000}
        value={p.study.text}
        onChange={(text) =>
          props.updateProject({ study: { ...p.study, text } })
        }
      />
      <p className="form-hint">
        请使用本人作品、获授权文本或可合法引用的片段。结构练习不复制原句和人物设定。
      </p>
      <div className="project-fields">
        <Choice
          label="学习方式"
          value={mode}
          options={["结构拆书", "提炼本人文风"]}
          onChange={setMode}
        />
      </div>
      <Field
        label="分析重点"
        rows={2}
        maxLength={1500}
        value={notes}
        onChange={setNotes}
      />
      {p.study.text.trim() ? (
        <TaskPanel
          {...props}
          tool={mode === "结构拆书" ? "study" : "style"}
          input={notes + "\n只分析 sourceText 中的样章。"}
          source={p.study.text}
          onApply={(_, text) => {
            if (mode === "提炼本人文风") props.updateProject({ voice: text });
            else
              props.updateProject({
                materials: [
                  {
                    id: crypto.randomUUID(),
                    title: p.study.title + " · 结构笔记",
                    category: "拆书笔记",
                    content: text,
                    source: p.study.source,
                  },
                  ...p.materials,
                ],
              });
          }}
          applyLabel={
            mode === "提炼本人文风"
              ? "保存为本人文风档案"
              : "保存拆书笔记到素材库"
          }
        />
      ) : (
        <div className="empty-state compact">
          <p>先添加样章，再开始分析</p>
        </div>
      )}
    </section>
  );
}
export function Materials(
  props: CreationProps & { insert: (text: string) => void },
) {
  const p = project(props.novel);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("全部");
  const [editing, setEditing] = useState<Project["materials"][number] | null>(
    null,
  );
  const all = [...p.materials, ...materialSeeds];
  const filtered = all.filter(
    (m) =>
      (category === "全部" || m.category === category) &&
      `${m.title} ${m.category} ${m.content} ${m.source}`.includes(query),
  );
  return (
    <section className="collection-page">
      <PageTitle eyebrow="RESOURCE LIBRARY" title="素材与资料库">
        <button
          className="button primary"
          onClick={() =>
            setEditing({
              id: crypto.randomUUID(),
              title: "",
              category: "个人素材",
              content: "",
              source: "",
            })
          }
        >
          <Plus size={15} />
          新建素材
        </button>
      </PageTitle>
      <div className="library-filters">
        <label className="search-field">
          <Search size={16} />
          <input
            aria-label="搜索素材"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索标题与内容"
          />
        </label>
        <Choice
          label="素材分类"
          value={category}
          options={["全部", ...new Set(all.map((m) => m.category))]}
          onChange={setCategory}
        />
      </div>
      <div className="material-grid">
        {filtered.map((m) => (
          <article className="material-item" key={m.id}>
            <div className="inline-heading">
              <span className="genre-tag">{m.category}</span>
              {p.materials.some((x) => x.id === m.id) && (
                <button
                  className="icon-button"
                  title="删除素材"
                  aria-label={"删除素材 " + m.title}
                  onClick={() => {
                    props.updateProject({
                      materials: p.materials.filter((x) => x.id !== m.id),
                    });
                    toast("素材已移除", {
                      action: {
                        label: "撤销",
                        onClick: () =>
                          props.updateProject((current) => ({
                            materials: current.materials.some(
                              (x) => x.id === m.id,
                            )
                              ? current.materials
                              : [...current.materials, m],
                          })),
                      },
                    });
                  }}
                >
                  <Trash2 size={14} />
                </button>
              )}
            </div>
            <h2>{m.title}</h2>
            <p>{m.content}</p>
            <small>{m.source || "个人整理，来源待补充"}</small>
            <div className="task-actions">
              <button
                className="button secondary"
                onClick={() => props.insert(m.content)}
              >
                <Plus size={14} />
                插入当前章节
              </button>
              {p.materials.some((x) => x.id === m.id) && (
                <button
                  className="text-link"
                  onClick={() => setEditing({ ...m })}
                >
                  编辑
                </button>
              )}
            </div>
          </article>
        ))}
      </div>
      {!filtered.length && (
        <div className="empty-state compact">没有符合条件的素材</div>
      )}
      <Dialog open={!!editing} onOpenChange={(v) => !v && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>素材条目</DialogTitle>
            <DialogDescription>个人资料与写作模板</DialogDescription>
          </DialogHeader>
          {editing && (
            <form
              className="form-stack"
              onSubmit={(e) => {
                e.preventDefault();
                if (!editing.title.trim() || !editing.content.trim()) return;
                props.updateProject({
                  materials: p.materials.some((m) => m.id === editing.id)
                    ? p.materials.map((m) =>
                        m.id === editing.id ? editing : m,
                      )
                    : [editing, ...p.materials],
                });
                setEditing(null);
              }}
            >
              <label>
                素材标题
                <input
                  required
                  value={editing.title}
                  onChange={(e) =>
                    setEditing({ ...editing, title: e.target.value })
                  }
                />
              </label>
              <label>
                素材分类
                <input
                  required
                  value={editing.category}
                  onChange={(e) =>
                    setEditing({ ...editing, category: e.target.value })
                  }
                />
              </label>
              <Field
                label="素材正文"
                value={editing.content}
                rows={6}
                onChange={(content) => setEditing({ ...editing, content })}
              />
              <label>
                来源或参考链接
                <input
                  value={editing.source}
                  onChange={(e) =>
                    setEditing({ ...editing, source: e.target.value })
                  }
                />
              </label>
              <button type="submit" className="button primary">
                保存素材
              </button>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
export function History(props: CreationProps) {
  const p = project(props.novel);
  const [tab, setTab] = useState("versions");
  const [restore, setRestore] = useState<Project["versions"][number] | null>(
    null,
  );
  const [selected, setSelected] = useState<
    Project["generations"][number] | null
  >(null);
  return (
    <section className="collection-page">
      <PageTitle eyebrow="VERSION HISTORY" title="版本与生成记录" />
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="page-tabs">
          <TabsTrigger value="versions">版本快照</TabsTrigger>
          <TabsTrigger value="generations">AI 生成记录</TabsTrigger>
        </TabsList>
      </Tabs>
      {tab === "versions" ? (
        <>
          <div className="task-actions">
            <button
              className="button secondary"
              onClick={() => {
                props.updateProject({
                  versions: [
                    snapshot(props.novel, props.chapter, "手动章节版本"),
                    ...p.versions,
                  ],
                });
                toast.success("版本已保存");
              }}
            >
              <Plus size={14} />
              保存当前章节版本
            </button>
          </div>
          {p.versions.map((v) => (
            <article className="history-row" key={v.id}>
              <div>
                <strong>{v.title}</strong>
                <small>
                  {v.kind === "outline"
                    ? "全书大纲"
                    : props.novel.chapters.find((c) => c.id === v.targetId)
                        ?.title || "已删除章节"}{" "}
                  · {new Date(v.createdAt).toLocaleString()}
                </small>
                <details>
                  <summary>查看版本内容</summary>
                  <pre>{v.text || "（空白内容）"}</pre>
                </details>
              </div>
              <button
                className="button secondary"
                onClick={() => setRestore(v)}
              >
                <RotateCcw size={14} />
                恢复
              </button>
              <button
                className="icon-button"
                title="导出版本"
                aria-label={"导出版本 " + v.title}
                onClick={() =>
                  saveDownload(
                    v.text,
                    v.title + ".txt",
                    "text/plain;charset=utf-8",
                  )
                }
              >
                <Download size={15} />
              </button>
            </article>
          ))}
        </>
      ) : (
        <>
          {p.generations.map((g) => (
            <button
              className="generation-row"
              key={g.id}
              onClick={() => setSelected(g)}
            >
              <div>
                <strong>{g.label}</strong>
                <small>
                  {new Date(g.createdAt).toLocaleString()} · {g.model}
                </small>
              </div>
              <ArrowRight size={16} />
            </button>
          ))}
        </>
      )}
      {!(tab === "versions" ? p.versions.length : p.generations.length) && (
        <div className="empty-state compact">
          <p>暂无记录</p>
        </div>
      )}
      <Dialog open={!!selected} onOpenChange={(v) => !v && setSelected(null)}>
        <DialogContent className="wide-dialog">
          <DialogHeader>
            <DialogTitle>{selected?.label}</DialogTitle>
            <DialogDescription>
              {selected?.model} ·{" "}
              {selected && new Date(selected.createdAt).toLocaleString()}
            </DialogDescription>
          </DialogHeader>
          <div className="prose-result">{selected?.output}</div>
          <button
            className="button secondary"
            onClick={() =>
              selected &&
              saveDownload(
                selected.output,
                selected.label + ".txt",
                "text/plain;charset=utf-8",
              )
            }
          >
            <Download size={14} />
            导出结果
          </button>
        </DialogContent>
      </Dialog>
      <AlertDialog
        open={!!restore}
        onOpenChange={(v) => !v && setRestore(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>恢复这个版本？</AlertDialogTitle>
            <AlertDialogDescription>
              恢复前会保存当前内容为新快照，便于再次撤回。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (!restore) return;
                if (restore.kind === "outline") {
                  props.update({
                    outline: restore.text,
                    project: {
                      ...p,
                      versions: [
                        snapshot(props.novel, undefined, "恢复前的大纲"),
                        ...p.versions,
                      ],
                    },
                  });
                } else {
                  const c = props.novel.chapters.find(
                    (c) => c.id === restore.targetId,
                  );
                  if (!c) {
                    toast.error("目标章节已删除，可导出版本后重新导入正文");
                    setRestore(null);
                    return;
                  }
                  props.update({
                    chapters: props.novel.chapters.map((x) =>
                      x.id === c.id
                        ? {
                            ...x,
                            content: restore.text,
                            outline: restore.outline,
                          }
                        : x,
                    ),
                    project: {
                      ...p,
                      versions: [
                        snapshot(props.novel, c, "恢复前的章节"),
                        ...p.versions,
                      ],
                    },
                  });
                }
                setRestore(null);
                toast.success("版本已恢复");
              }}
            >
              恢复版本
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
