// Señales informativas: dibujo de un diseño (fondo + textos + elementos) y el editor para armarlas en ruta.
// Un diseño se guarda en la señal (it.lay.dis) así:
//   {fondo: {color: 'verde'|'azul'|'blanco'|'#rrggbb', forma: 'rect'|'flecha-d'|'flecha-i'|'recuadro', w, h, div?},
//    el: [ {t:'txt', txt, x, y, h, rot},                 texto (h = alto de la mayúscula en m)
//          {t:'g', cod, x, y, tam, rot, esp, lbl?},       elemento del catálogo (tam = lado mayor en m; lbl = número del rutero)
//          {t:'tr', pts:[[x,y]...], w, punta} ]}         trazo de movimiento dibujado a mano (w = ancho en m)
// Todas las medidas en metros; x, y desde el centro de la pantalla, y hacia abajo.
(() => {
'use strict';
const LIB = window.INF_LIB || {}, PAL = window.INF_COLORES || [];
if (window.ESCUDO && !LIB.ESCUDO) LIB.ESCUDO = {nom: 'Escudo MTOP', tipo: 'logo', w: Math.round(window.ESCUDO.w * 100), h: 100};
const COLORES = {verde: '#29a500', azul: '#0000ff', blanco: '#ffffff', amarillo: '#ffd200', reglamentaria: '#ffffff'};   // reglamentaria: blanca con borde rojo
const colorFondo = c => COLORES[c] || c || COLORES.verde;
// texto blanco sobre verde y azul (y fondos oscuros); negro sobre blanco y amarillo
function oscuro(hex) { const h = hex.replace('#', ''); const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16); return (0.299 * r + 0.587 * g + 0.114 * b) < 150; }
const colorTexto = f => oscuro(colorFondo(f.color)) ? '#ffffff' : '#000000';

const ALF = (() => { let s = ''; for (let c = 35; c < 126; c++) { const ch = String.fromCharCode(c); if (ch !== '\\' && ch !== '~') s += ch; } return s.slice(0, 89); })();
const decCache = new Map();
function decodificar(cod) {
  if (decCache.has(cod)) return decCache.get(cod);
  const L = LIB[cod]; if (!L) return [];
  const items = L.d.split('!').map(it => {
    const t = it[0], c = PAL[it.charCodeAt(1) - 48] || '#000000';
    const anillos = it.slice(2).split(' ').filter(Boolean).map(r => {
      const v = []; for (let i = 0; i < r.length; i++) { if (r[i] === '~') { v.push(ALF.indexOf(r[i + 1]) * 89 + ALF.indexOf(r[i + 2]) - 3960); i += 2; } else v.push(ALF.indexOf(r[i]) - 44); }
      const pts = []; let x = 0, y = 0; for (let i = 0; i + 1 < v.length; i += 2) { x += v[i]; y += v[i + 1]; pts.push([x, y]); } return pts;
    });
    return t === 'F' ? {t: 'fp', rings: anillos, fill: c} : {t: 'pl', lines: anillos, stroke: c, w: 1.2};
  });
  decCache.set(cod, items); return items;
}

// forma del fondo (en unidades u = m * K)
function contorno(f, K) {
  const w = f.w * K / 2, h = f.h * K / 2;
  return [[-w, -h], [w, -h], [w, h], [-w, h]];
}
// borde de adentro: rectángulo, o en las de flecha con punta (como en el catálogo)
function bordeInterior(f, K, d) {
  const w = f.w * K / 2 - d, h = f.h * K / 2 - d, p = Math.min(h, w);
  if (f.forma === 'flecha-d') return [[-w, -h], [w - p, -h], [w, 0], [w - p, h], [-w, h]];
  if (f.forma === 'flecha-i') return [[-w + p, -h], [w, -h], [w, h], [-w + p, h], [-w, 0]];
  return [[-w, -h], [w, -h], [w, h], [-w, h]];
}
// polígono convexo achicado hacia adentro una distancia d (para el borde)
function achicar(pts, d) {
  const n = pts.length, area = pts.reduce((a, p, i) => a + p[0] * pts[(i + 1) % n][1] - pts[(i + 1) % n][0] * p[1], 0), s = area > 0 ? 1 : -1;
  const lin = pts.map((p, i) => { const q = pts[(i + 1) % n], dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L * s, ny = dx / L * s; return [p[0] + nx * d, p[1] + ny * d, dx, dy]; });
  return lin.map((a, i) => { const b = lin[(i + n - 1) % n]; const det = a[2] * b[3] - a[3] * b[2]; if (Math.abs(det) < 1e-9) return [a[0], a[1]]; const t = ((b[0] - a[0]) * b[3] - (b[1] - a[1]) * b[2]) / det; return [a[0] + a[2] * t, a[1] + a[3] * t]; });
}
function primsFondo(f, K) {
  const P = [], c = colorFondo(f.color), tc = colorTexto(f), pts = contorno(f, K);
  P.push({t: 'poly', pts, fill: c, stroke: oscuro(c) ? null : '#000000', w: oscuro(c) ? 0 : 0.6});
  const rg = f.color === 'reglamentaria', d = Math.max(0.012, 0.0165 * f.w) * K * (rg ? 1.6 : 1), grueso = Math.max(0.008, 0.011 * f.w) * K * (rg ? 2.6 : 1);
  P.push({t: 'poly', pts: bordeInterior(f, K, d), fill: null, stroke: rg ? '#e30613' : tc, w: grueso});
  if (f.forma === 'recuadro' && f.div) { const x = -f.w * K / 2 + f.div * K, hh = f.h * K / 2 - d; P.push({t: 'line', x1: x, y1: -hh, x2: x, y2: hh, stroke: tc, w: grueso}); }
  return P;
}
// lleva un punto del elemento (unidades de catálogo, lado mayor 100) a la pantalla
function tf(e, K) {
  const k = (e.tam || 0.3) * K / 100, a = (e.rot || 0) * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), sx = e.esp ? -1 : 1, ox = e.x * K, oy = e.y * K;
  return ([x, y]) => { x *= sx * k; y *= k; return [ox + x * ca - y * sa, oy + x * sa + y * ca]; };
}
function primsElemento(e, f, K) {
  const tc = colorTexto(f), P = [];
  if (e.t === 'txt') {
    const ls = String(e.txt || '').split('\n'), s = e.h * K / 0.7, paso = e.h * K * 1.667;
    const a = (e.rot || 0) * Math.PI / 180;
    ls.forEach((l, i) => { if (!l.trim()) return; const dy = (i - (ls.length - 1) / 2) * paso; P.push({t: 'text', txt: l, x: e.x * K - dy * Math.sin(a), y: e.y * K + dy * Math.cos(a), s, fill: e.c || tc, f: 'dnv', rot: e.rot || 0}); });
    return P;
  }
  // dibujo traído del DXF (en proporción a la pantalla): rellenos y líneas con sus colores
  if (e.t === 'vec') {
    const X = ([x, y]) => [(x * f.w + (e.x || 0)) * K, (y * f.h + (e.y || 0)) * K];
    (e.d || []).forEach(q => {
      if (q.k === 'pol') P.push({t: 'fp', rings: q.r.map(r => r.map(X)), fill: q.c || tc});
      else P.push({t: 'pl', lines: [q.p.map(X)], stroke: q.c || tc, w: Math.max(0.35, (q.w || 0) * f.h * K)});
    });
    return P;
  }
  if (e.t === 'tr') {
    if (!e.pts || e.pts.length < 2) return P;
    P.push({t: 'path', pts: e.pts.map(([x, y]) => [x * K, y * K]), w: e.w * K, stroke: e.c || tc, arrow: e.punta !== false});
    return P;
  }
  if (e.t === 'ln') {
    const a = (e.rot || 0) * Math.PI / 180, dx = Math.cos(a) * e.len * K / 2, dy = Math.sin(a) * e.len * K / 2, x = e.x * K, y = e.y * K;
    P.push({t: 'line', x1: x - dx, y1: y - dy, x2: x + dx, y2: y + dy, stroke: e.c || tc, w: e.w * K});
    return P;
  }
  if (e.t === 'circ' && e.partida) {
    // rotonda partida: el círculo queda en dos mitades, separadas por donde pasa la ruta derecho
    const r = e.r * K, cx = e.x * K, cy = e.y * K, a = (e.partidaAng || 90) * Math.PI / 180, g = Math.min(r * 0.8, (e.corte || 0.1) * K / 2), dl = Math.asin(g / r);
    [0, Math.PI].forEach(s => { const pts = []; for (let i = 0; i <= 24; i++) { const th = a + s + dl + (Math.PI - 2 * dl) * i / 24; pts.push([cx + r * Math.cos(th), cy + r * Math.sin(th)]); } P.push({t: 'fp', rings: [pts], fill: e.c || '#ff7f00'}); });
    return P;
  }
  if (e.t === 'circ') {
    P.push({t: 'circ', x: e.x * K, y: e.y * K, r: e.r * K, fill: e.c || '#ff7f00'});
    if (e.franjas) {
      // dos franjas blancas horizontales dentro de la rotonda
      const r = e.r * K, cx = e.x * K, cy = e.y * K, banda = (y1, y2) => { const pts = [], n = 10; for (let i = 0; i <= n; i++) { const y = y1 + (y2 - y1) * i / n; pts.push([cx + Math.sqrt(Math.max(0, r * r - y * y)), cy + y]); } for (let i = n; i >= 0; i--) { const y = y1 + (y2 - y1) * i / n; pts.push([cx - Math.sqrt(Math.max(0, r * r - y * y)), cy + y]); } return pts; };
      P.push({t: 'fp', rings: [banda(-r * 0.6, -r * 0.2)], fill: '#ffffff'}, {t: 'fp', rings: [banda(r * 0.2, r * 0.6)], fill: '#ffffff'});
    }
    return P;
  }
  // escudo del MTOP (el mismo del rótulo), con sus colores
  if (e.cod === 'ESCUDO' && window.ESCUDO) {
    const T = tf(e, K), E = window.ESCUDO, c = ([x, y]) => T([(x - E.w / 2) * 100, (y - 0.5) * 100]);
    E.capas.forEach(q => P.push({t: 'fp', rings: q.rings.map(r => r.map(c)), fill: q.color}));
    return P;
  }
  const L = LIB[e.cod]; if (!L) return P;
  const T = tf(e, K), k = (e.tam || 0.3) * K / 100;
  // elementos de "tinta" (pictogramas, flechas, ruteros): se pintan del color del texto según el fondo;
  // con recuadro blanco el pictograma va negro sobre un cuadrado blanco
  const caja = conCaja(e);
  const tinta = caja ? '#000000' : tc, papel = caja ? '#ffffff' : colorFondo(f.color);
  const ink = L.auto === 'n' ? '#000000' : '#ffffff', otro = ink === '#000000' ? '#ffffff' : '#000000';
  const col = c => { if (!L.auto) return c; const x = c.toLowerCase(); return x === ink ? tinta : x === otro ? papel : c; };
  if (caja) { const m = 56; P.push({t: 'poly', pts: [[-m, -m], [m, -m], [m, m], [-m, m]].map(T), fill: '#ffffff'}); }
  decodificar(e.cod).forEach(q => {
    if (q.t === 'fp') P.push({t: 'fp', rings: q.rings.map(r => r.map(T)), fill: col(q.fill)});
    else P.push({t: 'pl', lines: q.lines.map(r => r.map(T)), stroke: col(q.stroke), w: Math.max(0.15, q.w * k)});
  });
  if (L.lbl && e.lbl) { const [x, y] = T([L.lbl.x * (e.esp ? -1 : 1), L.lbl.y]); P.push({t: 'text', txt: String(e.lbl), x, y, s: L.lbl.s * k, fill: tc, f: 'dnv', rot: e.rot || 0}); }
  return P;
}
const escala = f => 100 / Math.max(f.w, f.h);
// los pictogramas van siempre en su cuadrado blanco con el dibujo negro (salvo que se lo saque a mano)
const conCaja = e => { const L = LIB[e.cod]; return L && L.tipo === 'pic' ? e.caja !== false : !!e.caja; };
function prims(dis) {
  if (!dis || !dis.fondo) return [{t: 'poly', pts: [[-50, -25], [50, -25], [50, 25], [-50, 25]], fill: COLORES.verde}];
  const K = escala(dis.fondo);
  let P = primsFondo(dis.fondo, K);
  (dis.el || []).forEach(e => { P = P.concat(primsElemento(e, dis.fondo, K)); });
  return P;
}
function nuevo(color = 'verde', w = 1.8, h = 0.9, forma = 'rect') { return {fondo: {color, forma, w, h}, el: []}; }
const medida = dis => dis && dis.fondo ? `${dis.fondo.w.toFixed(2)} x ${dis.fondo.h.toFixed(2)}` : '';
// caja de un conjunto de primitivas (para seleccionar y mover en el editor)
function cajaPrims(P) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  const pt = (x, y) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
  P.forEach(p => {
    if (p.pts) p.pts.forEach(([x, y]) => pt(x, y));
    if (p.rings) p.rings.forEach(r => r.forEach(([x, y]) => pt(x, y)));
    if (p.lines) p.lines.forEach(r => r.forEach(([x, y]) => pt(x, y)));
    if (p.t === 'circ') { pt(p.x - p.r, p.y - p.r); pt(p.x + p.r, p.y + p.r); }
    if (p.t === 'line') { const w = p.w / 2 + 0.6; [[p.x1, p.y1], [p.x2, p.y2]].forEach(([x, y]) => { pt(x - w, y - w); pt(x + w, y + w); }); }
    if (p.t === 'path') { const w = p.w; p.pts.forEach(([x, y]) => { pt(x - w, y - w); pt(x + w, y + w); }); }
    if (p.t === 'text') { const w = String(p.txt).length * p.s * 0.29, h = p.s * 0.42, a = (p.rot || 0) * Math.PI / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)); const W = w * c + h * s, H = w * s + h * c; pt(p.x - W, p.y - H); pt(p.x + W, p.y + H); }
  });
  return x0 > x1 ? null : {x0, y0, x1, y1};
}
window.INF = {conCaja, cajaPrims, prims, primsFondo, primsElemento, escala, colorTexto, colorFondo, nuevo, medida, LIB, decodificar, tf, COLORES};
})();

