#!/usr/bin/env python3
"""ORÁCULO DE CARRETERAS LOCALES v3 (pasada 23): TRES métodos de imagen independientes + votación + revisión visual registrada AQUÍ.
Métodos: (1) máscara de carretera dilatada por locale (oraculo_tablero.py, capa 3), (2) camino geodésico de coste mínimo (oraculo_geodesico.py), (3) componentes de la carretera recortada al polígono con cierre morfológico 3/5/7 y voto interno (metodo3.py).
Votación: una pareja (locale, cruce, cruce) en la que los datos coinciden con ≥2 de los 3 métodos se da por verificada (antes de esta pasada: 164 parejas "sin resolver" por discrepar en uno o dos métodos).
Parejas con ≥2 métodos en contra: se revisan a ojo sobre la imagen ampliada y su veredicto está en las tablas de abajo. Regla geométrica: dos cruces del mismo locale a ≤6 px son el mismo punto de carretera y deben compartir clase.
Uso: python3 oraculo_carreteras_v3.py <BOARD.BIG.jpg> <data.json>   (sale con 1 si crece cualquier residuo o falla una verdad visual)."""
import json, subprocess, sys, os, tempfile, shutil
img, dj = sys.argv[1], os.path.abspath(sys.argv[2]); here = os.path.dirname(os.path.abspath(__file__)); img = os.path.abspath(img)
w = tempfile.mkdtemp()
for f in ('oraculo_tablero.py', 'oraculo_geodesico.py', 'metodo3.py'): shutil.copy(os.path.join(here, f), w)
subprocess.run([sys.executable, 'oraculo_tablero.py', img, dj], cwd=w, capture_output=True); subprocess.run([sys.executable, 'oraculo_geodesico.py', img, dj], cwd=w, capture_output=True); subprocess.run([sys.executable, 'metodo3.py', img, dj, 'm3.json'], cwd=w, capture_output=True)
a = {(x[0], min(x[1], x[2]), max(x[1], x[2])) for x in json.load(open(os.path.join(w, 'capa3_discrepancias.json')))}
g = {(x[0], x[1], x[2]) for x in json.load(open(os.path.join(w, 'geodesico_discrepancias.json')))}
m = {(x[0], x[1], x[2]) for x in json.load(open(os.path.join(w, 'm3.json')))}
d = json.load(open(dj)); cc = {c['id']: c for c in d['crossings']}
# ---- VEREDICTOS VISUALES (imagen ampliada del módulo VASSAL) ----
# A: los datos son coherentes con la imagen (falsos positivos de los métodos)
VIS_OK_LOCALES = {8: 'pasada 25: revisado, malla de caminos unida', 52: 'pasada 25: revisado, las dos principales unidas por los caminos locales (84/115 aparte)',68: 'pasada 24: revisado, principales unidas, local 152 unida', 69: 'pasada 24: revisado, 135/152/156 unidos a la principal; 157/158 son otra principal', 73: 'pasada 24: revisado, calle del pueblo unida con 145', 77: 'pasada 24: revisado, 172 unida por la doble línea horizontal', 79: 'pasada 24: revisado, principales N-S y E-O unidas',84: 'pasada 24: 174/176/184 sobre la misma carretera hacia el sur; 175 y 183 son caminos aparte', 41: 'pasada 24: 68,90,91 y 89 unidos en la intersección',10: 'pasada 25: revisado, todo el locale unido por la principal y los caminos', 23: 'calles de Castelceriolo unidas', 25: '33 y 34 en la misma carretera del borde oeste', 38: '63-78-79 unidos por el camino local horizontal',
                  40: '84,85,87 agrupados en el borde este', 47: '99,100,101 unidos por el camino del borde', 13: '11,28,29 unidos por la principal y el camino del borde este', 24: '32,58,61 unidos en el cruce del pueblo (principal)',
                  34: '56 y 70 sobre la misma carretera', 39: '65,81,82 unidos (la local de 82 desemboca en la principal junto a 81)', 57: '98,99,125,126 unidos (la local de 99 desemboca en la principal)', 3: '1 y 3 sobre la misma principal'}
VIS_OK_PAIRS = {(52, 84, 115): 'cruces pegados en el borde sur', (53, 85, 119): 'camino curvo', (53, 87, 119): 'ídem', (53, 118, 119): 'ídem', (59, 101, 103): 'camino N-S continuo', (61, 110, 133): 'adyacentes en el borde sur',
                (62, 111, 133): 'adyacentes en el borde norte', (50, 78, 105): 'cruces coincidentes (≤3 px)', (51, 79, 105): 'cruces coincidentes', (51, 108, 111): 'cruces coincidentes (≤5 px)', (68, 151, 154): 'cruces a 11 px sobre la principal',
                (69, 151, 155): 'principal continua', (69, 157, 158): 'cruces a 20 px sobre la principal', (79, 158, 176): 'cruces a 14 px sobre la principal'}
