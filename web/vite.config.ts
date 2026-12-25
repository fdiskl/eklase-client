import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

/** Big, rarely used files the service worker keeps only once they're used instead of downloading on install. */
const LAZY = [/^\/assets\/FilePreview-/, /^\/assets\/pdf\.worker/, /^\/assets\/(nunito|atkinson|literata|jetbrains|playpen)-/];

/** Writes dist/sw.js from sw/sw.js with this build's file list (production builds only). */
function serviceWorker(): Plugin {
  let outDir = "dist";
  return {
    name: "service-worker",
    apply: "build",
    configResolved: (c) => void (outDir = c.build.outDir),
    closeBundle() {
      const walk = (dir: string): string[] =>
        readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(join(dir, d.name)) : [join(dir, d.name)]));
      const files = walk(join(outDir, "assets")).map((f) => "/" + relative(outDir, f).split("\\").join("/")).sort();
      const precache = files.filter((f) => !LAZY.some((re) => re.test(f)));
      const version = createHash("sha256")
        .update(files.join("\n"))
        .update(readFileSync(join(outDir, "index.html")))
        .digest("hex")
        .slice(0, 12);
      const src = readFileSync(fileURLToPath(new URL("./sw/sw.js", import.meta.url)), "utf8")
        .replace("__VERSION__", version)
        .replace("__FILES__", JSON.stringify(files))
        .replace("__PRECACHE__", JSON.stringify(precache));
      writeFileSync(join(outDir, "sw.js"), src);
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), serviceWorker()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  server: {
    proxy: {
      "/api": `http://127.0.0.1:${process.env.API_PORT || 3000}`,
    },
  },
});
