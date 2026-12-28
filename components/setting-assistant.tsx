"use client";
import { useRef, useState } from "react";
import { Upload, Check, FileText } from "lucide-react";
import { Checkbox } from "./ui/checkbox";
import { Field, Choice, type CreationProps } from "./creation-common";
import { toast } from "sonner";
import {
  SettingDraftSchema,
  SETTINGS_PROMPT,
  readTextDocument,
  type SettingDraft,
} from "@/lib/creative-library";
import { useDocumentAnalysis, AnalysisControls } from "./document-analysis";

export function SettingPreview({
  value,
  onApply,
  targetLabel,
  disabled = false,
}: {
  value: SettingDraft;
  onApply: (draft: SettingDraft) => void;
  targetLabel: string;
  disabled?: boolean;
}) {
  const [draft, setDraft] = useState(value),
    [world, setWorld] = useState(!!value.world),
    [people, setPeople] = useState(value.characters.map((_, i) => i)),
    [rules, setRules] = useState(true),
    [used, setUsed] = useState(false);
  const [original, setOriginal] = useState(value);
  if (original !== value) {
    setOriginal(value);
    setDraft(value);
    setWorld(!!value.world);
    setPeople(value.characters.map((_, i) => i));
    setRules(true);
    setUsed(false);
  }
  return (
    <div className="setting-preview">
      {draft.world && (
        <>
          <label className="check-label">
            <Checkbox
              checked={world}
              onCheckedChange={(v) => setWorld(v === true)}
            />
            采用世界观
          </label>
          <Field
            label="世界观预览"
            value={draft.world}
            rows={7}
            onChange={(world) => setDraft({ ...draft, world })}
          />
        </>
      )}
      <div className="setting-people">
        {draft.characters.map((c, i) => (
          <div key={i} className="setting-person">
            <label className="check-label">
              <Checkbox
                aria-label={"采用人物 " + c.name}
                checked={people.includes(i)}
                onCheckedChange={(v) =>
                  setPeople(
                    v === true ? [...people, i] : people.filter((x) => x !== i),
                  )
                }
              />
              <strong>{c.name}</strong>
              <span>{c.role}</span>
            </label>
            <Field
              label={c.name + "小传预览"}
              value={c.description}
              onChange={(description) =>
                setDraft({
                  ...draft,
                  characters: draft.characters.map((x, j) =>
                    j === i ? { ...x, description } : x,
                  ),
                })
              }
            />
            <details>
              <summary>查看人物细节</summary>
              {(
                [
                  "appearance",
                  "personality",
                  "motivation",
                  "secret",
                  "arc",
                ] as const
              ).map((key, j) => (
                <Field
                  key={key}
                  label={["外貌", "性格", "动机", "秘密", "成长弧光"][j]}
                  value={c[key]}
                  onChange={(value) =>
                    setDraft({
                      ...draft,
                      characters: draft.characters.map((x, k) =>
                        k === i ? { ...x, [key]: value } : x,
                      ),
                    })
                  }
                />
              ))}
            </details>
          </div>
        ))}
      </div>
      {!!draft.rules.length && (
        <>
          <label className="check-label">
            <Checkbox
              checked={rules}
              onCheckedChange={(v) => setRules(v === true)}
            />
            采用 {draft.rules.length} 条规则
          </label>
          <ul className="plain-list">
            {draft.rules.map((r, i) => (
              <li key={i}>
                <strong>{r.title}</strong>：{r.content}
              </li>
            ))}
          </ul>
        </>
      )}
      {!!draft.questions.length && (
        <details open>
          <summary>待确认与可完善之处</summary>
          <ul className="plain-list">
            {draft.questions.map((q, i) => (
              <li key={i}>{q}</li>
            ))}
          </ul>
        </details>
      )}
      <button
        className="button primary"
        disabled={
          disabled ||
          used ||
          (!world && !people.length && (!rules || !draft.rules.length))
        }
        onClick={() => {
          onApply({
            ...draft,
            world: world ? draft.world : "",
            characters: draft.characters.filter((_, i) => people.includes(i)),
            rules: rules ? draft.rules : [],
          });
          setUsed(true);
        }}
      >
        <Check size={15} />
        {used ? "已采用" : "添加到" + targetLabel}
      </button>
    </div>
  );
}
export function SettingsAssistant({
  focus,
  ...props
}: CreationProps & { focus: "all" | "characters" | "world" }) {
  const [source, setSource] = useState(""),
    [filename, setFilename] = useState(""),
    [direction, setDirection] = useState(""),
    [mode, setMode] = useState("补充创作");
  const file = useRef<HTMLInputElement>(null);
  const [scope, setScope] = useState(focus);
  const task = useDocumentAnalysis(
    props.connection,
    props.openSettings,
    SettingDraftSchema,
  );
  return (
    <div className="setting-assistant">
      <div className="context-strip">
        <span>目标作品：{props.novel.title}</span>
        <span>
          {scope === "characters"
            ? "人物设计"
            : scope === "world"
              ? "世界观构建"
              : "人物与世界观"}
        </span>
      </div>
      <div className="task-actions">
        <button
          disabled={task.busy}
          className="button secondary"
          onClick={() => file.current?.click()}
        >
          <Upload size={15} />
          导入想法文件
        </button>
        {filename && (
          <span className="muted-text">
            <FileText size={13} />
            {filename}
          </span>
        )}
      </div>
      <input
        ref={file}
        type="file"
        hidden
        accept=".txt,.md"
        aria-label="导入设定想法文件"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          try {
            setSource(await readTextDocument(f));
            setFilename(f.name);
          } catch (err) {
            toast.error((err as Error).message);
          }
          e.target.value = "";
        }}
      />
      <Field
        label="原始想法与参考资料"
        value={source}
        onChange={setSource}
        rows={7}
        placeholder="写下零散想法，或导入 TXT / Markdown 文件"
      />
      <Choice
        label="生成范围"
        value={
          scope === "characters"
            ? "人物设定"
            : scope === "world"
              ? "世界观设定"
              : "人物与世界观"
        }
        options={["人物设定", "世界观设定", "人物与世界观"]}
        onChange={(v) =>
          setScope(
            v === "人物设定"
              ? "characters"
              : v === "世界观设定"
                ? "world"
                : "all",
          )
        }
      />
      <Choice
        label="设定方式"
        value={mode}
        options={["补充创作", "仅提取原文事实"]}
        onChange={setMode}
      />
      <Field
        label="本次完善要求"
        value={direction}
        onChange={setDirection}
        maxLength={1200}
        rows={3}
      />
      <AnalysisControls
        task={task}
        label="生成设定草案"
        connection={props.connection}
        openSettings={props.openSettings}
        onRun={() =>
          task.run({
            text: source || props.novel.synopsis || "请依据现有作品设定构思。",
            context: {
              title: props.novel.title,
              world: props.novel.world.slice(0, 10000),
              characters: props.novel.characters.slice(0, 20),
              direction,
              mode,
            },
            chunkPrompt:
              "整理作者想法中的人物、世界规则、冲突、矛盾和未定事项。仅提取事实，不擅自补充。",
            finalPrompt:
              SETTINGS_PROMPT +
              `\n任务：${mode}。${mode === "仅提取原文事实" ? "不得创造原文未出现的人物或规则；不明确之处放入 questions。" : ""}${scope === "characters" ? "只生成 characters，world 返回空字符串，rules 返回空数组。" : scope === "world" ? "只生成 world 与 rules，characters 返回空数组。" : ""} ${direction}`,
          })
        }
      />
      {task.result && (
        <SettingPreview
          value={task.result}
          targetLabel={"《" + props.novel.title + "》"}
          onApply={(draft) => props.applySettings(props.novel.id, draft)}
        />
      )}
    </div>
  );
}
