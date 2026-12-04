/* Dibujo de las señales. Cada señal se describe con primitivas en una caja de -50..50 (y hacia abajo):
   poly (polígono relleno), circ (círculo), line (línea gruesa), path (trazo grueso, con flecha opcional), text.
   Las mismas primitivas se usan en pantalla (SVG), en el PDF (imagen) y en el CAD (DXF). */
(function () {
const COL = {rojo: '#d0021b', blanco: '#ffffff', negro: '#111111', ama: '#f8c800', verde: '#1f9e3a', azul: '#1650b4', vio: '#6a2c91', nar: '#f07a00', gris: '#888888'};
// Colores de AutoCAD (ACI). Negro = 250 y blanco = 255 para que se vean igual sobre fondo oscuro o claro.
const ACI = {'#d0021b': 1, '#f8c800': 2, '#1f9e3a': 3, '#1650b4': 5, '#6a2c91': 6, '#ffffff': 255, '#111111': 250, '#f07a00': 30, '#888888': 8};
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const reg = (n, r = 49) => Array.from({length: n}, (_, i) => { const a = Math.PI * 2 * i / n - Math.PI / 2 + Math.PI / n; return [Math.cos(a) * r, Math.sin(a) * r]; });
function clipLine(x1, y1, x2, y2, L, T, R, B) {
  let t0 = 0, t1 = 1; const dx = x2 - x1, dy = y2 - y1;
  for (const [p, q] of [[-dx, x1 - L], [dx, R - x1], [-dy, y1 - T], [dy, B - y1]]) {
    if (p === 0) { if (q < 0) return null; } else { const r = q / p; if (p < 0) { if (r > t1) return null; if (r > t0) t0 = r; } else { if (r < t0) return null; if (r < t1) t1 = r; } }
  }
  return [x1 + t0 * dx, y1 + t0 * dy, x1 + t1 * dx, y1 + t1 * dy];
}
// curva de Bézier cuadrática muestreada
const bez = (a, b, c, n = 8) => Array.from({length: n + 1}, (_, i) => { const t = i / n, u = 1 - t; return [u * u * a[0] + 2 * u * t * b[0] + t * t * c[0], u * u * a[1] + 2 * u * t * b[1] + t * t * c[1]]; });
const mx = pts => pts.map(([x, y]) => [-x, y]);

/* Dibujos del catálogo DNV (dnv.js): sacados de los bloques del CAD.
   d = items separados por '!'; cada item: tipo (F relleno / S trazo) + índice de color + anillos separados por ' '.
   Cada anillo: deltas enteros codificados en un carácter (o '~' + 2 caracteres para saltos grandes). */
const ALF = Array.from({length: 91}, (_, i) => String.fromCharCode(35 + i)).filter(c => c !== '\\' && c !== '~').slice(0, 89).join('');
const decCache = new Map();
function decodificar(s) {
  if (decCache.has(s.cod)) return decCache.get(s.cod);
  const pal = window.DNV_COLORES || [];
  const items = s.d.split('!').map(it => {
    const t = it[0], c = pal[+it[1]] || '#000000';
    const anillos = it.slice(2).split(' ').filter(Boolean).map(r => {
      const v = []; for (let i = 0; i < r.length; i++) { if (r[i] === '~') { v.push(ALF.indexOf(r[i + 1]) * 89 + ALF.indexOf(r[i + 2]) - 3960); i += 2; } else v.push(ALF.indexOf(r[i]) - 44); }
      const pts = []; let x = 0, y = 0; for (let i = 0; i + 1 < v.length; i += 2) { x += v[i]; y += v[i + 1]; pts.push([x, y]); } return pts;
    });
    return t === 'F' ? {t: 'fp', rings: anillos, fill: c} : {t: 'pl', lines: anillos, stroke: c, w: 0.8};
  });
  decCache.set(s.cod, items); return items;
}
// fuentes para los textos que se agregan a las señales (en el CAD se usan las TrueType de Windows)
const FUENTES = {
  // letra de la norma DNV (dibujada por el usuario en CAD; archivo DNV.ttf): la de todas las señales
  dnv: {nom: 'DNV', css: 'DNV, Arial, Helvetica, sans-serif', dxf: 'DNV.ttf', dxfb: 'DNV.ttf', sinNegrita: true},
  arial: {nom: 'Arial', css: 'Arial, Helvetica, sans-serif', dxf: 'arial.ttf', dxfb: 'arialbd.ttf'},
  cond: {nom: 'Condensada', css: '"Arial Narrow", "Avenir Next Condensed", "Roboto Condensed", "Helvetica Neue", Arial, sans-serif', dxf: 'arialn.ttf', dxfb: 'arialnb.ttf'},
  times: {nom: 'Times', css: '"Times New Roman", Times, serif', dxf: 'times.ttf', dxfb: 'timesbd.ttf'}
};
// zona útil donde va el pictograma o el texto en las señales en blanco
const ZONA = {'P-00': [56, 56], 'P-00b': [56, 56], 'R-19': [58, 58], 'E-PA': [88, 40], 'R-00': [84, 44], 'P-AM': [60, 34]};
// partes variables que se dibujan encima del dibujo base: número, texto en varias líneas y pictograma chico
function extras(s, val, picS, lay) {
  const out = {textos: [], pic: null};
  if (lay && (lay.txts || lay.pic)) {
    // ubicación, tamaño, fuente y color elegidos a mano en el editor
    (lay.txts || []).forEach(t => {
      const ls = String(t.t || '').split('\n');
      ls.forEach((l, i) => { if (l.trim()) out.textos.push({txt: l, x: t.x, y: t.y + (i - (ls.length - 1) / 2) * t.s * 1.15, s: t.s, c: t.c, f: t.f, b: t.b}); });
    });
    if (picS && lay.pic) out.pic = {s: picS, k: lay.pic.k, dx: lay.pic.x, dy: lay.pic.y};
    return out;
  }
  const v = String(val || '').trim();
  // velocidad: número grande y "km/h" chico abajo, como en las láminas de la DNV
  if (s.cod === 'R-19' && !picS && v && !v.includes('\n')) {
    out.textos.push({txt: v, x: 0, y: -6, s: Math.min(54, 80 / (v.length * 0.62))});
    if (/^\d+$/.test(v)) out.textos.push({txt: 'km/h', x: 0, y: 27, s: 14});
    return out;
  }
  if (s.cod === 'R-17') { if (v) out.textos.push({txt: v, x: 0, y: -16, s: Math.min(24, 60 / Math.max(2, v.length * 0.6))}); return out; }
  if (!s.pl && !s.var) return out;
  const [zw, zh] = ZONA[s.cod] || [56, 56];
  const lineas = v ? v.split('\n').slice(0, 4) : [];
  let top = -zh / 2, alto = zh;
  if (picS && lineas.length && zw > zh * 1.5) {
    // pantalla ancha: pictograma a la izquierda y texto a la derecha
    const k = zh / 100, izq = -zw / 2, pw = zh;
    out.pic = {s: picS, k, dx: izq + pw / 2, dy: 0};
    const ancho = zw - pw - 4, cx = izq + pw + 4 + ancho / 2, largo = Math.max(...lineas.map(l => l.length));
    const sz = Math.min(24, zh / (lineas.length * 1.15), ancho / (largo * 0.6));
    lineas.forEach((l, i) => out.textos.push({txt: l, x: cx, y: (i - (lineas.length - 1) / 2) * sz * 1.15, s: sz}));
    return out;
  }
  if (picS) {
    const ph = lineas.length ? zh * 0.55 : zh, k = ph / 100;
    out.pic = {s: picS, k, dx: 0, dy: top + ph / 2};
    top += ph; alto -= ph;
  }
  if (lineas.length) {
    const largo = Math.max(...lineas.map(l => l.length));
    const sz = Math.min(s.cod === 'R-19' && !picS && lineas.length === 1 ? 40 : 24, alto / (lineas.length * 1.15), zw / (largo * 0.6));
    lineas.forEach((l, i) => out.textos.push({txt: l, x: 0, y: top + alto / 2 + (i - (lineas.length - 1) / 2) * sz * 1.15, s: sz}));
  }
  return out;
}
function transformar(P, k, dx, dy) {
  const f = ([x, y]) => [x * k + dx, y * k + dy];
  return P.map(p => {
    const q = {...p};
    if (q.pts) q.pts = q.pts.map(f);
    if (q.rings) q.rings = q.rings.map(r => r.map(f));
    if (q.lines) q.lines = q.lines.map(r => r.map(f));
    if (q.t === 'line') { [q.x1, q.y1] = f([q.x1, q.y1]); [q.x2, q.y2] = f([q.x2, q.y2]); }
    if (q.t === 'text' || q.t === 'circ') { [q.x, q.y] = f([q.x, q.y]); }
    if (q.t === 'text') q.s *= k;
    if (q.t === 'circ') q.r *= k;
    if (q.w) q.w *= k;
    return q;
  });
}

/* Pictogramas dibujados (en vez de letras o emojis) */
function picto(cod, P, C) {
  const A = (pts, w = 7, col = C.negro, arrow = true) => P.push({t: 'path', pts, stroke: col, w, arrow});
  const B = (pts, w = 7, col = C.negro) => A(pts, w, col, false);
  const flechaGiro = [[8, 24], [8, -4], [-16, -4]];
  const flechaU = [[10, 22], [10, -6], ...bez([10, -6], [10, -22], [0, -22]).slice(1), ...bez([0, -22], [-10, -22], [-10, -6]).slice(1), [-10, 12]];
  const curvaFuerte = [[6, 26], [6, -2], [-14, -20]];
  const curvaSuave = [[6, 26], ...bez([6, 10], [6, -10], [-14, -22])];
  const sinuoso = Array.from({length: 17}, (_, i) => [9 * Math.sin(i / 16 * Math.PI * 2.2), 26 - i * 3.1]);
  const curvaS = [[8, 26], [8, 8], [-8, 0], [-8, -8], [6, -18]];
  const contracurva = [[8, 26], ...bez([8, 10], [8, -2], [-4, -6]).slice(1), ...bez([-4, -6], [-14, -10], [-10, -24]).slice(1)];
  const L = {
    'R-4a': () => A(flechaGiro), 'R-4b': () => A(mx(flechaGiro)), 'R-25a': () => A(flechaGiro), 'R-25b': () => A(mx(flechaGiro)),
    'R-5': () => A(flechaU),
    'R-23': () => A([[-14, -14], [12, 12]]), 'R-24a': () => A([[-20, 0], [20, 0]]), 'R-24b': () => A([[10, -14], [-12, 12]]), 'R-24c': () => A([[-10, -14], [12, 12]]),
    'R-26': () => A([[0, 24], [0, -22]]),
    'R-8': () => { A([[-20, -8], [20, -8]], 5); A([[20, 8], [-20, 8]], 5); },
    'R-28': () => { A([[-9, 22], [-9, -20]], 5); A([[9, -22], [9, 20]], 5); },
    'P-1a': () => A(curvaFuerte), 'P-1b': () => A(mx(curvaFuerte)),
    'P-2a': () => A(curvaSuave), 'P-2b': () => A(mx(curvaSuave)),
    'P-3a': () => A(sinuoso), 'P-3b': () => A(mx(sinuoso)),
    'P-4a': () => A(curvaS), 'P-4b': () => A(mx(curvaS)),
    'P-5a': () => A(contracurva), 'P-5b': () => A(mx(contracurva)),
    'P-6': () => { B([[0, 26], [0, -26]], 8); B([[-26, 0], [26, 0]], 8); },
    'P-7a': () => { B([[0, 26], [0, -26]], 8); B([[0, 0], [-22, 0]], 6); },
    'P-7b': () => { B([[0, 26], [0, -26]], 8); B([[0, 0], [22, 0]], 6); },
    'P-8': () => { B([[0, 26], [0, -6]], 8); B([[-24, -6], [24, -6]], 8); },
    'P-9': () => { B([[0, 26], [0, 4]], 8); B([[0, 4], [-16, -22]], 7); B([[0, 4], [16, -22]], 7); },
    'P-10a': () => { B([[0, 26], [0, -26]], 8); B([[0, 6], [-16, -20]], 6); },
    'P-10b': () => { B([[0, 26], [0, -26]], 8); B([[0, 6], [16, -20]], 6); },
    'P-11a': () => { B([[0, 26], [0, -26]], 8); B([[0, -10], [-20, -10]], 6); B([[0, 10], [20, 10]], 6); },
    'P-11b': () => { B([[0, 26], [0, -26]], 8); B([[0, -10], [20, -10]], 6); B([[0, 10], [-20, 10]], 6); },
    'P-12': () => { const ring = Array.from({length: 22}, (_, i) => { const a = i / 21 * Math.PI * 1.7 + Math.PI * 0.6; return [Math.cos(a) * 15, Math.sin(a) * 15]; }); A(ring, 6); },
    'P-13a': () => { B([[4, 26], [4, -26]], 7); B(bez([-20, 26], [-20, 4], [2, -8]), 6); },
    'P-13b': () => { B([[-4, 26], [-4, -26]], 7); B(bez([20, 26], [20, 4], [-2, -8]), 6); },
    'P-15': () => { P.push({t: 'poly', pts: reg(8, 16), fill: C.rojo, stroke: C.blanco, w: 2}); },
    'P-17': () => B([[-24, 8], [-16, 0], [-8, 8], [0, 0], [8, 8], [16, 0], [24, 8]], 5),
    'P-18': () => P.push({t: 'poly', pts: [[-26, 10], ...bez([-14, 10], [0, -18], [14, 10]), [26, 10]], fill: C.negro}),
    'P-19': () => P.push({t: 'poly', pts: [[-26, -6], ...bez([-14, -6], [0, 20], [14, -6]), [26, -6], [26, 4], [-26, 4]], fill: C.negro}),
    'P-20a': () => { P.push({t: 'poly', pts: [[-24, -10], [24, 16], [-24, 16]], fill: C.negro}); P.push({t: 'text', txt: '%', x: 8, y: -12, s: 16, fill: C.negro, bold: true}); },
    'P-20b': () => { P.push({t: 'poly', pts: [[24, -10], [24, 16], [-24, 16]], fill: C.negro}); P.push({t: 'text', txt: '%', x: -8, y: -12, s: 16, fill: C.negro, bold: true}); },
    'P-21a': () => { B([[-16, 26], [-16, 8], [-6, -6], [-6, -26]], 6); B([[16, 26], [16, 8], [6, -6], [6, -26]], 6); },
    'P-21b': () => { B([[-16, 26], [-16, 8], [-6, -6], [-6, -26]], 6); B([[12, 26], [12, -26]], 6); },
    'P-21c': () => { B([[-12, 26], [-12, -26]], 6); B([[16, 26], [16, 8], [6, -6], [6, -26]], 6); },
    'P-22': () => { B([[-18, 22], [-10, 14], [-10, -14], [-18, -22]], 6); B([[18, 22], [10, 14], [10, -14], [18, -22]], 6); },
    'P-25': () => { A([[9, 22], [9, -20]], 5); A([[-9, -22], [-9, 20]], 5); },
    'P-36': () => { P.push({t: 'poly', pts: [[-10, -24], [10, -24], [0, -10]], fill: C.negro}); P.push({t: 'poly', pts: [[-10, 24], [10, 24], [0, 10]], fill: C.negro}); },
    'P-37': () => { P.push({t: 'poly', pts: [[-24, -10], [-24, 10], [-10, 0]], fill: C.negro}); P.push({t: 'poly', pts: [[24, -10], [24, 10], [10, 0]], fill: C.negro}); },
    'P-41a': () => { A([[-10, 22], [-10, -20]], 5); A([[10, -22], [10, 20]], 5); P.push({t: 'poly', pts: [[-3, -10], [3, -10], [3, 24], [-3, 24]], fill: C.negro}); },
    'P-41b': () => { A([[-10, 22], [-10, -20]], 5); A([[10, -22], [10, 20]], 5); P.push({t: 'poly', pts: [[-3, -24], [3, -24], [3, 10], [-3, 10]], fill: C.negro}); },
    'P-6b': () => {}
  };
  if (!L[cod]) return false;
  L[cod](); return true;
}

// señal a retirar (letra R): los colores pasan a gris; quedan el blanco y el negro (textos y pictogramas)
function gris(c) {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(String(c || '')); if (!m) return c;
  const [r, g, b] = [m[1], m[2], m[3]].map(h => parseInt(h, 16)), l = (0.299 * r + 0.587 * g + 0.114 * b) / 255, sat = Math.max(r, g, b) - Math.min(r, g, b);
  if (sat < 40 && (l > 0.85 || l < 0.25)) return c;   // blanco o negro: se queda
  return '#9a9a9a';
}
function agrisar(P) { return P.map(p => ({...p, fill: p.fill && p.fill !== 'none' ? gris(p.fill) : p.fill, stroke: p.stroke ? gris(p.stroke) : p.stroke})); }
const SERV = {
  'I-12': {txt: 'E', h: 0.32}, 'I-13': {plant: 'Ejemplo 38'}, 'I-14': {plant: 'Ejemplo 30'}, 'I-15': {pic: 'PIC07'}, 'I-16': {plant: 'Ejemplo 27'},
  'I-17': {txt: 'WC', h: 0.24}, 'I-18': {pic: 'PIC18'}, 'I-19': {pic: 'PIC13'}, 'I-20': {txt: 'CAMPING', h: 0.075}, 'I-21': {pic: 'PIC01'},
  'I-22': {pic: 'PIC12'}, 'I-23': {txt: 'CASAS\nRODANTES', h: 0.07}, 'I-24': {plant: 'Ejemplo 23'}, 'I-25': {pic: 'PIC04'}, 'I-26': {plant: 'Ejemplo 37'}
};
function servicioDis(cod) {
  const v = SERV[cod], fondo = {color: 'azul', forma: 'rect', w: 0.6, h: 0.9};
  const p = v.plant && (window.INF_PLANTILLAS || []).find(x => x.nom === v.plant);
  if (p) return JSON.parse(JSON.stringify({fondo: p.fondo, el: p.el}));
  if (v.pic) return {fondo, el: [{t: 'g', cod: v.pic, x: 0, y: -0.13, tam: 0.45}]};
  const ls = v.txt.split('\n'), h = v.h || 0.2;
  return {fondo, el: ls.map((t, i) => ({t: 'txt', txt: t, x: 0, y: +(-0.13 + (i - (ls.length - 1) / 2) * h * 1.5).toFixed(3), h}))};
}
function prims(s, val, mirror, picS, soloBase, lay) {
  const P = prims0(s, val, mirror, picS, soloBase, lay);
  return (lay && lay.gris) || s._gris ? agrisar(P) : P;
}
function prims0(s, val, mirror, picS, soloBase, lay) {
  if (s._prims) return s._prims.map(p => ({...p}));          // dibujo ya armado (partes de informativas en el CAD)
  if (s.cod === 'INF') return window.INF ? window.INF.prims(lay && lay.dis) : [];   // señal informativa diseñada en el editor
  // servicios (azules 0.60 x 0.90): con los pictogramas del catálogo, nunca con emojis
  if (SERV[s.cod] && window.INF && !(lay && lay.txts)) return window.INF.prims(servicioDis(s.cod));
  if (s.d) {
    let P = decodificar(s).map(p => ({...p}));
    // PARE y CEDA EL PASO siguen en Arial negrita (pedido del usuario); el resto de las señales usa la letra DNV
    if (s.cod === 'R-1') P.push({t: 'text', txt: 'PARE', x: 0, y: 0, s: 30, fill: COL.blanco, bold: true, f: 'arial'});
    if (s.cod === 'R-2') { P.push({t: 'text', txt: 'CEDA EL', x: 0, y: -22, s: 11, fill: COL.negro, bold: true, f: 'arial'}); P.push({t: 'text', txt: 'PASO', x: 0, y: -9, s: 11, fill: COL.negro, bold: true, f: 'arial'}); }
    if (!soloBase) {
      const ex = extras(s, val, picS, lay);
      if (ex.pic) P = P.concat(transformar(prims(ex.pic.s, '', !!ex.pic.s._esp), ex.pic.k, ex.pic.dx, ex.pic.dy));
      ex.textos.forEach(t => P.push({t: 'text', txt: t.txt, x: t.x, y: t.y, s: t.s, fill: t.c || COL.negro, bold: t.b !== false, f: t.f}));
    }
    if (mirror) P = P.map(p => { const q = {...p}; if (q.rings) q.rings = q.rings.map(r => r.map(([x, y]) => [-x, y])); if (q.lines) q.lines = q.lines.map(r => r.map(([x, y]) => [-x, y])); if (q.t === 'text') q.x = -q.x; return q; });
    return P;
  }
  const P = [], C = COL;
  const poly = (pts, fill, stroke, w) => P.push({t: 'poly', pts, fill, stroke, w});
  const circ = (r, fill, stroke, w) => P.push({t: 'circ', x: 0, y: 0, r, fill, stroke, w});
  const line = (x1, y1, x2, y2, stroke, w) => P.push({t: 'line', x1, y1, x2, y2, stroke, w});
  const text = (txt, x, y, sz, fill, bold = true) => { if (txt !== '' && txt != null) P.push({t: 'text', txt: String(txt), x, y, s: sz, fill, bold}); };
  const fit = (txt, w, max) => Math.min(max, w / Math.max(1, String(txt).length * 0.58));
  const rect = (x1, y1, x2, y2, fill, stroke, w) => poly([[x1, y1], [x2, y1], [x2, y2], [x1, y2]], fill, stroke, w);
  const auto = (cx, col) => { rect(cx - 12, -2, cx + 12, 12, col); poly([[cx - 8, -2], [cx - 5, -12], [cx + 5, -12], [cx + 8, -2]], col); rect(cx - 10, 12, cx - 5, 17, C.negro); rect(cx + 5, 12, cx + 10, 17, C.negro); };
  const g = val || s.gli;
  switch (s.forma) {
    case 'oct': poly(reg(8), C.rojo, C.blanco, 4); text('PARE', 0, 0, 27, C.blanco); break;
    case 'tri': poly([[-48, -42], [48, -42], [0, 44]], C.blanco, C.rojo, 9); text('CEDA EL', 0, -18, 12, C.negro); text('PASO', 0, -4, 12, C.negro); break;
    case 'circ': {
      const prohib = /^Prohibido|^Dirección prohibida/.test(s.nom);
      if (s.cod === 'R-3') { circ(46, C.rojo, C.rojo, 2); rect(-32, -8, 32, 8, C.blanco); break; }
      circ(45, C.blanco, C.rojo, 9);
      if (s.cod === 'R-19' || (val && /^\d+$/.test(val) && !prohib)) { text(val || '—', 0, -5, (val || '').length > 2 ? 30 : 38, C.negro); text('km/h', 0, 22, 11, C.negro, false); }
      else if (s.cod === 'R-7') { auto(-15, C.negro); auto(15, C.rojo); }
      else if (!picto(s.cod, P, C)) text(g, 0, 0, fit(g, 62, 32), C.negro);
      if (prohib) line(-31, -31, 31, 31, C.rojo, 9);
      break; }
    case 'rombo': poly([[0, -49], [49, 0], [0, 49], [-49, 0]], C.ama, C.negro, 4); poly([[0, -42], [42, 0], [0, 42], [-42, 0]], null, C.negro, 2); if (!picto(s.cod, P, C)) text(g, 0, 0, fit(g, 50, 32), C.negro); break;
    case 'cruz': poly([[-46, -38], [-38, -46], [46, 38], [38, 46]], C.blanco, C.rojo, 3); poly([[46, -38], [38, -46], [-46, 38], [-38, 46]], C.blanco, C.rojo, 3); break;
    case 'rect': case 'rectazul': case 'rectama': case 'rectvio': case 'rectnar': case 'rectblanco': {
      const bg = {rect: C.verde, rectazul: C.azul, rectama: C.ama, rectvio: C.vio, rectnar: C.nar, rectblanco: C.blanco}[s.forma];
      const fg = (bg === C.ama || bg === C.blanco || bg === C.nar) ? C.negro : C.blanco;
      rect(-49, -30, 49, 30, bg, fg === C.blanco ? C.blanco : C.negro, 3);
      const lines = String(g).split(/\n|\s\/\s/).slice(0, 3);
      const sz = Math.min(...lines.map(l => fit(l, 86, 22)), 22 - lines.length * 3);
      lines.forEach((l, i) => text(l, 0, (i - (lines.length - 1) / 2) * sz * 1.15, sz, fg));
      break; }
    case 'rectv': rect(-33, -49, 33, 49, C.azul, C.blanco, 3); rect(-25, -25, 25, 25, C.blanco); if (s.cod === 'I-16') { rect(-6, -18, 6, 18, C.rojo); rect(-18, -6, 18, 6, C.rojo); } else text(g, 0, 0, fit(g, 44, 30), C.negro); break;
    case 'escudo': poly([[-38, -46], [38, -46], [38, 14], [0, 48], [-38, 14]], C.azul, C.blanco, 4); text(val || 'Nº', 0, -6, val && val.length > 2 ? 24 : 34, C.blanco); break;
    case 'flecha': rect(-49, -17, 49, 17, C.negro); poly([[-38, -4], [20, -4], [20, -11], [38, 0], [20, 11], [20, 4], [-38, 4]], C.blanco); if (s.cod === 'I-10b') poly([[-38, 0], [-22, -11], [-22, 11]], C.blanco); break;
    case 'veleta': case 'chevron': case 'delin': {
      const L = -17, R = 17, T = -49, B = 49;
      rect(L, T, R, B, s.forma === 'delin' ? C.blanco : C.ama, C.negro, 2);
      if (s.forma === 'veleta') for (let c = -110; c <= 110; c += 22) { const k = clipLine(-60, -60 + c, 60, 60 + c, L, T, R, B); if (k) line(...k, C.negro, 7); }
      else if (s.forma === 'chevron') for (const y of [-26, 0, 26]) poly([[-10, y - 16], [2, y - 16], [12, y], [2, y + 16], [-10, y + 16], [0, y]], C.negro);
      else rect(-11, -40, 11, -22, C.ama);
      break; }
    case 'pk': rect(-30, -40, 30, 40, C.blanco, C.negro, 3); text('PK', 0, -16, 18, C.negro); text(val || '', 0, 14, 24, C.negro); break;
    default: rect(-49, -30, 49, 30, C.gris, C.negro, 2); text(s.cod, 0, 0, 18, C.blanco);
  }
  if (mirror) for (const p of P) {
    if (p.pts) p.pts = p.pts.map(([x, y]) => [-x, y]);
    if (p.t === 'line') { p.x1 = -p.x1; p.x2 = -p.x2; }
    if (p.t === 'text' || p.t === 'circ') p.x = -p.x;
  }
  return P;
}
// punta de flecha: acorta el trazo y devuelve el triángulo
function flecha(pts, w) {
  // retrocede por el trazo el largo de la punta, para que la flecha siga la curva
  const len = w * 2.4, hw = w * 1.5, tip = pts[pts.length - 1];
  let rest = len, i = pts.length - 1, base = pts[0];
  while (i > 0) {
    const [ax, ay] = pts[i - 1], [bx2, by2] = pts[i], d = Math.hypot(bx2 - ax, by2 - ay);
    if (d >= rest) { const t = rest / d; base = [bx2 + (ax - bx2) * t, by2 + (ay - by2) * t]; break; }
    rest -= d; i--;
  }
  const d = Math.hypot(tip[0] - base[0], tip[1] - base[1]) || 1, ux = (tip[0] - base[0]) / d, uy = (tip[1] - base[1]) / d;
  return {linea: [...pts.slice(0, Math.max(1, i)), [base[0] + ux * 0.5, base[1] + uy * 0.5]], tri: [tip, [base[0] - uy * hw, base[1] + ux * hw], [base[0] + uy * hw, base[1] - ux * hw]]};
}
const FONT = FUENTES.dnv.css;
// la letra DNV tiene un solo grosor: no se le aplica negrita
const peso = p => (p.bold && !(FUENTES[p.f || 'dnv'] || {}).sinNegrita) ? 700 : 400;
// medio lado del cuadro de dibujo: 52; si la señal va girada en ángulo no recto se agranda para que no se corte
const SPAN = rot => (((+rot || 0) % 90 + 90) % 90) ? 148 : 104;
function svgSen(s, val, size = 56, mirror = false, picS = null, lay = null, rot = 0) {
  const out = svgDe(prims(s, val, mirror, picS, false, lay));
  const S = SPAN(rot), g = +rot ? `<g transform="rotate(${+rot})">${out}</g>` : out;
  return `<svg width="${size}" height="${size}" viewBox="${-S / 2} ${-S / 2} ${S} ${S}" aria-hidden="true">${g}</svg>`;
}
// primitivas de dibujo -> elementos SVG
function svgDe(P) {
  return P.map(p => {
    const st = `fill="${p.fill || 'none'}"${p.stroke ? ` stroke="${p.stroke}" stroke-width="${p.w || 1}" stroke-linejoin="round"` : ''}`;
    if (p.t === 'poly') return `<polygon points="${p.pts.map(q => q.join(',')).join(' ')}" ${st}/>`;
    if (p.t === 'circ') return `<circle cx="${p.x}" cy="${p.y}" r="${p.r}" ${st}/>`;
    if (p.t === 'line') return `<line x1="${p.x1}" y1="${p.y1}" x2="${p.x2}" y2="${p.y2}" stroke="${p.stroke}" stroke-width="${p.w}"/>`;
    if (p.t === 'fp') return `<path d="${p.rings.map(r => 'M' + r.map(q => q.join(',')).join('L') + 'Z').join(' ')}" fill="${p.fill}" fill-rule="evenodd"/>`;
    if (p.t === 'pl') return p.lines.map(r => `<polyline points="${r.map(q => q.join(',')).join(' ')}" fill="none" stroke="${p.stroke}" stroke-width="${p.w}" stroke-linejoin="round"/>`).join('');
    if (p.t === 'path') {
      const f = p.arrow ? flecha(p.pts, p.w) : {linea: p.pts};
      return `<polyline points="${f.linea.map(q => q.join(',')).join(' ')}" fill="none" stroke="${p.stroke}" stroke-width="${p.w}" stroke-linejoin="round"/>` + (f.tri ? `<polygon points="${f.tri.map(q => q.join(',')).join(' ')}" fill="${p.stroke}"/>` : '');
    }
    return `<text${p.rot ? ` transform="rotate(${p.rot} ${p.x} ${p.y})"` : ''} x="${p.x}" y="${p.y}" font-size="${p.s}" fill="${p.fill}" font-weight="${peso(p)}" text-anchor="middle" dominant-baseline="central" font-family='${(FUENTES[p.f] || {}).css || FONT}'>${esc(p.txt)}</text>`;
  }).join('');
}
const pngCache = new Map();
const letraLista = () => { try { return !document.fonts || document.fonts.check('20px DNV'); } catch (e) { return true; } };
function pngSen(s, val, mirror, picS, lay, rot = 0) {
  const k = s.cod + '|' + (val || '') + '|' + (mirror ? 1 : 0) + '|' + (picS ? picS.cod + (picS._esp ? '~' : '') : '') + '|' + (lay ? JSON.stringify(lay) : '') + '|' + (+rot || 0);
  if (pngCache.has(k)) return pngCache.get(k);
  const N = 480, cv = document.createElement('canvas'); cv.width = cv.height = N;
  const c = cv.getContext('2d'); c.translate(N / 2, N / 2); c.scale(N / SPAN(rot), N / SPAN(rot)); if (+rot) c.rotate(+rot * Math.PI / 180); c.lineJoin = 'round';
  const trazo = (pts, col, w) => { c.beginPath(); pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.strokeStyle = col; c.lineWidth = w; c.stroke(); };
  const relleno = (pts, col) => { c.beginPath(); pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); c.fillStyle = col; c.fill(); };
  for (const p of prims(s, val, mirror, picS, false, lay)) {
    if (p.t === 'fp') { c.beginPath(); p.rings.forEach(r => r.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y))); c.fillStyle = p.fill; c.fill('evenodd'); continue; }
    if (p.t === 'pl') { p.lines.forEach(r => trazo(r, p.stroke, p.w)); continue; }
    if (p.t === 'line') { trazo([[p.x1, p.y1], [p.x2, p.y2]], p.stroke, p.w); continue; }
    if (p.t === 'path') { const f = p.arrow ? flecha(p.pts, p.w) : {linea: p.pts}; trazo(f.linea, p.stroke, p.w); if (f.tri) relleno(f.tri, p.stroke); continue; }
    if (p.t === 'text') { c.fillStyle = p.fill; c.font = `${peso(p)} ${p.s}px ${(FUENTES[p.f] || {}).css || FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; if (p.rot) { c.save(); c.translate(p.x, p.y); c.rotate(p.rot * Math.PI / 180); c.fillText(p.txt, 0, 0); c.restore(); } else c.fillText(p.txt, p.x, p.y); continue; }
    c.beginPath();
    if (p.t === 'poly') { p.pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); }
    else c.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    if (p.fill) { c.fillStyle = p.fill; c.fill(); }
    if (p.stroke) { c.strokeStyle = p.stroke; c.lineWidth = p.w || 1; c.stroke(); }
  }
  // si la letra DNV todavía no cargó, el dibujo salió con otra letra: no se guarda, así se vuelve a dibujar bien
  const d = cv.toDataURL('image/png'); if (letraLista()) pngCache.set(k, d); return d;
}
// caja visible de la señal (en unidades del dibujo, -52..52), para que la planilla la ajuste a su casillero
const cajaCache = new Map();
function caja(s, val, mirror, picS, lay, rot = 0) {
  const k = s.cod + '|' + (val || '') + '|' + (mirror ? 1 : 0) + '|' + (picS ? picS.cod + (picS._esp ? '~' : '') : '') + '|' + (lay ? JSON.stringify(lay) : '') + '|' + (+rot || 0);
  const a = (+rot || 0) * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
  if (cajaCache.has(k)) return cajaCache.get(k);
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  const pt1 = (x, y) => { const X = x * ca - y * sa, Y = x * sa + y * ca; x0 = Math.min(x0, X); y0 = Math.min(y0, Y); x1 = Math.max(x1, X); y1 = Math.max(y1, Y); };
  const pt = (x, y, m = 0) => { if (!m) return pt1(x, y); pt1(x - m, y - m); pt1(x + m, y - m); pt1(x - m, y + m); pt1(x + m, y + m); };
  for (const p of prims(s, val, mirror, picS, false, lay)) {
    const m = p.stroke ? (p.w || 1) / 2 : 0;
    if (p.pts) p.pts.forEach(([x, y]) => pt(x, y, m));
    if (p.rings) p.rings.forEach(r => r.forEach(([x, y]) => pt(x, y)));
    if (p.lines) p.lines.forEach(r => r.forEach(([x, y]) => pt(x, y, (p.w || 1) / 2)));
    if (p.t === 'line') { pt(p.x1, p.y1, m); pt(p.x2, p.y2, m); }
    if (p.t === 'circ') { const X = p.x * ca - p.y * sa, Y = p.x * sa + p.y * ca, r = p.r + m; x0 = Math.min(x0, X - r); y0 = Math.min(y0, Y - r); x1 = Math.max(x1, X + r); y1 = Math.max(y1, Y + r); }
    if (p.t === 'text') { const w = String(p.txt).length * p.s * 0.31; pt(p.x - w, p.y - p.s * 0.5); pt(p.x + w, p.y + p.s * 0.5); pt(p.x - w, p.y + p.s * 0.5); pt(p.x + w, p.y - p.s * 0.5); }
  }
  if (x0 > x1) { x0 = y0 = -50; x1 = y1 = 50; }
  const H = SPAN(rot) / 2; x0 = Math.max(x0, -H); y0 = Math.max(y0, -H); x1 = Math.min(x1, H); y1 = Math.min(y1, H);
  const r = {x0, y0, x1, y1, w: x1 - x0, h: y1 - y0}; cajaCache.set(k, r); return r;
}
window.DIBUJO = {letraLista, servicioDis, SERV, gris, agrisar, COL, ACI, prims, flecha, svgSen, pngSen, extras, FUENTES, caja, SPAN, svgDe};
})();
