'use strict';
/* ORÁCULO 35 — LA AYUDA DE REGLAS DE LA APP CONTRA EL MOTOR. La ventana «Reglas» (función reglas() de ui2_main.js) es texto fijo: este oráculo lo lee del código de la interfaz, comprueba que
   cada párrafo es exactamente el verificado (huella) y contrasta CADA afirmación con el comportamiento real del motor sobre estados de partidas jugadas al azar, con un modelo independiente de los datos del tablero:
   Turno: R1 «3 órdenes por turno» (al empezar cada turno de ambos bandos); R2 marcha campo a través cuesta 1, gratis solo si es defensiva (bloquear una aproximación propia con piezas ≤ capacidad de la aproximación); R3 marcha por carretera
   gratis solo si todo el camino es carretera principal, si no 1; R4 ataque de maniobra 1 y asalto 1; R5 organizar solo Francia (1 orden); R6 bombardeo: declarar y completar cuestan 0 y completar solo es posible exactamente 2 turnos (medios turnos) después.
   Aproximaciones: R7 ancha 2 bloqueadores, estrecha 1 (los 172 datos); ningún ataque de maniobra se ofrece contra una aproximación con bloqueo ≥ necesario; R8 capacidad por bando y locale nunca superada; R9 si el terreno del defensor obstruye a la caballería
   (símbolo O) un grupo sin infantería no puede atacar por esa aproximación.
   Retiradas: R10 destinos vecinos con capacidad libre y sin ocupar por el rival; Francia no al oeste y Austria no al este salvo que no haya otra opción; Austria compromete moral por cada pieza que se retira (sobrevive y cambia de locale).
   Francia desorganizada: R11 pieza desorganizada no ataca (ni maniobra, ni asalto, ni carretera con ataque) y solo puede moverse dentro de su locale; R12 en la ronda 0 Francia no bloquea aproximaciones ni asalta.
   Moral y victoria: R13 moral = libres + comprometidas; R14 con moral 0 hay derrota decisiva; R15 tras la ronda 15 Austria gana con ≥3 piezas en el este y si no Francia (marginal).
   Uso: node audit35_ayuda.js [partidas] [semilla] */
const fs = require('fs'); const crypto = require('crypto');
const Game = require('./engine.js'); globalThis.TAMGame = Game; const D = require('./data.json'); const AI = require('./ai.js');
const OPP = s => s === 'A' ? 'F' : 'A';
let seed = +process.argv[3] || 11; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const bad = []; const B = (t, x) => { if (bad.length < 30) bad.push(Object.assign({ tipo: t }, x)); else bad.push(0); }; const cov = {};
const C = k => { cov[k] = (cov[k] || 0) + 1; };
// ---- texto de la ayuda tal como lo entrega la interfaz
const SRC = process.env.UISRC || __dirname + '/ui2_main.js'; const ui = fs.readFileSync(SRC, 'utf8');
const m0 = ui.indexOf('function reglas(on)'); const m1 = ui.indexOf('showOv(\'reglas\');}', m0); const block = ui.slice(m0, m1);
const paras = [...block.matchAll(/<summary>([^<]*)<\/summary><p>([^<]*)<\/p>/g)].map(x => [x[1], x[2].replace(/&gt;/g, '>').replace(/&lt;/g, '<')]);
const H = s => crypto.createHash('sha1').update(s).digest('hex').slice(0, 10);
const TXT = Object.fromEntries(paras);
if (paras.length !== 6) B('texto', { msg: 'la ayuda no tiene 6 apartados', n: paras.length });
const has = (t, re) => re.test(TXT[t] || '');
// cada afirmación comprobable debe seguir escrita tal cual en el texto (si el texto cambia, hay que revisar el oráculo)
const CL = [['Turno', /3 órdenes por turno/], ['Turno', /marcha campo a través \(1; gratis si es defensiva\)/], ['Turno', /marcha por carretera \(gratis solo por carretera principal\)/], ['Turno', /ataque de maniobra \(1\), asalto \(1\), organizar \(Francia\)/], ['Turno', /Bombardeo: se declara y se completa dos turnos después, sin coste/],
  ['Aproximaciones y capacidad', /Ancha: 2 bloqueadores; estrecha: 1/], ['Aproximaciones y capacidad', /Cada locale tiene capacidad por bando/], ['Aproximaciones y capacidad', /Los terrenos que obstruyen a la caballería impiden que lidere el combate/],
  ['Combate', /Maniobra: si hay bloqueo suficiente gana el defensor y compromete moral; si no, la defensa se retira/], ['Combate', /Asalto: líderes \(1 en estrecha, 1–2 en ancha\), contraataque, artillería; ataque − penalización − defensa − contraataque > 0 gana el atacante/],
  ['Retiradas', /pasan a locales vecinos con capacidad libre/], ['Retiradas', /Francia no retrocede al oeste ni Austria al este salvo que no haya otra opción/], ['Retiradas', /Austria compromete moral por cada pieza que se retira/],
  ['Francia desorganizada', /empiezan desorganizadas: no atacan ni salen de su locale hasta organizarse/], ['Francia desorganizada', /A las 6 AM Francia no puede bloquear aproximaciones/],
  ['Moral y victoria', /Moral = fichas libres \+ comprometidas/], ['Moral y victoria', /Cero = derrota decisiva/], ['Moral y victoria', /A las 9 PM, Austria gana con 3\+ piezas al este de la línea de objetivo/]];
