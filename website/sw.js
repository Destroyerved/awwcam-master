// The web app used to live at this address, and now lives in app/. A phone that installed it back
// then still opens this address, so this small worker replaces the old one. It removes the old
// app's files and, without internet, sends the phone on to app/, which works offline by itself.
// The website doesn't register it: only browsers that had the old app get it.
const DOORWAY = 'awwcam-doorway';
const PAGE = `<!doctype html><meta charset="utf-8"><title>Awwcam</title><script>location.replace('app/' + location.search)</script>`;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(DOORWAY).then((cache) =>
      cache.put('doorway', new Response(PAGE, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }))
    )
  );
});

// The old app asks for this when someone presses "Reload" on its "New version ready" message. Until
// then it keeps its files, so a photo in progress is never lost.
self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((names) =>
      Promise.all(
        names
          // The new app has caches too. Their names end with its own address, so they stay.
          .filter((name) => (name.startsWith('workbox-') && name.endsWith(self.registration.scope)) || name.startsWith('google-fonts-'))
          .map((name) => caches.delete(name))
      )
    )
  );
});

self.addEventListener('fetch', (event) => {
  const { pathname } = new URL(event.request.url);
  const home = new URL(self.registration.scope).pathname;
  if (event.request.mode !== 'navigate' || (pathname !== home && pathname !== `${home}index.html`)) return;
  event.respondWith(fetch(event.request).catch(() => caches.match('doorway', { cacheName: DOORWAY })));
});
