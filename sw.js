// modo offline: guarda o jogo no aparelho. Online, sempre busca a versão mais nova primeiro.
const CACHE = 'tombo-party-v1';
const FILES = ['./', 'index.html', 'manifest.json', 'thumb.jpg', 'og-image.png', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png', 'js/three.module.min.js', 'js/main.js', 'js/chars.js', 'js/maps.js', 'js/physics.js', 'js/bots.js', 'js/input.js', 'js/audio.js', 'js/toon.js'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).catch(() => {})); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const same = new URL(req.url).origin === self.location.origin;
  e.respondWith(fetch(req, same ? { cache: 'no-store' } : {}).then(res => { if (res && (res.ok || res.type === 'opaque')) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); } return res; }).catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match('index.html'))));
});
