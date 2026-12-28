import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo = fileURLToPath(new URL("../", import.meta.url));
export default defineConfig({
  root: path.join(repo, "online"),
  base: "./",
  publicDir: false,
  plugins: [react()],
  define: { __MOWEN_ONLINE__: "true" },
  resolve: { alias: { "@": repo } },
  css: { postcss: repo },
  worker: { format: "es" },
  build: {
    outDir: path.join(repo, "docs/app"),
    emptyOutDir: true,
    license: { fileName: "renderer-licenses.md" },
    chunkSizeWarningLimit: 900,
  },
});
