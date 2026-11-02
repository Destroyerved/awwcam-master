const CACHE_NAME = 'awwcam-shell-v1';
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/icon.svg',
];

const isLocalhost = Boolean(
  self.location.hostname === 'localhost' ||
  self.location.hostname === '[::1]' ||
  self.location.hostname === '127.0.0.1'
);

if (isLocalhost) {
  self.addEventListener('install', () => {
    self.skipWaiting();
  });

  self.addEventListener('activate', (event) => {
    event.waitUntil(
      caches.keys().then((keys) => {
        return Promise.all(keys.map((key) => caches.delete(key)));
      })
    );
    self.clients.claim();
  });

  // On localhost, pass through every request directly to the network without caching
  self.addEventListener('fetch', () => {});
} else {
  // Install: pre-cache core application shell
  self.addEventListener('install', (event) => {
    event.waitUntil(
      caches.open(CACHE_NAME).then((cache) => {
        return cache.addAll(STATIC_ASSETS);
      })
    );
    self.skipWaiting();
  });

  // Activate: clean up older cache versions
  self.addEventListener('activate', (event) => {
    event.waitUntil(
      caches.keys().then((keys) => {
        return Promise.all(
          keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
        );
      })
    );
    self.clients.claim();
  });

  // Fetch: Serve app shell offline without ever caching blob/media/IndexedDB
  self.addEventListener('fetch', (event) => {
    const request = event.request;
    const url = new URL(request.url);

    // Strictly NEVER cache non-GET, blob:, data:, chrome-extension:, or API requests
    if (
      request.method !== 'GET' ||
      url.protocol.startsWith('blob') ||
      url.protocol.startsWith('data') ||
      url.protocol.startsWith('chrome')
    ) {
      return;
    }

    // Network-first for HTML, cache-first for immutable static assets (JS, CSS, fonts, SVG)
    if (request.mode === 'navigate') {
      event.respondWith(
        fetch(request).catch(() => {
          return caches.match('/index.html') || caches.match('/');
        })
      );
      return;
    }

    event.respondWith(
      caches.match(request).then((cachedResponse) => {
        if (cachedResponse) {
          return cachedResponse;
        }

        return fetch(request).then((networkResponse) => {
          // Cache valid static responses (JS/CSS/Fonts/Images)
          if (
            networkResponse &&
            networkResponse.status === 200 &&
            (url.origin === self.location.origin || url.hostname.includes('fonts.g'))
          ) {
            const responseClone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(request, responseClone);
            });
          }
          return networkResponse;
        });
      })
    );
  });
}
