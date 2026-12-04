# Lee el catálogo de señales informativas (DXF del usuario) y arma:
#  - biblioteca de elementos (rutero, flecha, pictogramas, partes de los ejemplos), normalizados a 100 unidades
#  - plantillas: cada señal de ejemplo como diseño editable (fondo + textos + elementos)
import ezdxf, json, sys, re, math
from ezdxf import bbox
from ezdxf.addons.drawing import RenderContext, Frontend
from ezdxf.addons.drawing.config import Configuration, BackgroundPolicy
sys.path.insert(0, '/home/claude/cat')
src = open('/home/claude/cat/extraer.py').read(); src = src[:src.index('def cells')]
exec(src)   # clase Cap (captura de lo que dibuja ezdxf)

F, OUT = sys.argv[1], sys.argv[2]
doc = ezdxf.readfile(F); msp = doc.modelspace()
L = [e for e in msp if e.dxftype() == 'LINE']
hl = [e for e in L if abs(e.dxf.start.y - e.dxf.end.y) < 0.01 and abs(e.dxf.start.x - e.dxf.end.x) > 50]
vl = [e for e in L if abs(e.dxf.start.x - e.dxf.end.x) < 0.01 and abs(e.dxf.start.y - e.dxf.end.y) > 50]
tabla = set(id(e) for e in hl + vl)
ys = sorted(set(round(e.dxf.start.y, 2) for e in hl), reverse=True)
xs = sorted(set(round(e.dxf.start.x, 1) for e in vl))
MODO = 'tabla' if len(ys) > 3 and len(xs) >= 2 else 'sueltos'
if MODO == 'tabla': X0, X1, X2 = xs[0], xs[1], xs[-1]
else: X0 = X1 = X2 = 0

def aplanar(e, prof=0):
    if e.dxftype() == 'INSERT' and prof < 6:
        out = []
        for v in e.virtual_entities(): out += aplanar(v, prof + 1)
        return out
    if e.dxftype() in ('POINT', 'OLE2FRAME', 'ATTDEF'): return []
    return [e]
def caja(e):
    try:
        b = bbox.extents([e], fast=e.dxftype() not in ('TEXT', 'MTEXT'))
        return b if b.has_data else None
    except Exception: return None

info = []
for e in msp:
    if id(e) in tabla: continue
    b = caja(e)
    if b: info.append((e, b))

def color_de(e):
    if e.dxf.hasattr('true_color'):
        c = e.dxf.true_color; r, g, b = (c >> 16) & 255, (c >> 8) & 255, c & 255
        if b > 120 and b > r + 40 and b > g + 20: return 'azul'
        if g > 140 and g > r + 30 and g > b + 30: return 'verde'
        return '#%06x' % c
    from ezdxf.colors import aci2rgb
    a = e.dxf.color
    if not 1 <= a <= 255 or a == 7: return 'otro'
    r, g, b = aci2rgb(a)
    if b > 120 and b > r + 40 and b > g + 20: return 'azul'
    if g > 140 and g > r + 30 and g > b + 30: return 'verde'
    return '#%02x%02x%02x' % (r, g, b)

def texto_plano(e):
    if e.dxftype() == 'TEXT': return e.dxf.text
    s = '\n'.join(l.strip() for l in e.plain_text().split('\n')).strip()
    w = e.dxf.get('width', 0) or 0; h = e.dxf.char_height
    if w > 0:
        out = []
        for par in s.split('\n'):
            lin = ''
            for pal in par.split():
                prueba = (lin + ' ' + pal).strip()
                if lin and len(prueba) * 0.75 * h > w: out.append(lin); lin = pal
                else: lin = prueba
            out.append(lin)
        s = '\n'.join(out)
    return s

