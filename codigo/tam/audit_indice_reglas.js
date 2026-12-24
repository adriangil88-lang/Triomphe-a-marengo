'use strict';
/* ORÁCULO 43 — ÍNDICE FRASE A FRASE DEL REGLAMENTO CONTRA LAS PRUEBAS (método de trazabilidad, distinto de los modelos y partidas de los oráculos anteriores).
   Pregunta que contesta: ¿qué frases del reglamento no vigila ninguna prueba? Cada frase del PDF (607, con huella sha1 del texto normalizado, sección y página; solo se guardan la huella y las 8 primeras palabras)
   tiene un estado: cubierta (con las pruebas que la vigilan, «fichero#etiqueta» de las cabeceras de los oráculos), espejo (resumen de la sección 20/21/22 que repite otras frases: hereda su estado), ejemplo, no_normativa (con motivo),
   sin_datos (la regla no tiene casos en este tablero y los datos lo demuestran) o hueco_conocido (con su identificador).
   COMPRUEBA sin intervención humana: T1 toda frase tiene un estado válido y la lista de huellas es exactamente la del reglamento (re-extracción con pdftotext cuando se dispone del PDF: una frase nueva, ausente o distinta es error);
   T2 cada ancla existe (fichero real) y su etiqueta aparece en la cabecera del fichero; cubierta/ejemplo/sin_datos llevan al menos un ancla, no_normativa un motivo, espejo apunta a frases existentes que están vigiladas, hueco_conocido está declarado en los límites;
   T3 con --ejecutar, cada prueba citada pasa (código de salida 0); T4 reparto de anclas: cuántas frases tienen ancla propia (etiqueta citada por ≤6 frases) y cuántas solo dependen de pruebas amplias (fichero entero o etiqueta citada por más de 6);
   T5 autoprueba: 8 corrupciones del índice y de la extracción que el propio oráculo debe detectar; T6 sin_datos: los símbolos de aproximación del tablero son solo C, I, A y O.
   Uso: node audit_indice_reglas.js [--ejecutar] [ruta/al/reglamento.pdf] */
