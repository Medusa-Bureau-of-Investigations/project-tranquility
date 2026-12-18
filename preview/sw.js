/* Medusa Guardian — offline cache for the static site. */
const CACHE = "mg-shell-v18-0-12-preview";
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
  event.waitUntil((async () => {
    const keys = await caches.keys();
    const hadOld = keys.some((k) => k !== CACHE);
    await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
    // Old pages have no controllerchange reload. Force a navigation so one
    // refresh (which finds this worker) is enough to pick up a new build.
    if (hadOld) {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      await Promise.all(windows.map((c) => c.navigate(c.url).catch(() => undefined)));
    }
  })());
});

function isHtmlRequest(req, url) {
  if (req.mode === "navigate") return true;
  const path = url.pathname;
  if (path.endsWith("/index.html") || path.endsWith("/") ) return true;
  if (path + "/" === BASE || path === BASE.replace(/\/$/, "")) return true;
  const accept = req.headers.get("accept") || "";
  return accept.includes("text/html");
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // App downloads go straight to the network (never cached).
  if (/\.apk$/i.test(url.pathname)) return;
  // Never cache audio or Range responses: a partial 206 stored as a full file plays as static.
  const audio = req.destination === "audio" || /\.(mp3|wav|ogg|m4a|aac)(\?|$)/i.test(url.pathname);
  if (audio || req.headers.get("range")) {
    event.respondWith(fetch(req, { cache: "no-store" }));
    return;
  }
  event.respondWith((async () => {
    const html = isHtmlRequest(req, url);
    try {
      const fresh = await fetch(req, html ? { cache: "no-store" } : undefined);
      if (fresh.ok && fresh.status === 200 && !fresh.headers.get("content-range")) {
        const copy = fresh.clone();
        caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => undefined);
      }
      return fresh;
    } catch {
      const hit = await caches.match(req);
      if (hit) return hit;
      if (html) {
        const shell = await caches.match(BASE + "index.html") || await caches.match(BASE);
        if (shell) return shell;
      }
      throw new Error("offline");
    }
  })());
});
