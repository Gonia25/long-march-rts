import { createHash } from "node:crypto";
import { cpSync, createReadStream, existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
import { audioCachePath } from "./src/audio/catalog";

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
      // Vite marks JSON module imports with ?import. Leave those requests to
      // its module transformer, while ordinary data fetches stay raw JSON.
      server.middlewares.use((req, res, next) => {
        if (new URLSearchParams((req.url ?? "").split("?")[1]).has("import")) return next();
        serveDataMiddleware(req, res, next);
      });
    },
    configurePreviewServer(server) {
      server.middlewares.use(serveDataMiddleware);
    },
    closeBundle() {
      const out=path.join(repoRoot,"dist");
      cpSync(dataDir, path.join(out, "data"), { recursive: true });
      // Vite fingerprints the app, but public/ and data/ keep stable names.
      // A new shell must include the same worker, roster and art as the app.
      const hash=createHash("sha256");
      const files=readdirSync(out,{recursive:true,encoding:"utf8"}).sort();
      const precache:string[]=[];
      for(const file of files) {
        const key=file.split(path.sep).join("/");
        if(!statSync(path.join(out,file)).isFile() || key.endsWith(".map"))continue;
        if(!/^(assets\/|data\/|fonts\/|index\.html$|sw\.js$)/.test(key))continue;
        hash.update(key).update(readFileSync(path.join(out,file)));
        if(key==="assets/eras/masonry.webp" || key==="assets/eras/portraits.webp" || /^(fonts\/.*\.woff2|assets\/age1\/(regions\/.*\.webp|portraits\/.*\.webp|rail\.webp|valley\.webp|buildings\/(craft|timberwork)\.webp|env\/.*\.(jpg|webp)|audio\/hearth\/.*\.mp3|units\/(hearth_.*|deer|boar|wolf)\.glb))$/.test(key)){
          precache.push(audioCachePath(key)+(/\/units\/hearth_scorpion(_court)?\.glb$/.test(key)?"?v=9":/\/units\/hearth_/.test(key)?"?v=8":key.endsWith("/valley.webp")?"?v=6":/\/env\/hearth_/.test(key)?"?v=5":""));
        }
      }
      const sw=path.join(out,"sw.js");
      writeFileSync(sw,readFileSync(sw,"utf8")
        .replace("v5-first-light","v5-"+hash.digest("hex").slice(0,14))
        .replace("/* build assets */[]",JSON.stringify(precache)));
    },
  };
}

export default defineConfig({
  base: BASE,
  optimizeDeps: { include: ["meshoptimizer/simplifier"] },
  plugins: [serveDataFiles()],
  build: {
    target: "es2022",
    sourcemap: false,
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