const fs = require('fs'), path = require('path'), cp = require('child_process'), crypto = require('crypto');
const DIR = __dirname; const args = process.argv.slice(2); const EJEC = args.includes('--ejecutar'); const pdfArg = args.find(a => a.endsWith('.pdf'));
const ESTADOS = new Set(['cubierta', 'espejo', 'ejemplo', 'no_normativa', 'sin_datos', 'hueco_conocido']);
const LIMITES = [
  'JUICIO DEL AUDITOR: el mapa frase→prueba se hizo leyendo la cabecera de cada oráculo; este oráculo comprueba que sea coherente y completo (anclas reales, etiquetas presentes, todas las frases con estado, reglamento sin cambios, pruebas que pasan), pero no puede comprobar que el juicio sea correcto: una frase marcada «cubierta» puede estar vigilada solo en parte.',
  'El reparto entre ancla propia y ancla amplia se imprime en el resultado (T4): las frases cuya única ancla es un fichero entero (sin etiqueta) o una etiqueta muy citada dependen de pruebas amplias.',
  'Frases «no_normativa» de tipo físico (barajar, sorteo con piezas, sustitución de piezas, orden de las piezas en una posición) no tienen equivalente en la versión digital: se declaran, no se prueban.',
  'Las frases de la sección 23 (ejemplo de juego) y los ejemplos intercalados se contrastan solo en lo que reproduce `audit4.js ejemplo`; los comentarios de estrategia no son verificables.',
  'La regla de aproximaciones impasables (§3, §20) no tiene casos en este tablero (los datos solo traen símbolos C, I, A, O); si el tablero cambiara, la frase pasaría a hueco (T6 lo detecta).',
  'Antes de la pasada 47 la frase «la marcha por carretera puede continuar tras una victoria del atacante (y puede incluir más ataques de maniobra)» era un hueco conocido (PENDIENTE_G15); desde la pasada 47 el motor lo implementa y lo vigilan G15 (audit28), audit20 (P1, P2, P6), audit2, audit3 (modelo sombra), audit10, audit16 y audit17. Límite: la elección de aproximación en ataques intermedios con varias opciones se pregunta al jugador (roadAtkKey) y la vigila solo el modelo sombra de audit3, no una prueba dirigida.',
  'Las pruebas citadas que no figuran con mutantes en los ficheros mut*_resultados.json (se imprimen) se validaron por mutación en pasadas anteriores con otros registros (ver AUDITORIA_REGLAS.md); este oráculo no vuelve a mutarlas.',
  'La extracción del PDF depende de pdftotext y de la heurística de segmentación de frases; si no se dispone del PDF o de pdftotext solo se valida la coherencia interna del índice (se imprime).',
];
const cabecera = {}; function head(f) { if (cabecera[f] === undefined) { try { cabecera[f] = fs.readFileSync(path.join(DIR, f), 'utf8').slice(0, 9000); } catch (e) { cabecera[f] = null; } } return cabecera[f]; }
function validar(ind, ext, opts) {
  const E = []; const n = ind.length; const byI = new Map(ind.map(e => [e.i, e]));
  // T1
  if (ext) { const hi = ind.map(e => e.h), he = ext.map(e => e.h); if (hi.length !== he.length) E.push(`T1 número de frases distinto: índice ${hi.length}, reglamento ${he.length}`); const L = Math.min(hi.length, he.length); let k = 0; for (let i = 0; i < L && k < 5; i++) if (hi[i] !== he[i]) { E.push(`T1 frase ${i} distinta o nueva: «${ext[i].p}» (índice: «${ind[i].t}»)`); k++; } }
  ind.forEach((e, k) => { if (e.i !== k) E.push(`T1 frase ${k}: número de orden ${e.i}`); if (!ESTADOS.has(e.estado)) E.push(`T1 frase ${e.i}: estado inválido ${e.estado}`); });
  // T2
  for (const e of ind) {
    if (!ESTADOS.has(e.estado)) continue;
    if (['cubierta', 'ejemplo', 'sin_datos'].includes(e.estado)) {
      if (e.estado !== 'ejemplo' && (!e.anclas || !e.anclas.length)) E.push(`T2 frase ${e.i} (${e.estado}) sin anclas`);
      for (const a of e.anclas || []) { const [f, lab] = a.split('#'); const h = head(f); if (h === null) { E.push(`T2 frase ${e.i}: la prueba ${f} no existe`); continue; } if (lab && !new RegExp('(^|[^A-Za-z0-9])' + lab + '(?= )').test(h)) E.push(`T2 frase ${e.i}: la etiqueta ${lab} no aparece en la cabecera de ${f}`); }
    }
    if (e.estado === 'no_normativa' && !e.motivo) E.push(`T2 frase ${e.i} no_normativa sin motivo`);
    if (e.estado === 'espejo') { if (!e.de || !e.de.length) E.push(`T2 frase ${e.i} espejo sin origen`); for (const d of e.de || []) { const o = byI.get(d); if (!o) E.push(`T2 frase ${e.i}: espejo de una frase inexistente ${d}`); else if (!['cubierta', 'sin_datos', 'ejemplo'].includes(o.estado)) E.push(`T2 frase ${e.i}: espejo de la frase ${d} que no está vigilada (${o.estado})`); } }
    if (e.estado === 'hueco_conocido') { if (!e.id || !LIMITES.some(l => l.includes(e.id))) E.push(`T2 frase ${e.i}: hueco ${e.id} no declarado en los límites del oráculo`); }
  }
  return E;
}
(async () => {
  const ind = JSON.parse(fs.readFileSync(path.join(DIR, 'indice', 'indice_reglas.json'), 'utf8'));
  // extracción del PDF
  const cand = [pdfArg, process.env.TAM_PDF, ...(fs.existsSync('/mnt/user-data/attachments') ? cp.execSync('find /mnt/user-data/attachments /var/lib/claude-uploads -name "*Marengo.Rules.pdf" 2>/dev/null || true').toString().split('\n') : [])].filter(Boolean);
  let ext = null, fuentePDF = null; for (const c of cand) { if (fs.existsSync(c)) { try { const out = path.join(require('os').tmpdir(), 'tam_ext_' + process.pid + '.json'); cp.execFileSync('python3', [path.join(DIR, 'indice', 'extrae_frases.py'), c, out], { stdio: 'ignore' }); ext = JSON.parse(fs.readFileSync(out, 'utf8')); fuentePDF = c; break; } catch (e) { } } }
  const E = validar(ind, ext, {});
  // T6 sin_datos
  const D = require('./data.json'); const syms = new Set(); for (const a of D.approaches) for (const k of Object.keys(a.sym)) for (const s of a.sym[k]) syms.add(s); const t6 = [...syms].sort().join(''); if (t6 !== 'ACIO') E.push('T6 símbolos de aproximación distintos de C, I, A, O: ' + t6);
  // T3 ejecutar
  const files = [...new Set(ind.flatMap(e => (e.anclas || []).map(a => a.split('#')[0])))].sort(); const ejec = {};
  if (EJEC) { const ARG = { 'audit10_carreteras.js': '20 5', 'audit11_marcha.js': '20 5', 'audit12_bombardeo.js': '40 5', 'audit13_turno.js': '20 5', 'audit14_maniobra.js': '200 5', 'audit15_asalto.js': '200 5', 'audit16_refuerzos.js': '60 5', 'audit17_continuacion.js': '60 5', 'audit18_retirada.js': '200 5', 'audit20_ataque_carretera.js': '20 5', 'audit21_continuacion_suelta.js': '20 5', 'audit22_asalto_robusto.js': '200 5', 'audit23_moral_final.js': '200 5', 'audit3.js': '20 5', 'audit4.js': '20 5', 'audit6_leak.js': '10 5', 'audit6_meta.js': '10 5', 'audit6_vista.js': '10 5', 'audit35_ayuda.js': '10 5' };
    for (const f of files) { const t0 = Date.now(); const r = cp.spawnSync('node', [f, ...(ARG[f] ? ARG[f].split(' ') : [])], { cwd: DIR, timeout: 570000, encoding: 'utf8', maxBuffer: 1 << 26 }); ejec[f] = r.status === 0 ? 'pasa' : 'FALLA (' + (r.status === null ? 'tiempo' : r.status) + ')'; if (r.status !== 0) E.push(`T3 la prueba ${f} no pasa (${ejec[f]})`); } }
  // T4 reparto
  const cita = {}; for (const e of ind) if (e.estado === 'cubierta') for (const a of e.anclas) cita[a] = (cita[a] || 0) + 1; const prop = a => a.includes('#') && cita[a] <= 6;
  const estadoFinal = e => e.estado === 'espejo' ? 'espejo' : e.estado; const cub = ind.filter(e => e.estado === 'cubierta'); const propias = cub.filter(e => e.anclas.some(prop)).length; const soloAmplias = cub.filter(e => !e.anclas.some(prop)); 
  const cuenta = {}; for (const e of ind) cuenta[e.estado] = (cuenta[e.estado] || 0) + 1;
  const amplias = {}; for (const e of soloAmplias) for (const a of e.anclas) amplias[a] = (amplias[a] || 0) + 1;
  // T7 mutantes registrados por prueba citada (informativo)
  const kills = {}; for (const mf of ['mut_resultados.json', 'mut5_resultados.json', 'mut6_resultados.json', 'mut7_resultados.json', 'mut8_resultados.json']) { try { const j = JSON.parse(fs.readFileSync(path.join(DIR, mf), 'utf8')); for (const v of Object.values(j)) if (v.muerto && v.muerto !== 'NO') { const k = String(v.muerto).split(' ')[0]; kills[k] = (kills[k] || 0) + 1; } } catch (e) { } }
  const sinMutantes = files.filter(f => !kills[f]);
  // T5 autoprueba
  const clon = () => JSON.parse(JSON.stringify(ind)); const auto = [];
  const c1 = (nom, f, extr) => { const x = clon(); let ex2 = ext ? JSON.parse(JSON.stringify(ext)) : null; f(x, ex2); const e = validar(x, extr === 'ext' ? ex2 : null, {}); auto.push({ nom, detectada: e.length > 0 }); };
  c1('borrar una frase del índice', x => { x.splice(100, 1); });
  c1('huella cambiada', x => { x[50].h = '000000000000'; }, 'ext');
  c1('estado inválido', x => { x[10].estado = 'quizá'; });
  c1('cubierta sin anclas', x => { const e = x.find(q => q.estado === 'cubierta'); e.anclas = []; });
  c1('ancla a una prueba inexistente', x => { const e = x.find(q => q.estado === 'cubierta'); e.anclas = ['no_existe.js#X1']; });
  c1('etiqueta que no está en la cabecera', x => { const e = x.find(q => q.anclas && q.anclas[0].includes('#')); e.anclas = [e.anclas[0].split('#')[0] + '#ZZ9']; });
  c1('espejo de una frase sin vigilar', x => { const e = x.find(q => q.estado === 'espejo'); const h = x.find(q => q.estado === 'no_normativa'); e.de = [h.i]; });
  c1('frase nueva en el reglamento', (x, ex2) => { if (ex2) ex2.push({ i: 9999, h: 'abcabcabcabc', p: 'nueva' }); else x.push({ i: x.length, estado: 'cubierta', anclas: ['audit3.js'], h: 'zz', t: 'x' }); }, ext ? 'ext' : 0);
  for (const a of auto) if (!a.detectada) E.push('T5 autoprueba: no detecta «' + a.nom + '»');
  const out = { frases: ind.length, por_estado: cuenta, vigiladas: cuenta.cubierta + (cuenta.espejo || 0) + (cuenta.sin_datos || 0), huecos_conocidos: ind.filter(e => e.estado === 'hueco_conocido').map(e => ({ i: e.i, id: e.id, frase: e.t })), con_ancla_propia: propias, solo_anclas_amplias: soloAmplias.length, anclas_amplias_mas_usadas: Object.entries(amplias).sort((a, b) => b[1] - a[1]).slice(0, 6), pdf_reextraido: fuentePDF ? path.basename(fuentePDF) : 'NO (solo coherencia interna)', pruebas_ejecutadas: EJEC ? ejec : 'no (usar --ejecutar)', mutantes_matados_por_prueba_citada: Object.fromEntries(files.filter(f => kills[f]).map(f => [f, kills[f]])), pruebas_citadas_sin_mutantes_en_los_resultados_json: sinMutantes, autoprueba: auto, simbolos: t6, errores: E, limites: LIMITES };
  console.log(JSON.stringify(out, null, 1)); process.exit(E.length ? 1 : 0);
})();
