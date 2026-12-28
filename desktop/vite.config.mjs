import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../", import.meta.url));
export default defineConfig({
  root: path.join(root, "desktop"),
  publicDir: path.join(root, "public"),
  plugins: [react()],
  optimizeDeps: { exclude: ["jieba-wasm"] },
  worker: { format: "es" },
  resolve: { alias: { "@": root } },
  css: { postcss: path.join(root, "postcss.config.mjs") },
  build: {
    outDir: path.join(root, "desktop-dist/renderer"),
    emptyOutDir: true,
    license: { fileName: "renderer-licenses.md" },
  },
});
