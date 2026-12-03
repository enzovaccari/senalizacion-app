const V = 'senal-v67';
const FILES = ['./', 'index.html', 'app.js', 'catalogo.js', 'dnv.js', 'dibujos.js', 'dxf.js', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png', 'https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js', 'earcut.js', 'DNV.ttf', 'inf.js', 'informativas.js', 'mapa.js', 'geo.js', 'importar.js', 'laminas.js', 'plantillas_lam.js', 'escudo.js', 'ejes/cajas.json', 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js', 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
const MAPAS = 'senal-mapas', EJES = 'senal-ejes';   // ejes de las rutas: se guardan aparte para tenerlos sin internet aunque se actualice la app
   // fondos del mapa guardados para ver sin internet (no se borran al actualizar la app)
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V && k !== MAPAS && k !== EJES).map(k => caches.delete(k)))).then(() => self.clients.claim())));
// Red primero (para recibir actualizaciones), y si no hay señal, lo guardado.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || e.request.url.includes('/api/')) return;
  if (/\/ejes\/r\d+\.json/.test(e.request.url)) {
    e.respondWith(caches.open(EJES).then(c => fetch(e.request).then(n => { if (n.ok) c.put(e.request.url, n.clone()); return n; }).catch(() => c.match(e.request.url))));
    return;
  }
  // fondos del mapa: primero lo guardado; lo que se ve con internet queda guardado para después
  if (/tile\.openstreetmap\.org|server\.arcgisonline\.com/.test(e.request.url)) {
    e.respondWith(caches.open(MAPAS).then(c => c.match(e.request.url).then(r => r || fetch(e.request).then(n => { c.put(e.request.url, n.clone()); return n; }))));
    return;
  }
  e.respondWith(fetch(e.request).then(r => { const cp = r.clone(); caches.open(V).then(c => c.put(e.request, cp)); return r; })
    .catch(() => caches.match(e.request, {ignoreSearch: true}).then(r => r || caches.match('index.html'))));
});
