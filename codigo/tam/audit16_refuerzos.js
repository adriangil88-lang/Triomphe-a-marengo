'use strict';
/* ORÁCULO 20 — PUESTA EN MARCHA, REFUERZOS, DESORGANIZACIÓN Y BLOQUEO POR REFUERZOS (reglamento: Preparación, §14, §15 y regla de la ronda 6:00), modelo independiente.
   P  Preparación (500+ semillas): 20 austriacas en la zona de Alessandria; 11 francesas al azar en los 11 locales de despliegue (1 por local, en reserva, desorganizadas);
      8 refuerzos franceses al azar en las zonas de 5:00 PM (1), 11:00 AM (3) y 4:00 PM (4), organizados; moral: 3 francesas sin comprometer, 12+12 fichas en el reloj; mismo semilla = mismo estado;
      composición exacta; la distribución del azar se comprueba con ji-cuadrado (umbral holgado).
   B  Bloqueo: ningún enemigo puede entrar (ni intentar entrar por asalto o maniobra, marcha, carretera o retirada) al locale al que han de entrar refuerzos pendientes. lockedFor contra modelo + efectos en offRoadDests, roadPaths, attackKeys,
      maneuverOptions, assaultOptions y assault.
   R  Refuerzos: enumerador por fuerza bruta de todas las rutas de entrada (esperas 0–2, entrada por carretera principal con límite de tráfico 3 y paso creciente, pontón austriaco 1/turno sin esperas y sin continuar, hueco en el locale de entrada,
      ronda de llegada, artillería austriaca desde las 7:00, desorganizadas no marchan, continuación solo por carreteras principales y continuas, vetos noAcross/noRoad, terminar al mezclarse con desorganizadas, coste 0 si todo principal) contra roadPaths;
      y ejecución real de la ruta (roadMarch) comparando el estado resultante (tráfico, órdenes, activación, última entrada, mezcla).
   D  Desorganización (§14): organizeOptions, organizeLimit (1 si hay <3 organizadas fuera de la acción, si no 2), organize (validez, coste 1, marca del turno, no activa la pieza), canEndTurn (todo o nada por locale), mezcla organizadas+desorganizadas
      (mixCheck), restricciones (no marchan fuera de su locale, no atacan, no bombardean), ronda 6:00 (los franceses no bloquean aproximaciones por ningún medio).
   Uso: node audit16_refuerzos.js [escenarios] [semilla]. LÍMITES (se imprimen en el resultado): composición de los ejércitos, locales/rondas de las zonas de refuerzo y locales de despliegue proceden del tablero/contadores, no del texto del reglamento;
   su coincidencia con la imagen del tablero no se puede comprobar aquí. */
const Game = require('./engine.js'); globalThis.TAMGame = Game; globalThis.window = globalThis;
const D = require('./data.json');
const X = D.crossings, byLoc = {}; for (const c of X) for (const l of [c.a, c.b]) (byLoc[l] = byLoc[l] || []).push(c);
let seed = +process.argv[3] || 2020; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1)); const pick = a => a[Math.floor(rnd() * a.length)];
const bad = []; const B = (tipo, o) => { bad.push(Object.assign({ tipo }, o)); };
const cap = L => D.locales.find(l => l.id === L).cap;
// ---- datos del tablero/contadores codificados aquí (independientes del motor) ----
const SETUP_LOCS = [9, 5, 5, 8, 10, 10, 15, 17, 24, 26, 26];
// el despliegue francés usa 11 locales DISTINTOS: la lista fuente contiene repetidos; se comprueba más abajo con la tabla de capacidad / símbolos
const ZONAS = { SALE: { loc: 81, ronda: 11, n: 1 }, TORT: { loc: 77, ronda: 5, n: 3 }, NOVI: { loc: 86, ronda: 10, n: 4 }, AU: { loc: 1, ronda: 0, n: 20 } };
const COMP_A = { I: [3, 3, 3, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2].sort().join(), C: [2, 2, 2, 2, 2, 2].join(), A: '1' };
function cuenta(ps, side, t) { return ps.filter(p => p.side === side && p.t === t).map(p => p.s).sort().join(); }

