// Lugar en común de proyectos (Vercel Blob). Sin cuentas: se entra con el código del equipo (variable CODIGO_EQUIPO).
//   GET    /api/proyectos              -> lista
//   GET    /api/proyectos?ver=<url>    -> un proyecto (respaldo .json)
//   PUT    /api/proyectos              -> guarda {nombre, datos}; reemplaza el que tenga el mismo nombre
//   DELETE /api/proyectos?url=<url>    -> borra uno
// El código va en el encabezado x-codigo.
import {list, put, del} from '@vercel/blob';

const PRE = 'proyectos/';
const limpio = n => String(n || 'proyecto').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w\- .]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 120) || 'proyecto';
async function todos() { const out = []; let cursor; do { const r = await list({prefix: PRE, cursor, limit: 1000}); out.push(...r.blobs); cursor = r.cursor; } while (cursor); return out; }
const nombreDe = b => decodeURIComponent(b.pathname.slice(PRE.length)).replace(/-[A-Za-z0-9]{20,}\.json$/, '').replace(/\.json$/, '');

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const cod = req.headers['x-codigo'];
  if (!process.env.CODIGO_EQUIPO || cod !== process.env.CODIGO_EQUIPO) return res.status(401).json({error: 'Código del equipo incorrecto'});
  try {
    if (req.method === 'GET' && req.query.ver) {
      const url = String(req.query.ver); if (!/^https:\/\/[a-z0-9]+\.public\.blob\.vercel-storage\.com\//.test(url)) return res.status(400).json({error: 'Dirección no válida'});
      const r = await fetch(url, {cache: 'no-store'}); if (!r.ok) return res.status(404).json({error: 'No está'});
      res.setHeader('Content-Type', 'application/json'); return res.status(200).send(await r.text());
    }
    if (req.method === 'GET') {
      const bs = await todos();
      return res.status(200).json(bs.map(b => ({nombre: nombreDe(b), url: b.url, tam: b.size, fecha: b.uploadedAt})).sort((a, b) => a.nombre.localeCompare(b.nombre)));
    }
    if (req.method === 'PUT' || req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
      if (!body || !body.datos) return res.status(400).json({error: 'Falta el proyecto'});
      const nombre = limpio(body.nombre);
      // mismo nombre = mismo proyecto (la versión va en el nombre): se reemplaza
      const viejos = (await todos()).filter(b => nombreDe(b) === nombre);
      const b = await put(PRE + nombre + '.json', JSON.stringify(body.datos), {access: 'public', addRandomSuffix: true, contentType: 'application/json'});
      if (viejos.length) await del(viejos.map(v => v.url));
      return res.status(200).json({ok: true, nombre, url: b.url});
    }
    if (req.method === 'DELETE') {
      const url = String(req.query.url || ''); if (!url.includes('/' + PRE)) return res.status(400).json({error: 'Dirección no válida'});
      await del(url); return res.status(200).json({ok: true});
    }
    return res.status(405).json({error: 'Método no permitido'});
  } catch (e) { return res.status(500).json({error: String(e.message || e)}); }
}
export const config = {api: {bodyParser: {sizeLimit: '4.5mb'}}};
