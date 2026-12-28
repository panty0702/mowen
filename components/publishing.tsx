"use client";
import { online } from "@/lib/edition";
import { useEffect, useState } from "react";
import { Plus, Trash2, Download, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { project, localDay, safeDocumentUrl } from "@/lib/project-model";
import {
  PageTitle,
  TaskPanel,
  Choice,
  Field,
  ReferenceChoice,
  type CreationProps,
} from "./creation-common";
import { saveDownload } from "./workspace-views";
import { PublishingHandoff } from "./publishing-handoff";
export function Publishing(props: CreationProps) {
  const p = project(props.novel);
  const [tab, setTab] = useState("submit");
  const [tool, setTool] = useState("简介与标签");
  const [brief, setBrief] = useState("");
  const [today, setToday] = useState(localDay());
  const [modal, setModal] = useState("");
  const [date, setDate] = useState(localDay());
  const [chapterId, setChapterId] = useState(props.chapter.id);
  const [words, setWords] = useState(2000);
  const [numbers, setNumbers] = useState({
    reads: 0,
    followers: 0,
    comments: 0,
    revenue: 0,
  });
  const [text, setText] = useState("");
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  useEffect(() => {
    const t = setInterval(() => setToday(localDay()), 60000);
    return () => clearInterval(t);
  }, []);
  const due = p.plans.filter((x) => !x.done && x.date <= today);
  const toolMap = {
    简介与标签: "blurb",
    书名候选对比: "titles",
    投稿前预审: "submission",
  } as const;
  function begin(kind: string) {
    setModal(kind);
    setText("");
    setName("");
    setUrl("");
    setDate(localDay());
    setNumbers({ reads: 0, followers: 0, comments: 0, revenue: 0 });
  }
  return (
    <section className="collection-page">
      <PageTitle eyebrow="PUBLISH & GROW" title="投稿与运营" />
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="page-tabs wrap-tabs">
          <TabsTrigger value="submit">投稿准备</TabsTrigger>
          <TabsTrigger value="handoff">平台投稿</TabsTrigger>
          <TabsTrigger value="schedule">
            更新计划 {due.length > 0 && `(${due.length})`}
          </TabsTrigger>
          <TabsTrigger value="metrics">连载数据</TabsTrigger>
          <TabsTrigger value="feedback">编辑反馈</TabsTrigger>
          <TabsTrigger value="documents">签约资料</TabsTrigger>
        </TabsList>
      </Tabs>
      {tab === "handoff" ? (
        <PublishingHandoff
          key={props.novel.id}
          novel={props.novel}
          platform={p.platform}
          chapterId={props.chapter.id}
        />
      ) : tab === "submit" ? (
        <>
          <div className="submission-checklist">
            {[
              ["作品简介", !!props.novel.synopsis.trim()],
              ["全书大纲", !!props.novel.outline.trim()],
              [
                "开头三章正文",
                props.novel.chapters.slice(0, 3).filter((c) => c.content.trim())
                  .length === 3,
              ],
            ].map(([label, done]) => (
              <div key={String(label)}>
                <span className={done ? "ready-marker" : "pending-marker"} />
                <span>{label}</span>
                <small>{done ? "已准备" : "待补充"}</small>
              </div>
            ))}
          </div>
          <div className="official-links">
            <span>平台官方资料</span>
            <a
              href="https://fanqienovel.com/writer/zone/"
              target="_blank"
              rel="noreferrer"
            >
              番茄作家专区
              <ExternalLink size={12} />
            </a>
            <a href="https://write.qq.com/" target="_blank" rel="noreferrer">
              阅文作家专区
              <ExternalLink size={12} />
            </a>
            <a
              href="https://www.jjwxc.net/help/index.php?c_id=1"
              target="_blank"
              rel="noreferrer"
            >
              晋江帮助中心
              <ExternalLink size={12} />
            </a>
          </div>
          <p className="form-hint">
            具体投稿与内容要求以平台现行规则为准。这里的建议不自动同步平台政策。
          </p>
          <div className="task-actions">
            <button
              className="button secondary"
              onClick={() =>
                saveDownload(
                  [
                    props.novel.title,
                    "目标平台：" + p.platform,
                    "简介",
                    props.novel.synopsis,
                    "大纲",
                    props.novel.outline,
                    ...props.novel.chapters
                      .slice(0, 3)
                      .flatMap((c) => [c.title, c.content]),
                  ].join("\n\n"),
                  props.novel.title + "-投稿材料.txt",
                  "text/plain;charset=utf-8",
                )
              }
            >
              <Download size={15} />
              导出投稿材料
            </button>
          </div>
          {!online && (
            <>
              <div className="project-fields">
                <Choice
                  label="投稿工具"
                  value={tool}
                  options={Object.keys(toolMap)}
                  onChange={setTool}
                />
              </div>
              <Field
                label="投稿补充要求"
                value={brief}
                onChange={setBrief}
                maxLength={1500}
              />
              <TaskPanel
                {...props}
                tool={toolMap[tool as keyof typeof toolMap]}
                input={brief}
              />
            </>
          )}
        </>
      ) : tab === "schedule" ? (
        <>
          <div className="collection-tools">
            <span>
              {due.length ? `${due.length} 项待完成或已逾期` : "暂无到期任务"}
            </span>
            <button className="button primary" onClick={() => begin("plan")}>
              <Plus size={15} />
              新增更新计划
            </button>
          </div>
          <p className="form-hint">
            页面打开期间显示到期提醒；关闭应用后不发送后台通知。
          </p>
          <div className="plan-list">
            {[...p.plans]
              .sort((a, b) => a.date.localeCompare(b.date))
              .map((plan) => (
                <div className="plan-row" key={plan.id}>
                  <Checkbox
                    aria-label={"完成更新 " + plan.date}
                    checked={plan.done}
                    onCheckedChange={(done) =>
                      props.updateProject({
                        plans: p.plans.map((x) =>
                          x.id === plan.id ? { ...x, done: done === true } : x,
                        ),
                      })
                    }
                  />
                  <div>
                    <strong>
                      {props.novel.chapters.find((c) => c.id === plan.chapterId)
                        ?.title || "章节已删除"}
                    </strong>
                    <small>
                      {plan.date} · {plan.words.toLocaleString()} 字
                    </small>
                  </div>
                  <span
                    className={
                      plan.done
                        ? "genre-tag"
                        : plan.date < today
                          ? "warning-tag"
                          : "genre-tag"
                    }
                  >
                    {plan.done
                      ? "已完成"
                      : plan.date < today
                        ? "已逾期"
                        : plan.date === today
                          ? "今日计划"
                          : "待更新"}
                  </span>
                  <button
                    title="删除计划"
                    className="icon-button"
                    aria-label={"删除计划 " + plan.date}
                    onClick={() =>
                      props.updateProject({
                        plans: p.plans.filter((x) => x.id !== plan.id),
                      })
                    }
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
          </div>
        </>
      ) : tab === "metrics" ? (
        <>
          <div className="collection-tools">
            <span>手动录入的每日数据</span>
            <button className="button primary" onClick={() => begin("metric")}>
              <Plus size={15} />
              记录数据
            </button>
          </div>
          <div className="stat-band">
            <div>
              <span>记录天数</span>
              <strong>{p.metrics.length}</strong>
            </div>
            <div>
              <span>累计记录收入</span>
              <strong>
                ¥{p.metrics.reduce((s, m) => s + m.revenue, 0).toFixed(2)}
              </strong>
            </div>
            <div>
              <span>最近收藏数</span>
              <strong>
                {[...p.metrics].sort((a, b) => b.date.localeCompare(a.date))[0]
                  ?.followers ?? "—"}
              </strong>
            </div>
          </div>
          <div className="table-scroll">
            <Table>
              <TableHeader>
                <TableRow>
                  {["日期", "阅读量", "收藏数", "评论数", "当日收入", ""].map(
                    (t, i) => (
                      <TableHead key={i}>{t}</TableHead>
                    ),
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {[...p.metrics]
                  .sort((a, b) => b.date.localeCompare(a.date))
                  .map((m) => (
                    <TableRow key={m.id}>
                      <TableCell>{m.date}</TableCell>
                      <TableCell>{m.reads}</TableCell>
                      <TableCell>{m.followers}</TableCell>
                      <TableCell>{m.comments}</TableCell>
                      <TableCell>¥{m.revenue.toFixed(2)}</TableCell>
                      <TableCell>
                        <button
                          title="删除数据"
                          aria-label={"删除数据 " + m.date}
                          className="icon-button"
                          onClick={() =>
                            props.updateProject({
                              metrics: p.metrics.filter((x) => x.id !== m.id),
                            })
                          }
                        >
                          <Trash2 size={14} />
                        </button>
                      </TableCell>
                    </TableRow>
                  ))}
              </TableBody>
            </Table>
          </div>
        </>
      ) : tab === "feedback" ? (
        <>
          <div className="collection-tools">
            <span>编辑建议与修改记录</span>
            <button
              className="button primary"
              onClick={() => begin("feedback")}
            >
              <Plus size={15} />
              添加反馈
            </button>
          </div>
          {p.feedback.map((f) => (
            <article className="feedback-row" key={f.id}>
              <div className="inline-heading">
                <strong>{f.platform}</strong>
                <small>{f.date}</small>
                <button
                  title="删除反馈"
                  aria-label={"删除反馈 " + f.date}
                  className="icon-button"
                  onClick={() =>
                    props.updateProject({
                      feedback: p.feedback.filter((x) => x.id !== f.id),
                    })
                  }
                >
                  <Trash2 size={14} />
                </button>
              </div>
              <p>{f.content}</p>
            </article>
          ))}
        </>
      ) : (
        <>
          <div className="collection-tools">
            <span>签约资料索引</span>
            <button
              className="button primary"
              onClick={() => begin("document")}
            >
              <Plus size={15} />
              添加资料
            </button>
          </div>
          {p.documents.map((d) => (
            <article className="feedback-row" key={d.id}>
              <div className="inline-heading">
                <strong>{d.name}</strong>
                <button
                  title="删除资料索引"
                  aria-label={"删除资料 " + d.name}
                  className="icon-button"
                  onClick={() =>
                    props.updateProject({
                      documents: p.documents.filter((x) => x.id !== d.id),
                    })
                  }
                >
                  <Trash2 size={14} />
                </button>
              </div>
              <p>{d.notes}</p>
              {safeDocumentUrl(d.url) && (
                <a
                  className="text-link"
                  href={safeDocumentUrl(d.url)!}
                  target="_blank"
                  rel="noreferrer"
                >
                  打开资料链接
                  <ExternalLink size={14} />
                </a>
              )}
            </article>
          ))}
        </>
      )}
      <Dialog open={!!modal} onOpenChange={(v) => !v && setModal("")}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {
                {
                  plan: "更新计划",
                  metric: "连载数据",
                  feedback: "编辑反馈",
                  document: "签约资料",
                }[modal]
              }
            </DialogTitle>
            <DialogDescription>{props.novel.title}</DialogDescription>
          </DialogHeader>
          <form
            className="form-stack"
            onSubmit={(e) => {
              e.preventDefault();
              const id = crypto.randomUUID();
              if (modal === "plan")
                props.updateProject({
                  plans: [
                    ...p.plans,
                    { id, date, chapterId, words, done: false },
                  ],
                });
              if (modal === "metric")
                props.updateProject({
                  metrics: [
                    ...p.metrics.filter((m) => m.date !== date),
                    { id, date, ...numbers },
                  ],
                });
              if (modal === "feedback") {
                if (!text.trim()) return;
                props.updateProject({
                  feedback: [
                    { id, date, platform: name || p.platform, content: text },
                    ...p.feedback,
                  ],
                });
              }
              if (modal === "document") {
                if (!name.trim()) return;
                if (url && !safeDocumentUrl(url)) {
                  toast.error("请输入有效的 HTTP 或 HTTPS 链接");
                  return;
                }
                props.updateProject({
                  documents: [{ id, name, url, notes: text }, ...p.documents],
                });
              }
              setModal("");
              toast.success("记录已保存");
            }}
          >
            {modal !== "document" && (
              <label>
                记录日期
                <input
                  aria-label="记录日期"
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </label>
            )}
            {modal === "plan" ? (
              <>
                <ReferenceChoice
                  label="计划章节"
                  value={chapterId}
                  options={props.novel.chapters.map((c, i) => ({
                    id: c.id,
                    label: `${i + 1}. ${c.title}`,
                  }))}
                  onChange={setChapterId}
                />
                <label>
                  更新字数
                  <input
                    type="number"
                    min={0}
                    max={100000}
                    required
                    value={words}
                    onChange={(e) => setWords(+e.target.value)}
                  />
                </label>
              </>
            ) : modal === "metric" ? (
              <>
                {[
                  ["reads", "阅读量"],
                  ["followers", "收藏数"],
                  ["comments", "评论数"],
                  ["revenue", "当日收入"],
                ].map(([key, label]) => (
                  <label key={key}>
                    {label}
                    <input
                      aria-label={label}
                      type="number"
                      min={0}
                      step={key === "revenue" ? "0.01" : "1"}
                      required
                      value={numbers[key as keyof typeof numbers]}
                      onChange={(e) =>
                        setNumbers({ ...numbers, [key]: +e.target.value })
                      }
                    />
                  </label>
                ))}
              </>
            ) : (
              <>
                <label>
                  {modal === "feedback" ? "平台或编辑" : "资料名称"}
                  <input
                    required={modal === "document"}
                    aria-label={
                      modal === "feedback" ? "平台或编辑" : "资料名称"
                    }
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </label>
                {modal === "document" && (
                  <label>
                    资料链接
                    <input
                      type="url"
                      aria-label="资料链接"
                      value={url}
                      onChange={(e) => setUrl(e.target.value)}
                      placeholder="可选：网盘或在线文档地址"
                    />
                  </label>
                )}
                <Field
                  label={modal === "feedback" ? "反馈内容" : "资料备注"}
                  rows={5}
                  value={text}
                  onChange={setText}
                />
              </>
            )}
            <button className="button primary" type="submit">
              保存记录
            </button>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
