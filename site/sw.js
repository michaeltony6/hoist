/* Keeps Hoist playable without a connection. tools/stamp.cjs writes the version, which changes with every release. */
const V = 'b818558b', CACHE = 'hoist-' + V, Q = '?v=' + V;
const CORE = ['./', 'style.css' + Q, 'match.js' + Q, 'scene.js' + Q, 'game.js' + Q, 'places.json' + Q, 'icon.svg', 'manifest.webmanifest'];

self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(keys => Promise.all(keys.filter(k => k.startsWith('hoist-') && k !== CACHE).map(k => caches.delete(k))))
  .then(() => self.clients.claim())));

async function keep(request, response) {
  if (response.ok) await (await caches.open(CACHE)).put(request, response.clone());
  return response;
}
self.addEventListener('fetch', e => {
  const { request } = e, url = new URL(request.url);
  if (request.method !== 'GET') return;
  if (request.mode === 'navigate') { // the page itself: newest first, saved copy when offline
    e.respondWith(fetch(request).then(r => r.ok && url.pathname === new URL('./', location).pathname ? keep('./', r) : r).catch(async () => (await caches.match('./')) || Response.error()));
  } else if (url.origin === location.origin || /^fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) { // versioned files, flags, fonts: saved copy first
    e.respondWith(caches.match(request).then(hit => hit || fetch(request).then(r => keep(request, r))));
  }
});
