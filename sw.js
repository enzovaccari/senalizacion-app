const V = 'senal-v100';
const FILES = ['./', 'index.html', 'app.js', 'catalogo.js', 'dnv.js', 'dibujos.js', 'dxf.js', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png', 'jspdf.umd.min.js', 'earcut.js', 'DNV.ttf', 'inf.js', 'informativas.js', 'mapa.js', 'geo.js', 'importar.js', 'laminas.js', 'laminaMapa.js', 'plantillas_lam.js', 'escudo.js', 'ejes/cajas.json', 'leaflet/leaflet.js', 'leaflet/leaflet.css', 'leaflet/images/layers-2x.png', 'leaflet/images/layers.png', 'leaflet/images/marker-icon-2x.png', 'leaflet/images/marker-icon.png', 'leaflet/images/marker-shadow.png'];
// ejes de todas las rutas (≈ 600 KB): se guardan al instalar, para calcular el Km en cualquier ruta sin internet
const EJES_TODOS = ['ejes/r0.json', 'ejes/r1.json', 'ejes/r10.json', 'ejes/r101.json', 'ejes/r102.json', 'ejes/r104.json', 'ejes/r105.json', 'ejes/r107.json', 'ejes/r108.json', 'ejes/r11.json', 'ejes/r12.json', 'ejes/r13.json', 'ejes/r14.json', 'ejes/r15.json', 'ejes/r16.json', 'ejes/r17.json', 'ejes/r18.json', 'ejes/r19.json', 'ejes/r2.json', 'ejes/r20.json', 'ejes/r200.json', 'ejes/r21.json', 'ejes/r22.json', 'ejes/r23.json', 'ejes/r24.json', 'ejes/r25.json', 'ejes/r26.json', 'ejes/r27.json', 'ejes/r28.json', 'ejes/r29.json', 'ejes/r3.json', 'ejes/r30.json', 'ejes/r31.json', 'ejes/r32.json', 'ejes/r33.json', 'ejes/r34.json', 'ejes/r35.json', 'ejes/r36.json', 'ejes/r39.json', 'ejes/r4.json', 'ejes/r41.json', 'ejes/r42.json', 'ejes/r43.json', 'ejes/r44.json', 'ejes/r45.json', 'ejes/r46.json', 'ejes/r48.json', 'ejes/r49.json', 'ejes/r5.json', 'ejes/r50.json', 'ejes/r51.json', 'ejes/r52.json', 'ejes/r54.json', 'ejes/r55.json', 'ejes/r56.json', 'ejes/r57.json', 'ejes/r6.json', 'ejes/r60.json', 'ejes/r62.json', 'ejes/r63.json', 'ejes/r64.json', 'ejes/r65.json', 'ejes/r66.json', 'ejes/r67.json', 'ejes/r68.json', 'ejes/r69.json', 'ejes/r7.json', 'ejes/r74.json', 'ejes/r75.json', 'ejes/r76.json', 'ejes/r77.json', 'ejes/r78.json', 'ejes/r79.json', 'ejes/r8.json', 'ejes/r80.json', 'ejes/r81.json', 'ejes/r82.json', 'ejes/r86.json', 'ejes/r87.json', 'ejes/r9.json', 'ejes/r90.json', 'ejes/r93.json', 'ejes/r94.json', 'ejes/r95.json', 'ejes/r96.json', 'ejes/r97.json', 'ejes/r99.json'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES))
  .then(() => caches.open(EJES).then(c => Promise.all(EJES_TODOS.map(u => c.match(u).then(r => r || fetch(u).then(n => n.ok && c.put(new URL(u, self.location).href, n)).catch(() => {}))))))
  .then(() => self.skipWaiting())));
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
