// Service worker: lets the installed app open offline.
// - App files: network first, so you always get the newest version when online (and it's saved
//   for later); offline, the saved copy is used.
// - The DM Sans font (Google Fonts): the saved copy first, refreshed in the background.
// When adding a file to the app, add it to APP_FILES so it's available offline from the first visit.

const CACHE = 'budgety-v2';
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

const APP_FILES = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/screens.css',
  'css/styles.css',
  'css/tokens.css',
  'css/win95.css',
  'assets/images/apple-touch-icon.png',
  'assets/images/icon-192.png',
  'assets/images/icon-512.png',
  'assets/images/icon-maskable-512.png',
  'assets/images/icon.svg',
  'js/actions.js',
  'js/app.js',
  'js/categorise.js',
  'js/charts.js',
  'js/csv.js',
  'js/data.js',
  'js/dates.js',
  'js/edit-actions.js',
  'js/esc.js',
  'js/grid-overlay.js',
  'js/money.js',
  'js/ops.js',
  'js/plan.js',
  'js/recurring.js',
  'js/share.js',
  'js/stats.js',
  'js/store.js',
  'js/track.js',
  'js/ui-state.js',
  'js/ui.js',
  'js/views/bills.js',
  'js/views/edit-dialogs.js',
  'js/views/home.js',
  'js/views/import-dialog.js',
  'js/views/more.js',
  'js/views/plan.js',
  'js/views/spending.js',
  'js/views/txn-dialog.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(APP_FILES))
      .then(() => self.skipWaiting()),
  );
});

// Remove caches from older versions of this service worker.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  );
});

async function networkFirst(request) {
  try {
    const response = await fetch(request);
    if (response.ok) {
      const copy = response.clone();
      caches.open(CACHE).then((cache) => cache.put(request, copy));
    }
    return response;
  } catch {
    const cached = await caches.match(request, { ignoreSearch: true });
    if (cached) return cached;
    // Offline page loads (any #/tab) fall back to the app's page.
    if (request.mode === 'navigate') return caches.match('index.html');
    return Response.error();
  }
}

async function fontCacheFirst(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request);
  const fresh = fetch(request).then((response) => {
    if (response.ok || response.type === 'opaque') cache.put(request, response.clone());
    return response;
  });
  if (cached) {
    fresh.catch(() => {});
    return cached;
  }
  return fresh;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (FONT_HOSTS.includes(url.hostname)) {
    event.respondWith(fontCacheFirst(request));
    return;
  }
  if (url.origin !== self.location.origin) return;
  event.respondWith(networkFirst(request));
});
