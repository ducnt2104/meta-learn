const SHELL_CACHE = 'metalearn-shell-v3';
const SHELL_URLS = ['/', '/index.html', '/icon.svg', '/manifest.webmanifest'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL_URLS).catch(() => {}))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== SHELL_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // ALL /api/* requests (including /api/system/status, /api/system/events SSE,
  // /api/bootstrap, /api/admin/*, /api/public/*) ALWAYS bypass Service Worker cache (network-only)
  if (
    url.pathname === '/api' ||
    url.pathname.startsWith('/api/') ||
    url.pathname === '/api/system/status' ||
    url.pathname === '/api/system/events'
  ) {
    return;
  }

  // Never cache AudioWorklet script stale across upgrades — network-first with cache fallback
  if (url.pathname === '/audio-dsp.worklet.js') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(SHELL_CACHE).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req))
    );
    return;
  }

  // Static assets (.wasm, .js, .css, fonts, icons): cache-first, NEVER cache HTML fallbacks!
  if (/\.(?:js|mjs|css|wasm|woff2?|ttf|svg|png|jpg|webp|webmanifest)$/i.test(url.pathname)) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) {
          const cachedCt = (cached.headers.get('content-type') || '').toLowerCase();
          if (!cachedCt.startsWith('text/html')) {
            return cached;
          }
        }
        return fetch(req).then((res) => {
          const ct = (res.headers.get('content-type') || '').toLowerCase();
          if (res && res.ok && !ct.startsWith('text/html')) {
            const copy = res.clone();
            caches.open(SHELL_CACHE).then((cache) => cache.put(req, copy));
          }
          return res;
        });
      })
    );
    return;
  }

  // SPA navigation requests: network-first, fallback to cached index.html
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).catch(() =>
        caches.match('/index.html').then((cached) => cached || caches.match('/'))
      )
    );
  }
});

// Background Sync notification to open clients to flush IndexedDB submission_queue
self.addEventListener('sync', (event) => {
  if (event.tag === 'sync-exam-submissions') {
    event.waitUntil(
      self.clients.matchAll({ includeUncontrolled: true, type: 'window' }).then((clients) => {
        for (const client of clients) {
          client.postMessage({ type: 'FLUSH_SUBMISSION_QUEUE' });
        }
      })
    );
  }
});
