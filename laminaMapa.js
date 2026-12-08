// Lámina en planta a partir de una zona marcada en el mapa (rotonda, empalme, cruce):
// calzadas del trazado de OpenStreetMap (con su ancho), bordes y eje discontinuo, y las señales donde se ubicaron en el mapa.
// Las señales de la zona dejan de ser filas de la planilla: pasan a la lámina, que va intercalada en su Km.
(() => {
'use strict';
const K = 111320;
const NO_CALLE = /^(footway|path|cycleway|pedestrian|steps|track|bridleway|construction|proposed|corridor|platform|bus_stop|elevator|raceway|abandoned|razed)$/;
const ANCHO = {motorway: 10.5, trunk: 7.2, primary: 7.2, secondary: 7, tertiary: 6.5, unclassified: 6, residential: 6, living_street: 5, service: 4, road: 6};

/* ---------- trazado de OpenStreetMap: con internet se baja (y queda guardado); sin internet, lo guardado ---------- */
const CACHE = 'senal-osm';
const clave = b => `https://osm.senal/${b.s.toFixed(4)},${b.w.toFixed(4)},${b.n.toFixed(4)},${b.e.toFixed(4)}`;
const contiene = (a, b) => a.s <= b.s && a.w <= b.w && a.n >= b.n && a.e >= b.e;
function indice() { try { return JSON.parse(localStorage.getItem('senal-osm-idx') || '[]'); } catch (e) { return []; } }
function guardarIndice(ix) { try { localStorage.setItem('senal-osm-idx', JSON.stringify(ix.slice(-200))); } catch (e) {} }
const SERVIDORES = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
async function bajarOSM(b) {
  const q = `[out:json][timeout:25];way["highway"](${b.s},${b.w},${b.n},${b.e});out tags geom;`;
  let j = null, err = null;
  for (const url of SERVIDORES) {
    try {
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 25000);
      const r = await fetch(url, {method: 'POST', body: 'data=' + encodeURIComponent(q), signal: ctl.signal}); clearTimeout(t);
      if (!r.ok) throw new Error('OSM ' + r.status);
      j = await r.json(); break;
    } catch (e) { err = e; }
  }
  if (!j) throw err || new Error('OSM');
  const ways = (j.elements || []).filter(w => w.geometry && w.tags && w.tags.highway && !NO_CALLE.test(w.tags.highway))
    .map(w => ({id: w.id, tags: {highway: w.tags.highway, junction: w.tags.junction, oneway: w.tags.oneway, lanes: w.tags.lanes, width: w.tags.width, ref: w.tags.ref, name: w.tags.name}, g: w.geometry.map(p => [+p.lat.toFixed(6), +p.lon.toFixed(6)])}));
  try { const c = await caches.open(CACHE); await c.put(clave(b), new Response(JSON.stringify(ways), {headers: {'Content-Type': 'application/json'}})); const ix = indice().filter(x => !contiene(b, x)); ix.push(b); guardarIndice(ix); } catch (e) {}
  return ways;
}
async function guardado(b) {
  for (const x of indice()) if (contiene(x, b)) { try { const r = await (await caches.open(CACHE)).match(clave(x)); if (r) return {ways: await r.json(), bbox: x}; } catch (e) {} }
  return null;
}
// trazado de la zona: guardado si lo hay; si no, se baja (con internet); si nada, null
async function trazado(b) {
  const g = await guardado(b); if (g) return g.ways;
  if (!navigator.onLine) return null;
  const m = 0.004; try { return await bajarOSM({s: b.s - m, w: b.w - m, n: b.n + m, e: b.e + m}); } catch (e) { return null; }
}
// para "Bajar mapa de la ruta": el trazado a lo largo del tramo, en recuadros de ~5 km
async function bajarTramo(pts, aviso) {
  if (!pts.length || !navigator.onLine) return 0;
  const cajas = [], P = 0.045, m = 0.006;
  for (const [la, lo] of pts) { const s = Math.floor(la / P) * P, w = Math.floor(lo / P) * P; const k = s + ',' + w; if (!cajas.some(c => c.k === k)) cajas.push({k, s: s - m, w: w - m, n: s + P + m, e: w + P + m}); }
  let n = 0;
  for (const c of cajas.slice(0, 40)) {
    if (await guardado(c)) { n++; continue; }
    try { await bajarOSM(c); n++; } catch (e) {}
    if (aviso) aviso(n, cajas.length);
    await new Promise(r => setTimeout(r, 1200));   // de a uno, sin apurar al servidor de OpenStreetMap
  }
  return n;
}

/* ---------- geometría ---------- */
function ancho(t) {
  const w = parseFloat(String(t.width || '').replace(',', '.')); if (w > 2 && w < 40) return w;
  const ln = parseInt(t.lanes, 10);
  if (t.junction === 'roundabout' || t.junction === 'circular') return ln > 0 ? ln * 3.75 + 1 : 7.5;
  if (ln > 0) return ln * 3.5;
  const h = String(t.highway).replace(/_link$/, '');
  if (/_link$/.test(t.highway)) return 4.5;
  if (t.oneway === 'yes' && (h === 'motorway' || h === 'trunk')) return 7.2;
  return ANCHO[h] || 6;
}
function rdp(P, tol) {
  if (P.length < 3) return P;
  const keep = new Uint8Array(P.length); keep[0] = keep[P.length - 1] = 1; const pila = [[0, P.length - 1]];
  while (pila.length) {
    const [a, b] = pila.pop(); let md = 0, mi = -1; const [x1, y1] = P[a], [x2, y2] = P[b], dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1e-9;
    for (let i = a + 1; i < b; i++) { const d = Math.abs(dy * P[i][0] - dx * P[i][1] + x2 * y1 - y2 * x1) / L; if (d > md) { md = d; mi = i; } }
    if (md > tol) { keep[mi] = 1; pila.push([a, mi], [mi, b]); }
  }
  return P.filter((_, i) => keep[i]);
}
// anillo cerrado: se parte en el punto más lejano del inicio y se simplifica cada mitad (si no, se reduce a 2 puntos)
function rdpAnillo(P, tol) {
  if (P.length < 4) return P;
  let k = 0, md = -1; P.forEach((q, i) => { const d = Math.hypot(q[0] - P[0][0], q[1] - P[0][1]); if (d > md) { md = d; k = i; } });
  return [...rdp(P.slice(0, k + 1), tol), ...rdp([...P.slice(k), P[0]], tol).slice(1, -1)];
}
// contornos de la calzada (marching squares sobre la imagen de las calles pintadas con su ancho)
function contornos(G, W, H) {
  const at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H) ? 0 : G[y * W + x];
  const seg = [];
  for (let y = -1; y < H; y++) for (let x = -1; x < W; x++) {
    const tl = at(x, y), tr = at(x + 1, y), br = at(x + 1, y + 1), bl = at(x, y + 1), c = tl * 8 + tr * 4 + br * 2 + bl;
    if (c === 0 || c === 15) continue;
    const T = [x + 0.5, y], R = [x + 1, y + 0.5], B = [x + 0.5, y + 1], L = [x, y + 0.5];
    const s = {1: [[L, B]], 2: [[B, R]], 3: [[L, R]], 4: [[T, R]], 5: [[L, T], [B, R]], 6: [[T, B]], 7: [[L, T]], 8: [[L, T]], 9: [[T, B]], 10: [[T, R], [L, B]], 11: [[T, R]], 12: [[L, R]], 13: [[B, R]], 14: [[L, B]]}[c];
    for (const q of s) seg.push(q);
  }
  // se encadenan los segmentos en polilíneas cerradas
  const k = p => p[0] * 2 + ',' + p[1] * 2, ady = new Map();
  seg.forEach((s, i) => { for (const p of s) { const kk = k(p); if (!ady.has(kk)) ady.set(kk, []); ady.get(kk).push(i); } });
  const usado = new Uint8Array(seg.length), out = [];
  for (let i = 0; i < seg.length; i++) {
    if (usado[i]) continue; usado[i] = 1;
    const anillo = [seg[i][0], seg[i][1]];
    for (;;) {
      const fin = anillo[anillo.length - 1], cs = (ady.get(k(fin)) || []).filter(j => !usado[j]); if (!cs.length) break;
      const j = cs[0]; usado[j] = 1; const s = seg[j]; anillo.push(k(s[0]) === k(fin) ? s[1] : s[0]);
    }
    if (anillo.length > 3) out.push(anillo);
  }
  return out;
}

