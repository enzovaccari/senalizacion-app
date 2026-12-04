/* Láminas en planta (escuela rural, puente angosto, carril adicional, notas, empalmes…).
   Cada lámina es una hoja A4 con el rótulo del proyecto y un dibujo 100 % editable (mm de la hoja, y hacia abajo):
     lin  {pts, w, c, dash}           línea / polilínea
     pol  {rings, c}                  relleno (con huecos)
     txt  {x, y, txt, h, c, al, va, rot, b}
     sen  {x, y, tam, cod, val, pic, lay, rot, esp, est, ley}   señal del catálogo (tam = lado mayor en mm)
     poste {x, y, n, rot, c}          símbolo de poste (1 o 2)
     cota {x, y0, y1, txt, c}         cota vertical con su texto
   La lámina va intercalada en la planilla en su progresiva (lam.km, o después de la fila lam.tras). */
(function () {
'use strict';
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const r2 = v => Math.round(v * 100) / 100;
const clon = o => JSON.parse(JSON.stringify(o));
const A = () => window.APP;
const AREA = {x0: 10, y0: 10, x1: 200, y1: 254};   // área de dibujo (arriba del rótulo)

/* ---------- primitivas de dibujo de cada elemento ---------- */
function itDe(e) { return {cod: e.cod, val: e.val || '', pic: e.pic || null, lay: e.est === 'R' ? {...(e.lay || {}), gris: true} : e.lay, rot: e.rot || 0, esp: !!e.esp, lado: 'I', ley: '', est: ''}; }
// caja de imagen de una señal (para PNG): centro del dibujo en (e.x, e.y)
function cajaSen(e) {
  const c = A().celdaSuelta(itDe(e), e.tam || 12), S = window.DIBUJO.SPAN(e.rot || 0), sz = S * c.k;
  return {c, sz, ix: e.x + c.cx - sz / 2, iy: e.y + c.cy - sz / 2, vx: e.x + c.vx, vy: e.y + c.vy, vw: c.vw, vh: c.vh};
}
function prims(e) {
  const P = [];
  if (e.t === 'lin') P.push({k: 'line', pts: e.pts, w: e.w || 0.18, c: e.c || '#000', dash: e.dash});
  else if (e.t === 'pol') P.push({k: 'poly', rings: e.rings, c: e.c || '#888'});
  else if (e.t === 'txt') P.push({k: 'text', ...e});
  else if (e.t === 'sen') {
    P.push({k: 'sen', e});
    const b = cajaSen(e);
    if (e.est) P.push({k: 'text', x: b.vx + b.vw + 0.5, y: b.vy + 1.2, txt: e.est, h: 2.2, c: '#0000ff', al: 'l', va: 'm'});
    if (e.ley) { const ls = String(e.ley).split('\n'); ls.forEach((l, i) => P.push({k: 'text', x: b.vx - 1, y: e.y + (i - (ls.length - 1) / 2) * 3, txt: l, h: 1.9, c: '#000', al: 'r', va: 'm'})); }
  } else if (e.t === 'poste') {
    const n = e.n === 2 ? 2 : 1, L = n === 2 ? 12 : 7, a = (e.rot || 0) * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
    const T = (x, y) => [e.x + x * ca - y * sa, e.y + x * sa + y * ca], c = e.c || '#0000ff';
    P.push({k: 'line', pts: [T(-L / 2, 0.6), T(L / 2, 0.6)], w: 0.3, c});
    const xs = n === 2 ? [-2.2, 2.2] : [0]; xs.forEach(x => P.push({k: 'circ', x: T(x, -0.3)[0], y: T(x, -0.3)[1], r: 0.75, c, w: 0.25}));
  } else if (e.t === 'cota') {
    const c = e.c || '#0000ff', x = e.x, a = Math.min(e.y0, e.y1), b = Math.max(e.y0, e.y1), ex = 5, fl = Math.min(1.8, (b - a) / 3);
    P.push({k: 'line', pts: [[x - ex, a], [x + ex, a]], w: 0.2, c}, {k: 'line', pts: [[x - ex, b], [x + ex, b]], w: 0.2, c}, {k: 'line', pts: [[x, a], [x, b]], w: 0.2, c});
    P.push({k: 'poly', rings: [[[x, a], [x - 0.6, a + fl], [x + 0.6, a + fl]]], c}, {k: 'poly', rings: [[[x, b], [x - 0.6, b - fl], [x + 0.6, b - fl]]], c});
    if (e.txt) P.push(e.vert ? {k: 'text', x: x - 1.2, y: (a + b) / 2, txt: e.txt, h: e.h || 2.4, c, al: 'c', va: 'b', rot: -90} : {k: 'text', x: x - 1.5, y: (a + b) / 2, txt: e.txt, h: e.h || 2.4, c, al: 'r', va: 'm'});
  }
  return P;
}
// caja de un elemento (para elegir y para los tiradores)
function caja(e) {
  if (e.t === 'sen') { const b = cajaSen(e); return [b.vx, b.vy, b.vx + b.vw, b.vy + b.vh]; }
  if (e.t === 'txt') { const ls = String(e.txt).split('\n'), w = Math.max(...ls.map(l => l.length)) * e.h * 0.62, h = ls.length * e.h * 1.6, x = e.al === 'c' ? e.x - w / 2 : e.al === 'r' ? e.x - w : e.x, y = e.va === 't' ? e.y : e.va === 'm' ? e.y - h / 2 : e.y - h; return [x, y, x + w, y + h]; }
  if (e.t === 'cota') return [e.x - 5, Math.min(e.y0, e.y1), e.x + 5, Math.max(e.y0, e.y1)];
  if (e.t === 'poste') return [e.x - 6.5, e.y - 1.5, e.x + 6.5, e.y + 1.5];
  const ps = e.t === 'lin' ? e.pts : (e.rings || []).flat(); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  ps.forEach(([x, y]) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); });
  return [x0, y0, x1, y1];
}
function mover(e, dx, dy) {
  if (e.pts) e.pts = e.pts.map(([x, y]) => [r2(x + dx), r2(y + dy)]);
  if (e.rings) e.rings = e.rings.map(r => r.map(([x, y]) => [r2(x + dx), r2(y + dy)]));
  if (e.x != null) e.x = r2(e.x + dx);
  if (e.y != null) e.y = r2(e.y + dy);
  if (e.y0 != null) { e.y0 = r2(e.y0 + dy); e.y1 = r2(e.y1 + dy); }
}

