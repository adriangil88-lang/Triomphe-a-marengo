'use strict';
/* ORÁCULO 26 — PREPARACIÓN DE LA PARTIDA, ÍNDICES DE DATOS Y CONSULTAS BÁSICAS (líneas 1–99 del motor, hasta ahora sin oráculo propio ni mutación).
   I1 índices desde cero: adj simétrica y completa; app/loc por clave; between/crossBetween con clave «menor-mayor»; crossByLoc; appKey del cruce = aproximación entre sus locales más cercana (recalculado por fuerza bruta); entradas virtuales.
   I2 preparación (20 semillas… N): 20 austriacas en reserva 'AU' (orden de batalla, organizadas, fuerza = máximo); 11 francesas iniciales de tipo/fuerza del reglamento sobre los 11 puestos de despliegue (permutación: mismo multiconjunto),
      desorganizadas, lastEnter 'F'; 8 refuerzos en SALE 1 / TORT 3 / NOVI 4 con su multiconjunto; ids consecutivos y P(id)=pieza; moral inicial A0 (+2 programadas de la ronda 0 al empezar) F3, pista programada; sin exceder la capacidad de ningún locale; misma semilla = misma preparación y semillas distintas varían.
   I3 consultas: at/occ/onMap/live/cap/need/other/syms/has/cnt/turnIdx/morale frente a modelo de fuerza bruta sobre estados aleatorios; rnd() determinista y avanza el estado; clone() profundo e independiente.
   Uso: node audit25_inicio_indices.js [semillas] [casos] */
const Game = require('./engine.js'); globalThis.TAMGame = Game; const D = JSON.parse(JSON.stringify(require('./data.json')));
const bad = []; const B = (t, x) => { if (bad.length < 30) bad.push(Object.assign({ tipo: t }, x)); }; const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// ---- I1
const I = Game.index(D); const loc = {}; for (const l of D.locales) loc[l.id] = l;
for (const l of D.locales) { const exp = []; for (const a of D.approaches) { if (a.a === l.id) exp.push({ key: a.key, to: a.b }); if (a.b === l.id) exp.push({ key: a.key, to: a.a }); } if (!eq(I.adj[l.id], exp)) B('I1 adj', { l: l.id }); if (I.loc[l.id] !== l) B('I1 loc', { l: l.id }); }
for (const a of D.approaches) { if (I.app[a.key] !== a) B('I1 app', { k: a.key }); const bk = Math.min(a.a, a.b) + '-' + Math.max(a.a, a.b); if (!(I.between[bk] || []).includes(a.key)) B('I1 between', { k: a.key }); }
for (const bk of Object.keys(I.between)) { const [x, y] = bk.split('-').map(Number); const exp = D.approaches.filter(a => Math.min(a.a, a.b) === x && Math.max(a.a, a.b) === y).map(a => a.key); if (!eq(I.between[bk], exp)) B('I1 between conjunto', { bk }); }
for (const c of D.crossings) { if (I.crossById[c.id] !== c) B('I1 crossById', { c: c.id }); const bk = Math.min(c.a, c.b) + '-' + Math.max(c.a, c.b); if (!(I.crossBetween[bk] || []).includes(c.id)) B('I1 crossBetween', { c: c.id });
  if (!I.crossByLoc[c.a].includes(c.id) || !I.crossByLoc[c.b].includes(c.id)) B('I1 crossByLoc', { c: c.id });
  let best = null, bd = Infinity; for (const a of D.approaches) if ((a.a === c.a && a.b === c.b) || (a.a === c.b && a.b === c.a)) { const dd = (a.x - c.x) ** 2 + (a.y - c.y) ** 2; if (dd < bd) { bd = dd; best = a.key; } } if (c.appKey !== best) B('I1 appKey', { c: c.id, got: c.appKey, exp: best }); }
