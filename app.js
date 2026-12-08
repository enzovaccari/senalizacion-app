{
'use strict';
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const LADOS = {LI:'lat. Izq', I:'Izquierda', A:'Ambos', D:'Derecha', LD:'lat. Der'};

/* ---------- almacenamiento ---------- */
const KEY = 'senal.v1';
let DB;
try { DB = JSON.parse(localStorage.getItem(KEY)) || null; } catch (e) { DB = null; }
if (!DB) DB = {proyectos: [], actual: null, custom: [], recientes: []};
if (!DB.letras) DB.letras = [{l: 'N', d: 'Nuevo'}, {l: 'T', d: 'Cambiar todo'}, {l: 'R', d: 'Retirar'}, {l: 'P', d: 'Cambiar poste'}, {l: 'CH', d: 'Cambiar chapa'}];
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(DB)); } catch (e) { toast('No se pudo guardar: memoria llena'); } };
let idb = null;
const idbOpen = () => new Promise(res => {
  try {
    const r = indexedDB.open('senal-fotos', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('f');
    r.onsuccess = () => { idb = r.result; res(idb); };
    r.onerror = () => res(null);
  } catch (e) { res(null); }
});
const fotoPut = (id, data) => new Promise(res => { if (!idb) return res(); const t = idb.transaction('f', 'readwrite'); t.objectStore('f').put(data, id); t.oncomplete = res; t.onerror = res; });
const fotoGet = id => new Promise(res => { if (!idb) return res(null); const r = idb.transaction('f').objectStore('f').get(id); r.onsuccess = () => res(r.result || null); r.onerror = () => res(null); });
const fotoDel = id => { if (idb) idb.transaction('f', 'readwrite').objectStore('f').delete(id); };

/* ---------- catálogo ---------- */
// catálogo: primero las señales DNV (bloques del CAD del usuario); del catálogo anterior quedan las que no están ahí (informativas, servicios, PK, veletas…)
const DNV = window.CATALOGO_DNV || [], codDNV = new Set(DNV.map(s => s.cod));
const BASE = CATALOGO_BASE.map(([cod, nom, g, forma, gli]) => ({cod, nom, g, forma, gli})).filter(s => !codDNV.has(s.cod) && !(DNV.length && (s.g === 'R' || s.g === 'P')));
// informativas: se diseñan en el editor (informativas.js); las informativas viejas del catálogo base quedan solo para proyectos anteriores
const INF_SEN = {cod: 'INF', nom: 'Señal informativa (diseñar)', g: 'I', med: ''};
// pantalla diseñada: se nombra según su tipo (el color de fondo), no como "informativa" si es reglamentaria o preventiva
const tipoPantalla = dis => { const c = dis && dis.fondo && dis.fondo.color; return c === 'reglamentaria' ? 'Pantalla reglamentaria' : c === 'amarillo' ? 'Pantalla preventiva' : 'Pantalla informativa'; };
const nomSen = it => it.cod === 'INF' ? tipoPantalla(it.lay && it.lay.dis) + ' (diseño propio)' : sen(it.cod).nom;
// reglamentaria o preventiva diseñada: sin código inventado, solo su nombre
const codSen = it => it.cod === 'INF' && tipoPantalla(it.lay && it.lay.dis) !== 'Pantalla informativa' ? '' : it.cod;
const nombreCompleto = it => [codSen(it), nomSen(it)].filter(Boolean).join(' — ');
const catalogo = () => [...DNV, INF_SEN, ...BASE, ...DB.custom.map(c => ({...c, g: 'X'}))];
const catalogoLista = () => catalogo().filter(s => !(window.INF && s.g === 'I' && s.cod !== 'INF'));
const sen = cod => catalogo().find(s => s.cod === cod) || {cod, nom: cod, g: 'X', forma: 'rect', gli: cod};

/* ---------- progresivas ---------- */
// "13.250" -> 13250 m · "13+1040" -> 14040 m · "1+1177" -> 2177 m · "13" -> 13000 m
function progNum(t) {
  t = String(t || '').trim().replace(/\s/g, '');
  if (/^-\d/.test(t)) return -progNum(t.slice(1));   // antes del origen de la ruta
  let m;
  if ((m = t.match(/^(\d+)[+kK](\d+)$/))) return +m[1] * 1000 + +m[2];
  if ((m = t.match(/^(\d+)[.,](\d{1,3})$/))) return +m[1] * 1000 + +m[2].padEnd(3, '0');
  if ((m = t.match(/^(\d+)$/))) return +m[1] * 1000;
  return NaN;
}
function progAdd(t, d) {
  t = String(t || '').trim();
  let m;
  if ((m = t.match(/^(\d+)\+(\d+)$/))) return m[1] + '+' + Math.max(0, +m[2] + d);
  const n = progNum(t);
  const v = Math.max(0, (isNaN(n) ? 0 : n) + d);
  return Math.floor(v / 1000) + '.' + String(v % 1000).padStart(3, '0');
}
// Nomenclatura de los proyectos: Nº Ruta - inicio (xxxKyyy) - final (wwwKzzz) - Año - Versión (A, B, C…)
const kDNV = t => { const n = progNum(t); return isNaN(n) ? '' : String(Math.floor(n / 1000)).padStart(3, '0') + 'k' + String(n % 1000).padStart(3, '0'); };
function nombreDNV(p) {
  const r = String(p.ruta || '').trim(), d = kDNV(p.desde), h = kDNV(p.hasta);
  if (!r || !d || !h) return '';
  return [r, d, h, String(p.fecha || '').slice(0, 4) || new Date().getFullYear(), (p.ver || 'A').toUpperCase()].join(' - ');
}
// "19-120K500-145K300-2025-A ..." -> {ruta, desde, hasta, anio, ver}; null si no sigue la nomenclatura
function leerNombre(s) {
  const m = String(s || '').match(/(\d+[A-Za-z]?)\s*-\s*(\d+)\s*[Kk]\s*(\d{1,3})\s*-\s*(\d+)\s*[Kk]\s*(\d{1,3})\s*-\s*(\d{4})(?:\s*-\s*([A-Za-z]{1,2})(?![A-Za-z]))?/);
  if (!m) return null;
  const k = (a, b) => a + '.' + b.padStart(3, '0');
  return {ruta: m[1], desde: k(m[2], m[3]), hasta: k(m[4], m[5]), anio: m[6], ver: (m[7] || 'A').toUpperCase()};
}
const sigVer = v => { v = (v || 'A').toUpperCase(); return v === 'Z' ? 'AA' : v.slice(0, -1) + String.fromCharCode(v.slice(-1).charCodeAt(0) + 1); };
// dibujo de la señal: si se retira (letra R) va en gris
const layDe = it => it && it.est === 'R' ? {...(it.lay || {}), gris: true} : it && it.lay;
const itemNum = it => it.cod === 'PK' ? (it.prog ? progNum(it.prog) : (+it.val || 0) * 1000) - 0.5 : progNum(it.prog);

/* ---------- dibujo de señales: ver dibujos.js ---------- */
const {svgSen, pngSen, caja, SPAN} = window.DIBUJO;

/* ---------- estado de la pantalla ---------- */
const F = {lado: 'D', est: '', cod: null, pic: null, rot: 0, esp: false, fotos: [], lat: null, lon: null, edit: null};
// pictograma encima de una pantalla en blanco; "Espejar" en esas pantallas da vuelta solo el pictograma
const picDe = it => { if (!it || !it.pic) return null; const ps = sen(it.pic); return it.esp && sen(it.cod).pl ? {...ps, _esp: true} : ps; };
// "Espejar" es solo para pictogramas: las señales con texto o número no se espejan
const TEXTO_FIJO = new Set(['E-DE', 'PK', 'VEL', 'R-1', 'R-2', 'INF']);
const puedeEspejar = (s, pic) => s.pl ? !!pic : !(s.var === 'num' || TEXTO_FIJO.has(s.cod) || window.DIBUJO.prims(s, '', false).some(p => p.t === 'text'));
const proy = () => DB.proyectos.find(p => p.id === DB.actual);
function nuevoProyecto() {
  const p = {id: uid(), nombre: 'Proyecto nuevo', ruta: '', tramo: '', desde: '', hasta: '', fecha: new Date().toISOString().slice(0, 10), equipo: '', proy: '', proyF: '', sup: '', supF: '', eje: '', ejeF: '', lic: '', lam: 1, ver: 'A', items: []};
  DB.proyectos.push(p); DB.actual = p.id; save(); return p;
}
if (!proy()) { if (DB.proyectos[0]) DB.actual = DB.proyectos[0].id; else nuevoProyecto(); }

let tt;
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 2200); }
function confirmar(txt, si = 'Borrar') {
  return new Promise(res => {
    const d = $('#dConf'); $('#confTxt').textContent = txt; $('#confSi').textContent = si;
    const fin = v => { d.close(); $('#confSi').onclick = $('#confNo').onclick = null; res(v); };
    $('#confSi').onclick = () => fin(true); $('#confNo').onclick = () => fin(false);
    d.showModal();
  });
}
const segSet = (id, v) => document.querySelectorAll(id + ' button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v));
function renderLetras() {
  $('#segEst').innerHTML = [...DB.letras, {l: '', d: 'ninguna'}].map(x => `<button data-v="${esc(x.l)}" title="${esc(x.d)}"><b>${esc(x.l || '—')}</b><span>${esc(x.d)}</span></button>`).join('') + '<button data-add="1" title="Agregar una letra nueva"><b>+</b><span>nueva</span></button>';
  segSet('#segEst', F.est);
}
const letDesc = l => (DB.letras.find(x => x.l === l) || {}).d || '';

// título de las láminas, como en los proyectos de la DNV: "39 - 019k650 - 101k600"
function titulo(p) {
  const d = kDNV(p.desde), h = kDNV(p.hasta);
  if (p.ruta && d && h) return [p.ruta, d, h].join(' - ') + (p.tramo ? ' ' + p.tramo : '');
  return ['Ruta ' + (p.ruta || '?'), p.desde, p.hasta].filter(Boolean).join(' - ') + (p.tramo ? ' ' + p.tramo : '');
}
function renderProys() {
  $('#selProy').innerHTML = DB.proyectos.map(p => `<option value="${esc(p.id)}"${p.id === DB.actual ? ' selected' : ''}>${esc(p.nombre)}</option>`).join('');
}
function filas(p) { // agrupa por progresiva: una fila por Km, como la planilla
  const its = [...p.items].sort((a, b) => itemNum(a) - itemNum(b) || a.t - b.t);
  const rows = [];
  for (const it of its) {
    const key = it.cod === 'PK' ? 'PK' + it.id : String(it.prog).trim();
    let r = rows.find(x => x.key === key);
    if (!r) { r = {key, prog: it.prog, pk: it.cod === 'PK' ? it : null, LI: [], I: [], D: [], LD: [], obs: []}; rows.push(r); }
    if (it.cod === 'PK') continue;
    if (it.lado === 'A') { r.I.push({it, mir: false}); r.D.push({it, mir: true}); } else r[it.lado].push({it, mir: it.lado === 'D' || it.lado === 'LD'});
    const o = [medEnObs(sen(it.cod)) ? it.med : '', it.obs].filter(Boolean).join(' · '); if (o && !r.obs.includes(o)) r.obs.push(o);
  }
  return rows;
}
// las medidas van a OBS. solo en pantallas rectangulares e informativas (en las demás la medida es la estándar)
const medEnObs = s => ['E-PA', 'R-00', 'E-DE'].includes(s.cod) || ['I', 'S', 'X'].includes(s.g) || (s.g === 'E' && /^rect/.test(s.forma || ''));
const mirrorable = s => ['veleta', 'chevron'].includes(s.forma) || ['CHEV', 'CHEV-C', 'VEL'].includes(s.cod);
// espejo final: el automático por lado (veletas, chevrones) combinado con el que elige el usuario
const espejo = (mir, s, it) => (!!mir && mirrorable(s)) !== (!!it.esp && !s.pl && puedeEspejar(s, null));
const normRot = r => { r = Math.round(+r || 0) % 360; return r < 0 ? r + 360 : r; };
const sincVistos = new Set();
function renderTabla() {
  try { renderModo(); const n = rutaN(proy()); if (n != null && !sincVistos.has(n)) { sincVistos.add(n); setTimeout(() => sincPostes(n), 800); } } catch (e) {}
  const p = proy();
  $('#tit').textContent = 'Planilla · ' + titulo(p);
  const n = p.items.filter(i => i.cod !== 'PK').length;
  $('#cnt').textContent = n + (n === 1 ? ' señal' : ' señales') + ((p.laminas || []).length ? ` · ${p.laminas.length} lámina${p.laminas.length > 1 ? 's' : ''}` : '');
  $('#sub').textContent = [p.fecha, p.equipo].filter(Boolean).join(' · ');
  const tb = $('#tabla tbody');
  if (!p.items.length && !(p.laminas || []).length) { tb.innerHTML = `<tr><td colspan="6" class="empty"><b>Todavía no hay señales</b>Cargá la primera con el formulario. Se ordenan solas por Km.</td></tr>`; return; }
  const cell = arr => `<div class="cell">${arr.map(({it, mir}) => { const s = sen(it.cod); const m = espejo(mir, s, it);
    return `<span class="sg${F.edit === it.id ? ' ed' : ''}" data-id="${esc(it.id)}" title="${esc(nombreCompleto(it))}">${svgSen(s, it.val, 44, m, picDe(it), layDe(it), it.rot)}${it.est ? `<span class="lt" title="${esc(letDesc(it.est))}">${esc(it.est)}</span>` : ''}${it.ley ? `<span class="cap">${esc(it.ley)}</span>` : ''}${it.fotos && it.fotos.length ? '📷' : ''}</span>`; }).join('')}</div>`;
  // láminas en planta intercaladas en su lugar (como van a salir en el PDF)
  const L = window.LAM ? (p.laminas || []).slice().sort((x, y) => window.LAM.orden(x) - window.LAM.orden(y)) : []; let li = 0;
  // la lámina se desglosa en la planilla: una fila por Km con sus señales (en el PDF y el CAD sale como lámina en planta)
  const filaLam = l => {
    const ss = l.el.filter(e => e.t === 'sen' && !e.demarcacion), grupos = new Map();   // la demarcación sobre el pavimento no va en la planilla
    ss.forEach(e => { const k = e.prog ? (e.kmAuto && !e.lat ? '≈ ' : '') + e.prog : '—'; if (!grupos.has(k)) grupos.set(k, {prog: k, LI: [], I: [], D: [], LD: [], obs: []}); const g = grupos.get(k), ld = e.lado || 'D'; (g[ld] || g.D).push({it: e, mir: ld === 'D' || ld === 'LD'}); if (e.med) g.obs.push(e.med); if (e.ley) g.obs.push(e.ley.replace(/\n/g, ' ')); });
    const gs = [...grupos.values()].sort((x, y) => (progNum(x.prog.replace('≈ ', '')) || 1e12) - (progNum(y.prog.replace('≈ ', '')) || 1e12));
    const celda = arr => `<div class="cell">${arr.map(({it, mir}) => { const s = sen(it.cod); return `<span class="sg" data-lam="${esc(l.id)}" title="${esc(nombreCompleto(it))}">${svgSen(s, it.val, 44, espejo(mir, s, it), picDe(it), layDe(it), it.rot)}${it.est ? `<span class="lt">${esc(it.est)}</span>` : ''}</span>`; }).join('')}</div>`;
    return `<tr class="lamrow"><td colspan="6"><button class="lamb" data-lam="${esc(l.id)}"><span class="lamth" style="font-size:34px;text-align:center">📐</span><span><b>📐 Lámina en planta: ${esc(l.nombre)}</b><small>${ss.length} señales · en el PDF y el CAD va como lámina · tocá para verla y editarla</small></span></button></td></tr>`
      + gs.map(g => `<tr class="lamsen"><td class="km">${esc(g.prog)}</td><td class="c">${celda(g.LI)}</td><td class="izq">${celda(g.I)}</td><td>${celda(g.D)}</td><td class="c">${celda(g.LD)}</td><td class="meta">${esc(g.obs.join(' · '))}</td></tr>`).join('');
  };
  const antes = r => { let s = ''; const n = r.pk ? itemNum(r.pk) : progNum(r.prog); while (li < L.length && window.LAM.orden(L[li]) < n) s += filaLam(L[li++]); return s; };
  tb.innerHTML = filas(p).map(r => antes(r) + (r.pk
    ? `<tr><td class="km"><span class="sg${F.edit === r.pk.id ? ' ed' : ''}" data-id="${esc(r.pk.id)}"><span class="pk">PK ${esc(r.pk.val)}</span>${r.pk.est ? `<span class="lt">${esc(r.pk.est)}</span>` : ''}</span></td><td class="c"></td><td class="izq"></td><td></td><td class="c"></td><td class="meta">${esc(r.pk.obs || '')}</td></tr>`
    : `<tr><td class="km">${esc(r.prog)}</td><td class="c">${cell(r.LI)}</td><td class="izq">${cell(r.I)}</td><td>${cell(r.D)}</td><td class="c">${cell(r.LD)}</td><td class="meta">${esc(r.obs.join(' · '))}</td></tr>`)).join('') + L.slice(li).map(filaLam).join('');
}
document.addEventListener('click', ev => { const b = ev.target.closest('[data-lam]'); if (!b) return; const l = (proy().laminas || []).find(x => x.id === b.dataset.lam); if (l) window.LAM.editar(l); });
function renderSel() {
  const b = $('#btnSel');
  if (!F.cod) { b.classList.remove('ok'); b.innerHTML = '<span>Tocá para elegir del catálogo</span>'; $('#infRow').style.display = 'none'; return; }
  const s = sen(F.cod); b.classList.add('ok');
  const puede = puedeEspejar(s, F.pic); if (!puede) F.esp = false;
  $('#btnEsp').style.display = puede ? '' : 'none';
  $('#btnEsp').textContent = s.pl ? '⇋ Espejar pictograma' : '⇋ Espejar';
  b.innerHTML = svgSen(s, $('#inVal').value, 60, F.esp && !s.pl, picDe({cod: s.cod, pic: F.pic, esp: F.esp}), F.est === 'R' ? {...(s.cod === 'INF' && F.dis ? {dis: F.dis} : {}), gris: true} : s.cod === 'INF' && F.dis ? {dis: F.dis} : null, F.rot) + `<span><b>${esc(codSen({cod: s.cod, lay: {dis: F.dis}}))}</b>${esc(s.cod === 'INF' ? nomSen({cod: 'INF', lay: {dis: F.dis}}) : s.nom)}${s.med ? `<small style="display:block;color:var(--mute)">${esc(s.med)}</small>` : ''}</span>`;
  $('#lblVal').textContent = s.cod === 'PK' ? 'Número de PK' : s.cod === 'VEL' ? 'Cantidad (va en el texto)' : s.cod === 'P-AM' ? 'Altura (ej. 4.20 m)' : s.var === 'num' ? 'Número / valor en la señal' : s.pl ? 'Texto en la señal (una o varias líneas)' : 'Valor en la señal';
  $('#picRow').style.display = s.pl ? '' : 'none';
  $('#infRow').style.display = s.cod === 'PK' ? 'none' : '';
  $('#infDis').textContent = s.cod === 'INF' ? '✎ Diseñar / editar la señal' : '✎ Hacerla pantalla (textos, flechas, ruteros, pictogramas)';
  $('#infPlant').style.display = s.cod === 'INF' ? '' : 'none';
  $('label[for=inMed]').textContent = medEnObs(s) ? 'Medidas (van en OBS.)' : 'Medidas (no van en la planilla)';
  const vel = s.cod === 'VEL'; $('#velRow').style.display = vel ? '' : 'none'; $('#inVal').closest('div').style.visibility = vel ? 'hidden' : '';
  if (vel) segSet('#segVel', $('#inVal').value);
  $('#picVis').innerHTML = F.pic ? svgSen(sen(F.pic), '', 36) + `<span>${esc(F.pic)} · ${esc(sen(F.pic).nom)}</span>` : '<span>Ninguno</span>';
  $('#picQuitar').style.display = F.pic ? '' : 'none';
  if (document.activeElement !== $('#inRot')) $('#inRot').value = F.rot || 0;
  $('#btnEsp').setAttribute('aria-pressed', F.esp ? 'true' : 'false');
}
function renderRecent() {
  $('#recent').innerHTML = DB.recientes.slice(0, 12).map(c => { const s = sen(c); return `<button data-c="${esc(c)}" title="${esc(s.nom)}">${svgSen(s, '', 36)}${esc(c)}</button>`; }).join('');
}
function renderFotos() {
  Promise.all(F.fotos.map(fotoGet)).then(ds => {
    $('#thumbs').innerHTML = ds.map((d, i) => d ? `<div><img src="${d}" alt="foto ${i + 1}"><button data-i="${i}" aria-label="Quitar foto">×</button></div>` : '').join('');
  });
}
function limpiar(mantener = true) {
  F.cod = mantener ? F.cod : null; if (!mantener) F.pic = null; F.fotos = []; F.lat = F.lon = null; F.edit = null; F.rot = 0; F.esp = false; F.kmAuto = false; F.est = ''; segSet('#segEst', '');   // cada señal nueva arranca sin letra
  $('#inVal').value = ''; $('#inLey').value = ''; $('#inObs').value = ''; $('#inMed').value = '';
  if (F.cod && sen(F.cod).med) { $('#inMed').value = sen(F.cod).med; $('#inMed').dataset.auto = '1'; }
  $('#gpsTxt').textContent = ''; $('#formTit').textContent = 'Nueva señal'; $('#btnGuardar').textContent = 'Guardar señal'; $('#edBar').style.display = 'none';
  renderSel(); renderFotos(); renderTabla();
}
function cargar(it) {
  F.edit = it.id; F.kmAuto = !!it.kmAuto; F.cod = it.cod; F.pic = it.pic || null; F.dis = it.lay && it.lay.dis ? JSON.parse(JSON.stringify(it.lay.dis)) : null; F.rot = normRot(it.rot); F.esp = !!it.esp; F.lado = it.lado; F.est = it.est; F.fotos = [...(it.fotos || [])]; F.lat = it.lat; F.lon = it.lon;
  $('#inProg').value = it.prog || ''; $('#inVal').value = it.val || ''; $('#inLey').value = it.ley || ''; $('#inObs').value = it.obs || ''; $('#inMed').value = it.med || '';
  segSet('#segLado', F.lado); renderLetras();
  $('#gpsTxt').textContent = it.lat ? `GPS ${(+it.lat).toFixed(5)}, ${(+it.lon).toFixed(5)}` : 'Sin ubicación: tocá "Ubicar aquí con GPS" o ubicala en el Mapa';
  $('#formTit').textContent = 'Editando señal'; $('#btnGuardar').textContent = 'Guardar cambios'; $('#edBar').style.display = 'flex';
  renderSel(); renderFotos(); renderTabla(); progHint();
  $('#form').scrollIntoView({behavior: 'smooth', block: 'start'});
}
function progHint() {
  const v = $('#inProg').value.trim(), n = progNum(v);
  $('#progHint').textContent = !v ? '' : isNaN(n) ? 'No entiendo ese Km. Usá 13.250 ó 13+1040.' : `= ${(n / 1000).toFixed(3)} km desde el origen`;
}

/* ---------- guardar ---------- */
function pedirGps(it) {
  if (!navigator.geolocation) return;
  $('#gpsTxt').textContent = 'Buscando GPS…';
  navigator.geolocation.getCurrentPosition(pos => {
    it.lat = +pos.coords.latitude.toFixed(6); it.lon = +pos.coords.longitude.toFixed(6); save();
    if (F.edit === it.id || !F.edit) $('#gpsTxt').textContent = `GPS ${it.lat.toFixed(5)}, ${it.lon.toFixed(5)} (±${Math.round(pos.coords.accuracy)} m)`;
  }, () => { $('#gpsTxt').textContent = 'Sin GPS (se guardó igual)'; }, {enableHighAccuracy: true, timeout: 8000, maximumAge: 15000});
}
$('#btnGuardar').onclick = () => {
  const p = proy(), prog = $('#inProg').value.trim();
  if (!F.cod) { toast('Elegí una señal del catálogo'); return; }
  if (F.cod !== 'PK' && isNaN(progNum(prog))) { toast('Falta el Km o no se entiende'); $('#inProg').focus(); return; }
  if (F.cod === 'PK' && !$('#inVal').value.trim()) { toast('Poné el número de PK'); $('#inVal').focus(); return; }
  const data = {prog, lado: F.lado, cod: F.cod, pic: sen(F.cod).pl ? F.pic : null, val: $('#inVal').value.trim(), ley: $('#inLey').value.trim(), est: F.est, med: $('#inMed').value.trim(), obs: $('#inObs').value.trim(), fotos: F.fotos, rot: normRot(F.rot), esp: !!F.esp, kmAuto: !!F.kmAuto, lay: F.cod === 'INF' && F.dis ? {dis: F.dis} : undefined};
  let it;
  if (F.edit) { it = p.items.find(i => i.id === F.edit); Object.assign(it, data); toast('Cambios guardados'); }
  else { it = {id: uid(), t: Date.now(), lat: F.lat, lon: F.lon, ...data}; p.items.push(it); toast(`${F.cod} guardada en ${prog || 'PK ' + data.val}`); if ($('#gpsAuto').checked && !it.lat) pedirGps(it); }
  DB.recientes = [F.cod, ...DB.recientes.filter(c => c !== F.cod)].slice(0, 12);
  save(); renderRecent(); limpiar(true);
  if (it.cod === 'PK') posteComun(p, it);   // número o letra de un poste real: también en el registro común
  if (volverAlMapa) { volverAlMapa = false; setTimeout(() => $('#btnMapa').click(), 300); }
};
$('#btnCancel').onclick = () => limpiar(true);
/* ---------- progresiva por GPS (geo.js: ejes de las rutas calibrados con los postes) ---------- */
const ejeProy = () => window.GEO ? window.GEO.cargar(proy().ruta) : Promise.resolve(null);
// Km de un punto: null si la ruta no tiene eje o el punto está lejos de la ruta
// si el proyecto todavía no tiene ruta, la saca de la ubicación y la anota en el proyecto
async function kmDe(lat, lon) {
  if (!window.GEO) return null;
  const p = proy();
  if (!String(p.ruta || '').trim()) {
    const c = await window.GEO.rutaCerca(lat, lon); if (!c) return null;
    p.ruta = String(c.ruta); save(); toast('Ruta ' + c.ruta + ' (sacada de la ubicación)'); sincPostes(rutaN(p)); return enModo(c, p);
  }
  const e = await ejeProy(), r = e && window.GEO.km(e, lat, lon); return r && r.dist < 150 ? enModo(r, p) : null;
}
// Km según la referencia elegida en el proyecto: KMZ de la DNV (km del eje) o postes reales; kmD = el de la DNV
async function enModo(r, p) {
  if (!r) return r;
  const o = {...r, kmD: r.km};
  if (modoReal(p)) { const ref = await refProy(p); if (ref) o.km = window.GEO.aReal(ref, r.km); }
  return o;
}
// una señal movida (GPS o mapa): si su Km venía del GPS, se recalcula; si lo escribieron a mano, se respeta
// forzar = la señal se movió a mano en el mapa: la progresiva pasa a ser la del lugar nuevo
async function actualizarKm(it, forzar) {
  if ((!it.kmAuto && !forzar) || it.lat == null) return false;
  const r = await kmDe(+it.lat, +it.lon); if (!r) return false;
  if (it._lam && r.lado) it.lado = r.lado;   // señal de lámina movida en el mapa: también toma el lado
  if (forzar) it.kmAuto = true;   // movida a mano en el mapa: su Km sale del lugar (se recalcula si cambian los postes)
  it.kmD = Math.round(r.kmD);
  const t = window.GEO.texto(r.km); if (t === it.prog) return false;
  it.prog = t; save(); renderTabla(); if (F.edit === it.id) $('#inProg').value = t; return t;
}
window.actualizarKm = actualizarKm;

/* ---------- postes kilométricos reales (marcados en la ruta con GPS, compartidos por el equipo) ---------- */
// DB.postes[ruta] = [{id, km, lat, lon, est, t, borrado}] · los marcados en el proyecto son además filas PK de la planilla
if (!DB.postes) DB.postes = {};
if (!DB.pendPostes) DB.pendPostes = [];
const rutaN = p => window.GEO ? window.GEO.numRuta(p && p.ruta) : null;
const postesRuta = n => (DB.postes[n] || []).filter(q => !q.borrado);
const modoReal = p => (p || proy()).modoKm === 'real';
const refCache = new Map();
// referencia para pasar de Km DNV a Km de postes reales: solo los postes que están en la ruta (los N todavía no existen)
async function refProy(p = proy()) {
  const n = rutaN(p); if (n == null || !window.GEO) return null;
  const ps = postesRuta(n).filter(q => q.est !== 'N' && q.lat != null);
  const k = n + '|' + ps.map(q => q.id + ':' + q.t).join(',');
  if (refCache.has(k)) return refCache.get(k);
  const r = window.GEO.referencia(await ejeProy(), ps); refCache.set(k, r); return r;
}
// Km del proyecto (en su referencia) -> Km DNV, para ubicar en el mapa por progresiva
async function refModo(p = proy()) { return modoReal(p) ? await refProy(p) : null; }
// un PK del proyecto marcado en la ruta (GPS) o acomodado en el mapa pasa al registro común de la ruta
function posteComun(p, it, borrar) {
  const n = rutaN(p); if (n == null || it.cod !== 'PK') return;
  const L = DB.postes[n] || (DB.postes[n] = []); let q = L.find(x => x.id === it.id);
  if (!q && (borrar || it.lat == null || !['gps', 'mapa'].includes(it.ubic))) return;   // ubicado solo por su Km: no es un poste real
  if (!q) { q = {id: it.id}; L.push(q); }
  Object.assign(q, {km: +it.val, lat: +it.lat, lon: +it.lon, est: it.est || '', t: Date.now()});
  if (borrar) q.borrado = true; else delete q.borrado;
  if (!DB.pendPostes.includes(n)) DB.pendPostes.push(n);
  save(); trasCambioPostes(p); sincPostes(n);
}
// marcar un poste desde el mapa: {km, lat, lon, est, ubic, id?}
function guardarPoste(p, d) {
  let it = d.id && p.items.find(i => i.id === d.id);
  if (!it) { it = {id: d.id || uid(), t: Date.now(), cod: 'PK', lado: 'A', prog: '', pic: null, ley: '', med: '', obs: '', fotos: [], rot: 0, esp: false, kmAuto: false}; p.items.push(it); }
  Object.assign(it, {val: String(d.km), est: d.est || '', lat: +d.lat, lon: +d.lon, ubic: d.ubic || 'gps'});
  save(); renderTabla(); posteComun(p, it);
  return it;
}
function borrarPoste(p, id) {
  const n = rutaN(p), q = (DB.postes[n] || []).find(x => x.id === id), it = p.items.find(i => i.id === id);
  if (it) { p.items = p.items.filter(i => i !== it); renderTabla(); }
  if (q) { q.borrado = true; q.t = Date.now(); if (!DB.pendPostes.includes(n)) DB.pendPostes.push(n); }
  save(); trasCambioPostes(p); sincPostes(n);
}
// cambió la referencia: en postes reales, las señales ubicadas en ruta o en el mapa recalculan su Km
async function trasCambioPostes(p) {
  if (!modoReal(p)) return;
  for (const it of todasSenales(p)) if (it.cod !== 'PK' && it.kmAuto && it.lat != null && it.ubic !== 'km') await actualizarKm(it);
  renderTabla();
}
// con el lugar en común: sube lo pendiente y trae lo de los demás (sin internet queda en espera)
async function sincPostes(n) {
  if (n == null || !navigator.onLine || !DB.codigoEquipo) return false;
  try {
    const pend = DB.pendPostes.includes(n);
    const r = pend ? await api('PUT', '', {ruta: n, postes: DB.postes[n] || []}, '/api/postes') : await api('GET', '?ruta=' + n, undefined, '/api/postes');
    const m = new Map(); for (const q of [...(DB.postes[n] || []), ...(r.postes || [])]) { const v = m.get(q.id); if (!v || (+q.t || 0) > (+v.t || 0)) m.set(q.id, q); }
    const antes = JSON.stringify(DB.postes[n] || []);
    DB.postes[n] = [...m.values()]; if (pend) DB.pendPostes = DB.pendPostes.filter(x => x !== n); save();
    if (antes !== JSON.stringify(DB.postes[n])) { trasCambioPostes(proy()); document.dispatchEvent(new Event('postes')); }
    return true;
  } catch (e) { return false; }
}
addEventListener('online', () => setTimeout(() => { DB.pendPostes.forEach(sincPostes); sincPostes(rutaN(proy())); }, 2000));
// selector de referencia: postes del KMZ de la DNV o postes reales; toda la planilla pasa a la otra
async function cambiarModo(nuevo) {
  const p = proy(), viejo = p.modoKm === 'real' ? 'real' : 'dnv'; if (viejo === nuevo) return;
  const ref = await refProy(p);
  if (nuevo === 'real' && !ref) { toast('Esta ruta todavía no tiene postes reales marcados: marcalos en el Mapa con "📍 Marcar poste"'); renderModo(); return; }
  for (const it of todasSenales(p)) {
    if (it.cod === 'PK' || !it.prog) continue;
    const m = progNum(it.prog); if (isNaN(m)) continue;
    const kd = viejo === 'real' ? window.GEO.aDnv(ref, m) : m;
    it.prog = window.GEO.texto(nuevo === 'real' ? window.GEO.aReal(ref, kd) : kd); it.kmD = Math.round(kd);
    delete it.kmMapa;
  }
  p.modoKm = nuevo; save(); renderTabla(); renderModo();
  toast(nuevo === 'real' ? 'Progresivas según los postes reales' : 'Progresivas según el KMZ de la DNV');
}
function renderModo() {
  const m = modoReal() ? 'real' : 'dnv';
  document.querySelectorAll('#modoKm button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.m === m)));
}
document.querySelectorAll('#modoKm button').forEach(b => b.onclick = () => cambiarModo(b.dataset.m));
$('#inProg').addEventListener('input', () => { F.kmAuto = false; });
$('#btnKmGps').onclick = () => {
  if (!navigator.geolocation) return;
  $('#gpsTxt').textContent = 'Buscando GPS…';
  navigator.geolocation.getCurrentPosition(async pos => {
    const la = +pos.coords.latitude.toFixed(7), lo = +pos.coords.longitude.toFixed(7);
    F.lat = la; F.lon = lo; $('#gpsTxt').textContent = `GPS ${la.toFixed(5)}, ${lo.toFixed(5)} (±${Math.round(pos.coords.accuracy)} m)`;
    const it = F.edit ? proy().items.find(i => i.id === F.edit) : null; if (it) { it.lat = la; it.lon = lo; save(); }
    if (!proy().ruta) { toast('Poné el número de ruta en el proyecto para calcular el Km'); return; }
    const r = await kmDe(la, lo);
    if (!r) { toast((await ejeProy()) ? 'Estás lejos de la ruta o en un tramo sin postes: escribí el Km a mano' : 'Esta ruta todavía no tiene postes calibrados: escribí el Km a mano'); return; }
    $('#inProg').value = window.GEO.texto(r.km); F.kmAuto = true; if (it) it.kmAuto = true;
    $('#inProg').dispatchEvent(new Event('change'));
    toast(`Km ${window.GEO.texto(r.km)} (a ${Math.round(r.dist)} m del eje)`);
  }, () => { $('#gpsTxt').textContent = 'No se pudo obtener el GPS'; }, {enableHighAccuracy: true, timeout: 15000, maximumAge: 0});
};
// parado junto a la señal: toma la posición actual (funciona sin internet, el GPS usa los satélites)
$('#btnAqui').onclick = () => {
  const it = proy().items.find(i => i.id === F.edit); if (!it || !navigator.geolocation) return;
  $('#gpsTxt').textContent = 'Buscando GPS…';
  navigator.geolocation.getCurrentPosition(pos => {
    it.lat = +pos.coords.latitude.toFixed(7); it.lon = +pos.coords.longitude.toFixed(7); F.lat = it.lat; F.lon = it.lon; save();
    $('#gpsTxt').textContent = `GPS ${it.lat.toFixed(5)}, ${it.lon.toFixed(5)} (±${Math.round(pos.coords.accuracy)} m)`;
    toast(pos.coords.accuracy > 15 ? `Ubicada, pero el GPS está impreciso (±${Math.round(pos.coords.accuracy)} m): probá de nuevo en un momento` : 'Señal ubicada aquí');
    it.ubic = 'gps'; actualizarKm(it).then(t => { if (t) toast('Señal ubicada · Km actualizado a ' + t); });
  }, () => { $('#gpsTxt').textContent = 'No se pudo obtener el GPS'; toast('No se pudo obtener el GPS: revisá que la ubicación esté activada'); }, {enableHighAccuracy: true, timeout: 15000, maximumAge: 0});
};
$('#btnBorrar').onclick = async () => {
  const p = proy(), it = p.items.find(i => i.id === F.edit); if (!it) return;
  if (!(await confirmar(`¿Borrar ${it.cod} en ${it.prog || 'PK ' + it.val}? No se puede deshacer.`))) return;
  (it.fotos || []).forEach(fotoDel); p.items = p.items.filter(i => i !== it); save(); limpiar(true); toast('Señal borrada');
  if (it.cod === 'PK') posteComun(p, it, true);
};

// borrar señales desde el mapa (de la planilla o de una lámina); los postes PK también salen del registro común
function borrarSenales(ids) {
  const p = proy(), S = new Set(ids); let n = 0;
  for (const it of p.items.filter(i => S.has(i.id))) { (it.fotos || []).forEach(fotoDel); if (it.cod === 'PK') posteComun(p, it, true); n++; }
  p.items = p.items.filter(i => !S.has(i.id));
  for (const l of p.laminas || []) { const antes = l.el.length; l.el = l.el.filter(e => !(e.t === 'sen' && S.has(e.id))); n += antes - l.el.length; }
  if (F.edit && S.has(F.edit)) limpiar(true);
  save(); renderTabla(); return n;
}
/* ---------- eventos del formulario ---------- */
$('#inProg').oninput = progHint;
$('#nud').onclick = e => { const d = e.target.dataset.d; if (!d) return; $('#inProg').value = progAdd($('#inProg').value, +d); progHint(); };
// veletas de alcantarilla: 2 a +, 2 a − o las 4; el texto al costado se completa solo
const VEL_TXT = {'2+': '2 Veletas a +\nAlcantarilla', '2-': '2 Veletas a -\nAlcantarilla', '4': '4 Veletas\nAlcantarilla'};
$('#infDis').onclick = disenarInf;
$('#infPlant').onclick = () => {
  if (!F.dis) return;
  const nom = prompt('Nombre de la plantilla (ej. "Destinos 2 renglones")', F.dis.el.find(e => e.t === 'txt')?.txt.split('\n')[0] || 'Mi plantilla');
  if (!nom) return;
  DB.plantInf = (DB.plantInf || []).filter(p => p.nom !== nom); DB.plantInf.unshift({nom, dis: JSON.parse(JSON.stringify(F.dis))}); save(); toast('Plantilla guardada: la encontrás en Informativas');
};
$('#segVel').onclick = e => {
  const v = e.target.closest('button')?.dataset.v; if (!v) return;
  $('#inVal').value = v; segSet('#segVel', v);
  const ley = $('#inLey').value.trim(); if (!ley || Object.values(VEL_TXT).includes(ley)) $('#inLey').value = VEL_TXT[v];
  renderSel();
};
$('#segLado').onclick = e => { const v = e.target.dataset.v; if (v) { F.lado = v; segSet('#segLado', v); } };
let letNueva = false;
$('#segEst').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.add) { abrirLetras(true); return; }
  F.est = b.dataset.v; segSet('#segEst', F.est);
};
const letRow = (x = {l: '', d: ''}) => `<div class="lrow"><input type="text" maxlength="3" value="${esc(x.l)}" placeholder="Letra" style="text-transform:uppercase;text-align:center;font-weight:700"><input type="text" value="${esc(x.d)}" placeholder="Qué significa"><button class="danger" aria-label="Quitar">×</button></div>`;
function abrirLetras(nueva) {
  letNueva = nueva;
  $('#letList').innerHTML = DB.letras.map(letRow).join('') + (nueva ? letRow() : '');
  $('#dLet').showModal();
  if (nueva) { const r = $('#letList').lastElementChild; r.scrollIntoView({block: 'nearest'}); r.querySelector('input').focus(); }
}
$('#btnLet').onclick = () => abrirLetras(false);
$('#letAdd').onclick = () => { $('#letList').insertAdjacentHTML('beforeend', letRow()); $('#letList').lastElementChild.querySelector('input').focus(); };
$('#letList').onclick = e => { if (e.target.matches('.danger')) e.target.parentElement.remove(); };
$('#letOk').onclick = () => {
  const out = [];
  for (const r of $('#letList').children) { const [a, b] = r.querySelectorAll('input'); const l = a.value.trim().toUpperCase(); if (l && !out.some(x => x.l === l)) out.push({l, d: b.value.trim()}); }
  const antes = new Set(DB.letras.map(x => x.l)), nueva = out.find(x => !antes.has(x.l));
  DB.letras = out; save();
  if (letNueva && nueva) F.est = nueva.l;
  renderLetras(); $('#dLet').close(); toast(letNueva && nueva ? `Letra ${nueva.l} agregada y elegida` : 'Letras guardadas');
};
$('#inVal').oninput = renderSel;
$('#rotIzq').onclick = () => { F.rot = normRot(F.rot - 90); renderSel(); };
$('#rotDer').onclick = () => { F.rot = normRot(F.rot + 90); renderSel(); };
$('#inRot').oninput = () => { F.rot = normRot($('#inRot').value); renderSel(); };
$('#btnEsp').onclick = () => { F.esp = !F.esp; renderSel(); };
$('#oriReset').onclick = () => { F.rot = 0; F.esp = false; $('#inRot').value = 0; renderSel(); };
// plantillas de informativas: las guardadas por el usuario primero, después los ejemplos del catálogo
const plantillasInf = () => [...(DB.plantInf || []).map(p => ({...p, med: window.INF.medida(p.dis)})),
  // pantallas cuadradas limpias para dibujar encima el movimiento (rotondas, empalmes)
  {nom: 'Pantalla limpia verde', med: '2.40 x 2.40', dis: window.INF.nuevo('verde', 2.4, 2.4)}, {nom: 'Pantalla limpia azul', med: '2.40 x 2.40', dis: window.INF.nuevo('azul', 2.4, 2.4)}, ...(window.INF_PLANTILLAS || []).map(p => ({nom: nomPlantilla(p), med: p.med || window.INF.medida(p), dis: {fondo: p.fondo, el: p.el}}))];
