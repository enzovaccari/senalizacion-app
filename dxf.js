/* Exportación a CAD (DXF R12, en mm). Cada lámina A4 se dibuja corrida 230 mm a la derecha de la anterior.
   Cada señal es un bloque con el nombre de su código, dibujado con rellenos (SOLID) y trazos con ancho (POLYLINE). */
(function () {
const ascii = s => String(s).replace(/[^\x20-\x7e\xa0-\xff]/g, '').trim();
const f3 = v => +(+v).toFixed(3);
// color hex -> color de AutoCAD (ACI)
const ACIX = {'#000000': 250, '#111111': 250, '#ffffff': 255, '#ffff00': 2, '#f8c800': 2, '#00ff00': 3, '#1f9e3a': 3, '#ff0000': 1, '#d0021b': 1, '#7fff00': 70, '#dfff7f': 61, '#3fff00': 80, '#1650b4': 5, '#6a2c91': 6, '#f07a00': 30, '#888888': 8};
const aci = h => ACIX[String(h || '').toLowerCase()] || 250;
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

window.exportarDXF = async function () {
  const {proy, paginar, layoutCelda, cajaRotulo, G, HEADS, nomArch, entregar} = window.APP;
  const {prims, flecha, extras, FUENTES} = window.DIBUJO;
  const estilo = (f, b) => { const k = (f && FUENTES[f]) ? f : 'dnv'; return k.toUpperCase() + (b === false || FUENTES[k].sinNegrita ? '' : 'B'); };
  await cargarEarcut();
  const p = proy(), pages = paginar(p), used = new Map();
  const E = [];
  const ent = (type, layer, kv, color) => { E.push('0', type, '8', layer); if (color) E.push('62', color); kv.forEach(([c, v]) => E.push(c, typeof v === 'number' ? f3(v) : v)); };
  let OX = 0;
  const Y = y => G.H - y; // DXF: y hacia arriba
  const L = (x1, y1, x2, y2, layer = 'GRILLA') => ent('LINE', layer, [['10', OX + x1], ['20', Y(y1)], ['30', 0], ['11', OX + x2], ['21', Y(y2)], ['31', 0]]);
  const TX = (x, y, h, txt, al = 'l', layer = 'TEXTO', color, style, rot = 0) => {
    txt = ascii(txt); if (!txt) return;
    // texto girado: centrado en el punto (alineación "Middle") y con el mismo giro que la señal
    if (rot) { ent('TEXT', layer, [['10', OX + x], ['20', Y(y)], ['30', 0], ['40', h], ['1', txt], ['50', f3(-rot)], ...(style ? [['7', style]] : []), ['72', 4], ['11', OX + x], ['21', Y(y)], ['31', 0]], color); return; }
    const a = {l: 0, c: 1, r: 2}[al];
    ent('TEXT', layer, [['10', OX + x], ['20', Y(y) - h / 2], ['30', 0], ['40', h], ['1', txt], ...(style ? [['7', style]] : []), ...(a ? [['72', a], ['11', OX + x], ['21', Y(y) - h / 2], ['31', 0]] : [])], color);
  };
  const bname = cod => cod.toUpperCase().replace(/[^A-Z0-9_\-]/g, '_');
  let lam = +p.lam || 1;
  pages.forEach((rows, pi) => {
    OX = pi * 230;
    [[0, 0, G.W, 0], [G.W, 0, G.W, G.H], [G.W, G.H, 0, G.H], [0, G.H, 0, 0]].forEach(([a, b, c, d]) => ent('LINE', 'MARCO', [['10', OX + a], ['20', b], ['30', 0], ['11', OX + c], ['21', d], ['31', 0]]));
    const bottom = G.top + G.hHead + G.rows * G.hRow;
    L(G.x0, G.top, G.x1, G.top); L(G.x0, bottom, G.x1, bottom);
    G.cols.forEach(x => L(x, G.top, x, bottom));
    for (let i = 0; i < G.rows; i++) L(G.x0, G.top + G.hHead + i * G.hRow, G.x1, G.top + G.hHead + i * G.hRow);
    HEADS.forEach((h, i) => TX((G.cols[i] + G.cols[i + 1]) / 2, G.top + G.hHead / 2, 4.2, h, 'c'));
    rows.forEach((r, ri) => {
      const y = G.top + G.hHead + ri * G.hRow, mid = y + G.hRow / 2;
      if (r.pk) { TX(G.x0 + 6, mid + 1, 3.6, 'PK ' + r.pk.val, 'l', 'KM', 5); if (r.pk.est) TX(G.x0 + 20, mid - 2.5, 3, r.pk.est, 'l', 'LETRAS', 1); if (r.pk.obs) TX(G.cols[5] + 2, mid, 2.8, r.pk.obs, 'l', 'OBS'); return; }
      TX(G.x0 + 4, mid, 3.4, r.prog, 'l', 'KM');
      [['LI', 1], ['I', 2], ['D', 3], ['LD', 4]].forEach(([k, col]) => layoutCelda(r[k], col, y).forEach(c => {
        // el valor (45, número de ruta, destinos) va dentro del bloque como texto aparte, así el bloque sirve para todas
        const conValor = !c.s.d && !!(c.it.val && !['PK', 'VEL', 'CHEV', 'E-DEL'].includes(c.s.cod));
        const bn = bname(c.s.cod); if (!used.has(bn)) used.set(bn, c.s);
        // la señal se dibuja con su centro en (cx, cy), escala sc, espejada y girada como en la planilla
        const sc = c.k, cx = c.cx, cy = c.cy, rot = c.rot || 0, a = rot * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
        const P = (dx, dy) => [cx + (dx * ca - dy * sa) * sc, cy + (dx * sa + dy * ca) * sc];   // punto del dibujo -> lámina
        const sx = c.m ? -1 : 1;
        ent('INSERT', 'SENALES', [['2', bn], ['10', OX + cx], ['20', Y(cy)], ['30', 0], ['41', sx * sc], ['42', sc], ['43', sc], ['50', f3(-rot)]]);
        if (c.s.d) {
          // señales del catálogo DNV: número, texto y pictograma van encima del bloque
          const ex = extras(c.s, c.it.val, c.pic, c.it.lay);
          if (ex.pic) {
            const pb = bname(ex.pic.s.cod); if (!used.has(pb)) used.set(pb, {...ex.pic.s, _esp: false});
            const psx = ex.pic.s._esp ? -sx : sx;
            const k = sc * ex.pic.k, [px, py] = P(sx * ex.pic.dx, ex.pic.dy);
            ent('INSERT', 'SENALES', [['2', pb], ['10', OX + px], ['20', Y(py)], ['30', 0], ['41', psx * k], ['42', k], ['43', k], ['50', f3(-rot)]]);
          }
          ex.textos.forEach(t => { const [tx, ty] = P(sx * t.x, t.y); TX(tx, ty, t.s * 0.72 * sc, t.txt, 'c', 'VALOR', aci(t.c || '#111111'), estilo(t.f, t.b), rot); });
        }
        if (conValor) {
          const v = c.it.val.split('\n')[0], S = 104 * sc;
          const circ = c.s.forma === 'circ', [tx, ty] = P(0, circ ? -104 * 0.05 : 0);
          TX(tx, ty, Math.min(S * (circ ? 0.32 : 0.2), S * 1.3 / Math.max(2, ascii(v).length)), v, 'c', 'VALOR', c.s.forma.startsWith('rect') && c.s.forma !== 'rectama' && c.s.forma !== 'rectblanco' ? 255 : 250, undefined, rot);
        }
        if (c.it.est) TX(c.vx + c.vw + 0.4, c.vy + 1.2, 2.6, c.it.est, 'l', 'LETRAS', 1);
        if (c.cap) { const ls = c.it.ley.split('\n').slice(0, 3); ls.forEach((l, k2) => TX(c.cap.x, mid + (k2 - (ls.length - 1) / 2) * c.cap.h * 1.25, c.cap.h, l, c.cap.al)); }
      }));
      if (r.obs.length) r.obs.join(' · ').match(/.{1,21}(\s|$)|.{1,21}/g).slice(0, 4).forEach((l, k, a) => TX(G.cols[5] + 1.5, mid + (k - (a.length - 1) / 2) * 3.4, 2.9, l.trim(), 'l', 'OBS'));
    });
    const rb = cajaRotulo(p, lam++);
    rb.lines.forEach(l => L(...l, 'ROTULO'));
    rb.txt.forEach(t => TX(t.x, t.y, t.s, t.txt, t.al, 'ROTULO', t.color ? 5 : undefined));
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
  const layers = [['0', 7], ['MARCO', 8], ['GRILLA', 7], ['TEXTO', 7], ['KM', 7], ['LETRAS', 1], ['VALOR', 7], ['OBS', 7], ['SENALES', 7], ['ROTULO', 7]];
  const H = ['0', 'SECTION', '2', 'HEADER', '9', '$ACADVER', '1', 'AC1009', '9', '$DWGCODEPAGE', '3', 'ANSI_1252', '9', '$INSBASE', '10', 0, '20', 0, '30', 0, '9', '$EXTMIN', '10', 0, '20', 0, '30', 0, '9', '$EXTMAX', '10', pages.length * 230, '20', G.H, '30', 0, '9', '$FILLMODE', '70', 1, '0', 'ENDSEC',
    '0', 'SECTION', '2', 'TABLES',
    '0', 'TABLE', '2', 'LTYPE', '70', 1, '0', 'LTYPE', '2', 'CONTINUOUS', '70', 0, '3', 'Solid line', '72', 65, '73', 0, '40', 0, '0', 'ENDTAB',
    '0', 'TABLE', '2', 'LAYER', '70', layers.length, ...layers.flatMap(([n, c]) => ['0', 'LAYER', '2', n, '70', 0, '62', c, '6', 'CONTINUOUS']), '0', 'ENDTAB',
    '0', 'TABLE', '2', 'STYLE', '70', 1 + Object.keys(FUENTES).length * 2, '0', 'STYLE', '2', 'STANDARD', '70', 0, '40', 0, '41', 1, '50', 0, '71', 0, '42', 2.5, '3', 'arial.ttf', '4', '',
    ...Object.entries(FUENTES).flatMap(([k, f]) => [['', f.dxf], ['B', f.dxfb]].flatMap(([suf, arch]) => ['0', 'STYLE', '2', k.toUpperCase() + suf, '70', 0, '40', 0, '41', 1, '50', 0, '71', 0, '42', 2.5, '3', arch, '4', ''])), '0', 'ENDTAB',
    '0', 'ENDSEC', '0', 'SECTION', '2', 'BLOCKS'];
  const all = [...H, ...BL, '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES', ...E, '0', 'ENDSEC', '0', 'EOF'].map(String).join('\r\n') + '\r\n';
  const bytes = new Uint8Array(all.length); for (let i = 0; i < all.length; i++) { const c = all.charCodeAt(i); bytes[i] = c < 256 ? c : 63; }
  await entregar(new Blob([bytes], {type: 'application/dxf'}), nomArch(p, 'dxf'));
};
})();
