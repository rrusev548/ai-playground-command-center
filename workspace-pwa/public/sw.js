const CACHE = 'aw-shell-v1';
self.addEventListener('install', event =>
  event.waitUntil(
    caches
      .open(CACHE)
      .then(c => c.addAll(['./offline.html', './icon.svg', './manifest.json']))
      .then(() => self.skipWaiting())
  )
);
self.addEventListener('activate', event =>
  event.waitUntil(
    caches
      .keys()
      .then(keys =>
        Promise.all(
          keys
            .filter(k => k.startsWith('aw-shell-') && k !== CACHE)
            .map(k => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  )
);
self.addEventListener('fetch', event => {
  const u = new URL(event.request.url);
  if (
    event.request.method === 'GET' &&
    event.request.mode === 'navigate' &&
    u.origin === self.location.origin &&
    !u.search &&
    !u.pathname.startsWith('/api/')
  )
    event.respondWith(
      fetch(event.request).catch(() => caches.match('./offline.html'))
    );
});
