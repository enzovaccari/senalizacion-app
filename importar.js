/* Importar un proyecto hecho en AutoCAD (DXF) a la app.
   Lee la planilla dibujada en el espacio modelo: la columna de progresivas, las columnas Izquierda / Derecha / laterales y OBS.,
   y las señales (bloques comunes y bloques dinámicos: se lee el estado de visibilidad de cada uno para saber qué señal es).
   Devuelve las señales como registros de la app, editables como si se hubieran cargado a mano. */
(function () {
'use strict';

/* ---------------- lectura del DXF ---------------- */
// separa el archivo en pares (código, valor)
function pares(txt) {
  const L = txt.split(/\r?\n/), P = [];
  for (let i = 0; i + 1 < L.length; i += 2) P.push([parseInt(L[i], 10), L[i + 1]]);
  return P;
}
// una entidad: tipo + lista de pares; las ATTRIB y VERTEX quedan colgadas de su INSERT / POLYLINE
function entidades(P, i, fin) {
  const out = []; let cur = null, padre = null;
  for (; i < P.length; i++) {
    const [c, v] = P[i];
    if (c === 0) {
      if (fin.includes(v)) return [out, i];
      if (v === 'SEQEND') { padre = null; cur = null; continue; }
      cur = {tipo: v, t: []};
      if ((v === 'ATTRIB' || v === 'VERTEX') && padre) (padre.sub || (padre.sub = [])).push(cur);
      else { out.push(cur); padre = (v === 'INSERT' || v === 'POLYLINE') ? cur : null; }
      continue;
    }
    if (cur) cur.t.push([c, v]);
  }
  return [out, i];
}
const val = (e, c, d) => { for (const [k, v] of e.t) if (k === c) return v; return d; };
const num = (e, c, d = 0) => { const v = val(e, c); return v === undefined ? d : +v; };
const todos = (e, c) => e.t.filter(p => p[0] === c).map(p => p[1]);

function leerDXF(txt) {
  const P = pares(txt), D = {blocks: new Map(), br: new Map(), ents: [], owner: new Map(), objs: []};
  for (let i = 0; i < P.length; i++) {
    if (P[i][0] !== 0 || P[i][1] !== 'SECTION') continue;
    const sec = P[i + 1][1]; i += 2;
    if (sec === 'TABLES') {
      for (; i < P.length && !(P[i][0] === 0 && P[i][1] === 'ENDSEC'); i++) {
        if (P[i][0] === 0 && P[i][1] === 'LAYER') {
          const ly = {name: '', c: 7, tc: null, off: false}; let j = i + 1;
          for (; j < P.length && P[j][0] !== 0; j++) { const [c, v] = P[j]; if (c === 2) ly.name = v; else if (c === 62) { ly.c = Math.abs(+v); ly.off = +v < 0; } else if (c === 420) ly.tc = +v; else if (c === 70) ly.frz = (+v & 1) === 1; }
          (D.capas || (D.capas = new Map())).set(ly.name, ly); i = j - 1; continue;
        }
        if (P[i][0] !== 0 || P[i][1] !== 'BLOCK_RECORD') continue;
        const r = {h: '', name: '', rep: ''}; let j = i + 1, app = '';
        for (; j < P.length && P[j][0] !== 0; j++) {
          const [c, v] = P[j];
          if (c === 5) r.h = v; else if (c === 2) r.name = v; else if (c === 1001) app = v; else if (c === 1005 && app === 'AcDbBlockRepBTag') r.rep = v; else if (c === 330 && !r.own) r.own = v;
        }
        D.br.set(r.h, r); i = j - 1;
      }
    } else if (sec === 'BLOCKS') {
      for (; i < P.length && !(P[i][0] === 0 && P[i][1] === 'ENDSEC'); i++) {
        if (P[i][0] !== 0 || P[i][1] !== 'BLOCK') continue;
        const b = {name: '', bx: 0, by: 0, ents: []}; let j = i + 1;
        for (; j < P.length && P[j][0] !== 0; j++) { const [c, v] = P[j]; if (c === 2) b.name = v; else if (c === 10) b.bx = +v; else if (c === 20) b.by = +v; }
        const [es, k] = entidades(P, j, ['ENDBLK']); b.ents = es; D.blocks.set(b.name, b); i = k;
      }
    } else if (sec === 'ENTITIES') {
      const [es, k] = entidades(P, i, ['ENDSEC']); D.ents = es.filter(e => num(e, 67) !== 1); i = k;
    } else if (sec === 'OBJECTS') {
      for (; i < P.length && !(P[i][0] === 0 && P[i][1] === 'ENDSEC'); i++) {
        if (P[i][0] !== 0) continue;
        const o = {tipo: P[i][1], t: []}; let j = i + 1, en102 = 0;
        for (; j < P.length && P[j][0] !== 0; j++) {
          const [c, v] = P[j];
          if (c === 102) { en102 = v.startsWith('{') ? 1 : 0; continue; }
          if (c === 5) o.h = v; else if (c === 330 && !en102 && !o.own) o.own = v;
          if (o.tipo === 'BLOCKVISIBILITYPARAMETER') o.t.push([c, v]);
        }
        if (o.h) D.owner.set(o.h, o.own);
        if (o.tipo === 'BLOCKVISIBILITYPARAMETER') D.objs.push(o);
        i = j - 1;
      }
    }
  }
  // estados de visibilidad de los bloques dinámicos: nombre del bloque -> [{nom, hs:Set}]
  D.vis = new Map();
  for (const o of D.objs) {
    let h = o.own, n = 0; while (h && !D.br.has(h) && n++ < 8) h = D.owner.get(h);
    const br = D.br.get(h); if (!br) continue;
    const st = []; let cur = null, en = false;
    const k0 = o.t.findIndex(p => p[0] === 100 && p[1] === 'AcDbBlockVisibilityParameter');
    for (const [c, v] of o.t.slice(k0 + 1)) {
      if (c === 303) { cur = {nom: v.replace(/^"|"$/g, ''), hs: new Set()}; st.push(cur); en = true; }
      else if (c === 332 && cur && en) cur.hs.add(v);
      else if (c === 95) en = false;
    }
    D.vis.set(br.name, st);
  }
  for (const b of D.blocks.values()) b.ents.forEach(e => { e.h = val(e, 5); });
  return D;
}

/* ---------------- geometría ---------------- */
const plano = s => String(s || '').replace(/\\P/g, '\n').replace(/\\[ACcFfHhQTWp][^;\\]*;/g, '').replace(/\\[LlOoKk]/g, '').replace(/[{}]/g, '').replace(/\^I/g, ' ').replace(/\^J/g, '\n').replace(/%%[cC]/g, 'Ø').replace(/%%[dD]/g, '°').replace(/\\~/g, ' ').replace(/[ \t]+/g, ' ').trim();
const textoDe = e => plano(e.tipo === 'MTEXT' ? todos(e, 3).join('') + (val(e, 1) || '') : val(e, 1));
const invisible = e => num(e, 60) === 1;
// atributo: de una línea (código 1) o de varias (MTEXT incrustado después del código 101)
function textoAtr(a) {
  const k = a.t.findIndex(p => p[0] === 101);
  if (k < 0) return plano(val(a, 1, ''));
  const r = a.t.slice(k + 1); let t = '';
  for (const [c, v] of r) { if (c === 3) t += v; else if (c === 1) { t += v; break; } }
  return plano(t);
}
// puntos característicos de una entidad (en sus coordenadas)
function puntos(e) {
  const T = e.tipo, xs = todos(e, 10), ys = todos(e, 20);
  if (T === 'LINE') return [[num(e, 10), num(e, 20)], [num(e, 11), num(e, 21)]];
  if (T === 'CIRCLE') { const x = num(e, 10), y = num(e, 20), r = num(e, 40); return [[x - r, y - r], [x + r, y + r]]; }
  if (T === 'ARC') return arcoPts(num(e, 10), num(e, 20), num(e, 40), num(e, 50), num(e, 51));   // solo el tramo del arco (las curvas de radio grande no son un círculo entero)
  if (T === 'ELLIPSE') { const x = num(e, 10), y = num(e, 20), r = Math.hypot(num(e, 11), num(e, 21)); return [[x - r, y - r], [x + r, y + r]]; }
  if (T === 'LWPOLYLINE' || T === 'SOLID' || T === 'SPLINE' || T === '3DFACE') return xs.map((x, i) => [+x, +ys[i]]);
  if (T === 'POLYLINE') return (e.sub || []).map(v => [num(v, 10), num(v, 20)]);
  if (T === 'HATCH') { const r = anillosHatch(e).flat(); return r.length ? r : xs.slice(1, 2).map((x, i) => [+x, +ys[i + 1]]); }   // solo el contorno (no la elevación ni los puntos semilla)
  if (T === 'TEXT' || T === 'ATTRIB' || T === 'MTEXT') {
    const x = num(e, 10), y = num(e, 20), h = num(e, 40, 2.5), t = textoDe(e), ls = t.split('\n'), w = Math.min(T === 'MTEXT' && num(e, 41) ? num(e, 41) : 1e9, Math.max(...ls.map(l => l.length)) * h * 0.62);   // el ancho del recuadro de MTEXT a veces es enorme
    return [[x, y], [x + w, y + h * ls.length * 1.4 * (T === 'MTEXT' ? -1 : 1)]];
  }
  return [];
}
// transformación de un INSERT: punto del bloque -> punto afuera
function tfIns(e, b) {
  const sx = num(e, 41, 1), sy = num(e, 42, 1), a = num(e, 50) * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), ix = num(e, 10), iy = num(e, 20);
  return ([x, y]) => { x = (x - b.bx) * sx; y = (y - b.by) * sy; return [ix + x * ca - y * sa, iy + x * sa + y * ca]; };
}
function cajaPts(ps) { let x0 = 1e18, y0 = 1e18, x1 = -1e18, y1 = -1e18; for (const [x, y] of ps) { if (!isFinite(x) || !isFinite(y)) continue; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } return x0 > x1 ? null : [x0, y0, x1, y1]; }
const esquinas = c => c ? [[c[0], c[1]], [c[2], c[1]], [c[2], c[3]], [c[0], c[3]]] : [];
// caja de lo que se ve de un bloque (sin las partes ocultas de los bloques dinámicos)
function cajaBloque(D, name, prof = 0, cache = D._cajas || (D._cajas = new Map())) {
  if (cache.has(name)) return cache.get(name);
  const b = D.blocks.get(name); if (!b || prof > 5) return null;
  cache.set(name, null);
  const ps = [];
  for (const e of b.ents) {
    if (invisible(e) || e.tipo === 'ATTDEF') continue;
    if (e.tipo === 'INSERT') { const sb = D.blocks.get(val(e, 2)); if (sb) { const f = tfIns(e, {bx: 0, by: 0}); esquinas(cajaBloque(D, sb.name, prof + 1, cache)).forEach(p => { const q = f(p); ps.push([q[0] - b.bx, q[1] - b.by]); }); } continue; }
    puntos(e).forEach(p => ps.push([p[0] - b.bx, p[1] - b.by]));
  }
  const c = cajaPts(ps); cache.set(name, c); return c;
}
function cajaEnt(D, e) {
  if (e.tipo === 'DIMENSION') { const b = D.blocks.get(val(e, 2)); return b ? cajaBloque(D, b.name) : null; }
  if (e.tipo === 'INSERT') { const b = D.blocks.get(val(e, 2)); if (!b) return null; const f = tfIns(e, {bx: 0, by: 0}); return cajaPts(esquinas(cajaBloque(D, b.name)).map(f)); }
  return cajaPts(puntos(e));
}
// textos visibles de un bloque y atributos del INSERT
function textosIns(D, e) {
  const out = (e.sub || []).filter(a => a.tipo === 'ATTRIB' && !invisible(a) && !(num(a, 70) & 1)).map(a => ({tag: val(a, 2, ''), txt: textoAtr(a)}));
  const b = D.blocks.get(val(e, 2));
  if (b) b.ents.forEach(x => { if ((x.tipo === 'TEXT' || x.tipo === 'MTEXT') && !invisible(x)) out.push({tag: '', txt: textoDe(x)}); });
  return out.filter(t => t.txt);
}

/* ---------------- bloques dinámicos ---------------- */
// nombre del bloque "de verdad" (los dinámicos se insertan como *U123)
function nombreEf(D, n) {
  if (!n.startsWith('*')) return n;
  for (const r of D.br.values()) if (r.name === n) { const o = D.br.get(r.rep); return o ? o.name : n; }
  return n;
}
// estado de visibilidad: la copia anónima tiene las mismas entidades que la definición, con las ocultas marcadas
function estadoVis(D, n, ef) {
  const st = D.vis.get(ef); if (!st) return null;
  const de = D.blocks.get(ef), an = D.blocks.get(n); if (!de || !an || de.ents.length !== an.ents.length) return null;
  const tod = new Set(); st.forEach(s => s.hs.forEach(h => tod.add(h)));
  const vis = new Set(); an.ents.forEach((e, i) => { if (!invisible(e) && tod.has(de.ents[i].h)) vis.add(de.ents[i].h); });
  let mejor = null;
  for (const s of st) { let a = 0; vis.forEach(h => { if (s.hs.has(h)) a++; }); const u = vis.size + s.hs.size - a, sc = u ? a / u : 0; if (!mejor || sc > mejor.sc) mejor = {nom: s.nom, sc}; }
  return mejor;
}
// ¿la copia está espejada respecto de la definición? (parámetro de simetría del bloque dinámico)
function espejada(D, n, ef) {
  const de = D.blocks.get(ef), an = D.blocks.get(n); if (!de || !an || de === an || de.ents.length !== an.ents.length) return false;
  const a = [], b = [];
  an.ents.forEach((e, i) => { if (invisible(e)) return; const p = puntos(e), q = puntos(de.ents[i]); if (p.length === q.length) p.forEach((pp, k) => { a.push(pp[0]); b.push(q[k][0]); }); });
  if (a.length < 4) return false;
  const ma = a.reduce((s, v) => s + v, 0) / a.length, mb = b.reduce((s, v) => s + v, 0) / b.length;
  let sab = 0, saa = 0, sbb = 0; a.forEach((v, i) => { sab += (v - ma) * (b[i] - mb); saa += (v - ma) ** 2; sbb += (b[i] - mb) ** 2; });
  return saa > 1e-9 && sbb > 1e-9 && sab / Math.sqrt(saa * sbb) < -0.5;
}

/* ---------------- de bloque DNV a señal de la app ---------------- */
const SIN = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
// estado (o nombre de bloque) -> código del catálogo; [izquierda, derecha] cuando el bloque se espeja
const ESTADOS = {
  'PROHIBIDO ADELANTAR': 'R-7', 'PARE': 'R-1', 'CEDA EL PASO': 'R-2', 'PROHIBIDO ESTACIONAR Y DETENERSE': 'R-6c', 'PROHIBIDO ESTACOINAR': 'R-6a', 'PROHIBIDO ESTACIONAR': 'R-6a',
  'PASO OBLIGATORIO (POR LA DERECHA)': 'R-X1', 'PROHIBIDO GIRAR A LA IZQUIERDA': ['R-4a', 'R-4b'], 'PROHIBIDO GIRAR A LA DERECHA': 'R-4b',
  // las curvas del bloque DNV están dibujadas hacia la derecha: espejadas son a la izquierda
  'CURVA PELIGROSA': ['P-2b', 'P-2a'], 'CURVA AMPLIA': ['P-2b', 'P-2a'], 'CURVA PRONUNCIADA': ['P-1b', 'P-1a'], 'CURVA PRONUNCIADA EN "S"': ['P-5b', 'P-5a'],
  'CAMINO SINUOSO': ['P-3b', 'P-3a'], 'CURVA Y CONTRACURVA': ['P-5b', 'P-5a'], 'INTERSECCION ROTATORIA': 'P-12', 'ROTONDA PARTIDA': 'P-44', 'PUENTE ANGOSTO': 'P-22',
  'CARRIL ADICIONAL': 'P-21e', 'CARRIL ADICONAL': 'P-21e', 'A XXXM CARRIL ADICIONAL': 'P-21e', 'PUENTE (SIN ESTRECHAMIENTO)': 'P-22b', 'ESTRECHAMIENTO DE CALZADA': ['P-21c', 'P-21d'],
  'ESTRECHAMIENTO DE CALZADA (CENTRAL)': 'P-21a', 'DOBLE CIRCULACION': 'P-25', 'CRUCE DE PEATONES': 'P-31', 'RESALTO': 'P-18', 'PASO DE GANADO': 'P-34',
  'PASO A NIVEL SIN BARRERA': 'P-39', 'PASO A NIVEL CON BARRERA': 'P-39b', 'COMIENZO DE CAMINO DIVIDIDO': 'P-41a', 'PASO DE CAMIONES': 'P-46', 'ZONA ESCOLAR': 'P-32',
  'DIAS DE ESCUELA': 'E-DE', 'POLICIA': 'I-26', 'CAMINERA': 'I-26', 'AEROPUERTO': 'I-21', 'PARADA': 'I-24', 'PARADA (EN TECHO)': 'I-24', 'ESTACIONAMIENTO': 'I-12', 'SERVICIO MECANICO': 'I-14'
};
const BLOQUES = {'PICTOVEL': 'R-19', 'VELETAS': 'VEL', 'NOADEL': 'R-7', 'NO AD BL': 'R-7', 'ESCNEW': 'E-DE', 'ESCFLE': 'P-32', 'PARE': 'R-1', 'CEDA': 'R-2'};
const IGNORAR = /^(A\$C[0-9A-F]+|SEÑAL 1 Y 2 POSTES|SENAL 1 Y 2 POSTES|ROTULO|RÓTULO|DIMENSIONES- PANTALLAS|PREMARK|S|D|ETIQUETAS)$/i;
const MEDIDA = /^\s*(\d+[.,]\d+)\s*[xX×]\s*(\d+[.,]\d+)\s*$/;
const medNorm = t => { const m = MEDIDA.exec(t); return m ? `${(+m[1].replace(',', '.')).toFixed(2)} x ${(+m[2].replace(',', '.')).toFixed(2)}` : ''; };

// diseño de informativa (editor de la app) a partir de textos: color, medida y renglones
function disInf(color, med, lineas, extra = [], max = 0.2) {
  const m = MEDIDA.exec(med || ''), w = m ? +m[1].replace(',', '.') : 1.8, h = m ? +m[2].replace(',', '.') : 0.9;
  // cuanto menos texto, más grande la letra: lo que entra a lo alto y a lo ancho, hasta 20 cm (40 cm en pescantes)
  const ls = lineas.filter(Boolean), n = Math.max(1, ls.length), largo = Math.max(1, ...ls.map(l => l.length));
  const alto = Math.min(max, h * 0.72 / (n * 1.6), w * 0.86 / (largo * 0.8));
  const el = ls.map((t, i) => ({t: 'txt', txt: t, x: 0, y: +((i - (n - 1) / 2) * alto * 1.7).toFixed(3), h: +alto.toFixed(3)}));
  return {fondo: {color, forma: 'rect', w, h}, el: [...el, ...extra]};
}
// señal de la app a partir de un INSERT del DXF
function senalDe(D, e) {
  const n = val(e, 2, ''), ef = nombreEf(D, n), efU = SIN(ef);
  if (IGNORAR.test(ef) || IGNORAR.test(efU)) return null;
  const st = estadoVis(D, n, ef), tx = textosIns(D, e), at = t => (tx.find(x => SIN(x.tag) === SIN(t)) || {}).txt || '';
  const esp = espejada(D, n, ef) !== (num(e, 41, 1) < 0);
  const de = (cod, extra = {}) => ({cod, ...extra});
  const elegir = v => Array.isArray(v) ? v[esp ? 1 : 0] : v;
  const estado = st ? SIN(st.nom) : '';
  if (/CIRCULE POR CAR+IL DERECHO/.test(efU)) return de('R-00', {pic: 'R-X1', val: 'VEHÍCULOS LENTOS\nCIRCULE POR\nCARRIL DERECHO', med: '2.40 x 1.20', est: /RETIRAR/.test(efU) ? 'R' : ''});
  // velocidad
  let m = /VEL(?:OCIDAD)?\.? ?(?:MAX|CONTROLADA)?\.? ?(\d+)/.exec(estado);
  if (m) return de('R-19', {val: m[1], ley: /CONTROLADA/.test(estado) ? 'Velocidad controlada' : ''});
  const retirar = /RETIRAR/.test(efU) || estado === 'RETIRAR' ? 'R' : '';
  if (/PREVENTIVA AMPLIADA/.test(efU)) {
    const desc = at('DESCRIPCIÓN') || at('DESCRIPCION') || tx.map(t => t.txt).join(' ');
    return de('E-PA', {pic: elegir(ESTADOS[estado]) || null, val: partir(desc), med: '2.40 x 1.20', est: retirar});
  }
  if (/PREVENTIVA - LIBRE/.test(efU)) return de('E-PA', {val: partir(tx.map(t => t.txt).join(' ')), med: '2.40 x 1.20', est: retirar});
  if (/^VELETAS/.test(efU)) return de('VEL', {val: '4', ley: '4 Veletas\nAlcantarilla', est: at('CODIGO')});
  if (/CONFIRMACI/.test(efU)) {
    const dest = tx.filter(t => SIN(t.tag) === 'DESTINO').map(t => t.txt), km = tx.filter(t => SIN(t.tag) === 'KM').map(t => t.txt);
    return de('INF', {lay: {dis: confirmacion(dest.map((d, i) => [d, km[i] || '']), RUTA_PROY)}, med: '2.40 x 1.20', est: retirar});
  }
  // rotonda (2.40 x 2.40 verde): un destino arriba, otro a cada lado, la rotonda al medio
  if (/INFORMATIVA - ROTONDA/.test(efU)) {
    const d = [at('LOCALIDAD-1'), at('LOCALIDAD-2'), at('LOCALIDAD-3')].map(t => /^localidad \d$/i.test(t) ? '' : t);
    // qué destino va en cada salida según el tipo (estado de visibilidad) del bloque DNV
    const T = {'TIPO 3': {arriba: d[0], der: d[2]}, 'TIPO 4': {arriba: d[1], der: d[0]}, 'TIPO 2': {arriba: d[0], izq: d[1]}}[estado] || {arriba: d[0], izq: d[1], der: d[2]};
    const dis = rotonda(T);
    if (dis) return de('INF', {lay: {dis}, med: '2.40 x 2.40', est: retirar});
  }
  // velocidad controlada con la localidad (pantalla blanca)
  if (/VELOCIDAD CONTROLADA/.test(efU)) return de('R-00', {val: 'VELOCIDAD\nCONTROLADA\n' + (at('LOCALIDAD-VC') || ''), med: '2.40 x 1.20', est: retirar});
  if (/LOCALIDAD/.test(efU)) {
    const r = at('R'), km = at('KM-000') || at('KM');
    const extra = r ? [{t: 'g', cod: 'RUTERO', x: -0.55, y: 0.2, tam: 0.28, rot: 0, lbl: r}] : [];
    const dis = disInf('azul', '1.80 x 0.90', [at('LOCALIDAD-A'), at('LOCALIDAD-B')]);
    dis.el.forEach(t => { t.y -= 0.17; }); if (km) dis.el.push({t: 'txt', txt: km, x: r ? 0.15 : 0, y: 0.2, h: 0.13});
    dis.el.push(...extra);
    return de('INF', {lay: {dis}, med: '1.80 x 0.90', est: retirar});
  }
  if (/CENTRO POBLADO|INFORMATIVA - LIBRE|TEXTO LIBRE/.test(efU) || /TEXTO LIBRE/.test(estado)) {
    const ls = tx.map(t => t.txt).filter(t => !/^texto l[ií]nea/i.test(t));
    const col = colorBloque(D, n) || colorBloque(D, ef) || (/LIBRE/.test(efU + estado) ? 'verde' : 'azul'), lin = ls.join('\n').split('\n');
    return de('INF', {lay: {dis: disInf(col, '1.80 x 0.90', lin)}, med: '1.80 x 0.90', est: retirar, _inf: true, _lin: {col, lin}});
  }
  if (/^RUTA$/.test(efU)) return null;   // el rutero va dentro de la informativa de al lado
  // bloques propios de cada proyectista: lo que el usuario ya dijo que son (se recuerda entre importaciones)
  const clave = ef + (st ? ' · ' + st.nom : ''), mp = MAPEO[clave] || MAPEO[ef];
  if (mp === '-') return null;
  if (mp) return de(mp, {est: retirar});
  const cod = elegir(ESTADOS[estado]) || BLOQUES[efU];
  if (cod && SERVICIOS[cod]) return {...servicio(cod), est: retirar, ley: /TECHO/.test(estado) ? 'TECHO' : ''};   // parada de techo: chapa 0.50 x 0.30 en la garita
  if (cod) return de(cod, {est: retirar});
  // pantalla que no conozco pero con fondo azul o verde: informativa tal cual está dibujada
  const colI = colorBloque(D, n) || colorBloque(D, ef);
  if (colI === 'azul' || colI === 'verde') { const dv = disIns(D, e, colI, 2.4); if (dv) return de('INF', {lay: {dis: dv}, med: medNorm(`${dv.fondo.w} x ${dv.fondo.h}`), est: retirar}); }
  return de(ef, {desconocida: clave});
}
// rotonda 2.40 x 2.40: se toma el diseño del catálogo que tiene las mismas salidas y se le ponen los destinos
// brazos: {arriba, izq, der} con el texto de cada destino
const ROT_PLANT = {'arriba,der': 'Ejemplo 32', 'arriba,izq': 'Ejemplo 100', 'der,izq': 'Ejemplo 33', 'arriba,der,izq': 'Ejemplo 102', 'arriba': 'Ejemplo 102', 'der': 'Ejemplo 32', 'izq': 'Ejemplo 100'};
const POS_BRAZO = {arriba: [0, -0.92], izq: [-0.72, 0.38], der: [0.72, 0.38]};
function rotonda(brazos) {
  const ks = Object.keys(brazos).filter(k => brazos[k]).sort(), clave = ks.join(',');
  const p = (window.INF_PLANTILLAS || []).find(x => x.nom === (ROT_PLANT[clave] || 'Ejemplo 102'));
  if (!p) return null;
  const el0 = JSON.parse(JSON.stringify(p.el));
  // dónde pone el catálogo el texto de cada salida (si lo tiene)
  const brazoDe = (x, y) => y < -0.5 ? 'arriba' : x < 0 ? 'izq' : 'der';
  const pos = {...POS_BRAZO}, vistos = {};
  el0.filter(e => e.t === 'txt').forEach(e => { const b = brazoDe(e.x, e.y); if (!vistos[b]) { vistos[b] = 1; pos[b] = [e.x, e.y]; } });
  const el = el0.filter(e => e.t === 'g' && !e.lbl);   // el dibujo de la rotonda, sin textos ni ruteros del ejemplo
  for (const k of ks) {
    const ls = partirDest(brazos[k]), [x, y] = pos[k], h = 0.13;
    ls.forEach((t, i) => el.push({t: 'txt', txt: t, x: +x.toFixed(3), y: +(y + (i - (ls.length - 1) / 2) * h * 1.5).toFixed(3), h, rot: 0}));
  }
  return {fondo: {...p.fondo}, el};
}
// destino en uno o dos renglones cortos
function partirDest(t) {
  const ls = String(t || '').split('\n').map(s => s.trim()).filter(Boolean);
  if (ls.length === 1 && ls[0].length > 12 && ls[0].includes(' ')) { const w = ls[0].split(' '), m = Math.ceil(w.length / 2); return [w.slice(0, m).join(' '), w.slice(m).join(' ')]; }
  return ls;
}
// informativa cuadrada verde dibujada a mano, con textos alrededor: es una rotonda; cada texto va a su salida
function rotondaPorTextos(txs) {   // txs: [{txt, x, y}] en metros desde el centro (y hacia abajo)
  const br = {};
  txs.forEach(t => { const k = t.y < -0.45 ? 'arriba' : t.x < 0 ? 'izq' : 'der'; br[k] = br[k] ? br[k] + '\n' + t.txt : t.txt; });
  return Object.keys(br).length ? rotonda(br) : null;
}
// confirmación de destinos (verde 2.40 x 1.20), como la del catálogo: flecha y rutero a la izquierda
// separados por una raya, y un renglón por destino con su distancia; una sola raya horizontal separa el primer destino del resto
function confirmacion(filas, ruta) {
  const w = 2.4, h = 1.2, n = Math.max(1, filas.length), xd = -0.72, alto = (h - 0.12) / n, letra = +Math.min(0.15, alto * 0.42).toFixed(3);
  const el = [{t: 'ln', x: xd, y: 0, len: +(h - 0.12).toFixed(3), w: 0.04, rot: 90},
    {t: 'g', cod: 'H17_00', x: -0.96, y: -0.3, tam: 0.3, rot: 0}];
  if (ruta) el.push({t: 'g', cod: 'E17_00', x: -0.96, y: 0.17, tam: 0.42, lbl: String(ruta)});   // rutero bien visible
  const largo = Math.max(6, ...filas.map(f => String(f[0]).length));   // todos los renglones con la misma letra, que entre el más largo
  filas.forEach(([d, k], i) => {
    const y = +(-h / 2 + 0.06 + alto * (i + 0.5)).toFixed(3);
    el.push({t: 'txt', txt: d, x: 0.02, y, h: Math.min(letra, +(1.3 / (largo * 0.85)).toFixed(3)), rot: 0});
    if (k) el.push({t: 'txt', txt: k, x: 1.02, y, h: letra, rot: 0});
    if (i === 1) el.push({t: 'ln', x: +((xd + w / 2 - 0.05) / 2).toFixed(3), y: +(-h / 2 + 0.06 + alto * i).toFixed(3), len: +(w / 2 - 0.05 - xd).toFixed(3), w: 0.025, rot: 0});
  });
  return {fondo: {color: 'verde', forma: 'rect', w, h}, el};
}
let RUTA_PROY = '', MAPEO = {};
// señales de servicios: el diseño del catálogo de informativas que pasó el usuario (inf.js)
const SERVICIOS = {'I-24': 'Ejemplo 23', 'I-14': 'Ejemplo 30'};
function servicio(cod) {
  const p = (window.INF_PLANTILLAS || []).find(x => x.nom === SERVICIOS[cod]);
  return p ? {cod: 'INF', lay: {dis: JSON.parse(JSON.stringify({fondo: p.fondo, el: p.el}))}, med: ''} : {cod};   // las de servicios no llevan medida en OBS.
}
// "A 500m PUENTE ANGOSTO" -> "A 500m\nPUENTE ANGOSTO"
function partir(t) {
  t = String(t || '').replace(/\s+/g, ' ').trim();
  const m = /^(A\s*\d+[.,]?\d*\s*k?m)\s+(.*)$/i.exec(t), resto = (m ? m[2] : t).split(' ');
  // renglones cortos y parejos, como se rotulan las pantallas: 3 renglones como máximo
  for (let ancho = 8; ; ancho++) {
    const ls = m ? [m[1]] : []; let cur = '';
    for (const w of resto) { if (cur && (cur + ' ' + w).length > ancho) { ls.push(cur); cur = w; } else cur = cur ? cur + ' ' + w : w; }
    if (cur) ls.push(cur);
    if (ls.length <= 3 || ancho > 40) return ls.join('\n');
  }
}

/* ---------------- la planilla ---------------- */
// progresivas como las escribe cada uno: 131.084 · 131,084 · 131+084 · 131k084 · Km 131.084 · 131.084 km; PK: PK 132 · P.K. 132
const KM = /^\s*(?:km\.?\s*)?(\d{1,3})\s*[.,+kK]\s*(\d{1,4})\s*(?:km)?\s*$/i, PK = /^\s*P\.?\s*K\.?\s*(\d{1,3})\s*$/i;
const COLS = [0, 24, 41.5, 87.5, 133.5, 151, 190];   // como la planilla DNV (mm)
function leer(txt, nombreArchivo, mapeo) {
  MAPEO = mapeo || {};
  RUTA_PROY = (/^\s*(\d{1,3})\s*[-_ ]/.exec(nombreArchivo || '') || [])[1] || '';
  const D = leerDXF(txt);
  const ents = D.ents;
  // textos sueltos del espacio modelo
  const textos = ents.filter(e => e.tipo === 'TEXT' || e.tipo === 'MTEXT').map(e => ({e, t: textoDe(e), x: num(e, 10), y: num(e, 20), h: num(e, 40, 2.5)}));
  const kms = textos.filter(o => KM.test(o.t) || PK.test(o.t));
  if (kms.length < 2) throw new Error('No encontré la columna de progresivas (Km) en el espacio modelo');
  // cada columna de progresivas es una planilla (hay quien dibuja todas las hojas una debajo de la otra y quien las pone lado a lado)
  const porX = new Map(); kms.forEach(o => { const k = Math.round(o.x / 3); porX.set(k, (porX.get(k) || 0) + 1); });
  const colsKm = [...porX.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k), usadas = new Set();
  const verticales = ents.filter(e => e.tipo === 'LINE' && Math.abs(num(e, 10) - num(e, 11)) < 0.5 && Math.abs(num(e, 20) - num(e, 21)) > 30).map(e => num(e, 10));
  const tablas = [];
  for (const kx of colsKm) {
    if (usadas.has(kx)) continue;
    const fil = kms.filter(o => Math.abs(Math.round(o.x / 3) - kx) <= 1 && !o.tabla).sort((a, b) => b.y - a.y);
    [kx - 1, kx, kx + 1].forEach(k => usadas.add(k));
    if (fil.length < (tablas.length ? 5 : 2)) continue;   // otra planilla: al menos 5 progresivas alineadas
    // escala y borde izquierdo: con las líneas verticales de la grilla si están, si no con la posición típica del texto
    const xKm = Math.min(...fil.map(o => o.x));
    let x0 = xKm - 5.6, s = 1, mejor = 0;
    for (const vx of verticales) for (const sc of [1, 0.001, 1000, 0.1, 10]) {
      const c0 = vx - COLS[1] * sc; if (c0 > xKm || c0 < xKm - 20 * sc) continue;
      const ok = COLS.slice(1, 6).filter(o => verticales.some(v => Math.abs(v - (c0 + o * sc)) < 1.5 * sc)).length;
      if (ok > mejor) { mejor = ok; x0 = c0; s = sc; }
    }
    if (tablas.length && mejor < 3) continue;   // otra planilla solo si tiene su grilla (si no, son progresivas escritas en una lámina)
    const dif = fil.slice(1).map((o, i) => fil[i].y - o.y).filter(d => d > 3 * s).sort((a, b) => a - b);
    const rowH = dif.length ? Math.min(dif[Math.floor(dif.length / 2)], 30 * s) : 16.5 * s;
    fil.forEach(o => { o.tabla = true; });
    tablas.push({x0, s, rowH, filas: fil.map(o => ({y: o.y, km: o.t.trim(), it: []}))});
  }
  if (!tablas.length) throw new Error('No encontré la columna de progresivas (Km) en el espacio modelo');
  const T0 = tablas[0], x0 = T0.x0, s = T0.s, rowH = T0.rowH;
  const filas = tablas.flatMap(t => t.filas).sort((a, b) => b.y - a.y);
  // fila y columna de un punto: la planilla que lo contiene a lo ancho y la fila más cercana a lo alto
  let ultimaT = T0;
  const tablaDe = x => tablas.find(t => x >= t.x0 - 5 * t.s && x <= t.x0 + 195 * t.s);
  const filaDe = (y, x) => { const t = x == null ? ultimaT : tablaDe(x); if (!t) return null; ultimaT = t; let b = null; for (const f of t.filas) if (Math.abs(f.y - y) < t.rowH / 2 && (!b || Math.abs(f.y - y) < Math.abs(b.y - y))) b = f; return b; };
  const colDe = x => { const t = tablaDe(x); if (!t) return -1; ultimaT = t; const r = (x - t.x0) / t.s; for (let i = 0; i < 6; i++) if (r >= COLS[i] && r < COLS[i + 1]) return i; return -1; };
  const LADO = {1: 'LI', 2: 'I', 3: 'D', 4: 'LD'};
  const desconocidas = new Map();
  // señales (bloques)
  for (const e of ents) {
    if (e.tipo !== 'INSERT') continue;
    const c = cajaEnt(D, e); if (!c) continue;
    if (c[3] - c[1] > rowH * 2.5 || c[2] - c[0] > 120 * s) continue;   // la grilla u otros dibujos grandes
    const cx = (c[0] + c[2]) / 2, cy = (c[1] + c[3]) / 2, col = colDe(cx), f = filaDe(cy, cx);
    if (!f || col < 1 || col > 4) {
      // letra (bloque ETIQUETAS) en la planilla
      const n = val(e, 2, ''), ef = nombreEf(D, n);
      if (f && SIN(ef) === 'ETIQUETAS') { const st = estadoVis(D, n, ef); if (st) f.letras = (f.letras || []).concat({x: cx, l: st.nom}); }
      continue;
    }
    const n = val(e, 2, ''), ef = nombreEf(D, n);
    if (SIN(ef) === 'ETIQUETAS') { const st = estadoVis(D, n, ef); if (st) f.letras = (f.letras || []).concat({x: cx, l: st.nom}); continue; }
    const sn = senalDe(D, e); if (!sn) continue;
    if (sn.desconocida) desconocidas.set(sn.desconocida, (desconocidas.get(sn.desconocida) || 0) + 1);
    f.it.push({...sn, lado: LADO[col], cx, caja: c});
  }
  // informativas dibujadas con rellenos (sin bloque): rectángulo de color con textos encima
  const rellenos = ents.filter(e => e.tipo === 'HATCH').map(e => ({e, c: cajaEnt(D, e), col: colorDe(e)})).filter(o => o.c && o.col);
  for (const r of rellenos) {
    const cx = (r.c[0] + r.c[2]) / 2, cy = (r.c[1] + r.c[3]) / 2, col = colDe(cx);
    let f = filaDe(cy, cx), adosada = '';
    // chapa adosada arriba o abajo de una señal (ej. NO DA PASO bajo el cartel del río): va en la fila de esa señal
    const pega = i => i.caja && r.c[0] < i.caja[2] && r.c[2] > i.caja[0] && (Math.abs(r.c[3] - i.caja[1]) < 1.5 * s || Math.abs(r.c[1] - i.caja[3]) < 1.5 * s);
    const fp = filas.find(x => x.it.some(pega));
    if (fp) { const h = fp.it.find(pega); f = fp; adosada = Math.abs(r.c[3] - h.caja[1]) < 1.5 * s ? 'Adosada abajo' : 'Adosada arriba'; }
    if (!f || col < 1 || col > 4) continue;
    if (f.it.some(i => i.caja && cx > i.caja[0] && cx < i.caja[2] && cy > i.caja[1] && cy < i.caja[3])) continue;   // es parte de una señal
    const dentro = textos.filter(t => t.x >= r.c[0] - 1 && t.x <= r.c[2] + 1 && t.y >= r.c[1] - 1 && t.y <= r.c[3] + 1 && !KM.test(t.t));
    dentro.forEach(t => { t.usado = true; });
    const bh = r.c[3] - r.c[1], cyR = (r.c[1] + r.c[3]) / 2;
    const rel = dentro.sort((a, b) => b.y - a.y).flatMap(t => {
      const ls2 = t.t.split('\n'), pc = puntos(t.e), ym = pc.length ? (pc[0][1] + pc[1][1]) / 2 : t.y;
      return ls2.map((l, i) => ({txt: l, fh: t.h / bh, fy: (cyR - ym) / bh + (i - (ls2.length - 1) / 2) * t.h * 1.6 / bh}));
    });
    if (rel.length === 1) rel[0].fy = 0;   // un solo renglón: centrado en la chapa
    const ls = rel.map(x => x.txt);
    const wh = [(r.c[2] - r.c[0]) / s, (r.c[3] - r.c[1]) / s];
    // azul vertical sin texto: es una señal de servicios (parada de ómnibus, la más común)
    if (!ls.length && r.col === 'azul' && wh[1] > wh[0] * 1.2) { f.it.push({...servicio('I-24'), lado: LADO[col], cx, caja: r.c}); continue; }
    f.it.push({cod: 'INF', lay: {dis: disInf(r.col, '', [])}, lado: LADO[col], cx: adosada ? (fp.it.find(pega).cx + 0.01) : cx, caja: r.c, _inf: true, _wh: wh, _rel: rel, ley: adosada});
  }
  // textos de la fila: OBS. (medidas y observaciones), letras sueltas y leyendas junto a las señales
  for (const t of textos) {
    if (t.usado || KM.test(t.t) || PK.test(t.t)) continue;
    const col = colDe(t.x + 0.5), f = filaDe(t.y, t.x + 0.5); if (!f || col < 1) continue;
    if (col === 5) { const md = medNorm(t.t); if (md) (f.meds || (f.meds = [])).push(md); else (f.obs || (f.obs = [])).push(t.t.replace(/\n/g, ' ')); continue; }
    if (/^(N|T|R|P|CH|M|M1|I|E)$/.test(t.t.trim())) { f.letras = (f.letras || []).concat({x: t.x, l: t.t.trim()}); continue; }
    // leyenda dentro de la columna: va a la señal más cercana de esa columna
    const cerca = f.it.filter(i => i.lado === LADO[col]).sort((a, b) => Math.abs(a.cx - t.x) - Math.abs(b.cx - t.x))[0];
    if (cerca && cerca._inf && cerca.lay) cerca.lay.dis.el.push(...disInf('azul', '', [t.t]).el);
    const lt = /^techo$/i.test(t.t.trim()) ? 'TECHO' : t.t;
    if (cerca && !cerca.ley) cerca.ley = lt; else if (cerca && cerca.ley !== lt) cerca.ley += '\n' + lt;
  }
  // a registros de la app
  const items = []; let ord = 0; const t0 = Date.now();
  for (const f of filas) {
    const pk = PK.exec(f.km);
    if (pk) { items.push({id: 'i' + t0.toString(36) + (ord++), t: t0 + ord, prog: pk[1] + '.000', lado: 'I', cod: 'PK', val: pk[1], ley: '', est: '', med: '', obs: (f.obs || []).join(' · '), fotos: []}); continue; }
    const m = KM.exec(f.km), prog = m ? m[1] + '.' + m[2].padStart(3, '0').slice(-3) : f.km;
    const meds = (f.meds || []).slice(), obs = (f.obs || []).join(' · ');
    f.it.sort((a, b) => a.cx - b.cx).forEach((sn, k) => {
      // la medida de OBS. va a la pantalla rectangular / informativa de la fila
      let med = sn.med || '';
      if (meds.length && (sn.cod === 'INF' || sn.cod === 'E-PA' || sn.cod === 'R-00' || sn.cod === 'E-DE')) med = meds.shift();
      if (sn.cod === 'INF' && sn.lay && sn.lay.dis) {
        const mm = MEDIDA.exec(med); if (mm) { const f0 = sn.lay.dis.fondo, w0 = f0.w, h0 = f0.h; f0.w = +mm[1].replace(',', '.'); f0.h = +mm[2].replace(',', '.'); if (sn.lay.dis.el.some(x => x.t === 'vec')) sn.lay.dis.el.forEach(x => { if (x.t === 'vec') return; x.x = +(x.x * f0.w / w0).toFixed(3); x.y = +(x.y * f0.h / h0).toFixed(3); if (x.h) x.h = +(x.h * f0.h / h0).toFixed(3); }); }
        else if (sn._wh) { const [w, h] = sn._wh, k2 = w / h; sn.lay.dis.fondo.h = +(sn.lay.dis.fondo.w / k2).toFixed(2); }
        // informativa de bloque: la letra según cuánto texto tiene y dónde va (pescante: hasta 40 cm)
        if (sn._lin) { const pes = /pescante/i.test(obs), f0 = sn.lay.dis.fondo, otros = sn.lay.dis.el.slice(sn._lin.lin.filter(Boolean).length); sn.lay.dis = disInf(sn._lin.col, `${f0.w} x ${f0.h}`, sn._lin.lin, otros, pes ? 0.4 : 0.2); }
        // textos con su altura y lugar reales, en metros de la señal
        if (sn._rel) { const H = sn.lay.dis.fondo.h; sn.lay.dis.el.unshift(...sn._rel.map(x => ({t: 'txt', txt: x.txt, x: 0, y: +(x.fy * H).toFixed(3), h: +Math.max(0.05, x.fh * H * 0.85).toFixed(3)}))); }
      }
      const letra = (f.letras || []).sort((a, b) => Math.abs(a.x - sn.cx) - Math.abs(b.x - sn.cx))[0];
      items.push({id: 'i' + t0.toString(36) + (ord++), t: t0 + ord, _bloque: sn.desconocida || undefined, prog, lado: sn.lado, cod: sn.cod, val: sn.val || '', pic: sn.pic || null, ley: sn.ley || '', est: sn.est || (letra ? letra.l : ''),
        med, obs: k === 0 ? obs : '', fotos: [], rot: 0, esp: false, kmAuto: false, lay: sn.lay});
    });
    if (!f.it.length && obs) items.push({id: 'i' + t0.toString(36) + (ord++), t: t0 + ord, prog, lado: 'D', cod: 'E-DE', val: '', ley: '', est: '', med: '', obs, fotos: [], _soloObs: true});
  }
  // las filas de relleno de la plantilla (PK 00, PK sin señales alrededor) no van
  const kmN = i => { const m = /^(\d+)\.(\d{3})$/.exec(i.prog || ''); return m ? +m[1] * 1000 + +m[2] : NaN; };
  const ks = items.filter(i => i.cod !== 'PK' && !i._soloObs).map(kmN).filter(isFinite), k0 = Math.min(...ks) - 1000, k1 = Math.max(...ks) + 1000;
  const fuera = i => i.cod === 'PK' && (!+i.val || !(kmN(i) >= k0 && kmN(i) <= k1));
  const lams = laminas(D, ents, x0, s, filas, rowH);
  return {laminas: lams, items: items.filter(i => !i._soloObs && !fuera(i)), filas: filas.length, desconocidas: [...desconocidas.entries()], nombre: nombreArchivo};
}
// color de un relleno: azul o verde de informativa (si no, no es una informativa)
function colorDe(e) {
  let r, g, b; const tc = val(e, 420);
  if (tc !== undefined) { const v = +tc; r = v >> 16 & 255; g = v >> 8 & 255; b = v & 255; }
  else { const a = num(e, 62, 256); if (a < 1 || a > 255 || !window.ACI_RGB) return null; const h = window.ACI_RGB.substr((a - 1) * 6, 6); r = parseInt(h.slice(0, 2), 16); g = parseInt(h.slice(2, 4), 16); b = parseInt(h.slice(4, 6), 16); }
  if (b > 120 && b > r + 60 && b > g + 30) return 'azul';
  if (g > 100 && g > r + 40 && g > b + 40) return 'verde';
  if (r > 200 && g > 150 && b < 90) return 'amarillo';   // chapas amarillas (ej. NO DA PASO)
  return null;
}
// informativa tal cual está dibujada en el DXF: el fondo (color del relleno mayor), el dibujo (flechas, rotonda, ruteros)
// como un elemento fijo en proporción a la pantalla, y los textos aparte, editables. Medidas en metros con la pantalla de w x h
// ents se dibujan con la matriz M (para enderezar un bloque girado); sin textos no es una pantalla
function disVec(D, ents, M, color, w, h) {
  const V = vectores(D, ents, M, null, []); if (!V.some(v => v.k === 'txt')) return null;
  const ps = V.flatMap(v => v.k === 'txt' ? [[v.x, v.y]] : v.pts || v.rings.flat());
  const c = [Math.min(...ps.map(p => p[0])), Math.min(...ps.map(p => p[1])), Math.max(...ps.map(p => p[0])), Math.max(...ps.map(p => p[1]))];
  const W = c[2] - c[0], H = c[3] - c[1]; if (!(W > 0 && H > 0)) return null;
  if (!h) h = +(w * H / W).toFixed(2);
  const cx = (c[0] + c[2]) / 2, cy = (c[1] + c[3]) / 2;
  const fr = ([x, y]) => [+((x - cx) / W).toFixed(4), +(-(y - cy) / H).toFixed(4)];
  // el relleno de fondo (el más grande) y el borde del cartel no van: los pone la app
  const tam = v => { const q = v.pts || v.rings.flat(), xs = q.map(p => p[0]), ys = q.map(p => p[1]); return [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)]; };
  const d = [], el = [];
  V.forEach(v => {
    if (v.k === 'txt') {
      const ls = String(v.txt).split('\n'), n = ls.length, tw = Math.max(...ls.map(l => l.length)) * v.h * 0.6, a = v.rot * Math.PI / 180;
      const dx = {l: tw / 2, c: 0, r: -tw / 2}[v.al] || 0, dy = {b: v.h / 2 + (n - 1) * v.h * 1.667, m: 0, t: -v.h / 2}[v.va] || 0;
      const [fx, fy] = fr([v.x + dx * Math.cos(a) - dy * Math.sin(a), v.y + dx * Math.sin(a) + dy * Math.cos(a)]);
      el.push({t: 'txt', txt: v.txt, x: +(fx * w).toFixed(3), y: +(fy * h).toFixed(3), h: +Math.max(0.04, v.h / H * h * 0.85).toFixed(3), rot: Math.abs(v.rot) > 1 ? +(-v.rot).toFixed(1) : 0});
      return;
    }
    const [tw, th] = tam(v); if (tw > W * 0.93 && th > H * 0.93) return;   // fondo y borde
    if (v.k === 'pol') d.push({k: 'pol', r: v.rings.map(r => r.map(fr)), c: v.c});
    else if (v.pts.length > 1) d.push({k: 'lin', p: v.pts.map(fr), c: v.c, w: +((v.w || 0) / H).toFixed(4)});
  });
  return {fondo: {color, forma: 'rect', w, h}, el: [{t: 'vec', x: 0, y: 0, d}, ...el]};
}
// bloque enderezado: el giro del INSERT se deshace alrededor de su punto de inserción
function disIns(D, e, color, w, h) {
  const g = -num(e, 50) * Math.PI / 180, x = num(e, 10), y = num(e, 20), co = Math.cos(g), si = Math.sin(g);
  return disVec(D, [e], [co, si, -si, co, x - co * x + si * y, y - si * x - co * y], color, w, h);
}
// color de fondo de un bloque de informativa: el relleno visible más grande que tenga
function colorBloque(D, n) {
  const b = D.blocks.get(n); if (!b) return null;
  let mejor = null, area = 0;
  for (const x of b.ents) { if (x.tipo !== 'HATCH' || invisible(x)) continue; const c = cajaEnt(D, x), col = colorDe(x); if (!c || !col) continue; const ar = (c[2] - c[0]) * (c[3] - c[1]); if (ar > area) { area = ar; mejor = col; } }
  return mejor;
}

