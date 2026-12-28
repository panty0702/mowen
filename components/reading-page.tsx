import {
  memo,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
} from "react";
import { toast } from "sonner";
import { snippetAt, type Snippet, type TextPiece } from "@/lib/reading-text";
import type { Excerpt } from "@/lib/creative-library";

function rangeFor(root: HTMLElement, start: number, size: number) {
  const range = document.createRange();
  const nodes = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let base = 0;
  while (nodes.nextNode()) {
    const node = nodes.currentNode;
    const end = base + (node.textContent?.length ?? 0);
    if (start >= base && start < end) range.setStart(node, start - base);
    if (start + size <= end) {
      range.setEnd(node, start + size - base);
      return range;
    }
    base = end;
  }
}
function textSelection(node: HTMLElement) {
  const selection = window.getSelection();
  if (!selection || !selection.rangeCount || selection.isCollapsed) return;
  const range = selection.getRangeAt(0);
  if (
    !node.contains(range.startContainer) ||
    !node.contains(range.endContainer)
  )
    return;
  // A single uninterrupted pre-wrap text flow means Range offsets map back to
  // the original UTF-16 string even across marks and paragraph breaks.
  const prefix = range.cloneRange();
  prefix.selectNodeContents(node);
  prefix.setEnd(range.startContainer, range.startOffset);
  const start = prefix.toString().length;
  return snippetAt(
    node.textContent ?? "",
    start,
    start + range.toString().length,
  );
}

const Lines = memo(function Lines({ pieces }: { pieces: TextPiece[] }) {
  return (
    <>
      {pieces.map((p, i) => {
        if (!p.item && !p.word && !p.candidate) return p.text;
        const kinds = [
          p.item ? "rd-saved" : "",
          p.word ? "rd-word" : "",
          p.candidate ? "rd-candidate" : "",
        ].join(" ");
        return (
          <mark key={p.start} data-piece={i} className={kinds}>
            {p.text}
          </mark>
        );
      })}
    </>
  );
});
export function ReadingPage({
  base,
  pieces,
  onChoose,
  onRead,
  focus,
  seek,
  size,
  title,
  first,
}: {
  base: number;
  pieces: TextPiece[];
  onChoose: (s: Snippet) => void;
  onRead: (e: Excerpt) => void;
  focus?: Snippet;
  seek?: number;
  size: number;
  title: string;
  first: boolean;
}) {
  const prose = useRef<HTMLDivElement>(null);
  const paper = useRef<HTMLElement>(null);
  const choose = useEffectEvent(() => {
    const range = prose.current && textSelection(prose.current);
    if (!range) return;
    if (range.text.length > 1000) {
      toast.error("一条摘录最多 1000 个字符，请缩短选区。", {
        id: "long-excerpt",
      });
      return;
    }
    onChoose({ ...range, start: range.start + base });
  });
  useEffect(() => {
    let timer: number | undefined;
    function readSelection() {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => choose(), 120);
    }
    document.addEventListener("selectionchange", readSelection);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("selectionchange", readSelection);
    };
  }, []);
  useLayoutEffect(() => {
    if (paper.current) paper.current.scrollTop = 0;
  }, [base]);
  useLayoutEffect(() => {
    const frame = paper.current;
    const node = prose.current;
    if (!frame || !node) return;
    const at = focus?.start ?? seek;
    if (at === undefined || at < base) return;
    const range = rangeFor(node, at - base, focus?.text.length ?? 1);
    if (!range) return;
    function reveal() {
      if (!range || !frame) return;
      const box = range.getBoundingClientRect();
      const view = frame.getBoundingClientRect();
      const drawer = frame
        .closest(".rd-body")
        ?.querySelector(".rd-visible")
        ?.getBoundingClientRect();
      const bottom =
        drawer && drawer.top > view.top
          ? Math.min(view.bottom, drawer.top)
          : view.bottom;
      if (!focus || box.top < view.top + 10 || box.bottom > bottom - 10)
        frame.scrollTop +=
          box.top - view.top - (focus ? (bottom - view.top) * 0.22 : 22);
    }
    reveal();
    const observer = new ResizeObserver(reveal);
    observer.observe(frame);
    const canPaint =
      focus && typeof Highlight !== "undefined" && CSS.highlights;
    if (canPaint) CSS.highlights.set("mowen-reading", new Highlight(range));
    return () => {
      observer.disconnect();
      if (canPaint) CSS.highlights.delete("mowen-reading");
    };
  }, [base, focus, pieces, seek, size]);
  return (
    <article
      className="rd-paper"
      aria-label="原文阅读区"
      ref={paper}
      tabIndex={0}
    >
      <div className="rd-column">
        {first && (
          <header>
            <h2>{title}</h2>
            <span />
          </header>
        )}
        <div
          className="rd-prose"
          ref={prose}
          style={{ fontSize: size }}
          onClick={(event) => {
            if (!window.getSelection()?.isCollapsed) return;
            const mark = (event.target as Element).closest("mark[data-piece]");
            if (!mark) return;
            const piece = pieces[Number(mark.getAttribute("data-piece"))];
            if (piece.item) onRead(piece.item);
            else if (piece.candidate || piece.word)
              onChoose((piece.candidate ?? piece.word)!);
          }}
        >
          <Lines pieces={pieces} />
        </div>
      </div>
    </article>
  );
}