function nomPlantilla(p) {
  const t = p.el.find(e => e.t === 'txt'); if (t) return t.txt.split('\n')[0];
  const col = {verde: 'verde', azul: 'azul', blanco: 'blanca'}[p.fondo.color] || '';
  if (p.el.length) return 'Servicio ' + col;
  return ({rect: 'Pantalla ', 'flecha-d': 'Flecha ', 'flecha-i': 'Flecha ', recuadro: 'Con recuadro '}[p.fondo.forma] || 'Pantalla ') + col;
}
window.INF_PROPIAS = () => DB.plantInf || [];
window.INF_BORRAR_PROPIA = nom => { DB.plantInf = (DB.plantInf || []).filter(p => p.nom !== nom); save(); toast('Plantilla borrada'); };
const medInf = () => { if (F.cod === 'INF' && F.dis && (!$('#inMed').value || $('#inMed').dataset.auto === '1')) { $('#inMed').value = window.INF.medida(F.dis); $('#inMed').dataset.auto = '1'; } };
function disenarInf() {
  if (F.cod === 'INF') { window.INF.abrirEditor(F.dis, d => { F.dis = d; medInf(); renderSel(); }); return; }
  // desde una señal del catálogo: pantalla en blanco del color de su tipo (reglamentaria blanca con borde rojo, preventiva amarilla)
  const s = sen(F.cod), color = /^R/.test(s.cod) ? 'reglamentaria' : /^P/.test(s.cod) ? 'amarillo' : 'verde';
  window.INF.abrirEditor(window.INF.nuevo(color, 1.8, 0.9), d => { F.cod = 'INF'; F.pic = null; F.dis = d; $('#inMed').value = ''; medInf(); renderSel(); toast('Ahora es una pantalla diseñada'); });
}
function elegirSenal(cod) {
  const ant = F.cod; F.cod = cod; const s = sen(cod);
  if (cod === 'INF' && !F.dis) { F.dis = window.INF.nuevo(); medInf(); renderSel(); disenarInf(); return; }
  if (cod === 'VEL' && ant !== cod && !VEL_TXT[$('#inVal').value]) { $('#inVal').value = '4'; if (!$('#inLey').value.trim()) $('#inLey').value = VEL_TXT['4']; }
  if (ant !== cod) { F.pic = null; if (!$('#inMed').value || $('#inMed').dataset.auto === '1') { $('#inMed').value = s.med || ''; $('#inMed').dataset.auto = '1'; } }
  renderSel();
}
$('#inMed').oninput = () => { $('#inMed').dataset.auto = ''; };
$('#recent').onclick = e => { const b = e.target.closest('button'); if (b) elegirSenal(b.dataset.c); };
$('#tabla').onclick = e => { const g = e.target.closest('.sg'); if (!g) return; const it = proy().items.find(i => i.id === g.dataset.id); if (it) cargar(it); };
$('#inFoto').onchange = async e => {
  for (const f of e.target.files) {
    try {
      const img = await createImageBitmap(f), k = Math.min(1, 1280 / Math.max(img.width, img.height));
      const cv = document.createElement('canvas'); cv.width = img.width * k; cv.height = img.height * k;
      cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
      const id = 'f' + uid(); await fotoPut(id, cv.toDataURL('image/jpeg', 0.72)); F.fotos.push(id);
    } catch (err) { toast('No se pudo leer la foto'); }
  }
  e.target.value = ''; renderFotos();
};
$('#thumbs').onclick = e => { const i = e.target.dataset.i; if (i === undefined) return; F.fotos.splice(+i, 1); renderFotos(); };

