import type { Chapter } from "./workspace";

// Only official author portals; these are not manuscript-upload API endpoints.
export const publishingPlatforms = [
  {
    id: "fanqie",
    name: "番茄小说",
    url: "https://fanqienovel.com/writer/zone/",
  },
  { id: "yuewen", name: "起点 / 阅文", url: "https://write.qq.com/" },
  { id: "qimao", name: "七猫小说", url: "https://zhushou.qimao.com/" },
] as const;

export function defaultPublishingPlatform(platform: string) {
  if (/起点|阅文/.test(platform)) return "yuewen";
  if (/七猫/.test(platform)) return "qimao";
  return "fanqie";
}

export function manuscriptText(chapters: Pick<Chapter, "title" | "content">[]) {
  return chapters
    .filter((c) => c.content.trim())
    .map((c) => `${c.title}\n\n${c.content}`)
    .join("\n\n\n")
    .replace(/\r\n?/g, "\n");
}

export function manuscriptFilename(title: string) {
  const safe = title
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_")
    .replace(/[. ]+$/g, "")
    .slice(0, 80);
  return `墨文-${safe || "未命名作品"}-稿件.txt`;
}
