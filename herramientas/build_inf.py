import json, sys
sys.path.insert(0, '/home/claude/cat')
src = open('/home/claude/cat/build.py').read(); src = src[:src.index('# código, nombre')]
exec(src)  # dp, dpring, enc
D = json.load(open(sys.argv[2] if len(sys.argv) > 2 else 'inf.json'))
PAL = []
def pal(c):
    c = c.lower()
    if c not in PAL: PAL.append(c)
    return PAL.index(c)
lib = {}
for cod, it in D['lib'].items():
    partes = []
    for x in it['items']:
        if x['t'] == 'F':
            rings = [enc(dpring(r, 0.25)) for r in x['r']]; rings = [r for r in rings if len(r) >= 6]
            if rings: partes.append('F' + chr(48 + pal(x['c'])) + ' '.join(rings))
        else:
            pp = x['p']; cerr = len(pp) > 3 and abs(pp[0][0] - pp[-1][0]) < 1e-6 and abs(pp[0][1] - pp[-1][1]) < 1e-6
            q = enc(dpring(pp[:-1], 0.25) + [pp[0]]) if cerr else enc(dp(pp, 0.25))
            if len(q) >= 4: partes.append('S' + chr(48 + pal(x['c'])) + q)
    if not partes: continue
    e = {'nom': it['nom'], 'tipo': it['tipo'], 'd': '!'.join(partes), 'w': it['w'], 'h': it['h']}
    if it.get('auto'):
        # color de "tinta" del elemento (el que se cambia según el fondo): el que más aparece entre negro y blanco
        cnt = {'#000000': 0, '#ffffff': 0}
        for x in it['items']:
            c = x['c'].lower()
            if c in cnt and x['t'] == 'F': cnt[c] += sum(abs(sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(r, r[1:] + r[:1]))) / 2 for r in x['r'])
            elif c in cnt: cnt[c] += 0.01
        e['auto'] = 'n' if cnt['#000000'] >= cnt['#ffffff'] else 'b'
        # pictogramas: si tienen algo en negro, el dibujo es negro (el blanco son detalles adentro)
        if it['tipo'] == 'pic' and any(x['c'].lower() == '#000000' for x in it['items']): e['auto'] = 'n'
    if it.get('lbl'): e['lbl'] = it['lbl']
    lib[cod] = e
pl = list(D['plantillas'])   # todas, también los fondos vacíos
for p in pl:
    p['el'] = [e for e in p['el'] if e['t'] != 'g' or e['cod'] in lib]
assert len(PAL) < 70, PAL
open(sys.argv[1], 'w').write('// Catálogo de señales informativas: elementos y plantillas (generado desde el DXF del usuario)\nwindow.INF_COLORES=' + json.dumps(PAL) + ';\nwindow.INF_LIB=' + json.dumps(lib, ensure_ascii=False, separators=(',', ':')) + ';\nwindow.INF_PLANTILLAS=' + json.dumps(pl, ensure_ascii=False, separators=(',', ':')) + ';\n')
print(len(lib), len(pl), PAL)
