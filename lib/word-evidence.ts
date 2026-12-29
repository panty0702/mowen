import type { Term } from "./vocabulary";
import { sceneLink } from "./word-scenes";
import { wikiLink } from "./reading-guides";
import { lessonSource } from "./reading-authority";

export const selectionRoot = "https://github.com/panty0702/mowen/blob/v0.6.0/";
export const frequencyNote = selectionRoot + "vendor/wordfreq-zh.md";
export function termSource(term: Term) {
  const info = term.selection,
    head = info?.head || term.word;
  switch (info?.reference) {
    case "scene":
      return { label: "墨文场景词 · AI 预写", url: sceneLink(head) };
    case "cue":
      return {
        label: "墨文选词线索 · AI 预写",
        url: selectionRoot + "lib/writing-cues.ts",
      };
    case "guide":
      return { label: "墨文研读笔记 · AI 预写", url: lessonSource(head) };
    case "community":
      return { label: "维基词典 · 社区词条", url: wikiLink(head) };
    default:
      return {
        label: info?.manual ? "用户归类" : "本机规则",
        url:
          selectionRoot +
          (info ? "lib/word-selection.ts" : "lib/vocabulary.ts"),
      };
  }
}
