import { useEffect, useMemo, useRef, useState } from "react";
import {
  Cloud,
  ChevronDown,
  Download,
  RefreshCw,
  SlidersHorizontal,
} from "lucide-react";
import { toast } from "sonner";
import { packCloud, cloudFont, shades } from "@/lib/cloud-layout";
import type { Category, Term } from "@/lib/vocabulary";
import { exportCloud } from "@/lib/word-export";

export type Filter = Category | "全部";
export type Metric = "score" | "count";
export const categories = Object.keys(shades) as Category[];

export function CategoryTag({ category }: { category: Category }) {
  return (
    <span className="wc-tag" style={{ color: shades[category][0] }}>
      {category}
    </span>
  );
}

export function CloudGraph({
  list,
  selected,
  onPick,
  metric,
  onMetric,
  limit,
  category,
  onCategory,
  onSettings,
  children,
}: {
  list: Term[];
  selected: string;
  onPick: (word: string) => void;
  metric: Metric;
  onMetric: (metric: Metric) => void;
  limit: number;
  category: Filter;
  onCategory: (cat: Filter) => void;
  onSettings: () => void;
  children?: React.ReactNode;
}) {
  const layout = useCloudLayout(list, metric, limit);
  const { places, box, setSeed } = layout;
  return (
    <section className="wc-card wc-graph" aria-label="关键词云">
      <div className="wc-card-head">
        <h2>
          <Cloud />
          关键词云
        </h2>
        <div className="wc-tools">
          <label className="wc-select" title="词云中字号越大，所选指标越高">
            <select
              aria-label="词云权重"
              value={metric}
              onChange={(e) => onMetric(e.target.value as Metric)}
            >
              <option value="score">综合权重</option>
              <option value="count">出现频次</option>
            </select>
            <ChevronDown />
          </label>
          <button
            title="重新排布"
            aria-label="重新排布"
            disabled={!places.length}
            onClick={() => setSeed((s) => s + 1)}
          >
            <RefreshCw />
          </button>
          <button
            title="分词与显示设置"
            aria-label="分词与显示设置"
            onClick={onSettings}
          >
            <SlidersHorizontal />
          </button>
          <button
            title="下载词云 PNG"
            aria-label="下载词云 PNG"
            disabled={!places.length}
            onClick={() =>
              exportCloud(places, box.width, box.height).catch(() =>
                toast.error("图片导出失败"),
              )
            }
          >
            <Download />
          </button>
        </div>
      </div>
      <CloudWords layout={layout} selected={selected} onPick={onPick}>
        {children}
      </CloudWords>
      <div className="wc-legend" role="group" aria-label="按词性筛选词云和词表">
        {categories.map((c) => (
          <button
            key={c}
            onClick={() => onCategory(category === c ? "全部" : c)}
            aria-pressed={category === c}
            data-dim={category !== "全部" && category !== c}
            title={category === c ? "取消筛选" : "只看" + c}
          >
            <i style={{ background: shades[c][1] }} />
            {c}
          </button>
        ))}
      </div>
    </section>
  );
}

export function useCloudLayout(
  list: Term[],
  metric: Metric,
  limit: number,
  spacing = 0,
) {
  const target = useRef<HTMLDivElement>(null);
  const [seed, setSeed] = useState(0);
  const [box, setBox] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const el = target.current!;
    const ro = new ResizeObserver(() => {
      const width = el.clientWidth,
        height = el.clientHeight;
      setBox((prev) =>
        prev.width === width && prev.height === height
          ? prev
          : { width, height },
      );
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const places = useMemo(() => {
    if (!box.width || !list.length) return [];
    const ctx = document.createElement("canvas").getContext("2d")!;
    return packCloud(
      list.slice(0, limit),
      box.width,
      box.height,
      seed,
      metric,
      (word, weight) => {
        ctx.font = weight + " 100px " + cloudFont;
        return ctx.measureText(word).width / 100 + spacing;
      },
    );
  }, [box, seed, metric, list, limit, spacing]);

  return { target, box, setSeed, places };
}
export function CloudWords({
  layout,
  label = "选择词语查看原文",
  selected,
  onPick,
  caption,
  children,
}: {
  layout: ReturnType<typeof useCloudLayout>;
  label?: string;
  selected: string;
  onPick: (word: string) => void;
  caption?: (t: Term) => string;
  children?: React.ReactNode;
}) {
  const { target, places } = layout;
  return (
    <div className="wc-canvas" ref={target} role="group" aria-label={label}>
      {children ||
        places.map((p) => (
          <button
            key={p.term.word}
            type="button"
            className="wc-word"
            title={
              caption
                ? caption(p.term)
                : p.term.word +
                  " · " +
                  p.term.category +
                  " · " +
                  p.term.count +
                  " 次"
            }
            aria-pressed={selected === p.term.word}
            onClick={() => onPick(p.term.word)}
            style={{
              left: p.x,
              top: p.y,
              width: p.width,
              height: p.height,
              color: p.color,
              fontFamily: cloudFont,
              fontSize: p.size,
              fontWeight: p.weight,
              writingMode: p.vertical ? "vertical-rl" : "horizontal-tb",
            }}
          >
            {p.term.word}
          </button>
        ))}
    </div>
  );
}
