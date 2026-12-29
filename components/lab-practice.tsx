import { useState } from "react";
import {
  BookMarked,
  Check,
  ChevronRight,
  PencilLine,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { type LearningCard, type WordStudy } from "@/lib/creative-library";
import {
  levelNames,
  sceneByWord,
  simple,
  sceneLink,
  type LabEdit,
} from "@/lib/word-scenes";
import { checkImitation, editCard, learningStage } from "@/lib/lab-library";
import type { QuoteRef, Info } from "@/lib/lab-corpus";
import { type ChangeStudy, quoteSource } from "./lab-evidence";

export function ReplacePanel({
  word,
  edit,
  adopt,
  sentence,
  onDismiss,
}: {
  word: string;
  edit: LabEdit;
  adopt: (word: string) => void;
  sentence: boolean;
  onDismiss: () => void;
}) {
  const [review, setReview] = useState(sentence);
  const { original, start, end } = edit;
  const current = original.slice(start, end);
  if (current === word)
    return (
      <p className="wl-tip">
        选区与当前内容相同。可以选择其他词预览替换。
        {sentence && (
          <button className="wl-link" onClick={onDismiss}>
            取消
          </button>
        )}
      </p>
    );
  const operation = current ? "替换选中文字" : "插入光标处";
  if (!review)
    return (
      <button className="wl-btn wl-apply" onClick={() => setReview(true)}>
        <PencilLine size={15} />
        {current ? "预览替换" : "预览插入"}
      </button>
    );
  const left =
    (start > 34 ? "…" : "") + original.slice(Math.max(0, start - 34), start);
  const right =
    original.slice(end, end + 34) + (end + 34 < original.length ? "…" : "");
  return (
    <div className="wl-preview">
      <small>{operation} · 确认后保存旧版本</small>
      {!!current && (
        <p>
          {left}
          <del>
            {current.length > 104
              ? current.slice(0, 100) + "…（共 " + current.length + " 字符）"
              : current}
          </del>
          {right}
        </p>
      )}
      <p>
        {left}
        <mark>{word}</mark>
        {right}
      </p>
      <div className="wl-actions">
        <button
          className="wl-btn"
          onClick={() => {
            setReview(false);
            onDismiss();
          }}
        >
          取消
        </button>
        <button className="wl-btn wl-primary" onClick={() => adopt(word)}>
          确认{current ? "替换" : "插入"}
        </button>
      </div>
    </div>
  );
}
export function labelCard(card: LearningCard | undefined, study: WordStudy) {
  return [
    ...new Set(
      study.learning
        .flatMap((c) => c.labels)
        .filter((l) => !card?.labels.includes(l)),
    ),
  ];
}
export function WordLabels({
  card,
  update,
  study,
}: {
  card?: LearningCard;
  update: (edit: (c: LearningCard) => LearningCard) => void;
  study: WordStudy;
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const add = (s: string) => {
    const label = s.trim();
    if (!label) return;
    update((c) => ({ ...c, labels: [...new Set([...c.labels, label])] }));
    setText("");
    setOpen(false);
  };
  return (
    <div className="wl-labels">
      {card?.labels.map((l) => (
        <button
          className="wl-chip"
          key={l}
          onClick={() =>
            update((c) => ({ ...c, labels: c.labels.filter((s) => s !== l) }))
          }
          aria-label={"移除分组 " + l}
        >
          {l}
          <X size={13} />
        </button>
      ))}
      <button
        className="wl-link"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
      >
        ＋ 我的场景
      </button>
      {open && (
        <form
          className="wl-label-form"
          onSubmit={(e) => {
            e.preventDefault();
            add(text);
          }}
        >
          <input
            className="wl-input"
            aria-label="新场景名称"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="例如 月老开会"
            maxLength={32}
          />
          <button type="submit" className="wl-btn" disabled={!text.trim()}>
            加入场景
          </button>
          {labelCard(card, study).map((l) => (
            <button
              type="button"
              className="wl-chip"
              key={l}
              onClick={() => add(l)}
            >
              {l}
            </button>
          ))}
        </form>
      )}
    </div>
  );
}
export type Cloze = {
  original: string;
  answer: string;
  label: string;
  word: string;
  link?: string;
};
export function buildCloze(
  word: string,
  quote: QuoteRef | undefined,
): Cloze | undefined {
  if (
    quote &&
    quote.context.length > quote.text.length &&
    quote.context.includes(quote.text)
  ) {
    return {
      word,
      answer: quote.text,
      original: quote.context,
      label:
        quoteSource[quote.origin] +
        " · 《" +
        quote.title +
        "》 · " +
        quote.location,
    };
  }
  const scene = sceneByWord.get(simple(word));
  if (scene)
    return {
      word,
      original: scene.example,
      answer: scene.word,
      label: "AI 预写 · 墨文练习例句 · 第 " + scene.line + " 行",
      link: sceneLink(word),
    };
}
export function Recall({ item, close }: { item: Cloze; close: () => void }) {
  const [guess, setGuess] = useState("");
  const [shown, show] = useState(false);
  const masked = item.original.split(item.answer).join("＿＿");
  return (
    <section className="wl-recall">
      <small>原句填空 · {item.label}</small>
      <h3>这里原来用了哪个词？</h3>
      <blockquote>{shown ? item.original : masked}</blockquote>
      {shown ? (
        <>
          <p role="status">
            {simple(guess.trim()) === simple(item.answer)
              ? "和原文一致。"
              : "原文用的是「" +
                item.answer +
                "」。其他写法可能也合适，试着比较语气。"}
          </p>
          {item.link && (
            <a href={item.link} target="_blank" rel="noreferrer">
              核对 AI 例句来源 ↗
            </a>
          )}
          <button className="wl-btn wl-primary" onClick={close}>
            回去仿写
          </button>
        </>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            show(true);
          }}
        >
          <input
            className="wl-input"
            autoComplete="off"
            aria-label="我的填空答案"
            maxLength={256}
            value={guess}
            onChange={(e) => setGuess(e.target.value)}
            placeholder="写下你想到的词"
          />
          <div className="wl-actions">
            <button type="button" className="wl-btn" onClick={close}>
              返回
            </button>
            <button className="wl-btn wl-primary" type="submit">
              {guess.trim() ? "核对答案" : "看原句"}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
export function Practice({
  change,
  study,
  word,
  info,
  quote,
  start,
  go,
  adopt,
}: {
  change: ChangeStudy;
  study: WordStudy;
  word: string;
  info: Info;
  quote?: QuoteRef;
  start: (c: Cloze) => void;
  go: (q: QuoteRef) => void;
  adopt?: (word: string) => void;
}) {
  const card = study.learning.find((c) => c.word === word);
  const draft = card?.draft ?? "";
  const saved = study.saved.find((s) => s.word === word);
  const n = info.finding.count;
  const step = learningStage(card, n.drafts);
  const [remove, setRemove] = useState("");
  const [error, setError] = useState("");
  const [editId, setEditId] = useState("");
  const item = buildCloze(word, quote ?? info.refs[0] ?? info.drafts[0]);
  const sample = sceneByWord.get(simple(word));
  const update = (fn: (c: LearningCard) => LearningCard) =>
    change((s) =>
      editCard(s, word, (c) => fn({ ...c, material: c.material ?? saved })),
    );
  const save = () => {
    const text = draft.trim();
    const originals = [...info.refs, ...info.drafts, ...info.general]
      .map((q) => q.context)
      .concat([
        quote?.context ?? "",
        sample?.example ?? "",
        saved?.example ?? "",
        card?.material?.example ?? "",
      ]);
    const issue = checkImitation(word, text, originals);
    if (issue) {
      setError(issue);
      return;
    }
    if (card?.exercises.some((s) => s.id !== editId && s.text === text)) {
      setError("这句话已经保存过了。");
      return;
    }
    const ex = {
      date: new Date().toISOString(),
      id: editId || crypto.randomUUID(),
      text,
    };
    update((c) => ({
      ...c,
      level: 2,
      draft: "",
      exercises: [ex, ...c.exercises.filter((x) => x.id !== editId)],
    }));
    setEditId("");
    setError("");
    toast.success("已保存自己的仿写");
  };
  return (
    <section className="wl-practice">
      <div className="wl-steps">
        {levelNames.map((l, i) => (
          <div
            key={l}
            data-current={i === step}
            aria-current={i === step ? "step" : undefined}
          >
            <span>{i + 1}</span>
            {l}
          </div>
        ))}
      </div>
      <p className="wl-tip">
        {n.drafts
          ? "当前作品正文中有 " +
            n.drafts +
            " 处字面匹配，不判断词义或熟练程度。"
          : "前两步可自行标记，保存自己的仿写后进入第三步。第四步按当前所选正文匹配。"}
        {card?.firstUse &&
          " 首次记录于 " +
            new Date(card.firstUse).toLocaleDateString("zh-CN") +
            "。"}
      </p>
      <div className="wl-actions">
        <button
          className="wl-btn"
          onClick={() =>
            update((c) => ({ ...c, level: c.level === 1 ? 0 : 1 }))
          }
          disabled={card?.level === 2}
        >
          <Check size={14} />
          {card?.level === 1
            ? "撤销理解标记"
            : card?.level === 2
              ? "已保存仿写"
              : "标为已理解"}
        </button>
        {item && (
          <button className="wl-btn" onClick={() => start(item)}>
            遮词自测
          </button>
        )}
        {info.drafts[0] && (
          <button className="wl-link" onClick={() => go(info.drafts[0])}>
            查看正文用法 <ChevronRight size={14} />
          </button>
        )}
      </div>
      <label>
        我的仿写
        <textarea
          className="wl-input"
          aria-label="我的仿写"
          rows={3}
          value={draft}
          maxLength={6000}
          onChange={(e) => {
            const s = e.target.value;
            setError("");
            update((c) => ({ ...c, draft: s }));
          }}
          placeholder={"换个人物或处境，用「" + word + "」写一句。"}
        />
      </label>
      {error && (
        <p className="wl-alert" role="alert">
          {error}
        </p>
      )}
      <div className="wl-row">
        <small>
          {draft ? "草稿随作品库保存" : "按字面检查用词和重复，不评价文笔"}
        </small>
        <button
          className="wl-btn wl-primary"
          onClick={save}
          disabled={!draft.trim()}
        >
          <BookMarked size={15} />
          {editId ? "更新仿写" : "保存仿写"}
        </button>
      </div>
      {card?.exercises.map((ex) => (
        <div className="wl-written" key={ex.id}>
          <small>
            我的仿写 · {new Date(ex.date).toLocaleDateString("zh-CN")}
          </small>
          <p>{ex.text}</p>
          <div className="wl-actions">
            {adopt && (
              <button className="wl-link" onClick={() => adopt(ex.text)}>
                预览写入
              </button>
            )}
            <button
              className="wl-link"
              disabled={!!draft.trim() && editId !== ex.id}
              onClick={() => {
                setEditId(ex.id);
                update((c) => ({ ...c, draft: ex.text }));
                setError("");
              }}
            >
              编辑
            </button>
            <button
              className="wl-link"
              onClick={() => {
                if (remove !== ex.id) {
                  setRemove(ex.id);
                  return;
                }
                update((c) => ({
                  ...c,
                  level: c.exercises.length > 1 ? 2 : 1,
                  exercises: c.exercises.filter((x) => x.id !== ex.id),
                }));
                if (editId === ex.id) setEditId("");
                setRemove("");
              }}
            >
              <Trash2 size={13} />
              {remove === ex.id ? "确认删除这句" : "删除"}
            </button>
            {remove === ex.id && (
              <button className="wl-link" onClick={() => setRemove("")}>
                取消
              </button>
            )}
          </div>
        </div>
      ))}
    </section>
  );
}
