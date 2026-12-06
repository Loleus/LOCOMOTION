/* LOCOBOTS service worker — offline-first */
/* v2: navigations/index.html are NETWORK-FIRST — the old cache-first
   policy served a stale index.html forever, so every refresh loaded the
   previous build (the game always looked one round behind). Immutable
   hashed assets stay cache-first. */
const CACHE = 'locobots-v6';
const CORE = ['./', './index.html', './manifest.webmanifest'];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  // NAVIGATION + index.html: NETWORK-FIRST — a refresh must always get the
  // newest build; fall back to the cache only when offline.
  if (e.request.mode === 'navigate' || url.pathname === '/' || url.pathname.endsWith('index.html') || url.pathname.endsWith('sw.js')) {
    e.respondWith(
      fetch(e.request)
        .then((res) => {
          if (res && res.status === 200 && res.type === 'basic') {
            const clone = res.clone();
            caches.open(CACHE).then((c) => c.put(e.request, clone));
          }
          return res;
        })
        .catch(() => caches.match(e.request).then((h) => h || caches.match('./')))
    );
    return;
  }
  // GFX (tiles/robots/ground): NETWORK-FIRST — versioned URLs (?v=) are
  // always fresh on the server, so never serve an old copy from cache;
  // the cache is only the offline fallback. Hashed build assets and icons
  // stay cache-first: they are immutable per build.
  if (url.pathname.includes('/gfx/')) {
    e.respondWith(
      fetch(e.request)
        .then((res) => {
          if (res && res.status === 200 && res.type === 'basic') {
            const clone = res.clone();
            caches.open(CACHE).then((c) => c.put(e.request, clone));
          }
          return res;
        })
        .catch(() => caches.match(e.request))
    );
    return;
  }
  e.respondWith(
    caches.match(e.request).then((hit) => {
      return (
        hit ||
        fetch(e.request).then((res) => {
          if (res && res.status === 200 && res.type === 'basic') {
            const clone = res.clone();
            caches.open(CACHE).then((c) => c.put(e.request, clone));
          }
          return res;
        })
      );
    })
  );
});