for (const l of D.locales) { const exp = D.crossings.filter(c => c.a === l.id || c.b === l.id).map(c => c.id); if (!eq(I.crossByLoc[l.id].slice().sort((x, y) => x - y), exp.slice().sort((x, y) => x - y))) B('I1 crossByLoc conjunto', { l: l.id }); }
const HOLDX = { SALE: [81, 1], TORT: [77, 3], NOVI: [86, 4], AU: [1, 20] }; for (const k in HOLDX) if (!I.entry[k] || I.entry[k].id !== 'E_' + k || I.entry[k].loc !== HOLDX[k][0] || I.entry[k].main !== true) B('I1 entrada', { k, e: I.entry[k] });
if (Object.keys(I.entry).length !== 4) B('I1 entradas', {});
// ---- I1b índice sintético: geometría controlada, con empates, coordenadas negativas y varias aproximaciones entre los mismos locales
{ let z = 99; const r2 = () => { z = (z * 1664525 + 1013904223) >>> 0; return z / 4294967296; }; let nt = 0, ties = 0;
  for (let t = 0; t < 400; t++) { const k = 2 + Math.floor(r2() * 4); const SD = { w: 10, h: 10, locales: [{ id: 3, cap: 1 }, { id: 8, cap: 2 }], approaches: [], crossings: [] };
    for (let q = 0; q < k; q++) SD.approaches.push({ key: 'k' + q, a: q % 2 ? 8 : 3, b: q % 2 ? 3 : 8, x: Math.round((r2() - 0.5) * 20), y: Math.round((r2() - 0.5) * 20), wide: false, sym: {} });
    for (let q = 0; q < 3; q++) SD.crossings.push({ id: q, a: q % 2 ? 3 : 8, b: q % 2 ? 8 : 3, x: Math.round((r2() - 0.5) * 20), y: Math.round((r2() - 0.5) * 20), main: true });
    const SI = Game.index(SD); for (const c of SD.crossings) { let best = null, bd = Infinity, n = 0; for (const a of SD.approaches) { const dd = (a.x - c.x) * (a.x - c.x) + (a.y - c.y) * (a.y - c.y); if (dd < bd) { bd = dd; best = a.key; n = 1; } else if (dd === bd) n++; } nt++; if (n > 1) ties++; if (c.appKey !== best) B('I1b appKey sintético', { t, c: c.id, got: c.appKey, exp: best }); }
    if (!eq(Object.keys(SI.between), ['3-8']) || SI.between['3-8'].length !== k) B('I1b between sintético', { t }); if (SI.adj[3].length !== k || SI.adj[8].length !== k) B('I1b adj sintético', { t }); }
  if (ties < 5) B('I1b sin empates probados', { ties }); }
