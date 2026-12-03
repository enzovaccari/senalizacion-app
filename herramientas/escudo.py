# Vectoriza el escudo (PNG sacado del rótulo del MTOP) en anillos por color -> escudo.js
# uso: python3 escudo.py escudo.png ../escudo.js
import sys, json, cv2, numpy as np
img = cv2.imread(sys.argv[1]); img = cv2.resize(img, None, fx=4, fy=4, interpolation=cv2.INTER_CUBIC)
b, g, r = [img[:, :, i].astype(int) for i in range(3)]
H = img.shape[0]
mascaras = {
  '#1f3c96': ((b > r + 50) & (b > g + 20)),
  '#ffd400': ((r > 180) & (g > 150) & (b < 140)),
}
capas = []
for color, m in mascaras.items():
  m = cv2.morphologyEx(m.astype(np.uint8) * 255, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
  cs, _ = cv2.findContours(m, cv2.RETR_TREE, cv2.CHAIN_APPROX_NONE)
  rings = []
  for c in cs:
    if cv2.contourArea(c) < 40: continue
    a = cv2.approxPolyDP(c, 1.6, True).reshape(-1, 2)
    if len(a) < 3: continue
    rings.append([[round(x / H, 4), round(y / H, 4)] for x, y in a])
  capas.append({'color': color, 'rings': rings})
  print(color, len(rings), sum(len(x) for x in rings))
open(sys.argv[2], 'w').write('// Escudo del rótulo del MTOP, vectorizado (herramientas/escudo.py). Alto = 1, x de 0 a ' + str(round(img.shape[1] / H, 4)) + '\nwindow.ESCUDO = ' + json.dumps({'w': round(img.shape[1] / H, 4), 'capas': capas}, separators=(',', ':')) + ';\n')
