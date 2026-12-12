/* LOCOBOTS service worker — template filled by scripts/gen-sw.mjs.

   FULL-OFFLINE strategy (the wozzle model): every file of the build is
   PRECACHED at install — after the app is installed the game never needs
   the network, so nothing can interrupt play.

   - navigation (index.html): network-FIRST with a timeout — a refresh gets
     the newest build whenever the network answers; the copy is the offline
     fallback (5 s, so an offline start never hangs);
   - everything else (hashed assets, gfx, fonts, icons): cache-FIRST from
     this version's cache, network only on a cache miss;
   - one cache per build (`locobots-<BUILD>`), old caches removed on activate
     — the two versions never mix files.
   All URLs are relative to this file — works at any address / subfolder. */
const BUILD = '__BUILD__';
const CACHE_PREFIX = 'locobots-';
const CACHE = CACHE_PREFIX + BUILD;
const ASSETS = __PRECACHE__;
const SHELL = './index.html';
const NAVIGATION_TIMEOUT_MS = 5000;

self.addEventListener('install', (event) => {
  // a version installs in full or not at all; then it takes over open pages
  event.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(removeOldCaches().then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (!/^https?:$/.test(url.protocol) || url.origin !== self.location.origin) return;
  const buildIdentity = new URL('./build.json', self.registration.scope);
  event.respondWith(request.mode === 'navigate' ? networkFirst(request)
    : url.pathname === buildIdentity.pathname ? networkFirstBuild(request) : cacheFirst(request));
});

async function precache() {
  const cache = await caches.open(CACHE);
  await cache.addAll(ASSETS.map((url) => new Request(url, { cache: 'reload' })));
}

async function removeOldCaches() {
  const names = await caches.keys();
  await Promise.all(
    names.filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE).map((name) => caches.delete(name)),
  );
}

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

async function networkFirst(request) {
  const cache = await caches.open(CACHE);
  try {
    const response = await withTimeout(fetch(request, { cache: 'no-store' }), NAVIGATION_TIMEOUT_MS);
    if (response.ok && response.type === 'basic') cache.put(SHELL, response.clone());
    return response;
  } catch (error) {
    const cached = await cache.match(SHELL);
    if (cached) return cached;
    throw error;
  }
}

// The build stamp must bypass the old worker's precache to detect a newer
// deployment. Keep a single canonical cached copy for offline starts.
async function networkFirstBuild(request) {
  const cache = await caches.open(CACHE);
  try {
    const response = await withTimeout(fetch(request, { cache: 'no-store' }), NAVIGATION_TIMEOUT_MS);
    if (response.ok && response.type === 'basic') await cache.put('./build.json', response.clone());
    return response;
  } catch (error) {
    const cached = await cache.match('./build.json');
    if (cached) return cached;
    throw error;
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(request, { ignoreSearch: true });
  if (hit) return hit;
  const response = await fetch(request);
  if (response.ok && response.type === 'basic') cache.put(request, response.clone());
  return response;
}
