const cacheName = 'sassygame-after-dark-v3';
const shell = ['./', './index.html', './style.css', './ui.js', './player.js', './app.js', './data.js',
  './manifest.webmanifest', './assets/icon.svg', './assets/logo.svg', './assets/icon-192.png', './assets/icon-512.png', './assets/oxblood-silk.webp'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(shell)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => (key.startsWith('sassygame-after-dark-') || key.startsWith('sassygame-copper-')) && key !== cacheName)
    .map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(fetch(request).catch(async () => {
    const cached = await caches.match(request, { ignoreSearch: true });
    if (cached) return cached;
    if (request.mode === 'navigate') return caches.match('./index.html');
    return Response.error();
  }));
});