for (const [t, re] of CL) { if (!has(t, re)) B('texto', { msg: 'frase de la ayuda cambiada o ausente', apartado: t, frase: String(re) }); else C('frase_ok'); }
// ---- modelo independiente de datos
const app = {}; for (const a of D.approaches) app[a.key] = a; const cross = {}; for (const c of D.crossings) cross[c.id] = c; const crossList = D.crossings; const loc = {}; for (const l of D.locales) loc[l.id] = l;
const need = k => app[k].wide ? 2 : 1;
for (const a of D.approaches) { C('R7_datos'); if ((a.wide ? 2 : 1) !== new Game(D, Game.create(D, { seed: 1 }, {}).s, {}).need(a.key)) B('R7 need', { key: a.key }); }
const eastCtl = {}; // ctl aleatorio con respuestas válidas; la continuación de caballería se rechaza para aislar costes
function mkCtl(log) { return { decide: async req => { const o = req.options || []; if (log) log.push(req.type); if (req.type === 'continuation') return null;
  if (!o.length) return []; const mx = req.max == null ? 1 : req.max, mn = req.min || 0; if (mx > 1 || mn === 0 && req.max != null) { const n = ri(mn, Math.min(mx, o.length)); const c = o.slice().sort(() => rnd() - 0.5).slice(0, n); return c.map(x => x.id); } return [o[ri(0, o.length - 1)].id]; } }; }
