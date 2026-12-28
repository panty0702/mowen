import { coverPath } from "./edition";

export const coverPresets = [
  { id: "xianxia", name: "国风仙侠" },
  { id: "xuanhuan", name: "东方玄幻" },
  { id: "modern-romance", name: "都市言情" },
  { id: "historical-romance", name: "古风言情" },
  { id: "mystery", name: "悬疑推理" },
  { id: "scifi", name: "科幻未来" },
  { id: "post-apocalypse", name: "末世冒险" },
  { id: "pastoral", name: "田园治愈" },
].map((preset) => ({ ...preset, image: coverPath(preset.id) }));

export type CoverPreset = (typeof coverPresets)[number];