/* ---------- catálogo ---------- */
let catG = 'R', catFormas = null, catNomForma = '';
/* ---------- reconocer la silueta dibujada ---------- */
const FAM = {
  circ: {formas: ['circ', 'oct'], nom: 'círculo → reglamentarias'},
  tri: {formas: ['tri'], nom: 'triángulo → ceda el paso', extra: ['circ', 'oct']},
  rombo: {formas: ['rombo', 'cruz'], nom: 'rombo → preventivas'},
  recth: {formas: ['rect', 'rectazul', 'rectama', 'rectvio', 'rectnar', 'rectblanco', 'flecha', 'escudo'], nom: 'rectángulo horizontal → informativas y placas'},
  rectv: {formas: ['veleta', 'chevron', 'delin', 'pk', 'rectv', 'escudo'], nom: 'rectángulo vertical → servicios, veletas y mojones'}
};
function hull(pts) {
  pts = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const p of pts) { while (lo.length > 1 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (const p of pts.reverse()) { while (up.length > 1 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}
function reconocer(pts) {
  if (pts.length < 8) return null;
  const H = hull(pts); if (H.length < 3) return null;
  let A = 0, P = 0;
  H.forEach((p, i) => { const q = H[(i + 1) % H.length]; A += p[0] * q[1] - q[0] * p[1]; P += Math.hypot(q[0] - p[0], q[1] - p[1]); });
  A = Math.abs(A) / 2;
  const xs = H.map(p => p[0]), ys = H.map(p => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), w = x1 - x0, h = y1 - y0;
  if (w < 15 || h < 15) return null;
  const fill = A / (w * h), circ = 4 * Math.PI * A / (P * P);
  const spanX = band => { const c = H.filter(band).map(p => p[0]); return c.length ? (Math.max(...c) - Math.min(...c)) / w : 0; };
  const top = spanX(p => p[1] < y0 + h * 0.12), bot = spanX(p => p[1] > y1 - h * 0.12);
  const lc = H.filter(p => p[0] < x0 + w * 0.12).map(p => p[1]), left = lc.length ? (Math.max(...lc) - Math.min(...lc)) / h : 0;
  if (fill > 0.86 && top > 0.6 && bot > 0.6) return h / w > 1.25 ? 'rectv' : 'recth';
  if (fill < 0.68 && (top > 0.45) !== (bot > 0.45)) return 'tri';
  if (fill < 0.7 && top < 0.4 && bot < 0.4 && left < 0.4) return 'rombo';
  if (circ > 0.8) return 'circ';
  if (fill > 0.8) return h / w > 1.25 ? 'rectv' : 'recth';
  return fill < 0.62 ? (top > 0.4 || bot > 0.4 ? 'tri' : 'rombo') : 'circ';
}
{
  const cv = $('#pad'); let ctx, strokes = [], cur = null, timer;
  const redraw = () => { if (!ctx) return; ctx.clearRect(0, 0, cv.width, cv.height); for (const s of strokes) { ctx.beginPath(); s.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke(); } };
  const fit = () => { const r = cv.getBoundingClientRect(), d = devicePixelRatio || 1; cv.width = r.width * d; cv.height = r.height * d; ctx = cv.getContext('2d'); ctx.scale(d, d); ctx.lineWidth = 4; ctx.lineCap = ctx.lineJoin = 'round'; ctx.strokeStyle = getComputedStyle(document.body).color; redraw(); };
  const pos = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  cv.addEventListener('pointerdown', e => { e.preventDefault(); if (!ctx) fit(); cv.setPointerCapture(e.pointerId); clearTimeout(timer); cur = [pos(e)]; strokes.push(cur); $('#padHint').style.display = 'none'; });
  cv.addEventListener('pointermove', e => { if (!cur) return; for (const ev of (e.getCoalescedEvents ? e.getCoalescedEvents() : [e])) cur.push(pos(ev)); redraw(); });
  const up = () => { if (!cur) return; cur = null; clearTimeout(timer); timer = setTimeout(() => {
    const k = reconocer(strokes.flat());
    if (!k) { $('#padRes').textContent = 'No reconocí la forma. Probá de nuevo, más grande.'; return; }
    catFormas = [...FAM[k].formas, ...(FAM[k].extra || [])]; catNomForma = k; $('#catQ').value = '';
    $('#padRes').textContent = 'Reconocí: ' + FAM[k].nom; renderCat();
  }, 450); };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  $('#padClr').onclick = () => { strokes = []; redraw(); $('#padHint').style.display = ''; $('#padRes').textContent = ''; catFormas = null; renderCat(); };
  window.__padFit = () => { strokes = []; $('#padHint').style.display = ''; $('#padRes').textContent = ''; catFormas = null; requestAnimationFrame(fit); };
  addEventListener('resize', () => { if ($('#dCat').open) fit(); });
  window.__reconocer = reconocer;
}
function renderCat() {
  const q = $('#catQ').value.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const gs = Object.keys(GRUPOS).filter(g => g !== 'X' || DB.custom.length);
  $('#catTabs').innerHTML = gs.map(g => `<button data-g="${g}" aria-pressed="${!q && !catFormas && g === catG}">${GRUPOS[g]}</button>`).join('');
  let list = catalogoLista().filter(s => q ? (s.cod + ' ' + s.nom).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(q) : catFormas ? catFormas.includes(s.forma) : s.g === catG);
  if (catFormas && !q) { const pri = FAM[catNomForma].formas; const ix = f => { const i = pri.indexOf(f); return i < 0 ? 99 : i; }; list.sort((a, b) => ix(a.forma) - ix(b.forma)); }
  let extra = '';
  if (window.INF && catModo === 'senal' && !q && !catFormas && catG === 'I') {
    // informativas: una en blanco, las plantillas propias y los ejemplos del catálogo DNV
    const mini = d => svgSen(INF_SEN, '', 64, false, null, {dis: d});
    extra = `<button data-c="INF">${mini(window.INF.nuevo())}<b>Nueva</b><span>Diseñar en blanco</span></button>` +
      plantillasInf().map((p, i) => `<button data-tpl="${i}">${mini(p.dis)}<b>${esc(p.nom)}</b><span>${esc(p.med || '')}</span></button>`).join('');
    list = [];
  }
  $('#catGrid').innerHTML = extra + list.map(s => `<button data-c="${esc(s.cod)}">${svgSen(s, '', 64)}<b>${esc(s.cod)}</b><span>${esc(s.nom)}</span></button>`).join('') || '<p class="hint">No hay señales con ese nombre. Podés crear una personalizada.</p>';
}
$('#btnSel').onclick = () => { catModo = 'senal'; catFormas = null; renderCat(); $('#catTit').textContent = 'Catálogo de señales'; $('#dCat').showModal(); window.__padFit(); };
$('#catTabs').onclick = e => { const g = e.target.dataset.g; if (g) { catG = g; catFormas = null; $('#padRes').textContent = ''; $('#catQ').value = ''; renderCat(); } };
$('#catQ').oninput = renderCat;
let catModo = 'senal';
$('#catGrid').onclick = e => { const b = e.target.closest('button'); if (!b) return; $('#dCat').close();
  if (b.dataset.tpl != null) { const p = plantillasInf()[+b.dataset.tpl]; F.dis = JSON.parse(JSON.stringify(p.dis)); elegirSenal('INF'); medInf(); disenarInf(); return; }
  if (b.dataset.c === 'INF' && catModo === 'senal') F.dis = null; if (catModo === 'picto') { F.pic = b.dataset.c; renderSel(); } else elegirSenal(b.dataset.c); };
$('#picElegir').onclick = () => { catModo = 'picto'; catFormas = null; renderCat(); $('#catTit').textContent = 'Elegí el pictograma'; $('#dCat').showModal(); window.__padFit(); };
$('#picQuitar').onclick = () => { F.pic = null; renderSel(); };
$('#btnNueva').onclick = () => { $('#cCod').value = $('#cNom').value = $('#cGli').value = ''; $('#dCustom').showModal(); };
$('#cOk').onclick = () => {
  const cod = $('#cCod').value.trim(); if (!cod) { toast('Poné un código'); return; }
  DB.custom = DB.custom.filter(c => c.cod !== cod);
  DB.custom.push({cod, nom: $('#cNom').value.trim() || cod, forma: $('#cForma').value, gli: $('#cGli').value.trim() || cod});
  save(); $('#dCustom').close(); catG = 'X'; $('#dCat').close(); if (catModo === 'picto') { F.pic = cod; renderSel(); } else elegirSenal(cod); toast('Señal agregada al catálogo');
};
document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => b.closest('dialog').close());

/* ---------- proyecto ---------- */
const PF = {pNom: 'nombre', pRuta: 'ruta', pTramo: 'tramo', pFecha: 'fecha', pIni: 'desde', pFin: 'hasta', pEq: 'equipo', pProy: 'proy', pProyF: 'proyF', pSup: 'sup', pSupF: 'supF', pEje: 'eje', pEjeF: 'ejeF', pLic: 'lic', pLam: 'lam', pVer: 'ver'};
function abrirProy() { const p = proy(); for (const [id, k] of Object.entries(PF)) $('#' + id).value = p[k] ?? ''; $('#dProy').showModal(); }
$('#btnProy').onclick = abrirProy;
$('#pOk').onclick = () => { const p = proy(); for (const [id, k] of Object.entries(PF)) p[k] = $('#' + id).value.trim(); p.ver = (p.ver || 'A').toUpperCase(); p.nombre = p.nombre || nombreDNV(p) || titulo(p); save(); renderProys(); renderTabla(); $('#dProy').close(); toast('Proyecto guardado'); };
// escribir el nombre con la nomenclatura completa los datos solos
$('#pNom').addEventListener('change', e => {
  const n = leerNombre(e.target.value); if (!n) return;
  $('#pRuta').value = n.ruta; $('#pIni').value = n.desde.replace('.', 'k'); $('#pFin').value = n.hasta.replace('.', 'k'); $('#pVer').value = n.ver;
  if (!String($('#pFecha').value).startsWith(n.anio)) $('#pFecha').value = n.anio + String($('#pFecha').value || '-01-01').slice(4);
  toast(`Ruta ${n.ruta}, Km ${n.desde} a ${n.hasta}, ${n.anio}, versión ${n.ver}`);
});
// nueva versión: copia el proyecto (con sus fotos) y pasa a la letra siguiente
$('#pVerN').onclick = async () => {
  const p = proy(), v = sigVer(p.ver);
  if (!(await confirmar(`Se hace una copia del proyecto como versión ${v}. La versión ${(p.ver || 'A').toUpperCase()} queda como está.`, 'Crear versión ' + v))) return;
  const c = JSON.parse(JSON.stringify(p)); c.id = uid(); c.ver = v;
  const viejo = nombreDNV(p); c.nombre = (viejo && p.nombre === viejo) || !p.nombre ? nombreDNV(c) : p.nombre.replace(/\s*\(v\. ?[A-Z]+\)$/, '') + ' (v. ' + v + ')';
  for (const it of c.items) if (it.fotos && it.fotos.length) it.fotos = await Promise.all(it.fotos.map(async id => { const d = await fotoGet(id), n = uid(); if (d) await fotoPut(n, d); return n; }));
  DB.proyectos.push(c); DB.actual = c.id; save(); renderProys(); limpiar(false); abrirProy(); toast('Ahora estás en la versión ' + v);
};
$('#pNuevo').onclick = () => { nuevoProyecto(); renderProys(); limpiar(false); abrirProy(); };
$('#pDel').onclick = async () => {
  const p = proy();
  if (!(await confirmar(`¿Borrar el proyecto "${p.nombre}" con sus ${p.items.length} registros y fotos? Exportá un respaldo antes si lo vas a necesitar. No se puede deshacer.`))) return;
  p.items.forEach(i => (i.fotos || []).forEach(fotoDel));
  DB.proyectos = DB.proyectos.filter(x => x !== p); DB.actual = DB.proyectos[0]?.id; if (!DB.actual) nuevoProyecto();
  save(); renderProys(); limpiar(false); $('#dProy').close();
};
$('#selProy').onchange = e => { DB.actual = e.target.value; save(); limpiar(false); };
$('#pImp').onclick = () => $('#pImpF').click();
// bloques del DXF que la app no conoce: el usuario dice una vez qué señal es cada uno y queda recordado
function preguntarBloques(p, lista) {
  let d = $('#dBloq');
  if (!d) { d = document.createElement('dialog'); d.id = 'dBloq'; document.body.appendChild(d); }
  const ops = catalogoLista().map(s => `<option value="${esc(s.cod)}">${esc(s.cod)} · ${esc(s.nom)}</option>`).join('');
  d.innerHTML = `<div class="mh"><h3>Bloques sin reconocer</h3></div><div class="mb"><div class="hint" style="margin-bottom:10px">Decime qué señal es cada uno. La app lo recuerda para los próximos proyectos que importes.</div>
    ${lista.map(([k, n], i) => `<label class="l">${esc(k)} <small>(${n})</small></label><select data-b="${i}"><option value="">— dejar como está —</option><option value="-">No es una señal (no va en la planilla)</option>${ops}</select>`).join('')}
    <button class="big" id="bloqOk" style="margin-top:14px">Listo</button></div>`;
  d.showModal();
  $('#bloqOk').onclick = () => {
    const mp = DB.mapeoBloques || (DB.mapeoBloques = {});
    d.querySelectorAll('[data-b]').forEach(sel => {
      const v = sel.value, k = lista[+sel.dataset.b][0]; if (!v) return;
      mp[k] = v;
      if (v === '-') p.items = p.items.filter(i => i._bloque !== k); else p.items.forEach(i => { if (i._bloque === k) { i.cod = v; delete i._bloque; } });
    });
    save(); renderTabla(); d.close(); toast('Listo: quedó recordado para los próximos');
  };
}
// proyecto hecho en AutoCAD: la planilla del espacio modelo pasa a la app, editable (importar.js)
async function importarDXF(f) {
  if (!window.IMPORTAR_DXF) { toast('Falta el importador: abrí la app una vez con internet'); return; }
  toast('Leyendo el DXF…');
  await new Promise(r => setTimeout(r, 60));
  let r;
  try {
    const buf = await f.arrayBuffer(), cab = new TextDecoder('latin1').decode(buf.slice(0, 4000));
    const ver = (/\$ACADVER\s*\r?\n\s*1\s*\r?\n\s*AC(\d+)/.exec(cab) || [])[1] || '1032';
    const txt = new TextDecoder(+ver >= 1021 ? 'utf-8' : 'windows-1252').decode(buf);   // desde AutoCAD 2007 el DXF va en UTF-8
    try { r = window.IMPORTAR_DXF.leer(txt, f.name, DB.mapeoBloques || {}); } catch (e1) { r = null; console.warn(e1); }
    // sin planilla (ej. solo la lámina en planta de un intercambiador): se importan las láminas solas
    if (!r || !r.items.length) {
      const L = window.IMPORTAR_DXF.leerLaminas(txt);
      if (!L.length) throw new Error(r ? 'no encontré señales ni láminas' : 'no encontré la planilla ni láminas en planta');
      const pn = progNum;
      r = {items: [], desconocidas: [], laminas: L.map(l => { const ks = l.el.filter(e => e.t === 'sen' && !isNaN(pn(e.prog))).map(e => pn(e.prog)); const k = ks.length ? window.GEO.texto(Math.min(...ks)) : ''; return {nombre: l.nombre, el: l.el, km: k, antes: k, tras: ''}; })};
    }
  } catch (err) { console.error(err); toast('No pude leer ese DXF: ' + (err.message || err)); return; }
  if (!r.items.length && !r.laminas.length) { toast('No encontré señales en ese DXF'); return; }
  const n = leerNombre(f.name.replace(/_/g, ' ')), p = nuevoProyecto();
  if (n) Object.assign(p, {ruta: n.ruta, desde: n.desde.replace('.', 'k'), hasta: n.hasta.replace('.', 'k'), ver: n.ver, fecha: n.anio + p.fecha.slice(4)});
  // lo que viene después del año (ej. "Montes del Plata - intercambiador") queda como descripción del proyecto
  const extra = (/\d{4}\s*-\s*(?:[A-Z]\s*-\s*)?(.+?)\.dxf$/i.exec(f.name.replace(/_/g, ' ')) || [])[1] || '';
  if (extra && !/^[A-Z]$/.test(extra.trim())) p.tramo = extra.trim();
  p.nombre = (n && nombreDNV(p)) || f.name.replace(/\.dxf$/i, '');
  p.laminas = (r.laminas || []).map((l, i) => ({id: 'l' + Date.now().toString(36) + i, nombre: l.nombre, km: l.tras ? '' : (l.antes || ''), tras: l.tras || '', kmRef: l.km, el: l.el}));
  p.items = r.items; p.importado = {archivo: f.name, fecha: new Date().toISOString(), desconocidas: r.desconocidas};
  save(); renderProys(); limpiar(false); $('#dProy').close();
  const nSen = r.items.filter(i => i.cod !== 'PK').length, nPk = r.items.length - nSen;
  const raras = r.desconocidas.map(([k, c]) => `${k} (${c})`).join(', ');
  toast((r.items.length ? `Proyecto importado: ${nSen} señales, ${nPk} PK` : 'Proyecto importado (sin planilla)') + (p.laminas.length ? ` y ${p.laminas.length} lámina${p.laminas.length > 1 ? 's' : ''} en planta` : '') + (raras ? ' · revisá: ' + raras : ''));
  if (r.desconocidas.length) setTimeout(() => preguntarBloques(p, r.desconocidas), 400);
}
$('#pImpF').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  if (/\.dxf$/i.test(f.name)) { await importarDXF(f); e.target.value = ''; return; }
  try {
    const j = JSON.parse(await f.text());
    if (await abrirRespaldo(j, 'del archivo')) { $('#dProy').close(); toast('Proyecto importado'); }
  } catch (err) { toast('Ese archivo no es un respaldo válido'); }
  e.target.value = '';
};

/* ---------- exportar ---------- */
const nomArch = (p, ext) => ((nombreDNV(p) || titulo(p)).replace(/[^\w\-. ]+/g, '').replace(/\s+/g, ' ').trim() || 'relevamiento') + '.' + ext;
async function entregar(blob, nombre) {
  const file = new File([blob], nombre, {type: blob.type});
  if (navigator.canShare && navigator.canShare({files: [file]}) && matchMedia('(pointer:coarse)').matches) {
    try { await navigator.share({files: [file], title: nombre}); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nombre; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
}
$('#btnExp').onclick = () => $('#dExp').showModal();

// Geometría de la lámina (mm, A4 vertical), copiada de la planilla de la DNV
const G = {W: 210, H: 297, x0: 10, x1: 200, top: 10, hHead: 11, hRow: 16.5, rows: 14, cols: [10, 34, 51.5, 97.5, 143.5, 161, 200], tb: 255.5, tbH: 26};
const HEADS = ['Km', 'lat.', 'Izquierda', 'Derecha', 'lat.', 'OBS.'];
// hojas del proyecto: la planilla de a 14 filas, con las láminas en planta intercaladas en su Km
// (la hoja de antes queda a medias, va la lámina y la planilla sigue en una hoja nueva)
function paginar(p) {
  const r = filas(p), L = (p.laminas || []).slice().sort((x, y) => window.LAM.orden(x) - window.LAM.orden(y)), pg = []; let cur = [], li = 0;
  const corta = () => { if (cur.length) { pg.push(cur); cur = []; } };
  for (const row of r) {
    const n = row.pk ? itemNum(row.pk) : progNum(row.prog);
    while (li < L.length && window.LAM.orden(L[li]) < n) { corta(); pg.push({lam: L[li++]}); }
    cur.push(row); if (cur.length === G.rows) corta();
  }
  corta(); while (li < L.length) pg.push({lam: L[li++]});
  if (!pg.length) pg.push([]);
  return pg;
}
// escudo del rótulo (escudo.js, vectorial) dibujado en una imagen para el PDF
let escudoImg = null;
function escudoPNG() {
  if (escudoImg || !window.ESCUDO) return escudoImg;
  const E = window.ESCUDO, H = 600, cv = document.createElement('canvas'); cv.height = H; cv.width = Math.ceil(E.w * H);
  const g = cv.getContext('2d');
  for (const c of E.capas) { g.beginPath(); for (const r of c.rings) r.forEach(([x, y], i) => i ? g.lineTo(x * H, y * H) : g.moveTo(x * H, y * H)); g.fillStyle = c.color; g.fill('evenodd'); }
  return (escudoImg = cv.toDataURL('image/png'));
}
function cajaRotulo(p, lam) {
  const L = G.x0, R = G.x1, T = G.tb, B = G.tb + G.tbH, M = 105, h = G.tbH / 6;
  const lines = [[L, T, R, T], [L, B, R, B], [L, T, L, B], [R, T, R, B], [M, T, M, B]];
  for (let i = 1; i < 6; i++) lines.push([L, T + h * i, M, T + h * i]);
  lines.push([L + 24, T + h * 2, L + 24, B], [L + 48, T + h * 2, L + 48, B], [M, T + h * 4, R, T + h * 4], [M, T + h * 5, R, T + h * 5], [M + 46, T + h * 4, M + 46, B], [M + 70, T + h * 4, M + 70, B]);
  const t = (x, y, s, txt, al = 'c', bold = false, color) => ({x, y, s, txt, al, bold, color});
  const tit = titulo(p), cy = i => T + h * i + h / 2;
  const txt = [t((L + M) / 2, cy(0), 3, 'Proyecto de Señalización Vertical'), t((L + M) / 2, cy(1), 3, tit), t(L + 36, cy(2), 2.2, 'Fecha'), t(L + 76, cy(2), 2.2, 'Nombre'),
    t(L + 12, cy(3), 2.2, 'Proyecto'), t(L + 36, cy(3), 2.4, p.proyF || ''), t(L + 76, cy(3), 2.8, p.proy || ''),
    t(L + 12, cy(4), 2.2, 'Supervisión'), t(L + 36, cy(4), 2.4, p.supF || ''), t(L + 76, cy(4), 2.8, p.sup || ''),
    t(L + 12, cy(5), 2.2, 'Ejecución'), t(L + 36, cy(5), 2.4, p.ejeF || ''), t(L + 76, cy(5), 2.8, p.eje || '-'),
    t(M + 15.5, T + h * 1.25, 3.8, 'Ministerio de Transporte y Obras Públicas', 'l', true, '#0000a5'), t(M + 15.5, T + h * 2.85, 3.8, 'División Seguridad en el Tránsito', 'l', true, '#0000a5'),
    t(M + 23, cy(4), 2.2, 'Archivo'), t(M + 58, cy(4), 2.2, 'Lámina'), t(M + 82.5, cy(4), 2.2, 'Lic/OT'),
    t(M + 23, cy(5), 2.8, tit), t(M + 58, cy(5), 2.8, String(lam).padStart(2, '0')), t(M + 82.5, cy(5), 2.8, p.lic || ''),
    t(M + 15.5, T + h * 3.55, 2.3, p.modoKm === 'real' ? 'Progresivas según postes kilométricos reales' : 'Progresivas según postes kilométricos DNV (KMZ)', 'l', false, '#333')];
  return {lines, txt, fill: [L, T, M - L, h * 2], escudo: {x: M + 2.5, y: T + 1.4, h: h * 4 - 2.8}};
}
// distribuye señales dentro de una celda; devuelve [{s, it, mir, x, y, sz, cap:{x,y,al}}]
function layoutCelda(arr, col, y) {
  // cada señal se ajusta a su casillero según su forma real (rombo, círculo, pantalla ancha, placa alta…),
  // centrada; si hay varias, repartidas parejo alrededor del centro
  const [cx0, cx1] = [G.cols[col], G.cols[col + 1]], w = cx1 - cx0, n = arr.length; if (!n) return [];
  const lat = col === 1 || col === 4, izq = col === 2, gap = 1.5, mid = y + G.hRow / 2, cc = (cx0 + cx1) / 2;
  const hMax = G.hRow - 2.4;
  const conCap = n === 1 && !lat && arr[0].it.ley;
  // con leyenda al costado, la señal deja lugar para que el texto entre a un tamaño legible (2.2 mm)
  const capNec = conCap ? Math.max(...arr[0].it.ley.split('\n').slice(0, 3).map(l => l.length)) * 0.62 * 2.2 + 2.5 : 0;
  const anchoUtil = (conCap ? Math.max(w * 0.35, Math.min(w * 0.55, w - 2 * capNec)) : w - 2) - gap * (n - 1);
  const L = arr.map(({it, mir}) => {
    const s = sen(it.cod), m = espejo(mir, s, it), pic = picDe(it), rot = normRot(it.rot), b = caja(s, it.val, m, pic, layDe(it), rot);
    const extra = it.est ? 2.2 + 0.4 * it.est.length : 0;      // lugar para la letra de acción
    return {s, it, m, pic, rot, b, extra, k: Math.min(hMax / b.h, anchoUtil / b.w)};
  });
  const tot = () => L.reduce((a, c) => a + c.b.w * c.k + c.extra, 0);
  const sobra = anchoUtil - tot();
  if (sobra < 0) { const fijo = L.reduce((a, c) => a + c.extra, 0), f = Math.max(0.2, (anchoUtil - fijo) / (tot() - fijo)); L.forEach(c => c.k *= f); }
  let x = cc - (tot() + gap * (n - 1)) / 2;
  return L.map(c => {
    const {s, it, m, pic, rot, b, k} = c, vw = b.w * k, vh = b.h * k, vx = x, vy = mid - vh / 2;
    x += vw + c.extra + gap;
    // (cx, cy): centro del dibujo; (sx, sy, sz): cuadro de la imagen
    const S = SPAN(rot), sz = S * k, cx = vx - b.x0 * k, cy = vy - b.y0 * k, sx = cx - S / 2 * k, sy = cy - S / 2 * k;
    let cap = null;
    if (conCap) {
      // el texto va al costado de afuera (izquierda en la columna Izquierda, derecha en Derecha), achicado si no entra
      const lineas = it.ley.split('\n').slice(0, 3), libre = (izq ? vx - cx0 : cx1 - (vx + vw + c.extra)) - 2.5, largo = Math.max(...lineas.map(l => l.length));
      const h = Math.max(1.5, Math.min(3, libre / (largo * 0.62)));
      cap = izq ? {x: vx - 1.2, al: 'r', h} : {x: vx + vw + 1.2 + c.extra, al: 'l', h};
    }
    return {s, it, m, rot, k, cx, cy, x: sx, y: sy, sz, vx, vy, vw, vh, cap, lat, pic};
  });
}

$('#xPdf').onclick = async () => {
  const p = proy();
  if (!window.jspdf) { try { await cargarScript('jspdf.umd.min.js'); } catch (e) { toast('Falta la librería de PDF: abrí la app una vez con internet'); return; } }
  toast('Armando el PDF…');
  try { await document.fonts.load('20px DNV'); } catch (e) {}   // la letra DNV tiene que estar cargada antes de dibujar las señales
  const {jsPDF} = window.jspdf, doc = new jsPDF({unit: 'mm', format: 'a4'});
  const pages = paginar(p); let lam = +p.lam || 1;
  const T = (x, y, s, txt, al = 'c', bold = false, color = '#000') => { doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(s / 0.3528); doc.setTextColor(color); doc.text(String(txt), x, y, {align: al === 'c' ? 'center' : al === 'r' ? 'right' : 'left', baseline: 'middle'}); };
  const rotuloPDF = () => {
    const rb = cajaRotulo(p, lam++);
    doc.setLineWidth(0.3); doc.setDrawColor(0); doc.setFillColor('#dcdcdc'); doc.rect(...rb.fill, 'F');
    rb.lines.forEach(l => doc.line(...l));
    rb.txt.forEach(t => T(t.x, t.y, t.s, t.txt, t.al, t.bold, t.color || '#000'));
    const esc = escudoPNG(); if (esc) doc.addImage(esc, 'PNG', rb.escudo.x, rb.escudo.y, rb.escudo.h * window.ESCUDO.w, rb.escudo.h, 'escudo', 'FAST');
  };
  pages.forEach((rows, pi) => {
    if (pi) doc.addPage();
    if (rows.lam) { window.LAM.pdf(doc, rows.lam); rotuloPDF(); return; }   // lámina en planta
    doc.setLineWidth(0.3); doc.setDrawColor(0);
    doc.setFillColor('#dcdcdc'); doc.rect(G.x0, G.top, G.x1 - G.x0, G.hHead, 'F');
    const bottom = G.top + G.hHead + G.rows * G.hRow;
    doc.rect(G.x0, G.top, G.x1 - G.x0, bottom - G.top);
    G.cols.slice(1, -1).forEach(x => doc.line(x, G.top, x, bottom));
    for (let i = 0; i <= G.rows; i++) doc.line(G.x0, G.top + G.hHead + i * G.hRow, G.x1, G.top + G.hHead + i * G.hRow);
    HEADS.forEach((h, i) => T((G.cols[i] + G.cols[i + 1]) / 2, G.top + G.hHead / 2, 4.2, h));
    rows.forEach((r, ri) => {
      const y = G.top + G.hHead + ri * G.hRow, mid = y + G.hRow / 2;
      if (r.pk) { T(G.x0 + 6, mid + 1, 3.6, 'PK ' + r.pk.val, 'l', false, '#1a3fd6'); if (r.pk.est) T(G.x0 + 17, mid - 2.5, 3, r.pk.est, 'l'); if (r.pk.obs) T(G.cols[5] + 2, mid, 2.8, r.pk.obs, 'l'); return; }
      T(G.x0 + 4, mid, 3.4, r.prog, 'l');
      [['LI', 1], ['I', 2], ['D', 3], ['LD', 4]].forEach(([k, col]) => layoutCelda(r[k], col, y).forEach(c => {
        doc.addImage(pngSen(c.s, c.it.val, c.m, c.pic, layDe(c.it), c.rot), 'PNG', c.x, c.y, c.sz, c.sz, undefined, 'FAST');
        if (c.it.est) T(c.vx + c.vw + 0.4, c.vy + 1.2, 2.6, c.it.est, 'l');
        if (c.cap) { const ls = c.it.ley.split('\n').slice(0, 3); ls.forEach((l, k) => T(c.cap.x, mid + (k - (ls.length - 1) / 2) * c.cap.h * 1.25, c.cap.h, l, c.cap.al)); }
      }));
      if (r.obs.length) { doc.setFont('helvetica', 'normal'); doc.setFontSize(2.9 / 0.3528); const ls = doc.splitTextToSize(r.obs.join('\n'), G.x1 - G.cols[5] - 3).slice(0, 4); ls.forEach((l, k) => T(G.cols[5] + 1.5, mid + (k - (ls.length - 1) / 2) * 3.4, 2.9, l, 'l')); }
    });
    rotuloPDF();
  });
  if ($('#xFotos').checked) {
    const fs = []; for (const it of [...p.items].sort((a, b) => itemNum(a) - itemNum(b))) for (const id of it.fotos || []) fs.push({it, id});
    for (let i = 0; i < fs.length; i++) {
      const d = await fotoGet(fs[i].id); if (!d) continue;
      if (i % 2 === 0) { doc.addPage(); T(105, 14, 4.5, 'Anexo fotográfico · ' + titulo(p), 'c', true); }
      const y0 = i % 2 === 0 ? 22 : 152, im = doc.getImageProperties(d), k = Math.min(180 / im.width, 118 / im.height);
      doc.addImage(d, 'JPEG', 105 - im.width * k / 2, y0, im.width * k, im.height * k);
      const it = fs[i].it;
      T(105, y0 + im.height * k + 4, 3.2, `${it.prog} · ${LADOS[it.lado]} · ${it.cod} ${it.val || ''} ${it.ley ? '· ' + it.ley.replace(/\n/g, ' ') : ''}`.trim());
    }
  }
  await entregar(doc.output('blob'), nomArch(p, 'pdf'));
};

/* ---------- CAD (DXF): ver dxf.js ---------- */
$('#xDxf').onclick = () => window.exportarDXF();
$('#xCsv').onclick = async () => {
  const p = proy(), q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  const rows = [['Km', 'Metros desde origen', 'Lado', 'Código', 'Señal', 'Valor', 'Pictograma', 'Texto/leyenda', 'Letra', 'Qué hacer', 'Medidas', 'Observaciones', 'Latitud', 'Longitud', 'Fotos']];
  [...p.items].sort((a, b) => itemNum(a) - itemNum(b)).forEach(i => rows.push([i.cod === 'PK' ? 'PK ' + i.val : i.prog, i.cod === 'PK' ? '' : progNum(i.prog), i.cod === 'PK' ? '' : LADOS[i.lado], codSen(i), nomSen(i), i.val, i.pic || '', i.ley, i.est, letDesc(i.est), i.med, i.obs, i.lat ?? '', i.lon ?? '', (i.fotos || []).length]));
  await entregar(new Blob(['\ufeff' + rows.map(r => r.map(q).join(';')).join('\r\n')], {type: 'text/csv'}), nomArch(p, 'csv'));
};
/* ---------- mapa: KMZ para Google Earth / My Maps ---------- */
// rótulo en los mapas: Km, letra y, si la señal lleva medidas en OBS., las medidas
const rotuloMapa = it => (it.cod === 'PK' ? 'PK ' + it.val : it.prog) + (it.est ? ' ' + it.est : '') + (it.med && (medEnObs(sen(it.cod)) || it._lam) ? ' · ' + it.med : '') + (/techo/i.test(it.ley || '') ? ' · TECHO' : '');   // parada de techo (chapa 0.50 x 0.30 en la garita)
// zip sin comprimir (alcanza para un KMZ: KML + íconos PNG)
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
function zip(archivos) {
  const enc = new TextEncoder(), partes = [], central = []; let off = 0;
  for (const [nombre, datos] of archivos) {
    const n = enc.encode(nombre), d = typeof datos === 'string' ? enc.encode(datos) : datos, c = crc32(d);
    const h = new DataView(new ArrayBuffer(30)); h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint32(14, c, true); h.setUint32(18, d.length, true); h.setUint32(22, d.length, true); h.setUint16(26, n.length, true);
    partes.push(new Uint8Array(h.buffer), n, d);
    const e = new DataView(new ArrayBuffer(46)); e.setUint32(0, 0x02014b50, true); e.setUint16(4, 20, true); e.setUint16(6, 20, true); e.setUint16(8, 0x0800, true); e.setUint32(16, c, true); e.setUint32(20, d.length, true); e.setUint32(24, d.length, true); e.setUint16(28, n.length, true); e.setUint32(42, off, true);
    central.push(new Uint8Array(e.buffer), n); off += 30 + n.length + d.length;
  }
  const tam = central.reduce((a, x) => a + x.length, 0), f = new DataView(new ArrayBuffer(22));
  f.setUint32(0, 0x06054b50, true); f.setUint16(8, archivos.length, true); f.setUint16(10, archivos.length, true); f.setUint32(12, tam, true); f.setUint32(16, off, true);
  return new Blob([...partes, ...central, new Uint8Array(f.buffer)], {type: 'application/vnd.google-earth.kmz'});
}
async function icono(it) {
  // dibujo de la señal achicado a 96 px, como en la planilla (girado y con su pictograma)
  const s = sen(it.cod), img = new Image(); img.src = pngSen(s, it.val, espejo(false, s, it), picDe(it), layDe(it), normRot(it.rot));
  await img.decode();
  const cv = document.createElement('canvas'); cv.width = cv.height = 96; cv.getContext('2d').drawImage(img, 0, 0, 96, 96);
  const b = await new Promise(r => cv.toBlob(r, 'image/png')); return new Uint8Array(await b.arrayBuffer());
}
/* ---------- CAD georreferenciado y puntos para Civil 3D ---------- */
// señales del proyecto + las de las láminas en planta que tienen Km (van al mapa y a los exportes georreferenciados)
function todasSenales(p) {
  const out = p.items.slice();
  for (const l of p.laminas || []) l.el.forEach((e, i) => {
    // sin progresiva propia: arranca en el Km de la lámina (aproximado); al moverla en el mapa toma la suya
    // lámina sin ningún Km (ej. solo distancias "A 150 m de punta de cantero"): Km del inicio del proyecto, marcada sinKm;
    // no se ubica sola por Km: se ubica con "Ubicar una lámina en el mapa"
    const k0 = l.km || l.tras || (p.desde ? String(p.desde).replace(/k/i, '.') : '');
    if (e.t === 'sen' && !e.prog && !e.demarcacion && k0) { e.prog = k0; e.kmAuto = true; if (!(l.km || l.tras)) e.sinKm = true; }
    if (e.t === 'sen' && e.prog && !e.demarcacion) { if (!e.id) e.id = l.id + '_' + i + '_' + Math.random().toString(36).slice(2, 6); e._lam = l.id; if (!e.lado) e.lado = 'D'; out.push(e); } });
  return out;
}
const conGps = p => todasSenales(p).filter(i => i.lat != null && i.lat !== '' && !isNaN(+i.lat) && !isNaN(+i.lon));
// trazado de la ruta: el eje de la DNV guardado en la app (funciona sin internet), recortado a la zona de las señales
async function rutaOSM(p, items) {
  const eje = window.GEO && p.ruta ? await window.GEO.cargar(p.ruta) : null; if (!eje) return null;
  const la = items.map(i => +i.lat), lo = items.map(i => +i.lon), m = 0.03;
  const a0 = Math.min(...la) - m, a1 = Math.max(...la) + m, o0 = Math.min(...lo) - m, o1 = Math.max(...lo) + m;
  const out = [];
  for (const q of eje.tramos) { let cur = [];
    for (const [a, o] of q) { if (a >= a0 && a <= a1 && o >= o0 && o <= o1) cur.push([a, o]); else if (cur.length) { if (cur.length > 1) out.push(cur); cur = []; } }
    if (cur.length > 1) out.push(cur); }
  return out.length ? out : null;
}
$('#xGeo').onclick = async () => {
  const p = proy(), items = conGps(p);
  if (!items.length) { toast('Ninguna señal tiene ubicación GPS: activá "GPS al guardar" o ubicalas en el Mapa'); return; }
  toast('Armando el CAD georreferenciado…');
  try { await document.fonts.load('20px DNV'); } catch (e) {}
  const osm = navigator.onLine ? await rutaOSM(p, items) : null;
  await window.exportarDXF({tam: 5, osm});
  if (p.ruta && !osm) setTimeout(() => toast('Sin el trazado de la ruta (no se pudo bajar de OpenStreetMap)'), 1500);
};
$('#xPts').onclick = async () => {
  const p = proy(), items = conGps(p);
  if (!items.length) { toast('Ninguna señal tiene ubicación GPS'); return; }
  const q = v => /[",\n]/.test(v) ? '"' + String(v).replace(/"/g, '""') + '"' : v;
  const filas = [...items].sort((a, b) => itemNum(a) - itemNum(b)).map((it, i) => {
    const [e, n] = window.UTM21S(+it.lat, +it.lon);
    return [i + 1, n.toFixed(3), e.toFixed(3), '0.000', q(`${it.cod} ${rotuloMapa(it)} ${LADOS[it.lado] || ''}`.replace(/\s+/g, ' ').trim())].join(',');
  });
  await entregar(new Blob([filas.join('\r\n') + '\r\n'], {type: 'text/csv'}), nomArch(p, 'csv').replace(/\.csv$/, ' puntos PNEZD.csv'));
};
$('#xKmz').onclick = async () => {
  const p = proy(), xml = v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const con = todasSenales(p).filter(i => i.lat != null && i.lon != null && i.lat !== '' && !isNaN(+i.lat));
  if (!con.length) { toast('Ninguna señal tiene ubicación GPS: activá "GPS al guardar" al cargarlas'); return; }
  toast('Armando el mapa…');
  try { await document.fonts.load('20px DNV'); } catch (e) {}
  const archivos = [], estilos = new Map();
  for (const it of con) {
    const k = it.cod + '|' + (it.val || '') + '|' + (it.pic || '') + '|' + (it.rot || 0) + '|' + (it.esp ? 1 : 0) + '|' + (it.lay ? JSON.stringify(it.lay) : '') + (it.est === 'R' ? '|R' : '');
    if (!estilos.has(k)) { const n = 'i' + estilos.size; estilos.set(k, n); archivos.push(['iconos/' + n + '.png', await icono(it)]); }
    it._est = estilos.get(k);
  }
  const marca = it => {
    const s = sen(it.cod), tit = rotuloMapa(it);   // igual que en el mapa de la app
    const filas = [['Km', it.prog], ['Lado', LADOS[it.lado]], ['Señal', nombreCompleto(it)], ['Valor', it.cod === 'INF' ? '' : it.val], ['Texto al costado', it.ley], ['Qué hacer', it.est ? it.est + ' — ' + letDesc(it.est) : ''], ['Medidas', it.med], ['Observaciones', it.obs]].filter(r => r[1]);
    return `<Placemark><name>${xml(tit)}</name><description><![CDATA[<table>${filas.map(([a, b]) => `<tr><td><b>${xml(a)}</b></td><td>${xml(b).replace(/\n/g, '<br>')}</td></tr>`).join('')}</table>]]></description><styleUrl>#${it._est}</styleUrl><Point><coordinates>${(+it.lon).toFixed(7)},${(+it.lat).toFixed(7)},0</coordinates></Point></Placemark>`;
  };
  const orden = [...con].sort((a, b) => itemNum(a) - itemNum(b));
  const pks = orden.filter(i => i.cod === 'PK'), sens = orden.filter(i => i.cod !== 'PK');
  const kml = `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>${xml(titulo(p))}</name>
${[...estilos.values()].map(n => `<Style id="${n}"><IconStyle><scale>1.3</scale><Icon><href>iconos/${n}.png</href></Icon></IconStyle><LabelStyle><scale>0.7</scale></LabelStyle></Style>`).join('\n')}
<Folder><name>Señales (${sens.length})</name>${sens.map(marca).join('\n')}</Folder>
${pks.length ? `<Folder><name>Postes kilométricos (${pks.length})</name>${pks.map(marca).join('\n')}</Folder>` : ''}
</Document></kml>`;
  archivos.unshift(['doc.kml', kml]);
  con.forEach(i => delete i._est);
  await entregar(zip(archivos), nomArch(p, 'kmz'));
  const sin = todasSenales(p).length - con.length; if (sin) setTimeout(() => toast(`${sin} señal(es) sin GPS no van en el mapa`), 1500);
};
// la librería de PDF se carga recién al exportar (así la app arranca más rápido)
function cargarScript(src) { return new Promise((ok, mal) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = mal; document.head.appendChild(s); }); }
// respaldo completo de un proyecto (señales, láminas, fotos y señales propias)
async function respaldoDe(p, conFotos = true) {
  const fotos = {};
  if (conFotos) for (const it of p.items) for (const id of it.fotos || []) { const d = await fotoGet(id); if (d) fotos[id] = d; }
  const used = new Set(p.items.map(i => i.cod));
  return {app: 'senalizacion', v: 1, proyecto: p, fotos, custom: DB.custom.filter(c => used.has(c.cod))};
}
$('#xJson').onclick = async () => { const p = proy(); await entregar(new Blob([JSON.stringify(await respaldoDe(p))], {type: 'application/json'}), nomArch(p, 'json')); };

/* ---------- lugar en común de proyectos (api/proyectos.js, con el código del equipo) ---------- */
const nomComun = p => (nombreDNV(p) || p.nombre || 'proyecto') + (p.tramo && nombreDNV(p) ? ' - ' + p.tramo : '');
function codigoEquipo(otra) {
  if (DB.codigoEquipo && !otra) return DB.codigoEquipo;
  const c = prompt(otra ? 'Ese código no es el del equipo. Escribilo de nuevo:' : 'Código del equipo (se pide una sola vez):'); if (!c) return null;
  DB.codigoEquipo = c.trim(); save(); return DB.codigoEquipo;
}
async function api(metodo, q = '', cuerpo, url = '/api/proyectos') {
  for (let i = 0; i < 2; i++) {
    const cod = codigoEquipo(i > 0); if (!cod) throw new Error('sin código');
    const r = await fetch(url + q, {method: metodo, headers: {'x-codigo': cod, ...(cuerpo ? {'Content-Type': 'application/json'} : {})}, body: cuerpo ? JSON.stringify(cuerpo) : undefined});
    if (r.status === 401) { DB.codigoEquipo = ''; continue; }
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'error ' + r.status);
    return r.json();
  }
  throw new Error('código incorrecto');
}
// subir (o dejar pendiente si no hay internet: se sube sola cuando vuelve la conexión)
async function subirComun(p, silencio) {
  const pend = DB.pendComun || (DB.pendComun = []);
  if (!navigator.onLine) { if (!pend.includes(p.id)) pend.push(p.id); save(); if (!silencio) toast('Sin internet: queda guardado acá y se sube solo cuando haya conexión'); return false; }
  try {
    let datos = await respaldoDe(p), sinFotos = false;
    if (JSON.stringify(datos).length > 4.2e6) { datos = await respaldoDe(p, false); sinFotos = true; }   // el lugar en común acepta hasta ~4 MB
    const r = await api('PUT', '', {nombre: nomComun(p), datos});
    p.comun = {nombre: r.nombre, fecha: new Date().toISOString()}; DB.pendComun = pend.filter(x => x !== p.id); save();
    if (!silencio) toast(`Guardado en común: ${r.nombre}` + (sinFotos ? ' (sin las fotos, pesaban demasiado)' : ''));
    return true;
  } catch (e) {
    if (!pend.includes(p.id)) pend.push(p.id); save();
    if (!silencio) toast(e.message === 'sin código' ? 'Falta el código del equipo' : 'No se pudo subir ahora: queda pendiente y se reintenta solo');
    return false;
  }
}
async function subirPendientes() {
  const pend = (DB.pendComun || []).slice(); if (!pend.length || !navigator.onLine || !DB.codigoEquipo) return;
  let n = 0; for (const id of pend) { const p = DB.proyectos.find(x => x.id === id); if (!p) { DB.pendComun = DB.pendComun.filter(x => x !== id); continue; } if (await subirComun(p, true)) n++; }
  if (n) toast(`${n} proyecto${n > 1 ? 's' : ''} subido${n > 1 ? 's' : ''} al lugar en común`);
}
addEventListener('online', () => setTimeout(subirPendientes, 1500));
// abrir un respaldo: si el proyecto ya está en este equipo se actualiza, si no se agrega
async function abrirRespaldo(j, origen) {
  if (!j || !j.proyecto || !Array.isArray(j.proyecto.items)) throw new Error('no es un proyecto de la app');
  const p = j.proyecto;
  for (const [id, d] of Object.entries(j.fotos || {})) await fotoPut(id, d);
  for (const c of j.custom || []) if (!DB.custom.some(x => x.cod === c.cod)) DB.custom.push(c);
  const i = DB.proyectos.findIndex(x => x.id === p.id);
  if (i >= 0) { if (!(await confirmar(`"${DB.proyectos[i].nombre}" ya está en este equipo. ¿Reemplazarlo por el ${origen}?`, 'Reemplazar'))) return false; DB.proyectos[i] = p; }
  else DB.proyectos.push(p);
  DB.actual = p.id; save(); renderProys(); limpiar(false); return true;
}
async function verComun() {
  let d = $('#dComun');
  if (!d) { d = document.createElement('dialog'); d.id = 'dComun'; document.body.appendChild(d); }
  d.innerHTML = `<div class="mh"><h3>☁ Proyectos en común</h3><button class="ghost" data-close>Cerrar</button></div><div class="mb"><div id="cLista">Buscando…</div></div>`;
  d.querySelector('[data-close]').onclick = () => d.close(); d.showModal();
  const L = d.querySelector('#cLista');
  if (!navigator.onLine) { L.innerHTML = '<div class="empty"><b>Sin internet</b>Los proyectos en común se ven con conexión. Lo que guardes ahora se sube solo después.</div>'; return; }
  let lista; try { lista = await api('GET'); } catch (e) { L.innerHTML = `<div class="empty"><b>No se pudo abrir</b>${esc(e.message)}</div>`; return; }
  const pend = (DB.pendComun || []).map(id => DB.proyectos.find(p => p.id === id)).filter(Boolean);
  L.innerHTML = (pend.length ? `<div class="hint" style="margin-bottom:8px">Pendientes de subir (sin internet): ${pend.map(p => esc(p.nombre)).join(', ')}</div>` : '')
    + (lista.length ? lista.map((b, i) => `<div class="row" style="border-bottom:1px solid var(--line);padding:8px 0;align-items:center;flex-wrap:wrap;gap:6px"><div style="flex:1 1 220px"><b>${esc(b.nombre)}</b><br><small style="color:var(--mute)">${new Date(b.fecha).toLocaleString('es-UY')} · ${Math.max(1, Math.round(b.tam / 1024))} KB</small></div><button class="ghost" data-ab="${i}">Abrir</button><button class="ghost" data-ba="${i}">Descargar</button><button class="danger" data-bo="${i}">Borrar</button></div>`).join('')
      : '<div class="empty"><b>Todavía no hay proyectos en común</b>Guardá uno desde Proyecto → ☁ Guardar en común.</div>');
  L.onclick = async ev => {
    const b = ev.target.closest('button'); if (!b) return; const x = lista[+(b.dataset.ab ?? b.dataset.ba ?? b.dataset.bo)]; if (!x) return;
    try {
      if (b.dataset.bo != null) { if (!(await confirmar(`¿Borrar "${x.nombre}" del lugar en común para todos? Las copias que haya en cada equipo no se tocan.`))) return; await api('DELETE', '?url=' + encodeURIComponent(x.url)); toast('Borrado del lugar en común'); verComun(); return; }
      toast('Bajando…'); const j = await api('GET', '?ver=' + encodeURIComponent(x.url));
      if (b.dataset.ba != null) { await entregar(new Blob([JSON.stringify(j)], {type: 'application/json'}), x.nombre + '.json'); return; }
      if (await abrirRespaldo(j, 'del lugar en común')) { d.close(); $('#dProy').open && $('#dProy').close(); toast('Abierto: ' + x.nombre + '. Editalo y volvé a guardarlo en común cuando quieras'); }
    } catch (e) { toast('No se pudo: ' + e.message); }
  };
}
$('#pComunSub').onclick = () => subirComun(proy());
$('#pComunVer').onclick = verComun;

/* ---------- mapa (mapa.js) ---------- */
// trabajar sobre el mapa: tocar donde va una señal nueva; el Km y el lado salen del eje de la ruta
let volverAlMapa = false;
async function nuevaEn(lat, lon) {
  limpiar(false); F.lat = +lat.toFixed(7); F.lon = +lon.toFixed(7);
  $('#gpsTxt').textContent = `Ubicación ${F.lat.toFixed(5)}, ${F.lon.toFixed(5)}`;
  const r = await kmDe(F.lat, F.lon);
  if (r) { $('#inProg').value = window.GEO.texto(r.km); F.kmAuto = true; $('#inProg').dispatchEvent(new Event('change')); if (r.lado) { F.lado = r.lado; segSet('#segLado', r.lado); } }
  else {
    const otra = window.GEO && await window.GEO.rutaCerca(F.lat, F.lon);
    toast(!proy().ruta ? 'Ese punto no está sobre una ruta nacional con postes: escribí el Km'
      : otra && String(otra.ruta) !== String(window.GEO.numRuta(proy().ruta)) ? `Ese punto está sobre la Ruta ${otra.ruta}, no la ${proy().ruta} del proyecto: escribí el Km`
      : 'Ese punto está lejos del eje de la ruta o en un tramo sin postes: escribí el Km');
  }
  volverAlMapa = true;
  $('#btnSel').click();   // elegir la señal
}

$('#btnLam').onclick = () => window.LAM.lista();
$('#btnMapa').onclick = () => window.abrirMapa({nuevaEn, kmDe, renderTabla, proy, sen, svgSen, espejo, picDe, LADOS, rotulo: rotuloMapa, ejeProy, actualizarKm, progNum, renderTabla, save: () => { save(); renderTabla(); }, toast, cargar, editando: () => F.edit ? proy().items.find(i => i.id === F.edit) : null});

/* ---------- arranque ---------- */
segSet('#segLado', F.lado); renderLetras();
idbOpen().then(() => { setTimeout(subirPendientes, 4000); renderProys(); renderRecent(); limpiar(false); ejeProy(); });   // el eje de la ruta queda guardado para usarlo sin internet
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(() => {});
// cuando termina de cargar la letra DNV se redibujan la planilla y la señal elegida
if (document.fonts) document.fonts.load('20px DNV').then(() => { renderTabla(); renderSel(); }).catch(() => {});
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
window.__app = {borrarSenales, codigoEquipo, DB, progNum, filas, proy, save, renderTabla, guardarPoste, borrarPoste, postesRuta, sincPostes, refProy, refModo, modoReal, rutaN, cambiarModo, posteComun};
// una señal sola (para el CAD georreferenciado): centrada en (0, 0) y con su lado mayor de S unidades
function celdaSuelta(it, S) {
  const s = sen(it.cod), m = espejo(it.lado === 'D' || it.lado === 'LD', s, it), pic = picDe(it), rot = normRot(it.rot), b = caja(s, it.val, m, pic, layDe(it), rot);
  const k = S / Math.max(b.w, b.h), vw = b.w * k, vh = b.h * k, vx = -vw / 2, vy = -vh / 2;
  return {s, it, m, rot, k, cx: vx - b.x0 * k, cy: vy - b.y0 * k, vx, vy, vw, vh, cap: null, pic};
}
window.APP = {nombreCompleto, layDe, todasSenales, catalogoLista, leerNombre, nombreDNV, kmDe, proy, paginar, layoutCelda, cajaRotulo, G, HEADS, nomArch, entregar, celdaSuelta, rotuloMapa, sen, LADOS, toast};
}
