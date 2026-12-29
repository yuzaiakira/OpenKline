import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const root = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const outputDirectory = process.env.OPENKLINE_DOCS_OUTDIR ?? "dist";
const base = process.env.OPENKLINE_DOCS_BASE ?? "/";

export default defineConfig({
  base,
  plugins: [react()],
  resolve: {
    dedupe: ["react", "react-dom", "openkline"],
    preserveSymlinks: true,
  },
  server: { fs: { allow: [root] } },
  preview: { strictPort: true },
  build: {
    outDir: outputDirectory,
    emptyOutDir: true,
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules/react") || id.includes("node_modules/scheduler")) return "react-runtime";
          if (id.includes("node_modules/openkline") || id.includes("node_modules/@openkline/widget")) return "openkline-engine";
          return undefined;
        },
      },
    },
  },
});
