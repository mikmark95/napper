const prefix = 'ninna-shell-' + self.registration.scope + '-';
const cacheName = prefix + 'DEV';
const assets = ['./', './index.html', './styles.css', './app.mjs', './model.mjs', './icons.mjs', './folder.mjs', './clock.mjs',
  './vendor/timepicker-ui/index.mjs', './vendor/timepicker-ui/main.css', './manifest.webmanifest', './icons/app-192.png', './icons/app-512.png'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName)
    .then(cache => cache.addAll(assets.map(asset => new Request(asset, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith(prefix) && key !== cacheName)
    .map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  if (request.mode === 'navigate') {
    event.respondWith(caches.open(cacheName).then(cache => cache.match('./index.html')).then(page => page ?? fetch(request)));
    return;
  }
  event.respondWith(caches.open(cacheName).then(cache => cache.match(request)).then(asset => asset ?? fetch(request)));
});