// ---- I2
const N = +process.argv[2] || 120; const AU = [['I', 2], ['I', 3], ['I', 3], ['I', 3], ['I', 2], ['I', 2], ['I', 2], ['I', 2], ['I', 2], ['I', 2], ['I', 2], ['I', 2], ['I', 2], ['C', 2], ['C', 2], ['C', 2], ['C', 2], ['C', 2], ['C', 2], ['A', 1]];
const FRS = [['I', 3], ['I', 2], ['I', 2], ['I', 2], ['I', 3], ['I', 2], ['I', 2], ['I', 2], ['C', 2], ['C', 2], ['C', 2]], FRR = [['I', 3], ['I', 2], ['I', 2], ['C', 2], ['I', 3], ['I', 2], ['I', 2], ['A', 1]], SETUP = [9, 5, 5, 8, 10, 10, 15, 17, 24, 26, 26];
const ms = a => a.map(x => x.join('')).sort().join(','); const sigs = new Set(); let distinctSetups = 0;
for (let sd = 1; sd <= N; sd++) {
  const g = Game.create(D, { seed: sd }, {}); const s = g.s, g2 = Game.create(D, { seed: sd }, {}); if (JSON.stringify(g.s) !== JSON.stringify(g2.s)) B('I2 semilla no determinista', { sd });
  s.pieces.forEach((p, i) => { if (p.id !== i || g.P(i) !== p) B('I2 ids', { sd, i }); if (p.max !== p.s || p.dead || p.rev || p.bomb !== null || p.bombTurn !== -9 || p.mv !== 0) B('I2 pieza inicial', { sd, p: p.id }); });
  if (s.pieces.length !== 39) B('I2 total piezas', { sd, n: s.pieces.length });
  const au = s.pieces.filter(p => p.side === 'A'); if (au.length !== 20 || !au.every(p => p.hold === 'AU' && p.loc == null && p.pos == null && p.org) || !eq(au.map(p => [p.t, p.s]), AU)) B('I2 austriacas', { sd });
  const fs = s.pieces.filter(p => p.side === 'F' && p.loc != null); if (fs.length !== 11 || !fs.every(p => p.hold == null && p.org === false && p.pos == null)) B('I2 francesas iniciales', { sd }); if (ms(fs.map(p => [p.t, p.s])) !== ms(FRS)) B('I2 multiconjunto inicial', { sd }); if (!eq(fs.map(p => p.loc), SETUP)) B('I2 puestos', { sd, l: fs.map(p => p.loc) });
  const rf = s.pieces.filter(p => p.side === 'F' && p.hold); if (rf.length !== 8 || !rf.every(p => p.loc == null && p.org)) B('I2 refuerzos', { sd }); if (ms(rf.map(p => [p.t, p.s])) !== ms(FRR)) B('I2 multiconjunto refuerzos', { sd });
  const cnt = {}; for (const p of rf) cnt[p.hold] = (cnt[p.hold] || 0) + 1; if (!eq(cnt, { SALE: 1, TORT: 3, NOVI: 4 }) && !(cnt.SALE === 1 && cnt.TORT === 3 && cnt.NOVI === 4)) B('I2 ranuras', { sd, cnt });
  if (s.unc.A !== 2 || s.unc.F !== 3 || Object.keys(s.com.A).length || Object.keys(s.com.F).length) B('I2 moral inicial', { sd });
  if (g.morale('A') !== 0 && !(s.turnNo === 1 && s.track.A[0] === 0)) { /* tras startTurn: la moral programada de la ronda 0 de Austria ya entró */ }
  if (s.track.A[0] !== 0) B('I2 moral programada A0 no consumida', { sd });
  for (const l of Object.keys(s.lastEnter)) if (!SETUP.includes(+l) || s.lastEnter[l] !== 'F') B('I2 lastEnter', { sd, l });
  const per = {}; for (const p of s.pieces) if (!p.dead && p.loc != null) per[p.loc] = (per[p.loc] || 0) + 1; for (const l in per) if (per[l] > loc[l].cap) B('I2 capacidad', { sd, l, n: per[l], cap: loc[l].cap });
  if (s.seed !== sd || s.v !== 1) B('I2 semilla/versión guardadas', { sd, seed: s.seed }); if (s.round !== 0 || s.side !== 'A' || s.over || s.turnNo !== 1) B('I2 reloj inicial', { sd }); sigs.add(fs.map(p => p.t + p.s).join('')); const ts = s.track; if (ts.A[0] !== 0 && ts.A[0] !== undefined) B('I2 pista A0 sin consumir', { sd, v: ts.A[0] });
}
if (sigs.size < 6) B('I2 el sorteo no varía', { distintas: sigs.size });
// pista programada
const g0 = Game.newState(D, { seed: 5 }); const expTr = { A: { 0: 2, 1: 2, 2: 2, 3: 2, 4: 2, 5: 2 }, F: { 0: 1, 1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 6: 2, 10: 3, 11: 1 } }; if (!eq(g0.track, expTr)) B('I2 pista programada', { t: g0.track });
// ---- I2c modelo independiente del sorteo: generador mulberry32 y barajado Fisher–Yates reimplementados aquí; la preparación debe coincidir pieza a pieza (y el estado del generador al final)
for (let sd = 1; sd <= N; sd++) { let a = sd >>> 0; const nx = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const sh = arr => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(nx() * (i + 1)); const tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp; } return arr; };
  const fs = sh(FRS.slice()), fr = sh(FRR.slice()); const slots = []; for (const [k, n] of [['SALE', 1], ['TORT', 3], ['NOVI', 4]]) for (let i = 0; i < n; i++) slots.push(k);
  const exp = AU.map(([t, st]) => ['A', t, st, null, 'AU']).concat(fs.map(([t, st], i) => ['F', t, st, SETUP[i], null])).concat(fr.map(([t, st], i) => ['F', t, st, null, slots[i]]));
  const st = Game.newState(D, { seed: sd }); const got = st.pieces.map(p => [p.side, p.t, p.s, p.loc, p.hold]); if (!eq(got, exp)) B('I2c sorteo distinto del modelo', { sd }); if ((st.rngState >>> 0) !== (a >>> 0)) B('I2c estado del generador', { sd, got: st.rngState, exp: a >>> 0 }); }
