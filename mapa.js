// Mapa del proyecto (OpenStreetMap / satélite): cada señal con GPS en su lugar, con su dibujo.
// Se puede arrastrar una señal para corregir su ubicación, abrirla para editar, o verla en Google Maps.
// La librería del mapa (Leaflet) se carga la primera vez que se abre; el fondo del mapa necesita internet.
(() => {
'use strict';
const $ = s => document.querySelector(s);
const LEAF = 'leaflet/';   // Leaflet 1.9.4 dentro de la app (funciona sin internet)
let mapa = null, capa = null, ubicar = null, agregar = false;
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
  // el mapa ocupa todo; arriba solo el título, a la derecha ◎ y ⤢, abajo una barra angosta con lo de todos los días y "⋯ Más"
  d.innerHTML = `<div class="mh mbar"><h3 id="mTit">Mapa del proyecto</h3><button class="mx" data-close aria-label="Cerrar mapa">✕</button></div>
    <div id="mAviso" class="mAviso" style="display:none"></div><div id="mMapa"></div>
    <div class="mlado"><button id="mYo" aria-pressed="true" title="Seguirme" aria-label="Seguirme">◎</button></div>
    <div class="mfab">
      <div class="mmenu" id="mMenu" hidden>
        <button id="mNueva" aria-pressed="false"><i>＋</i>Agregar señal (tocando el mapa)</button>
        <button id="mNuevaGps"><i>📍</i>Señal aquí (GPS)</button>
        <button id="mPoste"><i class="ip">km</i>Marcar poste</button>
        <button id="mAjustar"><i>⤢</i>Ver todas las señales</button>
        <button id="mKm"><i>≈</i>Ubicar por Km las que faltan</button>
        <button id="mZona"><i>▭</i>Lámina de una zona (rotonda, empalme)</button>
        <button id="mLamUb"><i>⊕</i>Ubicar una lámina en el mapa</button>
        <button id="mSel"><i>⬚</i>Mover varias señales juntas</button>
        <button id="mCro"><i>✎</i>Dibujar calzadas (croquis para láminas)</button>
        <button id="mBajar"><i>⬇</i>Bajar mapa de la ruta</button>
        <button id="mSin" hidden><i>?</i><span></span></button>
      </div>
      <button id="mMas" aria-expanded="false" aria-label="Opciones del mapa">☰</button>
    </div>
    <div id="mYoKm" class="mYoKm" style="display:none"></div><div id="mPosteP" class="mPoste" style="display:none"></div><div id="mSinP" class="mPoste" style="display:none"></div><div id="mZonaP" class="mPoste" style="display:none"></div><div id="mLamP" class="mPoste" style="display:none"></div><div id="mSelP" class="mPoste" style="display:none"></div><div id="mCroP" class="mPoste" style="display:none"></div>`;
  document.body.appendChild(d);
  const st = document.createElement('style');
  st.textContent = `.dmapa{width:98vw;max-width:98vw;height:96vh;max-height:96vh;padding:0;overflow:hidden}.dmapa #mMapa{position:absolute;left:0;right:0;top:40px;bottom:0;height:auto}
  .dmapa .mbar{position:absolute;left:0;right:0;top:0;height:40px;padding:0 6px 0 12px;gap:6px;z-index:1001}.dmapa .mbar h3{font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
  .dmapa .mx{width:36px;height:36px;border:0;background:none;font-size:20px;flex:none}
  .dmapa .mlado{position:absolute;right:10px;top:96px;z-index:1000;display:flex;flex-direction:column;gap:8px}
  .dmapa .mlado button{width:40px;height:40px;border-radius:50%;border:0;background:#fff;box-shadow:0 1px 5px #0005;font-size:20px;line-height:1;padding:0}
  .dmapa .mfab{position:absolute;right:12px;bottom:22px;z-index:1000;display:flex;flex-direction:column;align-items:flex-end;gap:8px}
  .dmapa #mMas{width:54px;height:54px;border-radius:50%;border:0;background:#0b3d2e;color:#fff;font-size:24px;box-shadow:0 2px 10px #0006}
  .dmapa #mMas[aria-expanded=true]{background:#fff;color:#0b3d2e}
  .dmapa .mmenu{background:#fff;border-radius:14px;box-shadow:0 4px 18px #0005;padding:6px;display:flex;flex-direction:column;min-width:240px;max-width:calc(100vw - 24px)}
  .dmapa .mmenu[hidden]{display:none}
  .dmapa .mmenu button{display:flex;align-items:center;gap:12px;border:0;background:none;border-radius:9px;padding:11px 12px;text-align:left;font:600 15px system-ui;color:#123}
  .dmapa .mmenu button:active,.dmapa .mmenu button[aria-pressed=true]{background:#e3efe8}
  .dmapa .mmenu i{font-style:normal;width:24px;text-align:center;font-size:18px}.dmapa .mmenu .ip{font:800 10px Arial;border:1.5px solid #123;border-radius:3px;padding:1px 2px;width:auto}
  .dmapa .mAviso{position:absolute;left:0;right:0;top:40px;z-index:1001}
  .dmapa .mPoste{bottom:14px;z-index:1002}
  @media (max-width:700px){.dmapa{width:100vw;max-width:100vw;height:100dvh;max-height:100dvh;margin:0;border-radius:0}}
  .mpopsen{display:flex;justify-content:center;margin:2px 0 8px}.mpopsen svg{width:230px;height:auto;max-height:200px;max-width:65vw}
  .dmapa .mAviso{background:#fff3c4;color:#000;padding:8px 14px;font-weight:600}
  .dmapa{position:relative}#mYo[aria-pressed=true]{background:#1a73e8!important;color:#fff}.mYoKm{position:absolute;left:50%;transform:translateX(-50%);top:48px;z-index:1000;background:#1a73e8;color:#fff;font:700 13px system-ui;padding:5px 10px;border-radius:9px;box-shadow:0 2px 8px #0006;pointer-events:none;white-space:nowrap}
  .mk{background:none;border:0}.dmapa .mGiro{display:flex;align-items:center;gap:8px;margin:4px 0 8px}.dmapa .mGiro input{flex:1;min-width:0;height:32px;accent-color:#0b3d2e}.dmapa .mGiro b{width:44px;text-align:right;font:700 14px system-ui}.dmapa .mGiro button{width:44px;height:44px;border-radius:10px;font-size:20px;flex:none}.mkSel svg{outline:3px solid #ff6d00;outline-offset:2px;border-radius:4px;background:#ff6d0040}.mk svg{filter:drop-shadow(0 1px 2px #0008)}.mLejos .mk b{display:none}.mk b{position:absolute;left:100%;top:2px;font:700 10px system-ui;background:#fff;color:#000;padding:0 3px;border-radius:3px;white-space:nowrap}
  .mpop table{border-collapse:collapse;width:auto}.mkAprox{opacity:.6}.mkAprox b{background:#fff3c4!important}.mpop td,.mpop tr{border:0!important;height:auto!important;padding:1px 8px 1px 0!important;vertical-align:top;background:none!important;font-size:13px}.mpop .row{display:flex;gap:6px;margin-top:8px}.mpop button,.mpop a{border:1px solid #ccc;border-radius:8px;padding:6px 10px;background:#f4f4f4;color:#000;text-decoration:none;font-weight:600}`;
  document.head.appendChild(st);
  d.querySelector('[data-close]').onclick = () => d.close();
  // ◎ Seguirme: el mapa acompaña tu ubicación mientras te movés; se apaga si movés el mapa con el dedo
  $('#mYo').onclick = () => { siguiendo = !siguiendo; $('#mYo').setAttribute('aria-pressed', siguiendo); if (siguiendo) { if (yoPos) mapa.setView(yoPos, Math.max(mapa.getZoom(), 16)); else { seguirYo(); A_.toast('Buscando tu ubicación…'); centrarYo = true; } } };
  d.addEventListener('close', pararYo);
  $('#mAjustar').onclick = () => { siguiendo = false; $('#mYo').setAttribute('aria-pressed', 'false'); ajustar(); };
  const menu = v => { $('#mMenu').hidden = !v; $('#mMas').setAttribute('aria-expanded', String(v)); };
  $('#mMas').onclick = () => menu($('#mMenu').hidden);
  $('#mMenu').addEventListener('click', e => { if (e.target.closest('button')) menu(false); });
  $('#mBajar').onclick = () => { menu(false); bajarZona(); };
  $('#mKm').onclick = () => { menu(false); ubicarPorKm(); };
  $('#mSel').onclick = () => { menu(false); empezarSel(); };
  $('#mCro').onclick = () => { menu(false); empezarCro(); };
  // lámina de una zona: se tocan dos esquinas opuestas; las señales de adentro pasan a una lámina en planta
  $('#mZona').onclick = () => { zona = {pts: []}; $('#mAviso').textContent = 'Tocá una esquina de la zona (rotonda, empalme…)'; $('#mAviso').style.display = ''; };
  // ubicar una lámina entera: se elige la lámina y se toca dónde va el empalme; después se gira y se agranda a gusto
  $('#mLamUb').onclick = () => {
    const ls = (A_.proy().laminas || []).filter(l => l.el.some(e => e.t === 'sen' && !e.demarcacion));
    if (!ls.length) { A_.toast('El proyecto no tiene láminas con señales'); return; }
    if (ls.length === 1) { empezarLam(ls[0]); return; }
    const P = $('#mLamP');
    P.innerHTML = `<h4>¿Qué lámina?</h4><div style="display:flex;flex-direction:column;gap:4px;margin:8px 0">${ls.map(l => `<button type="button" data-l="${esc(l.id)}" style="text-align:left;border:1px solid #ddd;border-radius:10px;background:#fff;padding:10px;min-height:44px">${esc(l.nombre)}${l.km ? ' · Km ' + esc(l.km) : ''}</button>`).join('')}</div><div class="acc"><button type="button" data-x>Cancelar</button></div>`;
    P.style.display = '';
    P.onclick = ev => { if (ev.target.closest('[data-x]')) { P.style.display = 'none'; return; } const b = ev.target.closest('[data-l]'); if (b) empezarLam(ls.find(l => l.id === b.dataset.l)); };
  };
  // las que quedaron sin ubicar: se elige una y se toca el mapa donde va
  $('#mSin').onclick = () => {
    const P = $('#mSinP'), T = window.APP.todasSenales(A_.proy()).filter(i => !tieneGps(i));
    P.innerHTML = `<h4>Sin ubicar (${T.length})</h4><small>Elegí una y tocá el mapa donde va. Su Km no cambia.</small>
      <div style="display:flex;flex-direction:column;gap:4px;margin:8px 0;max-height:40vh;overflow:auto">${T.map(i => `<button type="button" data-u="${esc(i.id)}" style="display:flex;align-items:center;gap:10px;text-align:left;border:1px solid #ddd;border-radius:10px;background:#fff;padding:6px 10px;min-height:48px"><span style="width:34px;flex:none">${A_.svgSen(A_.sen(i.cod), i.val, 30, false, A_.picDe(i), window.APP.layDe(i), i.rot)}</span><span><b>${esc(i.cod === 'PK' ? 'PK ' + i.val : 'Km ' + (i.prog || '—'))}</b> · ${esc(i.cod)} · ${esc(A_.LADOS[i.lado] || '')}</span></button>`).join('')}</div>
      <div class="acc"><button type="button" data-x>Cerrar</button></div>`;
    P.style.display = '';
    P.onclick = ev => {
      if (ev.target.closest('[data-x]')) { P.style.display = 'none'; return; }
      const b = ev.target.closest('[data-u]'); if (!b) return;
      const it = T.find(i => i.id === b.dataset.u); if (!it) return;
      ubicar = it; P.style.display = 'none';
      $('#mAviso').textContent = `Tocá el mapa donde va ${it.cod} del Km ${it.prog || 'PK ' + it.val}.`; $('#mAviso').style.display = '';
    };
  };
  // 📍 Marcar poste: con el GPS (parado al lado del poste) o tocando el mapa
  $('#mPoste').onclick = () => {
    const p = A_.proy(); if (!String(p.ruta || '').trim()) { const r = prompt('¿Qué ruta es? (número, ej. 17)'); if (!r || !r.trim()) return; p.ruta = r.trim(); A_.save(); }
    if (navigator.onLine && !AP().DB.codigoEquipo) AP().codigoEquipo();   // para compartir los postes con el equipo
    panelPoste({});
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(q => { if (!posteAbierto || posteAbierto.st.ubic === 'mapa') return; const s = posteAbierto.st; s.lat = +q.coords.latitude.toFixed(7); s.lon = +q.coords.longitude.toFixed(7); s.acc = Math.round(q.coords.accuracy); s.ubic = 'gps'; if (!s.tocado) s.km = null; posteAbierto.pintar(); },
      () => { if (posteAbierto && posteAbierto.st.lat == null) { posteAbierto.st.sinGps = true; posteAbierto.pintar(); } }, {enableHighAccuracy: true, timeout: 20000, maximumAge: 0});
  };
  $('#mNueva').onclick = () => { agregar = !agregar; ubicar = null; $('#mNueva').setAttribute('aria-pressed', agregar); $('#mAviso').textContent = 'Tocá el mapa donde va la señal nueva. El Km y el lado se calculan solos.'; $('#mAviso').style.display = agregar ? '' : 'none'; };
  $('#mNuevaGps').onclick = () => { if (!navigator.geolocation) return; A_.toast('Buscando GPS…'); navigator.geolocation.getCurrentPosition(p => { d.close(); A_.nuevaEn(p.coords.latitude, p.coords.longitude); }, () => A_.toast('No se pudo obtener el GPS'), {enableHighAccuracy: true, timeout: 15000, maximumAge: 0}); };
  return d;
}
// mi ubicación en vivo: punto azul con su círculo de precisión, y el Km donde estoy parado
let ultPos = null;   // última señal agregada, movida o pegada: al volver al mapa se vuelve ahí
let siguiendo = true, yoWatch = null, yoPos = null, yoPunto = null, yoCirc = null, centrarYo = false, yoKmT = 0;
function seguirYo() {
  if (yoWatch != null || !navigator.geolocation) return;
  yoWatch = navigator.geolocation.watchPosition(async p => {
    const L = window.L, ll = [p.coords.latitude, p.coords.longitude], acc = p.coords.accuracy || 0; yoPos = ll;
    if (!yoPunto) {
      yoCirc = L.circle(ll, {radius: acc, color: '#1a73e8', weight: 1, fillOpacity: 0.12, interactive: false}).addTo(mapa);
      yoPunto = L.circleMarker(ll, {radius: 8, color: '#fff', weight: 3, fillColor: '#1a73e8', fillOpacity: 1, interactive: false}).addTo(mapa);
    } else { yoPunto.setLatLng(ll); yoCirc.setLatLng(ll).setRadius(acc); }
    if (centrarYo) { centrarYo = false; mapa.setView(ll, Math.max(mapa.getZoom(), 16)); } else if (siguiendo) mapa.panTo(ll, {animate: true});
    const ahora = Date.now(); if (ahora - yoKmT < 2000) return; yoKmT = ahora;   // el Km se recalcula cada 2 s como mucho
    const r = A_.kmDe ? await A_.kmDe(ll[0], ll[1]) : null, b = $('#mYoKm');
    b.textContent = (r ? `Km ${window.GEO.texto(r.km)} · ${A_.LADOS[r.lado] || r.lado}` : 'Fuera de la ruta') + ` · ±${Math.round(acc)} m`; b.style.display = '';
  }, () => { const b = $('#mYoKm'); b.textContent = 'Sin GPS (revisá el permiso de ubicación)'; b.style.display = ''; }, {enableHighAccuracy: true, maximumAge: 2000, timeout: 20000});
}
function pararYo() { if (yoWatch != null) navigator.geolocation.clearWatch(yoWatch); yoWatch = null; }
function ajustar() {
  const pts = []; capa.eachLayer(m => pts.push(m.getLatLng()));
  if (pts.length) mapa.fitBounds(window.L.latLngBounds(pts).pad(0.2), {maxZoom: 17});
}
let capaEje = null, ejeDe = null;
async function dibujarEje(A) {
  const L = window.L, eje = await A.ejeProy();
  if (!capaEje) capaEje = L.layerGroup().addTo(mapa);
  if (ejeDe === (eje && eje.ruta)) return; ejeDe = eje && eje.ruta; capaEje.clearLayers();
  if (!eje) return;
  eje.tramos.forEach(q => L.polyline(q.map(([a, o]) => [a, o]), {color: '#1e88e5', weight: 3, opacity: 0.6, interactive: false}).addTo(capaEje));
  eje.postes.forEach(([a, o, k]) => L.circleMarker([a, o], {radius: 4, color: '#1e88e5', fillColor: '#fff', fillOpacity: 1, weight: 2}).bindTooltip('Ruta ' + eje.ruta + ' · Km ' + k).addTo(capaEje));
}
// señales sin ubicación: se ubican sobre el eje según su Km (y corridas al costado según su lado)
async function ubicarPorKm() {
  const A = A_, p = A.proy();
  // sin número de ruta (por ejemplo un DXF cuyo nombre no sigue la nomenclatura): se pregunta acá mismo
  if (!String(p.ruta || '').trim()) { const r = prompt('¿Qué ruta es este proyecto? (número, ej. 15)'); if (!r || !r.trim()) return; p.ruta = r.trim(); A.save(); }
  const eje = await A.ejeProy();
  if (!eje) { A.toast(`La Ruta ${p.ruta} no está en los datos de postes kilométricos de la DNV: las señales se ubican con ＋ Agregar señal o arrastrándolas`); return; }
  let n = 0, no = 0; const vistos = new Map(), ref = await window.__app.refModo();   // en postes reales: Km del proyecto -> Km DNV
  // láminas importadas: si tienen al menos dos señales con Km sobre la ruta, la lámina entera se ubica en el mapa
  // (escala y giro sacados de esas señales) y las de los ramales quedan en su lugar real
  let nl = 0;
  for (const l of (p.laminas || [])) {
    const pend = l.el.filter(e => e.t === 'sen' && !e.demarcacion && !tieneGps(e)); if (!pend.length || !window.LAMAPA) continue;
    const g = await window.LAMAPA.georref(p, l);
    if (!g) {
      // sin señales con Km propio, pero la lámina tiene su lugar en la planilla: se centra en ese Km (después se gira a mano)
      const sinKm = pend.every(e => e.sinKm || e.kmAuto);
      let kl = A.progNum(l.tras || l.km);
      // lámina antes de la primera fila de la planilla (el proyecto arranca con el empalme): va en el Km de inicio del proyecto
      const filas = p.items.map(i => A.progNum(i.prog)).filter(k => !isNaN(k)), primera = filas.length ? Math.min(...filas) : NaN, desde = A.progNum(String(p.desde || '').replace(/k/i, '.'));
      if (!isNaN(desde) && !l.tras && (isNaN(primera) || isNaN(kl) || kl <= primera)) kl = desde;
      if (sinKm && !isNaN(kl)) { const c = window.GEO.punto(eje, ref ? window.GEO.aDnv(ref, kl) : kl, 'A'); if (c) { colocarLam(l, [c.lat, c.lon]); n += pend.length; nl++; } }
      continue;
    }
    pend.forEach(e => { const q = g.aGeo(e.x, e.y, e); if (!q) return; e.lat = q[0]; e.lon = q[1]; e.ubic = 'km'; n++; });
    nl++; l.georref = {apoyos: g.apoyos, err: g.err, escala: g.escala};
  }
  if (nl) A.toast(`${nl} lámina${nl > 1 ? 's' : ''} ubicada${nl > 1 ? 's' : ''} en el mapa con sus señales de referencia`);
  window.APP.todasSenales(A.proy()).filter(i => !tieneGps(i) && !i.sinKm).forEach(it => {
    // si hay varias en el mismo Km y lado, se separan 6 m para que se vean todas
    const m0 = it.cod === 'PK' ? +it.val * 1000 : A.progNum(it.prog), clave = m0 + '|' + it.lado, rep = (vistos.get(clave) || 0); vistos.set(clave, rep + 1);
    const m = m0 + rep * 6, q = window.GEO.punto(eje, ref && it.cod !== 'PK' ? window.GEO.aDnv(ref, m) : m, it.cod === 'PK' ? 'A' : it.lado);
    if (q) { it.lat = q.lat; it.lon = q.lon; it.ubic = 'km'; n++; } else no++;
  });
  A.save(); dibujar(A); ajustar();
  A.toast(n ? `${n} señales ubicadas por su Km (se ven más claras hasta que las confirmes en ruta)${no ? ` · ${no} quedaron sin ubicar: su Km cae donde la DNV no tiene postes en la Ruta ${p.ruta}` : ''}` : `Ninguna se pudo ubicar: los Km del proyecto caen donde la DNV no tiene postes en la Ruta ${p.ruta} (revisá que el número de ruta sea el correcto)`);
}
function dibujar(A) {
  const L = window.L, p = A.proy();
  dibujarEje(A);
  capa.clearLayers(); mkPor.clear();
  const T = window.APP.todasSenales(p);
  T.filter(tieneGps).forEach(it => {
    const s = A.sen(it.cod), pk = it.cod === 'PK', rotM = it._lam ? 0 : it.rot;   // las de lámina, derechas y legibles en el mapa
    const svg = A.svgSen(s, it.val, 34, A.espejo(false, s, it), A.picDe(it), window.APP.layDe(it), rotM);
    const aprox = it.ubic === 'km';   // ubicada por su progresiva (aproximada): se ve más clara hasta que la confirmen
    const marcada = sel && sel.ids.has(it.id);
    const icon = L.divIcon({className: 'mk' + (aprox ? ' mkAprox' : '') + (marcada ? ' mkSel' : ''), html: svg + `<b>${esc(pk ? 'PK ' + it.val : it.prog || '')}</b>`, /* solo el Km; lo demás está en la ficha */ iconSize: [34, 34], iconAnchor: [17, 17]});
    const m = L.marker([+it.lat, +it.lon], {icon, draggable: true, title: `${it.prog || ''} ${it.cod}`}).addTo(capa); mkPor.set(it.id, m);
    if (sel && !pk) { enSel(m, it); return; }
    const pm = A.progNum(it.prog), real = window.__app.modoReal();
    const filas = [['Km', it.prog + (it.kmMapa && it.kmMapa !== it.prog ? ` (mapa: ${it.kmMapa})` : '')], ['Km KMZ', real && it.kmD != null && !pk ? window.GEO.texto(it.kmD) : ''], ['Desde el poste', !pk && isFinite(pm) ? `Poste ${Math.floor(pm / 1000)} + ${Math.round(pm % 1000)} m${real ? '' : ' (KMZ)'}` : ''], ['Según el KMZ', pk ? difKmz(it) : ''], ['Lámina', it._lam ? ((A.proy().laminas || []).find(l => l.id === it._lam) || {}).nombre : ''], ['Ubicación', aprox ? 'Aproximada, por su Km (arrastrala para confirmarla)' : ''], ['Lado', A.LADOS[it.lado]], ['Señal', window.APP.nombreCompleto(it)], ['Valor', it.cod === 'INF' ? '' : it.val], ['Texto', it.ley], ['Qué hacer', it.est], ['Medidas', it.med], ['Obs.', it.obs]].filter(r => r[1]);
    m.on('popupopen', ev => { const sv = ev.popup.getElement().querySelector('.mpopsen svg'); if (!sv) return; try { const b = sv.getBBox(), k = Math.max(b.width, b.height) * 0.04; sv.setAttribute('viewBox', `${b.x - k} ${b.y - k} ${b.width + 2 * k} ${b.height + 2 * k}`); sv.removeAttribute('height'); ev.popup.update(); } catch (e) {} });
    m.bindPopup(() => `<div class="mpop"><div class="mpopsen">${A.svgSen(s, it.val, 150, A.espejo(false, s, it), A.picDe(it), window.APP.layDe(it), rotM)}</div><table>${filas.map(([a, b]) => `<tr><td><b>${esc(a)}</b></td><td>${esc(b).replace(/\n/g, '<br>')}</td></tr>`).join('')}</table>
      <div class="row">${pk ? `<button data-poste="${esc(it.id)}">Número y letra</button>` : `<button data-ed="${esc(it.id)}">Editar</button>`}${pk ? '' : `<button data-km="${esc(it.id)}">Cambiar Km</button>`}<a href="https://www.google.com/maps/search/?api=1&query=${(+it.lat).toFixed(6)},${(+it.lon).toFixed(6)}" target="_blank" rel="noopener">Google Maps</a>${pk ? '' : `<button data-cop="${esc(it.id)}">Copiar</button>`}<button data-del="${esc(it.id)}" style="color:#b00020">Borrar</button></div>
      <small style="color:#666">Arrastrá la señal para corregir su ubicación.</small></div>`);
    if (!pk) { let t0 = 0; m.on('drag', async () => { const ahora = Date.now(); if (ahora - t0 < 150) return; t0 = ahora; const q = m.getLatLng(), r = A.kmDe ? await A.kmDe(q.lat, q.lng) : null, b = m.getElement() && m.getElement().querySelector('b'); if (b) b.textContent = r ? window.GEO.texto(r.km) : 'fuera de la ruta'; }); }
    m.on('dragend', async () => { const q = m.getLatLng(); ultPos = [q.lat, q.lng]; it.lat = +q.lat.toFixed(7); it.lon = +q.lng.toFixed(7); it.ubic = 'mapa'; A.save();
      if (pk) { window.__app.posteComun(A.proy(), it); A.toast(`Poste ${it.val} movido`); dibujar(A); return; } const antes = it.prog, t = it.cod === 'PK' ? false : await A.actualizarKm(it, true); if (t) { delete it.kmMano; delete it.kmMapa; } A.toast(t ? `Km ${antes || '—'} → ${t}` : 'Ubicación corregida (fuera del eje de la ruta: el Km no cambió)'); dibujar(A); });
  });
  dibujarPostes(A); dibujarCro();
  const sin = T.filter(i => !tieneGps(i)).length, bs = $('#mSin');
  if (bs) { bs.hidden = !sin; bs.querySelector('span').textContent = `Sin ubicar (${sin}): elegir y tocar el mapa`; }
  $('#mTit').textContent = `Mapa · ${T.length - sin} señales ubicadas${sin ? ` · ${sin} sin ubicación` : ''}`;
}
// ---- mover varias señales juntas (por ej. un empalme ubicado con el origen equivocado de la ruta) ----
let sel = null; const mkPor = new Map();
// ---- copiar y pegar: se copian una o varias señales y cada toque en el mapa pega una copia (el grupo mantiene su forma) ----
let portapapeles = null, pegando = false;
const SIN_COPIAR = ['id', 'lat', 'lon', 'ubic', 'fotos', 'prog', 'kmAuto', 'kmMano', 'kmMapa', 'kmD', 'sinKm', '_lam', 'x', 'y'];
function copiar(list) {
  const la0 = list.reduce((s, e) => s + +e.lat, 0) / list.length, lo0 = list.reduce((s, e) => s + +e.lon, 0) / list.length;
  portapapeles = list.map(e => { const o = JSON.parse(JSON.stringify(e)); SIN_COPIAR.forEach(k => delete o[k]); return {o, lam: e._lam, da: +e.lat - la0, dl: +e.lon - lo0}; });
  modoPegar(true);
}
function modoPegar(v) {
  pegando = v; const av = $('#mAviso');
  if (!v) { av.style.display = 'none'; return; }
  const n = portapapeles.length;
  av.innerHTML = `📋 Tocá el mapa para pegar ${n === 1 ? 'la copia' : 'las ' + n + ' copias'} (podés pegar varias veces) <button type="button" data-finpeg style="margin-left:8px;border:0;border-radius:8px;padding:4px 10px;font-weight:700">Terminar</button>`;
  av.style.display = ''; av.querySelector('[data-finpeg]').onclick = () => modoPegar(false);
}
async function pegar(ll) {
  const p = A_.proy(), nuevas = [];
  for (const {o, lam, da, dl} of portapapeles) {
    const it = {...JSON.parse(JSON.stringify(o)), id: Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4), lat: +(ll.lat + da).toFixed(7), lon: +(ll.lng + dl).toFixed(7), ubic: 'mapa', fotos: []};
    const r = A_.kmDe ? await A_.kmDe(it.lat, it.lon) : null; if (r && r.lado) it.lado = r.lado;
    p.items.push(it); await A_.actualizarKm(it, true); nuevas.push({it, lam});
  }
  // las copiadas de una lámina vuelven a esa lámina, en su lugar de la hoja
  for (const l of p.laminas || []) { const k = nuevas.filter(x => x.lam === l.id).map(x => ({it: x.it})); if (k.length) sumarALamina(l, k); }
  ultPos = [ll.lat, ll.lng]; A_.save(); A_.renderTabla && A_.renderTabla(); dibujar(A_);
  A_.toast(`${nuevas.length === 1 ? 'Señal pegada' : nuevas.length + ' señales pegadas'}${nuevas.length === 1 && nuevas[0].it.prog ? ' · Km ' + nuevas[0].it.prog : ''}`);
}
const selSen = () => window.APP.todasSenales(A_.proy()).filter(i => sel.ids.has(i.id) && tieneGps(i));
function empezarSel() {
  sel = {ids: new Set(), orig: new Map(), llevar: false, giro: 0, base: null};
  ubicar = null; agregar = false; lamUb = null; $('#mLamP').style.display = 'none';
  mapa.closePopup(); dibujar(A_); panelSel();
}
// se guarda cómo estaba cada señal antes de tocarla, para poder cancelar
function guardarOrig(list) { for (const e of list) if (!sel.orig.has(e.id)) sel.orig.set(e.id, {e, v: ['lat', 'lon', 'ubic', 'prog', 'kmAuto', 'kmMano', 'kmMapa', 'kmD', 'sinKm'].map(k => [k, e[k]])}); }
function enSel(m, it) {
  m.on('click', () => { sel.ids.has(it.id) ? sel.ids.delete(it.id) : sel.ids.add(it.id); dibujar(A_); panelSel(); });
  let ini = null;
  m.on('dragstart', () => {
    if (!sel.ids.has(it.id)) { sel.ids.add(it.id); }
    ini = {p: m.getLatLng(), otras: selSen().filter(e => e.id !== it.id).map(e => [mkPor.get(e.id), +e.lat, +e.lon])};
  });
  m.on('drag', () => { const q = m.getLatLng(), da = q.lat - ini.p.lat, dl = q.lng - ini.p.lng; for (const [mk, a, o] of ini.otras) mk && mk.setLatLng([a + da, o + dl]); });
  m.on('dragend', () => { const q = m.getLatLng(); moverSel((a, o) => [a + q.lat - ini.p.lat, o + q.lng - ini.p.lng], 0); });
}
// aplica a las marcadas una transformación de coordenadas; si una lámina entera se movió, su ubicación guardada la acompaña
async function moverSel(f, giro) {
  const L_ = selSen(); if (!L_.length) return;
  guardarOrig(L_);
  for (const e of L_) { const [a, o] = f(+e.lat, +e.lon); e.lat = +a.toFixed(7); e.lon = +o.toFixed(7); e.ubic = 'mapa'; }
  for (const l of (A_.proy().laminas || [])) if (l.ubicLam && l.el.filter(e => e.t === 'sen' && !e.demarcacion).every(e => sel.ids.has(e.id))) { const [a, o] = f(l.ubicLam.c[0], l.ubicLam.c[1]); l.ubicLam = {...l.ubicLam, c: [a, o], rot: (l.ubicLam.rot + giro) % 360}; }
  await kmTrasMover(L_);
  A_.save(); A_.renderTabla && A_.renderTabla(); dibujar(A_); panelSel();
}
// cada señal movida toma el Km de donde quedó (en un ramal, el del punto de la ruta más cercano)
async function kmTrasMover(list) {
  const eje = await A_.ejeProy(), ref = await AP().refModo();
  for (const e of list) {
    if (e.cod === 'PK') continue;
    delete e.sinKm;
    if (await A_.actualizarKm(e, true)) { delete e.kmMano; delete e.kmMapa; continue; }
    const r = eje && window.GEO.km(eje, +e.lat, +e.lon); if (r) { e.prog = window.GEO.texto(ref ? window.GEO.aReal(ref, r.km) : r.km); e.kmAuto = true; delete e.kmMano; delete e.kmMapa; }
  }
}
function centroSel() { const L_ = selSen(); return [L_.reduce((s, e) => s + +e.lat, 0) / L_.length, L_.reduce((s, e) => s + +e.lon, 0) / L_.length]; }
// g en grados, positivo = antihorario, alrededor del centro del grupo
function rotador(g, [la0, lo0]) { const kx = K_ * Math.cos(la0 * Math.PI / 180), a = g * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a); return (la, lo) => { const x = (lo - lo0) * kx, y = (la - la0) * K_; return [la0 + (x * sa + y * ca) / K_, lo0 + (x * ca - y * sa) / kx]; }; }
function girarSel(g) { sel.giro = Math.round((sel.giro - g + 540) % 360 - 180); moverSel(rotador(g, centroSel()), g); }
// barra de giro: mientras se desliza, el grupo gira en pantalla; al soltar, queda y se recalculan los Km
function giroVivo(v) {
  if (!sel.base) sel.base = {v0: sel.giro, c: centroSel(), pts: selSen().map(e => [mkPor.get(e.id), +e.lat, +e.lon])};
  const f = rotador(-(v - sel.base.v0), sel.base.c); for (const [mk, a, o] of sel.base.pts) mk && mk.setLatLng(f(a, o));
  const t = $('#mSelP [data-gv]'); if (t) t.textContent = v + '°';
}
function giroFin(v) { const b = sel.base; if (!b) return; sel.base = null; girarSel(-(v - b.v0)); }
function llevarSel(ll) { const [a0, o0] = centroSel(); sel.llevar = false; $('#mAviso').style.display = 'none'; moverSel((a, o) => [a + ll.lat - a0, o + ll.lng - o0], 0); }
function finSel(cancelar) {
  if (cancelar) for (const {e, v} of sel.orig.values()) for (const [k, x] of v) { if (x === undefined) delete e[k]; else e[k] = x; }
  const n = sel.orig.size; sel = null; $('#mSelP').style.display = 'none'; $('#mAviso').style.display = 'none';
  A_.save(); A_.renderTabla && A_.renderTabla(); dibujar(A_);
  A_.toast(cancelar ? 'Se dejaron las señales como estaban' : n ? `${n} señales movidas: cada una tomó el Km de donde quedó` : 'Listo');
}
function panelSel() {
  const P = $('#mSelP'), n = selSen().length, T = window.APP.todasSenales(A_.proy()).filter(i => i.cod !== 'PK' && tieneGps(i));
  const ls = (A_.proy().laminas || []).filter(l => l.el.some(e => e.t === 'sen' && !e.demarcacion && tieneGps(e)));
  P.innerHTML = `<h4>Mover varias señales · ${n} marcada${n === 1 ? '' : 's'}</h4><small>Tocá señales para marcarlas y arrastrá una: se mueven todas. Lejos: "Llevar a…" y tocá el mapa.</small>
    <div class="lets"><button type="button" data-t>Todas (${T.length})</button>${ls.map(l => `<button type="button" data-l="${esc(l.id)}">${esc(l.nombre)}</button>`).join('')}<button type="button" data-n>Ninguna</button></div>
    <div class="lets"><button type="button" data-ll${n ? '' : ' disabled'}${sel.llevar ? ' aria-pressed="true"' : ''}>✥ Llevar a…</button></div>
    <div class="mGiro"><button type="button" data-g="1"${n > 1 ? '' : ' disabled'} aria-label="Girar 1 grado a la izquierda">⟲</button><input type="range" min="-180" max="180" step="1" value="${sel.giro}" data-giro${n > 1 ? '' : ' disabled'} aria-label="Girar las señales marcadas"><b data-gv>${sel.giro}°</b><button type="button" data-g="-1"${n > 1 ? '' : ' disabled'} aria-label="Girar 1 grado a la derecha">⟳</button></div>
    <div class="lets"><button type="button" data-copsel${n ? '' : ' disabled'}>📋 Copiar las marcadas</button><button type="button" data-delsel${n ? '' : ' disabled'} style="color:#b00020">🗑 Borrar las marcadas</button></div>
    <div class="acc"><button type="button" data-x>Cancelar</button><button type="button" class="ok" data-ok>✓ Listo</button></div>`;
  P.style.display = '';
  const gr = P.querySelector('[data-giro]'); gr.oninput = () => giroVivo(+gr.value); gr.onchange = () => giroFin(+gr.value);
  P.onclick = ev => {
    const b = ev.target.closest('button'); if (!b || b.disabled) return;
    if (b.hasAttribute('data-t')) T.forEach(i => sel.ids.add(i.id));
    else if (b.dataset.l) { const l = ls.find(x => x.id === b.dataset.l); l.el.filter(e => e.t === 'sen' && !e.demarcacion && tieneGps(e)).forEach(e => sel.ids.add(e.id)); }
    else if (b.hasAttribute('data-n')) sel.ids.clear();
    else if (b.hasAttribute('data-ll')) { sel.llevar = !sel.llevar; $('#mAviso').textContent = 'Tocá el mapa donde va el centro de las señales marcadas'; $('#mAviso').style.display = sel.llevar ? '' : 'none'; panelSel(); return; }
    else if (b.dataset.g) { girarSel(+b.dataset.g); return; }
    else if (b.hasAttribute('data-copsel')) { const L_ = selSen(); finSel(false); copiar(L_); return; }
    else if (b.hasAttribute('data-delsel')) {
      // se borra en el momento: Cancelar no las recupera
      const ids = selSen().map(e => e.id); if (!confirm(`¿Borrar ${ids.length} señal${ids.length === 1 ? '' : 'es'}? No se puede deshacer (Cancelar no las recupera).`)) return;
      const k = AP().borrarSenales(ids); ids.forEach(i => { sel.ids.delete(i); sel.orig.delete(i); }); A_.toast(`${k} señal${k === 1 ? '' : 'es'} borrada${k === 1 ? '' : 's'}`);
    }
    else if (b.hasAttribute('data-x')) { finSel(true); return; }
    else if (b.hasAttribute('data-ok')) { finSel(false); return; }
    dibujar(A_); panelSel();
    if (b.hasAttribute('data-t') || b.dataset.l) { const L_ = selSen(); if (L_.length) mapa.fitBounds(window.L.latLngBounds(L_.map(e => [+e.lat, +e.lon])).pad(0.3), {maxZoom: 17}); }
  };
}
// ---- croquis de calzadas: el usuario dibuja sobre el mapa (satélite) las calzadas de un empalme;
// las láminas de zona dibujan sus bordes igual que con OpenStreetMap ----
const TIPOS_CRO = {ruta: {nom: 'Ruta', tags: {highway: 'primary', width: '7.2'}}, ramal: {nom: 'Ramal', tags: {highway: 'primary_link', width: '4.5', oneway: 'yes'}}, calle: {nom: 'Calle', tags: {highway: 'residential', width: '6'}}, rotonda: {nom: 'Rotonda', tags: {highway: 'primary', junction: 'roundabout', width: '8'}}};
let cro = null, capaCro = null;
function dibujarCro() {
  const L = window.L; if (!capaCro) capaCro = L.layerGroup().addTo(mapa); capaCro.clearLayers();
  for (const w of A_.proy().croquis || []) {
    const ln = L.polyline(w.g, {color: '#ff6d00', weight: Math.max(3, +w.tags.width / 1.5 || 4), opacity: 0.75}).addTo(capaCro);
    if (!cro) ln.bindPopup(() => { const d = document.createElement('div'); d.innerHTML = `<b>Croquis: ${esc((TIPOS_CRO[w.tipo] || {}).nom || 'calzada')}</b><div class="row"><button style="color:#b00020">Borrar este tramo</button></div>`; d.querySelector('button').onclick = () => { const p = A_.proy(); p.croquis = p.croquis.filter(x => x !== w); A_.save(); mapa.closePopup(); dibujarCro(); }; return d; });
  }
  if (cro && cro.pts.length) {
    L.polyline(cro.pts, {color: '#ff6d00', weight: 4, dashArray: '6 6'}).addTo(capaCro);
    cro.pts.forEach(q => L.circleMarker(q, {radius: 4, color: '#ff6d00', fillColor: '#fff', fillOpacity: 1, weight: 2, interactive: false}).addTo(capaCro));
  }
}
function empezarCro() {
  sel = null; $('#mSelP').style.display = 'none'; ubicar = null; agregar = false; lamUb = null; pegando = false;
  cro = {tipo: 'ruta', pts: []};
  // con satélite se ve mejor la calzada
  mapa.eachLayer(l => { if (l._url && /arcgis/.test(l._url)) cro.satYa = true; });
  panelCro(); dibujar(A_);
}
function guardarTramoCro() {
  if (cro.pts.length < 2) return false;
  const p = A_.proy(); (p.croquis || (p.croquis = [])).push({id: Math.random().toString(36).slice(2, 9), tipo: cro.tipo, tags: {...TIPOS_CRO[cro.tipo].tags}, g: cro.pts.map(([a, o]) => [+a.toFixed(6), +o.toFixed(6)])});
  cro.pts = []; A_.save(); return true;
}
function clicCro(ll) {
  const q = [ll.lat, ll.lng];
  if (cro.tipo === 'rotonda') {
    if (!cro.pts.length) { cro.pts = [q]; panelCro(); dibujarCro(); return; }
    // centro y borde: anillo por el medio de la calzada de la rotonda
    const [la0, lo0] = cro.pts[0], kx = K_ * Math.cos(la0 * Math.PI / 180), r = Math.hypot((q[0] - la0) * K_, (q[1] - lo0) * kx) - 4;
    if (r < 5) { A_.toast('Tocá el borde de afuera de la rotonda, más lejos del centro'); return; }
    cro.pts = Array.from({length: 41}, (_, i) => { const a = i / 40 * 2 * Math.PI; return [la0 + r * Math.sin(a) / K_, lo0 + r * Math.cos(a) / kx]; });
    guardarTramoCro(); panelCro(); dibujarCro(); A_.toast('Rotonda agregada al croquis'); return;
  }
  cro.pts.push(q); panelCro(); dibujarCro();
}
function finCro() { if (cro && cro.pts.length > 1 && cro.tipo !== 'rotonda') guardarTramoCro(); cro = null; $('#mCroP').style.display = 'none'; $('#mAviso').style.display = 'none'; dibujarCro(); }
function panelCro() {
  const P = $('#mCroP'), n = cro.pts.length, rot = cro.tipo === 'rotonda', tramos = (A_.proy().croquis || []).length;
  P.innerHTML = `<h4>Croquis de calzadas · ${tramos} tramo${tramos === 1 ? '' : 's'}</h4><small>${rot ? (n ? 'Ahora tocá el borde de afuera de la rotonda.' : 'Tocá el centro de la rotonda.') : 'Tocá puntos siguiendo el centro de la calzada. "Tramo listo" y seguís con otra.'} Conviene la capa Satélite.</small>
    <div class="lets">${Object.entries(TIPOS_CRO).map(([k, t]) => `<button type="button" data-tipo="${k}"${cro.tipo === k ? ' aria-pressed="true"' : ''}>${t.nom}</button>`).join('')}</div>
    <div class="lets"><button type="button" data-des${n ? '' : ' disabled'}>↶ Último punto</button><button type="button" data-tramo${n > 1 && !rot ? '' : ' disabled'}>Tramo listo</button></div>
    <div class="acc"><button type="button" class="ok" data-ok>✓ Terminar</button></div>`;
  P.style.display = '';
  P.onclick = ev => {
    const b = ev.target.closest('button'); if (!b || b.disabled) return;
    if (b.dataset.tipo) { if (cro.pts.length > 1 && cro.tipo !== 'rotonda') guardarTramoCro(); cro.pts = []; cro.tipo = b.dataset.tipo; }
    else if (b.hasAttribute('data-des')) cro.pts.pop();
    else if (b.hasAttribute('data-tramo')) guardarTramoCro();
    else if (b.hasAttribute('data-ok')) { finCro(); A_.toast('Croquis guardado: las láminas de zona lo usan para dibujar las calzadas'); return; }
    panelCro(); dibujarCro();
  };
}
// ---- ubicar una lámina entera en el mapa ----
let lamUb = null;
const K_ = 111320;
// escala de la lámina (metros por mm de hoja) sacada de notas como "A 150 m de punta de cantero" junto a las señales
function escalaNotas(l) {
  const sens = l.el.filter(e => e.t === 'sen'), notas = [];
  for (const t of l.el.filter(e => e.t === 'txt')) {
    const m = /A\s*(\d+(?:[.,]\d+)?)\s*m\b/i.exec(t.txt || ''); if (!m) continue;
    let mejor = null; for (const e of sens) { const d = Math.hypot(e.x - t.x, e.y - t.y); if (!mejor || d < mejor.d) mejor = {e, d}; }
    if (mejor && mejor.d < 20) notas.push({m: parseFloat(m[1].replace(',', '.')), x: mejor.e.x, y: mejor.e.y});
  }
  const rs = [];
  for (let i = 0; i < notas.length; i++) for (let j = i + 1; j < notas.length; j++) {
    const a = notas[i], b = notas[j], dm = Math.abs(a.m - b.m), ds = Math.hypot(a.x - b.x, a.y - b.y);
    if (dm >= 40 && ds > 2 && ds < 60) rs.push(dm / ds);
  }
  if (!rs.length) return null;
  rs.sort((u, v) => u - v); const r = rs[Math.floor(rs.length / 2)];
  return r > 0.3 && r < 40 ? r : null;
}
function datosLam(l) {
  const sens = l.el.filter(e => e.t === 'sen' && !e.demarcacion);
  const cx = sens.reduce((a, e) => a + e.x, 0) / sens.length, cy = sens.reduce((a, e) => a + e.y, 0) / sens.length;
  const ext = Math.max(...sens.map(e => Math.hypot(e.x - cx, e.y - cy)), 10), sn = escalaNotas(l);
  return {l, sens, cx, cy, s: sn || 300 / ext, deNotas: !!sn, rot: 0, c: null};
}
function ponerLam(u) {
  const [la0, lo0] = u.c, kx = K_ * Math.cos(la0 * Math.PI / 180), a = u.rot * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
  for (const e of u.sens) { const x = (e.x - u.cx) * u.s, y = -(e.y - u.cy) * u.s, E = x * ca - y * sa, N = x * sa + y * ca; e.lat = +(la0 + N / K_).toFixed(7); e.lon = +(lo0 + E / kx).toFixed(7); e.ubic = 'km'; }
  u.l.ubicLam = {c: u.c, s: u.s, rot: u.rot, cx: u.cx, cy: u.cy};   // se recuerda para seguir ajustándola
}
function colocarLam(l, c) { const u = datosLam(l); u.c = c; ponerLam(u); }
function empezarLam(l) {
  $('#mLamP').style.display = 'none';
  // si ya está ubicada, se sigue desde ahí (solo girar y ajustar)
  if (l.ubicLam) { lamUb = {...datosLam(l), ...l.ubicLam}; lamUb.previa = {...l.ubicLam}; aplicarLam(); mapa.setView(lamUb.c, Math.max(mapa.getZoom(), 16)); return; }
  lamUb = datosLam(l);
  $('#mAviso').textContent = `Tocá en el mapa dónde va el centro de "${l.nombre}" (el empalme)`; $('#mAviso').style.display = '';
}
function aplicarLam() {
  const u = lamUb; if (!u || !u.c) return;
  $('#mAviso').style.display = 'none';
  ponerLam(u);
  dibujar(A_);
  const P = $('#mLamP');
  P.innerHTML = `<h4>Ubicar "${esc(u.l.nombre)}"</h4><small>Tocá el mapa para moverla. Girala y ajustá el tamaño hasta que coincida con el empalme; después acomodá cada señal arrastrándola.${u.deNotas ? '<br>Tamaño sacado de las distancias escritas en la lámina.' : ''}</small>
    <div class="lets"><button type="button" data-r="-15">⟲ 15°</button><button type="button" data-r="15">⟳ 15°</button><button type="button" data-r="90">↻ 90°</button><button type="button" data-s="0.8">− chica</button><button type="button" data-s="1.25">＋ grande</button></div>
    <div class="acc"><button type="button" data-x>Cancelar</button><button type="button" class="ok" data-g>✓ Listo</button></div>`;
  P.style.display = '';
  P.onclick = async ev => {
    const b = ev.target.closest('button'); if (!b) return;
    if (b.dataset.r) { u.rot = (u.rot + +b.dataset.r) % 360; aplicarLam(); }
    else if (b.dataset.s) { u.s *= +b.dataset.s; aplicarLam(); }
    else if (b.hasAttribute('data-x')) { if (u.previa) { Object.assign(u, u.previa); ponerLam(u); } else { u.sens.forEach(e => { delete e.lat; delete e.lon; delete e.ubic; }); delete u.l.ubicLam; } lamUb = null; P.style.display = 'none'; dibujar(A_); }
    else if (b.hasAttribute('data-g')) {
      // cada señal toma el Km de donde quedó (las que tenían Km escrito lo conservan)
      const eje = await A_.ejeProy(), ref = await AP().refModo();
      for (const e of u.sens) if (e.sinKm || e.kmAuto) {
        delete e.sinKm;
        if (await A_.actualizarKm(e, true)) continue;
        // lejos de la ruta (en un ramal): el Km del punto de la ruta más cercano
        const r = eje && window.GEO.km(eje, +e.lat, +e.lon); if (r) { e.prog = window.GEO.texto(ref ? window.GEO.aReal(ref, r.km) : r.km); e.kmAuto = true; }
      }
      lamUb = null; P.style.display = 'none'; A_.save(); A_.renderTabla && A_.renderTabla(); dibujar(A_);
      A_.toast('Lámina ubicada: arrastrá las señales que haga falta acomodar');
    }
  };
}
// ---- lámina de una zona ----
let zona = null;
function finZona() { if (zona && zona.capa) zona.capa.remove(); zona = null; $('#mZonaP').style.display = 'none'; $('#mAviso').style.display = 'none'; }
// señales de la zona que se suman a una lámina existente (por ej. la importada del empalme), en el lugar de la hoja
// que corresponde a donde están en el mapa (ajuste con las señales de la lámina ya ubicadas)
function sumarALamina(l, mover) {
  const sens = l.el.filter(e => e.t === 'sen' && !e.demarcacion && tieneGps(e)); if (sens.length < 2) return 0;
  const la0 = sens.reduce((s, e) => s + +e.lat, 0) / sens.length, lo0 = sens.reduce((s, e) => s + +e.lon, 0) / sens.length, kx = K_ * Math.cos(la0 * Math.PI / 180);
  const T = window.LAMAPA.semejanza(sens.map(e => [e.x, -e.y]), sens.map(e => [(+e.lon - lo0) * kx, (+e.lat - la0) * K_])); if (!T) return 0;
  if (l.ubicLam && l.ubicLam.cx == null) { const d = datosLam(l); l.ubicLam.cx = d.cx; l.ubicLam.cy = d.cy; }
  const m2 = T.ar * T.ar + T.ai * T.ai, tams = sens.map(e => +e.tam || 11).sort((a, b) => a - b), tam = tams[Math.floor(tams.length / 2)];
  const p = A_.proy(); let n = 0;
  for (const {it, de} of mover) {
    const dx = (+it.lon - lo0) * kx - T.br, dy = (+it.lat - la0) * K_ - T.bi, x = (dx * T.ar + dy * T.ai) / m2, y = -(dy * T.ar - dx * T.ai) / m2;
    if (de) { de.el = de.el.filter(e => e !== it); l.el.push({...it, x: +x.toFixed(2), y: +y.toFixed(2), tam: it.tam || tam}); }
    else { p.items = p.items.filter(i => i !== it); l.el.push({t: 'sen', x: +x.toFixed(2), y: +y.toFixed(2), tam, cod: it.cod, val: it.val || '', pic: it.pic || null, lay: it.lay, rot: it.rot || 0, esp: !!it.esp, est: it.est || '', ley: it.ley || '', med: it.med || '', obs: it.obs || '', fotos: it.fotos || [], prog: it.prog || '', lado: it.lado || 'D', lat: +it.lat, lon: +it.lon, ubic: it.ubic, kmAuto: !!it.kmAuto, id: it.id}); }
    n++;
  }
  // láminas armadas desde el mapa que quedaron sin señales: se borran
  p.laminas = p.laminas.filter(x => x === l || !x.zona || x.el.some(e => e.t === 'sen'));
  return n;
}
function clicZona(ll) {
  const L = window.L;
  zona.pts.push([ll.lat, ll.lng]);
  if (zona.pts.length === 1) { zona.capa = L.circleMarker(ll, {radius: 6, color: '#d32', weight: 3}).addTo(mapa); $('#mAviso').textContent = 'Ahora tocá la esquina opuesta'; return; }
  const [[a1, o1], [a2, o2]] = zona.pts, b = {s: Math.min(a1, a2), n: Math.max(a1, a2), w: Math.min(o1, o2), e: Math.max(o1, o2)};
  zona.capa.remove(); zona.capa = L.rectangle([[b.s, b.w], [b.n, b.e]], {color: '#d32', weight: 2, dashArray: '6 4', fillOpacity: 0.08}).addTo(mapa); zona.b = b;
  $('#mAviso').style.display = 'none';
  panelZona(b, false);
}
function panelZona(b, nueva) {
  const p = A_.proy(), adentro = e => tieneGps(e) && +e.lat >= b.s && +e.lat <= b.n && +e.lon >= b.w && +e.lon <= b.e, n = p.items.filter(i => i.cod !== 'PK' && adentro(i)).length;
  // láminas que ya tienen señales en esta zona (la importada del empalme, o una armada antes desde el mapa)
  const sensDe = l => l.el.filter(e => e.t === 'sen' && !e.demarcacion && adentro(e));
  const ls = (p.laminas || []).filter(l => sensDe(l).length >= 2).sort((x, y) => (!!x.zona - !!y.zona) || sensDe(y).length - sensDe(x).length);
  const P = $('#mZonaP');
  if (ls.length && !nueva) {
    const sueltas = l => [...p.items.filter(i => i.cod !== 'PK' && adentro(i)).map(it => ({it})), ...p.laminas.filter(x => x !== l).flatMap(x => sensDe(x).map(it => ({it, de: x})))];
    P.innerHTML = `<h4>Esta zona ya tiene lámina</h4><small>"Lámina nueva con todas": una lámina con las calzadas del mapa y todas las señales de la zona, las que ya estaban y las agregadas, tal como están en el mapa. "Agregar a…": las agregadas se suman al plano existente.</small>
      <div style="display:flex;flex-direction:column;gap:6px;margin:8px 0">${ls.map(l => { const k = sueltas(l).length; return `<button type="button" data-sumar="${esc(l.id)}"${k ? '' : ' disabled'} style="text-align:left;border:1px solid #ddd;border-radius:10px;background:#fff;padding:10px;min-height:44px"><b>Agregar a "${esc(l.nombre)}"</b><br><small>${k ? k + ' señal' + (k === 1 ? '' : 'es') + ' para agregar' : 'no hay señales sueltas para agregar'}</small></button>`; }).join('')}</div>
      <div class="acc"><button type="button" data-x>Cancelar</button><button type="button" data-nueva>Lámina nueva con todas</button></div>`;
    P.style.display = '';
    P.onclick = ev => {
      if (ev.target.closest('[data-x]')) { finZona(); return; }
      if (ev.target.closest('[data-nueva]')) { panelZona(b, true); return; }
      const bt = ev.target.closest('[data-sumar]'); if (!bt || bt.disabled) return;
      const l = ls.find(x => x.id === bt.dataset.sumar), k = sumarALamina(l, sueltas(l));
      A_.save(); A_.renderTabla && A_.renderTabla(); finZona(); dibujar(A_);
      A_.toast(k ? `${k} señal${k === 1 ? '' : 'es'} agregada${k === 1 ? '' : 's'} a "${l.nombre}"` : 'No se pudo: la lámina necesita al menos dos señales ubicadas en el mapa');
    };
    return;
  }
  const extra = (p.laminas || []).flatMap(l => sensDe(l)), nt = n + extra.length;
  P.innerHTML = `<h4>Lámina de esta zona</h4><small>${nt} señal${nt === 1 ? '' : 'es'} adentro${extra.length ? ` (${extra.length} de otra lámina)` : ''}. Pasan de las filas de la planilla a una lámina en planta, dibujadas donde están en el mapa, con los bordes de las calzadas.${navigator.onLine ? '' : '<br>Sin internet: las calzadas salen del trazado guardado con "Bajar mapa"; si no hay, solo el eje de la ruta.'}</small>
    <div class="acc"><button type="button" data-x>Cancelar</button><button type="button" class="ok" data-g${nt ? '' : ' disabled'}>Crear lámina</button></div>`;
  P.style.display = '';
  P.onclick = async ev => {
    if (ev.target.closest('[data-x]')) { finZona(); return; }
    if (!ev.target.closest('[data-g]')) return;
    P.querySelector('[data-g]').disabled = true; P.querySelector('[data-g]').textContent = 'Armando…';
    try {
      const r = await window.LAMAPA.crear(A_.proy(), zona.b, {extra}), p = A_.proy(), ids = new Set(r.ids);
      p.items = p.items.filter(i => !ids.has(i.id));
      // las que venían de otra lámina salen de ella; si una lámina queda sin señales, se borra
      for (const l of p.laminas || []) l.el = l.el.filter(e => !(e.t === 'sen' && ids.has(e.id)));
      p.laminas = (p.laminas || []).filter(l => l.el.some(e => e.t === 'sen')); (p.laminas || (p.laminas = [])).push(r.lam); A_.save(); A_.renderTabla && A_.renderTabla();
      finZona(); $('#dMapa').close();
      A_.toast(`Lámina creada (${r.ids.length} señales, escala 1:${r.escala}): revisala y ajustala`);
      window.LAM.editar(r.lam);
    } catch (e) { A_.toast(e.message || 'No se pudo armar la lámina'); P.querySelector('[data-g]').disabled = false; P.querySelector('[data-g]').textContent = 'Crear lámina'; }
  };
}
// postes reales marcados por el equipo en esta ruta (los de este proyecto ya están como filas PK)
let capaPostes = null, posteAbierto = null, posteTmp = null, ejeKmz = null;
const AP = () => window.__app;
function difKmz(q) {
  if (!ejeKmz || q.lat == null) return '';
  const r = window.GEO.km(ejeKmz, +q.lat, +q.lon); if (!r) return '';
  const d = Math.round(r.km - (+q.val || +q.km) * 1000);
  return `acá es el Km ${window.GEO.texto(r.km)}` + (Math.abs(d) < 3 ? ' (coincide)' : ` (${Math.abs(d)} m de diferencia)`);
}
async function dibujarPostes(A) {
  const L = window.L, p = A.proy(); ejeKmz = await A.ejeProy();
  if (!capaPostes) capaPostes = L.layerGroup().addTo(mapa); capaPostes.clearLayers();
  const enProy = new Set(p.items.map(i => i.id));
  for (const q of AP().postesRuta(AP().rutaN(p))) {
    if (enProy.has(q.id) || q.lat == null) continue;
    const icon = L.divIcon({className: 'mkPoste otro' + (q.est === 'N' ? ' n' : ''), html: esc(q.km) + (q.est ? ' ' + esc(q.est) : ''), iconSize: [40, 20], iconAnchor: [20, 10]});
    L.marker([+q.lat, +q.lon], {icon, title: 'Poste ' + q.km}).addTo(capaPostes)
      .bindPopup(`<div class="mpop"><b>Poste ${esc(q.km)}${q.est ? ' · ' + esc(q.est) : ''}</b><br>Marcado en la ruta (equipo)<br>Según el KMZ ${esc(difKmz({...q, val: q.km}))}<div class="row"><button data-poste="${esc(q.id)}">Número y letra</button></div></div>`);
  }
}
document.addEventListener('postes', () => { const d = document.getElementById('dMapa'); if (d && d.open && A_) dibujar(A_); });
function cerrarPoste() { $('#mPosteP').style.display = 'none'; posteAbierto = null; if (posteTmp) { posteTmp.remove(); posteTmp = null; } }
function panelPoste(d0) {
  const P = $('#mPosteP'), p = A_.proy(), st = {...d0};
  const pintar = async () => {
    const eje = await A_.ejeProy(); ejeKmz = eje;
    if (st.km == null && st.lat != null) { const pp = window.GEO.postePropuesto(eje, st.lat, st.lon); st.km = pp ? pp.km : null; st.dist = pp ? pp.dist : null; }
    if (st.lat != null && st._ll !== st.lat + ',' + st.lon) { st._ll = st.lat + ',' + st.lon; const ll = [st.lat, st.lon]; if (!posteTmp) posteTmp = window.L.circleMarker(ll, {radius: 10, color: '#d32', weight: 3, fillColor: '#fff', fillOpacity: 0.9}).addTo(mapa); else posteTmp.setLatLng(ll); if (st.ubic !== 'mapa') mapa.setView(ll, Math.max(mapa.getZoom(), 17)); }
    const ya = !st.id && st.km != null && AP().postesRuta(AP().rutaN(p)).find(q => +q.km === +st.km);
    P.innerHTML = `<h4>${st.id ? 'Poste' : 'Marcar poste'} · Ruta ${esc(p.ruta || '?')}</h4>
      <small>${st.lat == null ? (st.sinGps ? 'No hay GPS: tocá el mapa donde está el poste' : 'Buscando tu GPS… (o tocá el mapa donde está el poste)') : st.ubic === 'mapa' ? 'Ubicado donde tocaste el mapa' : `Ubicado con tu GPS (±${st.acc ?? '?'} m)`}</small>
      <div class="num"><button type="button" data-d="-1" aria-label="Uno menos">−</button><b>${st.km ?? '—'}</b><button type="button" data-d="1" aria-label="Uno más">+</button></div>
      <small>${st.dist != null && !st.tocado ? `Número del poste del KMZ más cercano (a ${Math.round(st.dist)} m)` : st.lat != null ? 'Según el KMZ ' + esc(difKmz({lat: st.lat, lon: st.lon, val: st.km})) : ''}${ya ? `<br><b>El poste ${esc(st.km)} ya estaba marcado: se mueve a este lugar</b>` : ''}</small>
      <div class="lets">${[['', 'Está bien'], ['N', 'N falta'], ['T', 'T'], ['P', 'P'], ['CH', 'CH']].map(([l, t]) => `<button type="button" data-l="${l}" aria-pressed="${(st.est || '') === l}">${t}</button>`).join('')}</div>
      <div class="acc"><button type="button" data-x>Cancelar</button>${st.id ? '<button type="button" data-b>Borrar</button>' : ''}<button type="button" class="ok" data-g${st.lat == null || st.km == null ? ' disabled' : ''}>✓ Guardar poste</button></div>`;
    P.style.display = '';
  };
  P.onclick = ev => {
    const b = ev.target.closest('button'); if (!b) return;
    if (b.dataset.d) { st.km = (+st.km || 0) + +b.dataset.d; st.tocado = true; pintar(); }
    else if (b.dataset.l != null) { st.est = b.dataset.l; pintar(); }
    else if (b.hasAttribute('data-x')) cerrarPoste();
    else if (b.hasAttribute('data-b')) { if (confirm(`¿Borrar el poste ${st.km}? Se borra también para el resto del equipo.`)) { AP().borrarPoste(p, st.id); cerrarPoste(); dibujar(A_); A_.toast('Poste borrado'); } }
    else if (b.hasAttribute('data-g')) {
      if (!st.id) { const ya = AP().postesRuta(AP().rutaN(p)).find(q => +q.km === +st.km); if (ya) st.id = ya.id; }
      AP().guardarPoste(p, {id: st.id, km: st.km, lat: st.lat, lon: st.lon, est: st.est, ubic: st.ubic});
      A_.toast(`Poste ${st.km}${st.est ? ' ' + st.est : ''} guardado` + (navigator.onLine ? '' : ' (se comparte con el equipo cuando haya internet)'));
      cerrarPoste(); dibujar(A_);
    }
  };
  posteAbierto = {st, pintar}; pintar();
}
// guarda en la tablet el fondo (satélite y mapa) de una franja alrededor de las señales del proyecto,
// o de lo que se ve en pantalla si todavía no hay señales ubicadas, para verlo después sin internet
const lon2x = (lo, z) => Math.floor((lo + 180) / 360 * 2 ** z);
const lat2y = (la, z) => { const r = la * Math.PI / 180; return Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * 2 ** z); };
async function bajarZona() {
  if (!navigator.onLine) { A_.toast('Para bajar el mapa hace falta internet (hacelo en la oficina)'); return; }
  // puntos a cubrir: el eje de la ruta del proyecto entre Desde y Hasta (o toda la ruta) + las señales ya puestas
  const p = A_.proy(), pts = [], pn = window.__app.progNum;
  const eje = window.GEO && p.ruta ? await window.GEO.cargar(p.ruta) : null;
  let d = pn(p.desde), h = pn(p.hasta); if (!isNaN(d) && !isNaN(h) && d > h) [d, h] = [h, d];
  const lo = isNaN(d) ? -Infinity : d - 500, hi = isNaN(h) ? Infinity : h + 500;
  if (eje) for (const q of eje.tramos) for (let i = 0; i < q.length; i++) {
    const [a1, o1, k1] = q[i]; if (k1 < lo || k1 > hi) continue; pts.push({lat: a1, lng: o1});
    const n = q[i + 1]; if (n) for (let t = 1; t < 8; t++) pts.push({lat: a1 + (n[0] - a1) * t / 8, lng: o1 + (n[1] - o1) * t / 8});   // relleno entre vértices
  }
  capa.eachLayer(mk => mk.getLatLng && pts.push(mk.getLatLng()));
  const porRuta = !!eje && pts.length > 0;
  if (!pts.length) { const bb = mapa.getBounds(); pts.push(bb.getNorthWest(), bb.getSouthEast(), bb.getCenter()); }
  const set = new Set();
  for (let z = 12; z <= 18; z++) {
    const r = z >= 15 ? 1 : 0;   // franja de un tile a cada lado del eje (en z18 ≈ 120 m, en z17 ≈ 250 m)
    pts.forEach(q => { const x = lon2x(q.lng, z), y = lat2y(q.lat, z); for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) set.add(`${z}/${x + dx}/${y + dy}`); });
    if (!porRuta && !capa.getLayers().length) { const bb = mapa.getBounds(); for (let x = lon2x(bb.getWest(), z); x <= lon2x(bb.getEast(), z); x++) for (let y = lat2y(bb.getNorth(), z); y <= lat2y(bb.getSouth(), z); y++) if (set.size < 3000) set.add(`${z}/${x}/${y}`); }
  }
  const MAX = 12000, tiles = [...set].slice(0, MAX), urls = [];
  tiles.forEach(t => { const [z, x, y] = t.split('/'); urls.push(`https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`); });
  // (el mapa de calles de OpenStreetMap no permite bajarlo en cantidad: se guarda solo lo que ya se miró con internet)
  const que = porRuta ? `la Ruta ${p.ruta}${isNaN(d) || isNaN(h) ? ' completa' : ` del Km ${p.desde} al ${p.hasta}`}` : 'la zona que se ve';
  const mb = Math.round(urls.length * 18 / 1024);
  if (!confirm(`Se va a guardar el satélite de ${que}: ${urls.length} imágenes (unos ${mb} MB).${set.size > MAX ? ' Es mucho: se baja una parte; poné Desde y Hasta en el proyecto para bajar solo el tramo.' : ''} Conviene hacerlo con wifi. ¿Seguir?`)) return;
  const c = await caches.open('senal-mapas'); let hechas = 0, fallas = 0;
  const av = $('#mAviso'), cola = urls.slice(); av.textContent = '⬇ Bajando el mapa: 0 %'; av.style.display = '';
  const trabajar = async () => { while (cola.length) { const u = cola.shift(); try { if (!(await c.match(u))) { const r = await fetch(u, {mode: 'no-cors'}); await c.put(u, r); } } catch (e) { fallas++; } hechas++; if (hechas % 20 === 0) av.textContent = `⬇ Bajando el mapa: ${Math.round(hechas / urls.length * 100)} % (podés seguir usando el mapa)`; } };
  await Promise.all([1, 2, 3, 4, 5, 6].map(trabajar));
  if (window.LAMAPA) { av.textContent = '⬇ Bajando el trazado de las calles (para las láminas)…'; await window.LAMAPA.bajarTramo(pts.map(q => [q.lat, q.lng]).filter((_, i) => i % 40 === 0), (n, t) => { av.textContent = `⬇ Trazado de las calles: ${n} de ${t}`; }); }
  av.style.display = 'none';
  A_.toast(fallas ? `Mapa guardado (faltaron ${fallas} imágenes: volvé a tocar el botón para completarlas)` : 'Satélite guardado: elegí la capa Satélite para verlo sin internet');
}
let A_ = null;
// abre el mapa; si se está editando una señal sin ubicación, tocar el mapa la ubica ahí
window.abrirMapa = async A => {
  A_ = A;
  const d = $('#dMapa') || armar();
  d.showModal();
  try { await cargarLeaflet(); } catch (e) { d.close(); A.toast('El mapa necesita internet la primera vez'); return; }
  const L = window.L;
  if (!mapa) {
    mapa = L.map('mMapa', {zoomControl: true}); window.__mapa = mapa;   // para pruebas
    const osm = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {maxZoom: 19, attribution: '© OpenStreetMap'}).addTo(mapa);
    const sat = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {maxZoom: 19, attribution: 'Imágenes © Esri'});
    L.control.layers({'Mapa (OpenStreetMap)': osm, 'Satélite': sat}).addTo(mapa);
    L.control.scale({imperial: false}).addTo(mapa);
    capa = L.layerGroup().addTo(mapa);
    mapa.setView([-32.8, -56], 7);
    const lejos = () => document.getElementById('mMapa').classList.toggle('mLejos', mapa.getZoom() < 14); mapa.on('zoomend', lejos);
    mapa.on('dragstart', () => { siguiendo = false; $('#mYo').setAttribute('aria-pressed', 'false'); });
    mapa.on('locationerror', () => A.toast('No se pudo obtener tu ubicación'));
    mapa.on('click', ev => {
      if (cro) { clicCro(ev.latlng); return; }
      if (pegando) { pegar(ev.latlng); return; }
      if (sel) { if (sel.llevar) llevarSel(ev.latlng); return; }
      if (zona) { clicZona(ev.latlng); return; }
      if (lamUb) { lamUb.c = [ev.latlng.lat, ev.latlng.lng]; aplicarLam(); return; }
      if (posteAbierto) { const s = posteAbierto.st; s.lat = +ev.latlng.lat.toFixed(7); s.lon = +ev.latlng.lng.toFixed(7); s.ubic = 'mapa'; if (!s.tocado) s.km = null; posteAbierto.pintar(); return; }
      if (agregar) { ultPos = [ev.latlng.lat, ev.latlng.lng]; agregar = false; $('#mNueva').setAttribute('aria-pressed', 'false'); $('#mAviso').style.display = 'none'; $('#dMapa').close(); A_.nuevaEn(ev.latlng.lat, ev.latlng.lng); return; }
      if (!ubicar) return;
      ultPos = [ev.latlng.lat, ev.latlng.lng]; ubicar.lat = +ev.latlng.lat.toFixed(7); ubicar.lon = +ev.latlng.lng.toFixed(7); ubicar.ubic = 'mapa'; A.save();
      const it = ubicar; A.actualizarKm(it, it.cod !== 'PK' && isNaN(A.progNum(it.prog))).then(t => A.toast(t ? 'Señal ubicada · Km ' + t : `Señal ubicada (Km ${it.prog || '—'}): arrastrala para afinar`));
      ubicar = null; $('#mAviso').style.display = 'none'; dibujar(A);
    });
    d.addEventListener('click', async ev => {
    const k = ev.target.closest('[data-km]'); if (!k) return;
    const it = window.APP.todasSenales(A.proy()).find(i => i.id === k.dataset.km); if (!it) return;
    // la progresiva a mano (ej. la del odómetro): la señal no se mueve; el Km que da el mapa queda anotado aparte
    const r = it.lat != null && A.kmDe ? await A.kmDe(+it.lat, +it.lon) : null;
    const nuevo = prompt(`Km de esta señal (la señal no se mueve en el mapa)${r ? `\nSegún el mapa: ${window.GEO.texto(r.km)}` : ''}`, it.prog || ''); if (nuevo == null || !nuevo.trim()) return;
    if (r) it.kmMapa = window.GEO.texto(r.km);
    it.prog = nuevo.trim(); it.kmAuto = false; it.kmMano = true; A.save(); A.renderTabla && A.renderTabla(); dibujar(A); A.toast('Km ' + it.prog + ' (a mano)');
  });
  d.addEventListener('click', ev => {
    const b = ev.target.closest('[data-poste]'); if (!b) return; mapa.closePopup();
    const p = A.proy(), it = p.items.find(i => i.id === b.dataset.poste), q = AP().postesRuta(AP().rutaN(p)).find(x => x.id === b.dataset.poste), o = it || q; if (!o) return;
    panelPoste({id: o.id, km: +(it ? it.val : q.km), est: o.est || '', lat: o.lat != null ? +o.lat : null, lon: o.lon != null ? +o.lon : null, ubic: o.ubic || 'gps', tocado: true});
  });
  d.addEventListener('click', ev => {
    const b = ev.target.closest('[data-cop]'); if (!b) return;
    const it = window.APP.todasSenales(A.proy()).find(i => i.id === b.dataset.cop); if (!it) return;
    mapa.closePopup(); copiar([it]);
  });
  d.addEventListener('click', ev => {
    const b = ev.target.closest('[data-del]'); if (!b) return;
    const it = window.APP.todasSenales(A.proy()).find(i => i.id === b.dataset.del); if (!it) return;
    if (!confirm(`¿Borrar ${it.cod === 'PK' ? 'el poste ' + it.val : it.cod + ' del Km ' + (it.prog || '—')}? No se puede deshacer.`)) return;
    mapa.closePopup(); AP().borrarSenales([it.id]); dibujar(A); A.toast('Señal borrada');
  });
  d.addEventListener('click', ev => { const b = ev.target.closest('[data-ed]'); if (!b) return; const it = A.proy().items.find(i => i.id === b.dataset.ed); if (it) { d.close(); A.cargar(it); return; } const ls = window.APP.todasSenales(A.proy()).find(i => i.id === b.dataset.ed); const l = ls && (A.proy().laminas || []).find(x => x.id === ls._lam); if (l) { d.close(); window.LAM.editar(l); } });
  }
  setTimeout(() => mapa.invalidateSize(), 50);
  if (sel) { sel = null; $('#mSelP').style.display = 'none'; }
  pegando = false; if (cro) finCro();
  ubicar = null; agregar = false; $('#mNueva').setAttribute('aria-pressed', 'false'); $('#mAviso').style.display = 'none';
  const ed = A.editando();
  if (ed && !tieneGps(ed)) { ubicar = ed; $('#mAviso').textContent = `Tocá el mapa donde está la señal ${ed.cod} del Km ${ed.prog || 'PK ' + ed.val} para ubicarla.`; $('#mAviso').style.display = ''; }
  dibujar(A);
  // recién importado (o con señales sin ubicar): se ubican solas por su Km, y las láminas a escala con sus señales de referencia
  const faltan = window.APP.todasSenales(A.proy()).filter(i => !tieneGps(i)).length;
  if (faltan && String(A.proy().ruta || '').trim() && !ed) setTimeout(() => ubicarPorKm(), 300);
  siguiendo = !ed && !ultPos; $('#mYo').setAttribute('aria-pressed', siguiendo);   // editando una señal: el mapa se queda en la señal
  seguirYo();
  setTimeout(() => {
    if (ed && tieneGps(ed)) mapa.setView([+ed.lat, +ed.lon], 17);
    else if (ultPos) mapa.setView(ultPos, Math.max(mapa.getZoom(), 17));
    else if (capa.getLayers().length) ajustar();
    else if (!ubicar) { if (yoPos) mapa.setView(yoPos, 16); else centrarYo = true; }
  }, 80);
};
})();