/* ---------- la lámina ---------- */
// b: {s, w, n, e} (zona marcada); devuelve {lam, ids} o lanza un error con el motivo
async function crear(p, b, opciones = {}) {
  const A = window.APP, GEO = window.GEO, pn = window.__app.progNum;
  const la0 = (b.s + b.n) / 2, lo0 = (b.w + b.e) / 2, kx = K * Math.cos(la0 * Math.PI / 180);
  const xy = (la, lo) => [(lo - lo0) * kx, (la - la0) * K];
  const dentro = (la, lo) => la >= b.s && la <= b.n && lo >= b.w && lo <= b.e;
  const eje = p.ruta ? await GEO.cargar(p.ruta) : null;
  // dirección de la ruta del proyecto en la zona: la lámina se gira para que la progresiva avance hacia arriba
  let phi = 0;
  const rc = eje && GEO.km(eje, la0, lo0, true);
  if (rc && rc.dist < 800) { const a = GEO.punto(eje, rc.km - 60, 'A'), c = GEO.punto(eje, rc.km + 60, 'A'); if (a && c) { const [x1, y1] = xy(a.lat, a.lon), [x2, y2] = xy(c.lat, c.lon); phi = Math.atan2(x2 - x1, y2 - y1); } }
  else if (eje) { const en = []; eje.tramos.forEach(q => q.forEach(pt => { if (dentro(pt[0], pt[1])) en.push(pt); })); en.sort((a, c) => a[2] - c[2]);
    if (en.length > 1) { const [x1, y1] = xy(en[0][0], en[0][1]), [x2, y2] = xy(en[en.length - 1][0], en[en.length - 1][1]); if (Math.hypot(x2 - x1, y2 - y1) > 20) phi = Math.atan2(x2 - x1, y2 - y1); } }
  const cf = Math.cos(phi), sf = Math.sin(phi), rot = ([x, y]) => [x * cf - y * sf, x * sf + y * cf];
  // la zona girada
  const esq = [[b.s, b.w], [b.s, b.e], [b.n, b.w], [b.n, b.e]].map(([la, lo]) => rot(xy(la, lo)));
  let u0 = Math.min(...esq.map(q => q[0])), u1 = Math.max(...esq.map(q => q[0])), v0 = Math.min(...esq.map(q => q[1])), v1 = Math.max(...esq.map(q => q[1]));
  // al girar, el recuadro crece: se ajusta a las señales de la zona con un margen (así la escala es la más grande posible)
  const todas = [...p.items, ...(opciones.extra || [])];   // extra: señales de otras láminas que caen en la zona
  const ss = todas.filter(i => i.cod !== 'PK' && i.lat != null && dentro(+i.lat, +i.lon)).map(i => rot(xy(+i.lat, +i.lon)));
  // lo dibujado en el croquis dentro de la zona también entra en la lámina
  (p.croquis || []).forEach(w => w.g.forEach(([la, lo]) => { if (dentro(la, lo)) ss.push(rot(xy(la, lo))); }));
  if (ss.length) {
    const m0 = 45, cu = [Math.min(...ss.map(q => q[0])) - m0, Math.max(...ss.map(q => q[0])) + m0], cv = [Math.min(...ss.map(q => q[1])) - m0, Math.max(...ss.map(q => q[1])) + m0];
    const fit = (a, b, lo, hi, min) => { let x = Math.max(a, lo), y = Math.min(b, hi); if (y - x < min) { const c = (x + y) / 2; x = Math.max(lo, c - min / 2); y = Math.min(hi, c + min / 2); } return [x, y]; };
    [u0, u1] = fit(cu[0], cu[1], u0, u1, 80); [v0, v1] = fit(cv[0], cv[1], v0, v1, 100);
  }
  const Wm = u1 - u0, Hm = v1 - v0; if (Wm < 15 || Hm < 15) throw new Error('La zona es muy chica: marcá un recuadro más grande');
  // escala: la más grande "redonda" que entra en la hoja (área de dibujo 190 x 244 mm, arriba queda lugar para el título)
  const AW = 184, AH = 222, X0 = 105, Y0 = 141;
  const N = [200, 250, 300, 400, 500, 600, 750, 1000, 1250, 1500, 2000, 2500, 3000, 4000, 5000, 7500, 10000].find(n => Wm * 1000 / n <= AW && Hm * 1000 / n <= AH);
  if (!N) throw new Error('La zona es muy grande para una lámina: marcá un recuadro más chico (hasta unos 1.5 km)');
  const s = 1000 / N, uc = (u0 + u1) / 2, vc = (v0 + v1) / 2;
  const pag = ([u, v]) => [+(X0 + (u - uc) * s).toFixed(2), +(Y0 - (v - vc) * s).toFixed(2)];
  const deGeo = (la, lo) => pag(rot(xy(la, lo)));
  const el = [];
  // calles: OpenStreetMap; si no hay, el eje DNV de la ruta
  let ways = await trazado(b), fuente = 'OpenStreetMap';
  const cerca = ([la, lo]) => la > b.s - 0.003 && la < b.n + 0.003 && lo > b.w - 0.003 && lo < b.e + 0.003;
  const cro = (p.croquis || []).filter(w => w.g.some(cerca)).map(w => ({tags: w.tags, g: w.g}));
  if (ways && ways.length) { if (cro.length) { ways = [...ways, ...cro]; fuente += ' y croquis'; } }
  else if (cro.length) { ways = cro; fuente = 'croquis dibujado en el mapa'; }
  if (!ways || !ways.length) {
    ways = []; fuente = 'eje DNV (sin trazado de OpenStreetMap ni croquis para esta zona)';
    if (eje) eje.tramos.forEach(q => { const g = q.filter(pt => pt[0] > b.s - 0.003 && pt[0] < b.n + 0.003 && pt[1] > b.w - 0.003 && pt[1] < b.e + 0.003).map(pt => [pt[0], pt[1]]); if (g.length > 1) ways.push({tags: {highway: 'primary', ref: String(p.ruta)}, g}); });
  }
  if (ways.length) {
    // las calles se pintan con su ancho en una imagen de la zona (en metros), y se sacan los bordes
    const r = Math.max(0.2, Math.max(Wm, Hm) / 1600), W = Math.ceil(Wm / r) + 1, H = Math.ceil(Hm / r) + 1;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d');
    const px = ([u, v]) => [(u - u0) / r, (v1 - v) / r];
    c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = '#000';
    for (const w of ways) { c.lineWidth = ancho(w.tags) / r; c.beginPath(); w.g.forEach(([la, lo], i) => { const [x, y] = px(rot(xy(la, lo))); i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.stroke(); }
    const img = c.getImageData(0, 0, W, H).data, G = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) G[i] = img[i * 4 + 3] > 127 ? 1 : 0;
    const aPag = ([x, y]) => pag([u0 + x * r, v1 - y * r]);
    const anillos = contornos(G, W, H).map(a => rdpAnillo(a, 0.35 / r)).filter(a => a.length > 2);
    // calzada gris (con los huecos: islas de rotondas)
    const rings = anillos.filter(a => a.length > 3).map(a => a.map(aPag));
    if (rings.length) el.push({t: 'pol', rings, c: '#939598'});
    // bordes de calzada: los contornos, sin los tramos que corren por el borde de la zona
    const enBorde = ([x, y]) => x <= 0.6 || y <= 0.6 || x >= W - 1.6 || y >= H - 1.6;
    for (const a of anillos) {
      let cur = [];
      const cierra = [...a, a[0]];
      for (let i = 0; i < cierra.length; i++) {
        const q = cierra[i], ant = cierra[i - 1];
        if (ant && enBorde(q) && enBorde(ant)) { if (cur.length > 1) el.push({t: 'lin', pts: cur.map(aPag), w: 0.3, c: '#000000'}); cur = [q]; continue; }
        cur.push(q);
      }
      if (cur.length > 1) el.push({t: 'lin', pts: cur.map(aPag), w: 0.3, c: '#000000'});
    }
    // eje discontinuo blanco en las calles de doble mano (no en rotondas ni ramales de una mano)
    for (const w of ways) {
      if (w.tags.junction === 'roundabout' || w.tags.junction === 'circular' || w.tags.oneway === 'yes' || /_link$/.test(w.tags.highway)) continue;
      let cur = [];
      for (const [la, lo] of w.g) { if (dentro(la, lo)) cur.push(deGeo(la, lo)); else { if (cur.length > 1) el.push({t: 'lin', pts: cur, w: 0.25, c: '#ffffff', dash: true}); cur = []; } }
      if (cur.length > 1) el.push({t: 'lin', pts: cur, w: 0.25, c: '#ffffff', dash: true});
    }
  }
  // señales de la zona: pasan de la planilla a la lámina, en el lugar donde estaban en el mapa
  const sel = todas.filter(i => i.cod !== 'PK' && i.lat != null && i.lon != null && dentro(+i.lat, +i.lon));
  if (!sel.length && !opciones.vacia) throw new Error('No hay señales ubicadas dentro de la zona');
  const kms = [];
  for (const it of sel) {
    const [x, y] = deGeo(+it.lat, +it.lon);
    el.push({t: 'sen', x, y, tam: 11, cod: it.cod, val: it.val || '', pic: it.pic || null, lay: it.lay, rot: it.rot || 0, esp: !!it.esp, est: it.est || '', ley: it.ley || '', med: it.med || '', obs: it.obs || '', fotos: it.fotos || [], prog: it.prog || '', lado: it.lado || 'D', lat: +it.lat, lon: +it.lon, ubic: it.ubic, kmAuto: false, id: it.id});
    const t = (it.prog || '') + (it.med ? '\n' + it.med : ''); if (t.trim()) el.push({t: 'txt', x, y: +(y + 8.5).toFixed(2), txt: t, h: 1.8, c: '#0000ff', al: 'c', va: 't', rot: 0});
    const k = pn(it.prog); if (!isNaN(k)) kms.push(k);
  }
  // título, escala y norte
  const kmTxt = kms.length ? GEO.texto(Math.min(...kms)) : '';
  el.push({t: 'txt', x: 105, y: 14, txt: `LÁMINA EN PLANTA${p.ruta ? ' · RUTA ' + p.ruta : ''}${kmTxt ? ' · KM ' + kmTxt : ''}`, h: 3.2, c: '#000000', al: 'c', va: 't', rot: 0});
  el.push({t: 'txt', x: 105, y: 19.5, txt: `Escala aprox. 1:${N} · calzadas según ${fuente}`, h: 1.8, c: '#555555', al: 'c', va: 't', rot: 0});
  const nRot = -phi;   // flecha del norte: dónde quedó el norte después de girar
  const na = [Math.sin(-nRot), -Math.cos(-nRot)], nx = 190, ny = 30;
  el.push({t: 'lin', pts: [[+(nx - na[0] * 5).toFixed(2), +(ny - na[1] * 5).toFixed(2)], [+(nx + na[0] * 5).toFixed(2), +(ny + na[1] * 5).toFixed(2)]], w: 0.4, c: '#000000'});
  el.push({t: 'pol', rings: [[[+(nx + na[0] * 6.5).toFixed(2), +(ny + na[1] * 6.5).toFixed(2)], [+(nx + na[0] * 3 - na[1] * 1.6).toFixed(2), +(ny + na[1] * 3 + na[0] * 1.6).toFixed(2)], [+(nx + na[0] * 3 + na[1] * 1.6).toFixed(2), +(ny + na[1] * 3 - na[0] * 1.6).toFixed(2)]]], c: '#000000'});
  el.push({t: 'txt', x: +(nx + na[0] * 9).toFixed(2), y: +(ny + na[1] * 9).toFixed(2), txt: 'N', h: 2.6, c: '#000000', al: 'c', va: 'm', rot: 0});
  const lam = {id: 'l' + Date.now().toString(36), nombre: opciones.nombre || ('Lámina en planta' + (kmTxt ? ' Km ' + kmTxt : '')), km: kmTxt, tras: '', kmRef: kmTxt, zona: b, el};
  return {lam, ids: sel.map(i => i.id), fuente, escala: N};
}
/* ---------- al revés: lámina importada (DXF) -> señales en el mapa ---------- */
// Puntos de apoyo: señales de la lámina con Km escrito, puestas sobre el eje según su Km y lado.
// Se busca el par que mejor explica a las demás (las de los ramales, con el Km del empalme, no cierran y quedan afuera),
// y con esa cuenta (escala, giro y corrimiento) se ubica toda la lámina.
function semejanza(P, W) {   // P: puntos de la hoja (x, -y), W: metros (este, norte); w = a·p + b (números complejos)
  const n = P.length, pm = [0, 0], wm = [0, 0];
  P.forEach(q => { pm[0] += q[0] / n; pm[1] += q[1] / n; }); W.forEach(q => { wm[0] += q[0] / n; wm[1] += q[1] / n; });
  let nr = 0, ni = 0, d = 0;
  for (let i = 0; i < n; i++) { const px = P[i][0] - pm[0], py = P[i][1] - pm[1], wx = W[i][0] - wm[0], wy = W[i][1] - wm[1]; nr += wx * px + wy * py; ni += wy * px - wx * py; d += px * px + py * py; }
  if (d < 1e-9) return null;
  const ar = nr / d, ai = ni / d;
  return {ar, ai, br: wm[0] - (ar * pm[0] - ai * pm[1]), bi: wm[1] - (ar * pm[1] + ai * pm[0]), esc: Math.hypot(ar, ai)};
}
// lámina esquemática: el Km sale de la altura en la hoja (recta ajustada con las señales que tienen Km) y el costado,
// del corrimiento respecto de la ruta dibujada, con la misma escala; las que tienen Km conservan el suyo
function esquema(p, lam, eje, ref, sens) {
  const GEO = window.GEO, pn = window.__app.progNum;
  const ck = sens.filter(e => !e.kmAuto && !isNaN(pn(e.prog)));
  if (ck.length < 2) return null;
  const n = ck.length, my = ck.reduce((a, e) => a + e.y, 0) / n, mk = ck.reduce((a, e) => a + pn(e.prog), 0) / n;
  let sxy = 0, sxx = 0; ck.forEach(e => { sxy += (e.y - my) * (pn(e.prog) - mk); sxx += (e.y - my) ** 2; });
  if (sxx < 1) return null;
  const b = sxy / sxx, esc = Math.abs(b);   // metros de ruta por mm de hoja
  if (esc < 0.1 || esc > 25) return null;
  const kmDe = y => mk + b * (y - my);
  // la ruta en la hoja: entre las señales de la izquierda y las de la derecha
  const xs = s => ck.filter(e => (e.lado || 'D').includes(s)).map(e => e.x), xi = xs('I'), xd = xs('D');
  const med = a => { const c = [...a].sort((u, v) => u - v); return c[Math.floor(c.length / 2)]; };
  const x0 = xi.length && xd.length ? (Math.max(...xi.filter(x => x < med(xd))) + Math.min(...xd.filter(x => x > med(xi)))) / 2 || (med(xi) + med(xd)) / 2 : med(ck.map(e => e.x));
  const der = b < 0 ? 1 : -1;   // el Km crece hacia arriba de la hoja: la derecha de la ruta es +x
  const aGeo = (x, y, e) => {
    const m0 = e && !e.kmAuto && !isNaN(pn(e.prog)) ? pn(e.prog) : kmDe(y), md = ref ? GEO.aDnv(ref, m0) : m0;
    const a = GEO.punto(eje, md, 'A'), c = GEO.punto(eje, md + 5, 'A'); if (!a || !c) return null;
    const kx = K * Math.cos(a.lat * Math.PI / 180), ex = (c.lon - a.lon) * kx, ey = (c.lat - a.lat) * K, L = Math.hypot(ex, ey) || 1;
    let lat = (x - x0) * der * esc; lat = Math.sign(lat || 1) * Math.min(150, Math.max(6, Math.abs(lat)));   // al costado, nunca sobre el eje
    return [+(a.lat + (-ex / L) * lat / K).toFixed(7), +(a.lon + (ey / L) * lat / kx).toFixed(7)];
  };
  const rot = rotondaEsquema(sens, eje, ref, kmDe, b, x0);
  return {aGeo: rot ? (x, y, e) => rot(e) || aGeo(x, y, e) : aGeo, apoyos: n, de: n, err: null, escala: Math.round(1000 * esc), esquema: true, rotonda: !!rot};
}
// Rotonda en una lámina esquemática (3 o más CEDA EL PASO alrededor): cada señal va a la distancia de costumbre
// medida desde la rotonda, en su acceso (pedido del usuario, 8/12):
//   pantalla 2.40 x 2.40 a 250 m · velocidad 60 a 200 m · rotonda (P-12) y no adelantar (R-7) a 150 m · velocidad 30 a 100 m
//   · ceda el paso en la entrada. Las señales de la ruta principal con Km escrito conservan su Km.
const R_ROT = 25;   // radio aproximado de una rotonda real (m)
function distanciaTipo(e) {
  const d = e.lay && e.lay.dis && e.lay.dis.fondo, med = String(e.med || '').replace(/,/g, '.');
  if (e.cod === 'INF' && (/2\.4\d*\s*x\s*2\.4/.test(med) || (d && d.w >= 2.3 && d.h >= 2.3))) return 250;
  if (e.cod === 'R-19' && String(e.val).trim() === '60') return 200;
  if (e.cod === 'P-12' || e.cod === 'R-7') return 150;
  if (e.cod === 'R-19' && String(e.val).trim() === '30') return 100;
  if (e.cod === 'R-2') return 0;
  return null;
}
function rotondaEsquema(sens, eje, ref, kmDe, b, x0) {
  const GEO = window.GEO, pn = window.__app.progNum, ceda = sens.filter(e => e.cod === 'R-2');
  if (ceda.length < 3) return null;
  const cx = ceda.reduce((a, e) => a + e.x, 0) / ceda.length, cy = ceda.reduce((a, e) => a + e.y, 0) / ceda.length;
  const Rs = ceda.reduce((a, e) => a + Math.hypot(e.x - cx, e.y - cy), 0) / ceda.length || 20;
  const kc = kmDe(cy), sube = b < 0;   // sube: el Km crece hacia arriba de la hoja
  const kd = m => ref ? GEO.aDnv(ref, m) : m;
  const C = GEO.punto(eje, kd(kc), 'A'), C2 = GEO.punto(eje, kd(kc) + 5, 'A'); if (!C || !C2) return null;
  const kx = K * Math.cos(C.lat * Math.PI / 180);
  let te = (C2.lon - C.lon) * kx, tn = (C2.lat - C.lat) * K; const L = Math.hypot(te, tn) || 1; te /= L; tn /= L;
  // hoja -> mapa: "arriba" de la hoja = hacia donde crece el Km (o al revés); "derecha" = derecha de ese sentido
  const U = sube ? [te, tn] : [-te, -tn], Rv = [U[1], -U[0]];
  const aMapa = (sx, sy) => [-sy * U[0] + sx * Rv[0], -sy * U[1] + sx * Rv[1]];   // (sx, sy) en metros de hoja (y hacia abajo)
  const enM = ([e_, n_]) => [+(C.lat + n_ / K).toFixed(7), +(C.lon + e_ / kx).toFixed(7)];
  return e => {
    if (!e) return null;
    const vx = e.x - cx, vy = e.y - cy, dist = Math.hypot(vx, vy), d = distanciaTipo(e), tieneKm = !e.kmAuto && !isNaN(pn(e.prog));
    const principal = Math.abs(vy) >= Math.abs(vx) * 1.2 && dist > Rs * 1.4;   // en la ruta principal, arriba o abajo de la rotonda
    if (principal) {
      if (tieneKm && e.cod !== 'R-2') return null;   // su Km escrito manda (se ubica como el resto de la lámina)
      if (d == null) return null;
      const lado = Math.sign(e.x - x0) || 1, m0 = kc + (vy < 0 === sube ? 1 : -1) * (R_ROT + d);
      const q = GEO.punto(eje, kd(m0), lado > 0 === sube ? 'D' : 'I'); return q ? [q.lat, q.lon] : null;
    }
    // en la rotonda o en un ramal: sobre la dirección del acceso, a su distancia, a la derecha de quien llega
    if (dist < Rs * 0.6) { const w = aMapa(vx / Rs * R_ROT * 0.5, vy / Rs * R_ROT * 0.5); return enM(w); }   // isla central
    const ux = vx / dist, uy = vy / dist, r = R_ROT + (d != null ? d + (d ? 0 : 8) : Math.min(300, Math.max(15, (dist - Rs) / Rs * R_ROT * 2)));
    const der = [-uy, ux];   // a la derecha de quien viene hacia la rotonda (en la hoja)
    const off = d === 0 ? 4 : 7, w = aMapa(ux * r + der[0] * off, uy * r + der[1] * off);
    return enM(w);
  };
}
const aplicar = (T, [x, y]) => [T.ar * x - T.ai * y + T.br, T.ar * y + T.ai * x + T.bi];
async function georref(p, lam) {
  const GEO = window.GEO, pn = window.__app.progNum, eje = p.ruta ? await GEO.cargar(p.ruta) : null; if (!eje) return null;
  const ref = await window.__app.refModo(p);
  const sens = lam.el.filter(e => e.t === 'sen' && !e.demarcacion);
  const ap = [];
  for (const e of sens) {
    const m = pn(e.prog); if (isNaN(m) || e.kmAuto) continue;   // solo Km escritos en la lámina
    const q = GEO.punto(eje, ref ? GEO.aDnv(ref, m) : m, e.lado === 'I' || e.lado === 'LI' ? e.lado : 'D'); if (q) ap.push({e, ll: [q.lat, q.lon]});
  }
  if (ap.length < 2) return null;
  const la0 = ap[0].ll[0], lo0 = ap[0].ll[1], kx = K * Math.cos(la0 * Math.PI / 180);
  const W = ap.map(a => [(a.ll[1] - lo0) * kx, (a.ll[0] - la0) * K]), P = ap.map(a => [a.e.x, -a.e.y]);
  // el par que deja más señales "cerrando" (a menos de 25 m de donde dice su Km)
  let mejor = null;
  for (let i = 0; i < ap.length; i++) for (let j = i + 1; j < ap.length; j++) {
    if (Math.hypot(P[i][0] - P[j][0], P[i][1] - P[j][1]) < 15) continue;   // muy juntas en la hoja: poco confiable
    const T = semejanza([P[i], P[j]], [W[i], W[j]]); if (!T || T.esc < 0.1 || T.esc > 25) continue;   // escalas razonables (1:100 a 1:25000)
    const inl = ap.map((_, k) => k).filter(k => { const w = aplicar(T, P[k]); return Math.hypot(w[0] - W[k][0], w[1] - W[k][1]) < 25; });
    if (!mejor || inl.length > mejor.inl.length) mejor = {T, inl};
  }
  // tiene que estar a escala: al menos la mitad de las señales con Km cierran; si no, es esquemática (lámina tipo)
  if (!mejor || mejor.inl.length < 2 || (ap.length > 2 && (mejor.inl.length < 3 || mejor.inl.length < ap.length * 0.5))) return esquema(p, lam, eje, ref, sens);
  const T = semejanza(mejor.inl.map(k => P[k]), mejor.inl.map(k => W[k]));
  const err = Math.max(...mejor.inl.map(k => { const w = aplicar(T, P[k]); return Math.hypot(w[0] - W[k][0], w[1] - W[k][1]); }));
  // control con las filas de la planilla: la lámina tiene que caer cerca de su lugar en la planilla
  const kl = pn(lam.tras || lam.km || lam.kmRef);
  if (!isNaN(kl)) { const c = aplicar(T, [105, -130]), r = GEO.km(eje, la0 + c[1] / K, lo0 + c[0] / kx); if (r) { const kc = ref ? GEO.aReal(ref, r.km) : r.km; if (Math.abs(kc - kl) > 3000) return null; } }
  const aGeo = (x, y) => { const w = aplicar(T, [x, -y]); return [+(la0 + w[1] / K).toFixed(7), +(lo0 + w[0] / kx).toFixed(7)]; };
  return {aGeo, apoyos: mejor.inl.length, de: ap.length, err: Math.round(err), escala: Math.round(1000 * T.esc)};
}
window.LAMAPA = {crear, bajarTramo, trazado, georref, semejanza};
})();
