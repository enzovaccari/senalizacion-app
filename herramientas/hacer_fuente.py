# Arma la fuente DNV (TTF) a partir del DXF dibujado por el usuario.
# Mayúsculas y minúsculas: bloques "XC2000"/"x.C2000" con el contorno (HATCH) y dos cajas en la capa
# "Bloques" que marcan el ancho de la letra (con su espacio) y la línea de base.
# Números, coma, punto, Ñ y ñ: sueltos en el espacio modelo.
import sys, ezdxf
from ezdxf import bbox, path as zpath
from shapely.geometry import Polygon, box as sbox
from shapely.ops import unary_union
from shapely.geometry.polygon import orient
from shapely import affinity
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

SRC, OUT = sys.argv[1], sys.argv[2]
doc = ezdxf.readfile(SRC); msp = doc.modelspace()
INS = [e for e in msp if e.dxftype() == 'INSERT']
K = INS[0].dxf.xscale                      # escala de los bloques en el modelo
CAP = 4.0                                   # alto de mayúscula en unidades del bloque
UPM = 1000; S = 700 / CAP                   # mayúscula = 700 unidades (como Arial)

def poly_hatch(h, m=None):
    g = None
    for p in zpath.from_hatch(h):
        pts = [(v.x, v.y) for v in p.flattening(0.004)]
        if len(pts) < 3: continue
        pg = Polygon(pts).buffer(0)
        g = pg if g is None else g.symmetric_difference(pg)
    return g

def glifo_de(hatches, x0, base, esc=1.0):
    g = unary_union([poly_hatch(h) for h in hatches])
    g = affinity.translate(g, -x0, -base)
    return affinity.scale(g, esc * S, esc * S, origin=(0, 0))

glifos = {}   # nombre -> (geom, avance)
for e in INS:
    n = e.dxf.name; ch = n[0]
    blk = doc.blocks.get(n)
    hs = [x for x in blk if x.dxftype() == 'HATCH']
    cajas = [bbox.extents([x]) for x in blk if x.dxf.layer == 'Bloques']
    arriba = max(cajas, key=lambda b: b.extmax.y); x0, x1 = arriba.extmin.x, arriba.extmax.x
    base = arriba.extmin.y
    g = glifo_de(hs, x0, base)
    glifos[ch] = (g, (x1 - x0) * S)

# lado promedio a cada costado en las mayúsculas (para los números)
lados = []
for ch, (g, av) in glifos.items():
    if ch.isupper() and not g.is_empty:
        b = g.bounds; lados += [b[0], av - b[2]]
