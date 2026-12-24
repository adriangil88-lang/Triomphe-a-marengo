'use strict';
/* ORÁCULO 29 — TABLA DE RESIDUOS DE MUTACIÓN (dentro del oráculo, no como nota). Lee mut5_resultados.json (mutación completa de la pasada 30, motor actual)
   y exige que todo mutante superviviente figure en TABLA con su motivo y que la tabla no tenga entradas que ya no sobreviven. Falla ante un superviviente nuevo.
   EQ = equivalente (el cambio no altera ninguna conducta observable, razonado); INALC = rama inalcanzable por invariante del motor. No queda ningún ABIERTO. */
const R = Object.assign({}, require('./mut5_resultados.json'), require('./mut6_resultados.json'), require('./mut7_resultados.json'), Object.fromEntries(Object.entries(require('./mut8_resultados.json')).map(([k, v]) => ['ai:' + k, v]))); // ai:… = mutación de ai.js (aprendizaje, determinización, partidas de entrenamiento; pasada 33) // mut7: preparación, índices y consultas, líneas 5–99 (pasada 32) // mut5: líneas de reglas ≥245 (pasada 30); mut6: turno, moral y fin de partida, líneas 100–244 (pasada 31)
const TABLA = {
 '382:5': ['EQ', 'lastComp nunca es null en esa rama'], '438:9': ['INALC', "la 'W' final nunca se registra"], '440:10': ['EQ', 'las firmas son únicas'],
 '481:6': ['EQ', 'reservas francesas siempre organizadas; continue redundante'], '482:11': ['EQ', 'ídem'], '482:6': ['EQ', 'ídem'], '483:10': ['EQ', 'ídem'],
 '491:10': ['EQ', 'el ataque es siempre el último paso'], '491:11': ['EQ', 'ídem'], '499:4': ['EQ', 'la continuación filtra a caballería internamente'], '593:4': ['EQ', 'ídem'],
 '501:4': ['INALC', 'c0 falso de todos modos'], '504:4': ['INALC', 'rama inalcanzable'], '656:2': ['EQ', 'con una pieza free<1 && free>0 es falso'], '922:4': ['EQ', 'export de módulo en node'],
 '132:6': ['EQ', 'endTurn ya oculta todas las piezas antes de startTurn; al crear la partida ninguna está revelada'], '132:4': ['EQ', 'ídem'],
 '174:3': ['EQ', 'los ids de locale empiezan en 1, así que pick>=0 y pick>0 coinciden (el -1 es «no devolver»)'], '228:3': ['EQ', 'ídem (pk>=0 frente a pk>0 con ids ≥1)'],
 '207:2': ['EQ', 'invariante: nunca hay una entrada de moral comprometida con valor 0 (se borra al llegar a 0)'], '224:2': ['EQ', 'ídem'],
 'ai:102:0': ['EQ', 'iteración extra de sample(): p[p.length] es undefined, a pasa a NaN y r<NaN es falso; se devuelve el mismo último índice'],
 'ai:347:4': ['EQ', 'cota del bucle de selfPlayGame (40 turnos): la partida termina siempre a los 32 turnos como máximo y el oráculo 28 exige over y turnNo≤34'], 'ai:348:5': ['EQ', 'resultado por moral solo si no hay final; el oráculo 28 exige final en selfPlayGame y play, así que es inalcanzable'],
 'ai:369:0': ['EQ', 'cota del bucle de play(): ídem'], 'ai:370:3': ['EQ', 'ídem (final siempre fijado)'], 'ai:370:5': ['EQ', 'ídem'],
 '553:2': ['EQ', 'T.man[key] es undefined o ≥1, nunca 0 ni negativo: `>0` y `>=0` dan el mismo `first`'], '793:3': ['EQ', 'id>=0 frente a id>0: la pieza 0 es infantería, nunca artillería ofrecida']
};
const vivos = Object.entries(R).filter(([, x]) => !x.muerto).map(([k]) => k);
const noListados = vivos.filter(k => !TABLA[k]); const yaMuertos = Object.keys(TABLA).filter(k => !vivos.includes(k));
const cnt = {}; for (const k of vivos) { const m = TABLA[k] ? TABLA[k][0] : 'NUEVO'; cnt[m] = (cnt[m] || 0) + 1; }
console.log(JSON.stringify({ mutantes: Object.keys(R).length, supervivientes: vivos.length, por_motivo: cnt, nuevos_no_listados: noListados, listados_que_ya_no_sobreviven: yaMuertos }, null, 1));
process.exit(noListados.length || yaMuertos.length ? 1 : 0);