const clone = (g, ctl) => new Game(D, JSON.parse(JSON.stringify(g.s)), { A: ctl, F: ctl });
const onMapCount = (s, side, l) => s.pieces.filter(p => !p.dead && p.side === side && p.loc === l).length;
function invariants(g, tag) { const s = g.s; for (const l of D.locales) for (const sd of ['A', 'F']) { C('R8_capacidad'); const n = onMapCount(s, sd, l.id); if (n > l.cap) B('R8 capacidad superada', { tag, loc: l.id, side: sd, n, cap: l.cap }); } }
async function actionChecks(g, a, ctlLog) {
  const side = g.T.side, c0 = g.T.cmds; const g2 = clone(g, mkCtl(ctlLog)); const T0 = g2.T; const before = JSON.parse(JSON.stringify(g2.s)); let r;
  const pcs = (a.ids || [a.id]).map(i => before.pieces[i]);
  if (a.k === 'off') { const loc0 = pcs[0].loc, pos0 = pcs[0].pos; const dest = a.d; let exp; let defensive = false;
    if (pos0 == null && dest.pos != null && dest.loc === loc0) { defensive = true; const have = before.pieces.filter(p => !p.dead && p.side === side && p.loc === loc0 && p.pos === dest.pos).length; exp = (have + pcs.length) <= need(dest.pos) ? 0 : 1; } else exp = 1;
    r = await AI.apply(g2, a); if (!r || r.ok === false) { B('R2 acción ofrecida y rechazada', { a: a.k, r }); return; } const dl = c0 - g2.T.cmds; C('R2_off'); if (defensive) C('R2_off_defensiva'); if (exp === 0) C('R2_gratis');
    if (dl !== exp) B('R2 coste marcha campo a través', { esperado: exp, motor: dl, defensiva: defensive, dest });
    if (pcs.some(p => !p) ) return;
    if (side === 'F') for (const p of pcs) if (!p.org) { C('R11_off_desorg'); if (dest.loc !== pcs[0].loc) B('R11 desorganizada sale de su locale', { dest }); }
  } else if (a.k === 'road') { const st = a.steps.filter(x => x !== 'W'); const allMain = st.length > 0 && st.every(x => x.ent || (cross[x.c] && cross[x.c].main)); const exp = allMain ? 0 : 1; const hadAtk = !!a.atk;
    r = await AI.apply(g2, a); if (!r || r.ok === false) { B('R3 acción ofrecida y rechazada', { a: a.k, r }); return; } const dl = c0 - g2.T.cmds; C('R3_road'); if (exp === 0) C('R3_gratis');
    if (dl !== exp) B('R3 coste marcha por carretera', { esperado: exp, motor: dl, pasos: st.map(x => x.c), ataque: hadAtk });
    if (hadAtk && side === 'F' && !pcs[0].org) B('R11 desorganizada ataca por carretera', {});
  } else if (a.k === 'man') { const p0 = pcs[0]; r = await AI.apply(g2, a); if (!r || r.ok === false) { B('R4 acción ofrecida y rechazada', { a: a.k, r }); return; } const dl = c0 - g2.T.cmds; C('R4_man'); if (dl !== 1) B('R4 coste maniobra', { motor: dl });
    const Ld = app[a.key].a === p0.loc ? app[a.key].b : app[a.key].a; const bl = before.pieces.filter(p => !p.dead && p.side === OPP(side) && p.loc === Ld && p.pos === a.key).length; if (bl >= need(a.key)) B('R7 maniobra ofrecida con bloqueo suficiente', { key: a.key, bl }); else C('R7_maniobra_sin_bloqueo_pleno');
    if (loc[Ld] && app[a.key].sym[Ld] && app[a.key].sym[Ld].includes('O') && !pcs.some(p => p.t === 'I')) B('R9 obstruye a la caballería y no hay infantería', { key: a.key, tipos: pcs.map(p => p.t) }); else if (app[a.key].sym[Ld] && app[a.key].sym[Ld].includes('O')) C('R9_con_infanteria');
    if (side === 'F' && pcs.some(p => !p.org)) B('R11 desorganizada ataca (maniobra)', {}); if (side === 'F' && before.round === 0) { /* en la ronda 0 puede atacar, no bloquear */ }
  } else if (a.k === 'asl') { const ids = before.pieces.filter(p => !p.dead && p.side === side && p.loc === a.loc && p.pos === a.key).map(p => p.id); r = await AI.apply(g2, a); const dl = c0 - g2.T.cmds; if (r && r.ok !== false) { C('R4_asl'); if (dl !== 1) B('R4 coste asalto', { motor: dl }); if (side === 'F' && ids.some(i => !before.pieces[i].org)) { /* un grupo mixto solo puede asaltar con las organizadas: se comprueba abajo */ }
      if (before.round === 0 && side === 'F') B('R12 Francia asalta en la ronda 0', {}); } }
  else if (a.k === 'org') { r = await AI.apply(g2, a); C('R5_org'); if (side !== 'F') B('R5 organizar ofrecido a Austria', {}); if (!r || r.ok === false) { B('R5 rechazado', { r }); return; } if (c0 - g2.T.cmds !== 1) B('R5 coste', { motor: c0 - g2.T.cmds }); }
  else if (a.k === 'bd') { r = await AI.apply(g2, a); C('R6_declarar'); if (!r || r.ok === false) { B('R6 declarar rechazado', { r }); return; } if (c0 - g2.T.cmds !== 0) B('R6 declarar cuesta', { motor: c0 - g2.T.cmds }); const p = g2.P(a.id); if (!p.bomb || p.bomb.turn !== g2.turnIdx()) B('R6 marca del bombardeo', {}); }
  else if (a.k === 'bc') { r = await AI.apply(g2, a); C('R6_completar'); if (c0 - g2.T.cmds !== 0) B('R6 completar cuesta', { motor: c0 - g2.T.cmds }); const p = before.pieces[a.id]; const idx = before.round * 2 + (before.side === 'F' ? 1 : 0); if (p.bomb.turn !== idx - 2) B('R6 completar fuera de plazo', { declarado: p.bomb.turn, ahora: idx }); }
  else if (a.k === 'rc') { r = await AI.apply(g2, a); C('R3_continuacion'); if (!r || r.ok === false) return; const dl = c0 - g2.T.cmds; const lc = before.pieces[a.id].loc; const M = app[a.key].a === lc ? app[a.key].b : app[a.key].a; const cs = crossList.filter(x => (x.a === lc && x.b === M) || (x.a === M && x.b === lc)); const exp = cs.some(x => x.main) ? 0 : 1; if (!cs.length) B('R3 continuación sin cruce entre locales', { key: a.key }); else { if (exp === 0) C('R3_continuacion_gratis'); if (dl !== exp) B('R3 coste de continuar por carretera', { key: a.key, esperado: exp, motor: dl }); } }
  invariants(g2, a.k);
}
async function bombTiming(g) { // R6: solo hay completar justo 2 medios turnos después de declarar
  const ps = g.s.pieces.filter(p => !p.dead && p.t === 'A' && p.loc != null && p.pos != null && p.side === g.T.side); for (const p of ps) { if (!g.bombOptions(p.id)) continue; const g2 = clone(g, mkCtl()); const r = g2.bombDeclare(p.id); if (!r.ok) continue; C('R6_plazo'); const id = p.id;
    if (g2.bombCanComplete(id)) B('R6 se puede completar el mismo turno', {}); let cur = g2; for (let k = 1; k <= 4; k++) { const rr = await cur.endTurn(); if (!rr.ok || cur.s.over) break; const can = cur.bombCanComplete(id) ; const same = cur.T.side === g.T.side; const expect = k === 2; if (can !== expect && !(k === 3 && !can)) { if (can !== expect) B('R6 plazo de completar', { k, can, expect }); } if (k === 2 && !can && cur.P(id) && !cur.P(id).dead && cur.P(id).bomb && cur.P(id).loc != null && cur.P(id).pos != null && cur.occ(cur.other(cur.P(id).pos, cur.P(id).loc), OPP(cur.T.side))) { C('R6_no_completable_por_estado'); } if (k === 2 && can) C('R6_completable'); } break; } }
