/* Exportación a CAD (DXF R12, en mm). Cada lámina A4 se dibuja corrida 230 mm a la derecha de la anterior.
   Cada señal es un bloque con el nombre de su código, dibujado con rellenos (SOLID) y trazos con ancho (POLYLINE). */
(function () {
const ascii = s => String(s).replace(/[^\x20-\x7e\xa0-\xff]/g, '').trim();
const f3 = v => +(+v).toFixed(3);
// color hex -> color de AutoCAD (ACI)
const ACIX = {'#000000': 250, '#111111': 250, '#ffffff': 255, '#ffff00': 2, '#f8c800': 2, '#00ff00': 3, '#1f9e3a': 3, '#ff0000': 1, '#d0021b': 1, '#7fff00': 70, '#dfff7f': 61, '#3fff00': 80, '#1650b4': 5, '#6a2c91': 6, '#f07a00': 30, '#888888': 8};
// para los demás colores, el ACI más parecido (tabla de los 255 colores de AutoCAD)
const ACI_RGB = 'ff0000ffff0000ff0000ffff0000ffff00ffffffff808080c0c0c0ff0000ff7f7fa50000a552527f00007f3f3f4c00004c2626260000261313ff3f00ff9f7fa52900a567527f1f007f4f3f4c13004c2f26260900261713ff7f00ffbf7fa55200a57c527f3f007f5f3f4c26004c3926261300261c13ffbf00ffdf7fa57c00a591527f5f007f6f3f4c39004c4226261c00262113ffff00ffff7fa5a500a5a5527f7f007f7f3f4c4c004c4c26262600262613bfff00dfff7f7ca50091a5525f7f006f7f3f394c00424c261c26002126137fff00bfff7f52a5007ca5523f7f005f7f3f264c00394c261326001c26133fff009fff7f29a50067a5521f7f004f7f3f134c002f4c2609260017261300ff007fff7f00a50052a552007f003f7f3f004c00264c2600260013261300ff3f7fff9f00a52952a567007f1f3f7f4f004c13264c2f00260913581700ff7f7fffbf00a55252a57c007f3f3f7f5f004c26264c3900261313581c00ffbf7fffdf00a57c52a591007f5f3f7f6f004c39264c4200261c13585800ffff7fffff00a5a552a5a5007f7f3f7f7f004c4c264c4c00262613585800bfff7fdfff007ca55291a5005f7f3f6f7f00394c26427e001c26135858007fff7fbfff0052a5527ca5003f7f3f5f7f00264c26397e001326131c58003fff7f9fff0029a55267a5001f7f3f4f7f00134c262f7e0009261317580000ff7f7fff0000a55252a500007f3f3f7f00004c26267e0000261313583f00ff9f7fff2900a56752a51f007f4f3f7f13004c2f267e0900261713587f00ffbf7fff5200a57c52a53f007f5f3f7f26004c39267e1300261c1358bf00ffdf7fff7c00a59152a55f007f6f3f7f39004c42264c1c0026581358ff00ffff7fffa500a5a552a57f007f7f3f7f4c004c4c264c260026581358ff00bfff7fdfa5007ca552917f005f7f3f6f4c00394c264226001c581358ff007fff7fbfa50052a5527c7f003f7f3f5f4c00264c263926001358131cff003fff7f9fa50029a552677f001f7f3f4f4c00134c262f260009581317000000656565666666999999ccccccffffff';
window.ACI_RGB = ACI_RGB;
const aciCerca = new Map();
function aciMasParecido(h) {
  if (aciCerca.has(h)) return aciCerca.get(h);
  const m = /^#?([0-9a-f]{6})$/i.exec(h); if (!m) return 250;
  const r = parseInt(m[1].slice(0, 2), 16), g = parseInt(m[1].slice(2, 4), 16), b = parseInt(m[1].slice(4, 6), 16);
  let mejor = 250, md = 1e9;
  for (let i = 0; i < 255; i++) { const R = parseInt(ACI_RGB.substr(i * 6, 2), 16), G = parseInt(ACI_RGB.substr(i * 6 + 2, 2), 16), B = parseInt(ACI_RGB.substr(i * 6 + 4, 2), 16); const d = (R - r) ** 2 + (G - g) ** 2 + (B - b) ** 2; if (d < md) { md = d; mejor = i + 1; } }
  if (mejor === 7) mejor = 255;   // el 7 en AutoCAD cambia con el fondo: para blanco se usa el 255
  aciCerca.set(h, mejor); return mejor;
}
const aci = h => { h = String(h || '').toLowerCase(); return ACIX[h] || (h ? aciMasParecido(h) : 250); };
let earcut = null;
async function cargarEarcut() {
  if (earcut) return earcut;
  try { const m = await import('./earcut.js'); earcut = m.default || m.earcut || m; } catch (e) { earcut = null; }
  return earcut;
}
const dentroPol = ([x, y], r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
const areaPol = r => Math.abs(r.reduce((a, p, i) => { const q = r[(i + 1) % r.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0) / 2);
// relleno par-impar con agujeros -> triángulos
function triangularAnillos(rings) {
  const R = rings.filter(r => r.length > 2);
  const prof = R.map((r, i) => R.filter((o, j) => j !== i && dentroPol(r[0], o)).length);
  const tris = [];
  R.forEach((r, i) => {
    if (prof[i] % 2) return;
    const huecos = R.filter((h, j) => prof[j] === prof[i] + 1 && dentroPol(h[0], r) && !R.some((o, k) => k !== i && prof[k] === prof[i] && areaPol(o) < areaPol(r) && dentroPol(h[0], o)));
    if (earcut) {
      const flat = [], idx = [];
      r.forEach(p => flat.push(p[0], p[1]));
      huecos.forEach(h => { idx.push(flat.length / 2); h.forEach(p => flat.push(p[0], p[1])); });
      const t = earcut(flat, idx.length ? idx : undefined);
      for (let k = 0; k < t.length; k += 3) tris.push([t[k], t[k + 1], t[k + 2]].map(n => [flat[n * 2], flat[n * 2 + 1]]));
    } else triangular(r).forEach(t => tris.push(t));
  });
  return tris;
}

// triangula un polígono simple (recorte de orejas)
function triangular(pts) {
  const P = pts.map(p => [p[0], p[1]]);
  let area = 0; P.forEach((p, i) => { const q = P[(i + 1) % P.length]; area += p[0] * q[1] - q[0] * p[1]; });
  const idx = P.map((_, i) => i); if (area < 0) idx.reverse();
  const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const dentro = (p, a, b, c) => cross(a, b, p) >= 0 && cross(b, c, p) >= 0 && cross(c, a, p) >= 0;
  const out = []; let guard = 0;
  while (idx.length > 3 && guard++ < 500) {
    let ok = false;
    for (let i = 0; i < idx.length; i++) {
      const a = P[idx[(i + idx.length - 1) % idx.length]], b = P[idx[i]], c = P[idx[(i + 1) % idx.length]];
      if (cross(a, b, c) <= 0) continue;
      if (idx.some(j => { const p = P[j]; return p !== a && p !== b && p !== c && dentro(p, a, b, c); })) continue;
      out.push([a, b, c]); idx.splice(i, 1); ok = true; break;
    }
    if (!ok) break;
  }
  if (idx.length === 3) out.push(idx.map(i => P[i]));
  return out;
}

// lat/lon (WGS84 ≈ SIRGAS-ROU98) -> UTM zona 21 Sur, en metros (Este, Norte)
function utm(lat, lon) {
  const a = 6378137, f = 1 / 298.257222101, k0 = 0.9996, e2 = f * (2 - f), ep2 = e2 / (1 - e2), l0 = -57 * Math.PI / 180;
  const fi = lat * Math.PI / 180, la = lon * Math.PI / 180, s = Math.sin(fi), c = Math.cos(fi), tn = Math.tan(fi);
  const N = a / Math.sqrt(1 - e2 * s * s), T = tn * tn, C = ep2 * c * c, A = c * (la - l0);
  const M = a * ((1 - e2 / 4 - 3 * e2 * e2 / 64 - 5 * e2 ** 3 / 256) * fi - (3 * e2 / 8 + 3 * e2 * e2 / 32 + 45 * e2 ** 3 / 1024) * Math.sin(2 * fi) + (15 * e2 * e2 / 256 + 45 * e2 ** 3 / 1024) * Math.sin(4 * fi) - (35 * e2 ** 3 / 3072) * Math.sin(6 * fi));
  const E = 500000 + k0 * N * (A + (1 - T + C) * A ** 3 / 6 + (5 - 18 * T + T * T + 72 * C - 58 * ep2) * A ** 5 / 120);
  const Nn = 10000000 + k0 * (M + N * tn * (A * A / 2 + (5 - T + 9 * C + 4 * C * C) * A ** 4 / 24 + (61 - 58 * T + T * T + 600 * C - 330 * ep2) * A ** 6 / 720));
  return [E, Nn];
}
window.UTM21S = utm;
window.exportarDXF = async function (geo = null) {
  const {proy, paginar, layoutCelda, cajaRotulo, G, HEADS, nomArch, entregar} = window.APP;
  const {prims, flecha, extras, FUENTES} = window.DIBUJO;
  const estilo = (f, b) => { const k = (f && FUENTES[f]) ? f : 'dnv'; return k.toUpperCase() + (b === false || FUENTES[k].sinNegrita ? '' : 'B'); };
  await cargarEarcut();
  const p = proy(), pages = paginar(p), used = new Map();
  const E = [];
  const ent = (type, layer, kv, color) => { E.push('0', type, '8', layer); if (color) E.push('62', color); kv.forEach(([c, v]) => E.push(c, typeof v === 'number' ? f3(v) : v)); };
  let OX = 0;
  const Y = y => G.H - y; // DXF: y hacia arriba
  let ext = [0, 0, pages.length * 230, G.H];
  const L = (x1, y1, x2, y2, layer = 'GRILLA') => ent('LINE', layer, [['10', OX + x1], ['20', Y(y1)], ['30', 0], ['11', OX + x2], ['21', Y(y2)], ['31', 0]]);
  const TX = (x, y, h, txt, al = 'l', layer = 'TEXTO', color, style, rot = 0) => {
    txt = ascii(txt); if (!txt) return;
    // texto girado: centrado en el punto (alineación "Middle") y con el mismo giro que la señal
    if (rot) { ent('TEXT', layer, [['10', OX + x], ['20', Y(y)], ['30', 0], ['40', h], ['1', txt], ['50', f3(-rot)], ...(style ? [['7', style]] : []), ['72', 4], ['11', OX + x], ['21', Y(y)], ['31', 0]], color); return; }
    const a = {l: 0, c: 1, r: 2}[al];
    ent('TEXT', layer, [['10', OX + x], ['20', Y(y) - h / 2], ['30', 0], ['40', h], ['1', txt], ...(style ? [['7', style]] : []), ...(a ? [['72', a], ['11', OX + x], ['21', Y(y) - h / 2], ['31', 0]] : [])], color);
  };
  const bname = cod => cod.toUpperCase().replace(/[^A-Z0-9_\-]/g, '_');
  // señal informativa diseñada: va por partes sueltas para poder retocarla en el CAD
  // (fondo, cada pictograma / flecha / rutero como bloque, textos y números de ruta como texto con la letra DNV)
  const hash = s => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36).toUpperCase(); };
  const informativa = (c, sc, rot, P) => {
    const dis = c.it.lay && c.it.lay.dis; if (!dis || !dis.fondo) return;
    const INF = window.INF, R = c.it.est === 'R', f = dis.fondo, K = INF.escala(f), tc = INF.colorTexto(f), G = P2 => R ? window.DIBUJO.agrisar(P2) : P2;
    const fb = 'INF_FONDO_' + hash(JSON.stringify(f)) + (R ? '_R' : '');
    if (!used.has(fb)) used.set(fb, {cod: fb, _prims: G(INF.primsFondo(f, K))});
    const [fx, fy] = P(0, 0);
    ent('INSERT', 'INF_FONDO', [['2', fb], ['10', OX + fx], ['20', Y(fy)], ['30', 0], ['41', sc], ['42', sc], ['43', sc], ['50', f3(-rot)]]);
    dis.el.forEach(e => {
      const er = rot + (e.rot || 0);
      if (e.t === 'txt') {
        const ls = String(e.txt || '').split('\n'), paso = e.h * K * 1.667, aa = (e.rot || 0) * Math.PI / 180;
        ls.forEach((l, i) => { if (!l.trim()) return; const dy = (i - (ls.length - 1) / 2) * paso; const [tx, ty] = P(e.x * K - dy * Math.sin(aa), e.y * K + dy * Math.cos(aa)); TX(tx, ty, e.h * K * sc, l, 'c', 'INF_TEXTO', aci(e.c || tc), 'DNV', er || 0.0001); });
        return;
      }
      if (e.t === 'tr' || e.t === 'circ' || e.t === 'ln' || e.t === 'vec') {
        const nb = 'INF_' + ({tr: 'TRAZO_', circ: 'ROTONDA_', ln: 'RAYA_', vec: 'DIBUJO_'}[e.t]) + hash(JSON.stringify([e, tc, K])) + (R ? '_R' : '');
        if (!used.has(nb)) used.set(nb, {cod: nb, _prims: G(INF.primsElemento(e, f, K))});
        ent('INSERT', 'INF_ELEMENTOS', [['2', nb], ['10', OX + fx], ['20', Y(fy)], ['30', 0], ['41', sc], ['42', sc], ['43', sc], ['50', f3(-rot)]]);
        return;
      }
      const L = INF.LIB[e.cod]; if (!L) return;
      // bloque del elemento en sus unidades de catálogo (lado mayor 100), con los colores que le tocan sobre este fondo
      const base = {...e, x: 0, y: 0, tam: 100, rot: 0, esp: false, lbl: ''};
      const nb = bname('INF_' + e.cod + (L.auto ? (tc === '#000000' ? '_N' : '_B') + (INF.conCaja(e) ? 'C' : '') : '') + (R ? '_R' : ''));
      if (!used.has(nb)) used.set(nb, {cod: nb, _prims: G(INF.primsElemento(base, f, 1))});
      const k = sc * (e.tam || 0.3) * K / 100, [ex, ey] = P(e.x * K, e.y * K);
      ent('INSERT', 'INF_ELEMENTOS', [['2', nb], ['10', OX + ex], ['20', Y(ey)], ['30', 0], ['41', (e.esp ? -1 : 1) * k], ['42', k], ['43', k], ['50', f3(-er)]]);
      if (L.lbl && e.lbl) {
        const T = INF.tf(e, K), [lx, ly] = T([L.lbl.x * (e.esp ? -1 : 1), L.lbl.y]), [tx, ty] = P(lx, ly);
        TX(tx, ty, L.lbl.s * 0.7 * (e.tam || 0.3) * K / 100 * sc, String(e.lbl), 'c', 'INF_TEXTO', aci(tc), 'DNV', er || 0.0001);
      }
    });
  };
  // dibuja una señal (bloque + textos encima) con su centro en (c.cx, c.cy)
  const dibujar = (c, mid) => {
      // el valor (45, número de ruta, destinos) va dentro del bloque como texto aparte, así el bloque sirve para todas
      const conValor = !c.s.d && !!(c.it.val && !['PK', 'VEL', 'CHEV', 'E-DEL'].includes(c.s.cod));
      // la señal se dibuja con su centro en (cx, cy), escala sc, espejada y girada como en la planilla
      const sc = c.k, cx = c.cx, cy = c.cy, rot = c.rot || 0, a = rot * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
      const P = (dx, dy) => [cx + (dx * ca - dy * sa) * sc, cy + (dx * sa + dy * ca) * sc];   // punto del dibujo -> lámina
      const sx = c.m ? -1 : 1;
      if (c.s.cod === 'INF') { informativa(c, sc, rot, P); if (c.it.est && !geo) TX(c.vx + c.vw + 0.4, c.vy + 1.2, 2.6, c.it.est, 'l', 'LETRAS', 1); return; }
      const R = c.it.est === 'R', bn = bname(c.s.cod) + (R ? '_RETIRAR' : ''); if (!used.has(bn)) used.set(bn, R ? {...c.s, _gris: true} : c.s);
      ent('INSERT', 'SENALES', [['2', bn], ['10', OX + cx], ['20', Y(cy)], ['30', 0], ['41', sx * sc], ['42', sc], ['43', sc], ['50', f3(-rot)]]);
      if (c.s.d) {
        // señales del catálogo DNV: número, texto y pictograma van encima del bloque
        const ex = extras(c.s, c.it.val, c.pic, c.it.lay);
        if (ex.pic) {
          const pb = bname(ex.pic.s.cod) + (R ? '_RETIRAR' : ''); if (!used.has(pb)) used.set(pb, {...ex.pic.s, _esp: false, _gris: R});
          const psx = ex.pic.s._esp ? -sx : sx;
          const k = sc * ex.pic.k, [px, py] = P(sx * ex.pic.dx, ex.pic.dy);
          ent('INSERT', 'SENALES', [['2', pb], ['10', OX + px], ['20', Y(py)], ['30', 0], ['41', psx * k], ['42', k], ['43', k], ['50', f3(-rot)]]);
        }
        ex.textos.forEach(t => { const [tx, ty] = P(sx * t.x, t.y); TX(tx, ty, t.s * 0.72 * sc, t.txt, 'c', 'VALOR', aci(R ? window.DIBUJO.gris(t.c || '#111111') : (t.c || '#111111')), estilo(t.f, t.b), rot); });
      }
      if (conValor) {
        const v = c.it.val.split('\n')[0], S = 104 * sc;
        const circ = c.s.forma === 'circ', [tx, ty] = P(0, circ ? -104 * 0.05 : 0);
        TX(tx, ty, Math.min(S * (circ ? 0.32 : 0.2), S * 1.3 / Math.max(2, ascii(v).length)), v, 'c', 'VALOR', c.s.forma.startsWith('rect') && c.s.forma !== 'rectama' && c.s.forma !== 'rectblanco' ? 255 : 250, undefined, rot);
      }
      if (c.it.est && !geo) TX(c.vx + c.vw + 0.4, c.vy + 1.2, 2.6, c.it.est, 'l', 'LETRAS', 1);
      if (c.cap) { const ls = c.it.ley.split('\n').slice(0, 3); ls.forEach((l, k2) => TX(c.cap.x, mid + (k2 - (ls.length - 1) / 2) * c.cap.h * 1.25, c.cap.h, l, c.cap.al)); }

  };
  // ---- CAD georreferenciado: cada señal con GPS en su coordenada UTM (metros), con su rótulo ----
  if (geo) {
    const S = geo.tam || 5, items = window.APP.todasSenales(p).filter(i => i.lat != null && i.lat !== '' && !isNaN(+i.lat) && !isNaN(+i.lon));
    if (!items.length) { window.APP.toast && window.APP.toast('Ninguna señal tiene ubicación'); return; }
    let x0 = 1e12, y0 = 1e12, x1 = -1e12, y1 = -1e12;
    items.forEach(it => {
      const [e, n] = utm(+it.lat, +it.lon);
      x0 = Math.min(x0, e); y0 = Math.min(y0, n); x1 = Math.max(x1, e); y1 = Math.max(y1, n);
      const c = window.APP.celdaSuelta(it, S), dy = G.H - n;
      c.cx += e; c.vx += e; c.cy += dy; c.vy += dy;
      dibujar(c, 0);
      ent('POINT', 'UBICACION', [['10', e], ['20', n], ['30', 0]]);
      TX(c.vx + c.vw + S * 0.15, c.vy + c.vh / 2, S * 0.2, window.APP.rotuloMapa(it), 'l', 'ETIQUETAS');
    });
    // trazado de la ruta tomado de OpenStreetMap (si hay internet y el proyecto tiene número de ruta)
    if (geo.osm) geo.osm.forEach(linea => {
      E.push('0', 'POLYLINE', '8', 'RUTA_OSM', '66', '1', '10', '0', '20', '0', '30', '0', '70', '0');
      linea.forEach(([la, lo]) => { const [e, n] = utm(la, lo); E.push('0', 'VERTEX', '8', 'RUTA_OSM', '10', f3(e), '20', f3(n), '30', '0'); });
      E.push('0', 'SEQEND', '8', 'RUTA_OSM');
    });
    ext = [x0 - 50, y0 - 50, x1 + 50, y1 + 50];
  }
  let lam = +p.lam || 1;
  function rotulo() {
    const rb = cajaRotulo(p, lam++);
    rb.lines.forEach(l => L(...l, 'ROTULO'));
    rb.txt.forEach(t => TX(t.x, t.y, t.s, t.txt, t.al, 'ROTULO', t.color ? 5 : undefined));
    if (window.ESCUDO) { const k = rb.escudo.h; ent('INSERT', 'ROTULO', [['2', 'ESCUDO_MTOP'], ['10', OX + rb.escudo.x], ['20', Y(rb.escudo.y)], ['30', 0], ['41', k], ['42', k], ['43', k]]); }
  }
  // lámina en planta: líneas con su grosor y color, rellenos, textos, señales como bloques
  function lamina(Lm) {
    for (const e of Lm.el) {
      if (e.t === 'sen') {
        const c = window.APP.celdaSuelta(window.LAM.itDe(e), e.tam || 12); c.cx += e.x; c.cy += e.y; c.vx += e.x; c.vy += e.y;
        dibujar(c, e.y); if (e.est) TX(c.vx + c.vw + 0.5, c.vy + 1.2, 2.2, e.est, 'l', 'LETRAS', 5);
        if (e.ley) String(e.ley).split('\n').forEach((l, i, ls) => TX(c.vx - 1, e.y + (i - (ls.length - 1) / 2) * 3, 1.9, l, 'r', 'LAM_TEXTO'));
        continue;
      }
      for (const q of window.LAM.prims(e)) {
        if (q.k === 'line') { E.push('0', 'POLYLINE', '8', 'LAM_DIBUJO', '62', String(aci(q.c)), '66', '1', '10', '0', '20', '0', '30', '0', '70', '0', '40', String(f3(q.w > 0.25 ? q.w : 0)), '41', String(f3(q.w > 0.25 ? q.w : 0))); q.pts.forEach(([x, y]) => E.push('0', 'VERTEX', '8', 'LAM_DIBUJO', '10', String(f3(OX + x)), '20', String(f3(Y(y))), '30', '0')); E.push('0', 'SEQEND', '8', 'LAM_DIBUJO'); }
        else if (q.k === 'poly') triangularAnillos(q.rings).forEach(t => ent('SOLID', 'LAM_RELLENO', [['10', OX + t[0][0]], ['20', Y(t[0][1])], ['30', 0], ['11', OX + t[1][0]], ['21', Y(t[1][1])], ['31', 0], ['12', OX + t[2][0]], ['22', Y(t[2][1])], ['32', 0], ['13', OX + t[2][0]], ['23', Y(t[2][1])], ['33', 0]], aci(q.c)));
        else if (q.k === 'circ') ent('CIRCLE', 'LAM_DIBUJO', [['10', OX + q.x], ['20', Y(q.y)], ['30', 0], ['40', q.r]], aci(q.c));
        else if (q.k === 'text') String(q.txt).split('\n').forEach((l, i, ls) => { const pso = q.h * 1.62, va = q.va || 'b', d0 = va === 't' ? q.h / 2 : va === 'm' ? -(ls.length - 1) * pso / 2 : -(ls.length - 1) * pso - q.h / 2; TX(q.x, q.y + d0 + i * pso, q.h, l, q.al || 'l', 'LAM_TEXTO', aci(q.c || '#000000'), undefined, q.rot || 0); });
      }
    }
  }
  if (!geo) pages.forEach((rows, pi) => {
    OX = pi * 230;
    [[0, 0, G.W, 0], [G.W, 0, G.W, G.H], [G.W, G.H, 0, G.H], [0, G.H, 0, 0]].forEach(([a, b, c, d]) => ent('LINE', 'MARCO', [['10', OX + a], ['20', b], ['30', 0], ['11', OX + c], ['21', d], ['31', 0]]));
    if (rows.lam) { lamina(rows.lam); rotulo(); return; }   // lámina en planta
    const bottom = G.top + G.hHead + G.rows * G.hRow;
    L(G.x0, G.top, G.x1, G.top); L(G.x0, bottom, G.x1, bottom);
    G.cols.forEach(x => L(x, G.top, x, bottom));
    for (let i = 0; i < G.rows; i++) L(G.x0, G.top + G.hHead + i * G.hRow, G.x1, G.top + G.hHead + i * G.hRow);
    HEADS.forEach((h, i) => TX((G.cols[i] + G.cols[i + 1]) / 2, G.top + G.hHead / 2, 4.2, h, 'c'));
    rows.forEach((r, ri) => {
      const y = G.top + G.hHead + ri * G.hRow, mid = y + G.hRow / 2;
      if (r.pk) { TX(G.x0 + 6, mid + 1, 3.6, 'PK ' + r.pk.val, 'l', 'KM', 5); if (r.pk.est) TX(G.x0 + 20, mid - 2.5, 3, r.pk.est, 'l', 'LETRAS', 1); if (r.pk.obs) TX(G.cols[5] + 2, mid, 2.8, r.pk.obs, 'l', 'OBS'); return; }
      TX(G.x0 + 4, mid, 3.4, r.prog, 'l', 'KM');
      [['LI', 1], ['I', 2], ['D', 3], ['LD', 4]].forEach(([k, col]) => layoutCelda(r[k], col, y).forEach(c => dibujar(c, mid)));
      if (r.obs.length) r.obs.join(' · ').match(/.{1,21}(\s|$)|.{1,21}/g).slice(0, 4).forEach((l, k, a) => TX(G.cols[5] + 1.5, mid + (k - (a.length - 1) / 2) * 3.4, 2.9, l.trim(), 'l', 'OBS'));
    });
    rotulo();
  });

  // bloques: un bloque por código de señal, dibujado completo y con colores
  const BL = [];
  const b = (...a) => BL.push(...a.map(v => typeof v === 'number' ? String(f3(v)) : String(v)));
  const solid = (tri, col) => b('0', 'SOLID', '8', '0', '62', col, '10', tri[0][0], '20', -tri[0][1], '30', 0, '11', tri[1][0], '21', -tri[1][1], '31', 0, '12', tri[2][0], '22', -tri[2][1], '32', 0, '13', tri[2][0], '23', -tri[2][1], '33', 0);
  const pline = (pts, col, w, cerrada, bulges) => {
    b('0', 'POLYLINE', '8', '0', '62', col, '66', 1, '10', 0, '20', 0, '30', 0, '70', cerrada ? 1 : 0, '40', w || 0, '41', w || 0);
    pts.forEach(([x, yy], i) => { b('0', 'VERTEX', '8', '0', '10', x, '20', -yy, '30', 0); if (bulges) b('42', bulges); });
    b('0', 'SEQEND', '8', '0');
  };
  const dona = (x, yy, r, w, col) => pline([[x + r, yy], [x - r, yy]], col, w, true, 1); // círculo con ancho (como DONA de AutoCAD)
  for (const [bn, s] of used) {
    b('0', 'BLOCK', '8', '0', '2', bn, '70', 0, '10', 0, '20', 0, '30', 0, '3', bn);
    const conValor = !s.d && (s.forma === 'circ' && s.cod === 'R-19' || s.forma === 'escudo' || String(s.forma).startsWith('rect') && s.forma !== 'rectv');
    for (const q of prims(s, '', false, null, true)) {
      if (q.t === 'fp') { triangularAnillos(q.rings).forEach(t => solid(t, aci(q.fill))); continue; }
      if (q.t === 'pl') { q.lines.forEach(r => pline(r, aci(q.stroke), 0, false)); continue; }
      if (q.t === 'text') {
        if (conValor) continue; // el texto variable se pone afuera del bloque
        const t = ascii(q.txt) || (q.s > 14 ? s.cod : '');
        if (!t) continue;
        const h = q.s * 0.7;
        b('0', 'TEXT', '8', '0', '62', aci(q.fill), '7', estilo(q.f, q.bold), '10', q.x, '20', -q.y - h / 2, '30', 0, '40', h, '1', t, '72', 1, '11', q.x, '21', -q.y - h / 2, '31', 0);
        continue;
      }
      if (q.t === 'circ') {
        if (q.fill) dona(q.x, q.y, q.r / 2, q.r, aci(q.fill));
        if (q.stroke && q.w) dona(q.x, q.y, q.r, q.w, aci(q.stroke));
        continue;
      }
      if (q.t === 'line') { pline([[q.x1, q.y1], [q.x2, q.y2]], aci(q.stroke), q.w, false); continue; }
      if (q.t === 'path') {
        const f = q.arrow ? flecha(q.pts, q.w) : {linea: q.pts};
        pline(f.linea, aci(q.stroke), q.w, false);
        if (f.tri) solid(f.tri, aci(q.stroke));
        continue;
      }
      if (q.fill) triangular(q.pts).forEach(t => solid(t, aci(q.fill)));
      if (q.stroke) pline(q.pts, aci(q.stroke), q.w || 0, true);
    }
    b('0', 'ENDBLK', '8', '0');
  }
  // escudo del rótulo: un bloque de 1 de alto, con rellenos azul y amarillo
  if (window.ESCUDO) {
    b('0', 'BLOCK', '8', '0', '2', 'ESCUDO_MTOP', '70', 0, '10', 0, '20', 0, '30', 0, '3', 'ESCUDO_MTOP');
    for (const c of window.ESCUDO.capas) triangularAnillos(c.rings).forEach(t => solid(t, aci(c.color)));
    b('0', 'ENDBLK', '8', '0');
  }
  const layers = [['0', 7], ['MARCO', 8], ['GRILLA', 7], ['TEXTO', 7], ['KM', 7], ['LETRAS', 1], ['VALOR', 7], ['OBS', 7], ['SENALES', 7], ['ROTULO', 7], ['INF_FONDO', 7], ['INF_ELEMENTOS', 7], ['INF_TEXTO', 7], ['ETIQUETAS', 7], ['UBICACION', 1], ['RUTA_OSM', 8], ['LAM_DIBUJO', 7], ['LAM_RELLENO', 7], ['LAM_TEXTO', 7]];
  const H = ['0', 'SECTION', '2', 'HEADER', '9', '$ACADVER', '1', 'AC1009', '9', '$DWGCODEPAGE', '3', 'ANSI_1252', '9', '$INSBASE', '10', 0, '20', 0, '30', 0, '9', '$EXTMIN', '10', f3(ext[0]), '20', f3(ext[1]), '30', 0, '9', '$EXTMAX', '10', f3(ext[2]), '20', f3(ext[3]), '30', 0, '9', '$FILLMODE', '70', 1, '0', 'ENDSEC',
    '0', 'SECTION', '2', 'TABLES',
    '0', 'TABLE', '2', 'LTYPE', '70', 1, '0', 'LTYPE', '2', 'CONTINUOUS', '70', 0, '3', 'Solid line', '72', 65, '73', 0, '40', 0, '0', 'ENDTAB',
    '0', 'TABLE', '2', 'LAYER', '70', layers.length, ...layers.flatMap(([n, c]) => ['0', 'LAYER', '2', n, '70', 0, '62', c, '6', 'CONTINUOUS']), '0', 'ENDTAB',
    '0', 'TABLE', '2', 'STYLE', '70', 1 + Object.keys(FUENTES).length * 2, '0', 'STYLE', '2', 'STANDARD', '70', 0, '40', 0, '41', 1, '50', 0, '71', 0, '42', 2.5, '3', 'arial.ttf', '4', '',
    ...Object.entries(FUENTES).flatMap(([k, f]) => [['', f.dxf], ['B', f.dxfb]].flatMap(([suf, arch]) => ['0', 'STYLE', '2', k.toUpperCase() + suf, '70', 0, '40', 0, '41', 1, '50', 0, '71', 0, '42', 2.5, '3', arch, '4', ''])), '0', 'ENDTAB',
    '0', 'ENDSEC', '0', 'SECTION', '2', 'BLOCKS'];
  const all = [...H, ...BL, '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES', ...E, '0', 'ENDSEC', '0', 'EOF'].map(String).join('\r\n') + '\r\n';
  const bytes = new Uint8Array(all.length); for (let i = 0; i < all.length; i++) { const c = all.charCodeAt(i); bytes[i] = c < 256 ? c : 63; }
  await entregar(new Blob([bytes], {type: 'application/dxf'}), nomArch(p, 'dxf').replace(/\.dxf$/, geo ? ' georreferenciado.dxf' : '.dxf'));
};
})();
