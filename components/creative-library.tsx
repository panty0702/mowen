"use client";
import { online } from "@/lib/edition";
import { useRef, useState } from "react";
import {
  Upload,
  Plus,
  BookOpen,
  Trash2,
  PenLine,
  Check,
  Cloud,
} from "lucide-react";
import { toast } from "sonner";
import {
  type CreativeLibrary,
  type StyleProfile,
  StyleDraftSchema,
  SettingDraftSchema,
  readTextDocument,
  splitDocument,
  STYLE_PROMPT,
  SETTINGS_PROMPT,
  type SettingDraft,
} from "@/lib/creative-library";
import type { Novel } from "@/lib/workspace";
import type { Connection } from "./ai-assistant";
import { PageTitle, Field, ReferenceChoice } from "./creation-common";
import { AnalysisControls, useDocumentAnalysis } from "./document-analysis";
import { SettingPreview } from "./setting-assistant";
export type LibraryProps = {
  studyWords?: (id: string, read?: boolean) => void;
  library: CreativeLibrary;
  updateLibrary: (fn: (current: CreativeLibrary) => CreativeLibrary) => void;
  connection: Connection;
  openSettings: () => void;
  novels: Novel[];
  applySettings: (id: string, draft: SettingDraft) => void;
};
export function BookStyleLibrary(props: LibraryProps) {
  const [selected, setSelected] = useState(props.library.books[0]?.id || ""),
    [tab, setTab] = useState<"books" | "styles">("books");
  const [loading, setLoading] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const book =
    props.library.books.find((b) => b.id === selected) ||
    props.library.books[0];
  return (
    <section className="collection-page">
      <PageTitle eyebrow="READING & STYLE LIBRARY" title="拆书与风格库">
        <button
          className="button primary"
          disabled={loading}
          onClick={() => file.current?.click()}
        >
          <Upload size={15} />
          {loading ? "正在读取" : "上传一本书"}
        </button>
      </PageTitle>
      <input
        aria-label="上传整本书"
        ref={file}
        type="file"
        hidden
        accept=".txt,.md"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          setLoading(true);
          try {
            const text = await readTextDocument(f),
              id = crypto.randomUUID();
            props.updateLibrary((l) => ({
              ...l,
              books: [
                {
                  id,
                  title: f.name.replace(/\.(txt|md)$/i, ""),
                  source: f.name,
                  text,
                  notes: [],
                  createdAt: new Date().toISOString(),
                },
                ...l.books,
              ],
            }));
            setSelected(id);
            setTab("books");
            toast.success("整书已载入");
          } catch (err) {
            toast.error((err as Error).message);
          } finally {
            setLoading(false);
            e.target.value = "";
          }
        }}
      />
      <div className="library-switch" role="tablist" aria-label="拆书资料">
        <button
          role="tab"
          aria-selected={tab === "books"}
          onClick={() => setTab("books")}
        >
          书籍分析 <small>{props.library.books.length}</small>
        </button>
        <button
          role="tab"
          aria-selected={tab === "styles"}
          onClick={() => setTab("styles")}
        >
          风格档案 <small>{props.library.styles.length}</small>
        </button>
      </div>
      {tab === "books" ? (
        <div
          className="library-workbench"
          data-empty={!props.library.books.length}
        >
          <div className="source-list">
            {props.library.books.map((b) => (
              <button
                className={b.id === book?.id ? "selected" : ""}
                key={b.id}
                onClick={() => setSelected(b.id)}
              >
                <BookOpen size={17} />
                <span>
                  <strong>{b.title}</strong>
                  <small>
                    {b.text.length.toLocaleString()} 字符 · 已分析{" "}
                    {b.notes.length}/{splitDocument(b.text).length} 段
                  </small>
                </span>
              </button>
            ))}
            {!props.library.books.length && (
              <p className="muted-text">尚未添加书籍</p>
            )}
          </div>
          {book ? (
            <BookAnalysis key={book.id} {...props} book={book} />
          ) : (
            <div className="empty-state">
              <BookOpen size={30} />
              <h2>建立你的风格参考书架</h2>
              <p>
                TXT / Markdown · 支持 UTF-8 与 GB18030 · 单书最多 300 万字符
              </p>
            </div>
          )}
        </div>
      ) : (
        <div>
          {!props.library.styles.length && (
            <div className="empty-state">
              <p>
                {online
                  ? "可从桌面版备份导入已有风格档案。"
                  : "分析书籍后，保存你的第一套风格。"}
              </p>
            </div>
          )}
          {props.library.styles.map((s) => (
            <StyleEditor
              key={s.id}
              value={s}
              onSave={(style) =>
                props.updateLibrary((l) => ({
                  ...l,
                  styles: l.styles.map((x) => (x.id === style.id ? style : x)),
                }))
              }
            />
          ))}
        </div>
      )}
    </section>
  );
}
function BookAnalysis({
  book,
  ...props
}: LibraryProps & { book: CreativeLibrary["books"][number] }) {
  const task = useDocumentAnalysis(
    props.connection,
    props.openSettings,
    StyleDraftSchema,
  );
  const [saved, setSaved] = useState(false),
    [deleting, setDeleting] = useState(false);
  return (
    <div className="book-analysis">
      <div className="inline-heading">
        <h2>{book.title}</h2>
        {props.studyWords && (
          <>
            <button
              className="button secondary"
              style={{ marginLeft: "auto" }}
              disabled={task.busy}
              onClick={() => props.studyWords?.(book.id, true)}
            >
              <BookOpen size={15} />
              阅读原文
            </button>
            <button
              className="button secondary"
              disabled={task.busy}
              onClick={() => props.studyWords?.(book.id)}
            >
              <Cloud size={15} />
              查看词云
            </button>
          </>
        )}
        <button
          title="移除书籍原文"
          aria-label="移除书籍原文"
          className="icon-button"
          disabled={task.busy}
          onClick={() => setDeleting(true)}
        >
          <Trash2 size={15} />
        </button>
      </div>
      {deleting && (
        <div className="context-strip">
          <span>移除原文和分段笔记？已保存的风格和划线摘录仍会保留。</span>
          <button
            className="button secondary"
            onClick={() =>
              props.updateLibrary((l) => ({
                ...l,
                books: l.books.filter((b) => b.id !== book.id),
              }))
            }
          >
            确认移除
          </button>
          <button className="text-link" onClick={() => setDeleting(false)}>
            取消
          </button>
        </div>
      )}
      {online ? (
        <p className="muted-text">
          正文仅保存在此浏览器。选择「查看词云」研读用词和原句。
        </p>
      ) : (
        <p className="muted-text">
          完整分段分析，共 {splitDocument(book.text).length}{" "}
          段；完成后归纳写作技法与提示词模板。按模型服务实际调用计费。
        </p>
      )}
      <details className="source-preview">
        <summary>原文预览 · {book.text.length.toLocaleString()} 字符</summary>
        <pre>{book.text.slice(0, 4000)}</pre>
      </details>
      {!online && (
        <AnalysisControls
          task={task}
          label={book.notes.length ? "继续分析并汇总" : "分析整本书"}
          connection={props.connection}
          openSettings={props.openSettings}
          onRun={() => {
            setSaved(false);
            task.run({
              text: book.text,
              notes: book.notes,
              chunkPrompt:
                "分析小说的叙述视角、句式词汇、节奏、人物塑造、情感层次、对话、细节和章末处理，归纳可迁移的写作技法与反例，标记发生变化的部分。",
              finalPrompt: STYLE_PROMPT,
              context: { book: book.title },
              onNote: (notes) =>
                props.updateLibrary((l) => ({
                  ...l,
                  books: l.books.map((b) =>
                    b.id === book.id ? { ...b, notes } : b,
                  ),
                })),
            });
          }}
        />
      )}
      {task.result && (
        <>
          <StyleDescription value={task.result} />
          <button
            className="button primary"
            disabled={saved}
            onClick={() => {
              const result = task.result!;
              props.updateLibrary((l) => {
                const old = l.styles.find((s) => s.bookId === book.id);
                const style = {
                  ...result,
                  id: old?.id || crypto.randomUUID(),
                  bookId: book.id,
                  sourceTitle: book.title,
                  createdAt: new Date().toISOString(),
                };
                return {
                  ...l,
                  styles: old
                    ? l.styles.map((s) => (s.id === old.id ? style : s))
                    : [style, ...l.styles],
                };
              });
              setSaved(true);
              toast.success("已保存，写作时可以选择这套风格");
            }}
          >
            <Check size={15} />
            {saved ? "已保存风格" : "保存风格档案"}
          </button>
        </>
      )}
      <p className="form-hint">
        请使用有权分析的文本；风格模板归纳写作方法，保留你自己的角色与情节。
      </p>
    </div>
  );
}
function StyleDescription({
  value,
}: {
  value: Omit<StyleProfile, "id" | "bookId" | "sourceTitle" | "createdAt">;
}) {
  return (
    <div className="style-description">
      <h2>{value.name}</h2>
      <p>{value.summary}</p>
      <dl>
        {(
          [
            "narration",
            "language",
            "pacing",
            "emotion",
            "dialogue",
            "suitableFor",
            "avoid",
          ] as const
        ).map((k, i) => (
          <div key={k}>
            <dt>
              {["叙事", "语言", "节奏", "情感", "对话", "适用", "避免"][i]}
            </dt>
            <dd>{value[k]}</dd>
          </div>
        ))}
      </dl>
      <h3>写作提示词</h3>
      <pre className="prose-result">{value.writingPrompt}</pre>
      <h3>润色提示词</h3>
      <pre className="prose-result">{value.rewritePrompt}</pre>
    </div>
  );
}
function StyleEditor({
  value,
  onSave,
}: {
  value: StyleProfile;
  onSave: (s: StyleProfile) => void;
}) {
  const [editing, setEditing] = useState(false),
    [draft, setDraft] = useState(value);
  return (
    <article className="style-entry">
      <div className="inline-heading">
        <h2>{value.name}</h2>
        <span className="genre-tag">{value.sourceTitle}</span>
        <button
          className="button secondary"
          onClick={() => {
            setDraft(value);
            setEditing(!editing);
          }}
        >
          <PenLine size={14} />
          编辑风格
        </button>
      </div>
      {editing ? (
        <div>
          <Field
            label="风格名称"
            maxLength={100}
            value={draft.name}
            onChange={(name) => setDraft({ ...draft, name })}
            rows={1}
          />
          {(
            [
              "summary",
              "narration",
              "language",
              "pacing",
              "emotion",
              "dialogue",
              "suitableFor",
              "avoid",
              "writingPrompt",
              "rewritePrompt",
            ] as const
          ).map((k, i) => (
            <Field
              key={k}
              label={
                [
                  "风格概述",
                  "叙事手法",
                  "语言特点",
                  "节奏特点",
                  "情感描写",
                  "对话特点",
                  "适用场景",
                  "避免事项",
                  "写作提示词模板",
                  "润色提示词模板",
                ][i]
              }
              value={draft[k]}
              maxLength={
                k.includes("Prompt") ? 5000 : k === "summary" ? 3000 : 2000
              }
              onChange={(v) => setDraft({ ...draft, [k]: v })}
              rows={k.includes("Prompt") ? 5 : 2}
            />
          ))}
          <button
            className="button primary"
            disabled={
              !draft.name.trim() ||
              !draft.writingPrompt.trim() ||
              !draft.rewritePrompt.trim()
            }
            onClick={() => {
              const checked = StyleDraftSchema.safeParse(draft);
              if (!checked.success) {
                toast.error("风格内容格式不完整或超出长度限制");
                return;
              }
              onSave({ ...draft, ...checked.data });
              setEditing(false);
              toast.success("风格已更新");
            }}
          >
            保存风格修改
          </button>
        </div>
      ) : (
        <details>
          <summary>查看风格与提示词模板</summary>
          <StyleDescription value={value} />
        </details>
      )}
    </article>
  );
}
export function InspirationLibrary(props: LibraryProps) {
  const [selected, setSelected] = useState(props.library.ideas[0]?.id || "");
  const idea =
    props.library.ideas.find((i) => i.id === selected) ||
    props.library.ideas[0];
  return (
    <section className="collection-page">
      <PageTitle eyebrow="INSPIRATION NOTEBOOK" title="灵感收集">
        <button
          className="button primary"
          onClick={() => {
            const id = crypto.randomUUID(),
              date = new Date().toISOString();
            props.updateLibrary((l) => ({
              ...l,
              ideas: [
                {
                  id,
                  title: "未命名灵感",
                  text: "",
                  tags: "",
                  createdAt: date,
                  updatedAt: date,
                },
                ...l.ideas,
              ],
            }));
            setSelected(id);
          }}
        >
          <Plus size={15} />
          记录灵感
        </button>
      </PageTitle>
      <div
        className="library-workbench"
        data-empty={!props.library.ideas.length}
      >
        <div className="source-list">
          {props.library.ideas.map((i) => (
            <button
              key={i.id}
              className={i.id === idea?.id ? "selected" : ""}
              onClick={() => setSelected(i.id)}
            >
              <PenLine size={16} />
              <span>
                <strong>{i.title}</strong>
                <small>{i.tags || "创作想法"}</small>
              </span>
            </button>
          ))}
        </div>
        {idea ? (
          <IdeaEditor key={idea.id} {...props} idea={idea} />
        ) : (
          <div className="empty-state">
            <PenLine size={28} />
            <h2>先记下一个念头</h2>
            <p>一句对话、一个人物、一条世界规则，都可以成为故事的起点。</p>
          </div>
        )}
      </div>
    </section>
  );
}
function IdeaEditor({
  idea,
  ...props
}: LibraryProps & { idea: CreativeLibrary["ideas"][number] }) {
  const [target, setTarget] = useState(""),
    [direction, setDirection] = useState("");
  const upload = useRef<HTMLInputElement>(null);
  const task = useDocumentAnalysis(
    props.connection,
    props.openSettings,
    SettingDraftSchema,
  );
  const patch = (p: Partial<typeof idea>) =>
    props.updateLibrary((l) => ({
      ...l,
      ideas: l.ideas.map((i) =>
        i.id === idea.id
          ? { ...i, ...p, updatedAt: new Date().toISOString() }
          : i,
      ),
    }));
  return (
    <div>
      <div className="inline-heading">
        <span className="muted-text">
          自动保存 · {new Date(idea.updatedAt).toLocaleString()}
        </span>
        <button
          className="icon-button"
          title="删除灵感"
          aria-label="删除灵感"
          disabled={task.busy}
          onClick={() => {
            props.updateLibrary((l) => ({
              ...l,
              ideas: l.ideas.filter((i) => i.id !== idea.id),
            }));
            toast("灵感已移除", {
              action: {
                label: "撤销",
                onClick: () =>
                  props.updateLibrary((l) => ({
                    ...l,
                    ideas: l.ideas.some((i) => i.id === idea.id)
                      ? l.ideas
                      : [idea, ...l.ideas],
                  })),
              },
            });
          }}
        >
          <Trash2 size={15} />
        </button>
      </div>
      <fieldset disabled={task.busy} className="idea-editor-fields">
        <Field
          label="灵感标题"
          value={idea.title}
          onChange={(title) => patch({ title })}
          rows={1}
        />
        <Field
          label="灵感标签"
          value={idea.tags}
          onChange={(tags) => patch({ tags })}
          rows={1}
        />
        <Field
          label="灵感原文"
          value={idea.text}
          onChange={(text) => patch({ text })}
          rows={10}
        />
        <button
          className="button secondary"
          onClick={() => upload.current?.click()}
        >
          <Upload size={14} />
          导入灵感文件
        </button>
        <input
          hidden
          ref={upload}
          aria-label="导入灵感文件"
          type="file"
          accept=".txt,.md"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            try {
              patch({ text: await readTextDocument(f), title: f.name });
            } catch (err) {
              toast.error((err as Error).message);
            }
            e.target.value = "";
          }}
        />
        {!online && (
          <Field
            label="灵感完善方向"
            value={direction}
            onChange={setDirection}
            maxLength={1500}
          />
        )}
      </fieldset>
      {!online && (
        <AnalysisControls
          task={task}
          label="完善为人物与世界观"
          connection={props.connection}
          openSettings={props.openSettings}
          onRun={() =>
            task.run({
              text: idea.text,
              chunkPrompt: "提取灵感中的人物、世界规则、冲突种子和未知问题。",
              finalPrompt:
                SETTINGS_PROMPT + "\n按以下方向扩展完善：" + direction,
              onComplete: (draft) => patch({ draft }),
              context: { title: idea.title, tags: idea.tags, direction },
            })
          }
        />
      )}
      {idea.draft && (
        <>
          <ReferenceChoice
            label="应用到哪部小说"
            value={target}
            onChange={setTarget}
            options={props.novels.map((n) => ({ id: n.id, label: n.title }))}
          />
          <SettingPreview
            key={target}
            value={idea.draft}
            disabled={!target}
            targetLabel={
              props.novels.find((n) => n.id === target)?.title || "目标小说"
            }
            onApply={(draft) => props.applySettings(target, draft)}
          />
        </>
      )}
    </div>
  );
}