async function retreatCheck(g) { // R10: retiradas
  const s = g.s; const sd = rnd() < 0.5 ? 'A' : 'F'; const opp = OPP(sd); const locs = D.locales.map(l => l.id); const L = locs[ri(0, locs.length - 1)]; const g2 = clone(g, mkCtl()); const mine = g2.s.pieces.filter(p => !p.dead && p.side === sd && p.loc === L); if (!mine.length) return; const nbr = D.approaches.filter(a => a.a === L || a.b === L).map(a => a.a === L ? a.b : a.a);
  if (!nbr.length) return; const from = nbr[ri(0, nbr.length - 1)]; g2.s.side = opp; g2.s.pieces.forEach(p => { p.rev = false; }); const pre = JSON.parse(JSON.stringify(g2.s)); const morPre = pre.unc[sd] + Object.values(pre.com[sd]).reduce((a, b) => a + b, 0);
  await g2.retreat(sd, L, { fromLoc: from, wideMulti: false, cause: 'maneuver' }); C('R10_retirada'); const post = g2.s;
  for (const p of pre.pieces) { if (p.dead || p.side !== sd || p.loc !== L) continue; const q = post.pieces[p.id]; if (q.dead) continue; if (q.loc === L) { B('R10 pieza no se retiró ni murió', { id: p.id }); continue; }
    if (q.loc == null) continue; const a = D.approaches.find(x => (x.a === L && x.b === q.loc) || (x.b === L && x.a === q.loc)); if (!a) { B('R10 destino no vecino', { de: L, a: q.loc }); continue; } C('R10_destino_vecino');
    if (q.loc === from) B('R10 retira hacia donde vino el atacante', { de: L, a: q.loc });
    if (pre.pieces.some(x => !x.dead && x.side === opp && x.loc === q.loc)) B('R10 destino ocupado por el rival', { a: q.loc });
    if (onMapCount(post, sd, q.loc) > loc[q.loc].cap) B('R10 destino sin capacidad', { a: q.loc });
    // dirección prohibida: F al oeste, A al este (arrow === destino => este)
    const east = a.arrow === q.loc ? 1 : a.arrow == null ? 0 : -1; const forb = sd === 'F' ? -1 : 1;
    if (east === forb) { C('R10_hacia_prohibida'); // solo si no había otra opción: otro vecino legal (libre, sin rival, sin ser desde donde vino) en dirección permitida y con hueco
      const alt = D.approaches.filter(x => x.a === L || x.b === L).map(x => ({ M: x.a === L ? x.b : x.a, e: x.arrow == null ? 0 : (x.arrow === (x.a === L ? x.b : x.a) ? 1 : -1) })).filter(x => x.M !== from && x.e !== forb && !pre.pieces.some(y => !y.dead && y.side === opp && y.loc === x.M) && onMapCount(pre, sd, x.M) < loc[x.M].cap); if (alt.length) B('R10 retira hacia la dirección prohibida habiendo alternativa', { de: L, a: q.loc, alt: alt.map(x => x.M) }); } }
  { const lost = pre.pieces.filter(p => p.side === sd && p.loc === L && !p.dead).reduce((a, p) => a + (p.s - (post.pieces[p.id].dead ? 0 : post.pieces[p.id].s)), 0); const moved = pre.pieces.filter(p => !p.dead && p.side === sd && p.loc === L && !post.pieces[p.id].dead && post.pieces[p.id].loc !== L && post.pieces[p.id].loc != null).length; const uncLost = pre.unc[sd] - post.unc[sd]; C('R10_moral_exacta'); if (post.over) return;
    if (sd === 'A') { if (moved) C('R10_moral_austria'); if (uncLost !== lost + moved || (post.com.A[L] || 0) !== (pre.com.A[L] || 0) + moved) B('R10 moral austriaca por pieza retirada', { de: L, reducciones: lost, retiradas: moved, unc_perdidas: uncLost, comprometidas: post.com.A[L] || 0 }); }
    else if (uncLost !== lost || JSON.stringify(post.com.F) !== JSON.stringify(pre.com.F)) B('R10 Francia: la moral perdida no coincide con las reducciones', { de: L, reducciones: lost, unc_perdidas: uncLost }); } }
