import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "dist/**",
    "docs/**",
    "desktop-dist/**",
    "release/**",
    "work/**",
    "next-env.d.ts",
  ]),
  // Sandboxed Electron preload and the main process are CommonJS entry points.
  {
    files: ["desktop/*.cjs"],
    rules: { "@typescript-eslint/no-require-imports": "off" },
  },
  // Local cover previews run in Electron without a Next image server.
  {
    files: [
      "app/page.tsx",
      "components/book-cover-editor.tsx",
      "components/workspace-views.tsx",
    ],
    rules: { "@next/next/no-img-element": "off" },
  },
  {
    files: ["components/ui/**/*.{ts,tsx}", "hooks/use-mobile.ts"],
    rules: {
      // These files are vendored verbatim from shadcn@4.17.0. Keep the
      // registry source intact while applying the stricter rules to Site code.
      "@typescript-eslint/no-unused-vars": "off",
      "react-hooks/purity": "off",
      "react-hooks/set-state-in-effect": "off",
    },
  },
]);

export default eslintConfig;
