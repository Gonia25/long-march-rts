/* Offline cache for the Long March PWA. Runtime-caches hashed Vite assets. */
const CACHE_NAME = "long-march-shell-v1";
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
];

function scoped(path) {
  return new URL(path, self.registration.scope).toString();
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const urls = [
        scoped("./"),
        scoped("./index.html"),
        scoped("./manifest.webmanifest"),
        scoped("./icons/icon-192.png"),
        scoped("./icons/icon-512.png"),
        scoped("./icons/apple-touch-icon.png"),
        ...DATA_FILES.map((file) => scoped(`./data/${file}`)),
      ];
      await cache.addAll(urls);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)));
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
      const cached = await cache.match(request);
      if (cached !== undefined) return cached;
      try {
        const response = await fetch(request);
        if (response.ok && new URL(request.url).origin === self.location.origin) {
          cache.put(request, response.clone());
        }
        return response;
      } catch (error) {
        if (request.mode === "navigate") {
          const fallback = await cache.match(scoped("./index.html"));
          if (fallback !== undefined) return fallback;
        }
        throw error;
      }
    })(),
  );
});