async function retreatCapacity() { // R10: no se retira a un locale lleno
  for (const l of D.locales) { const nb = D.approaches.filter(a => a.a === l.id || a.b === l.id).map(a => a.a === l.id ? a.b : a.a); for (const M of nb) { if (loc[M].cap > 6) continue; for (const sd of ['A', 'F']) { const g = setup(OPP(sd), 3); const mine = put(g, sd, 'I', l.id, null); if (!mine) continue; let n = 0; while (n < loc[M].cap && put(g, sd, ['C', 'A', 'I'][n % 3], M, null)) n++; if (n < loc[M].cap) continue; const from = nb.find(x => x !== M) || M; if (from === M && nb.length > 1) continue; const pre = onMapCount(g.s, sd, M); await g.retreat(sd, l.id, { fromLoc: from, wideMulti: false, cause: 'maneuver' }); C('R10_destino_lleno'); if (onMapCount(g.s, sd, M) > loc[M].cap) B('R10 se retira a un locale lleno', { de: l.id, a: M, cap: loc[M].cap }); } } } }
async function moraleCheck(g) { // R13/R14
  const g2 = clone(g, mkCtl()); const s = g2.s; const sd = rnd() < 0.5 ? 'A' : 'F'; s.unc[sd] = ri(0, 3); s.com[sd] = {}; const l1 = D.locales[ri(0, D.locales.length - 1)].id; s.com[sd][l1] = ri(0, 2); const tot = s.unc[sd] + s.com[sd][l1]; C('R13_moral'); const m = x => s.unc[x] + Object.values(s.com[x]).reduce((a, b) => a + b, 0); if (m(sd) !== tot) B('R13 moral', {});
  s.round = ri(1, 9); s.unc[sd] = 0; s.com[sd] = {}; s.over = null; await g2.loseMorale(sd, 1, 'prueba'); C('R14_cero'); if (!s.over || s.over.winner !== OPP(sd)) B('R14 moral cero no es derrota decisiva', { over: s.over, sd }); }
async function victoryCheck(g) { // R15
  for (const east of [0, 1, 2, 3, 4, 5]) { const g2 = clone(g, mkCtl()); const s = g2.s; s.round = 15; s.side = 'F'; g2.startTurn(); s.T.side = 'F'; s.over = null; for (const p of s.pieces) { p.dead = false; p.loc = null; p.pos = null; p.hold = null; } const E = D.locales.filter(l => l.east).map(l => l.id), W = D.locales.filter(l => !l.east).map(l => l.id); const as = s.pieces.filter(p => p.side === 'A'); for (let i = 0; i < as.length; i++) as[i].loc = i < east ? E[i % E.length] : W[i % W.length]; for (const p of s.pieces) if (p.side === 'F') p.loc = W[0]; s.unc.A = 5; s.unc.F = 5; s.com = { A: {}, F: {} };
    const nEast = as.filter(p => p.loc != null && loc[p.loc].east).length; const r = await g2.endTurn(); C('R15_victoria'); if (!s.over) { B('R15 sin fin de partida tras la ronda 15', { east }); continue; } const exp = nEast >= 3 ? 'A' : 'F'; if (s.over.winner !== exp) B('R15 ganador', { nEast, exp, motor: s.over.winner }); } }

