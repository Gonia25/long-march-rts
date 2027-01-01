/* Offline cache for the 18,000 PWA. Runtime-caches hashed Vite assets. */
const CACHE_NAME = "long-march-shell-v5-first-light";
const ART = /* build assets */[];
const DATA_FILES = [
  "ages.json",
  "resources.json",
  "armor_damage_matrix.json",
  "buildings.json",
  "units.json",
  "mercenaries.json",
  "technologies.json",
  "controls.json",
  "civ_bonus_pool.json",
  "civilizations.json",
  "maps.json",
  "modes.json",
  "campaign.json",
  "campaign_historical.json",
];

function scoped(path) {
  return new URL(path, self.registration.scope).toString();
}

// On the first visit the browser requests the entry modules before this
// worker controls the tab. Read their production filenames from Vite's HTML.
async function cacheEntryModules(cache) {
  const index = await cache.match(scoped("./index.html"));
  const html = await index.text();
  const urls = new Set();
  for (const [, path] of html.matchAll(/(?:src|href)=["']([^"']+\.(?:js|css))["']/gi)) {
    const url = scoped(path);
    if (url.startsWith(self.registration.scope)) urls.add(url);
  }
  if (!urls.size) return;
  await cache.addAll([...urls]);
  // The simulation worker and lazy imports are emitted as separate hashed
  // chunks. A fast Play tap can start the worker before clients.claim().
  const chunks = new Set();
  for (const url of urls) {
    if (!url.endsWith(".js")) continue;
    const entry = await cache.match(url);
    const source = await entry.text();
    for (const [, path] of source.matchAll(/["']([\w./-]+\.js)["']/g)) {
      const chunk = path.startsWith("./") ? new URL(path, url).href : scoped(path);
      if (chunk.startsWith(scoped("./assets/")) && !urls.has(chunk)) chunks.add(chunk);
    }
  }
  if (chunks.size) await cache.addAll([...chunks]);
}

// Warm a few requests at a time. Optional art must never block the core
// game on a missing file or limited cache. Avoid downloading voice banks
// for civilizations the player has not selected.
async function cacheArtwork(cache) {
  const queue=ART.slice();
  async function next() {
    for(let file=queue.pop();file;file=queue.pop()){
      const url=scoped("./"+file);
      try {
        if(!(await cache.match(url)))await cache.add(new Request(url,{cache:"no-cache"}));
      } catch { /* Runtime caching retries this file if it is needed. */ }
    }
  }
  await Promise.all([next(),next(),next()]);
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const urls = [
        // A previous deployment may still have fresh HTTP-cache headers.
        // Always pair this install with the current HTML and its module graph.
        new Request(scoped("./index.html"), { cache: "no-cache" }),
        new Request(scoped("./manifest.webmanifest"), { cache: "no-cache" }),
        scoped("./icons/icon-192.png"),
        scoped("./icons/icon-512.png"),
        scoped("./icons/apple-touch-icon.png"),
        ...DATA_FILES.map((file) => new Request(scoped(`./data/${file}`),{cache:"no-cache"})),
      ];
      await cache.addAll(urls);
      await cacheEntryModules(cache);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((key) => key.startsWith("long-march-shell-") && key !== CACHE_NAME)
        .map((key) => caches.delete(key)));
      await self.clients.claim();
      await cacheArtwork(await caches.open(CACHE_NAME));
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || !request.url.startsWith(self.registration.scope) || request.headers.has("range")) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      // Revalidate the game entry point so returning players see new builds.
      // Hash-named assets retain the fast cache-first path and offline support.
      const url = new URL(request.url);
      url.search = "";
      if (request.mode === "navigate" &&
          (url.href === scoped("./") || url.href === scoped("./index.html"))) {
        const key = scoped("./index.html");
        try {
          const response = await fetch(request, { cache: "no-cache" });
          if (response.ok) {
            await cache.put(key, response.clone()).catch(() => {});
            return response;
          }
          return (await cache.match(key)) ?? response;
        } catch (error) {
          const offline = await cache.match(key);
          if (offline) return offline;
          throw error;
        }
      }
      const cached = await cache.match(request);
      if (cached !== undefined) return cached;
      try {
        const response = await fetch(request);
        if (response.ok && response.status===200) {
          event.waitUntil(cache.put(request, response.clone()).catch(() => {}));
        }
        return response;
      } catch (error) {
        // Artwork or sound requested before the worker took control can
        // still be in the browser's HTTP cache on the first offline return.
        if (url.href.startsWith(scoped("./assets/")) || url.href.startsWith(scoped("./fonts/"))) {
          return fetch(request, { cache: "force-cache" });
        }
        if (request.mode === "navigate") {
          const fallback = await cache.match(scoped("./index.html"));
          if (fallback !== undefined) return fallback;
        }
        throw error;
      }
    })(),
  );
});
