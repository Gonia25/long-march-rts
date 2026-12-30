/* Offline cache for the Long March PWA. Runtime-caches hashed Vite assets. */
const CACHE_NAME = "long-march-shell-v4-living";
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

// A returning player can open a different workshop or train a new unit.
// Those small icons may never have been requested during the online match.
async function cachePortraits(cache) {
  const portraits = [
    "civilian", "civilian_f", "clubman", "scout", "slinger", "shaman", "scorpion", "spiked_ram_cart",
    "dwelling", "supply_outpost", "home_base", "granary_silo", "farm_plot", "palisade_wall",
    "sling_grounds", "war_camp", "cartwright_pit", "timber_yard", "sanctuary", "deer", "sheep",
    "food", "water", "wood", "stone", "gold", "copper",
  ];
  await Promise.allSettled(portraits.map((id) => cache.add(scoped(`./assets/age1/portraits/${id}.webp`))));
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const urls = [
        scoped("./"),
        // A previous deployment may still have fresh HTTP-cache headers.
        // Always pair this install with the current HTML and its module graph.
        new Request(scoped("./index.html"), { cache: "no-cache" }),
        scoped("./manifest.webmanifest"),
        scoped("./icons/icon-192.png"),
        scoped("./icons/icon-512.png"),
        scoped("./icons/apple-touch-icon.png"),
        ...DATA_FILES.map((file) => scoped(`./data/${file}`)),
      ];
      await cache.addAll(urls);
      await Promise.all([cacheEntryModules(cache), cachePortraits(cache)]);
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
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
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
        if (response.ok && new URL(request.url).origin === self.location.origin) {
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