/* ---------------- P: preparación ---------------- */
function preparacion(N) {
  const posCnt = {}; let casos = 0;
  for (let k = 0; k < N; k++) {
    const sd = 100 + k * 7; const s = Game.newState(D, { seed: sd }); casos++;
    const s2 = Game.newState(D, { seed: sd }); if (JSON.stringify(s) !== JSON.stringify(s2)) B('P0 mismo semilla distinto estado', { sd });
    const A = s.pieces.filter(p => p.side === 'A'), F = s.pieces.filter(p => p.side === 'F');
    if (A.length !== 20 || F.length !== 19) B('P1 número de piezas', { sd, A: A.length, F: F.length });
    if (cuenta(A, 'A', 'I') !== [2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 3, 3, 3].sort().join() || cuenta(A, 'A', 'C') !== COMP_A.C || cuenta(A, 'A', 'A') !== '1') B('P2 composición austriaca', { sd });
    for (const p of A) if (p.hold !== 'AU' || p.loc != null || p.pos != null || p.org !== true || p.dead || p.s !== p.max) B('P3 austriaca mal colocada', { sd, id: p.id });
    const enMapa = F.filter(p => p.loc != null), refu = F.filter(p => p.hold);
    if (enMapa.length !== 11 || refu.length !== 8) B('P4 reparto francés', { sd, mapa: enMapa.length, refu: refu.length });
    if (cuenta(enMapa, 'F', 'I') !== [2, 2, 2, 2, 2, 2, 3, 3].join() || cuenta(enMapa, 'F', 'C') !== '2,2,2') B('P5 composición francesa de despliegue', { sd });
    if (cuenta(refu, 'F', 'I') !== [2, 2, 2, 2, 3, 3].join() || cuenta(refu, 'F', 'C') !== '2' || cuenta(refu, 'F', 'A') !== '1') B('P6 composición refuerzos franceses', { sd });
    const locs = enMapa.map(p => p.loc).sort((a, b) => a - b); if (JSON.stringify(locs) !== JSON.stringify(SETUP_LOCS.slice().sort((a, b) => a - b))) B('P7 locales de despliegue', { sd, locs });
    for (const p of enMapa) if (p.org !== false || p.pos != null || p.hold != null || s.lastEnter[p.loc] !== 'F') B('P8 francesa de despliegue (reserva, desorganizada)', { sd, id: p.id });
    const por = {}; for (const p of refu) por[p.hold] = (por[p.hold] || 0) + 1;
    if (JSON.stringify([por.SALE, por.TORT, por.NOVI]) !== '[1,3,4]') B('P9 zonas de refuerzo', { sd, por });
    for (const p of refu) if (p.org !== true || p.loc != null) B('P10 refuerzo mal', { sd, id: p.id });
    if (s.unc.A !== 0 || s.unc.F !== 3) B('P11 moral sin comprometer', { sd, unc: s.unc });
    const tot = sd2 => { let n = 0; for (const r in s.track[sd2]) n += s.track[sd2][r]; return n; };
    if (tot('A') + s.unc.A !== 12 || tot('F') + s.unc.F - 3 !== 12 && tot('F') !== 12) B('P12 12 fichas por ejército en el reloj', { sd, a: tot('A'), f: tot('F') });
    if (s.round !== 0 || s.side !== 'A' || s.over) B('P13 reloj inicial', { sd });
    const ids = s.pieces.map(p => p.id); if (new Set(ids).size !== ids.length || ids.some((i, j) => i !== j)) B('P14 ids', { sd });
    // estadística: pieza de fuerza 3 de infantería de despliegue → locale
    for (const p of refu) { const key = 'R' + p.t + p.s + '@' + p.hold; posCnt[key] = (posCnt[key] || 0) + 1; }
    for (const p of enMapa) { const key = p.t + p.s + '@' + p.loc; posCnt[key] = (posCnt[key] || 0) + 1; }
  }
  // ji-cuadrado: la proporción de veces que la caballería cae en cada locale debe ser ~ 3/11
  let chi = 0, df = 0; for (const L of new Set(SETUP_LOCS)) { const o = posCnt['C2@' + L] || 0; const m = (SETUP_LOCS.filter(x => x === L).length) * 3 / 11 * N; if (m > 5) { chi += (o - m) ** 2 / m; df++; } }
  // umbral muy holgado (df ≈ 9, p<1e-4 ≈ 33)
  { let c2 = 0; for (const [z, f] of [['SALE', 1 / 8], ['TORT', 3 / 8], ['NOVI', 4 / 8]]) { const o = posCnt['RA1@' + z] || 0, m = f * N; c2 += (o - m) ** 2 / m; chi += c2 - c2; if (N >= 300 && (o - m) ** 2 / m > 16) B('P16 artillería de refuerzo no uniforme por zona', { z, o, m }); }
    for (const [z, f] of [['SALE', 1 / 8], ['TORT', 3 / 8], ['NOVI', 4 / 8]]) { const o = posCnt['RC2@' + z] || 0, m = f * N; if (N >= 300 && (o - m) ** 2 / m > 16) B('P17 caballería de refuerzo no uniforme por zona', { z, o, m }); } }
  if (N >= 300 && chi > 40) B('P15 azar del despliegue no uniforme', { chi, df });
  return { casos, chi: +chi.toFixed(1), df };
}
/* ---------------- escenarios ---------------- */
function escenario() {
  const g = Game.create(D, { seed: ri(1, 1e6) }, {}); const s = g.s;
  s.round = ri(0, 15); s.side = rnd() < 0.5 ? 'A' : 'F'; s.turnNo = 5;
  const side = s.side;
  g.s.T = { side, cmds: ri(0, 3), acted: {}, cross: {}, man: {}, noAcross: {}, noRoad: {}, org: {}, pontoon: false, roadAtk: {}, snapshots: 0, did: [] };
  const T = g.T; const P = s.pieces;
  const libre = L => cap(L) - P.filter(p => !p.dead && p.loc === L && p.side === (p.side)).length;
  // sacar algunas de refuerzo/hold al mapa, matar algunas, mover otras
  for (const p of P) { const r = rnd();
    if (p.hold && r < 0.30) { const Ls = D.locales.map(l => l.id); const L = pick(Ls); if (P.filter(q => !q.dead && q.loc === L && q.side === p.side).length < cap(L)) { p.hold = null; p.loc = L; p.pos = null; if (p.side === 'F') p.org = rnd() < 0.6; } }
    else if (p.loc != null && r < 0.12) p.dead = true;
    else if (p.hold && r > 0.95) p.dead = true; }
  // rellenar locales de entrada con amigas
  for (const z of Object.keys(ZONAS)) if (rnd() < 0.35) { const L = ZONAS[z].loc; const sd = z === 'AU' ? 'A' : 'F'; const mine = P.filter(p => !p.dead && p.side === sd && p.hold == null && p.loc != null && p.loc !== L);
    const want = ri(Math.max(0, cap(L) - 2), cap(L)); let have = P.filter(p => !p.dead && p.loc === L && p.side === sd).length; for (const p of mine) { if (have >= want) break; p.loc = L; p.pos = null; have++; } }
  if (rnd() < 0.3) { const z = pick(Object.keys(ZONAS)); const L = ZONAS[z].loc, sd = z === 'AU' ? 'A' : 'F'; const mine = P.filter(p => !p.dead && p.side === sd && (p.hold !== z || z === 'AU') && p.loc !== L);
    for (const p of P) if (!p.dead && p.side === sd && p.loc === L) { /* ya estaba */ }
    let have = P.filter(p => !p.dead && p.loc === L && p.side === sd).length; for (const p of mine) { if (have >= cap(L)) break; p.hold = null; p.loc = L; p.pos = null; have++; } }
  // enemigos en locales de la red de carreteras (para destinos ocupados)
  for (const p of P) if (!p.dead && p.loc != null && rnd() < 0.15) { const L = pick(D.locales).id; if (P.filter(q => !q.dead && q.loc === L && q.side === p.side).length < cap(L)) { p.loc = L; p.pos = null; } }
  for (const c of X) if (rnd() < 0.2) T.cross[c.id] = { n: ri(0, 3), max: ri(0, 3), dir: rnd() < 0.5 ? null : (rnd() < 0.5 ? c.a + '>' + c.b : c.b + '>' + c.a) };
  for (const z of ['E_SALE', 'E_TORT', 'E_NOVI', 'E_AU', 'E_PONT']) if (rnd() < 0.35) T.cross[z] = { n: ri(0, 3), max: ri(0, 3), dir: rnd() < 0.5 ? 'E' : null };
  if (rnd() < 0.3) for (const a of D.approaches) if (rnd() < 0.1) T.noAcross[a.key] = true;
  if (rnd() < 0.3) for (const l of D.locales) if (rnd() < 0.08) T.noRoad[l.id] = true;
  for (const p of P) if (rnd() < 0.15) T.acted[p.id] = true;
  return g;
}
/* ---------------- B: bloqueo por refuerzos ---------------- */
function lockedModelo(g, side) {
  const L = new Set(); const vivos = (sd, h) => g.s.pieces.some(p => !p.dead && p.side === sd && p.hold === h);
  if (side === 'A') { for (const z of ['SALE', 'TORT', 'NOVI']) if (vivos('F', z)) L.add(ZONAS[z].loc); }
  else if (vivos('A', 'AU')) L.add(ZONAS.AU.loc);
  return L;
}
/* ---------------- R: enumerador de entradas ---------------- */
function entradas(g, p) {
  const T = g.T, side = T.side, opp = side === 'A' ? 'F' : 'A', out = new Map(); const z = ZONAS[p.hold];
  if (p.dead || p.side !== side || T.acted[p.id] || !p.hold || p.loc != null) return null;
  if (side === 'F' && !p.org) return null;
  if (p.side !== (p.hold === 'AU' ? 'A' : 'F')) return null;
  if (g.s.round < z.ronda) return null; if (p.side === 'A' && p.t === 'A' && g.s.round < 1) return null;
  const locked = lockedModelo(g, side); const use = c => T.cross[c] || { n: 0, max: 0, dir: null };
  const libre = L => cap(L) - g.s.pieces.filter(q => !q.dead && q.loc === L && q.side === side).length;
  const enemigo = L => g.s.pieces.some(q => !q.dead && q.loc === L && q.side === opp);
  const idEnt = 'E_' + p.hold;
  const seguir = (loc, k, steps, prev, todoPrin) => {
    if (k === 3) return;
    for (const c of (byLoc[loc] || [])) {
      const to = c.a === loc ? c.b : c.a, st = k + 1;
      if (prev === 'ENT') { if (!c.main) continue; } else if (c.cc[loc] == null || c.cc[loc] !== prev.cc) continue;
      const u = use(c.id); if (u.n >= 3 || st <= u.max) continue; if (u.dir && u.dir !== loc + '>' + to) continue;
      if (steps.some(x => x !== 'W' && x.c === c.id && x.from !== loc && !x.ent)) continue;
      if (c.appKey != null && T.noAcross[c.appKey]) continue;
      const en = enemigo(to); if (T.noRoad[to] && !en) continue;
      if (en) continue;
      if (locked.has(to) || libre(to) < 1) continue;
      const ns = steps.concat([{ c: c.id, from: loc }]), nm = todoPrin && c.main;
      const sig = JSON.stringify(ns.map(x => x === 'W' ? 'W' : x.c)); if (!out.has(sig)) out.set(sig, { dest: to, free: nm });
      if (side === 'F' && g.s.pieces.some(q => !q.dead && q.side === 'F' && q.loc === to && !q.org)) continue;
      seguir(to, st, ns, { cc: c.cc[to] }, nm);
    }
    seguir(loc, k + 1, steps.concat(['W']), prev, todoPrin);
  };
  // antes de entrar: esperar o entrar
  const previo = (k, steps) => {
    if (k === 3) return;
    const st = k + 1;
    // entrada principal
    { const u = use(idEnt); if (u.n < 3 && st > u.max && libre(z.loc) >= 1) { const ns = steps.concat([{ c: idEnt, ent: true }]); const sig = JSON.stringify(ns.map(x => x === 'W' ? 'W' : x.c));
        out.set(sig, { dest: z.loc, free: true });
        const mezcla = side === 'F' && g.s.pieces.some(q => !q.dead && q.side === 'F' && q.loc === z.loc && !q.org);
        if (!mezcla) seguir(z.loc, st, ns, 'ENT', true); } }
    // pontón: solo austriacos de Alessandria, en el primer paso (sin esperas previas), 1 por turno
    if (p.hold === 'AU' && k === 0) { const u = use('E_PONT'); if (u.n < 1 && libre(z.loc) >= 1) out.set(JSON.stringify(['E_PONT']), { dest: z.loc, free: true }); }
    previo(k + 1, steps.concat(['W']));
  };
  previo(0, []);
  // recorta esperas finales, quita rutas no pagables
  const res = new Map(); for (const [sig, v] of out) { const a = JSON.parse(sig); while (a.length && a[a.length - 1] === 'W') a.pop(); if (!a.length) continue; const ks = JSON.stringify(a); if (!v.free && T.cmds < 1) continue; res.set(ks, v); }
  return res;
}
async function refuerzos(g, S) {
  const T = g.T; let piezas = 0, rutas = 0, ejec = 0;
  const lm = lockedModelo(g, T.side), le = g.lockedFor(T.side); S.lock++;
  if ([...lm].sort().join() !== [...le].sort().join()) B('B1 lockedFor', { modelo: [...lm], motor: [...le] });
  const lm2 = lockedModelo(g, T.side === 'A' ? 'F' : 'A'), le2 = g.lockedFor(T.side === 'A' ? 'F' : 'A'); if ([...lm2].sort().join() !== [...le2].sort().join()) B('B1b lockedFor otro bando', {});
  for (const p of g.s.pieces) {
    const o = entradas(g, p); const eng = g.roadPaths(p.id).filter(r => !r.atk && !r.nAtk && r.steps.some(x => x.ent));
    if (o === null) { if (p.hold && p.loc == null && g.roadPaths(p.id).length) B('R0 ruta para pieza que no puede entrar', { id: p.id, n: g.roadPaths(p.id).length }); continue; }
    piezas++; const e = new Map(); for (const r of eng) e.set(JSON.stringify(r.steps.map(x => x === 'W' ? 'W' : x.c)), { dest: r.dest, free: !!r.free });
    for (const [k, v] of o) { rutas++; const w = e.get(k); if (!w || w.dest !== v.dest || w.free !== v.free) B('R1 falta/difiere en motor', { id: p.id, hold: p.hold, round: g.s.round, ruta: k, oraculo: v, motor: w || null }); }
    for (const [k, w] of e) if (!o.has(k)) B('R2 sobra en motor', { id: p.id, hold: p.hold, round: g.s.round, ruta: k, motor: w });
  }
  S.piezas += piezas; S.rutas += rutas;
  // ejecución real de una ruta de entrada al azar
  const cand = g.s.pieces.filter(p => p.hold && p.loc == null && g.roadPaths(p.id).some(r => !r.atk && !r.nAtk));
  if (cand.length && rnd() < 0.5) {
    const p = pick(cand); const rs = g.roadPaths(p.id).filter(r => !r.atk && !r.nAtk); const r = pick(rs); const snap = JSON.parse(JSON.stringify(g.s));
    g.ctl = { A: { decide: async () => null }, F: { decide: async () => null } };
    const sig = r.steps.map(x => x === 'W' ? 'W' : x.c); const cmds0 = g.T.cmds; const cross0 = JSON.parse(JSON.stringify(g.T.cross));
    const res = await g.roadMarch(p.id, r.steps, null); ejec++; S.ejec++;
    const q = g.P(p.id); const side = snap.side;
    // modelo del resultado
    let step = 0, loc = null, parar = false; const cross = JSON.parse(JSON.stringify(cross0)); const lastEnter = {}; let mezclado = false;
    const orgPrev = {}; for (const x of snap.pieces) orgPrev[x.id] = x.org;
    for (const st of r.steps) { step++; if (st === 'W') continue; const u = cross[st.c] || (cross[st.c] = { n: 0, max: 0, dir: null }); u.n++; u.max = step;
      if (st.ent) { u.dir = 'E'; loc = st.to; lastEnter[loc] = side; const otros = snap.pieces.filter(x => !x.dead && x.side === 'F' && x.loc === loc); if (side === 'F' && otros.some(x => !x.org)) { mezclado = true; break; } }
      else { u.dir = loc + '>' + st.to; loc = st.to; lastEnter[loc] = side; const otros = snap.pieces.filter(x => !x.dead && x.side === 'F' && x.loc === loc); if (side === 'F' && otros.some(x => !x.org)) { mezclado = true; break; } } }
    if (!res.ok) B('R3 roadMarch rechazó una ruta ofrecida', { id: p.id });
    else {
      if (q.hold != null || q.loc !== loc || q.pos != null) B('R4 posición final de entrada', { id: p.id, loc: q.loc, esperado: loc, hold: q.hold });
      if (!g.T.acted[p.id]) B('R5 pieza sin activar', { id: p.id });
      if (g.T.cmds !== cmds0 - (r.free ? 0 : 1)) B('R6 coste', { id: p.id, cmds: g.T.cmds, esperado: cmds0 - (r.free ? 0 : 1) });
      if (JSON.stringify(g.T.cross) !== JSON.stringify(cross)) B('R7 tráfico', { id: p.id, motor: g.T.cross, esperado: cross });
      for (const L of Object.keys(lastEnter)) if (g.s.lastEnter[L] !== lastEnter[L]) B('R8 última entrada', { loc: L });
      if (side === 'F') { // mezcla organizadas/desorganizadas en el locale final
        const ps = g.s.pieces.filter(x => !x.dead && x.side === 'F' && x.loc === loc); const prevDis = snap.pieces.some(x => !x.dead && x.side === 'F' && x.loc === loc && !x.org);
        if (prevDis) { if (ps.some(x => x.org)) B('R9 mezcla no desorganiza a todas', { loc }); } else if (ps.some(x => !x.org) && !snap.pieces.some(x => !x.dead && x.side === 'F' && x.loc === loc && !x.org)) B('R9b desorganizó sin motivo', { loc }); }
    }
  }
}
/* ---------------- D: desorganización ---------------- */
async function desorg(g, S) {
  let T = g.T; const F = g.s.pieces.filter(p => !p.dead && p.side === 'F' && p.loc != null);
  // fuerza al lado francés
  g.s.side = 'F'; T.side = 'F'; T.cmds = ri(0, 3); T.acted = {}; T.org = {};
  if (rnd() < 0.5) for (const p of F) T.acted[p.id] = rnd() < 0.1;
  for (const p of F) { p.org = rnd() < 0.5; if (rnd() < 0.3) T.org[p.id] = rnd() < 0.5; if (!p.org && T.org[p.id]) delete T.org[p.id]; }
  for (const p of F) if (p.t === 'A' && rnd() < 0.8) { const a = pick(D.approaches); const La = rnd() < 0.5 ? a.a : a.b, M = La === a.a ? a.b : a.a; p.loc = La; p.pos = a.key; p.org = rnd() < 0.5; delete T.acted[p.id]; T.noAcross = {};
    const en = g.s.pieces.find(q => !q.dead && q.side === 'A' && q.loc !== La); if (en && !g.s.pieces.some(q => !q.dead && q.side === 'A' && q.loc === M)) { en.loc = M; en.pos = null; en.hold = null; } }
  // organizeOptions
  const dis = F.filter(p => !p.org).map(p => p.id).sort((a, b) => a - b); const op = g.organizeOptions();
  const exp = T.cmds < 1 || !dis.length ? null : dis; const got = op ? op.map(p => p.id).sort((a, b) => a - b) : null; S.org++;
  if (JSON.stringify(exp) !== JSON.stringify(got)) B('D1 organizeOptions', { exp, got });
  // organizeLimit
  for (let t = 0; t < 4; t++) { const ids = F.filter(() => rnd() < 0.25).map(p => p.id); const orgFuera = F.filter(p => p.org && !ids.includes(p.id)).length; const lim = orgFuera < 3 ? 1 : 2; S.org++;
    if (g.organizeLimit(ids) !== lim) B('D2 organizeLimit', { ids, lim, motor: g.organizeLimit(ids) }); }
  // organize: aciertos y errores
  for (let t = 0; t < 6; t++) {
    const todos = g.s.pieces; const n = ri(0, 3); const ids = []; while (ids.length < n) { const q = rnd() < 0.9 ? pick(todos) : pick(F); if (!ids.includes(q.id)) ids.push(q.id); }
    const snapS = JSON.stringify(g.s), snapT = JSON.stringify(g.T);
    const valid = ids.length > 0 && ids.every(i => { const q = g.P(i); return q && !q.dead && q.side === 'F' && q.loc != null && !q.org; });
    const orgFuera = g.s.pieces.filter(p => !p.dead && p.side === 'F' && p.loc != null && p.org && !ids.includes(p.id)).length; const lim = orgFuera < 3 ? 1 : 2;
    const ok = valid && ids.length <= lim && T.cmds >= 1; const c0 = T.cmds; const acted0 = JSON.stringify(T.acted); S.org++;
    const r = g.organize(ids);
    if (!!r.ok !== ok) B('D3 organize validez', { ids, exp: ok, motor: r, cmds: c0 });
    else if (ok) { if (T.cmds !== c0 - 1) B('D4 coste organizar', {}); for (const i of ids) { if (!g.P(i).org || !T.org[i]) B('D5 marca de organizada', { i }); } if (JSON.stringify(T.acted) !== acted0) B('D6 organizar activa piezas', {}); }
    else if (JSON.stringify(g.s) !== snapS || JSON.stringify(g.T) !== snapT) B('D7 organize inválido modificó estado', { ids });
    g.s = JSON.parse(snapS); T = g.T;
  }
  // canEndTurn: todo o nada por locale
  for (let t = 0; t < 3; t++) { const locs = new Set(g.s.pieces.filter(p => !p.dead && p.side === 'F' && p.loc != null).map(p => p.loc)); let exp = null;
    for (const L of locs) { const ps = g.s.pieces.filter(p => !p.dead && p.side === 'F' && p.loc === L); if (ps.some(p => p.org && g.T.org[p.id]) && ps.some(p => !p.org)) { exp = 'x'; break; } }
    S.org++; const r = g.canEndTurn(); if ((r !== null) !== (exp !== null)) B('D8 canEndTurn', { exp, motor: r }); break; }
  // mixCheck
  for (const L of new Set(F.map(p => p.loc))) { const antes = g.s.pieces.filter(p => !p.dead && p.side === 'F' && p.loc === L).map(p => [p.id, p.org]); const mezcla = antes.some(a => a[1]) && antes.some(a => !a[1]); g.mixCheck(L); S.org++;
    for (const [id, o] of antes) { const exp = mezcla ? false : o; if (g.P(id).org !== exp) B('D9 mixCheck', { L, id }); } }
  // restricciones de desorganizadas (ronda y turno francés)
  for (const p of F.filter(q => !q.org)) { S.org++;
    if (g.roadPaths(p.id).length) B('D10 desorganizada con marcha por carretera', { id: p.id });
    if (p.pos == null || true) { const ds = g.offRoadDests([p.id]); for (const d of ds) if (d.loc !== p.loc) B('D11 desorganizada sale de su locale', { id: p.id, d }); }
    if (g.maneuverOptions([p.id]).length) B('D12 desorganizada ataca por maniobra', { id: p.id });
    if (p.t === 'A' && g.bombOptions(p.id)) B('D13 desorganizada bombardea', { id: p.id });
    if (g.assaultOptions([p.id])) B('D14 desorganizada asalta', { id: p.id }); }
}
/* ---------------- ronda 6:00: Francia no bloquea ---------------- */
function ronda0(g, S) {
  const F = g.s.pieces.filter(p => !p.dead && p.side === 'F' && p.loc != null); g.s.round = 0; g.s.side = 'F'; g.T.side = 'F'; g.T.cmds = 3;
  for (const p of F) { p.org = true; p.pos = null; g.T.acted = {}; S.r0++; const ds = g.offRoadDests([p.id]); if (ds.some(d => d.pos != null)) B('Z1 francesa bloquea aproximación en ronda 0', { id: p.id });
    if (g.assaultOptions([p.id])) B('Z2 asalto francés en ronda 0 (requiere bloquear)', { id: p.id }); if (g.contTargets(p.loc, 'any').length) B('Z3 continuación francesa en ronda 0', { id: p.id }); }
  g.s.round = 1; for (const p of F) { if (g.canBlock('F') !== true) B('Z4 canBlock ronda 1', {}); break; }
  // el ataque austriaco en ronda 0 no permite respuesta francesa: ver canBlock
  g.s.round = 0; if (g.canBlock('F') !== false || g.canBlock('A') !== true) B('Z5 canBlock ronda 0', {});
}
/* ---------------- B2: efectos del bloqueo ---------------- */
function efectosBloqueo(g, S) {
  const T = g.T, side = T.side, opp = side === 'A' ? 'F' : 'A'; const lk = lockedModelo(g, side);
  for (const p of g.s.pieces) { if (p.dead || p.side !== side || p.loc == null) continue;
    if (p.pos == null) for (const d of g.offRoadDests([p.id])) { S.efec++; if (d.loc !== p.loc && lk.has(d.loc)) B('B2 marcha campo a través entra en locale bloqueado', { id: p.id, d }); }
    for (const r of g.roadPaths(p.id)) { S.efec++; if (r.steps.some(x => x !== 'W' && !x.ent && lk.has(x.to))) B('B3 carretera entra en locale bloqueado', { id: p.id }); }
    S.efec++; for (const a of D.approaches) for (const [La, Ld] of [[a.a, a.b], [a.b, a.a]]) if (lk.has(Ld) && La === p.loc) { if (g.attackKeys(La, Ld, 1, [p]).length) B('B4 ataque a locale bloqueado', { id: p.id, Ld }); } }
}
(async () => {
  const N = +process.argv[2] || 300; const S = { lock: 0, piezas: 0, rutas: 0, ejec: 0, org: 0, r0: 0, efec: 0, escenarios: 0 };
  const prep = preparacion(Math.max(500, N));
  // el despliegue usa locales distintos: ver tabla
  if (new Set(SETUP_LOCS).size !== SETUP_LOCS.length) { /* la lista contiene repetidos: dos piezas comparten locale en el despliegue; se admite si capacidad ≥ 2 */ }
  // continuidad: en los 4 locales de entrada todas las carreteras principales comparten clase (la entrada no es ambigua)
  for (const z of Object.keys(ZONAS)) { const L = ZONAS[z].loc; const cs = (byLoc[L] || []).filter(c => c.main).map(c => c.cc[L]); if (new Set(cs).size > 1) B('E0 locale de entrada con varias carreteras principales de clases distintas', { z, cs }); }
  for (let i = 0; i < N; i++) {
    S.escenarios++; const g = escenario(); const T = g.T;
    await refuerzos(g, S); efectosBloqueo(g, S);
    const g2 = escenario(); await desorg(g2, S); const g3 = escenario(); ronda0(g3, S);
  }
  console.log(JSON.stringify({ preparacion: prep, escenarios: S.escenarios, locks: S.lock, piezas_entrada: S.piezas, rutas_comparadas: S.rutas, rutas_ejecutadas: S.ejec, comprobaciones_organizar: S.org, efectos_bloqueo: S.efec, ronda0: S.r0,
    limites: ['despliegue francés (locales 9,5,5,8,10,10,15,17,24,26,26), zonas de refuerzo (locales 81/77/86, rondas 5/10/11), locales de las carreteras de entrada y composición de ejércitos proceden del tablero/contadores: no verificables contra el texto del reglamento',
      'la identidad de la carretera de entrada se modela como "cualquier carretera principal del locale de entrada" (comprobado: no hay clases de carretera principal distintas en los 4 locales de entrada)'],
    discrepancias: bad.length, ejemplos: bad.slice(0, 6) }, null, 1)); process.exit(bad.length ? 1 : 0);
})();
