// Site sürümünün internetsiz çalışması için. Aşağıdaki satırı build.mjs doldurur.
const V = '7899c98318c9', F = ["./","ags-ek-oturumlar.ics","ags-program.ics","fonts.css","fonts/caveat-latin-700-normal.woff2","fonts/caveat-latin-ext-700-normal.woff2","fonts/nunito-latin-400-normal.woff2","fonts/nunito-latin-600-normal.woff2","fonts/nunito-latin-700-normal.woff2","fonts/nunito-latin-800-normal.woff2","fonts/nunito-latin-ext-400-normal.woff2","fonts/nunito-latin-ext-600-normal.woff2","fonts/nunito-latin-ext-700-normal.woff2","fonts/nunito-latin-ext-800-normal.woff2","icon-180.png","icon-192.png","icon-512.png","icon-maskable.png","manifest.webmanifest","native.js"];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(F.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.endsWith('.ics')) return;
  e.respondWith(caches.open(V).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
