const CACHE = 'itzarrow-trophy-tracker-v7';
const scope = self.registration.scope;
const SHELL = ['./', './index.html', './styles.css?v=7', './app.js?v=7', './sync.js?v=7', './manifest.webmanifest?v=4', './apple-touch-icon.png', './icon-192.png', './icon-512.png'];
const shellUrls = new Set(SHELL.map(file => new URL(file, scope).href));
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL.map(file => new Request(new URL(file, scope), {cache:'reload'})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(Promise.all([
    caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('itzarrow-trophy-tracker-') && key !== CACHE).map(key => caches.delete(key)))),
    self.clients.claim()
  ]));
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || !event.request.url.startsWith(scope)) return;
  const isNavigation = event.request.mode === 'navigate';
  if (!isNavigation && !shellUrls.has(event.request.url)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const response = await fetch(event.request, {cache:'no-cache'});
      if (response.ok) await cache.put(event.request, response.clone());
      return response;
    } catch (error) {
      return (await cache.match(event.request)) || (isNavigation && await cache.match(new URL('./index.html',scope))) || Response.error();
    }
  })());
});
