// Produce the static app consumed by Pages, with no server or runtime config.
import { build } from "vite";
import { createHash } from "node:crypto";
import {
  copyFile,
  mkdir,
  readFile,
  readdir,
  rm,
  writeFile,
} from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
const root = fileURLToPath(new URL("../", import.meta.url));
const dir = path.join(root, "docs/app");

await build({ configFile: path.join(root, "online/vite.config.mjs") });
await mkdir(path.join(dir, "covers"), { recursive: true });
const covers = await readdir(path.join(root, "public/covers"));
for (const file of covers.filter((file) => file.endsWith(".png")).sort()) {
  await sharp(path.join(root, "public/covers", file))
    .resize(600, 900, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 87 })
    .toFile(path.join(dir, "covers", file.replace(/\.png$/, ".webp")));
}
await copyFile(
  path.join(root, "public/favicon.svg"),
  path.join(dir, "favicon.svg"),
);

const notices = [
  ["墨文 / Mowen", "LICENSE"],
  ["Renderer", "docs/app/renderer-licenses.md"],
  ["jieba-wasm", "node_modules/jieba-wasm/LICENSE"],
  ["jieba-rs", "vendor/jieba-rs.LICENSE"],
  ["jieba", "vendor/jieba.LICENSE"],
  ["用词对比 / jieba frequency", "vendor/jieba-frequency.md"],
  ["写作选词 / wordfreq 3.1.1 · CC BY-SA 4.0", "vendor/wordfreq-zh.md"],
  ["阅读词典 / Chinese Wiktionary contributors", "vendor/reading-zh.md"],
  ["教育部國語辭典 / CC BY-ND 3.0 TW", "vendor/moe/NOTICE.md"],
  ["OpenCC / 字形检索表", "vendor/opencc.LICENSE"],
  ["wllama / 本机推理", "node_modules/@wllama/wllama/LICENCE"],
  [
    "llama.cpp / 08c00f2becc85024ef5cb4d705e402bf9a65b0a0",
    "vendor/llama.cpp.LICENSE",
  ],
  ["中华古诗词数据库 / chinese-poetry", "vendor/chinese-poetry.LICENSE"],
  ["react-remove-scroll-bar", "vendor/react-remove-scroll-bar.LICENSE"],
  ["Tailwind CSS", "node_modules/tailwindcss/LICENSE"],
  ["tw-animate-css", "node_modules/tw-animate-css/LICENSE"],
  ["shadcn/ui", "vendor/shadcn-tailwind-4.13.0.LICENSE.md"],
];
const sections = await Promise.all(
  notices.map(async ([name, file]) => {
    const text = await readFile(path.join(root, file), "utf8");
    return (
      "## " +
      name +
      "\n\n" +
      text
        .replaceAll("\r\n", "\n")
        .replace(/[ \t]+$/gm, "")
        .trim()
    );
  }),
);
await writeFile(
  path.join(dir, "THIRD-PARTY-NOTICES.txt"),
  sections.join("\n\n") + "\n",
);
await rm(path.join(dir, "renderer-licenses.md"));

// Version and precache only the static files. Nothing is derived from a user profile.
const files = (await readdir(dir, { recursive: true, withFileTypes: true }))
  .filter((entry) => entry.isFile())
  .map((entry) =>
    path
      .relative(dir, path.join(entry.parentPath, entry.name))
      .replaceAll("\\", "/"),
  )
  .sort();
const worker = await readFile(path.join(root, "online/sw.js"), "utf8");
const version = createHash("sha256").update(worker);
let bytes = 0;
for (const file of files) {
  const content = await readFile(path.join(dir, file));
  if (
    file.endsWith(".js") &&
    /\/api\/(ai|cover)|api\.(deepseek|openai)\.com/.test(content.toString())
  ) {
    throw new Error(
      "Found a model endpoint in the public browser bundle: " + file,
    );
  }
  if (file.endsWith(".html") && /(?:href|src)="\//.test(content.toString()))
    throw new Error("Absolute asset path in " + file);
  version.update(file).update(content);
  bytes += content.length;
}
const id = version.digest("hex").slice(0, 16);
if (!worker.includes("__ASSET_LIST__") || !worker.includes("__BUNDLE_ID__"))
  throw new Error("Offline worker placeholders are missing");
await writeFile(
  path.join(dir, "sw.js"),
  worker
    .replace("__BUNDLE_ID__", id)
    .replace('"__ASSET_LIST__"', () => JSON.stringify(JSON.stringify(files))),
);
console.log(
  "Browser edition",
  id,
  files.length,
  "cached files,",
  bytes,
  "bytes",
);
