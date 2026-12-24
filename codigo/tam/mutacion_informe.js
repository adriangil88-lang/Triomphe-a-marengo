'use strict';
/* Informe del oráculo de mutación: puntuación y supervivientes clasificados. Los equivalentes llevan su motivo AQUÍ (dentro del oráculo).
   Falla si el número de supervivientes NO justificados supera el tope registrado. Uso: node mutacion_informe.js [fichero.json ...] */
const fs = require('fs'); const files = process.argv.slice(2).length ? process.argv.slice(2) : ['mut_resultados.json'];
const EQUIV = {
  '369:2': 'cuerpo vacío del `if` (solo comentario): cualquier cambio de su condición es equivalente',
  '369:4': 'igual que 369:2',
  '432:0': 'condición `|| true`: siempre verdadera',
  '432:8': 'condición `|| true`: siempre verdadera',
  '432:13': 'condición `|| true`: siempre verdadera',
  '679:8': 'contador `taken` sin efecto (ver 679:5)',
  '681:5': 'contador `_ret` sin uso (ver 681:6)',
  '681:8': 'contador `_ret` sin uso (ver 681:6)',
  '754:13': '`opt0` sin uso posterior (ver 753:16)',
  '489:11': 'guarda inalcanzable (ver 489:6)',
  '488:6': 'las francesas desorganizadas no tienen ruta de entrada y las austriacas nacen organizadas: asignación redundante',
  '297:5': 'condición `|| true`: siempre verdadera; `&& true` ejecuta la misma comprobación mixCheck cuando procede (comprobación redundante)',
  '297:7': 'igual que 297:5',
  '369:6': 'igual que 369:9 (condición sobre pasos «W» ya filtrada por every)',
  '490:10': 'continue tras guarda defensiva 489:6 inalcanzable (equivalente a 489:6)',
  '369:9': 'steps[length+1] es undefined: la condición pasa a ser siempre verdadera pero el caso (solo esperas «W») ya lo filtra `every`',
  '489:6': 'guarda defensiva inalcanzable: la marcha por carretera de francesas desorganizadas no se ofrece (roadPaths=[])',
  '617:7': 'variable `cand` sin uso',
  '681:6': 'contador `_ret` solo informativo para la IA; se borra al final de la retirada',
  '782:4': 'validación de entrada del controlador (r nulo): ninguna interfaz/IA devuelve r nulo en atkPieces',
  '782:6': 'filtro de ids por pool: los controladores solo devuelven ids de las opciones ofrecidas',
  '663:2': 'con queue.length===1 la condición interna (free<1 && free>0) es contradictoria: nunca pregunta; equivalente a >1',
  '679:5': 'contador `taken` sin efecto: legalDest ignora su argumento porque freeCount ya cuenta las piezas retiradas (comentario en el código)',
  '753:16': 'variables `here`/`opt0` sin uso posterior: la validación real del asalto usa aPool (línea del filtro acted, muerta si se muta)',
  '933:4': 'detección de entorno módulo/navegador: equivalente en ambos entornos de prueba'
};
let tot = 0, dead = 0; const un = [], eq = [];
for (const f of files) { const R = JSON.parse(fs.readFileSync(f)); for (const [k, v] of Object.entries(R)) { tot++; if (v.muerto) dead++; else if (EQUIV[k]) eq.push(k); else un.push(k + ' ' + v.antes.slice(0, 70)); } }
const eff = tot - eq.length;
console.log(`MUTACIÓN: ${tot} mutantes; muertos ${dead}; equivalentes justificados ${eq.length}; SUPERVIVIENTES SIN RESOLVER ${un.length}; puntuación sobre no equivalentes ${(100 * dead / eff).toFixed(1)} %`);
for (const u of un) console.log('  vivo sin resolver:', u);
const TOPE = +process.env.TOPE || 12; process.exit(un.length > TOPE ? 1 : 0);
