"use client";
import { online } from "@/lib/edition";
import { useState } from "react";
import { Plus, Trash2, ArrowRight, FileText, BookmarkPlus } from "lucide-react";
import { z } from "zod";
import { toast } from "sonner";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  project,
  CardSchema,
  platforms,
  styles,
  localDay,
} from "@/lib/project-model";
import { IdeaSchema, OutlineSchema, snapshot } from "@/lib/creation-tools";
import { countWords, ChapterSchema } from "@/lib/workspace";
import {
  Choice,
  ReferenceChoice,
  Field,
  PageTitle,
  TaskPanel,
  type CreationProps,
} from "./creation-common";
export function ProjectOverview(props: CreationProps) {
  const { novel, update, updateProject } = props;
  const p = project(novel);
  const words = novel.chapters.reduce((s, c) => s + countWords(c.content), 0);
  return (
    <section className="collection-page">
      <PageTitle eyebrow="PROJECT OVERVIEW" title="作品总览" />
      <div className="stat-band">
        {[
          ["全书字数", words.toLocaleString()],
          ["今日净增", String(p.daily[localDay()] || 0)],
          [
            "已完成章节",
            `${novel.chapters.filter((c) => c.status === "done").length} / ${novel.chapters.length}`,
          ],
          ["篇幅目标", p.targetWords.toLocaleString()],
        ].map(([l, v]) => (
          <div key={l}>
            <span>{l}</span>
            <strong>{v}</strong>
          </div>
        ))}
      </div>
      <div className="project-fields">
        <label className="standalone-label">
          作品名称
          <input
            aria-label="作品名称"
            value={novel.title}
            maxLength={60}
            onChange={(e) => update({ title: e.target.value || "未命名作品" })}
          />
        </label>
        <label className="standalone-label">
          题材
          <input
            aria-label="题材"
            value={novel.genre}
            onChange={(e) => update({ genre: e.target.value })}
          />
        </label>
        <Choice
          label="频道"
          value={p.channel}
          options={["未设定", "男频", "女频", "不限频道"]}
          onChange={(channel) => updateProject({ channel })}
        />
        <Choice
          label="目标平台"
          value={p.platform}
          options={platforms}
          onChange={(platform) => updateProject({ platform })}
        />
        {!online && (
          <Choice
            label="创作模式"
            value={p.mode}
            options={["作者主导", "AI 辅助", "AI 自动起草"]}
            onChange={(mode) => updateProject({ mode })}
          />
        )}
        <Choice
          label="默认文风"
          value={p.style}
          options={styles}
          onChange={(style) => updateProject({ style })}
        />
        <label className="standalone-label">
          目标总字数
          <input
            type="number"
            min={1000}
            max={10000000}
            value={p.targetWords}
            onChange={(e) => {
              const n = Number(e.target.value);
              if (n >= 1000 && n <= 10000000) updateProject({ targetWords: n });
            }}
          />
        </label>
        <div className="last-updated">
          <span>最后更新</span>
          <strong>
            {p.updatedAt
              ? new Date(p.updatedAt).toLocaleString()
              : "暂无新增记录"}
          </strong>
        </div>
      </div>
      <Field
        label="故事简介与卖点"
        rows={4}
        value={novel.synopsis}
        onChange={(synopsis) => update({ synopsis })}
      />
      <div className="subsection-heading">
        <h2>作者文风档案</h2>
      </div>
      <Field
        label="本人文风说明"
        rows={5}
        value={p.voice}
        onChange={(voice) => updateProject({ voice })}
      />
      {!online && (
        <p className="muted-text">“AI 自动起草”仍由你触发生成并审阅后采用。</p>
      )}
    </section>
  );
}
export function Ideas(props: CreationProps) {
  const [keywords, setKeywords] = useState("");
  return (
    <section className="collection-page">
      <PageTitle eyebrow="IDEA LAB" title="灵感与选题" />
      <div className="context-strip">
        <span>{props.novel.genre}</span>
        <span>{project(props.novel).channel}</span>
        <span>{project(props.novel).platform}</span>
      </div>
      <Field
        label="关键词与创作方向"
        value={keywords}
        onChange={setKeywords}
        rows={4}
        maxLength={2000}
        placeholder="题材、人物反差、金手指、情绪价值，或你想探索的一个问题"
      />
      <TaskPanel
        {...props}
        tool="ideas"
        input={keywords}
        render={(v) => (
          <div className="idea-grid">
            {(v as z.infer<typeof IdeaSchema>).ideas.map((idea, i) => (
              <article key={i} className="idea-item">
                <span className="genre-tag">{idea.genre}</span>
                <h2>{idea.title}</h2>
                <dl>
                  {[
                    ["主角", idea.protagonist],
                    ["目标与阻碍", idea.goal + "；" + idea.obstacle],
                    ["爽点", idea.payoff],
                    ["情绪价值", idea.emotion],
                    ["卖点", idea.sellingPoint],
                    ["故事梗概", idea.synopsis],
                  ].map(([key, value]) => (
                    <div key={key}>
                      <dt>{key}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
                <button
                  className="button secondary"
                  onClick={() => {
                    props.updateProject({
                      materials: [
                        {
                          id: crypto.randomUUID(),
                          title: idea.title,
                          category: "选题方案",
                          content: JSON.stringify(idea, null, 2),
                          source: "AI 选题方案",
                        },
                        ...project(props.novel).materials,
                      ],
                    });
                    toast.success("已收藏到素材库");
                  }}
                >
                  <BookmarkPlus size={14} />
                  收藏方案
                </button>
              </article>
            ))}
          </div>
        )}
      />
    </section>
  );
}
export function OutlineStudio(props: CreationProps) {
  const { novel, update, updateProject, chapter, openChapter } = props;
  const p = project(novel);
  const [tab, setTab] = useState("plan");
  const [brief, setBrief] = useState("");
  const [chapters, setChapters] = useState(6);
  function patchChapter(id: string, patch: Partial<typeof chapter>) {
    update({
      chapters: novel.chapters.map((c) =>
        c.id === id ? { ...c, ...patch } : c,
      ),
    });
  }
  return (
    <section className="collection-page settings-page">
      <PageTitle eyebrow="STORY ARCHITECTURE" title="故事大纲" />
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="page-tabs">
          <TabsTrigger value="plan">全书与分卷</TabsTrigger>
          <TabsTrigger value="chapters">章纲与写作卡</TabsTrigger>
          {!online && <TabsTrigger value="generate">AI 大纲工坊</TabsTrigger>}
        </TabsList>
      </Tabs>
      {tab === "plan" ? (
        <>
          <Field
            label="全书大纲"
            rows={10}
            value={novel.outline}
            onChange={(outline) => update({ outline })}
          />
          <button
            className="text-link checkpoint-link"
            onClick={() => {
              updateProject({
                versions: [
                  snapshot(novel, undefined, "手动大纲版本"),
                  ...p.versions,
                ],
              });
              toast.success("已保存大纲版本");
            }}
          >
            <BookmarkPlus size={14} />
            保存大纲版本
          </button>
          <div className="subsection-heading">
            <h2>分卷规划</h2>
            <button
              className="button secondary"
              onClick={() =>
                updateProject({
                  volumes: [
                    ...p.volumes,
                    {
                      id: crypto.randomUUID(),
                      title: `第 ${p.volumes.length + 1} 卷`,
                      goal: "",
                      antagonist: "",
                      payoff: "",
                    },
                  ],
                })
              }
            >
              <Plus size={14} />
              新建分卷
            </button>
          </div>
          <div className="volume-list">
            {p.volumes.map((v) => (
              <div key={v.id} className="volume-editor">
                <div className="inline-heading">
                  <input
                    aria-label="分卷名称"
                    value={v.title}
                    onChange={(e) =>
                      updateProject({
                        volumes: p.volumes.map((x) =>
                          x.id === v.id ? { ...x, title: e.target.value } : x,
                        ),
                      })
                    }
                  />
                  <button
                    title="删除空分卷"
                    aria-label={"删除分卷 " + v.title}
                    className="icon-button"
                    disabled={novel.chapters.some((c) => c.volumeId === v.id)}
                    onClick={() =>
                      updateProject({
                        volumes: p.volumes.filter((x) => x.id !== v.id),
                      })
                    }
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
                <div className="project-fields">
                  {[
                    ["goal", "阶段目标"],
                    ["antagonist", "核心反派与阻碍"],
                    ["payoff", "阶段爽点与兑现"],
                  ].map(([key, label]) => (
                    <Field
                      key={key}
                      label={label}
                      value={v[key as "goal"]}
                      onChange={(value) =>
                        updateProject({
                          volumes: p.volumes.map((x) =>
                            x.id === v.id ? { ...x, [key]: value } : x,
                          ),
                        })
                      }
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </>
      ) : tab === "chapters" ? (
        <div className="outline-list">
          {novel.chapters.map((c, i) => {
            const card = CardSchema.parse(c.card || {});
            return (
              <details
                className="chapter-plan"
                key={c.id}
                open={c.id === chapter.id}
              >
                <summary>
                  <span>{String(i + 1).padStart(2, "0")}</span>
                  <strong>{c.title}</strong>
                  <small>{c.card?.goal ? "已设目标" : "待设目标"}</small>
                </summary>
                <div className="chapter-plan-body">
                  <div className="task-actions">
                    <ReferenceChoice
                      label="所属分卷"
                      value={c.volumeId || ""}
                      options={p.volumes.map((v, i) => ({
                        id: v.id,
                        label: `${i + 1}. ${v.title}`,
                      }))}
                      onChange={(id) =>
                        patchChapter(c.id, {
                          volumeId: id || undefined,
                        })
                      }
                    />
                    <button
                      className="button secondary"
                      onClick={() => openChapter(c.id)}
                    >
                      <FileText size={15} />
                      进入正文
                      <ArrowRight size={14} />
                    </button>
                  </div>
                  <Field
                    label={c.title + "细纲"}
                    value={c.outline}
                    rows={4}
                    onChange={(outline) => patchChapter(c.id, { outline })}
                  />
                  <div className="project-fields">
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
                        value={String(card[key as keyof typeof card])}
                        rows={2}
                        onChange={(value) =>
                          patchChapter(c.id, {
                            card: { ...card, [key]: value },
                          })
                        }
                      />
                    ))}
                  </div>
                  <div className="project-fields">
                    <Choice
                      label="本章文风"
                      value={card.style}
                      options={styles}
                      onChange={(style) =>
                        patchChapter(c.id, { card: { ...card, style } })
                      }
                    />
                    <label className="standalone-label">
                      本章目标字数
                      <input
                        type="number"
                        min={100}
                        max={10000}
                        value={card.words}
                        onChange={(e) => {
                          const n = +e.target.value;
                          if (n >= 100 && n <= 10000)
                            patchChapter(c.id, { card: { ...card, words: n } });
                        }}
                      />
                    </label>
                  </div>
                </div>
              </details>
            );
          })}
        </div>
      ) : (
        <>
          <Field
            label="大纲生成要求"
            rows={4}
            value={brief}
            onChange={setBrief}
            maxLength={1500}
          />
          <label className="standalone-label number-field">
            本次规划章数
            <input
              type="number"
              min={1}
              max={24}
              value={chapters}
              onChange={(e) =>
                setChapters(Math.max(1, Math.min(24, +e.target.value || 1)))
              }
            />
          </label>
          <TaskPanel
            {...props}
            tool="outline"
            input={`规划 ${chapters} 章。${brief}`}
            applyLabel="采用大纲并添加规划章节"
            render={(value) => {
              const o = value as z.infer<typeof OutlineSchema>;
              return (
                <div>
                  <div className="prose-result">{o.outline}</div>
                  {o.volumes.map((v, i) => (
                    <div className="outline-preview" key={i}>
                      <h3>{v.title}</h3>
                      <p>{v.goal}</p>
                      {v.chapters.map((c, j) => (
                        <div key={j}>
                          <strong>{c.title}</strong>
                          <p>{c.outline}</p>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              );
            }}
            onApply={(value) => {
              const o = value as z.infer<typeof OutlineSchema>;
              const volumes = o.volumes.map((v) => ({
                ...v,
                id: crypto.randomUUID(),
              }));
              const added = volumes.flatMap((v) =>
                v.chapters.map((c) =>
                  ChapterSchema.parse({
                    ...c,
                    id: crypto.randomUUID(),
                    volumeId: v.id,
                    content: "",
                    status: "draft",
                  }),
                ),
              );
              const current = project(novel);
              update({
                outline: o.outline,
                chapters: [...novel.chapters, ...added],
                project: {
                  ...current,
                  volumes: [
                    ...current.volumes,
                    ...volumes.map(
                      ({ id, title, goal, antagonist, payoff }) => ({
                        id,
                        title,
                        goal,
                        antagonist,
                        payoff,
                      }),
                    ),
                  ],
                  versions: [
                    snapshot(novel, undefined, "采用 AI 大纲前"),
                    ...current.versions,
                  ],
                },
              });
            }}
          />
          <div className="subsection-heading">
            <h2>结构诊断</h2>
          </div>
          <TaskPanel {...props} tool="outline-review" input={brief} />
          <TaskPanel {...props} tool="subplots" input={brief} />
        </>
      )}
    </section>
  );
}
