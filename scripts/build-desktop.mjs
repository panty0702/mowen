import { build } from "vite";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readFile, writeFile } from "node:fs/promises";
const root = fileURLToPath(new URL("../", import.meta.url));
await build({ configFile: path.join(root, "desktop/vite.config.mjs") });
await build({
  configFile: false,
  publicDir: false,
  resolve: { alias: { "@": root } },
  build: {
    outDir: path.join(root, "desktop-dist"),
    emptyOutDir: false,
    license: { fileName: "backend-licenses.md" },
    ssr: path.join(root, "desktop/backend.ts"),
    rollupOptions: { output: { format: "cjs", entryFileNames: "backend.cjs" } },
  },
  ssr: { noExternal: true },
});

// The worker and CSS bundles also contain libraries that Vite may not list
// in the renderer's module graph. Include their original notices explicitly.
const notices = [
  ["墨文 / Mowen", "LICENSE"],
  ["Renderer", "desktop-dist/renderer/renderer-licenses.md"],
  ["Backend", "desktop-dist/backend-licenses.md"],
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
  notices.map(
    async ([name, file]) =>
      "## " +
      name +
      "\n\n" +
      (await readFile(path.join(root, file), "utf8")).trim(),
  ),
);
await writeFile(
  path.join(root, "desktop-dist/THIRD-PARTY-NOTICES.txt"),
  sections.join("\n\n") + "\n",
);