/* ---------------- láminas en planta dibujadas al costado de la planilla ---------------- */
const hexRGB = v => '#' + (v & 0xffffff).toString(16).padStart(6, '0');
function aciHex(a) { if (a === 7 || a === 255) return '#000000'; if (!window.ACI_RGB || a < 1 || a > 255) return '#000000'; return '#' + window.ACI_RGB.substr((a - 1) * 6, 6); }
// color de una entidad: propio, de la capa, o del bloque que la contiene
function colorEnt(D, e, padre) {
  const tc = val(e, 420); if (tc !== undefined) return hexRGB(+tc);
  const a = num(e, 62, 256), ly = val(e, 8, '0');
  if (a === 0) return padre || '#000000';
  if (a === 256) { if (ly === '0' && padre) return padre; const L = D.capas && D.capas.get(ly); return L ? (L.tc != null ? hexRGB(L.tc) : aciHex(L.c)) : '#000000'; }
  return aciHex(a);
}
const capaVisible = (D, e) => { const L = D.capas && D.capas.get(val(e, 8, '0')); return !L || (!L.off && !L.frz); };
// matriz afín [a, b, c, d, e, f]: (x, y) -> (a x + c y + e, b x + d y + f)
const mult = (M, N) => [M[0] * N[0] + M[2] * N[1], M[1] * N[0] + M[3] * N[1], M[0] * N[2] + M[2] * N[3], M[1] * N[2] + M[3] * N[3], M[0] * N[4] + M[2] * N[5] + M[4], M[1] * N[4] + M[3] * N[5] + M[5]];
const apl = (M, [x, y]) => [M[0] * x + M[2] * y + M[4], M[1] * x + M[3] * y + M[5]];
function matIns(e, b) {
  const sx = num(e, 41, 1), sy = num(e, 42, 1), a = num(e, 50) * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), ix = num(e, 10), iy = num(e, 20);
  return mult([ca, sa, -sa, ca, ix, iy], [sx, 0, 0, sy, -b.bx * sx, -b.by * sy]);
}
const arcoPts = (x, y, r, a0, a1, n) => { if (a1 < a0) a1 += 360; const m = n || Math.max(6, Math.ceil((a1 - a0) / 10)), o = []; for (let i = 0; i <= m; i++) { const a = (a0 + (a1 - a0) * i / m) * Math.PI / 180; o.push([x + r * Math.cos(a), y + r * Math.sin(a)]); } return o; };
// vértices de una polilínea con curvas (bulge)
function conBulge(vs, cerrada) {
  const out = []; const n = vs.length;
  for (let i = 0; i < n; i++) {
    const [x1, y1, b] = vs[i]; out.push([x1, y1]);
    if (!b || (!cerrada && i === n - 1)) continue;
    const [x2, y2] = vs[(i + 1) % n], th = 4 * Math.atan(b), dx = x2 - x1, dy = y2 - y1, c = Math.hypot(dx, dy); if (!c) continue;
    const r = c / (2 * Math.sin(th / 2)), mx = (x1 + x2) / 2, my = (y1 + y2) / 2, h = r * Math.cos(th / 2), cx = mx - h * dy / c, cy = my + h * dx / c;
    const a1 = Math.atan2(y1 - cy, x1 - cx), m = Math.max(2, Math.ceil(Math.abs(th) / 0.17));
    for (let k = 1; k < m; k++) { const a = a1 + th * k / m; out.push([cx + Math.abs(r) * Math.cos(a), cy + Math.abs(r) * Math.sin(a)]); }
  }
  return out;
}
function anillosHatch(e) {
  const T = e.t, rings = []; let i = T.findIndex(p => p[0] === 91); if (i < 0) return rings;
  const nb = +T[i][1]; i++;
  for (let b = 0; b < nb && i < T.length; b++) {
    while (i < T.length && T[i][0] !== 92) i++; if (i >= T.length) break;
    const fl = +T[i][1]; i++;
    if (fl & 2) {   // polilínea
      let hasB = 0, n = 0; while (i < T.length && T[i][0] !== 93) { if (T[i][0] === 72) hasB = +T[i][1]; i++; } n = +T[i][1]; i++;
      const vs = []; for (let k = 0; k < n && i < T.length; k++) { let x = 0, y = 0, bb = 0; if (T[i][0] === 10) { x = +T[i][1]; i++; } if (T[i][0] === 20) { y = +T[i][1]; i++; } if (hasB && T[i] && T[i][0] === 42) { bb = +T[i][1]; i++; } vs.push([x, y, bb]); }
      rings.push(conBulge(vs, true));
    } else {
      while (i < T.length && T[i][0] !== 93) i++; const ne = +T[i][1]; i++; const r = [];
      for (let k = 0; k < ne && i < T.length; k++) {
        while (i < T.length && T[i][0] !== 72) i++; const ty = +T[i][1]; i++;
        const g = {}; while (i < T.length && ![72, 97, 92, 75, 98].includes(T[i][0])) { const c = T[i][0]; if (!(c in g)) g[c] = []; g[c].push(+T[i][1]); i++; }
        const v = c => (g[c] || [0])[0];
        if (ty === 1) r.push([v(10), v(20)], [v(11), v(21)]);
        else if (ty === 2) { let a0 = v(50), a1 = v(51); const ccw = (g[73] || [1])[0]; let p = arcoPts(v(10), v(20), v(40), a0, a1); if (!ccw) p = arcoPts(v(10), v(20), v(40), 360 - a1, 360 - a0).map(([x, y]) => [x, 2 * v(20) - y]).reverse(); r.push(...p); }
        else if (ty === 3) { const R = Math.hypot(v(11), v(21)), rr = R * v(40), a = Math.atan2(v(21), v(11)); for (let q = 0; q <= 24; q++) { const t = (v(50) + (v(51) - v(50)) * q / 24) * Math.PI / 180, x = R * Math.cos(t), y = rr * Math.sin(t); r.push([v(10) + x * Math.cos(a) - y * Math.sin(a), v(20) + x * Math.sin(a) + y * Math.cos(a)]); } }
        else (g[10] || []).forEach((x, q) => r.push([x, g[20][q]]));
        if (T[i] && T[i][0] === 97) { i++; }
      }
      if (r.length > 2) rings.push(r);
    }
  }
  return rings;
}
// dibujo vectorial (en coordenadas del modelo) de una lista de entidades; los bloques se abren
function vectores(D, ents, M, padre, out, prof = 0) {
  if (prof > 6) return out;
  for (const e of ents) {
    if (invisible(e) || !capaVisible(D, e)) continue;
    const T = e.tipo, col = colorEnt(D, e, padre), lw = num(e, 370, -1), w = lw > 0 ? lw / 100 : 0;
    const P = ps => ps.map(p => apl(M, p));
    if (T === 'LINE') out.push({k: 'lin', pts: P([[num(e, 10), num(e, 20)], [num(e, 11), num(e, 21)]]), c: col, w});
    else if (T === 'LWPOLYLINE') {
      const xs = todos(e, 10), ys = todos(e, 20), bs = []; let k = -1; e.t.forEach(([c, v]) => { if (c === 10) { k++; bs[k] = 0; } else if (c === 42) bs[k] = +v; });
      const cer = (num(e, 70) & 1) === 1, pts = conBulge(xs.map((x, q) => [+x, +ys[q], bs[q] || 0]), cer); if (cer && pts.length) pts.push(pts[0]);
      const ancho = num(e, 43, 0) || num(e, 40, 0);
      out.push({k: 'lin', pts: P(pts), c: col, w: ancho ? ancho * Math.hypot(M[0], M[1]) : w});
    } else if (T === 'POLYLINE') {
      const vs = (e.sub || []).map(v => [num(v, 10), num(v, 20), num(v, 42)]), cer = (num(e, 70) & 1) === 1, pts = conBulge(vs, cer); if (cer && pts.length) pts.push(pts[0]);
      out.push({k: 'lin', pts: P(pts), c: col, w: num(e, 40, 0) * Math.hypot(M[0], M[1]) || w});
    } else if (T === 'CIRCLE') out.push({k: 'lin', pts: P(arcoPts(num(e, 10), num(e, 20), num(e, 40), 0, 360, 36)), c: col, w});
    else if (T === 'ARC') out.push({k: 'lin', pts: P(arcoPts(num(e, 10), num(e, 20), num(e, 40), num(e, 50), num(e, 51))), c: col, w});
    else if (T === 'SOLID' || T === 'TRACE') { const q = [[num(e, 10), num(e, 20)], [num(e, 11), num(e, 21)], [num(e, 13), num(e, 23)], [num(e, 12), num(e, 22)]]; out.push({k: 'pol', rings: [P(q)], c: col}); }
    else if (T === 'HATCH') { const rs = anillosHatch(e).map(P).filter(r => r.length > 2); if (rs.length) out.push({k: 'pol', rings: rs, c: col}); }
    else if (T === 'SPLINE') { const xs = todos(e, 11).length ? todos(e, 11) : todos(e, 10), ys = todos(e, 11).length ? todos(e, 21) : todos(e, 20); out.push({k: 'lin', pts: P(xs.map((x, q) => [+x, +ys[q]])), c: col, w}); }
    else if (T === 'TEXT' || T === 'ATTRIB' || T === 'MTEXT') {
      let t = T === 'ATTRIB' ? textoAtr(e) : textoDe(e); if (!t || (T === 'ATTRIB' && (num(e, 70) & 1))) continue;
      if (T === 'MTEXT') { const k101 = e.t.findIndex(p => p[0] === 101); if (k101 > 0) e.t = e.t.slice(0, k101); }   // sin el objeto incrustado (trae otros códigos 10 y 11)
      const h = num(e, 40, 2.5), al72 = num(e, 72), al73 = num(e, 73), usa11 = T !== 'MTEXT' && (al72 || al73);
      let p = usa11 ? [num(e, 11), num(e, 21)] : [num(e, 10), num(e, 20)];
      const h0 = num(e, 40, 2.5);
      let rot = T === 'MTEXT' ? num(e, 50) * 180 / Math.PI : num(e, 50);   // en MTEXT el giro va en radianes
      if (T === 'MTEXT' && val(e, 11) !== undefined && !+val(e, 50)) rot = Math.atan2(num(e, 21), num(e, 11)) * 180 / Math.PI;
      if (T === 'MTEXT' && num(e, 41) > 0) {   // el MTEXT se corta en renglones según el ancho de su recuadro
        const max = Math.max(4, Math.floor(num(e, 41) / (h0 * 0.55)));
        t = t.split('\n').flatMap(l => { const o = []; let c = ''; for (const w of l.split(' ')) { if (c && (c + ' ' + w).length > max) { o.push(c); c = w; } else c = c ? c + ' ' + w : w; } o.push(c); return o; }).join('\n');
      }
      let al = 'l', va = 'b';
      if (T === 'MTEXT') { const at = num(e, 71, 1); al = ['l', 'c', 'r'][(at - 1) % 3]; va = ['t', 'm', 'b'][Math.floor((at - 1) / 3)]; }
      else { al = {0: 'l', 1: 'c', 2: 'r', 4: 'c'}[al72] || 'l'; va = al72 === 4 ? 'm' : ({0: 'b', 1: 'b', 2: 'm', 3: 't'}[al73] || 'b'); }
      const pp = apl(M, p), k = Math.hypot(M[0], M[1]), rotM = Math.atan2(M[1], M[0]) * 180 / Math.PI;
      out.push({k: 'txt', x: pp[0], y: pp[1], txt: t, h: h * k, c: col, al, va, rot: rot + rotM});
    } else if (T === 'INSERT' || T === 'DIMENSION') {
      const b = D.blocks.get(val(e, 2)); if (!b) continue;
      const N = T === 'DIMENSION' ? M : mult(M, matIns(e, b));
      vectores(D, b.ents, N, col === '#000000' && num(e, 62, 256) === 256 ? padre : col, out, prof + 1);
      if (T === 'INSERT') (e.sub || []).forEach(a => vectores(D, [a], M, col, out, prof + 1));
    }
  }
  return out;
}
const POSTES = /SE[ÑN]AL 1 Y 2 POSTES/i;
// grupos de dibujos al costado de la planilla -> láminas en planta, cada una en su lugar de la planilla
function laminas(D, ents, x0, s, filas, rowH, sinPlanilla = false) {
  const fuera = [];
  for (const e of ents) {
    if (e.tipo === 'VIEWPORT') continue;
    const c = cajaEnt(D, e); if (!c) continue;
    const cx = (c[0] + c[2]) / 2; if (c[2] - c[0] > 600 * s || c[3] - c[1] > 600 * s) continue;
    if (!sinPlanilla && cx > x0 - 5 * s && cx < x0 + 200 * s) continue;   // la planilla
    if (!sinPlanilla && Math.abs(cx - (x0 + 95 * s)) > 2000 * s) continue;  // lejos: otra cosa
    fuera.push({e, c});
  }
  // agrupar por cercanía
  const g = fuera.map((_, i) => i), raiz = i => g[i] === i ? i : (g[i] = raiz(g[i])), m = 12 * s;
  for (let i = 0; i < fuera.length; i++) for (let j = i + 1; j < fuera.length; j++) {
    const a = fuera[i].c, b = fuera[j].c;
    if (a[0] - m <= b[2] && b[0] - m <= a[2] && a[1] - m <= b[3] && b[1] - m <= a[3]) g[raiz(i)] = raiz(j);
  }
  const grupos = new Map(); fuera.forEach((o, i) => { const r = raiz(i); if (!grupos.has(r)) grupos.set(r, []); grupos.get(r).push(o); });
  const out = [];
  for (const gr of grupos.values()) {
    if (gr.length < 12) continue;
    // marco de la lámina (rectángulo de 190 x ~250, el área de dibujo de la hoja): manda la ubicación y no se dibuja
    const marco = gr.find(o => (o.e.tipo === 'LWPOLYLINE' || o.e.tipo === 'POLYLINE') && Math.abs((o.c[2] - o.c[0]) / s - 190) < 4 && Math.abs((o.c[3] - o.c[1]) / s - 248) < 10);
    if (marco) gr.splice(gr.indexOf(marco), 1);
    const C = marco ? marco.c : cajaPts(gr.flatMap(o => esquinas(o.c))); const bw = C[2] - C[0], bh = C[3] - C[1];
    if (bw < 40 * s || bh < 60 * s) continue;
    // de modelo a la hoja (mm): entra en el área de dibujo (190 x 244), centrado
    const k = Math.min(1 / s, (marco ? 190 : 188) / bw, (marco ? 244 : 242) / bh), ox = 10 + (190 - bw * k) / 2, oy = 10 + (244 - bh * k) / 2;
    const Mp = [k, 0, 0, -k, ox - C[0] * k, oy + C[3] * k];
    const el = [], saltar = new Set();
    // informativas dibujadas a mano (rectángulo azul o verde con textos): pasan a ser señales editables
    for (const o of gr) {
      if (o.e.tipo !== 'HATCH') continue;
      const col = colorDe(o.e), w = (o.c[2] - o.c[0]) / s, h = (o.c[3] - o.c[1]) / s; if (!col || w < 6 || h < 3 || w > 60 || h > 60) continue;
      const den = gr.filter(t => (t.e.tipo === 'MTEXT' || t.e.tipo === 'TEXT') && !saltar.has(t.e)).filter(t => { const tx = num(t.e, 10), ty = num(t.e, 20); return tx >= o.c[0] - 1 && tx <= o.c[2] + 1 && ty >= o.c[1] - 1 && ty <= o.c[3] + 1; });
      if (!den.length) continue;
      const bh = o.c[3] - o.c[1], cyR = (o.c[1] + o.c[3]) / 2, ancho = 1.8, alto = +(ancho * h / w).toFixed(2);
      const els = den.sort((a, b) => num(b.e, 20) - num(a.e, 20)).flatMap(t => { const ls = textoDe(t.e).split('\n'), pc = puntos(t.e), ym = pc.length ? (pc[0][1] + pc[1][1]) / 2 : num(t.e, 20), th = num(t.e, 40, 2); return ls.map((l, i) => ({t: 'txt', txt: l, x: 0, y: +(((cyR - ym) / bh + (i - (ls.length - 1) / 2) * th * 1.6 / bh) * alto).toFixed(3), h: +Math.max(0.05, th / bh * alto * 0.85).toFixed(3)})); });
      const [px, py] = apl(Mp, [(o.c[0] + o.c[2]) / 2, cyR]);
      // lo que está dibujado adentro (rotonda, flechas, ruteros) va también, tal cual
      const adentro = gr.filter(t => t !== o && !saltar.has(t.e) && t.e.tipo !== 'MTEXT' && t.e.tipo !== 'TEXT' && t.c[0] >= o.c[0] - 0.5 && t.c[2] <= o.c[2] + 0.5 && t.c[1] >= o.c[1] - 0.5 && t.c[3] <= o.c[3] + 0.5);
      let dis = {fondo: {color: col, forma: 'rect', w: ancho, h: alto}, el: els};
      if (adentro.length) { const dv = disVec(D, [o.e, ...adentro.map(t => t.e), ...den.map(t => t.e)], [1, 0, 0, 1, 0, 0], col, ancho, alto); if (dv) dis = dv; }
      el.push({t: 'sen', x: +px.toFixed(2), y: +py.toFixed(2), tam: +(Math.max(o.c[2] - o.c[0], o.c[3] - o.c[1]) * k).toFixed(2), cod: 'INF', val: '', pic: null, lay: {dis}, est: '', ley: '', rot: 0, esp: false});
      saltar.add(o.e); den.forEach(t => saltar.add(t.e)); adentro.forEach(t => saltar.add(t.e));
      // el borde del rectángulo (polilínea del mismo tamaño) tampoco se dibuja aparte
      gr.forEach(t => { if ((t.e.tipo === 'LWPOLYLINE' || t.e.tipo === 'HATCH') && Math.abs(t.c[0] - o.c[0]) < 1.2 * s && Math.abs(t.c[2] - o.c[2]) < 1.2 * s && Math.abs(t.c[1] - o.c[1]) < 1.2 * s && Math.abs(t.c[3] - o.c[3]) < 1.2 * s) saltar.add(t.e); });
    }
    for (const {e, c} of gr) {
      if (saltar.has(e)) continue;
      // fuera del marco (ej. el título de la hoja encima): no se dibuja
      if (marco && ((c[0] + c[2]) / 2 < C[0] || (c[0] + c[2]) / 2 > C[2] || (c[1] + c[3]) / 2 < C[1] || (c[1] + c[3]) / 2 > C[3])) continue;
      if (e.tipo === 'INSERT') {
        const n = val(e, 2, ''), ef = nombreEf(D, n), cx = (c[0] + c[2]) / 2, cy = (c[1] + c[3]) / 2, [px, py] = apl(Mp, [cx, cy]);
        if (POSTES.test(ef)) { const st = estadoVis(D, n, ef); el.push({t: 'poste', x: +px.toFixed(2), y: +py.toFixed(2), n: st && /2/.test(st.nom) ? 2 : 1, rot: -num(e, 50), c: colorEnt(D, e)}); continue; }
        const sn = senalDe(D, e);
        if (sn && !sn.desconocida && sn.cod && sen0(sn.cod)) {
          const vec = sn.lay && sn.lay.dis && sn.lay.dis.el.some(x => x.t === 'vec'), rI = vec ? ((Math.round(-num(e, 50) / 90) * 90) % 360 + 360) % 360 : 0;
          el.push({t: 'sen', x: +px.toFixed(2), y: +py.toFixed(2), tam: +(Math.max(c[2] - c[0], c[3] - c[1]) * k).toFixed(2), cod: sn.cod, val: sn.val || '', pic: sn.pic || null, lay: sn.lay, est: sn.est || '', ley: sn.ley || '', rot: rI, esp: false});
          continue;
        }
      }
      for (const v of vectores(D, [e], Mp, null, [])) {
        if (v.k === 'lin') el.push({t: 'lin', pts: v.pts.map(p => p.map(q => +q.toFixed(2))), c: v.c, w: +(v.w * (v.w > 3 ? 1 : 1)).toFixed(2)});
        else if (v.k === 'pol') el.push({t: 'pol', rings: v.rings.map(r => r.map(p => p.map(q => +q.toFixed(2)))), c: v.c});
        else if (v.k === 'txt') el.push({t: 'txt', x: +v.x.toFixed(2), y: +v.y.toFixed(2), txt: v.txt, h: +v.h.toFixed(2), c: v.c, al: v.al, va: v.va, rot: +(-v.rot).toFixed(1)});
      }
    }
    // Km de cada señal de la lámina: el número de progresiva escrito al lado (ej. 138.250); lado según el eje de la ruta
    const kmTx = el.filter(x => x.t === 'txt' && /^\s*\d{1,3}[.,]\d{3}\s*$/.test(x.txt));
    const verticales = el.filter(x => x.t === 'lin' && x.pts.length >= 2 && Math.abs(x.pts[0][0] - x.pts[x.pts.length - 1][0]) < 3 && Math.abs(x.pts[0][1] - x.pts[x.pts.length - 1][1]) > 120);
    const ejeX = verticales.length ? verticales.reduce((a, x) => a + x.pts[0][0], 0) / verticales.length : 105;
    // calzada: rellenos grises grandes, o la franja entre las líneas largas de borde alrededor del eje
    const gris = c => { const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(c || ''); if (!m) return false; const r = parseInt(m[1], 16), g = parseInt(m[2], 16), b = parseInt(m[3], 16); return Math.abs(r - g) < 20 && Math.abs(g - b) < 20 && r > 90 && r < 200; };
    const calzadas = el.filter(x => x.t === 'pol' && gris(x.c)).filter(x => { const ps = x.rings.flat(), ys = ps.map(p => p[1]); return Math.max(...ys) - Math.min(...ys) > 40; });
    const bordes = verticales.map(x => x.pts[0][0]).filter(v => Math.abs(v - ejeX) < 25), bx0 = bordes.length > 1 ? Math.min(...bordes) : null, bx1 = bordes.length > 1 ? Math.max(...bordes) : null;
    const dentro = ([x, y], r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
    el.filter(x => x.t === 'sen').forEach(x => {
      // sobre la calzada: es demarcación (pintada en el pavimento), no una señal vertical de la planilla
      if (calzadas.some(p => p.rings.some(r => dentro([x.x, x.y], r))) || (bx0 != null && x.x > bx0 && x.x < bx1)) x.demarcacion = true;
      // el número suele estar al costado, a la misma altura; si no, el más cercano
      const c = kmTx.map(t => ({t, d: Math.hypot(t.x - x.x, (t.y - x.y) * 3)})).sort((a, b) => a.d - b.d)[0];
      const c2 = kmTx.map(t => ({t, d: Math.hypot(t.x - x.x, t.y - x.y)})).sort((a, b) => a.d - b.d)[0];
      if (c && c.d < 30) x.prog = c.t.txt.trim().replace(',', '.'); else if (c2 && c2.d < 40) x.prog = c2.t.txt.trim().replace(',', '.');
      x.lado = x.x < ejeX ? 'I' : 'D';
    });
    // señales sin progresiva escrita (ubicadas solo en planta): Km estimado por su altura en la lámina,
    // a partir de las que sí la tienen; queda como automático, así al moverla en el mapa se recalcula
    const conKm = el.filter(x => x.t === 'sen' && x.prog && !x.demarcacion).map(x => [x.y, +x.prog.replace(/^(\d+)\.(\d{3})$/, (m, a, b) => a * 1000 + +b)]).filter(p => isFinite(p[1]));
    if (conKm.length >= 2) {
      const n = conKm.length, my = conKm.reduce((a, p) => a + p[0], 0) / n, mk = conKm.reduce((a, p) => a + p[1], 0) / n;
      const sxx = conKm.reduce((a, p) => a + (p[0] - my) ** 2, 0), sxy = conKm.reduce((a, p) => a + (p[0] - my) * (p[1] - mk), 0), b = sxx ? sxy / sxx : 0;
      el.filter(x => x.t === 'sen' && !x.prog && !x.demarcacion).forEach(x => { const m = Math.max(0, Math.round(mk + b * (x.y - my))); x.prog = Math.floor(m / 1000) + '.' + String(m % 1000).padStart(3, '0'); x.kmAuto = true; });
    }
    // medidas escritas junto a las señales (ej. "2.40 x1.20"): cada una va a la señal más cercana
    const senL = el.filter(x => x.t === 'sen' && /^(INF|E-|R-00|I-)/.test(x.cod));   // solo las pantallas llevan medida
    el.filter(x => x.t === 'txt' && MEDIDA.test(x.txt)).forEach(t => {
      const c = senL.map(x => ({x, d: Math.hypot(t.x - x.x, t.y - x.y)})).sort((a, b) => a.d - b.d)[0];
      if (c && c.d < 35) c.x.med = medNorm(t.txt);
    });
    // blanco (color 7 de AutoCAD) sobre la hoja blanca: va en negro, salvo encima de un relleno de color (bordes y textos de carteles)
    const blanco = c => /^#?f{6}$/i.test(c || '');
    const fondos = el.filter(x => x.t === 'pol' && !blanco(x.c));
    const sobreColor = ([x, y]) => fondos.some(p => p.rings.some(r => dentro([x, y], r)));
    el.forEach(x => {
      if (!blanco(x.c)) return;
      if (x.t === 'lin') { const m = x.pts[Math.floor(x.pts.length / 2)]; if (!sobreColor(m) && !sobreColor(x.pts[0])) x.c = '#000000'; }
      else if (x.t === 'txt' && !sobreColor([x.x, x.y])) x.c = '#000000';
    });
    // los rellenos van abajo de las líneas, y estas abajo de textos y señales
    const ord = {pol: 0, lin: 1, poste: 2, txt: 3, sen: 4};
    el.sort((a, b) => ord[a.t] - ord[b.t]);
    // lugar en la planilla: después de la última fila que está más arriba que la lámina
    const arriba = filas.filter(f => f.y > C[3] - rowH * 0.3), prev = arriba.length ? arriba[arriba.length - 1] : null;
    const kms = gr.filter(o => o.e.tipo === 'MTEXT' || o.e.tipo === 'TEXT').map(o => /(\d{1,3})[.,](\d{3})/.exec(textoDe(o.e))).filter(Boolean).map(m => +m[1] * 1000 + +m[2]);
    const t = gr.map(o => o.e.tipo === 'MTEXT' || o.e.tipo === 'TEXT' ? textoDe(o.e) : '').join(' ');
    const cods = el.filter(x => x.t === 'sen').map(x => x.cod + ' ' + (x.val || ''));
    const titulo = (t.match(/(ESQUEMA[^\n]{0,30}|L[ÁA]MINA TIPO[^\n]{0,30})/i) || [])[1];
    const nom = titulo ? titulo.replace(/\s+-\s+A4.*$/i, '').trim() : cods.some(c => /CARRIL ADICIONAL/.test(c)) ? 'Carril adicional (tercer carril)' : /escuela/i.test(t) || cods.some(c => /^(E-DE|P-32)/.test(c)) ? 'Escuela' : /puente|A°|arroyo/i.test(t) || cods.some(c => /^P-22|PUENTE/.test(c)) ? 'Puente angosto' : 'Lámina en planta';
    // más arriba que toda la planilla: va al principio (antes de la primera fila)
    const primera = !prev && filas.length ? filas[0].km : null;
    out.push({nombre: nom, km: kms.length ? Math.min(...kms) : null, tras: prev ? prev.km : null, antes: primera, el, _y: C[3]});
  }
  return out.sort((a, b) => b._y - a._y).map(({_y, ...l}) => l);
}
const sen0 = cod => !window.APP || !window.APP.sen || window.APP.sen(cod).g !== 'X';

// solo láminas (un DXF con láminas tipo dibujadas, sin planilla): cada una con su marco
function leerLaminas(txt) {
  const D = leerDXF(txt);
  return laminas(D, D.ents, 0, 1, [], 17, true).map(l => ({nombre: l.nombre, el: l.el}));
}
window.IMPORTAR_DXF = {leerLaminas, leer, leerDXF, _int: {estadoVis, nombreEf, espejada, cajaEnt, senalDe, puntos, cajaBloque}};
})();