lado = sorted(lados)[len(lados) // 2]

# sueltos en el modelo: agrupo hatches por su posición
sueltos = [e for e in msp if e.dxftype() == 'HATCH']
def bb(e): return bbox.extents([e])
filas = {'1234': 998, '567': 715, '8,.90': 440}   # línea de base de cada fila de números
def en(xa, xb, ya, yb): return [h for h in sueltos if xa <= bb(h).center.x <= xb and ya <= bb(h).center.y <= yb]
nums = sorted([h for h in sueltos if bb(h).extmin.x > 5900], key=lambda h: (-round(bb(h).center.y / 250), bb(h).center.x))
orden = list('1234') + list('567') + list('8,.90')
assert len(nums) == len(orden), len(nums)
for ch, h in zip(orden, nums):
    b = bb(h); fila = next(f for f in filas if ch in f); base = filas[fila]
    if ch not in ',.': base = b.extmin.y      # los números apoyan justo en la base
    g = glifo_de([h], b.extmin.x, base, 1 / K)
    w = (b.extmax.x - b.extmin.x) / K * S
    l = lado if ch not in ',.' else lado * 0.8
    glifos[ch] = (affinity.translate(g, l, 0), w + 2 * l)
# Ñ y ñ (con su caja)
for xa, xb, ch in [(3790, 3980, 'Ñ'), (3430, 3590, 'ñ')]:
    hs = [h for h in sueltos if xa <= bb(h).center.x <= xb]
    cajas = [bbox.extents([x]) for x in msp if x.dxftype() == 'LWPOLYLINE' and x.dxf.layer == 'Bloques' and xa <= bbox.extents([x]).center.x <= xb]
    arriba = max(cajas, key=lambda b: b.extmax.y)
    glifos[ch] = (glifo_de(hs, arriba.extmin.x, arriba.extmin.y, 1 / K), (arriba.extmax.x - arriba.extmin.x) / K * S)

# caracteres que no vinieron dibujados: los armo con el grueso de trazo de la letra I
gI = glifos['I'][0].bounds; TR = gI[2] - gI[0]
def acento(base, alto_sobre):
    g, av = glifos[base]; b = g.bounds; cx = (b[0] + b[2]) / 2 + TR * 0.15
    y0 = alto_sobre + TR * 0.35; y1 = y0 + TR * 1.1
    tilde = Polygon([(cx - TR * 0.55, y0), (cx + TR * 0.05, y0), (cx + TR * 0.75, y1), (cx + TR * 0.05, y1)])
    return (unary_union([g, tilde]), av)
xalto = glifos['x'][0].bounds[3]
for v in 'AEIOU': glifos[v + '´'] = acento(v, 700)
for v in 'aeou': glifos[v + '´'] = acento(v, xalto)
gi = glifos['i'][0]; partes = sorted(getattr(gi, 'geoms', [gi]), key=lambda p: p.bounds[1])
glifos['i´'] = acento.__wrapped__ if False else None
palo = partes[0]; b = palo.bounds
glifos['i´'] = (unary_union([palo, Polygon([(b[0] - TR*0.1, xalto + TR*0.35), (b[2] - TR*0.3, xalto + TR*0.35), (b[2] + TR*0.5, xalto + TR*1.45), (b[2] - TR*0.2, xalto + TR*1.45)])]), glifos['i'][1])
m = 350; w = 520
glifos['-'] = (sbox(lado, m - TR / 2, lado + w * 0.75, m + TR / 2), w * 0.75 + 2 * lado)
glifos['+'] = (unary_union([sbox(lado, m - TR / 2, lado + w, m + TR / 2), sbox(lado + w / 2 - TR / 2, m - w / 2, lado + w / 2 + TR / 2, m + w / 2)]), w + 2 * lado)
glifos['/'] = (Polygon([(lado, 0), (lado + TR * 1.2, 0), (lado + 420, 700), (lado + 420 - TR * 1.2, 700)]), 420 + 2 * lado)
glifos[' '] = (Polygon(), 0.75 * 700)

nombres = {'´': 'acute'}
UNI = {}
def gname(ch):
    if ch == ' ': return 'space'
    if ch.endswith('´'): return ch[0] + 'acute'
    return {'Ñ': 'Ntilde', 'ñ': 'ntilde', '-': 'hyphen', '+': 'plus', '/': 'slash', ',': 'comma', '.': 'period',
            '0': 'zero', '1': 'one', '2': 'two', '3': 'three', '4': 'four', '5': 'five', '6': 'six', '7': 'seven', '8': 'eight', '9': 'nine'}.get(ch, ch)
def cp(ch):
    if ch.endswith('´'): return ord({'A': 'Á', 'E': 'É', 'I': 'Í', 'O': 'Ó', 'U': 'Ú', 'a': 'á', 'e': 'é', 'i': 'í', 'o': 'ó', 'u': 'ú'}[ch[0]])
    return ord(ch)

orden = ['.notdef'] + [gname(c) for c in glifos]
fb = FontBuilder(UPM, isTTF=True); fb.setupGlyphOrder(orden)
cmap = {cp(c): gname(c) for c in glifos}
cmap[0x2212] = 'hyphen'; cmap[0x2013] = 'hyphen'
fb.setupCharacterMap(cmap)
ttg, met = {}, {}
def dibujar(g):
    pen = TTGlyphPen(None)
    for p in getattr(g, 'geoms', [g]) if not g.is_empty else []:
        p = orient(p, sign=-1.0)
        for ring in [p.exterior, *p.interiors]:
            pts = [(round(x), round(y)) for x, y in ring.coords[:-1]]
            pts = [q for i, q in enumerate(pts) if q != pts[i - 1]]
            if len(pts) < 3: continue
            pen.moveTo(pts[0]); [pen.lineTo(q) for q in pts[1:]]; pen.closePath()
    return pen.glyph()
ttg['.notdef'] = TTGlyphPen(None).glyph(); met['.notdef'] = (500, 0)
for c, (g, av) in glifos.items():
    n = gname(c); ttg[n] = dibujar(g if g is not None else Polygon())
    met[n] = (round(av), round(g.bounds[0]) if g is not None and not g.is_empty else 0)
fb.setupGlyf(ttg); fb.setupHorizontalMetrics(met)
fb.setupHorizontalHeader(ascent=900, descent=-260)
fb.setupNameTable({'familyName': 'DNV', 'styleName': 'Regular', 'uniqueFontIdentifier': 'DNV-Regular', 'fullName': 'DNV', 'psName': 'DNV-Regular'})
fb.setupOS2(sTypoAscender=900, sTypoDescender=-260, usWinAscent=1000, usWinDescent=300, sxHeight=round(xalto), sCapHeight=700)
fb.setupPost(); fb.save(OUT)
print('glifos', len(glifos), 'lado', round(lado), 'trazo', round(TR), 'xalto', round(xalto))
