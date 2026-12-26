import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";

/** Bundles the standalone Node.js server (`server/index.ts`) into `dist-server/index.mjs` with zero npm runtime deps. */
export default defineConfig({
  publicDir: false,
  build: {
    ssr: fileURLToPath(new URL("./server/index.ts", import.meta.url)),
    outDir: "dist-server",
    emptyOutDir: true,
    target: "node20",
    rolldownOptions: {
      external: [/^node:/],
      output: {
        entryFileNames: "index.mjs",
      },
    },
  },
  ssr: {
    noExternal: true,
  },
});