// ---- I3
let seed = 31; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1)); let nq = 0;
for (let i = 0; i < (+process.argv[3] || 400); i++) {
  const g = Game.create(D, { seed: 100 + i }, {}); const s = g.s; for (const p of s.pieces) { const r = rnd(); p.dead = r < 0.2; p.loc = p.dead || r > 0.85 ? null : D.locales[ri(0, D.locales.length - 1)].id; p.pos = p.loc != null && rnd() < 0.3 ? D.approaches[ri(0, D.approaches.length - 1)].key : null; }
  s.round = ri(0, 15); s.side = rnd() < 0.5 ? 'A' : 'F'; s.unc.A = ri(0, 5); s.unc.F = ri(0, 5); s.com.A = { 4: ri(1, 3), 9: ri(1, 2) }; s.com.F = { 7: ri(1, 3) };
  const alive = s.pieces.filter(p => !p.dead); if (!eq(g.live().map(p => p.id), alive.map(p => p.id))) B('I3 live', { i });
  for (const sd of [undefined, 'A', 'F']) if (!eq(g.onMap(sd).map(p => p.id), alive.filter(p => p.loc != null && (!sd || p.side === sd)).map(p => p.id))) B('I3 onMap', { i, sd });
  for (let q = 0; q < 12; q++) { nq++; const a = D.approaches[ri(0, D.approaches.length - 1)], l = rnd() < 0.5 ? a.a : a.b, sd = ['A', 'F', undefined][ri(0, 2)], ps = [undefined, null, a.key][ri(0, 2)];
    const exp = s.pieces.filter(p => !p.dead && p.loc === l && (ps === undefined || p.pos === ps) && (!sd || p.side === sd)).map(p => p.id); if (!eq(g.at(l, ps, sd).map(p => p.id), exp)) B('I3 at', { i, l, ps, sd });
    if (sd && g.occ(l, sd) !== s.pieces.some(p => !p.dead && p.loc === l && p.side === sd)) B('I3 occ', { i, l, sd });
    if (g.cap(l) !== loc[l].cap) B('I3 cap', { l }); if (g.need(a.key) !== (a.wide ? 2 : 1)) B('I3 need', { k: a.key }); if (g.other(a.key, a.a) !== a.b || g.other(a.key, a.b) !== a.a) B('I3 other', { k: a.key });
    const sy = (a.sym[l] || []); if (!eq(g.syms(a.key, l), sy)) B('I3 syms', { k: a.key, l }); for (const x of ['I', 'C', 'A', 'O']) { if (g.has(a.key, l, x) !== sy.includes(x)) B('I3 has', { k: a.key, x }); if (g.cnt(a.key, l, x) !== sy.filter(y => y === x).length) B('I3 cnt', { k: a.key, x }); } }
  if (g.turnIdx() !== s.round * 2 + (s.side === 'F' ? 1 : 0)) B('I3 turnIdx', { i }); for (const sd of ['A', 'F']) if (g.morale(sd) !== s.unc[sd] + Object.values(s.com[sd]).reduce((x, y) => x + y, 0)) B('I3 morale', { i, sd });
  const st0 = s.rngState; const v1 = g.rnd(), st1 = s.rngState; const h = Game.create(D, { seed: 1 }, {}); h.s.rngState = st0; const v2 = h.rnd(); if (v1 !== v2 || st1 === st0 || v1 < 0 || v1 >= 1) B('I3 rnd', { i });
  const ctlX = { x: i }; const cx = g.clone(ctlX); if (cx.ctl !== ctlX) B('I3 clone(ctl) ignora el controlador', { i }); const c = g.clone(); if (c.ctl !== g.ctl) B('I3 clone() pierde el controlador', { i }); if (c.s === g.s || JSON.stringify(c.s) !== JSON.stringify(g.s) || c.d !== g.d || !c.quiet) B('I3 clone', { i }); c.s.pieces[0].s += 5; c.s.unc.A += 9; c.s.com.A[4] = 99; if (g.s.pieces[0].s === c.s.pieces[0].s || g.s.unc.A === c.s.unc.A || g.s.com.A[4] === 99) B('I3 clone no independiente', { i });
}
// RNG: determinista, uniforme aproximada
const R1 = []; const hh = Game.create(D, { seed: 7 }, {}); for (let i = 0; i < 4000; i++) R1.push(hh.rnd()); const hh2 = Game.create(D, { seed: 7 }, {}); for (let i = 0; i < 20; i++) if (hh2.rnd() !== R1[i]) B('I3 rnd secuencia', { i });
const m = R1.reduce((x, y) => x + y, 0) / R1.length; if (Math.abs(m - 0.5) > 0.03) B('I3 rnd media', { m }); const bins = new Array(10).fill(0); for (const v of R1) bins[Math.floor(v * 10)]++; if (bins.some(b => b < 300 || b > 500)) B('I3 rnd uniformidad', { bins });
console.log(JSON.stringify({ aproximaciones: D.approaches.length, cruces: D.crossings.length, semillas: N, consultas: nq, firmas_de_sorteo: sigs.size, discrepancias: bad.length, ejemplos: bad.slice(0, 5) }, null, 1)); process.exit(bad.length ? 1 : 0);
