/* Service worker for hanif-2000.github.io: lets the site be installed and opened offline.

   - Pages, CSS, JS and JSON: network first, so a visitor who is online never sees an old copy;
     the cached copy is only used when the network fails.
   - Images and fonts: cache first (their file names change when their content does).
   - Nothing cross-origin is cached except Google Fonts. Analytics beacons and the npm
     download counts always go to the network.

   VERSION is written by scripts/build_i18n.py from the site's files. A new version makes the
   browser install this worker again and drop the previous cache. */
const VERSION = 'f26b2d4347ab';
const CACHE = 'site-' + VERSION;
const OFFLINE = '/offline.html';
const CORE = [
  '/', '/work/', '/open-source/', '/reviews/', OFFLINE,
  '/assets/site.css', '/assets/oss.js', '/assets/pwa.js',
  '/assets/avatar.webp', '/assets/hanif.webp', '/assets/favicon.png', '/assets/icon-192.png',
  '/manifest.webmanifest',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => Promise.all(CORE.map((url) => cache.add(new Request(url, { cache: 'reload' })).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('site-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];
const isImage = (url) => /\.(png|jpe?g|webp|gif|svg|ico)$/i.test(url.pathname);

async function put(request, response) {
  // A redirected response cannot be replayed for a navigation, so it is not kept.
  if (response && !response.redirected && (response.ok || response.type === 'opaque')) {
    const cache = await caches.open(CACHE);
    await cache.put(request, response.clone());
  }
  return response;
}

async function networkFirst(request, fallbackUrl) {
  try {
    return await put(request, await fetch(request));
  } catch (err) {
    const cached = await caches.match(request, { ignoreSearch: true });
    if (cached) return cached;
    if (fallbackUrl) {
      const offline = await caches.match(fallbackUrl);
      if (offline) return offline;
    }
    throw err;
  }
}

async function cacheFirst(request) {
  const cached = await caches.match(request);
  return cached || put(request, await fetch(request));
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  const sameOrigin = url.origin === self.location.origin;

  if (!sameOrigin) {
    if (FONT_HOSTS.includes(url.hostname)) event.respondWith(cacheFirst(request));
    return; // everything else cross-origin goes straight to the network
  }
  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request, OFFLINE));
  } else if (isImage(url)) {
    event.respondWith(cacheFirst(request));
  } else {
    event.respondWith(networkFirst(request));
  }
});
