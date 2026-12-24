#!/usr/bin/env python3
"""ORÁCULO DE CARRETERAS v4 (pasada 26): SIN revisión a ojo. Todo es determinista y reproducible desde los píxeles del módulo.
Tinta de carretera: R-G>5, R<200, B<130, R>60 (familia marrón, incluye trazos discontinuos). Conectividad: cierre morfológico elíptico de K px, recorte al polígono del locale dilatado 6 px, cada cruce anclado a la tinta más cercana (≤14 px).
REGLA DURA (prueba de píxeles): si dos cruces de un locale están unidos por tinta con cierre K=5 (huecos ≤5 px), los datos DEBEN darles la misma clase (continuidad: una intersección no rompe una carretera). 0 violaciones exigidas.
EVIDENCIA ESCALONADA de las parejas que los datos dan por conectadas: T1 (K=5), T2 (K=9), T3 (K=15), T4 = sin soporte de píxeles. T4 NO es una prueba de error: a K≥9 los trazos finos se funden con otras carreteras, así que ese método no puede decidir. Las parejas T4 se listan DENTRO del oráculo (tabla congelada), y el oráculo falla si aparece una T4 nueva o si desaparece soporte.
LÍMITE: la conectividad de las parejas T4 no puede verificarse con exactitud desde el raster (no existe otra fuente legible por máquina: el módulo VASSAL no contiene datos de carreteras). 
Uso: python3 oraculo_carreteras_v4.py <BOARD.BIG.jpg> <data.json> [--freeze]"""
import sys, os, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pixel_conn as P
img, dj = sys.argv[1], sys.argv[2]; P.set_ink(img); d = json.load(open(dj)); dc = P.datacon(d)
r5, r9, r15 = P.conn(d, 5), P.conn(d, 9), P.conn(d, 15)
fail = []
viol = [k for k, v in r5.items() if v and not dc(*k)]
print('REGLA DURA K=5: parejas con tinta continua y clases distintas en los datos:', len(viol), viol); 
if viol: fail.append('regla dura')
dat = [k for k in r5 if dc(*k)]
t1 = [k for k in dat if r5[k]]; t2 = [k for k in dat if not r5[k] and r9[k]]; t3 = [k for k in dat if not r5[k] and not r9[k] and r15[k]]; t4 = sorted(k for k in dat if not r5[k] and not r9[k] and not r15[k])
print('PAREJAS CONECTADAS EN LOS DATOS:', len(dat), '| T1 (K5, prueba fuerte):', len(t1), '| T2 (K9):', len(t2), '| T3 (K15):', len(t3), '| T4 sin soporte de píxeles:', len(t4))
FROZEN = json.loads(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'carreteras_t4_congeladas.json')).read()) if os.path.exists(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'carreteras_t4_congeladas.json')) else None
here = os.path.dirname(os.path.abspath(__file__))
if '--freeze' in sys.argv:
    json.dump(t4, open(os.path.join(here, 'carreteras_t4_congeladas.json'), 'w')); print('congeladas', len(t4)); sys.exit(0)
fz = {tuple(x) for x in FROZEN}
nuevas = [k for k in t4 if k not in fz]
print('T4 nuevas respecto a la tabla congelada (dentro del oráculo):', len(nuevas), nuevas)
if nuevas: fail.append('T4 nuevas')
if len(t4) > len(fz): fail.append('crece T4')
print('RESIDUO NO VERIFICABLE EXACTAMENTE (tabla congelada):', len(fz), 'parejas en', len({k[0] for k in fz}), 'locales')
print('RESULTADO:', 'OK' if not fail else 'FALLOS ' + str(fail)); sys.exit(1 if fail else 0)
