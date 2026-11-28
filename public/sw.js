// Raya's Moments service worker: lets the app open fast and install on a phone.
// The album itself always comes fresh from the network when there is one.
const SHELL = "rm-shell-v7", PICS = "rm-pics-v1";
const FILES = ["/", "/app.js", "/upload.js", "/manifest.webmanifest", "/icon.svg", "/icon-192.png"];

self.addEventListener("install", (e) => { e.waitUntil(caches.open(SHELL).then((c) => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== SHELL && k !== PICS).map((k) => caches.delete(k)))));
  self.clients.claim();
});

async function trim(cache, max) { const ks = await cache.keys(); for (let i = 0; i < ks.length - max; i++) await cache.delete(ks[i]); }

self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  if (u.pathname.startsWith("/tony/") || u.pathname.startsWith("/api/") || u.pathname.startsWith("/cdn-cgi/")) return;
  // Small copies of photos never change: keep a few hundred for instant scrolling.
  if (/^\/media\/[a-z0-9]+\/(thumb|display)$/.test(u.pathname)) {
    e.respondWith(caches.open(PICS).then(async (c) => {
      const hit = await c.match(e.request); if (hit) return hit;
      const r = await fetch(e.request);
      if (r.ok && r.status === 200) { c.put(e.request, r.clone()); trim(c, 600); }
      return r;
    }));
    return;
  }
  if (u.pathname.startsWith("/media/")) return; // videos and originals stream straight through
  // App shell: network first, cached copy when offline.
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok) { const copy = r.clone(); caches.open(SHELL).then((c) => c.put(e.request.mode === "navigate" ? "/" : e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request.mode === "navigate" ? "/" : e.request)));
});
