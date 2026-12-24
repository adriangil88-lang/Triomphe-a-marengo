#!/usr/bin/env python3
"""ORÁCULO DEL TABLERO 3 (tercer método, independiente de los de máscara dilatada y de camino geodésico): componentes conexas de la carretera RECORTADA al polígono del locale (sin dilatar el polígono,
para que una carretera vecina no se una a través de la frontera), con cierre morfológico de pequeños huecos y cada cruce anclado al píxel de carretera más cercano dentro del polígono (≤ R px).
Se ejecuta con tres parámetros (cierre 3/5/7 px) y la pareja se da por 'conectada' si lo está en la mayoría. Salida: JSON con (locale, cruce, cruce, datos, imagen_votos)."""
import cv2, json, sys, numpy as np
from scipy import ndimage
im = cv2.imread(sys.argv[1]); d = json.load(open(sys.argv[2])); out = sys.argv[3]
rgb = im[:, :, ::-1].astype(int); R, G, B = rgb[:, :, 0], rgb[:, :, 1], rgb[:, :, 2]
brown = ((R > 110) & (R < 200) & (R - B > 45) & (G > 85) & (G < 160) & (R - G > 12) & (B < 125)); main = ((R - G > 55) & (R > 105) & (R < 230) & (B < 130) & ((R - B) > 50))
road0 = (brown | main).astype(np.uint8); H, W = road0.shape
byloc = {}
for c in d['crossings']:
    for l in (c['a'], c['b']): byloc.setdefault(l, []).append(c)
res = []; npair = 0
for l in d['locales']:
    cs = [c for c in byloc.get(l['id'], []) if c['cc'].get(str(l['id'])) is not None]
    if len(cs) < 2: continue
    m = np.zeros((H, W), np.uint8); cv2.fillPoly(m, [np.array(l['poly'], np.int32)], 1)
    ys, xs = np.nonzero(m); y0, y1, x0, x1 = max(ys.min() - 20, 0), min(ys.max() + 21, H), max(xs.min() - 20, 0), min(xs.max() + 21, W)
    mm = m[y0:y1, x0:x1]; rr = road0[y0:y1, x0:x1]
    votes = {}
    for k in (3, 5, 7):
        r = cv2.morphologyEx(rr, cv2.MORPH_CLOSE, np.ones((k, k), np.uint8)) & cv2.dilate(mm, np.ones((5, 5), np.uint8))   # tolerancia de 2 px en el borde
        lab, n = ndimage.label(r, structure=np.ones((3, 3)))
        dist, idx = ndimage.distance_transform_edt(lab == 0, return_indices=True)
        comp = []
        for c in cs:
            x, y = int(c['x']) - x0, int(c['y']) - y0; y = min(max(y, 0), lab.shape[0] - 1); x = min(max(x, 0), lab.shape[1] - 1)
            comp.append(int(lab[idx[0][y, x], idx[1][y, x]]) if dist[y, x] <= 14 else -1 - len(comp))
        for i in range(len(cs)):
            for j in range(i + 1, len(cs)):
                votes[(i, j)] = votes.get((i, j), 0) + (1 if comp[i] == comp[j] and comp[i] > 0 else 0)
    for (i, j), v in votes.items():
        npair += 1; img = v >= 2; dat = cs[i]['cc'][str(l['id'])] == cs[j]['cc'][str(l['id'])]
        if img != dat: res.append((l['id'], cs[i]['id'], cs[j]['id'], 'datos:' + ('conectadas' if dat else 'no'), 'votos_imagen:%d/3' % v))
print(f'METODO3: {npair - len(res)}/{npair} parejas coinciden; discrepancias {len(res)} en {len({r[0] for r in res})} locales')
json.dump(res, open(out, 'w'))