/* ---------- SVG ---------- */
const pngCache = new Map();
function png(e) {
  const k = JSON.stringify([e.cod, e.val, e.pic, e.lay, e.rot, e.esp, e.est === 'R']);
  if (!pngCache.has(k)) { const s = A().sen(e.cod), it = itDe(e), d = window.DIBUJO.pngSen(s, it.val, false, it.pic ? {...A().sen(it.pic), _esp: it.esp} : null, it.lay, it.rot); if (!window.DIBUJO.letraLista()) return d; pngCache.set(k, d); if (pngCache.size > 300) pngCache.delete(pngCache.keys().next().value); }
  return pngCache.get(k);
}
function svgTexto(p) {
  const ls = String(p.txt).split('\n'), fs = p.h * 1.38, paso = p.h * 1.62, va = p.va || 'b';
  const y0 = va === 't' ? p.y + p.h : va === 'm' ? p.y - (ls.length - 1) * paso / 2 + p.h / 2 : p.y - (ls.length - 1) * paso;
  const an = {l: 'start', c: 'middle', r: 'end'}[p.al || 'l'];
  return `<text x="${p.x}" y="${r2(y0)}" font-family="Arial,Helvetica,sans-serif" font-size="${r2(fs)}" ${p.b ? 'font-weight="bold"' : ''} fill="${p.c || '#000'}" text-anchor="${an}"${p.rot ? ` transform="rotate(${p.rot} ${p.x} ${p.y})"` : ''}>${ls.map((l, i) => `<tspan x="${p.x}" y="${r2(y0 + i * paso)}">${esc(l)}</tspan>`).join('')}</text>`;
}
function svgPrim(p) {
  if (p.k === 'line') return `<polyline points="${p.pts.map(q => q.join(',')).join(' ')}" fill="none" stroke="${p.c}" stroke-width="${p.w}" stroke-linecap="round" stroke-linejoin="round"${p.dash ? ' stroke-dasharray="3 2"' : ''}/>`;
  if (p.k === 'poly') return `<path d="${p.rings.map(r => 'M' + r.map(q => q.join(',')).join('L') + 'Z').join('')}" fill="${p.c}" fill-rule="evenodd"/>`;
  if (p.k === 'circ') return `<circle cx="${p.x}" cy="${p.y}" r="${p.r}" fill="none" stroke="${p.c}" stroke-width="${p.w}"/>`;
  if (p.k === 'text') return svgTexto(p);
  if (p.k === 'sen') { const b = cajaSen(p.e); return `<image href="${png(p.e)}" x="${r2(b.ix)}" y="${r2(b.iy)}" width="${r2(b.sz)}" height="${r2(b.sz)}"/>`; }
  return '';
}
function rotuloSVG(lam) {
  const p = A().proy(), rb = A().cajaRotulo(p, '··');
  let s = `<rect x="${rb.fill[0]}" y="${rb.fill[1]}" width="${rb.fill[2]}" height="${rb.fill[3]}" fill="#dcdcdc"/>`;
  s += rb.lines.map(l => `<line x1="${l[0]}" y1="${l[1]}" x2="${l[2]}" y2="${l[3]}" stroke="#000" stroke-width="0.3"/>`).join('');
  s += rb.txt.map(t => svgTexto({x: t.x, y: t.y, txt: t.txt, h: t.s * 0.72, c: t.color || '#000', al: t.al, va: 'm', b: t.bold})).join('');
  return s;
}
function svg(lam, op = {}) {
  const els = lam.el.map((e, i) => {
    const ps = prims(e).map(svgPrim).join('');
    if (!op.edit) return ps;
    const hit = e.t === 'lin' ? `<polyline points="${e.pts.map(q => q.join(',')).join(' ')}" fill="none" stroke="transparent" stroke-width="3"/>` : '';
    return `<g data-i="${i}">${ps}${hit}</g>`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 210 297" ${op.id ? `id="${op.id}"` : ''} style="background:#fff;${op.style || ''}"><rect x="0.5" y="0.5" width="209" height="296" fill="#fff" stroke="#999" stroke-width="0.4"/>${els}${op.rotulo === false ? '' : rotuloSVG(lam)}${op.extra || ''}</svg>`;
}

/* ---------- PDF (jsPDF) ---------- */
function pdf(doc, lam, T) {
  for (const e of lam.el) for (const p of prims(e)) {
    if (p.k === 'line') {
      doc.setDrawColor(p.c); doc.setLineWidth(Math.max(0.1, p.w)); doc.setLineDashPattern(p.dash ? [3, 2] : [], 0);
      p.pts.forEach(([x, y], i) => i ? doc.lineTo(x, y) : doc.moveTo(x, y)); doc.stroke();
    } else if (p.k === 'poly') {
      doc.setFillColor(p.c);
      p.rings.forEach(r => { r.forEach(([x, y], i) => i ? doc.lineTo(x, y) : doc.moveTo(x, y)); doc.close(); });
      doc.fillEvenOdd();
    } else if (p.k === 'circ') { doc.setDrawColor(p.c); doc.setLineWidth(p.w); doc.setLineDashPattern([], 0); doc.circle(p.x, p.y, p.r, 'S'); }
    else if (p.k === 'text') {
      const ls = String(p.txt).split('\n'), paso = p.h * 1.62, va = p.va || 'b';
      doc.setFont('helvetica', p.b ? 'bold' : 'normal'); doc.setFontSize(p.h * 1.38 / 0.3528); doc.setTextColor(p.c || '#000');
      const a = -(p.rot || 0) * Math.PI / 180, dy0 = va === 't' ? p.h : va === 'm' ? -(ls.length - 1) * paso / 2 + p.h / 2 : -(ls.length - 1) * paso;
      ls.forEach((l, i) => { const d = dy0 + i * paso, x = p.x - d * Math.sin(a), y = p.y + d * Math.cos(a); doc.text(l, x, y, {align: {l: 'left', c: 'center', r: 'right'}[p.al || 'l'], angle: p.rot ? -p.rot : 0}); });
    } else if (p.k === 'sen') { const b = cajaSen(p.e); doc.addImage(png(p.e), 'PNG', b.ix, b.iy, b.sz, b.sz, undefined, 'FAST'); }
  }
  doc.setLineDashPattern([], 0); doc.setDrawColor(0); doc.setLineWidth(0.3); doc.setTextColor('#000');
}

/* ---------- lugar en la planilla ---------- */
// número de orden: después de la fila "tras" o antes de las filas de su Km
function orden(lam) {
  const pn = window.__app.progNum;
  if (lam.tras && !isNaN(pn(lam.tras))) return pn(lam.tras) + 0.25;
  const k = pn(lam.km); return isNaN(k) ? 1e12 : k - 0.25;
}

/* ---------- lista de láminas del proyecto ---------- */
let D = null, E = null;
const PLANT = () => [...(window.LAM_PLANTILLAS || []), ...((window.__app.DB.lamPlant) || [])];
function lista() {
  if (!D) {
    D = document.createElement('dialog'); D.id = 'dLams';
    D.innerHTML = `<div class="mh"><h3>Láminas en planta</h3><button class="ghost" data-close>Cerrar</button></div><div class="mb">
      <div class="hint" style="margin-bottom:10px">Escuelas, puentes, carriles adicionales, notas, empalmes… Cada lámina va intercalada en la planilla en su Km.</div>
      <div class="row" style="flex-wrap:wrap;gap:8px;margin-bottom:12px"><button class="ghost" id="lNueva">+ Lámina en blanco</button><button class="ghost" id="lPlant">+ Desde una plantilla</button><button class="ghost" id="lImp">⬆ Plantillas desde un DXF</button><input type="file" id="lImpF" accept=".dxf,*/*" hidden></div>
      <div id="lLista" class="lgrid"></div><div id="lPlants" style="display:none"><h4 style="margin:14px 0 6px">Elegí una plantilla</h4><div class="lgrid" id="lPlantG"></div></div></div>`;
    document.body.appendChild(D);
    const st = document.createElement('style');
    st.textContent = `.lgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}.lgrid .lc{border:1px solid var(--line);border-radius:12px;padding:6px;background:var(--bg);display:flex;flex-direction:column;gap:4px}
    .lgrid .lc svg{width:100%;height:auto;border-radius:6px}.lgrid .lc b{font-size:14px}.lgrid .lc span{font-size:12px;color:var(--mute)}.lgrid .lc .row{display:flex;gap:4px;flex-wrap:wrap}.lgrid .lc button{min-height:34px;padding:4px 8px;font-size:13px}
    #dLamEd{width:100vw;max-width:100vw;height:100vh;max-height:100vh;border-radius:0}#dLamEd .mb{max-height:none;padding:8px}
    .led{display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:10px;height:calc(100vh - 70px)}@media(max-width:800px){.led{grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1fr) 40vh}}
    .ledc{overflow:auto;background:#bbb;border-radius:10px;touch-action:none;position:relative}.ledc svg{display:block;margin:8px auto;box-shadow:0 2px 10px #0005}
    .ledp{overflow:auto;display:flex;flex-direction:column;gap:8px}.ledp label{font-size:12px;color:var(--mute);display:block}.ledp input,.ledp select,.ledp textarea{width:100%}
    .ledt{display:flex;flex-wrap:wrap;gap:6px}.ledt button{min-height:36px;padding:4px 10px;font-size:13px}.ledp .two{display:grid;grid-template-columns:1fr 1fr;gap:6px}`;
    document.head.appendChild(st);
    D.querySelector('[data-close]').onclick = () => D.close();
    $('#lNueva').onclick = () => { const l = nueva({nombre: 'Lámina en planta', el: []}); editar(l); };
    // un DXF con láminas tipo dibujadas (cada una en su marco de 190 x 250): quedan como plantillas
    $('#lImp').onclick = () => $('#lImpF').click();
    $('#lImpF').onchange = async ev => {
      const f = ev.target.files[0]; ev.target.value = ''; if (!f) return;
      A().toast('Leyendo el DXF…'); await new Promise(r => setTimeout(r, 50));
      try {
        const buf = await f.arrayBuffer(), cab = new TextDecoder('latin1').decode(buf.slice(0, 4000)), ver = (/\$ACADVER\s*\r?\n\s*1\s*\r?\n\s*AC(\d+)/.exec(cab) || [])[1] || '1032';
        const ls = window.IMPORTAR_DXF.leerLaminas(new TextDecoder(+ver >= 1021 ? 'utf-8' : 'windows-1252').decode(buf));
        if (!ls.length) { A().toast('No encontré láminas en ese DXF'); return; }
        const DB = window.__app.DB; (DB.lamPlant || (DB.lamPlant = [])).push(...ls); window.__app.save();
        A().toast(`${ls.length} plantilla${ls.length > 1 ? 's' : ''} agregada${ls.length > 1 ? 's' : ''}: ${ls.map(l => l.nombre).join(', ')}`);
        $('#lPlants').style.display = ''; dibPlantillas();
      } catch (err) { console.error(err); A().toast('No pude leer ese DXF'); }
    };
    $('#lPlant').onclick = () => { const v = $('#lPlants'); v.style.display = v.style.display === 'none' ? '' : 'none'; dibPlantillas(); };
  }
  dibLista(); D.showModal();
}
function proyLams() { const p = A().proy(); return p.laminas || (p.laminas = []); }
function nueva(base) {
  const l = {id: 'l' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), nombre: base.nombre || 'Lámina', km: base.km || '', tras: base.tras || '', el: clon(base.el || [])};
  proyLams().push(l); window.__app.save(); return l;
}
function dibLista() {
  const ls = proyLams().slice().sort((a, b) => orden(a) - orden(b));
  $('#lLista').innerHTML = ls.length ? ls.map(l => `<div class="lc">${svg(l)}<b>${esc(l.nombre)}</b><span>${l.km ? 'Km ' + esc(l.km) : l.tras ? 'después del Km ' + esc(l.tras) : 'sin Km: va al final'}</span>
    <div class="row"><button class="ghost" data-ed="${l.id}">Editar</button><button class="ghost" data-dup="${l.id}">Duplicar</button><button class="ghost" data-pl="${l.id}">Guardar como plantilla</button><button class="danger" data-del="${l.id}">Borrar</button></div></div>`).join('')
    : '<div class="empty" style="grid-column:1/-1"><b>Todavía no hay láminas</b>Agregá una en blanco o desde una plantilla (escuela, puente…).</div>';
  $('#lLista').onclick = async ev => {
    const b = ev.target.closest('button'); if (!b) return; const L = proyLams(), l = L.find(x => x.id === (b.dataset.ed || b.dataset.dup || b.dataset.pl || b.dataset.del)); if (!l) return;
    if (b.dataset.ed) editar(l);
    else if (b.dataset.dup) { nueva({...l, nombre: l.nombre + ' (copia)'}); dibLista(); }
    else if (b.dataset.pl) { const DB = window.__app.DB; (DB.lamPlant || (DB.lamPlant = [])).push({nombre: l.nombre, el: clon(l.el)}); window.__app.save(); A().toast('Plantilla guardada'); }
    else if (b.dataset.del) { if (!confirm(`¿Borrar la lámina "${l.nombre}"?`)) return; L.splice(L.indexOf(l), 1); window.__app.save(); dibLista(); }
  };
}
function dibPlantillas() {
  const P = PLANT();
  $('#lPlantG').innerHTML = P.length ? P.map((t, i) => `<div class="lc">${svg(t, {rotulo: false})}<b>${esc(t.nombre)}</b><div class="row"><button class="ghost" data-t="${i}">Usar</button></div></div>`).join('') : '<div class="hint">No hay plantillas todavía: importá un proyecto DXF con láminas tipo o guardá una lámina como plantilla.</div>';
  $('#lPlantG').onclick = ev => { const b = ev.target.closest('[data-t]'); if (!b) return; const l = nueva(P[+b.dataset.t]); $('#lPlants').style.display = 'none'; editar(l); };
}

/* ---------- editor ---------- */
let lam = null, sel = -1, zoom = 1, hist = [], drag = null;
const paso = () => { hist.push(JSON.stringify(lam.el)); if (hist.length > 80) hist.shift(); };
const CAMPOS = {
  txt: [['txt', 'Texto', 'area'], ['h', 'Altura de letra (mm)', 'n'], ['c', 'Color', 'col'], ['al', 'Alineación', 'sel', [['l', 'Izquierda'], ['c', 'Centro'], ['r', 'Derecha']]], ['rot', 'Giro (°)', 'n'], ['b', 'Negrita', 'b']],
  lin: [['w', 'Grosor (mm)', 'n'], ['c', 'Color', 'col'], ['dash', 'Discontinua', 'b']],
  pol: [['c', 'Color', 'col']],
  poste: [['n', 'Postes', 'sel', [['1', '1 poste'], ['2', '2 postes']]], ['rot', 'Giro (°)', 'n'], ['c', 'Color', 'col']],
  cota: [['txt', 'Texto (ej. 150m)', 't'], ['h', 'Altura de letra (mm)', 'n'], ['vert', 'Texto vertical', 'b'], ['c', 'Color', 'col']],
  sen: [['cod', 'Señal', 'cat'], ['prog', 'Km (para el mapa)', 't'], ['lado', 'Lado', 'sel', [['I', 'Izquierda'], ['D', 'Derecha'], ['LI', 'lat. Izq'], ['LD', 'lat. Der']]], ['val', 'Texto / número', 'area'], ['pic', 'Pictograma (pantallas en blanco)', 'pic'], ['med', 'Medidas (ej. 2.40 x 1.20)', 't'], ['tam', 'Tamaño (mm, lado mayor)', 'n'], ['rot', 'Giro (°)', 'n'], ['esp', 'Espejar pictograma', 'b'], ['est', 'Letra', 't'], ['ley', 'Texto al costado', 'area'], ['demarcacion', 'Demarcación en el pavimento (no va en la planilla ni en el mapa)', 'b']]
};
function editar(l) {
  lam = l; sel = -1; hist = []; zoom = Math.min(3, Math.max(1, (innerWidth > 800 ? innerWidth - 340 : innerWidth - 30) / 210 / 3.2));
  if (!E) armarEditor();
  $('#leNom').value = lam.nombre || ''; $('#leKm').value = lam.km || '';
  dibujar(); props(); E.showModal();
}
function armarEditor() {
  E = document.createElement('dialog'); E.id = 'dLamEd';
  E.innerHTML = `<div class="mh" style="flex-wrap:wrap;gap:6px"><input id="leNom" style="max-width:220px" placeholder="Nombre (ej. Escuela Nº 33)"><input id="leKm" style="max-width:120px" placeholder="Km (ej. 134.015)">
    <button class="ghost" id="leZm">−</button><button class="ghost" id="leZp">+</button><button class="ghost" id="leDes">Deshacer</button><button class="big" id="leOk" style="min-height:40px;padding:6px 16px">Listo</button></div>
    <div class="mb"><div class="led"><div class="ledc" id="leCan"></div><div class="ledp">
      <div class="ledt" id="leAdd"><button class="ghost" data-a="sen">+ Señal</button><button class="ghost" data-a="txt">+ Texto</button><button class="ghost" data-a="lin">+ Línea</button><button class="ghost" data-a="rect">+ Rectángulo</button><button class="ghost" data-a="poste">+ Poste</button><button class="ghost" data-a="cota">+ Cota</button><button class="ghost" data-a="ruta">+ Tramo de ruta</button></div>
      <div id="leProps"></div></div></div></div>`;
  document.body.appendChild(E);
  $('#leOk').onclick = () => { lam.nombre = $('#leNom').value.trim() || 'Lámina'; lam.km = $('#leKm').value.trim(); if (lam.km) lam.tras = ''; window.__app.save(); E.close(); if (D && D.open) dibLista(); if (window.__app.renderTabla) window.__app.renderTabla(); A().toast('Lámina guardada'); };
  $('#leZm').onclick = () => { zoom = Math.max(0.6, zoom / 1.3); dibujar(); };
  $('#leZp').onclick = () => { zoom = Math.min(12, zoom * 1.3); dibujar(); };
  $('#leDes').onclick = () => { const s = hist.pop(); if (s) { lam.el = JSON.parse(s); sel = -1; dibujar(); props(); } };
  $('#leAdd').onclick = ev => { const a = ev.target.closest('[data-a]')?.dataset.a; if (a) agregar(a); };
  const can = $('#leCan');
  can.addEventListener('pointerdown', abajo); can.addEventListener('pointermove', mueve); can.addEventListener('pointerup', arriba); can.addEventListener('pointercancel', arriba);
  E.addEventListener('keydown', ev => { if (ev.target.matches('input,textarea,select')) return; if ((ev.key === 'Delete' || ev.key === 'Backspace') && sel >= 0) { ev.preventDefault(); accion('del'); } if ((ev.ctrlKey || ev.metaKey) && ev.key === 'z') { ev.preventDefault(); $('#leDes').click(); } });
}
function centroVista() { const c = $('#leCan'), s = c.querySelector('svg'); if (!s) return [105, 130]; const r = s.getBoundingClientRect(), cr = c.getBoundingClientRect(); const k = 210 / r.width; return [r2(Math.min(195, Math.max(15, (cr.left + cr.width / 2 - r.left) * k))), r2(Math.min(240, Math.max(15, (cr.top + cr.height / 2 - r.top) * k)))]; }
function agregar(a) {
  paso(); const [x, y] = centroVista(); let e;
  if (a === 'sen') e = {t: 'sen', x, y, tam: 14, cod: 'R-7', val: '', pic: null, rot: 0, esp: false, est: '', ley: ''};
  else if (a === 'txt') e = {t: 'txt', x, y, txt: 'Texto', h: 2.5, c: '#000000', al: 'l', va: 'm', rot: 0};
  else if (a === 'lin') e = {t: 'lin', pts: [[x - 15, y], [x + 15, y]], w: 0.3, c: '#000000'};
  else if (a === 'rect') e = {t: 'pol', rings: [[[x - 8, y - 6], [x + 8, y - 6], [x + 8, y + 6], [x - 8, y + 6]]], c: '#f27072'};
  else if (a === 'poste') e = {t: 'poste', x, y, n: 1, rot: 0, c: '#0000ff'};
  else if (a === 'cota') e = {t: 'cota', x, y0: y - 15, y1: y + 15, txt: '150m', h: 2.6, c: '#0000ff'};
  else if (a === 'ruta') {
    // tramo recto de ruta de dos carriles: calzada gris, bordes blancos y eje discontinuo
    const w = 20, y0 = AREA.y0 + 5, y1 = AREA.y1 - 2, nuevos = [{t: 'pol', rings: [[[x - w / 2, y0], [x + w / 2, y0], [x + w / 2, y1], [x - w / 2, y1]]], c: '#939597'},
      {t: 'lin', pts: [[x - w / 2 + 0.8, y0], [x - w / 2 + 0.8, y1]], w: 0.3, c: '#ffffff'}, {t: 'lin', pts: [[x + w / 2 - 0.8, y0], [x + w / 2 - 0.8, y1]], w: 0.3, c: '#ffffff'},
      {t: 'lin', pts: [[x, y0], [x, y1]], w: 0.3, c: '#ffffff', dash: true}];
    lam.el.unshift(...nuevos); sel = 0; dibujar(); props(); return;
  }
  lam.el.push(e); sel = lam.el.length - 1; dibujar(); props();
}
// tiradores del elemento elegido
function tiradores(e) {
  if (!e) return [];
  if (e.t === 'lin') return e.pts.map((p, i) => ({x: p[0], y: p[1], k: 'p' + i}));
  if (e.t === 'pol' && e.rings.length === 1 && e.rings[0].length <= 12) return e.rings[0].map((p, i) => ({x: p[0], y: p[1], k: 'r' + i}));
  if (e.t === 'cota') return [{x: e.x, y: e.y0, k: 'y0'}, {x: e.x, y: e.y1, k: 'y1'}];
  if (e.t === 'sen') { const b = caja(e); return [{x: b[2], y: b[3], k: 'tam'}]; }
  if (e.t === 'txt') { const b = caja(e); return [{x: b[2], y: b[3], k: 'h'}]; }
  return [];
}
function dibujar() {
  const e = lam.el[sel], b = e ? caja(e) : null, k = 1 / zoom;
  let extra = '';
  if (b) extra += `<rect x="${b[0] - 1}" y="${b[1] - 1}" width="${b[2] - b[0] + 2}" height="${b[3] - b[1] + 2}" fill="none" stroke="#0a84ff" stroke-width="${0.5 * k}" stroke-dasharray="${2 * k} ${1 * k}" pointer-events="none"/>`;
  extra += tiradores(e).map(t => `<circle data-h="${t.k}" cx="${t.x}" cy="${t.y}" r="${2.6 * k}" fill="#0a84ff" stroke="#fff" stroke-width="${0.6 * k}"/>`).join('');
  $('#leCan').innerHTML = svg(lam, {edit: true, id: 'leSvg', extra, style: `width:${210 * zoom * 3.2}px;height:auto`});
}
const pto = ev => { const s = $('#leSvg'), p = s.createSVGPoint(); p.x = ev.clientX; p.y = ev.clientY; const q = p.matrixTransform(s.getScreenCTM().inverse()); return [q.x, q.y]; };
function abajo(ev) {
  if (!ev.target.closest('svg')) return;
  const h = ev.target.closest('[data-h]'), g = ev.target.closest('[data-i]'), [x, y] = pto(ev);
  if (h && sel >= 0) { paso(); drag = {h: h.dataset.h, x, y}; ev.preventDefault(); $('#leCan').setPointerCapture(ev.pointerId); return; }
  if (g) {
    // tocar de nuevo en el mismo lugar elige lo que está debajo (útil con rellenos encima de otros)
    const i = +g.dataset.i, debajo = document.elementsFromPoint(ev.clientX, ev.clientY).map(n => n.closest && n.closest('[data-i]')).filter(Boolean).map(n => +n.dataset.i);
    const ord = [...new Set(debajo)]; sel = ord.includes(sel) && ord.length > 1 && i === sel ? ord[(ord.indexOf(sel) + 1) % ord.length] : i;
    paso(); drag = {x, y, mov: false}; ev.preventDefault(); $('#leCan').setPointerCapture(ev.pointerId);
  } else { sel = -1; drag = {pan: true, sx: ev.clientX, sy: ev.clientY, l: $('#leCan').scrollLeft, t: $('#leCan').scrollTop}; $('#leCan').setPointerCapture(ev.pointerId); }
  dibujar(); props();
}
function mueve(ev) {
  if (!drag) return;
  if (drag.pan) { $('#leCan').scrollLeft = drag.l - (ev.clientX - drag.sx); $('#leCan').scrollTop = drag.t - (ev.clientY - drag.sy); return; }
  const [x, y] = pto(ev), e = lam.el[sel]; if (!e) return;
  const dx = x - drag.x, dy = y - drag.y;
  if (drag.h) {
    const h = drag.h;
    if (h[0] === 'p') e.pts[+h.slice(1)] = [r2(x), r2(y)];
    else if (h[0] === 'r') e.rings[0][+h.slice(1)] = [r2(x), r2(y)];
    else if (h === 'y0' || h === 'y1') e[h] = r2(y);
    else if (h === 'tam') { const b = caja(e), cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2; e.tam = r2(Math.max(2, e.tam * Math.max((x - cx) / ((b[2] - b[0]) / 2), (y - cy) / ((b[3] - b[1]) / 2)))); }
    else if (h === 'h') { const b = caja(e); e.h = r2(Math.max(0.8, e.h * (y - b[1]) / Math.max(0.5, b[3] - b[1]))); }
  } else { if (!drag.mov && Math.hypot(dx, dy) < 0.4) return; drag.mov = true; mover(e, dx, dy); }
  drag.x = x; drag.y = y; dibujar();
}
function arriba() { if (drag && !drag.pan && !drag.mov && !drag.h) hist.pop(); drag = null; props(); }
function campo(e, [k, lab, tipo, ops]) {
  const v = e[k] ?? '';
  if (tipo === 'area') return `<div><label>${lab}</label><textarea data-k="${k}" rows="2">${esc(v)}</textarea></div>`;
  if (tipo === 'n') return `<div><label>${lab}</label><input type="number" step="0.1" data-k="${k}" value="${esc(v)}"></div>`;
  if (tipo === 'col') return `<div><label>${lab}</label><input type="color" data-k="${k}" value="${/^#[0-9a-f]{6}$/i.test(v) ? v : '#000000'}"></div>`;
  if (tipo === 'b') return `<div><label><input type="checkbox" data-k="${k}" ${v ? 'checked' : ''} style="width:auto"> ${lab}</label></div>`;
  if (tipo === 'sel') return `<div><label>${lab}</label><select data-k="${k}">${ops.map(([a, b]) => `<option value="${a}"${String(v) === a ? ' selected' : ''}>${b}</option>`).join('')}</select></div>`;
  if (tipo === 'cat') return `<div style="grid-column:1/-1"><label>${lab}</label><select data-k="${k}">${A().catalogoLista().map(s => `<option value="${esc(s.cod)}"${s.cod === v ? ' selected' : ''}>${esc(s.cod)} · ${esc(s.nom)}</option>`).join('')}</select>${v === 'INF' ? '<button class="ghost" id="leInf" style="margin-top:6px">Diseñar la informativa</button>' : ''}</div>`;
  if (tipo === 'pic') return `<div style="grid-column:1/-1"><label>${lab}</label><select data-k="${k}"><option value="">— ninguno —</option>${A().catalogoLista().filter(s => s.g === 'P' && !s.pl || s.g === 'R' && !s.pl).map(s => `<option value="${esc(s.cod)}"${s.cod === v ? ' selected' : ''}>${esc(s.cod)} · ${esc(s.nom)}</option>`).join('')}</select></div>`;
  return `<div><label>${lab}</label><input data-k="${k}" value="${esc(v)}"></div>`;
}
function props() {
  const P = $('#leProps'), e = lam.el[sel];
  if (!e) { P.innerHTML = `<div class="hint">Tocá un elemento para elegirlo y arrastralo para moverlo. Tocá de nuevo en el mismo lugar para elegir lo que está debajo. Arrastrá el fondo para desplazarte; − / + para acercar.</div>`; return; }
  const nom = {sen: 'Señal', txt: 'Texto', lin: 'Línea', pol: 'Relleno', poste: 'Poste', cota: 'Cota'}[e.t];
  P.innerHTML = `<b>${nom}</b><div class="two">${(CAMPOS[e.t] || []).map(c => campo(e, c)).join('')}</div>
    <div class="ledt">${e.t === 'lin' ? '<button class="ghost" data-p="pt">+ Punto</button>' : ''}<button class="ghost" data-p="dup">Duplicar</button><button class="ghost" data-p="front">Al frente</button><button class="ghost" data-p="back">Al fondo</button><button class="danger" data-p="del">Borrar</button></div>`;
  P.oninput = P.onchange = ev => {
    const t = ev.target, k = t.dataset.k; if (!k) return;
    if (ev.type === 'input' && (t.type === 'color' || t.tagName === 'SELECT' || t.type === 'checkbox')) return;
    paso();
    let v = t.type === 'checkbox' ? t.checked : t.type === 'number' ? +t.value : t.value;
    if (k === 'n') v = +v; if (k === 'pic' && !v) v = null;
    e[k] = v; if (k === 'prog') e.kmAuto = false;
    if (k === 'cod' && v === 'INF' && !e.lay) { e.lay = {dis: window.INF.nuevo('azul', 1.8, 0.9)}; }
    dibujar(); if (ev.type === 'change' && (k === 'cod' || t.tagName === 'SELECT')) props();
  };
  P.onclick = ev => {
    if (ev.target.id === 'leInf') { window.INF.abrirEditor(e.lay && e.lay.dis, d => { paso(); e.lay = {dis: d}; dibujar(); }); return; }
    const a = ev.target.closest('[data-p]')?.dataset.p; if (a) accion(a);
  };
}
function accion(a) {
  const e = lam.el[sel]; if (!e) return; paso();
  if (a === 'del') { lam.el.splice(sel, 1); sel = -1; }
  else if (a === 'dup') { const c = clon(e); mover(c, 4, 4); lam.el.push(c); sel = lam.el.length - 1; }
  else if (a === 'front') { lam.el.splice(sel, 1); lam.el.push(e); sel = lam.el.length - 1; }
  else if (a === 'back') { lam.el.splice(sel, 1); lam.el.unshift(e); sel = 0; }
  else if (a === 'pt') { const p = e.pts[e.pts.length - 1]; e.pts.push([r2(p[0] + 8), r2(p[1])]); }
  dibujar(); props();
}

window.LAM = {svg, pdf, prims, orden, lista, editar, cajaSen, itDe};
})();