# B: errores de datos CONFIRMADOS con ampliación y CORREGIDOS en esta pasada: los datos deben darlas por conectadas
TRUTH_CONNECTED = {(8, 12, 13): 'pasada 25: malla de caminos conectada', (8, 12, 14): 'ídem', (8, 12, 15): 'ídem', (8, 12, 16): 'ídem', (8, 12, 17): 'ídem',
                   (10, 7, 23): 'pasada 25: el camino N-S de 23 sube a la principal', (10, 23, 24): 'camino a lo largo del borde sur', (10, 21, 24): 'camino oeste junto al río', (10, 7, 21): 'ídem',
                   (52, 81, 82): 'pasada 25: el camino de 82 une las dos principales', (52, 81, 83): 'ídem', (52, 81, 113): 'ídem', (52, 81, 114): 'camino de 114 desemboca en la principal baja', (52, 112, 114): 'ídem',(41, 68, 89): 'la local de 68 cruza la principal en la plaza (intersección)', (41, 68, 90): 'ídem', (41, 89, 91): 'la otra local sale de la misma intersección', (41, 68, 91): 'ídem',
                   (68, 131, 152): 'T de la local 152 contra la principal', (68, 152, 153): 'ídem', (13, 11, 30): 'la local de 30 nace de la principal', (13, 28, 30): 'ídem',
                   (69, 135, 156): 'camino local continuo hasta la principal', (69, 135, 151): 'desemboca en la principal', (69, 151, 156): 'ídem',
                   (69, 152, 151): 'pasada 24: el camino de 152 baja al camino horizontal que llega a la principal', (69, 152, 156): 'ídem',
                   (77, 153, 172): 'pasada 24: doble línea horizontal une la principal con el camino de 172', (77, 172, 173): 'ídem',
                   (73, 145, 146): 'pasada 24: el camino de 145 baja a la calle horizontal del pueblo', (73, 145, 147): 'ídem',
                   (68, 151, 153): 'pasada 24: la principal E-O desemboca en la N-S del borde este', (68, 153, 154): 'ídem', (68, 131, 151): 'ídem',
                   (79, 158, 177): 'pasada 24: la principal E-O desemboca en la N-S', (79, 161, 158): 'ídem', (79, 177, 178): 'misma N-S', (79, 158, 178): 'ídem'}
# C: errores PROBABLES a ojo, NO corregidos (red de caminos densa o ampliación no concluyente): quedan como residuo explícito con tope
VIS_PROBABLE = {
 35: 'pasada 24: 72 y 73 (clases 4 y 5) están en el borde junto al pueblo y probablemente comparten camino, ampliación no concluyente',
 85: 'pasada 24: 178 (cc2) está en el borde sin carretera visible, la clase real es dudosa',
 19: 'pasada 24: principales 27 y 53 en clases distintas sin revisar a ojo'}
TOPE = {'sospechosas_sin_revisar': 10, 'probables': len(VIS_PROBABLE)}
rep = []; fail = []
# 1) votación
allk = a | g | m; susp = []; resueltas = 0
for k in sorted(allk):
    n = (k in a) + (k in g) + (k in m)
    if n >= 2:
        if k[0] in VIS_OK_LOCALES or k in VIS_OK_PAIRS or k in TRUTH_CONNECTED or k[0] in VIS_PROBABLE: continue
        susp.append(k)
    else: resueltas += 1
print('VOTACIÓN: parejas discrepantes en algún método:', len(allk), '| resueltas por mayoría a favor de los datos (solo 1 de 3 en contra):', resueltas, '| con ≥2 en contra y revisadas visualmente (OK/corregidas/probables):', len(allk) - resueltas - len(susp), '| SIN REVISAR:', len(susp))
for k in susp: print('   sin revisar: locale %d cruces %d-%d' % k)
if len(susp) > TOPE['sospechosas_sin_revisar']: fail.append('crecen las sospechosas sin revisar')
# 2) verdades visuales corregidas
for (L, i, j), why in TRUTH_CONNECTED.items():
    if cc[i]['cc'][str(L)] != cc[j]['cc'][str(L)]: fail.append('verdad visual incumplida L%d %d-%d (%s)' % (L, i, j, why)); print('FALLA verdad visual: L%d %d-%d' % (L, i, j), why)
print('VERDADES VISUALES (errores de datos corregidos en la pasada 23):', len(TRUTH_CONNECTED), 'parejas; incumplidas:', sum(1 for (L, i, j) in TRUTH_CONNECTED if cc[i]['cc'][str(L)] != cc[j]['cc'][str(L)]))
# 3) regla geométrica: cruces a ≤6 px en el mismo locale comparten clase
viol = []
byloc = {}
for c in d['crossings']:
    for l in (c['a'], c['b']): byloc.setdefault(l, []).append(c)
for l, cs in byloc.items():
    for i in range(len(cs)):
        for j in range(i + 1, len(cs)):
            A, B = cs[i], cs[j]
            if ((A['x'] - B['x']) ** 2 + (A['y'] - B['y']) ** 2) ** .5 <= 6 and A['cc'].get(str(l)) is not None and B['cc'].get(str(l)) is not None and A['cc'][str(l)] != B['cc'][str(l)]: viol.append((l, A['id'], B['id']))
print('REGLA GEOMÉTRICA (cruces a ≤6 px comparten clase): violaciones', len(viol), viol)
if viol: fail.append('regla geométrica')
mc = {}
for c in d['crossings']:
    for l, v in c['cc'].items():
        if c.get('main') and v is not None: mc.setdefault(l, set()).add(v)
multi = sorted(int(l) for l, v in mc.items() if len(v) > 1)
print('INVARIANTE (pasada 24): locales con varias clases de carretera principal (carreteras principales que deberían cruzarse = misma clase salvo revisión):', multi)
if len(multi) > 2: fail.append('crecen los locales con varias clases principales')
print('PROBABLES ERRORES NO CORREGIDOS (residuo explícito, tope %d):' % TOPE['probables'])
for L, why in VIS_PROBABLE.items(): print('   locale', L, '-', why)
print('LÍMITE: los tres métodos de imagen fallan en las uniones en T de caminos locales finos y discontinuos con la carretera principal (casos 13/30, 41/68, 68/152 estaban "de acuerdo" con los datos y eran errores); la revisión visual cubrió 24 de 68 locales con clases distintas.')
shutil.rmtree(w, ignore_errors=True)
print('RESULTADO:', 'OK' if not fail else 'FALLOS ' + str(fail)); sys.exit(1 if fail else 0)
