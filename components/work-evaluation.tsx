"use client";
import { useState } from "react";
import { ArrowRight, Download, CheckCircle2 } from "lucide-react";
import { Tabs, TabsList, TabsTrigger } from "./ui/tabs";
import { ReviewRoom } from "./review-learning";
import { PageTitle, Field, type CreationProps } from "./creation-common";
import {
  EvaluationSchema,
  EVALUATION_PROMPT,
  splitDocument,
} from "@/lib/creative-library";
import { project } from "@/lib/project-model";
import { fingerprint } from "@/lib/creation-tools";
import { useDocumentAnalysis, AnalysisControls } from "./document-analysis";
import { saveDownload } from "./workspace-views";
export function ReviewCenter(props: CreationProps) {
  const [tab, setTab] = useState("whole");
  return (
    <div className="review-center">
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="page-tabs review-switch">
          <TabsTrigger value="whole">全书评估</TabsTrigger>
          <TabsTrigger value="chapter">单章编辑室</TabsTrigger>
        </TabsList>
      </Tabs>
      {tab === "whole" ? (
        <WholeWorkEvaluation {...props} />
      ) : (
        <ReviewRoom {...props} />
      )}
    </div>
  );
}
function WholeWorkEvaluation(props: CreationProps) {
  const p = project(props.novel),
    [focus, setFocus] = useState(""),
    [selected, setSelected] = useState("");
  const task = useDocumentAnalysis(
    props.connection,
    props.openSettings,
    EvaluationSchema,
  );
  const source = props.novel.chapters
    .filter((c) => c.content.trim())
    .map((c) => `\n【章节ID:${c.id} | ${c.title}】\n${c.content}`)
    .join("\n");
  const segments = props.novel.chapters.flatMap((c) =>
    c.content.trim()
      ? splitDocument(c.content).map(
          (text) => `【章节ID:${c.id} | ${c.title}】\n${text}`,
        )
      : [],
  );
  const context = {
    title: props.novel.title,
    platform: p.platform,
    world: props.novel.world.slice(0, 14000),
    outline: props.novel.outline.slice(0, 12000),
    characters: props.novel.characters.slice(0, 30),
    rules: p.facts.slice(0, 50),
    focus,
  };
  const hash = fingerprint(
    JSON.stringify({
      source,
      world: props.novel.world,
      outline: props.novel.outline,
      characters: props.novel.characters,
      facts: p.facts,
      platform: p.platform,
    }),
  );
  const record =
    p.evaluations.find((r) => r.id === selected) || p.evaluations[0];
  const labels = {
    logic: "因果逻辑",
    continuity: "设定一致",
    motivation: "人物动机",
    emotion: "情感层次",
    detail: "细节质感",
    pacing: "节奏张力",
  };
  return (
    <section className="collection-page">
      <PageTitle eyebrow="MANUSCRIPT ASSESSMENT" title="作品评估" />
      <div className="context-strip">
        <strong>{props.novel.title}</strong>
        <span>
          {props.novel.chapters.filter((c) => c.content.trim()).length} 章正文
        </span>
        <span>完整分析 {segments.length} 段</span>
      </div>
      <Field
        label="本次评估重点"
        value={focus}
        onChange={setFocus}
        rows={3}
        maxLength={1500}
        placeholder="例如：人物感情是否推进太快，规则有无前后矛盾，哪些内容需要调整"
      />
      <AnalysisControls
        task={task}
        label="评估当前作品"
        disabled={!source.trim()}
        connection={props.connection}
        openSettings={props.openSettings}
        onRun={() =>
          task.run({
            text: source,
            segments,
            context,
            chunkPrompt:
              "逐段评估网文：记录事实、事件时间线、人物动机、情感递进、场景细节、能力规则、节奏和可能的内容边界问题。每个问题保留章节ID和原文短引。不要编造没有依据的缺陷。",
            finalPrompt: EVALUATION_PROMPT,
            onComplete: (report) => {
              const id = crypto.randomUUID();
              props.updateProject((current) => ({
                ...current,
                evaluations: [
                  {
                    id,
                    createdAt: new Date().toISOString(),
                    sourceHash: hash,
                    scope: `${props.novel.chapters.filter((c) => c.content.trim()).length} 章 · ${source.length} 字符`,
                    model: props.connection.model,
                    report,
                  },
                  ...current.evaluations,
                ],
              }));
              setSelected(id);
            },
          })
        }
      />
      {!source.trim() && (
        <p className="muted-text">
          添加章节正文后可评估作品；设定构思可先在人物与世界观中完善。
        </p>
      )}
      {!!p.evaluations.length && (
        <label className="standalone-label">
          评估记录
          <select
            aria-label="评估记录"
            value={record?.id}
            onChange={(e) => setSelected(e.target.value)}
          >
            {p.evaluations.map((r) => (
              <option key={r.id} value={r.id}>
                {new Date(r.createdAt).toLocaleString()} · {r.scope}
              </option>
            ))}
          </select>
        </label>
      )}
      {record && (
        <div className="evaluation-report">
          <div className="context-strip">
            <span>
              {record.scope} · {record.model}
            </span>
            <span
              className={
                record.sourceHash === hash ? "genre-tag" : "warning-tag"
              }
            >
              {record.sourceHash === hash
                ? "与当前作品一致"
                : "作品已修改，报告为历史版本"}
            </span>
            <button
              className="icon-button"
              title="导出评估报告"
              aria-label="导出评估报告"
              onClick={() =>
                saveDownload(
                  JSON.stringify(record.report, null, 2),
                  props.novel.title + "-评估报告.json",
                )
              }
            >
              <Download size={15} />
            </button>
          </div>
          <div className="evaluation-scores">
            {Object.entries(record.report.scores).map(([key, n]) => (
              <div key={key}>
                <strong>
                  {n}
                  <small>/100</small>
                </strong>
                <span>{labels[key as keyof typeof labels]}</span>
              </div>
            ))}
          </div>
          <p className="review-summary">{record.report.summary}</p>
          <div className="evaluation-strengths">
            {record.report.strengths.map((s, i) => (
              <p key={i}>
                <CheckCircle2 size={15} />
                {s}
              </p>
            ))}
          </div>
          <div className="subsection-heading">
            <h2>缺陷与修改建议</h2>
            <span>{record.report.issues.length} 项</span>
          </div>
          {record.report.issues.map((issue, i) => {
            const c = props.novel.chapters.find(
              (c) => c.id === issue.chapterId,
            );
            const matched = !!issue.quote && !!c?.content.includes(issue.quote);
            return (
              <article className="review-issue" key={i}>
                <div className="inline-heading">
                  <span className={"severity severity-" + issue.severity}>
                    {issue.severity}
                  </span>
                  <strong>{issue.category}</strong>
                  <small>
                    {c?.title || "跨章节 / 未定位"} ·{" "}
                    {matched ? "原文已匹配" : "待核对"}
                  </small>
                </div>
                {issue.quote && <blockquote>{issue.quote}</blockquote>}
                <h3>{issue.problem}</h3>
                <p>{issue.suggestion}</p>
                <small className="muted-text">{issue.certainty}</small>
                {c && (
                  <button
                    className="text-link"
                    onClick={() => props.openChapter(c.id)}
                  >
                    前往对应章节
                    <ArrowRight size={14} />
                  </button>
                )}
              </article>
            );
          })}
          <div className="subsection-heading">
            <h2>优先修改顺序</h2>
          </div>
          <ol className="plain-list">
            {record.report.priorities.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ol>
          <p className="form-hint">
            内容边界问题为编辑提示，需结合目标平台现行规则核对。分段归纳可能遗漏细节，关键判断以原文为准。
          </p>
        </div>
      )}
    </section>
  );
}
