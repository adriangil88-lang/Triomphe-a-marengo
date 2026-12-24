#!/usr/bin/env python3
"""Síntesis de los DOS métodos independientes de carreteras locales (máscara: capa3_discrepancias.json; geodésico: geodesico_discrepancias.json)
y de la revisión visual (hoja de contacto con cruces rotulados por locale). Ejecutar tras oraculo_tablero.py y oraculo_geodesico.py.
Clasificación de cada pareja (locale, cruce, cruce) discrepante:
  A  discrepante en AMBOS métodos y confirmado a ojo que los DATOS son coherentes con la imagen  -> falso positivo de los métodos
  B  discrepante en AMBOS métodos y dudoso a ojo (posible error real de datos)
  C  discrepante en AMBOS métodos, sin revisar a ojo
  D  discrepante solo en UNO de los métodos, sin revisar a ojo
Sale con 1 si B+C+D aumentan sobre el tope registrado."""
import json, sys
a = {(x[0], min(x[1], x[2]), max(x[1], x[2])) for x in json.load(open('capa3_discrepancias.json'))}
g = {(x[0], x[1], x[2]) for x in json.load(open('geodesico_discrepancias.json'))}
A_OK = {10: 'cruces 7,18,22 sobre la misma carretera por Marengo', 23: 'calles de Castelceriolo 55,58,59 unidas', 25: '33 y 34 en la misma carretera del borde oeste',
        38: '63-78-79 unidos por el camino local horizontal', 40: '84,85,87 agrupados en el borde este', 47: '99,100,101 unidos por el camino que sigue el borde'}
A_PAIRS = {(52,84,115):'cruces pegados en el borde sur, misma carretera',(53,85,119):'camino curvo que une 85 con 119',(53,87,119):'ídem',(53,118,119):'ídem',(59,101,103):'camino N-S continuo entre 101 y 103',(61,110,133):'adyacentes sobre la carretera del borde sur',(62,111,133):'adyacentes sobre el camino del borde norte'}
B_DUDOSO = {41: 'carretera local desde 68 cruza la principal sin que los datos la unan (68:cc1 frente a 89,90:cc2)'}
cls = {'A': [], 'B': [], 'C': [], 'D': []}
for k in sorted(a | g):
    both = k in a and k in g
    if both and (k[0] in A_OK or k in A_PAIRS): cls['A'].append(k)
    elif both and k[0] in B_DUDOSO: cls['B'].append(k)
    elif both: cls['C'].append(k)
    else: cls['D'].append(k)
print('CARRETERAS LOCALES — síntesis de dos métodos independientes + revisión visual')
print('  A falsos positivos de los métodos (datos coherentes a ojo):', len(cls['A']), '| B dudosas (posible error de datos):', len(cls['B']), '| C ambos métodos, sin revisar:', len(cls['C']), '| D un solo método, sin revisar:', len(cls['D']))
for t in 'BC': print('  clase', t, ':', ', '.join('L%d:%d-%d' % k for k in cls[t]))
print('  clase B motivos:', B_DUDOSO)
print('  clase D (lista):', ', '.join('L%d:%d-%d' % k for k in cls['D']))
TOPE = {'B': 2, 'C': 10, 'D': 152}
over = [t for t in TOPE if len(cls[t]) > TOPE[t]]
print('RESULTADO:', 'FALLO (aumentan ' + ','.join(over) + ')' if over else 'OK CON RESIDUO SIN RESOLVER (B+C+D = %d parejas no confirmadas)' % sum(len(cls[t]) for t in 'BCD'))
sys.exit(1 if over else 0)
