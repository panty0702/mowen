"use client";
import { useCallback, useLayoutEffect, useRef } from "react";

// Mirror the textarea's typography so wrapped lines and Chinese text have the
// same caret position without inserting markup into the author's manuscript.
function caretLine(element: HTMLTextAreaElement, mirror: HTMLDivElement) {
  const style = getComputedStyle(element);
  for (const property of [
    "box-sizing",
    "font-family",
    "font-size",
    "font-weight",
    "font-style",
    "font-variant",
    "line-height",
    "letter-spacing",
    "word-spacing",
    "text-indent",
    "text-align",
    "text-transform",
    "tab-size",
    "direction",
    "padding-top",
    "padding-right",
    "padding-bottom",
    "padding-left",
    "border-top-width",
    "border-right-width",
    "border-bottom-width",
    "border-left-width",
    "border-style",
    "white-space",
    "word-break",
    "overflow-wrap",
  ])
    mirror.style.setProperty(property, style.getPropertyValue(property));
  mirror.style.width = `${element.getBoundingClientRect().width}px`;
  mirror.textContent = element.value.slice(0, element.selectionStart);
  const marker = document.createElement("span");
  marker.textContent = element.value.slice(element.selectionStart) || ".";
  mirror.appendChild(marker);
  const lineHeight =
    parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 2.25;
  return {
    top:
      element.getBoundingClientRect().top +
      marker.offsetTop -
      element.scrollTop,
    height: lineHeight,
  };
}

export function useManuscriptEditor({
  content,
  documentKey,
  layoutKey,
  ready,
}: {
  content: string;
  documentKey: string;
  layoutKey: string;
  ready: boolean;
}) {
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const mirrorRef = useRef<HTMLDivElement | null>(null);
  const frame = useRef<number | null>(null);
  const follow = useRef(false);
  const composing = useRef(false);
  const update = useCallback(() => {
    const element = editorRef.current,
      scroll = scrollRef.current;
    if (!element || !scroll) return;
    const previousScroll = scroll.scrollTop;
    element.style.height = "0px";
    element.style.height = `${Math.max(520, element.scrollHeight)}px`;
    element.scrollTop = 0;
    scroll.scrollTop = previousScroll;
    if (!follow.current || composing.current) return;
    follow.current = false;
    if (
      document.activeElement !== element ||
      element.selectionStart !== element.selectionEnd
    )
      return;
    if (!mirrorRef.current) {
      const mirror = document.createElement("div");
      mirror.setAttribute("aria-hidden", "true");
      Object.assign(mirror.style, {
        position: "fixed",
        top: "0",
        left: "0",
        visibility: "hidden",
        pointerEvents: "none",
        height: "auto",
      });
      document.body.appendChild(mirror);
      mirrorRef.current = mirror;
    }
    const caret = caretLine(element, mirrorRef.current);
    const rect = scroll.getBoundingClientRect();
    const viewport = window.visualViewport;
    const top = Math.max(rect.top, viewport?.offsetTop || 0);
    const bottom = Math.min(
      rect.bottom,
      viewport ? viewport.offsetTop + viewport.height : window.innerHeight,
    );
    const height = bottom - top;
    if (height < caret.height * 3) return;
    const center = caret.top + caret.height / 2;
    if (center > top + height * 0.68 || center < top + height * 0.18) {
      scroll.scrollTop += center - (top + height * 0.52);
    }
  }, []);
  const schedule = useCallback(() => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      frame.current = null;
      update();
    });
  }, [update]);
  useLayoutEffect(() => {
    follow.current = false;
    composing.current = false;
  }, [documentKey]);
  useLayoutEffect(() => {
    update();
  }, [content, documentKey, layoutKey, ready, update]);
  useLayoutEffect(() => {
    const scroll = scrollRef.current;
    if (!scroll) return;
    const resize = () => {
      follow.current = document.activeElement === editorRef.current;
      schedule();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(scroll);
    window.visualViewport?.addEventListener("resize", resize);
    return () => {
      observer.disconnect();
      window.visualViewport?.removeEventListener("resize", resize);
    };
  }, [ready, layoutKey, schedule]);
  useLayoutEffect(
    () => () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      mirrorRef.current?.remove();
    },
    [],
  );
  return {
    editorRef,
    scrollRef,
    inputEvents: {
      onInput: () => {
        follow.current = true;
        schedule();
      },
      onCompositionStart: () => {
        composing.current = true;
      },
      onCompositionEnd: () => {
        composing.current = false;
        follow.current = true;
        schedule();
      },
      onKeyUp: (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
        if (
          [
            "ArrowUp",
            "ArrowDown",
            "ArrowLeft",
            "ArrowRight",
            "Home",
            "End",
            "PageUp",
            "PageDown",
          ].includes(event.key) &&
          !event.shiftKey
        ) {
          follow.current = true;
          schedule();
        }
      },
    },
  };
}