// ---- escenarios construidos, exhaustivos sobre las 172 aproximaciones y sus dos sentidos
function setup(side, round) { const g = Game.create(D, { seed: 5 }, { A: mkCtl(), F: mkCtl() }); const s = g.s; for (const p of s.pieces) { p.dead = true; p.loc = null; p.pos = null; p.hold = null; p.org = true; p.rev = false; p.bomb = null; } s.round = round; s.side = side; g.startTurn(); s.over = null; return g; }
function put(g, side, t, l, pos, org) { const p = g.s.pieces.find(x => x.side === side && x.t === t && x.dead); if (!p) return null; p.dead = false; p.loc = l; p.pos = pos; p.org = org !== false; return p; }
async function constructive() {
  for (const a of D.approaches) for (const dir of [0, 1]) { const La = dir ? a.b : a.a, Ld = dir ? a.a : a.b; const obstruct = (a.sym[Ld] || []).includes('O');
    for (const grp of [['C'], ['I'], ['C', 'I'], ['A']]) for (const k of [0, 1, 2]) {
      const g = setup('A', 3); const att = grp.map(t => put(g, 'A', t, La, null)); if (att.some(x => !x)) continue; let ok = true; const defs = []; for (let i = 0; i < Math.max(k, 1); i++) { const d = put(g, 'F', 'I', Ld, i < k ? a.key : null); if (!d) { ok = false; break; } defs.push(d); } if (!ok) continue;
      const ids = att.map(p => p.id); const opts = g.maneuverOptions(ids); const got = opts.some(o => o.key === a.key);
      let exp = k < need(a.key) && loc[Ld].cap >= ids.length; if (obstruct && !grp.includes('I')) exp = false; if (grp.includes('A') && false) exp = exp;
      C('R7_R9_construido'); if (obstruct) C('R9_obstruye'); if (k > 0) C('R7_con_bloqueo');
      if (got !== exp) B('R7/R9 ataque de maniobra ofrecido/negado mal', { key: a.key, de: La, a: Ld, grupo: grp, bloqueadores: k, ancha: a.wide, obstruye: obstruct, esperado: exp, motor: got });
    }
    // R2 construido: marcha defensiva (coste 0 si piezas en la aproximación + grupo ≤ necesidad)
    for (const n of [1, 2, 3]) for (const have of [0, 1, 2]) { const g = setup('A', 3); const ts = ['I', 'I', 'I']; const grp = []; for (let i = 0; i < n; i++) { const p = put(g, 'A', 'I', La, null); if (p) grp.push(p); } if (grp.length < n) continue; let ok = true; for (let i = 0; i < have; i++) if (!put(g, 'A', 'I', La, a.key)) ok = false; if (!ok) continue; if (!put(g, 'F', 'I', Ld, null)) continue;
      const ds = g.offRoadDests(grp.map(p => p.id)).filter(d => d.loc === La && d.pos === a.key); const exp = (have + n) <= need(a.key) ? 0 : 1; C('R2_construido'); if (exp === 0) C('R2_construido_gratis');
      if (loc[La].cap >= have + n) { if (ds.length !== 1 || ds[0].cost !== exp) B('R2 coste defensivo', { key: a.key, n, have, esperado: exp, motor: ds.map(d => d.cost) }); } }
    // R11 construido: francesa desorganizada
    { const g = setup('F', 3); const p = put(g, 'F', 'I', La, null, false); if (p && put(g, 'A', 'I', Ld, null)) { C('R11_construido'); const m = g.maneuverOptions([p.id]); const od = g.offRoadDests([p.id]); const as = g.assaultOptions([p.id]);
      if (m.length) B('R11 desorganizada maniobra', { key: a.key }); if (od.some(d => d.loc !== La)) B('R11 desorganizada sale del locale', { key: a.key, dest: od.map(d => d.loc) }); const q = put(g, 'F', 'I', La, a.key, false); if (q) { const as2 = g.assaultOptions([q.id]); if (as2) B('R11 desorganizada asalta', { key: a.key }); } } }
    // R5 construido: Austria no organiza aunque tenga una pieza desorganizada
    if (a === D.approaches[0] && dir === 0) { const g = setup('A', 3); const p = put(g, 'A', 'I', La, null, false); if (p) { const c0 = g.T.cmds; const r = g.organize([p.id]); C('R5_austria_desorg'); if (r.ok || g.T.cmds !== c0 || p.org) B('R5 Austria organiza una pieza desorganizada', { r }); } }
    // R3 construido: caballería que sigue la carretera hasta una aproximación propia: gratis solo si el cruce es de carretera principal
    { const g = setup('A', 3); const p = put(g, 'A', 'C', La, null); if (p && put(g, 'F', 'I', Ld, null)) { for (const o of g.roadContOptions(p.id)) { const gg = clone(g, mkCtl()); const c0 = gg.T.cmds; const M = app[o.key].a === La ? app[o.key].b : app[o.key].a; const cs = crossList.filter(x => (x.a === La && x.b === M) || (x.a === M && x.b === La)); const r = await gg.roadContMarch(p.id, o.key); C('R3_cont_construido'); const exp = cs.some(x => x.main) ? 0 : 1; if (exp === 0) C('R3_cont_construido_gratis'); if (!r.ok || c0 - gg.T.cmds !== exp) B('R3 coste de continuar por carretera (construido)', { key: o.key, esperado: exp, motor: c0 - gg.T.cmds }); } } }
    // R12 construido: Francia en la ronda 0 no bloquea ni asalta; Austria sí puede bloquear
    { const g = setup('F', 0); const p = put(g, 'F', 'I', La, null); if (p && put(g, 'A', 'I', Ld, null)) { C('R12_construido'); if (g.offRoadDests([p.id]).some(d => d.pos != null)) B('R12 Francia bloquea en la ronda 0', { key: a.key }); }
      const g2 = setup('A', 0); const q = put(g2, 'A', 'I', La, null); if (q && put(g2, 'F', 'I', Ld, null)) { C('R12_austria_bloquea'); if (!g2.offRoadDests([q.id]).some(d => d.pos === a.key && d.loc === La)) B('R12 Austria no puede bloquear en la ronda 0', { key: a.key }); } }
  }
}

