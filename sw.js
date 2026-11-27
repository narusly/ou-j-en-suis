// Service worker : l'appli s'ouvre même sans réseau, et les affiches déjà vues restent en cache.
const VERSION = 'v1.0.0';
const SHELL_CACHE = `shell-${VERSION}`;
const IMG_CACHE = 'covers-v1';
const IMG_MAX = 400;
const IMG_HOSTS = ['s4.anilist.co', 'static.tvmaze.com'];
const SHELL = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './manifest.webmanifest',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL_CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('shell-') && k !== SHELL_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) {
    event.respondWith(shell(req, event));
  } else if (IMG_HOSTS.includes(url.hostname)) {
    event.respondWith(cover(req));
  }
  // Les API (AniList, TVmaze) passent toujours par le réseau.
});

// Fichiers de l'appli : réponse immédiate depuis le cache, mise à jour en arrière-plan.
async function shell(req, event) {
  const cache = await caches.open(SHELL_CACHE);
  const key = req.mode === 'navigate' ? './index.html' : req;
  const cached = await cache.match(key, { ignoreSearch: true });
  const network = fetch(req)
    .then((res) => {
      if (res.ok && !res.redirected) cache.put(key, res.clone());
      return res;
    })
    .catch(() => null);
  if (cached) {
    event.waitUntil(network);
    return cached;
  }
  const res = await network;
  return res || new Response('Hors ligne', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}

// Affiches : cache d'abord, réseau sinon.
async function cover(req) {
  const cache = await caches.open(IMG_CACHE);
  const hit = await cache.match(req.url);
  if (hit) return hit;
  try {
    const res = await fetch(req.url, { mode: 'cors', credentials: 'omit' });
    if (res.ok) {
      await cache.put(req.url, res.clone());
      trim(cache);
    }
    return res;
  } catch (e) {
    try {
      return await fetch(req);
    } catch (e2) {
      return new Response('', { status: 504 });
    }
  }
}

async function trim(cache) {
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - IMG_MAX; i++) await cache.delete(keys[i]);
}
