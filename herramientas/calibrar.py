# Arma, para cada ruta nacional, el eje con la progresiva (Km) en cada punto, usando:
#  - v_camineria_nacional (solo jurisdicción NACIONAL): el dibujo de las rutas
#  - postes_km: los postes kilométricos (ruta, km) como puntos de calibración
# Entre dos postes consecutivos se busca el camino más corto sobre el eje y se reparte el Km a lo largo.
# Salida: un archivo por ruta (ejes/rN.json) con tramos [lat, lon, km] y los postes.
import pickle, json, math, sys, os, collections
import numpy as np
from pyproj import Transformer
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra

OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
segs = pickle.load(open('/tmp/shp/nac.pkl', 'rb'))
postes = pickle.load(open('/tmp/shp/postes.pkl', 'rb'))
aU = Transformer.from_crs(4326, 32721, always_xy=True)
aG = Transformer.from_crs(32721, 4326, always_xy=True)
PASO = 15.0

def densificar(pts):
    out = [pts[0]]
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        d = math.hypot(x1 - x0, y1 - y0); n = max(1, int(d // PASO))
        for i in range(1, n + 1): out.append((x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n))
    return out

def rdp(P, tol):
    if len(P) < 3: return P
    P = np.asarray(P); keep = np.zeros(len(P), bool); keep[0] = keep[-1] = True; pila = [(0, len(P) - 1)]
    while pila:
        a, b = pila.pop(); A, B = P[a, :2], P[b, :2]; d = B - A; L = math.hypot(*d) or 1e-9
        if b - a < 2: continue
        Q = P[a + 1:b, :2]; dist = np.abs(d[0] * (Q[:, 1] - A[1]) - d[1] * (Q[:, 0] - A[0])) / L
        i = int(np.argmax(dist))
        if dist[i] > tol: m = a + 1 + i; keep[m] = True; pila += [(a, m), (m, b)]
    return P[keep].tolist()

por_ruta = collections.defaultdict(list)
for n, cod, cat, nom, partes in segs:
    if n is None: continue
    for p in partes:
        if len(p) < 2: continue
        xs, ys = aU.transform([q[0] for q in p], [q[1] for q in p])
        por_ruta[n].append(list(zip(xs, ys)))
postes_ruta = collections.defaultdict(list)
for r, km, (lo, la) in postes:
    if r is None or km is None: continue
    x, y = aU.transform(lo, la); postes_ruta[r].append((float(km), x, y, la, lo))

resumen = []
for n in sorted(set(por_ruta) | set(postes_ruta)):
    lineas = por_ruta.get(n, []); ps = sorted(postes_ruta.get(n, []))
    # nodos: todos los puntos densificados; los extremos que coinciden (±1 m) se unen
    V = []; E = []
    for l in lineas:
        d = densificar(l); base = len(V); V += d
        E += [(base + i, base + i + 1) for i in range(len(d) - 1)]
    if not V or len(ps) < 2:
        resumen.append((n, len(ps), 0, 'sin eje o con menos de 2 postes')); continue
    V = np.array(V); arbol = cKDTree(V)
    for i, j in arbol.query_pairs(1.5): E.append((i, j))
    E = np.array(E); w = np.hypot(*(V[E[:, 0]] - V[E[:, 1]]).T) + 1e-6
    G = coo_matrix((np.r_[w, w], (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), shape=(len(V), len(V))).tocsr()
    # postes repetidos con el mismo km: me quedo con el primero
    vistos = set(); ps = [p for p in ps if not (p[0] in vistos or vistos.add(p[0]))]
    d0, nodo = arbol.query([(p[1], p[2]) for p in ps])
    tramos, actual, ok, malos = [], [], 0, 0
    for a in range(len(ps) - 1):
        k1, k2 = ps[a][0], ps[a + 1][0]; esperado = (k2 - k1) * 1000
        if d0[a] > 80 or d0[a + 1] > 80 or esperado <= 0 or esperado > 30000:
            if actual: tramos.append(actual); actual = []
            malos += 1; continue
        dist, pred = dijkstra(G, indices=int(nodo[a]), return_predecessors=True, limit=esperado * 1.8 + 300)
        L = dist[nodo[a + 1]]
        if not np.isfinite(L) or not (0.7 < L / esperado < 1.4):
            if actual: tramos.append(actual); actual = []
            malos += 1; continue
        cam = [int(nodo[a + 1])]
        while cam[-1] != nodo[a]: cam.append(int(pred[cam[-1]]))
        cam.reverse(); P = V[cam]
        acum = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]
        kms = k1 * 1000 + acum / (acum[-1] or 1) * esperado
        pts = [[float(x), float(y), float(k)] for (x, y), k in zip(P, kms)]
        if actual and abs(actual[-1][2] - pts[0][2]) < 1: actual += pts[1:]
        else:
            if actual: tramos.append(actual)
            actual = pts
        ok += 1
    if actual: tramos.append(actual)
    salida = []
    for t in tramos:
        t = rdp(t, 2.0)
        lo, la = aG.transform([q[0] for q in t], [q[1] for q in t])
        # enteros: lat/lon en millonésimas de grado, km en metros; diferencias con el anterior
        q = [[round(a * 1e6), round(b * 1e6), round(c[2])] for a, b, c in zip(la, lo, t)]
        dq = [q[0]] + [[q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1], q[i][2] - q[i - 1][2]] for i in range(1, len(q))]
        salida.append(sum(dq, []))
    json.dump({'ruta': n, 'tramos': salida, 'postes': [[round(p[3], 6), round(p[4], 6), p[0]] for p in ps]}, open(f'{OUT}/r{n}.json', 'w'), separators=(',', ':'))
    cubierto = sum(abs(t[-1][2] - t[0][2]) for t in tramos) / 1000
    resumen.append((n, len(ps), ok, f'{malos} tramos sin calibrar, {cubierto:.0f} km calibrados'))
for r in resumen: print(*r)
json.dump(sorted(int(f[1:-5]) for f in os.listdir(OUT) if f.endswith('.json') and f.startswith('r')), open(f'{OUT}/indice.json', 'w'))
