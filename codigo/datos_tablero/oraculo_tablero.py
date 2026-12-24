#!/usr/bin/env python3
"""ORÁCULO DEL TABLERO (carreteras locales y principales) — contrasta data.json con la imagen del tablero del módulo VASSAL.
Uso: python3 oraculo_tablero.py <BOARD.BIG.jpg> <data.json>
Capas: (1) cada cruce tiene carretera en su posición; (2) cada grupo de carretera que cruza una frontera entre locales
tiene un cruce en los datos; (3) la conectividad interior de carreteras (cc) coincide con la imagen.
Las excepciones revisadas a ojo (hoja de contacto, ampliado) están AQUÍ, en el propio oráculo, con su motivo."""
import cv2, json, sys, numpy as np
from scipy import ndimage
img, dj = sys.argv[1], sys.argv[2]
im = cv2.imread(img); rgb = im[:, :, ::-1].astype(int); R, G, B = rgb[:, :, 0], rgb[:, :, 1], rgb[:, :, 2]
brown = ((R > 110) & (R < 200) & (R - B > 45) & (G > 85) & (G < 160) & (R - G > 12) & (B < 125))
main = ((R - G > 55) & (R > 105) & (R < 230) & (B < 130) & ((R - B) > 50))
road = cv2.dilate((brown | main).astype(np.uint8), np.ones((3, 3), np.uint8)); H, W = road.shape
d = json.load(open(dj))
# ---- excepciones revisadas visualmente (todas con motivo) ----
CAPA1_OK = {4: 'carretera pasa a ~12 px del centro (borde de polígono)'}
CAPA2_REVISADOS = {  # grupos de carretera en frontera sin cruce propio en los datos
 (15, 26): 'camino que corre a lo largo de la frontera sin cruzarla', (17, 30): 'camino sin salida que muere en el borde del mapa',
 (22, 23): 'calles del pueblo de Castelceriolo (cruces 55-59 ya cubren el acceso)', (69, 78): 'camino local paralelo a la principal (cruces 154-156)',
 (69, 79): 'camino local paralelo (cruces 177,161)', (85, 86): 'camino del pueblo Moschini (cruces 186-187)'}
fail = []
# CAPA 1
miss1 = []
for c in d['crossings']:
    x, y = int(c['x']), int(c['y']); n = int(road[max(0, y - 9):y + 10, max(0, x - 9):x + 10].sum())
    if n < 25 and c['id'] not in CAPA1_OK: miss1.append(c['id'])
print('CAPA 1 posición de cruces:', len(d['crossings']) - len(miss1), '/', len(d['crossings']), 'con carretera en su sitio; excepciones revisadas:', sorted(CAPA1_OK)); fail += miss1
# CAPA 2
masks = {}
for l in d['locales']:
    m = np.zeros((H, W), np.uint8); cv2.fillPoly(m, [np.array(l['poly'], np.int32)], 1); masks[l['id']] = m
pairs = {(min(a['a'], a['b']), max(a['a'], a['b'])) for a in d['approaches']}; cr = {}
for c in d['crossings']: cr.setdefault((min(c['a'], c['b']), max(c['a'], c['b'])), []).append(c)
extra = []
for (a, b) in sorted(pairs | set(cr)):
    zone = cv2.dilate(masks[a], np.ones((13, 13), np.uint8)) & cv2.dilate(masks[b], np.ones((13, 13), np.uint8)); rz = road & zone
    lab, n = ndimage.label(cv2.dilate(rz, np.ones((9, 9), np.uint8))); comps = []
    for i in range(1, n + 1):
        ys, xs = np.nonzero((lab == i) & (rz > 0))
        if len(xs) >= 12: comps.append((xs.mean(), ys.mean()))
    for q in comps:
        if not any(((q[0] - c['x']) ** 2 + (q[1] - c['y']) ** 2) ** .5 <= 35 for c in cr.get((a, b), [])) and (a, b) not in CAPA2_REVISADOS: extra.append((a, b, round(q[0]), round(q[1])))
print('CAPA 2 carreteras en frontera sin cruce en los datos (no revisadas):', len(extra), extra); fail += extra
# CAPA 3
byloc = {}
for c in d['crossings']:
    for l in (c['a'], c['b']): byloc.setdefault(l, []).append(c)
bad = []; tot = 0
for l in d['locales']:
    cs = byloc.get(l['id'], [])
    if len(cs) < 2: continue
    m = cv2.dilate(masks[l['id']], np.ones((9, 9), np.uint8)); r = cv2.dilate(cv2.erode(road & m, np.ones((2, 2), np.uint8)), np.ones((4, 4), np.uint8)); lab, n = ndimage.label(r); comp = {}
    for c in cs:
        x, y = int(c['x']), int(c['y']); w = lab[max(0, y - 10):y + 11, max(0, x - 10):x + 11]; v = w[w > 0]; comp[c['id']] = int(np.bincount(v).argmax()) if len(v) else 0
    for i in range(len(cs)):
        for j in range(i + 1, len(cs)):
            a_, b_ = cs[i], cs[j]; ca, cb = a_['cc'][str(l['id'])], b_['cc'][str(l['id'])]
            if ca is None or cb is None: continue
            tot += 1
            if (ca == cb) != (comp[a_['id']] == comp[b_['id']] and comp[a_['id']] != 0): bad.append((l['id'], a_['id'], b_['id']))
print(f'CAPA 3 conectividad interior: {tot - len(bad)}/{tot} parejas coinciden con la imagen ({100 * (tot - len(bad)) / tot:.1f}%); discrepancias: {len(bad)} en {len({b[0] for b in bad})} locales')
BASE = 61  # tope de regresión, NO una aceptación: estas parejas están SIN RESOLVER
print('   RESIDUO SIN RESOLVER (límite del método: la máscara de carreteras se funde en cruces/fronteras; revisión visual de ~12 locales no concluyente):', len(bad), 'parejas (lista completa en capa3_discrepancias.json)')
for b_ in bad[:200]: print('     locale %s: cruces %s y %s' % b_)
if len(bad) > BASE: fail.append('capa3 empeora'); print('   FALLO: más discrepancias que el tope de regresión')
json.dump(bad, open('capa3_discrepancias.json', 'w'))
print('RESULTADO:', ('OK (con %d parejas de carretera local sin resolver)' % len(bad)) if not fail else 'FALLOS ' + str(fail[:10]))
