// Postes kilométricos reales, marcados en la ruta con GPS: uno por ruta, compartido por todo el equipo (Vercel Blob).
//   GET /api/postes?ruta=N              -> {postes: [...]}
//   PUT /api/postes  {ruta, postes}     -> mezcla por id (gana el cambio más nuevo, t) y devuelve {postes}
// Cada poste: {id, km, lat, lon, est, t, borrado?}. El código del equipo va en el encabezado x-codigo.
import {list, put, del} from '@vercel/blob';

const pre = n => `postes/r${n}-`;
async function archivos(n) { const out = []; let cursor; do { const r = await list({prefix: pre(n), cursor, limit: 1000}); out.push(...r.blobs); cursor = r.cursor; } while (cursor); return out.sort((a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt)); }
async function leer(bs) { if (!bs.length) return []; const r = await fetch(bs[0].url, {cache: 'no-store'}); return r.ok ? r.json() : []; }
function mezclar(a, b) {
  const m = new Map();
  for (const q of [...(a || []), ...(b || [])]) { if (!q || !q.id) continue; const v = m.get(q.id); if (!v || (+q.t || 0) > (+v.t || 0)) m.set(q.id, q); }
  return [...m.values()];
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!process.env.CODIGO_EQUIPO || req.headers['x-codigo'] !== process.env.CODIGO_EQUIPO) return res.status(401).json({error: 'Código del equipo incorrecto'});
  try {
    if (req.method === 'GET') {
      const n = parseInt(req.query.ruta, 10); if (!(n >= 0)) return res.status(400).json({error: 'Falta la ruta'});
      return res.status(200).json({postes: await leer(await archivos(n))});
    }
    if (req.method === 'PUT' || req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
      const n = parseInt(body && body.ruta, 10); if (!(n >= 0) || !Array.isArray(body.postes)) return res.status(400).json({error: 'Faltan datos'});
      const bs = await archivos(n), todos = mezclar(await leer(bs), body.postes.slice(0, 5000));
      await put(pre(n) + 'postes.json', JSON.stringify(todos), {access: 'public', addRandomSuffix: true, contentType: 'application/json'});
      if (bs.length) await del(bs.map(b => b.url));
      return res.status(200).json({postes: todos});
    }
    return res.status(405).json({error: 'Método no permitido'});
  } catch (e) { return res.status(500).json({error: String(e.message || e)}); }
}
export const config = {api: {bodyParser: {sizeLimit: '2mb'}}};