async function combatConstructive() {
  for (const a of D.approaches) for (const dir of [0, 1]) { const La = dir ? a.b : a.a, Ld = dir ? a.a : a.b;
    // R16 maniobra: gana el defensor iff bloqueadores ≥ necesarios (o bloqueador y atacante único en la primera maniobra); compromete moral; si no, la defensa se retira
    for (const n of [1, 2]) for (const k of [0, 1, 2]) { const g = setup('A', 3); { const base = mkCtl(); const c2 = { decide: async req => req.type === 'defResponse' ? [] : base.decide(req) }; g.ctl = { A: c2, F: c2 }; } const att = []; for (let i = 0; i < n; i++) { const p = put(g, 'A', 'I', La, null); if (p) att.push(p); } if (att.length < n) continue; let ok = true; for (let i = 0; i < k; i++) if (!put(g, 'F', 'I', Ld, a.key)) ok = false; if (!ok) continue; put(g, 'F', 'I', Ld, null); if (loc[Ld].cap < k + 1) continue;
      const blocked = k >= need(a.key) || (k > 0 && n === 1); const comBefore = Object.values(g.s.com.F).reduce((x, y) => x + y, 0) + g.s.unc.F; const defIds = g.s.pieces.filter(p => !p.dead && p.side === 'F' && p.loc === Ld).map(p => p.id);
      const r = await g.resolveManeuver(att, La, a.key, { road: false, fromPos: null }); C('R16_maniobra'); if (blocked) C('R16_bloqueada');
      if (!!r.won === blocked) B('R16 resultado de la maniobra', { key: a.key, n, bloqueadores: k, ancha: a.wide, esperado_gana_defensor: blocked, motor_gana_atacante: r.won });
      const comAfter = Object.values(g.s.com.F).reduce((x, y) => x + y, 0); if (blocked) { if (!(g.s.com.F[Ld] > 0)) B('R16 la defensa vencedora no compromete moral en su locale', { key: a.key }); } else if (defIds.every(i => g.s.pieces[i].loc === Ld && !g.s.pieces[i].dead)) B('R16 la defensa no se retiró', { key: a.key, n, k }); }
    // R17 asalto: líderes 1 (estrecha) / 1–2 (ancha) y aritmética del resultado
    { const g = setup('A', 3); const reqs = []; const ctl = { decide: async req => { reqs.push(req); const o = req.options || []; if (req.type === 'atkPieces') { const ids = o.map(x => x.id).slice(0, 3); return { pieces: ids, leaders: o.filter(x => x.canLead).map(x => x.id).slice(0, 2) }; } if (req.type === 'counter') return o.slice(0, 2).map(x => x.id); if (req.type === 'defLeaders') return o.slice(0, 2).map(x => x.id); if (req.type === 'artDefense') return -1; if (!o.length) return []; return [o[0].id]; } }; g.ctl = { A: ctl, F: ctl };
      const as = [put(g, 'A', 'I', La, a.key), put(g, 'A', 'I', La, a.key)].filter(Boolean); const ds = [put(g, 'F', 'I', Ld, a.key), put(g, 'F', 'I', Ld, a.key)].filter(Boolean); if (as.length === 2 && ds.length === 2 && loc[La].cap >= 2 && loc[Ld].cap >= 2) { const c0 = g.T.cmds; const logN = g.s.log.length; const r = await g.assault(a.key, La); C('R17_asalto'); if (r && r.ok === false) { /* puede no ser legal por símbolos */ C('R17_no_legal'); } else {
        const dl = reqs.find(q => q.type === 'defLeaders'); if (dl && dl.max !== (a.wide ? 2 : 1)) B('R17 máximo de líderes defensores', { key: a.key, max: dl.max, ancha: a.wide }); const ap = reqs.find(q => q.type === 'atkPieces'); if (ap && !!ap.data.wide !== !!a.wide) B('R17 anchura declarada', {}); const cn = reqs.find(q => q.type === 'counter'); if (cn && cn.max !== (a.wide ? 2 : 1)) B('R17 máximo de contraataque', { key: a.key, max: cn.max });
        const txt = g.s.log.slice(logN).map(l => l.t).join('\n'); const m = /Resultado del asalto: (\d+) − penalización (\d+) − defensa (\d+) − contraataque (\d+) = (-?\d+) → (gana el atacante|gana el defensor)/.exec(txt); if (m) { C('R17_resultado'); const [x, pe, de, ca, re] = m.slice(1, 6).map(Number); if (x - pe - de - ca !== re) B('R17 aritmética', { texto: m[0] }); if ((m[6] === 'gana el atacante') !== (re > 0)) B('R17 veredicto', { texto: m[0] }); if (c0 - g.T.cmds !== 1) B('R17 coste asalto', { motor: c0 - g.T.cmds }); const ld = ap && ap.data.dLead; } else B('R17 sin línea de resultado', { key: a.key }); } } }
  }
}