def centro_texto(e, txt, h):
    tw = 0.74 * h * max(1, len(txt.split('\n')[0]))
    if e.dxftype() == 'TEXT':
        ha, va = e.dxf.halign, e.dxf.valign
        p = e.dxf.align_point if (ha or va) and e.dxf.hasattr('align_point') else e.dxf.insert
        x = p.x + (tw / 2 if ha == 0 else -tw / 2 if ha == 2 else 0)
        y = p.y + (h / 2 if va in (0, 1) else 0 if va == 2 else -h / 2)
        if ha in (4,): x, y = p.x, p.y
        return x, y
    # MTEXT: punto de inserción según el "attachment point"
    ap = e.dxf.attachment_point; p = e.dxf.insert
    nl = len(txt.split('\n')); alto = h * (1 + 1.667 * (nl - 1))
    x = p.x + (tw / 2 if ap in (1, 4, 7) else -tw / 2 if ap in (3, 6, 9) else 0)
    if 'qc' in e.text and e.dxf.hasattr('width') and e.dxf.width > 0:   # párrafo centrado dentro del ancho de la caja
        x = p.x + (e.dxf.width / 2 if ap in (1, 4, 7) else -e.dxf.width / 2 if ap in (3, 6, 9) else 0)
    y = p.y + (-alto / 2 if ap in (1, 2, 3) else alto / 2 if ap in (7, 8, 9) else 0)
    return x, y

def capturar(ents):
    cap = Cap(); bx = bbox.extents(ents, fast=True); size = max(bx.size.x, bx.size.y) or 1; cap.tol = size / 500
    ctx = RenderContext(doc); ctx.set_current_layout(msp); ctx.current_layout_properties.set_colors('#ffffff')   # papel blanco: el color 7 sale negro
    fe = Frontend(ctx, cap, config=Configuration(background_policy=BackgroundPolicy.WHITE))
    fe.draw_entities(ents); return cap.items

def normalizar(items, rellenar=False):
    pts = [p for t, c, lw, g in items for r in ([g] if t == 'S' else g) for p in r]
    if not pts: return None
    mx, Mx = min(p[0] for p in pts), max(p[0] for p in pts); my, My = min(p[1] for p in pts), max(p[1] for p in pts)
    cx, cy = (mx + Mx) / 2, (my + My) / 2; size = max(Mx - mx, My - my) or 1; k = 100 / size
    n = lambda r: [[round((x - cx) * k, 2), round(-(y - cy) * k, 2)] for x, y in r]
    out = []
    for t, c, lw, g in items:
        if t == 'S':
            cerr = len(g) > 3 and math.hypot(g[0][0] - g[-1][0], g[0][1] - g[-1][1]) < size * 1e-3
            if rellenar and cerr: out.append({'t': 'F', 'c': c[:7], 'r': [n(g)]})
            else: out.append({'t': 'S', 'c': c[:7], 'w': round(max(lw, 0.13) * k * 0.6, 2), 'p': n(g)})
        else:
            rr = [n(r) for r in g if len(r) > 2]
            if rr: out.append({'t': 'F', 'c': c[:7], 'r': rr})
    # rellenos de mayor a menor (el fondo abajo, los detalles arriba), y después las líneas
    ar = lambda x: sum(abs(sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(rr, rr[1:] + rr[:1]))) / 2 for rr in x['r'])
    out = sorted([x for x in out if x['t'] == 'F'], key=lambda x: -ar(x)) + [x for x in out if x['t'] == 'S']
    return {'items': out, 'w': round((Mx - mx) * k, 1), 'h': round((My - my) * k, 1), 'size': size, 'cx': cx, 'cy': cy, 'k': k}

