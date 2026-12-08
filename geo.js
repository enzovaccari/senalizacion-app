// Progresiva <-> ubicación, con los ejes de las rutas nacionales calibrados con los postes kilométricos
// (ejes/rN.json, generados con herramientas/calibrar.py desde los shapefiles de la DNV).
// Cada ruta tiene tramos de puntos [lat, lon, km en metros]; entre postes el Km se reparte a lo largo del eje.
(() => {
'use strict';
const cache = new Map();
const numRuta = r => { const m = String(r || '').match(/\d+/); return m ? +m[0] : null; };
async function cargar(ruta) {
  const n = numRuta(ruta); if (n == null) return null;
  if (cache.has(n)) return cache.get(n);
  let eje = null;
  try {
    const r = await fetch(`ejes/r${n}.json`); if (!r.ok) throw 0;
    const d = await r.json();
    const tramos = d.tramos.map(t => { const q = []; let a = 0, b = 0, c = 0; for (let i = 0; i < t.length; i += 3) { a += t[i]; b += t[i + 1]; c += t[i + 2]; q.push([a / 1e6, b / 1e6, c]); } return q; });
    eje = {ruta: n, tramos, postes: d.postes};
  } catch (e) { eje = null; }
  cache.set(n, eje); return eje;
}
const EXT = 5000;   // metros que se prolonga el eje en sus puntas (antes del primer poste del KMZ o después del último)
// punto más cercano del eje: Km (m), distancia al eje (m) y sentido del eje en ese lugar
function km(eje, la, lo, sinPuntas) {
  if (!eje) return null;
  const K = 111320, kx = K * Math.cos(la * Math.PI / 180); let mejor = null;
  for (const q of eje.tramos) for (let i = 0; i < q.length - 1; i++) {
    const [a1, o1, k1] = q[i], [a2, o2, k2] = q[i + 1];
    const x1 = (o1 - lo) * kx, y1 = (a1 - la) * K, x2 = (o2 - lo) * kx, y2 = (a2 - la) * K, dx = x2 - x1, dy = y2 - y1, L = dx * dx + dy * dy || 1e-9;
    // en las puntas del eje se sigue derecho hasta 1.5 km (señales antes del primer poste o después del último)
    const lm = Math.sqrt(L), ext = sinPuntas ? 0 : EXT, t0 = i === 0 ? -ext / lm : 0, t1 = i === q.length - 2 ? 1 + ext / lm : 1;
    const t = Math.max(t0, Math.min(t1, -(x1 * dx + y1 * dy) / L)), d = Math.hypot(x1 + t * dx, y1 + t * dy);
    if (!mejor || d < mejor.dist) {
      // de qué lado del eje está el punto, mirando hacia donde crece la progresiva
      const s = k2 >= k1 ? 1 : -1, px = -(x1 + t * dx), py = -(y1 + t * dy), cruz = (dx * s) * py - (dy * s) * px;
      mejor = {km: k1 + t * (k2 - k1), dist: d, lado: d < 2 ? 'A' : cruz < 0 ? (d > 18 ? 'LD' : 'D') : (d > 18 ? 'LI' : 'I')};
    }
  }
  return mejor;
}
// lugar de una progresiva: sobre el eje, corrido al costado según el lado de la señal
const CORRIDO = {D: 8, LD: 25, I: -8, LI: -25, A: 0};
function punto(eje, m, lado) {
  if (!eje || !isFinite(m)) return null;
  // si el Km cae antes del primer poste o después del último (hasta 5 km), se prolonga el primer o el último tramo
  const fuera = (q, i) => { const [, , k1] = q[i], [, , k2] = q[i + 1]; if (k1 === k2) return false; const t = (m - k1) / (k2 - k1), L = Math.abs(k2 - k1);
    return (i === 0 && t < 0 && -t * L <= EXT) || (i === q.length - 2 && t > 1 && (t - 1) * L <= EXT); };
  for (const q of eje.tramos) for (let i = 0; i < q.length - 1; i++) {
    const [a1, o1, k1] = q[i], [a2, o2, k2] = q[i + 1];
    if ((!(Math.min(k1, k2) <= m && m <= Math.max(k1, k2)) || k1 === k2) && !fuera(q, i)) continue;
    const t = (m - k1) / (k2 - k1), la = a1 + t * (a2 - a1), lo = o1 + t * (o2 - o1);
    const K = 111320, kx = K * Math.cos(la * Math.PI / 180), s = k2 > k1 ? 1 : -1;
    let ex = (o2 - o1) * kx * s, ey = (a2 - a1) * K * s; const L = Math.hypot(ex, ey) || 1; ex /= L; ey /= L;
    const c = CORRIDO[lado] || 0;   // a la derecha del sentido de avance de la progresiva: (ey, -ex)
    return {lat: +(la + (-ex * c) / K).toFixed(7), lon: +(lo + (ey * c) / kx).toFixed(7)};
  }
  return null;
}
// qué ruta pasa por un punto: busca entre las rutas cuya zona lo contiene la más cercana (a menos de 150 m)
let cajas = null;
async function rutaCerca(la, lo, max = 150) {
  if (!cajas) { try { cajas = await (await fetch('ejes/cajas.json')).json(); } catch (e) { return null; } }
  const m = 0.003; let mejor = null;
  for (const [n, [a1, o1, a2, o2]] of Object.entries(cajas)) {
    if (la < a1 - m || la > a2 + m || lo < o1 - m || lo > o2 + m) continue;
    const r = km(await cargar(n), la, lo, true);   // para saber qué ruta es, sin las prolongaciones de las puntas
    if (r && r.dist < max && (!mejor || r.dist < mejor.dist)) mejor = {...r, ruta: +n};
  }
  return mejor;
}
// ---- postes reales (marcados en la ruta) ----
// pares [Km DNV del lugar del poste, Km escrito en el poste], en metros y en orden; descarta los que no avanzan junto con el eje
function referencia(eje, postes) {
  if (!eje || !postes || !postes.length) return null;
  const pr = [];
  for (const q of postes) { const r = km(eje, +q.lat, +q.lon); if (r && r.dist < 150 && isFinite(+q.km)) pr.push([r.km, +q.km * 1000]); }
  pr.sort((a, b) => a[0] - b[0]);
  const ok = []; for (const x of pr) { const u = ok[ok.length - 1]; if (!u || (x[0] - u[0] > 20 && x[1] > u[1])) ok.push(x); }
  return ok.length ? ok : null;
}
// entre dos postes la distancia se reparte; antes del primero y después del último se corre igual que ese poste
function interp(pr, v, a, b) {
  if (!pr || !isFinite(v)) return v;
  const n = pr.length - 1;
  if (v <= pr[0][a]) return v + pr[0][b] - pr[0][a];
  if (v >= pr[n][a]) return v + pr[n][b] - pr[n][a];
  for (let i = 0; i < n; i++) { const p = pr[i], q = pr[i + 1]; if (v <= q[a]) return p[b] + (v - p[a]) * (q[b] - p[b]) / (q[a] - p[a]); }
  return v;
}
const aReal = (pr, kd) => interp(pr, kd, 0, 1), aDnv = (pr, kr) => interp(pr, kr, 1, 0);
// número de poste que corresponde a un lugar: el poste del KMZ más cercano (a menos de 600 m), si no el Km redondeado
function postePropuesto(eje, la, lo) {
  if (!eje) return null;
  const K = 111320, kx = K * Math.cos(la * Math.PI / 180); let mejor = null;
  for (const [a, o, k] of eje.postes || []) { const d = Math.hypot((a - la) * K, (o - lo) * kx); if (!mejor || d < mejor.d) mejor = {d, k}; }
  if (mejor && mejor.d < 600) return {km: Math.round(mejor.k), dist: mejor.d};
  const r = km(eje, la, lo); return r ? {km: Math.round(r.km / 1000), dist: null} : null;
}
// antes del origen de la ruta (Km negativo): -0.429, no -1.-429
const texto = m => { const r = Math.round(m), a = Math.abs(r); return (r < 0 ? '-' : '') + Math.floor(a / 1000) + '.' + String(a % 1000).padStart(3, '0'); };
window.GEO = {cargar, km, punto, texto, numRuta, rutaCerca, referencia, aReal, aDnv, postePropuesto};
})();