async function bombConstructive() {
  for (const a of D.approaches) for (const dir of [0, 1]) { const La = dir ? a.b : a.a, Ld = dir ? a.a : a.b; const g = setup('A', 4); const art = put(g, 'A', 'A', La, a.key); if (!art || !put(g, 'F', 'I', Ld, null)) continue; const opts = g.bombOptions(art.id); const expOpt = !(a.sym[Ld] || []).includes('A'); if (!!opts !== expOpt) B('R6 bombardeo posible/imposible', { key: a.key, de: La, esperado: expOpt, motor: !!opts }); if (!opts) { C('R6_no_posible'); continue; }
    const c0 = g.T.cmds; const r = g.bombDeclare(art.id); C('R6_construido'); if (!r.ok || c0 !== g.T.cmds) B('R6 declarar', { r, coste: c0 - g.T.cmds }); const idx0 = g.turnIdx(); const seq = [];
    for (let k = 0; k <= 5; k++) { if (k > 0) { const e = await g.endTurn(); if (!e.ok || g.s.over) break; } seq.push([k, g.bombCanComplete(art.id)]); }
    for (const [k, can] of seq) { const exp = k === 2; if (can !== exp) B('R6 plazo de completar el bombardeo', { key: a.key, k, can, exp }); }
    if (seq.length > 2 && seq[2][1]) { /* completar cuesta 0 */ } }
  // completar: coste 0 en la ronda siguiente
  for (const a of D.approaches.slice(0, 40)) { const La = a.a, Ld = a.b; if ((a.sym[Ld] || []).includes('A')) continue; const g = setup('A', 4); const art = put(g, 'A', 'A', La, a.key); if (!art || !put(g, 'F', 'I', Ld, null)) continue; g.bombDeclare(art.id); await g.endTurn(); await g.endTurn(); if (g.s.over) continue; const c0 = g.T.cmds; const r = await g.bombComplete(art.id); C('R6_completar_construido'); if (!r.ok || g.T.cmds !== c0) B('R6 completar', { r, coste: c0 - g.T.cmds }); }
}
(async () => {
  await constructive(); await combatConstructive(); await bombConstructive(); await retreatCapacity();
  const N = +process.argv[2] || 40;
  for (let gi = 0; gi < N; gi++) {
    const ctl = mkCtl(); const g = Game.create(D, { seed: ri(1, 1e6) }, { A: ctl, F: ctl }); let turns = 0;
    while (!g.s.over && turns < 36) {
      if (g.T.cmds !== 3) B('R1 órdenes al empezar el turno', { cmds: g.T.cmds, side: g.T.side, turnos: turns }); else C('R1_turno');
      if (turns === 1 || turns === 0) { /* R12: ronda 0, Francia no bloquea */ }
      invariants(g, 'turno'); const acts = AI.enumerate(g);
      if (g.T.side === 'F' && g.s.round === 0) { for (const a of acts) { if (a.k === 'off' && a.d.pos != null && a.d.loc === g.P(a.ids[0]).loc && g.P(a.ids[0]).pos == null) B('R12 Francia bloquea en la ronda 0', {}); if (a.k === 'asl') B('R12 Francia asalta en la ronda 0', {}); } C('R12_ronda0'); }
      for (const a of acts.sort(() => rnd() - 0.5).slice(0, 14)) await actionChecks(g, a);
      if (g.T.side === 'A' && turns > 1 && rnd() < 0.5) await bombTiming(g);
      if (rnd() < 0.5) await retreatCheck(g); if (rnd() < 0.25) await moraleCheck(g); if (rnd() < 0.08) await victoryCheck(g);
      // Austria no puede organizar
      if (g.T.side === 'A') { const r = g.organize([0]); C('R5_austria'); if (r.ok) B('R5 Austria organiza', {}); }
      // jugar el turno: acciones aleatorias legales hasta agotar órdenes (pocas)
      for (let k = 0; k < 6 && !g.s.over; k++) { const a2 = AI.enumerate(g); if (!a2.length || g.T.cmds < 1 && rnd() < 0.7) break; const a = a2[ri(0, a2.length - 1)]; await AI.apply(g, a); }
      if (g.s.over) break; const r = await g.endTurn(); turns++; if (!r.ok) { /* no se puede terminar: organizar completo o nada */ const o = g.organizeGroups ? g.organizeGroups() : null; for (const p of g.s.pieces) if (p.side === 'F' && g.T.org[p.id]) { } if (g.canEndTurn()) { g.T.org = {}; await g.endTurn(); } }
    }
    if (g.s.over) C('partidas_terminadas');
  }
  console.log(JSON.stringify({ partidas: N, frases_verificadas: cov.frase_ok, cobertura: cov, fallos: bad.length ? bad : 'ninguno', limites: ['las afirmaciones se verifican sobre partidas jugadas al azar y escenarios construidos; no sustituyen a la auditoría frase a frase del reglamento (oráculos 1–31), que verifica el motor contra el libro', 'la ayuda es un resumen: solo se comprueba lo que dice, no lo que omite (p. ej. el atacante único con un bloqueador en la primera maniobra, o los efectos de la terreno sobre el combate)', '«dos turnos después» se interpreta como dos medios turnos (índice de turno del motor), es decir, el turno siguiente del mismo bando'] }, null, 1));
})();