def agrupar(ents, margen):
    bs = [(e, caja(e)) for e in ents]; bs = [(e, b) for e, b in bs if b]
    padre = list(range(len(bs)))
    def raiz(i):
        while padre[i] != i: padre[i] = padre[padre[i]]; i = padre[i]
        return i
    for i in range(len(bs)):
        for j in range(i + 1, len(bs)):
            a, b = bs[i][1], bs[j][1]
            if a.extmin.x - margen <= b.extmax.x and b.extmin.x - margen <= a.extmax.x and a.extmin.y - margen <= b.extmax.y and b.extmin.y - margen <= a.extmax.y:
                padre[raiz(i)] = raiz(j)
    g = {}
    for i, (e, b) in enumerate(bs): g.setdefault(raiz(i), []).append(e)
    return list(g.values())

lib, plantillas = {}, []
MEDIDAS = [(2.4, 2.4), (2.4, 1.2), (1.8, 0.9), (1.8, 0.45), (0.9, 0.3), (0.6, 0.9), (0.5, 0.3)]

def fila(i, xa, xb):
    yt, yb = ys[i], ys[i + 1]
    izq = [e for e, b in info if xa < b.center.x < xb and yb < b.center.y < yt]
    der = [texto_plano(e) for e, b in info if b.center.x > X1 and xb <= X1 + 1 and yb < b.center.y < yt and e.dxftype() in ('TEXT', 'MTEXT')]
    planos = []
    for e in izq: planos += aplanar(e)
    return planos, der

if MODO == 'tabla':
    # --- rutero vacío (fila 0) ---
    ents, _ = fila(0, X0, X1)
    r = normalizar(capturar(ents)); 
    lib['RUTERO'] = {'nom': 'Rutero', 'tipo': 'rutero', 'items': r['items'], 'w': r['w'], 'h': r['h'], 'auto': True, 'lbl': {'x': 0, 'y': 4, 's': 46}}

    # --- flechas (fila 36): la que apunta para arriba ---
    ents, _ = fila(36, X0, X2)
    arriba = max(ents, key=lambda e: caja(e).size.y - caja(e).size.x)
    r = normalizar(capturar([arriba]), rellenar=True)
    lib['FLECHA'] = {'nom': 'Flecha', 'tipo': 'flecha', 'items': [dict(it, c='#ffffff') for it in r['items']], 'w': r['w'], 'h': r['h'], 'auto': True}

    # --- pictogramas (fila 35) ---
    ents, _ = fila(35, X0, X2)
    # cada pictograma está dentro de su recuadro azul: se separan por esos recuadros (si los hay)
    cuad = [e for e in ents if e.dxftype() == 'LWPOLYLINE' and e.dxf.color == 5 and caja(e) and 6 < caja(e).size.x < 25 and 0.8 < caja(e).size.x / caja(e).size.y < 1.25]
    if len(cuad) >= 4:
        cuad = sorted(cuad, key=lambda q: -caja(q).size.x)
        usadas, grupos = set(), []
        for q in sorted(cuad, key=lambda q: caja(q).size.x):   # los recuadros chicos primero
            bq = caja(q); g = [q]
            for e in ents:
                if e is q or id(e) in usadas: continue
                b = caja(e)
                if b and bq.extmin.x - 0.3 <= b.center.x <= bq.extmax.x + 0.3 and bq.extmin.y - 0.3 <= b.center.y <= bq.extmax.y + 0.3: g.append(e); usadas.add(id(e))
            usadas.add(id(q)); grupos.append(g)
        grupos = [g for g in grupos if len(g) > 1]
    else:
        grupos = agrupar(ents, 0.05)
    grupos = sorted(grupos, key=lambda g: (-round(bbox.extents(g, fast=True).center.y / 8), bbox.extents(g, fast=True).center.x))
    n = 0
    for g in grupos:
        b = bbox.extents(g, fast=True)
        if max(b.size.x, b.size.y) < 2: continue
        it = capturar(g)
        it = [x for x in it if not (x[0] == 'S' and x[1][:7].lower() in ('#0000ff', '#7f7fff', '#9999ff', '#a5a5ff', '#5f5fff'))]  # quito los recuadros de construcción
        r = normalizar(it)
        if not r: continue
        # el cuadrado blanco de fondo no va: la app ya dibuja el recuadro blanco del pictograma
        area = lambda x: sum(abs(sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(rr, rr[1:] + rr[:1]))) / 2 for rr in x['r']) if x['t'] == 'F' else 0
        r['items'] = [x for x in r['items'] if not (x['t'] == 'F' and x['c'].lower() == '#ffffff' and area(x) > 4000)]
        n += 1; lib['PIC%02d' % n] = {'nom': 'Pictograma %d' % n, 'tipo': 'pic', 'items': r['items'], 'w': r['w'], 'h': r['h'], 'auto': True}


