// Site olarak kurulduğunda internetsiz açılması için: önce ağ, olmazsa kopya.
const C = 'ajanda-v1', F = ['./', 'native.js', 'fonts.css', 'manifest.webmanifest'];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(F)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const k = r.clone(); e.waitUntil(caches.open(C).then(c => c.put(e.request, k))); } return r; }, () => caches.match(e.request, { ignoreSearch: true })));
});