/* ================= Editor de señales informativas ================= */
(() => {
'use strict';
const I = window.INF, $ = s => document.querySelector(s);
const MEDIDAS = [[2.4, 2.4], [2.4, 1.2], [1.8, 0.9], [1.8, 0.45], [0.9, 0.3], [0.6, 0.9]];
const ALTURAS = [0.05, 0.075, 0.1, 0.125, 0.15, 0.2, 0.25, 0.3, 0.4];
const clon = o => JSON.parse(JSON.stringify(o));
const r3 = v => Math.round(v * 1000) / 1000;
let dis = null, sel = -1, modo = 'mover', alListo = null, deshacer = [];
const guardarPaso = () => { deshacer.push(JSON.stringify(dis)); if (deshacer.length > 60) deshacer.shift(); };

function html() {
  const d = document.createElement('dialog'); d.id = 'dInf'; d.className = 'dinf';
  d.innerHTML = `
  <div class="mh"><h3>Señal informativa</h3><button class="ghost" id="iDesh" aria-label="Deshacer">↶ Deshacer</button><button class="ghost" data-close>Cancelar</button><button class="ghost" id="iOk" style="background:var(--verde2);color:#fff;border-color:var(--verde2)">Listo</button></div>
  <div class="ibody">
    <div class="iizq">
      <div class="iFila"><span class="l">Color</span><div class="seg" id="iCol"><button data-v="verde">Verde</button><button data-v="azul">Azul</button><button data-v="blanco">Blanco</button><button data-v="amarillo">Amarillo</button><button data-v="reglamentaria">Blanco y rojo (reglamentaria)</button></div></div>
      <div class="iFila"><span class="l">Forma</span><div class="seg" id="iForma"><button data-v="rect" aria-label="Rectángulo">▭</button><button data-v="flecha-d" aria-label="Flecha a la derecha">▭▷</button><button data-v="flecha-i" aria-label="Flecha a la izquierda">◁▭</button><button data-v="recuadro" aria-label="Con recuadro para rutero">▯▭</button></div></div>
      <div class="iFila"><span class="l">Medida</span><select id="iMed">${MEDIDAS.map(([w, h]) => `<option value="${w}x${h}">${w.toFixed(2)} x ${h.toFixed(2)}</option>`).join('')}<option value="otra">Otra…</option></select>
        <span id="iOtra" style="display:none"><input type="number" id="iW" step="0.05" min="0.2" inputmode="decimal" aria-label="Ancho (m)"> x <input type="number" id="iH" step="0.05" min="0.2" inputmode="decimal" aria-label="Alto (m)"></span></div>
      <div class="iAdd">
        <button class="ghost" data-add="txt">+ Texto</button><button class="ghost" data-add="rutero">+ Rutero</button><button class="ghost" data-add="flecha">+ Flecha</button>
        <button class="ghost" data-add="pic">+ Pictograma</button><button class="ghost" data-add="circ">+ Rotonda</button><button class="ghost" data-add="circF">+ Rotonda con franjas</button><button class="ghost" data-add="ln">+ Raya divisoria</button><button class="ghost" id="iTrazo" aria-pressed="false">✎ Trazo de movimiento</button><label class="ghost" style="display:inline-flex;align-items:center;gap:6px"><input type="checkbox" id="iProl" checked> Trazo prolijo</label>
        <button class="ghost" id="iPlant">Plantillas…</button>
      </div>
      <div id="iProps"></div>
    </div>
    <div class="ider"><svg id="iSvg" xmlns="http://www.w3.org/2000/svg"></svg><p class="hint" id="iAyuda"></p></div>
  </div>
  <div id="iLista" class="iLista" style="display:none"></div>`;
  document.body.appendChild(d);
  const st = document.createElement('style');
  st.textContent = `.dinf{width:min(1200px,98vw);max-height:96vh}.dinf .ibody{display:grid;grid-template-columns:minmax(280px,360px) 1fr;gap:14px;padding:12px 14px;max-height:calc(96vh - 70px);overflow:auto}
  @media (max-width:820px){.dinf .ibody{grid-template-columns:1fr}.dinf .ider{order:-1}}
  .dinf .iFila{margin-bottom:10px}.dinf .iFila .l{display:block;font-size:13px;color:var(--mute);margin-bottom:4px}.dinf select,.dinf input[type=number],.dinf textarea{font-size:16px}
  .dinf .iAdd{display:flex;flex-wrap:wrap;gap:6px;margin:12px 0}.dinf #iSvg{width:100%;height:min(62vh,640px);background:repeating-conic-gradient(#e9ece9 0 25%,#f6f7f6 0 50%) 0 0/22px 22px;border-radius:12px;touch-action:none;user-select:none}
  .dinf #iProps{border-top:1px solid var(--line);padding-top:10px}.dinf #iProps .row{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:6px 0}.dinf textarea{width:100%;min-height:70px;font-family:DNV,Arial,sans-serif;font-size:20px}
  .iLista{position:fixed;inset:6vh 4vw;background:var(--card);border-radius:14px;box-shadow:0 10px 40px #0007;overflow:auto;padding:14px;z-index:5}.iLista .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:8px}.iLista button.it{border:1px solid var(--line);border-radius:10px;background:var(--bg);padding:6px;display:flex;flex-direction:column;align-items:center;gap:4px;font-size:12px}`;
  document.head.appendChild(st);
  return d;
}
let D = null;
const K = () => I.escala(dis.fondo);
function porDefecto() { const f = dis.fondo, m = Math.min(f.w, f.h); return {h: r3(Math.min(0.25, Math.max(0.05, m * 0.17))), tam: r3(m * 0.45)}; }

function dibujar() {
  const k = K(), f = dis.fondo, M = 8, svg = $('#iSvg');
  const W = f.w * k / 2 + M, H = f.h * k / 2 + M;
  svg.setAttribute('viewBox', `${-W} ${-H} ${2 * W} ${2 * H}`);
  let s = window.DIBUJO.svgDe(I.primsFondo(f, k));
  dis.el.forEach((e, i) => { s += `<g data-i="${i}" style="cursor:move">${window.DIBUJO.svgDe(I.primsElemento(e, f, k))}</g>`; });
  if (sel >= 0 && dis.el[sel]) {
    const b = I.cajaPrims(I.primsElemento(dis.el[sel], f, k));
    if (b) {
      const p = 1.2, x0 = b.x0 - p, y0 = b.y0 - p, x1 = b.x1 + p, y1 = b.y1 + p, cx = (x0 + x1) / 2, R = Math.max(1.6, 2 * W / 60);
      s += `<rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" fill="none" stroke="#ff2d55" stroke-width="${R * 0.25}" stroke-dasharray="${R * 0.8} ${R * 0.5}" pointer-events="none"/>`;
      s += `<line x1="${cx}" y1="${y0}" x2="${cx}" y2="${y0 - R * 3}" stroke="#ff2d55" stroke-width="${R * 0.25}"/>`;
      s += `<circle data-h="rot" cx="${cx}" cy="${y0 - R * 3}" r="${R}" fill="#fff" stroke="#ff2d55" stroke-width="${R * 0.3}" style="cursor:grab"/>`;
      s += `<rect data-h="esc" x="${x1 - R}" y="${y1 - R}" width="${2 * R}" height="${2 * R}" fill="#ff2d55" style="cursor:nwse-resize"/>`;
    }
  }
  svg.innerHTML = s;
  $('#iAyuda').textContent = modo === 'trazo' ? 'Dibujá con el dedo o el lápiz el recorrido del vehículo; al soltar queda la flecha. Tocá "Trazo de movimiento" otra vez para terminar.' : 'Tocá un elemento para elegirlo y arrastralo para moverlo. ● gira · ■ agranda o achica.';
}
function controles() {
  const f = dis.fondo;
  D.querySelectorAll('#iCol button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === f.color));
  D.querySelectorAll('#iForma button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === f.forma));
  const v = `${f.w}x${f.h}`, hay = MEDIDAS.some(([w, h]) => `${w}x${h}` === v);
  $('#iMed').value = hay ? v : 'otra'; $('#iOtra').style.display = hay ? 'none' : ''; $('#iW').value = f.w; $('#iH').value = f.h;
  $('#iTrazo').setAttribute('aria-pressed', modo === 'trazo');
}
function props() {
  const e = dis.el[sel], P = $('#iProps');
  if (!e) { P.innerHTML = '<p class="hint">Tocá un elemento de la señal para cambiarlo.</p>'; return; }
  const L = e.t === 'g' ? I.LIB[e.cod] : null;
  let h = '';
  if (e.t === 'txt') h += `<label class="l" for="pTxt">Texto (Enter = renglón nuevo)</label><textarea id="pTxt">${(e.txt || '').replace(/&/g, '&amp;').replace(/</g, '&lt;')}</textarea>
    <div class="row"><span>Altura de letra</span><select id="pH">${ALTURAS.map(a => `<option value="${a}"${Math.abs(a - e.h) < 1e-4 ? ' selected' : ''}>${a.toFixed(3)} m</option>`).join('')}${ALTURAS.some(a => Math.abs(a - e.h) < 1e-4) ? '' : `<option value="${e.h}" selected>${(+e.h).toFixed(3)} m</option>`}</select></div>`;
  if (L && L.lbl) h += `<div class="row"><label for="pLbl">Número de ruta</label><input id="pLbl" type="text" inputmode="numeric" value="${e.lbl || ''}" style="width:90px"></div>`;
  if (L && L.tipo === 'pic') h += `<div class="row"><label><input type="checkbox" id="pCaja"${I.conCaja(e) ? ' checked' : ''}> Fondo blanco (dibujo negro)</label></div>`;
  if (e.t === 'circ') h += `<div class="row"><label><input type="checkbox" id="pFranjas"${e.franjas ? ' checked' : ''}> Con franjas blancas</label><label><input type="checkbox" id="pPartida"${e.partida ? ' checked' : ''}> Partida</label></div>`;
  if (e.t === 'tr' || e.t === 'ln') h += `<div class="row"><span>Ancho</span><button class="ghost" data-p="w-">−</button><button class="ghost" data-p="w+">+</button>${e.t === 'tr' ? `<label><input type="checkbox" id="pPunta"${e.punta !== false ? ' checked' : ''}> Con punta de flecha</label>` : ''}</div>`;
  if (e.t !== 'circ' && e.t !== 'tr') h += `<div class="row"><button class="ghost" data-p="r-">⟲ 90°</button><button class="ghost" data-p="r+">⟳ 90°</button><input type="number" id="pRot" step="15" value="${e.rot || 0}" style="width:76px" aria-label="Ángulo"> °${e.t === 'g' ? `<button class="ghost" data-p="esp" aria-pressed="${!!e.esp}">⇋ Espejar</button>` : ''}</div>`;
  h += `<div class="row"><span>Tamaño</span><button class="ghost" data-p="s-">−</button><button class="ghost" data-p="s+">+</button><button class="ghost" data-p="cx">Centrar ↔</button><button class="ghost" data-p="cy">Centrar ↕</button></div>
    <div class="row"><button class="ghost" data-p="dup">Duplicar</button><button class="ghost" data-p="fr">Al frente</button><button class="ghost" data-p="at">Atrás</button><button class="danger" data-p="del">Borrar</button></div>`;
  P.innerHTML = h;
  const t = $('#pTxt'); if (t) { t.oninput = () => { e.txt = t.value; dibujar(); }; t.onfocus = guardarPaso; }
  const hh = $('#pH'); if (hh) hh.onchange = () => { guardarPaso(); e.h = +hh.value; dibujar(); };
  const lb = $('#pLbl'); if (lb) { lb.onfocus = guardarPaso; lb.oninput = () => { e.lbl = lb.value.trim(); dibujar(); }; }
  const cj = $('#pCaja'); if (cj) cj.onchange = () => { guardarPaso(); e.caja = cj.checked; dibujar(); };
  const fr = $('#pFranjas'); if (fr) fr.onchange = () => { guardarPaso(); e.franjas = fr.checked; dibujar(); };
  const pa = $('#pPartida'); if (pa) pa.onchange = () => { guardarPaso(); e.partida = pa.checked; if (e.partida && e.partidaAng == null) e.partidaAng = 90; dibujar(); };
  const pu = $('#pPunta'); if (pu) pu.onchange = () => { guardarPaso(); e.punta = pu.checked; dibujar(); };
  const ro = $('#pRot'); if (ro) ro.oninput = () => { e.rot = (+ro.value || 0) % 360; dibujar(); };
}
function escalar(e, f) {
  if (e.t === 'txt') e.h = r3(Math.max(0.02, e.h * f));
  else if (e.t === 'circ') e.r = r3(Math.max(0.02, e.r * f));
  else if (e.t === 'ln') e.len = r3(Math.max(0.05, e.len * f));
  else if (e.t === 'tr') { const c = centro(e); e.pts = e.pts.map(([x, y]) => [r3(c[0] + (x - c[0]) * f), r3(c[1] + (y - c[1]) * f)]); }
  else e.tam = r3(Math.max(0.03, e.tam * f));
}
function centro(e) { if (e.t === 'tr') { const xs = e.pts.map(p => p[0]), ys = e.pts.map(p => p[1]); return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2]; } return [e.x, e.y]; }
function mover(e, dx, dy) { if (e.t === 'tr') e.pts = e.pts.map(([x, y]) => [r3(x + dx), r3(y + dy)]); else { e.x = r3(e.x + dx); e.y = r3(e.y + dy); } }
function accion(a) {
  const e = dis.el[sel]; if (!e) return; guardarPaso();
  if (a === 'r-' || a === 'r+') e.rot = (((e.rot || 0) + (a === 'r+' ? 90 : -90)) % 360 + 360) % 360;
  if (a === 'esp') e.esp = !e.esp;
  if (a === 's-' || a === 's+') escalar(e, a === 's+' ? 1.1 : 1 / 1.1);
  if (a === 'w-' || a === 'w+') e.w = r3(Math.max(0.01, e.w * (a === 'w+' ? 1.15 : 1 / 1.15)));
  if (a === 'cx') { const c = centro(e); mover(e, -c[0], 0); }
  if (a === 'cy') { const c = centro(e); mover(e, 0, -c[1]); }
  if (a === 'dup') { const n = clon(e); mover(n, 0.05, 0.05); dis.el.push(n); sel = dis.el.length - 1; }
  if (a === 'fr') { dis.el.push(dis.el.splice(sel, 1)[0]); sel = dis.el.length - 1; }
  if (a === 'at') { dis.el.unshift(dis.el.splice(sel, 1)[0]); sel = 0; }
  if (a === 'del') { dis.el.splice(sel, 1); sel = -1; }
  dibujar(); props();
}
function agregar(tipo, cod) {
  guardarPaso();
  const d = porDefecto(), f = dis.fondo;
  if (tipo === 'txt') dis.el.push({t: 'txt', txt: 'Texto', x: 0, y: 0, h: d.h, rot: 0});
  if (tipo === 'rutero') dis.el.push({t: 'g', cod: 'RUTERO', x: 0, y: 0, tam: r3(d.h * 2.6), rot: 0, lbl: '1'});
  if (tipo === 'flecha') dis.el.push({t: 'g', cod: 'FLECHA', x: 0, y: 0, tam: r3(Math.min(f.w, f.h) * 0.6), rot: 0});
  if (tipo === 'circ') dis.el.push({t: 'circ', x: 0, y: 0, r: r3(Math.min(f.w, f.h) * 0.09), franjas: false});
  if (tipo === 'circF') dis.el.push({t: 'circ', x: 0, y: 0, r: r3(Math.min(f.w, f.h) * 0.09), franjas: true});
  if (tipo === 'ln') { const dd = Math.max(0.012, 0.0165 * f.w); dis.el.push({t: 'ln', x: 0, y: 0, len: r3(f.w - 2 * dd), w: r3(Math.max(0.008, 0.011 * f.w) * 1.6), rot: 0}); }
  if (tipo === 'g') dis.el.push({t: 'g', cod, x: 0, y: 0, tam: d.tam, rot: 0});
  sel = dis.el.length - 1; modo = 'mover'; controles(); dibujar(); props();
  if (tipo === 'txt') setTimeout(() => { const t = $('#pTxt'); if (t) { t.focus(); t.select(); } }, 50);
}
function lista(titulo, items) {
  const L = $('#iLista');
  L.innerHTML = `<div class="mh" style="position:static;padding:0 0 10px"><h3>${titulo}</h3><button class="ghost" id="iLc">Cerrar</button></div><div class="grid">${items.map((x, i) => `<button class="it" data-i="${i}">${x.svg}<span>${x.nom}</span>${x.borrar ? `<span class="danger" data-b="${i}" style="padding:2px 8px;border-radius:8px">Borrar</span>` : ''}</button>`).join('')}</div>`;
  L.style.display = '';
  return new Promise(res => {
    $('#iLc').onclick = () => { L.style.display = 'none'; res(null); };
    L.querySelector('.grid').onclick = ev => { const bb = ev.target.closest('[data-b]'); if (bb) { L.style.display = 'none'; res({borrar: +bb.dataset.b}); return; } const b = ev.target.closest('button.it'); if (!b) return; L.style.display = 'none'; res({i: +b.dataset.i}); };
  });
}
const miniatura = (d, n = 104) => window.DIBUJO.svgSen({cod: 'INF'}, '', n, false, null, {dis: d});
const NOM_PIC = {PIC01: 'Aeropuerto', PIC02: 'Termas', PIC03: 'Playa', PIC04: 'Deportes', PIC05: 'Ciudad', PIC06: 'Caza', PIC07: 'Combustible', PIC08: 'Cambio', PIC09: 'Patrimonio', PIC10: 'Casino', PIC11: 'Deportes (básquet, ciclismo)', PIC12: 'Náutica', PIC13: 'Hotel', PIC14: 'Laguna', PIC15: 'Parque / descanso', PIC16: 'Pesca', PIC17: 'Puerto', PIC18: 'Restaurante', PIC19: 'Fotografía / mirador', PIC20: 'Zoológico', PIC21: 'Ñandú (fauna)', PIC22: 'Aves', PIC23: 'Fauna marina', PIC24: 'Primeros auxilios'};
async function elegirPicto() {
  // primero los pictogramas cuadrados (con su nombre), después las partes de las señales de ejemplo
  const cods = [...Object.keys(I.LIB).filter(c => I.LIB[c].tipo === 'pic'), ...Object.keys(I.LIB).filter(c => I.LIB[c].tipo !== 'pic' && /^E\d/.test(c))];
  const r = await lista('Pictogramas (y partes de las señales de ejemplo, al final)', cods.map(c => ({nom: I.LIB[c].tipo === 'pic' ? (NOM_PIC[c] || I.LIB[c].nom) : 'De ejemplo', svg: miniatura({fondo: {color: dis.fondo.color, forma: 'rect', w: 1, h: 1}, el: [{t: 'g', cod: c, x: 0, y: 0, tam: 0.85}]}, 84)})));
  if (r && r.i != null) agregar('g', cods[r.i]);
}
async function elegirPlantilla() {
  const propias = (window.INF_PROPIAS ? window.INF_PROPIAS() : []), base = window.INF_PLANTILLAS || [];
  const todas = [{nom: 'En blanco (mismo fondo)', dis: {fondo: clon(dis.fondo), el: []}}, ...propias.map(p => ({...p, propia: true})), ...base.map(p => ({nom: p.med ? p.med : p.nom, dis: {fondo: p.fondo, el: p.el}}))];
  const r = await lista('Plantillas: elegí una para empezar (todo se puede cambiar)', todas.map(p => ({nom: p.nom, svg: miniatura(p.dis), borrar: p.propia})));
  if (!r) return;
  if (r.borrar != null) { const p = todas[r.borrar]; if (confirm(`¿Borrar la plantilla "${p.nom}"?`)) window.INF_BORRAR_PROPIA(p.nom); return; }
  guardarPaso(); dis = clon(todas[r.i].dis); sel = -1; controles(); dibujar(); props();
}

// --- tocar, arrastrar, girar, agrandar y trazar sobre el dibujo ---
let arr = null;
function punto(ev) { const svg = $('#iSvg'), p = svg.createSVGPoint(); p.x = ev.clientX; p.y = ev.clientY; const q = p.matrixTransform(svg.getScreenCTM().inverse()); return [q.x, q.y]; }
function abajo(ev) {
  const [x, y] = punto(ev), k = K();
  $('#iSvg').setPointerCapture(ev.pointerId);
  if (modo === 'trazo') { guardarPaso(); arr = {tipo: 'trazo', pts: [[x / k, y / k]]}; return; }
  const h = ev.target.closest('[data-h]'), g = ev.target.closest('[data-i]');
  if (h && sel >= 0) { guardarPaso(); const e = dis.el[sel], c = centro(e).map(v => v * k); arr = {tipo: h.dataset.h, c, d0: Math.hypot(x - c[0], y - c[1]) || 1, ang0: Math.atan2(y - c[1], x - c[0]), rot0: e.rot || 0, base: clon(e)}; return; }
  if (g) { const i = +g.dataset.i; if (i !== sel) { sel = i; dibujar(); props(); } guardarPaso(); arr = {tipo: 'mover', x, y, movio: false}; return; }
  if (sel !== -1) { sel = -1; dibujar(); props(); }
}
function mueve(ev) {
  if (!arr) return; const [x, y] = punto(ev), k = K();
  if (arr.tipo === 'trazo') { const u = arr.pts[arr.pts.length - 1]; if (Math.hypot(x / k - u[0], y / k - u[1]) > 0.006 * Math.max(dis.fondo.w, dis.fondo.h)) arr.pts.push([x / k, y / k]); const s = window.DIBUJO.svgDe([{t: 'pl', lines: [arr.pts.map(([a, b]) => [a * k, b * k])], stroke: '#ff2d55', w: 1.2}]); let tmp = $('#iTmp'); if (!tmp) { tmp = document.createElementNS('http://www.w3.org/2000/svg', 'g'); tmp.id = 'iTmp'; $('#iSvg').appendChild(tmp); } tmp.innerHTML = s; return; }
  const e = dis.el[sel]; if (!e) return;
  if (arr.tipo === 'mover') { mover(e, (x - arr.x) / k, (y - arr.y) / k); arr.x = x; arr.y = y; arr.movio = true; }
  if (arr.tipo === 'esc') { const f = Math.hypot(x - arr.c[0], y - arr.c[1]) / arr.d0; Object.assign(e, clon(arr.base)); escalar(e, Math.max(0.1, f)); }
  if (arr.tipo === 'rot') { let r = arr.rot0 + (Math.atan2(y - arr.c[1], x - arr.c[0]) - arr.ang0) * 180 / Math.PI; r = ((r % 360) + 360) % 360; const s15 = Math.round(r / 15) * 15; if (Math.abs(r - s15) < 4) r = s15; e.rot = Math.round(r * 10) / 10; }
  dibujar();
}
// suaviza el trazo a mano: saca puntos de más (Douglas-Peucker) y redondea las esquinas (Chaikin)
function suavizar(pts, tol) {
  const dp = (a, b) => { let mi = -1, md = 0; const [x1, y1] = pts[a], [x2, y2] = pts[b], L = Math.hypot(x2 - x1, y2 - y1) || 1e-9; for (let i = a + 1; i < b; i++) { const d = Math.abs((y2 - y1) * pts[i][0] - (x2 - x1) * pts[i][1] + x2 * y1 - y2 * x1) / L; if (d > md) { mi = i; md = d; } } return md > tol ? [...dp(a, mi).slice(0, -1), ...dp(mi, b)] : [pts[a], pts[b]]; };
  let q = pts.length > 2 ? dp(0, pts.length - 1) : pts;
  for (let n = 0; n < 3 && q.length > 2; n++) { const o = [q[0]]; for (let i = 0; i < q.length - 1; i++) { const [a, b] = [q[i], q[i + 1]]; o.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]); } o.push(q[q.length - 1]); q = o; }
  return q.map(([x, y]) => [r3(x), r3(y)]);
}
// ---- trazos prolijos: el trazo a mano se convierte en un dibujo limpio ----
const GR = Math.PI / 180;
// ángulo "redondeado": a múltiplos de 45° si está cerca, si no a múltiplos de 15°
function redondearAng(a) { const s45 = Math.round(a / (45 * GR)) * 45 * GR; if (Math.abs(a - s45) < 12 * GR) return s45; return Math.round(a / (15 * GR)) * 15 * GR; }
// curva suave entre dos tramos (Bezier cuadrática con el vértice como control)
function bez(p0, c, p1, n = 8) { const o = []; for (let i = 1; i < n; i++) { const t = i / n, u = 1 - t; o.push([u * u * p0[0] + 2 * u * t * c[0] + t * t * p1[0], u * u * p0[1] + 2 * u * t * c[1] + t * t * p1[1]]); } return o; }
// rotonda (como en el catálogo de pantallas de movimiento): cada movimiento llega derecho hacia la rotonda,
// se suma al anillo con una curva suave, circula en sentido antihorario (por la derecha) y sale con otra curva suave.
// Si el movimiento cruza derecho por el medio (rotonda partida), queda una línea recta que atraviesa la rotonda.
function trazoRotonda(pts, rot, w) {
  const c = [rot.x, rot.y], ang = p => Math.atan2(p[1] - c[1], p[0] - c[0]), dist = p => Math.hypot(p[0] - c[0], p[1] - c[1]);
  const a0 = redondearAng(ang(pts[0])), a1 = redondearAng(ang(pts[pts.length - 1]));
  const R = rot.r + w * 1.1, f = R * 0.85;
  const r0 = Math.max(dist(pts[0]), R + f + w * 2), r1 = Math.max(dist(pts[pts.length - 1]), R + f + w * 3);
  const P = (a, r) => [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r];
  const opuesto = Math.abs(((a1 - a0) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI) < 20 * GR;
  if (opuesto && Math.min(...pts.map(dist)) < rot.r * 0.8) { rot.partida = true; rot.partidaAng = Math.round(a0 / GR); rot.corte = r3(w * 1.6); return [P(a0, r0), P(a1, r1)].map(([x, y]) => [r3(x), r3(y)]); }
  let giro = ((a0 - a1) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI); if (giro < 5 * GR) giro = 2 * Math.PI;   // misma rama: vuelta completa (retorno)
  const da = Math.min(f / R, giro / 2 - 2 * GR), ini = a0 - da, fin = a0 - giro + da, a1r = a0 - giro;
  const o = [P(a0, r0), P(a0, R + f)];
  o.push(...bez(P(a0, R + f), P(a0, R), P(ini, R), 10));
  const n = Math.max(2, Math.ceil(Math.abs(ini - fin) / (6 * GR)));
  for (let i = 0; i <= n; i++) o.push(P(ini + (fin - ini) * i / n, R));
  o.push(...bez(P(fin, R), P(a1r, R), P(a1r, R + f), 10), P(a1r, R + f), P(a1, r1));
  return o.map(([x, y]) => [r3(x), r3(y)]);
}
// un trazo cerrado (vuelta en redondo) se toma como la rotonda misma
function esRotonda(pts) {
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const ds = pts.map(p => Math.hypot(p[0] - cx, p[1] - cy)), rm = ds.reduce((a, b) => a + b, 0) / ds.length;
  const cierra = Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < rm * 0.7;
  const redondo = ds.every(d => Math.abs(d - rm) < rm * 0.45);
  let vuelta = 0; for (let i = 1; i < pts.length; i++) { let d = Math.atan2(pts[i][1] - cy, pts[i][0] - cx) - Math.atan2(pts[i - 1][1] - cy, pts[i - 1][0] - cx); d = (d + 3 * Math.PI) % (2 * Math.PI) - Math.PI; vuelta += d; }
  return cierra && redondo && Math.abs(vuelta) > 1.6 * Math.PI ? {x: r3(cx), y: r3(cy), r: r3(rm * 0.75)} : null;
}
// trazo común: se simplifica, los tramos se enderezan a ángulos prolijos y las esquinas se redondean
function trazoProlijo(pts, w, m) {
  const dp = (a, b) => { let mi = -1, md = 0; const [x1, y1] = pts[a], [x2, y2] = pts[b], L = Math.hypot(x2 - x1, y2 - y1) || 1e-9; for (let i = a + 1; i < b; i++) { const d = Math.abs((y2 - y1) * pts[i][0] - (x2 - x1) * pts[i][1] + x2 * y1 - y2 * x1) / L; if (d > md) { mi = i; md = d; } } return md > m * 0.04 ? [...dp(a, mi).slice(0, -1), ...dp(mi, b)] : [pts[a], pts[b]]; };
  let q = dp(0, pts.length - 1);
  // enderezar: cada tramo toma un ángulo prolijo conservando su largo, encadenados desde el primer punto
  const o = [q[0]];
  for (let i = 1; i < q.length; i++) { const [x0, y0] = o[i - 1], dx = q[i][0] - q[i - 1][0], dy = q[i][1] - q[i - 1][1], L = Math.hypot(dx, dy), a = redondearAng(Math.atan2(dy, dx)); o.push([x0 + Math.cos(a) * L, y0 + Math.sin(a) * L]); }
  if (o.length < 3) return o.map(([x, y]) => [r3(x), r3(y)]);
  const r = [o[0]];
  for (let i = 1; i < o.length - 1; i++) {
    const A = o[i - 1], B = o[i], C = o[i + 1], l1 = Math.hypot(B[0] - A[0], B[1] - A[1]), l2 = Math.hypot(C[0] - B[0], C[1] - B[1]), f = Math.min(w * 2.2, l1 * 0.45, l2 * 0.45);
    const p0 = [B[0] - (B[0] - A[0]) / l1 * f, B[1] - (B[1] - A[1]) / l1 * f], p1 = [B[0] + (C[0] - B[0]) / l2 * f, B[1] + (C[1] - B[1]) / l2 * f];
    r.push(p0, ...bez(p0, B, p1), p1);
  }
  r.push(o[o.length - 1]);
  return r.map(([x, y]) => [r3(x), r3(y)]);
}
function prolijar(pts) {
  const m = Math.max(dis.fondo.w, dis.fondo.h), w = r3(m * 0.045);
  const ro = esRotonda(pts);
  if (ro) return {rotonda: ro};
  // si el trazo pasa cerca de una rotonda, se dibuja como movimiento en la rotonda
  const rots = dis.el.filter(e => e.t === 'circ');
  for (const ro of rots) { const cerca = Math.min(...pts.map(p => Math.hypot(p[0] - ro.x, p[1] - ro.y))); if (cerca < ro.r * 2.6 + w * 2) return {pts: trazoRotonda(pts, ro, w), w}; }
  return {pts: trazoProlijo(pts, w, m), w};
}
function arriba() {
  if (!arr) return;
  if (arr.tipo === 'trazo') {
    const m = Math.max(dis.fondo.w, dis.fondo.h);
    const largo = arr.pts.reduce((s, p, i) => i ? s + Math.hypot(p[0] - arr.pts[i - 1][0], p[1] - arr.pts[i - 1][1]) : 0, 0);
    if (arr.pts.length > 1 && largo > m * 0.05) {
      const pr = $('#iProl').checked ? prolijar(arr.pts) : {pts: suavizar(arr.pts, m * 0.012), w: r3(m * 0.045)};
      if (pr.rotonda) dis.el.unshift({t: 'circ', ...pr.rotonda, franjas: false});   // dibujaste un círculo: es la rotonda (va al fondo, debajo de las flechas)
      else dis.el.push({t: 'tr', pts: pr.pts, w: pr.w, punta: true});
      sel = pr.rotonda ? 0 : dis.el.length - 1; props();
    }
    else deshacer.pop();
  } else if (arr.tipo === 'mover' && !arr.movio) deshacer.pop();
  arr = null; dibujar();
}
function cambiarFondo(fn) { guardarPaso(); fn(dis.fondo); controles(); dibujar(); }
function preparar() {
  D = html();
  D.querySelector('[data-close]').onclick = () => D.close();
  $('#iOk').onclick = () => { D.close(); if (alListo) alListo(clon(dis)); };
  $('#iDesh').onclick = () => { const s = deshacer.pop(); if (s) { dis = JSON.parse(s); sel = -1; controles(); dibujar(); props(); } };
  $('#iCol').onclick = ev => { const v = ev.target.closest('button')?.dataset.v; if (v) cambiarFondo(f => { f.color = v; }); };
  $('#iForma').onclick = ev => { const v = ev.target.closest('button')?.dataset.v; if (v) cambiarFondo(f => { f.forma = v; if (v === 'recuadro' && !f.div) f.div = r3(Math.min(f.w * 0.25, f.h * 0.9)); }); };
  $('#iMed').onchange = () => { const v = $('#iMed').value; if (v === 'otra') { $('#iOtra').style.display = ''; return; } const [w, h] = v.split('x').map(Number); cambiarFondo(f => { f.w = w; f.h = h; }); };
  const otra = () => { const w = +$('#iW').value, h = +$('#iH').value; if (w >= 0.1 && h >= 0.1) cambiarFondo(f => { f.w = r3(w); f.h = r3(h); }); };
  $('#iW').onchange = otra; $('#iH').onchange = otra;
  D.querySelector('.iAdd').onclick = ev => { const a = ev.target.closest('[data-add]')?.dataset.add; if (!a) return; if (a === 'pic') elegirPicto(); else agregar(a); };
  $('#iTrazo').onclick = () => { modo = modo === 'trazo' ? 'mover' : 'trazo'; sel = -1; controles(); dibujar(); props(); };
  $('#iPlant').onclick = elegirPlantilla;
  $('#iProps').onclick = ev => { const a = ev.target.closest('[data-p]')?.dataset.p; if (a) accion(a); };
  const svg = $('#iSvg');
  svg.addEventListener('pointerdown', ev => { ev.preventDefault(); abajo(ev); });
  svg.addEventListener('pointermove', mueve);
  svg.addEventListener('pointerup', arriba); svg.addEventListener('pointercancel', arriba);
  D.addEventListener('keydown', ev => {
    if (ev.target.matches('input,textarea,select')) return;
    if ((ev.key === 'Delete' || ev.key === 'Backspace') && sel >= 0) { ev.preventDefault(); accion('del'); }
    if ((ev.ctrlKey || ev.metaKey) && ev.key === 'z') { ev.preventDefault(); $('#iDesh').click(); }
  });
}
I.abrirEditor = (d, listo) => {
  if (!D) preparar();
  dis = clon(d && d.fondo ? d : I.nuevo()); dis.el = dis.el || []; sel = -1; modo = 'mover'; deshacer = []; alListo = listo;
  controles(); dibujar(); props(); D.showModal();
};
I.abrirPlantillas = () => { if (!D) preparar(); return elegirPlantilla(); };
})();