# --- fondos y señales de ejemplo (filas 1..34) ---
def es_num(t): return re.fullmatch(r'\s*\d{1,3}\s*', t) is not None
def procesar(i, ents, der, alto_fila, ancho_max):
    if not ents: return
    med = next((m for m in der if re.match(r'^\s*\d+[.,]\d+\s*x\s*\d+[.,]\d+', m)), None)
    textos = [e for e in ents if e.dxftype() in ('TEXT', 'MTEXT')]
    otros = [e for e in ents if e not in textos]
    bs = {id(e): caja(e) for e in otros}
    otros = [e for e in otros if bs[id(e)] and bs[id(e)].size.y < 1.3 * alto_fila and bs[id(e)].size.x < ancho_max]
    # fondo: lo más grande que haya
    grande = max(otros, key=lambda e: bs[id(e)].size.x * bs[id(e)].size.y) if otros else None
    FB = bbox.extents(otros, fast=True) if otros else bbox.extents(textos)
    fw, fh = FB.size.x, FB.size.y
    if med:
        w, h = [float(v.replace(',', '.')) for v in re.findall(r'\d+[.,]\d+', med)[:2]]
        if abs(math.log((w / h) / (fw / fh))) > 0.25: w, h = min(MEDIDAS, key=lambda m: abs(math.log((m[0] / m[1]) / (fw / fh))))
    else:
        w, h = min(MEDIDAS, key=lambda m: abs(m[0] / m[1] - fw / fh))
    u = fw / w                       # unidades del dibujo por metro
    rellenos = sorted([e for e in otros if e.dxftype() in ('HATCH', 'SOLID') and bs[id(e)].size.x > 0.6 * fw], key=lambda e: -bs[id(e)].size.x * bs[id(e)].size.y)
    cols = [color_de(e) for e in rellenos]
    otros_c = [c for c in cols if c.startswith('#') and c not in ('#ffffff', '#000000')]
    color = 'verde' if 'verde' in cols else 'azul' if 'azul' in cols else otros_c[0] if otros_c else 'blanco'
    # forma: si el contorno del fondo tiene punta a la derecha o a la izquierda
    forma = 'rect'
    for e in otros:
        b = bs[id(e)]
        if b.size.x > 0.85 * fw and b.size.y > 0.8 * fh and e.dxftype() in ('LWPOLYLINE', 'HATCH'):
            try:
                vs = [(v.x, v.y) for p in ezdxf.path.from_hatch(e) for v in p.flattening(0.01)] if e.dxftype() == 'HATCH' else [(p[0], p[1]) for p in e.get_points()]
            except Exception: continue
            mxx = max(v[0] for v in vs); mnx = min(v[0] for v in vs)
            der_p = [v for v in vs if abs(v[0] - mxx) < 0.02 * fw]; izq_p = [v for v in vs if abs(v[0] - mnx) < 0.02 * fw]
            if len(der_p) == 1 and len(izq_p) >= 2 and abs(sum(v[1] for v in der_p) / len(der_p) - b.center.y) < 0.1 * fh: forma = 'flecha-d'; break
            if len(izq_p) == 1 and len(der_p) >= 2 and abs(sum(v[1] for v in izq_p) / len(izq_p) - b.center.y) < 0.1 * fh: forma = 'flecha-i'; break
    # partes del fondo (rellenos, marcos y bordes): se descartan, la app dibuja su propio fondo
    div = None; resto = []
    for e in otros:
        b = bs[id(e)]
        if b.size.x >= 0.8 * fw or b.size.y >= 0.85 * fh:
            if b.size.x < 0.05 * fw and b.size.y >= 0.6 * fh and 0.1 * fw < b.center.x - FB.extmin.x < 0.5 * fw: div = round((b.center.x - FB.extmin.x) / u, 3)
            continue
        if b.size.x < 0.05 * fw and b.size.y >= 0.6 * fh and 0.1 * fw < b.center.x - FB.extmin.x < 0.5 * fw:
            div = round((b.center.x - FB.extmin.x) / u, 3); continue
        if b.size.x < 0.05 * fw and b.size.y > 0.3 * fh and (b.center.x - FB.extmin.x < 0.06 * fw or FB.extmax.x - b.center.x < 0.06 * fw): continue
        if b.size.y < 0.05 * fh and b.size.x > 0.3 * fw and (b.center.y - FB.extmin.y < 0.06 * fh or FB.extmax.y - b.center.y < 0.06 * fh): continue
        if e.dxftype() in ('LWPOLYLINE', 'LINE') and b.size.x > 0.6 * fw: continue
        resto.append(e)
    if div is not None and forma == 'rect': forma = 'recuadro'
    # rayas blancas: lo que queda sin pintar dentro del fondo (huecos y separaciones entre paneles del relleno)
    rayas = []
    if color in ('verde', 'azul'):
        from shapely.geometry import Polygon as SP, box as sbox
        from shapely.ops import unary_union
        llenos = []
        for e in otros:
            if e.dxftype() != 'HATCH' or color_de(e) != color: continue
            g = None
            for pth in ezdxf.path.from_hatch(e):
                pts = [(v.x, v.y) for v in pth.flattening(0.01)]
                if len(pts) < 3: continue
                pg = SP(pts).buffer(0)
                g = pg if g is None else g.symmetric_difference(pg)
            if g is not None: llenos.append(g)
        if llenos:
            cubierto = unary_union(llenos)
            paneles = [g for g in getattr(cubierto, 'geoms', [cubierto]) if g.area > 0.01 * fw * fh]
            lim = 0.08 * min(fw, fh); seg = []
            for a_ in range(len(paneles)):
                for b_ in range(a_ + 1, len(paneles)):
                    A, B = paneles[a_].bounds, paneles[b_].bounds
                    # uno al lado del otro (raya vertical)
                    for P1, P2 in ((A, B), (B, A)):
                        gx = P2[0] - P1[2]
                        if 0 < gx < lim:
                            y0, y1 = max(P1[1], P2[1]), min(P1[3], P2[3])
                            if y1 - y0 > 0.2 * fh: seg.append(('v', (P1[2] + P2[0]) / 2, y0, y1, gx))
                        gy = P2[1] - P1[3]
                        if 0 < gy < lim:
                            x0, x1 = max(P1[0], P2[0]), min(P1[2], P2[2])
                            if x1 - x0 > 0.2 * fw: seg.append(('h', (P1[3] + P2[1]) / 2, x0, x1, gy))
            # junto los tramos de una misma raya
            seg.sort(key=lambda s: (s[0], round(s[1], 1), s[2]))
            unidos = []
            for s in seg:
                if unidos and unidos[-1][0] == s[0] and abs(unidos[-1][1] - s[1]) < lim / 2 and s[2] <= unidos[-1][3] + lim:
                    u_ = unidos[-1]; unidos[-1] = (u_[0], u_[1], min(u_[2], s[2]), max(u_[3], s[3]), max(u_[4], s[4]))
                else: unidos.append(s)
            ext = lim * 0.6   # las rayas llegan hasta el borde blanco
            for d_, c_, a0, a1, g_ in unidos:
                if d_ == 'v':
                    a0 = FB.extmin.y + 0.0165 * w * u if a0 - FB.extmin.y < 2 * lim else a0 - ext * 0
                    a1 = FB.extmax.y - 0.0165 * w * u if FB.extmax.y - a1 < 2 * lim else a1
                    rayas.append({'t': 'ln', 'x': round((c_ - FB.center.x) / u, 3), 'y': round(-((a0 + a1) / 2 - FB.center.y) / u, 3), 'len': round((a1 - a0) / u, 3), 'w': round(g_ / u, 3), 'rot': 90})
                else:
                    a0 = FB.extmin.x + 0.0165 * w * u if a0 - FB.extmin.x < 2 * lim else a0
                    a1 = FB.extmax.x - 0.0165 * w * u if FB.extmax.x - a1 < 2 * lim else a1
                    rayas.append({'t': 'ln', 'x': round(((a0 + a1) / 2 - FB.center.x) / u, 3), 'y': round(-(c_ - FB.center.y) / u, 3), 'len': round((a1 - a0) / u, 3), 'w': round(g_ / u, 3), 'rot': 0})
            # huecos dentro de los paneles (flechas, dibujos en blanco)
            nh = 0
            for pn in paneles:
                for ring in pn.interiors:
                    hp = SP(ring)
                    if hp.area < 0.002 * fw * fh: continue
                    bx = hp.bounds; size = max(bx[2] - bx[0], bx[3] - bx[1]); cx_, cy_ = (bx[0] + bx[2]) / 2, (bx[1] + bx[3]) / 2; kk = 100 / size
                    if hp.area > 0.25 * fw * fh: continue   # el hueco del marco
                    if any(rb and rb.extmin.x <= cx_ <= rb.extmax.x and rb.extmin.y <= cy_ <= rb.extmax.y for rb in (bs.get(id(e)) for e in resto if color_de(e) != color)): continue   # ya hay algo dibujado ahí
                    cod = 'H%02d_%02d' % (i, nh); nh += 1
                    lib[cod] = {'nom': 'Parte de ejemplo %d' % i, 'tipo': 'parte', 'auto': True, 'w': round((bx[2] - bx[0]) * kk, 1), 'h': round((bx[3] - bx[1]) * kk, 1),
                                'items': [{'t': 'F', 'c': '#ffffff', 'r': [[[round((x - cx_) * kk, 2), round(-(y - cy_) * kk, 2)] for x, y in list(ring.coords)[:-1]]]}]}
                    rayas.append({'t': 'g', 'cod': cod, 'x': round((cx_ - FB.center.x) / u, 3), 'y': round(-(cy_ - FB.center.y) / u, 3), 'tam': round(size / u, 3), 'rot': 0})
    fcx, fcy = FB.center.x, FB.center.y
    M = lambda x, y: [round((x - fcx) / u, 3), round(-(y - fcy) / u, 3)]
    elems = []
    grupos = agrupar(resto, 0.004 * fw)
    usados = set()
    for j, g in enumerate(grupos):
        it = capturar(g)
        # lo que es del mismo color que el fondo (líneas de construcción, bordes) no se ve: se saca
        def clase(c):
            c = c[:7].lower(); r_, g_, b_ = int(c[1:3], 16), int(c[3:5], 16), int(c[5:7], 16)
            return 'azul' if b_ > 120 and b_ > r_ + 40 and b_ > g_ + 20 else 'verde' if g_ > 140 and g_ > r_ + 30 and g_ > b_ + 30 else c
        it = [x for x in it if clase(x[1]) != color]
        r = normalizar(it)
        if not r: continue
        gb = bbox.extents(g, fast=True)
        cod = 'E%02d_%02d' % (i, j)
        el = {'t': 'g', 'cod': cod, 'x': 0, 'y': 0, 'tam': round(r['size'] / u, 3)}
        el['x'], el['y'] = M(r['cx'], r['cy'])
        ent = {'nom': 'Parte de ejemplo %d' % i, 'tipo': 'parte', 'items': r['items'], 'w': r['w'], 'h': r['h']}
        cs = set(x['c'].lower() for x in r['items'])
        if cs <= {'#ffffff', '#000000'}:
            blancos = [x for x in r['items'] if x['t'] == 'F' and x['c'].lower() == '#ffffff']
            area = sum(abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(rr, rr[1:] + rr[:1]))) / 2 for x in blancos for rr in x['r'][:1])
            if area < 0.4 * r['w'] * r['h']: ent['auto'] = True
        # número de ruta adentro (rutero)
        for t in textos:
            s = texto_plano(t)
            if id(t) in usados or not es_num(s): continue
            th = t.dxf.height if t.dxftype() == 'TEXT' else t.dxf.char_height
            cx, cy = centro_texto(t, s.strip(), th)
            if gb.extmin.x <= cx <= gb.extmax.x and gb.extmin.y <= cy <= gb.extmax.y and max(gb.size.x, gb.size.y) < 6 * th:
                usados.add(id(t)); ent['tipo'] = 'rutero'
                ent['lbl'] = {'x': round((cx - r['cx']) * r['k'], 1), 'y': round(-(cy - r['cy']) * r['k'], 1), 's': round(th * r['k'] / 0.7, 1)}
                el['lbl'] = s.strip(); break
        lib[cod] = ent; elems.append(el)
    for t in textos:
        if id(t) in usados: continue
        s = texto_plano(t).strip()
        if not s: continue
        th = t.dxf.height if t.dxftype() == 'TEXT' else t.dxf.char_height
        cx, cy = centro_texto(t, s, th)
        if t.dxftype() == 'MTEXT' and 'qc' in t.text: cx = fcx
        rot = round(t.dxf.rotation, 1) if t.dxftype() == 'TEXT' else 0
        x, y = M(cx, cy)
        elems.append({'t': 'txt', 'txt': s, 'x': x, 'y': y, 'h': round(th / u, 3), 'rot': -rot})
    elems = rayas + elems
    fondo = {'color': color, 'forma': forma, 'w': w, 'h': h}
    if div is not None: fondo['div'] = div
    plantillas.append({'nom': 'Ejemplo %d' % i, 'fila': i, 'med': med or '', 'fondo': fondo, 'el': elems})


