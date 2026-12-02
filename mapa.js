// Mapa del proyecto (OpenStreetMap / satélite): cada señal con GPS en su lugar, con su dibujo.
// Se puede arrastrar una señal para corregir su ubicación, abrirla para editar, o verla en Google Maps.
// La librería del mapa (Leaflet) se carga la primera vez que se abre; el fondo del mapa necesita internet.
(() => {
'use strict';
const $ = s => document.querySelector(s);
const LEAF = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/';
let mapa = null, capa = null, ubicar = null;
function cargarLeaflet() {
  if (window.L) return Promise.resolve();
  return new Promise((ok, mal) => {
    const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = LEAF + 'leaflet.css'; document.head.appendChild(css);
    const js = document.createElement('script'); js.src = LEAF + 'leaflet.js'; js.onload = ok; js.onerror = mal; document.head.appendChild(js);
  });
}
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const tieneGps = it => it.lat != null && it.lat !== '' && !isNaN(+it.lat) && it.lon != null && !isNaN(+it.lon);

function armar() {
  const d = document.createElement('dialog'); d.id = 'dMapa'; d.className = 'dmapa';
  d.innerHTML = `<div class="mh"><h3 id="mTit">Mapa del proyecto</h3>
    <button class="ghost" id="mYo">◎ Dónde estoy</button><button class="ghost" id="mAjustar">Ver todas</button><button class="ghost" data-close>Cerrar</button></div>
    <div id="mAviso" class="mAviso" style="display:none"></div><div id="mMapa"></div>`;
  document.body.appendChild(d);
  const st = document.createElement('style');
  st.textContent = `.dmapa{width:98vw;max-width:98vw;height:96vh;max-height:96vh}.dmapa #mMapa{height:calc(96vh - 70px)}
  .dmapa .mAviso{background:#fff3c4;color:#000;padding:8px 14px;font-weight:600}
  .mk{background:none;border:0}.mk svg{filter:drop-shadow(0 1px 2px #0008)}.mk b{position:absolute;left:100%;top:0;font:700 11px system-ui;background:#fff;color:#000;padding:0 3px;border-radius:3px;white-space:nowrap}
  .mpop table{border-collapse:collapse;width:auto}.mpop td,.mpop tr{border:0!important;height:auto!important;padding:1px 8px 1px 0!important;vertical-align:top;background:none!important;font-size:13px}.mpop .row{display:flex;gap:6px;margin-top:8px}.mpop button,.mpop a{border:1px solid #ccc;border-radius:8px;padding:6px 10px;background:#f4f4f4;color:#000;text-decoration:none;font-weight:600}`;
  document.head.appendChild(st);
  d.querySelector('[data-close]').onclick = () => d.close();
  $('#mYo').onclick = () => mapa.locate({setView: true, maxZoom: 17});
  $('#mAjustar').onclick = () => ajustar();
  return d;
}
function ajustar() {
  const pts = []; capa.eachLayer(m => pts.push(m.getLatLng()));
  if (pts.length) mapa.fitBounds(window.L.latLngBounds(pts).pad(0.2), {maxZoom: 17});
}
function dibujar(A) {
  const L = window.L, p = A.proy();
  capa.clearLayers();
  p.items.filter(tieneGps).forEach(it => {
    const s = A.sen(it.cod), pk = it.cod === 'PK';
    const svg = A.svgSen(s, it.val, 34, A.espejo(false, s, it), A.picDe(it), it.lay, it.rot);
    const icon = L.divIcon({className: 'mk', html: svg + `<b>${esc(pk ? 'PK ' + it.val : it.prog)}${it.est ? ' ' + esc(it.est) : ''}</b>`, iconSize: [34, 34], iconAnchor: [17, 17]});
    const m = L.marker([+it.lat, +it.lon], {icon, draggable: true, title: `${it.prog || ''} ${it.cod}`}).addTo(capa);
    const filas = [['Km', it.prog], ['Lado', A.LADOS[it.lado]], ['Señal', it.cod + ' — ' + s.nom], ['Valor', it.cod === 'INF' ? '' : it.val], ['Texto', it.ley], ['Qué hacer', it.est], ['Medidas', it.med], ['Obs.', it.obs]].filter(r => r[1]);
    m.bindPopup(() => `<div class="mpop"><table>${filas.map(([a, b]) => `<tr><td><b>${esc(a)}</b></td><td>${esc(b).replace(/\n/g, '<br>')}</td></tr>`).join('')}</table>
      <div class="row"><button data-ed="${esc(it.id)}">Editar</button><a href="https://www.google.com/maps/search/?api=1&query=${(+it.lat).toFixed(6)},${(+it.lon).toFixed(6)}" target="_blank" rel="noopener">Google Maps</a></div>
      <small style="color:#666">Arrastrá la señal para corregir su ubicación.</small></div>`);
    m.on('dragend', () => { const q = m.getLatLng(); it.lat = +q.lat.toFixed(7); it.lon = +q.lng.toFixed(7); A.save(); A.toast('Ubicación corregida'); });
  });
  const sin = p.items.filter(i => !tieneGps(i)).length;
  $('#mTit').textContent = `Mapa · ${p.items.length - sin} señales ubicadas${sin ? ` · ${sin} sin ubicación` : ''}`;
}
// abre el mapa; si se está editando una señal sin ubicación, tocar el mapa la ubica ahí
window.abrirMapa = async A => {
  const d = $('#dMapa') || armar();
  d.showModal();
  try { await cargarLeaflet(); } catch (e) { d.close(); A.toast('El mapa necesita internet la primera vez'); return; }
  const L = window.L;
  if (!mapa) {
    mapa = L.map('mMapa', {zoomControl: true});
    const osm = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {maxZoom: 19, attribution: '© OpenStreetMap'}).addTo(mapa);
    const sat = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {maxZoom: 19, attribution: 'Imágenes © Esri'});
    L.control.layers({'Mapa (OpenStreetMap)': osm, 'Satélite': sat}).addTo(mapa);
    L.control.scale({imperial: false}).addTo(mapa);
    capa = L.layerGroup().addTo(mapa);
    mapa.setView([-32.8, -56], 7);
    mapa.on('locationerror', () => A.toast('No se pudo obtener tu ubicación'));
    mapa.on('click', ev => {
      if (!ubicar) return;
      ubicar.lat = +ev.latlng.lat.toFixed(7); ubicar.lon = +ev.latlng.lng.toFixed(7); A.save();
      A.toast('Señal ubicada: arrastrala para afinar'); ubicar = null; $('#mAviso').style.display = 'none'; dibujar(A);
    });
    d.addEventListener('click', ev => { const b = ev.target.closest('[data-ed]'); if (!b) return; const it = A.proy().items.find(i => i.id === b.dataset.ed); if (it) { d.close(); A.cargar(it); } });
  }
  setTimeout(() => mapa.invalidateSize(), 50);
  ubicar = null; $('#mAviso').style.display = 'none';
  const ed = A.editando();
  if (ed && !tieneGps(ed)) { ubicar = ed; $('#mAviso').textContent = `Tocá el mapa donde está la señal ${ed.cod} del Km ${ed.prog || 'PK ' + ed.val} para ubicarla.`; $('#mAviso').style.display = ''; }
  dibujar(A);
  setTimeout(() => {
    if (ed && tieneGps(ed)) mapa.setView([+ed.lat, +ed.lon], 17);
    else if (capa.getLayers().length) ajustar();
    else if (!ubicar) mapa.locate({setView: true, maxZoom: 15});
  }, 80);
};
})();
