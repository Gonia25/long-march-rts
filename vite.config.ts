import { cpSync, createReadStream, existsSync, statSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

const repoRoot = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(repoRoot, "data");
const BASE = "/long-march-rts/";

function contentTypeFor(filePath: string): string {
  if (filePath.endsWith(".json")) return "application/json; charset=utf-8";
  return "application/octet-stream";
}

function serveDataMiddleware(
  req: IncomingMessage,
  res: ServerResponse,
  next: () => void,
): void {
  const rawUrl = req.url ?? "";
  const pathname = rawUrl.split("?")[0] ?? "";
  const prefixes = [`${BASE}data/`, "/data/"];
  const prefix = prefixes.find((p) => pathname.startsWith(p));
  if (prefix === undefined) {
    next();
    return;
  }
  const relative = decodeURIComponent(pathname.slice(prefix.length));
  if (relative.includes("..") || relative.includes("\\") || relative.length === 0) {
    res.statusCode = 400;
    res.end("Bad request");
    return;
  }
  const filePath = path.join(dataDir, relative);
  if (!filePath.startsWith(dataDir) || !existsSync(filePath) || !statSync(filePath).isFile()) {
    res.statusCode = 404;
    res.end("Not found");
    return;
  }
  res.setHeader("Content-Type", contentTypeFor(filePath));
  createReadStream(filePath).pipe(res);
}

function serveDataFiles(): Plugin {
  return {
    name: "serve-and-copy-data",
    configureServer(server) {
      server.middlewares.use(serveDataMiddleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(serveDataMiddleware);
    },
    closeBundle() {
      cpSync(dataDir, path.join(repoRoot, "dist", "data"), { recursive: true });
    },
  };
}

export default defineConfig({
  base: BASE,
  optimizeDeps: { include: ["meshoptimizer/simplifier"] },
  plugins: [serveDataFiles()],
  build: {
    target: "es2022",
    sourcemap: true,
    rollupOptions: {
      input: {
        main: path.join(repoRoot, "index.html"),
        uiPreview: path.join(repoRoot, "ui-preview.html"),
      },
    },
  },
  server: {
    port: 5173,
    strictPort: true,
  },
  preview: {
    port: 4173,
    strictPort: true,
  },
});