if MODO == 'tabla':
    # filas 1..34, y las que se agreguen después de las flechas (37 en adelante)
    for i in list(range(1, 35)) + list(range(37, len(ys) - 1)):
        ents, der = fila(i, X0, X1)
        if ents: procesar(i, ents, der, ys[i] - ys[i + 1], (X1 - X0) * 0.98)
else:
    # señales sueltas (sin tabla): cada grupo de cosas separado del resto es una señal
    todo = [(e, b) for e, b in info]
    todo.sort(key=lambda x: x[1].extmin.x)
    grupos_s, act, fin = [], [], None
    for e, b in todo:
        if act and b.extmin.x > fin + 5: grupos_s.append(act); act = []; fin = None
        act.append(e); fin = b.extmax.x if fin is None else max(fin, b.extmax.x)
    if act: grupos_s.append(act)
    for k, g in enumerate(grupos_s):
        planos = []
        for e in g: planos += aplanar(e)
        bb = bbox.extents(g, fast=True)
        procesar(100 + k, planos, [], bb.size.y * 1.05 + 1, bb.size.x * 1.05 + 1)
json.dump({'lib': lib, 'plantillas': plantillas}, open(OUT, 'w'))
print('lib', len(lib), 'plantillas', len(plantillas))
for p in plantillas: print(p['fila'], p['fondo'], len(p['el']), [e.get('txt') or e.get('lbl') or e.get('cod') or e['t'] for e in p['el']][:8])
