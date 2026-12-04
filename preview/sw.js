/* Medusa Guardian — offline cache for the static site. */
const CACHE = "mg-shell-v3";
const BASE = self.location.pathname.replace(/sw\.js$/, "");

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((c) =>
      c.addAll([
        BASE,
        BASE + "index.html",
        BASE + "manifest.webmanifest",
        BASE + "icons/icon-192.png",
        BASE + "icons/icon-512.png",
      ]).catch(() => undefined)
    )
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(
    (async () => {
      try {
        const fresh = await fetch(req);
        const copy = fresh.clone();
        caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => undefined);
        return fresh;
      } catch {
        const hit = await caches.match(req);
        if (hit) return hit;
        if (req.mode === "navigate") {
          const shell = await caches.match(BASE + "index.html") || await caches.match(BASE);
          if (shell) return shell;
        }
        throw new Error("offline");
      }
    })()
  );
});
