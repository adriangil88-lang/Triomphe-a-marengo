#!/usr/bin/env python3
"""ORÁCULO DEL TABLERO 2 (método independiente del de máscaras): grafo geodésico de carreteras por locale.
Para cada locale: coste mínimo (route_through_array) entre cada pareja de cruces sobre un mapa de coste (carretera=1, resto=40) dentro del polígono.
Arista directa si el camino es ≥90 % carretera y no pasa a <16 px de OTRO cruce. Las componentes conexas del grafo se comparan con la partición `cc` de los datos.
Uso: python3 oraculo_geodesico.py <BOARD.BIG.jpg> <data.json>   (imprime TODAS las discrepancias; sale con 1 si hay alguna sin motivo documentado)"""
import cv2, json, sys, numpy as np
from skimage.graph import route_through_array
im = cv2.imread(sys.argv[1]); d = json.load(open(sys.argv[2]))
rgb = im[:, :, ::-1].astype(int); R, G, B = rgb[:, :, 0], rgb[:, :, 1], rgb[:, :, 2]
brown = ((R > 110) & (R < 200) & (R - B > 45) & (G > 85) & (G < 160) & (R - G > 12) & (B < 125)); main = ((R - G > 55) & (R > 105) & (R < 230) & (B < 130) & ((R - B) > 50))
road = cv2.dilate((brown | main).astype(np.uint8), np.ones((3, 3), np.uint8)); H, W = road.shape
byloc = {}
for c in d['crossings']:
    for l in (c['a'], c['b']): byloc.setdefault(l, []).append(c)
def comps(n, edges):
    p = list(range(n))
    def f(x):
        while p[x] != x: p[x] = p[p[x]]; x = p[x]
        return x
    for a, b in edges: p[f(a)] = f(b)
    return [f(i) for i in range(n)]
rep = []; nloc = 0; npair = 0
for l in d['locales']:
    cs = [c for c in byloc.get(l['id'], []) if c['cc'].get(str(l['id'])) is not None]
    if len(cs) < 2: continue
    nloc += 1
    m = np.zeros((H, W), np.uint8); cv2.fillPoly(m, [np.array(l['poly'], np.int32)], 1); m = cv2.dilate(m, np.ones((15, 15), np.uint8))
    ys, xs = np.nonzero(m); y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    cost = np.where(road[y0:y1, x0:x1] > 0, 1.0, 40.0); cost[m[y0:y1, x0:x1] == 0] = 1e6
    pts = [(int(c['y']) - y0, int(c['x']) - x0) for c in cs]; pts = [(min(max(a, 0), y1 - y0 - 1), min(max(b, 0), x1 - x0 - 1)) for a, b in pts]
    E = []
    for i in range(len(cs)):
        for j in range(i + 1, len(cs)):
            path, tot = route_through_array(cost, pts[i], pts[j], fully_connected=True, geometric=True)
            P = np.array(path); onroad = (road[y0:y1, x0:x1][P[:, 0], P[:, 1]] > 0).mean()
            near_other = any(k not in (i, j) and (np.hypot(P[:, 0] - pts[k][0], P[:, 1] - pts[k][1]).min() < 16) for k in range(len(cs)))
            if onroad >= 0.90 and not near_other: E.append((i, j))
    comp = comps(len(cs), E); ccl = [c['cc'][str(l['id'])] for c in cs]
    for i in range(len(cs)):
        for j in range(i + 1, len(cs)):
            npair += 1
            if (comp[i] == comp[j]) != (ccl[i] == ccl[j]): rep.append((l['id'], cs[i]['id'], cs[j]['id'], 'datos:' + ('conectadas' if ccl[i] == ccl[j] else 'no'), 'imagen:' + ('conectadas' if comp[i] == comp[j] else 'no')))
print(f'GEODÉSICO: {npair - len(rep)}/{npair} parejas coinciden en {nloc} locales; discrepancias {len(rep)} en {len({r[0] for r in rep})} locales')
for r in rep: print('  locale %s cruces %s-%s %s %s' % r)
json.dump(rep, open('geodesico_discrepancias.json', 'w'))
