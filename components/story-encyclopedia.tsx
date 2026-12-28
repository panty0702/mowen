"use client";
import { online } from "@/lib/edition";
import { useState } from "react";
import { SettingsAssistant } from "./setting-assistant";
import { Plus, Trash2, Pencil, Check } from "lucide-react";
import { toast } from "sonner";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { project, type Project } from "@/lib/project-model";
import { fingerprint } from "@/lib/creation-tools";
import {
  Field,
  ReferenceChoice,
  PageTitle,
  TaskPanel,
  type CreationProps,
} from "./creation-common";
type Fact = Project["facts"][number];
export function Encyclopedia(props: CreationProps) {
  const { novel, chapter, update, updateProject } = props;
  const p = project(novel);
  const [tab, setTab] = useState("world");
  const [editing, setEditing] = useState<Fact | null>(null);
  const [memorySource, setMemorySource] = useState(chapter.content);
  const tabs = [
    ["world", "世界设定"],
    ["generate", "AI 构建设定"],
    ["固定设定", "设定条目"],
    ["能力体系", "能力体系"],
    ["人物关系", "人物关系"],
    ["时间线", "时间线"],
    ["伏笔", "伏笔库"],
    ["memory", "章节记忆"],
  ];
  const cOptions = novel.chapters.map((c, i) => ({
    id: c.id,
    label: `${i + 1}. ${c.title}`,
  }));
  const people = novel.characters.slice(0, 12).map((c, i, all) => ({
    ...c,
    x: 320 + 230 * Math.cos((i * 2 * Math.PI) / all.length),
    y: 180 + 130 * Math.sin((i * 2 * Math.PI) / all.length),
  }));
  function remove(f: Fact) {
    updateProject({ facts: p.facts.filter((x) => x.id !== f.id) });
    toast("条目已移除", {
      action: {
        label: "撤销",
        onClick: () =>
          updateProject((current) => ({
            facts: current.facts.some((x) => x.id === f.id)
              ? current.facts
              : [...current.facts, f],
          })),
      },
    });
  }
  return (
    <section className="collection-page">
      <PageTitle eyebrow="STORY BIBLE" title="小说百科" />
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="page-tabs wrap-tabs">
          {tabs
            .filter(([id]) => !online || !["generate", "memory"].includes(id))
            .map(([id, label]) => (
              <TabsTrigger key={id} value={id}>
                {label}
              </TabsTrigger>
            ))}
        </TabsList>
      </Tabs>
      {tab === "generate" ? (
        <SettingsAssistant {...props} focus="world" />
      ) : tab === "world" ? (
        <div className="form-stack">
          <Field
            label="一句话故事"
            value={novel.synopsis}
            onChange={(synopsis) => update({ synopsis })}
          />
          <Field
            label="世界设定"
            rows={14}
            value={novel.world}
            onChange={(world) => update({ world })}
          />
        </div>
      ) : tab === "memory" ? (
        <>
          <div className="context-strip">
            <span>当前章节：{chapter.title}</span>
            <span>引用已保存且正文未变化的摘要</span>
          </div>
          <button
            className="text-link"
            onClick={() => setMemorySource(chapter.content)}
          >
            以当前正文为记忆来源
          </button>
          <TaskPanel
            key={fingerprint(memorySource)}
            {...props}
            tool="summary"
            source={memorySource}
            input="仅根据 sourceText 提取记忆。"
            applyLabel="保存本章记忆"
            onApply={(_, text) => {
              if (chapter.content !== memorySource)
                throw new Error("正文已变动，请重新提取记忆");
              update({
                chapters: novel.chapters.map((c) =>
                  c.id === chapter.id
                    ? {
                        ...c,
                        summary: text,
                        summarySource: fingerprint(c.content),
                      }
                    : c,
                ),
              });
            }}
          />
          <div className="subsection-heading">
            <h2>全书章节记忆</h2>
            <span>{novel.chapters.filter((c) => c.summary).length} 条</span>
          </div>
          {novel.chapters.map(
            (c) =>
              c.summary && (
                <div className="memory-row" key={c.id}>
                  <div className="inline-heading">
                    <strong>{c.title}</strong>
                    <span
                      className={
                        c.summarySource === fingerprint(c.content)
                          ? "genre-tag"
                          : "warning-tag"
                      }
                    >
                      {c.summarySource === fingerprint(c.content)
                        ? "有效"
                        : "正文已修改，暂不引用"}
                    </span>
                  </div>
                  <Field
                    label={c.title + "记忆"}
                    value={c.summary}
                    rows={4}
                    onChange={(summary) =>
                      update({
                        chapters: novel.chapters.map((x) =>
                          x.id === c.id
                            ? {
                                ...x,
                                summary,
                                summarySource: fingerprint(x.content),
                              }
                            : x,
                        ),
                      })
                    }
                  />
                </div>
              ),
          )}
          <p className="muted-text">
            生成时引用最多 8
            条相关的前文章节记忆。摘要仍需作者核对，不保证全书一致性。
          </p>
        </>
      ) : (
        <>
          <div className="collection-tools">
            <span>{p.facts.filter((f) => f.type === tab).length} 条记录</span>
            <button
              className="button primary"
              onClick={() =>
                setEditing({
                  id: crypto.randomUUID(),
                  type: tab as Fact["type"],
                  title: "",
                  content: "",
                  chapterId: "",
                  targetChapterId: "",
                  fromId: "",
                  toId: "",
                  status: "待回收",
                })
              }
            >
              <Plus size={15} />
              新增{tabs.find((t) => t[0] === tab)?.[1]}
            </button>
          </div>
          {tab === "人物关系" && people.length > 0 && (
            <div className="relationship-graph">
              <svg viewBox="0 0 640 370" role="img" aria-label="人物关系图">
                {p.facts
                  .filter((f) => f.type === "人物关系")
                  .map((f) => {
                    const a = people.find((c) => c.id === f.fromId),
                      b = people.find((c) => c.id === f.toId);
                    return a && b ? (
                      <g key={f.id}>
                        <line
                          x1={a.x}
                          y1={a.y}
                          x2={b.x}
                          y2={b.y}
                          stroke="#bacfc8"
                          strokeWidth="1.5"
                        />
                        <text
                          x={(a.x + b.x) / 2}
                          y={(a.y + b.y) / 2 - 8}
                          textAnchor="middle"
                          fill="#75857f"
                          fontSize="11"
                        >
                          {f.title.slice(0, 8)}
                        </text>
                      </g>
                    ) : null;
                  })}
                {people.map((c) => (
                  <g key={c.id}>
                    <rect
                      x={c.x - 49}
                      y={c.y - 20}
                      width="98"
                      height="40"
                      rx="6"
                      fill="#edf5f2"
                      stroke="#c5d8d1"
                    />
                    <text
                      x={c.x}
                      y={c.y + 5}
                      textAnchor="middle"
                      fontSize="14"
                      fill="#366353"
                    >
                      {c.name.slice(0, 6)}
                    </text>
                  </g>
                ))}
              </svg>
            </div>
          )}
          <div className="fact-list">
            {p.facts
              .filter((f) => f.type === tab)
              .map((f) => (
                <article key={f.id} className="fact-row">
                  <div className="fact-marker">
                    {f.type === "伏笔" && f.status === "已回收" ? (
                      <Check size={17} />
                    ) : (
                      <span />
                    )}
                  </div>
                  <div className="fact-copy">
                    <div className="inline-heading">
                      <h3>{f.title}</h3>
                      {f.type === "伏笔" && (
                        <button
                          className="genre-tag"
                          onClick={() =>
                            updateProject({
                              facts: p.facts.map((x) =>
                                x.id === f.id
                                  ? {
                                      ...x,
                                      status:
                                        x.status === "待回收"
                                          ? "已回收"
                                          : "待回收",
                                    }
                                  : x,
                              ),
                            })
                          }
                        >
                          {f.status}
                        </button>
                      )}
                    </div>
                    <p>{f.content}</p>
                    <small>
                      {f.type === "人物关系"
                        ? `${novel.characters.find((c) => c.id === f.fromId)?.name || "未指定"} → ${novel.characters.find((c) => c.id === f.toId)?.name || "未指定"}`
                        : novel.chapters.find((c) => c.id === f.chapterId)
                            ?.title || "全书设定"}
                      {f.targetChapterId &&
                        " · 计划回收：" +
                          (novel.chapters.find(
                            (c) => c.id === f.targetChapterId,
                          )?.title || "章节已删除")}
                    </small>
                  </div>
                  <button
                    title="编辑条目"
                    className="icon-button"
                    aria-label={"编辑 " + f.title}
                    onClick={() => setEditing({ ...f })}
                  >
                    <Pencil size={15} />
                  </button>
                  <button
                    title="删除条目"
                    className="icon-button"
                    aria-label={"删除 " + f.title}
                    onClick={() => remove(f)}
                  >
                    <Trash2 size={15} />
                  </button>
                </article>
              ))}
          </div>
          {!p.facts.some((f) => f.type === tab) && (
            <div className="empty-state compact">
              <p>暂无记录</p>
            </div>
          )}
        </>
      )}
      <Dialog open={!!editing} onOpenChange={(v) => !v && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing?.type}</DialogTitle>
            <DialogDescription>{novel.title}</DialogDescription>
          </DialogHeader>
          {editing && (
            <form
              className="form-stack"
              onSubmit={(e) => {
                e.preventDefault();
                if (!editing.title.trim()) return;
                if (
                  editing.type === "人物关系" &&
                  (!editing.fromId ||
                    !editing.toId ||
                    editing.fromId === editing.toId)
                ) {
                  toast.error("请选择两个不同的人物");
                  return;
                }
                updateProject({
                  facts: p.facts.some((f) => f.id === editing.id)
                    ? p.facts.map((f) => (f.id === editing.id ? editing : f))
                    : [...p.facts, editing],
                });
                setEditing(null);
              }}
            >
              <label>
                条目名称
                <input
                  required
                  aria-label="条目名称"
                  maxLength={100}
                  value={editing.title}
                  onChange={(e) =>
                    setEditing({ ...editing, title: e.target.value })
                  }
                />
              </label>
              <Field
                label="条目内容"
                value={editing.content}
                onChange={(content) => setEditing({ ...editing, content })}
                rows={4}
              />
              {editing.type === "人物关系" ? (
                <>
                  <ReferenceChoice
                    label="起点人物"
                    value={editing.fromId}
                    options={novel.characters.map((c) => ({
                      id: c.id,
                      label: c.name,
                    }))}
                    onChange={(fromId) => setEditing({ ...editing, fromId })}
                  />
                  <ReferenceChoice
                    label="关联人物"
                    value={editing.toId}
                    options={novel.characters.map((c) => ({
                      id: c.id,
                      label: c.name,
                    }))}
                    onChange={(toId) => setEditing({ ...editing, toId })}
                  />
                </>
              ) : (
                <ReferenceChoice
                  label="关联章节"
                  value={editing.chapterId}
                  options={cOptions}
                  onChange={(chapterId) =>
                    setEditing({ ...editing, chapterId })
                  }
                />
              )}
              {editing.type === "伏笔" && (
                <ReferenceChoice
                  label="计划回收章节"
                  value={editing.targetChapterId}
                  options={cOptions}
                  onChange={(targetChapterId) =>
                    setEditing({ ...editing, targetChapterId })
                  }
                />
              )}
              <button className="button primary" type="submit">
                保存条目
              </button>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
