import { useMemo } from "react";
import { Download, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import type { Finding } from "@/lib/lab-corpus";
import type { Term } from "@/lib/vocabulary";
import { exportCloud } from "@/lib/word-export";
import { CloudWords, useCloudLayout } from "./cloud-graph";

export function CompareCloud({
  rows,
  selected,
  pick,
  hasDraft,
  sample,
}: {
  rows: Finding[];
  selected: string;
  pick: (row: Finding) => void;
  hasDraft: boolean;
  sample: boolean;
}) {
  const { list, byWord } = useMemo(() => {
    const byWord = new Map(rows.map((r) => [r.word, r]));
    const list: Term[] = rows.map((r) => ({
      word: r.word,
      count: r.count.refs,
      documents: r.count.docs,
      score: r.score,
      category: "其他",
    }));
    return { list, byWord };
  }, [rows]);
  const layout = useCloudLayout(list, "score", 52, 0.34);
  const places = layout.places.map((p, i) => ({
    ...p,
    color: !hasDraft
      ? ["#176953", "#266658", "#308071"][i % 3]
      : byWord.get(p.term.word)?.count.drafts
        ? ["#50759a", "#356185", "#345375"][i % 3]
        : ["#a14127", "#ba593d", "#954526"][i % 3],
  }));
  return (
    <section className="wl-cloud" aria-label="用词对比云图">
      <div className="wl-row">
        <small>字号随推荐分数变化 · 最多 52 词</small>
        <div className="wl-actions">
          <button
            className="wl-icon"
            title="重新排布"
            aria-label="重新排布对比云图"
            onClick={() => layout.setSeed((s) => s + 1)}
          >
            <RefreshCw size={14} />
          </button>
          <button
            className="wl-icon"
            title="下载对比云图"
            aria-label="下载对比云图 PNG"
            disabled={!places.length}
            onClick={() =>
              exportCloud(
                places,
                layout.box.width,
                layout.box.height,
                "墨文-用词对比" + (sample ? "-AI预写示例" : ""),
              ).catch(() => toast.error("图片导出失败"))
            }
          >
            <Download size={15} />
          </button>
        </div>
      </div>
      <CloudWords
        label="选择对比词查看原文"
        layout={{ ...layout, places }}
        selected={selected}
        onPick={(word) => {
          const row = byWord.get(word);
          if (row) pick(row);
        }}
        caption={(t) =>
          t.word +
          " · 参考 " +
          t.count +
          " 次" +
          (hasDraft
            ? " · 正文 " + byWord.get(t.word)?.count.drafts + " 次"
            : "")
        }
      />
      {hasDraft && (
        <div className="wl-cloud-key">
          <span>正文未用</span>
          <span>正文已用</span>
        </div>
      )}
    </section>
  );
}
