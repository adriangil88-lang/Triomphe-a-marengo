'use strict';
/* ORÁCULO 21 — CONTINUACIÓN DE CABALLERÍA (reglamento "Cavalry Continuation", §7, §8, §9, §11 y notas), modelo independiente.
   C1 objetivos: aproximaciones del locale cuyo opuesto está ocupado por el enemigo (nunca en la ronda 6:00 para Francia; `only` restringe); tras marcha por carretera solo las conectadas por carretera de la misma clase (cc) que la carretera de marcha.
   C2 la pregunta al jugador ofrece exactamente esos objetivos y las caballerías elegibles (vivas, en reserva, tipo C); sin objetivos no hay pregunta.
   C3 aplicación del plan: solo cuentan las caballerías con destino válido; coste = (destinos distintos + 1 si alguna pieza de la acción se queda) − 1, nunca negativo; si no hay órdenes se conserva el mayor prefijo pagable del plan;
      las que avanzan quedan en la aproximación (reveladas, sin bombardeo); no se marcan como activadas; sin plan o con plan inválido no cambia nada.
   C4 integración: marcha a campo través con caballería (no pasa por aproximaciones: solo termina en reserva), marcha por carretera de caballería (clase de carretera de la última carretera cruzada; entrada de refuerzos: carretera principal de entrada)
      y partidas IA vs IA completas, comprobando cada pregunta real contra el modelo (con la clase de carretera que el motor declare válida).
   Interpretaciones que el oráculo da por buenas (también impresas): tras ganar un ataque de maniobra dentro de una marcha por carretera la continuación no exige carretera (el reglamento dice que "termina la marcha"); si el reparto no se puede pagar se conserva el mayor prefijo del plan.
   Uso: node audit17_continuacion.js [escenarios] [semilla] */
const fs = require('fs'); const Game = require('./engine.js'); globalThis.TAMGame = Game; globalThis.window = globalThis;
const AIm = require('./ai.js'); const D = require('./data.json'); const params = JSON.parse(fs.readFileSync('shipped_params.json'));
const ADJ = {}; for (const a of D.approaches) { (ADJ[a.a] = ADJ[a.a] || []).push({ key: a.key, to: a.b }); (ADJ[a.b] = ADJ[a.b] || []).push({ key: a.key, to: a.a }); }
const X = D.crossings; const between = (a, b) => X.filter(c => (c.a === a && c.b === b) || (c.a === b && c.b === a));
let seed = +process.argv[3] || 3131; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1)); const pick = a => a[Math.floor(rnd() * a.length)];
const bad = []; const Bd = (tipo, o) => bad.push(Object.assign({ tipo }, o));
const cap = L => D.locales.find(l => l.id === L).cap;
const ZONAS = { SALE: 81, TORT: 77, NOVI: 86, AU: 1 };
/* ---- modelo ---- */
function objetivos(g, side, loc, modo, comp) {
  const opp = side === 'A' ? 'F' : 'A'; if (side === 'F' && g.s.round === 0) return [];
  const out = [];
  for (const a of ADJ[loc]) { if (!g.s.pieces.some(p => !p.dead && p.loc === a.to && p.side === opp)) continue;
    if (modo === 'road') { if (!(comp == null || comp === 'any')) { if (!between(loc, a.to).some(c => c.cc[loc] != null && c.cc[loc] === comp)) continue; } else if (!between(loc, a.to).length) continue; }
    out.push(a.key); }
  return out;
}
function aplicar(g, side, cavs0, opt, plan, ob) {
  // devuelve cambios esperados {pieces:{id:{pos,rev}}, cmds}
  const cavs = cavs0.filter(p => !p.dead && p.loc != null && p.pos == null && p.t === 'C'); if (!cavs.length) return { sin: 'sin caballerías', ped: false };
  const loc = cavs[0].loc; const t = opt.only ? (objetivos(g, side, loc, 'any').includes(opt.only) ? [opt.only] : []) : objetivos(g, side, loc, opt.mode === 'road' ? 'road' : 'any', opt.roadComp);
  if (!t.length) return { sin: 'sin objetivos', ped: false };
  const ped = { cavs: cavs.map(p => p.id), t };
  if (!plan || typeof plan !== 'object') return { ped, mov: {}, coste: 0 };
  const otros = (opt.ids || []).filter(i => !cavs.some(c => c.id === i) && !g.P(i).dead && g.P(i).loc === loc && g.P(i).pos == null).length;
  let moved = []; for (const p of cavs) { const k = plan[p.id]; if (k != null && t.includes(k)) moved.push([p, k]); }
  const coste = n => { const d = new Set(moved.slice(0, n).map(m => m[1])); const stays = otros > 0 || cavs.length > n; return Math.max(0, d.size + (stays ? 1 : 0) - 1); };
  let n = moved.length; while (n > 0 && coste(n) > g.T.cmds) n--;
  if (n === 0) return { ped, mov: {}, coste: 0 };
  const mov = {}; for (const [p, k] of moved.slice(0, n)) mov[p.id] = k;
  return { ped, mov, coste: coste(n) };
}
const snapP = g => g.s.pieces.map(p => [p.id, p.loc, p.pos, p.rev, p.bomb, p.dead, p.mv, p.org, p.s]);
/* ---- escenario ---- */
function escenario() {
  const g = Game.create(D, { seed: ri(1, 1e6) }, {}); const s = g.s; s.round = ri(0, 15); s.side = rnd() < 0.5 ? 'A' : 'F'; const side = s.side, opp = side === 'A' ? 'F' : 'A';
  g.s.T = { side, cmds: ri(0, 3), acted: {}, cross: {}, man: {}, noAcross: {}, noRoad: {}, org: {}, pontoon: false, roadAtk: {}, snapshots: 0, did: [] };
  const mine = s.pieces.filter(p => p.side === side), theirs = s.pieces.filter(p => p.side === opp);
  for (const p of s.pieces) { p.hold = null; p.loc = null; p.pos = null; p.org = true; p.dead = false; }
  const L = pick(D.locales).id; const ng = ri(1, 3); const grupo = []; const pool = mine.slice().sort(() => rnd() - 0.5);
  for (let i = 0; i < ng; i++) { const p = pool.pop(); p.t = rnd() < 0.7 ? 'C' : pick(['I', 'A']); p.loc = L; p.pos = null; grupo.push(p); }
  if (!grupo.some(p => p.t === 'C')) grupo[0].t = 'C';
  if (rnd() < 0.2) { const q = pick(grupo); q.pos = pick(ADJ[L]).key; }
  const extra = ri(0, 2); for (let i = 0; i < extra; i++) { const p = pool.pop(); p.loc = L; p.pos = null; if (rnd() < 0.3) { p.pos = pick(ADJ[L]).key; } }
  for (const a of ADJ[L]) if (rnd() < 0.5) { const q = theirs.pop(); if (q) { q.loc = a.to; q.pos = null; } }
  for (const q of theirs) if (rnd() < 0.3) { q.loc = pick(D.locales).id; q.pos = null; }
  for (const p of s.pieces) if (!p.loc && rnd() < 0.3) { p.dead = true; }
  if (rnd() < 0.15 && grupo[0]) grupo[0].dead = true;
  return { g, L, grupo, side };
}
/* ---- pruebas directas ---- */
async function directo(S) {
  const { g, L, grupo, side } = escenario(); const T = g.T;
  const ids = grupo.map(p => p.id); const modo = rnd() < 0.4 ? 'road' : 'any'; const cc = [...new Set(X.filter(c => c.a === L || c.b === L).map(c => c.cc[L]))];
  const comp = modo === 'road' ? pick([...cc, 'any', null, 99]) : undefined; const opt = { mode: modo, roadComp: comp, ids: rnd() < 0.8 ? ids : ids.slice(0, 1) };
  if (rnd() < 0.4) for (const q of g.s.pieces) if (!q.dead && q.side === side && q.loc === L && !ids.includes(q.id) && rnd() < 0.7) opt.ids.push(q.id);
  if (rnd() < 0.15) { const t0 = objetivos(g, side, L, 'any'); opt.only = rnd() < 0.7 && t0.length ? pick(t0) : 'zzz'; }
  let pedido = null; const cavsPrev = grupo.slice(); let plan = null;
  const mk = () => { const t = objetivos(g, side, L, 'any'); const p = {}; for (const c of grupo) { const r = rnd(); if (r < 0.15) continue; p[c.id] = r < 0.8 && t.length ? pick(t) : (r < 0.9 ? 'zz' : null); } if (rnd() < 0.5) p[pick(g.s.pieces).id] = t[0]; return rnd() < 0.08 ? (rnd() < 0.5 ? null : 0) : p; };
  plan = mk();
  const ctl = { decide: async req => { if (req.type === 'continuation') { pedido = req; return plan; } return null; } }; g.ctl = { A: ctl, F: ctl };
  const exp = aplicar(g, side, grupo, opt, plan, null); const cm0 = T.cmds, antes = snapP(g); const actedAntes = JSON.stringify(T.acted); S.dir++;
  await g.continuation(grupo, opt);
  if (exp.sin) { if (pedido) Bd('C2 pregunta sin ' + exp.sin, { modo, opt }); if (JSON.stringify(snapP(g)) !== JSON.stringify(antes) || T.cmds !== cm0) Bd('C2b estado cambió sin continuación', { exp: exp.sin }); return; }
  if (!pedido) { Bd('C2 falta la pregunta', { modo, comp, opt }); return; }
  const dt = pedido.data; if (JSON.stringify(dt.targets.slice().sort()) !== JSON.stringify(exp.ped.t.slice().sort())) Bd('C1 objetivos', { modo, comp, exp: exp.ped.t, motor: dt.targets });
  if (JSON.stringify(dt.cavs.slice().sort()) !== JSON.stringify(exp.ped.cavs.slice().sort())) Bd('C2 caballerías ofrecidas', { exp: exp.ped.cavs, motor: dt.cavs });
  const des = snapP(g); const am = JSON.parse(JSON.stringify(antes)); for (const [id, k] of Object.entries(exp.mov)) { const r = am.find(x => x[0] === +id); r[2] = k; r[3] = true; r[4] = null; }
  if (JSON.stringify(des) !== JSON.stringify(am)) Bd('C3 estado tras aplicar el plan', { plan, exp: exp.mov, cmds: cm0, opt });
  if (T.cmds !== cm0 - exp.coste) Bd('C3 coste', { exp: exp.coste, motor: cm0 - T.cmds, plan, cmds: cm0 });
  if (JSON.stringify(T.acted) !== actedAntes) Bd('C3 la continuación marcó piezas como activadas', {});
  if (Object.keys(exp.mov).length) S.mov++;
}
/* ---- marcha a campo través y por carretera con caballería ---- */
async function marchas(S) {
  const { g, L, grupo, side } = escenario(); const T = g.T; const opp = side === 'A' ? 'F' : 'A'; T.cmds = ri(1, 3);
  const ctl = { decide: async req => { if (req.type === 'continuation') { S.pedidos.push(req); return S.plan; } return null; } }; g.ctl = { A: ctl, F: ctl };
  // a campo través
  const ids = grupo.filter(p => !p.dead).map(p => p.id); if (!ids.length) return;
  const dests = g.offRoadDests(ids).filter(d => d.pos == null && d.loc !== L); if (dests.length) {
    const d = pick(dests); const t = objetivos(g, side, d.loc, 'any'); S.plan = {}; for (const i of ids) S.plan[i] = rnd() < 0.7 && t.length ? pick(t) : null; S.pedidos = []; const snap = snapP(g);
    // modelo: tras mover, el locale destino
    const cavs = grupo.filter(p => !p.dead && p.t === 'C'); const cm0 = T.cmds; S.mar++;
    const r = await g.offRoadMarch(ids, { loc: d.loc, pos: null });
    if (!r.ok) { Bd('M0 offRoadMarch rechazó destino ofrecido', { d }); return; }
    const exp = (() => { const gg = g; const cv = cavs.filter(p => p.loc === d.loc && p.pos == null || p.pos != null); return null; })();
    const targets = objetivos(g, side, d.loc, 'any'); const ofrecida = S.pedidos.length > 0;
    const hayCav = cavs.length > 0; if (ofrecida !== (hayCav && targets.length > 0)) Bd('M1 pregunta de continuación tras marcha a campo través', { ofrecida, hayCav, targets });
    if (ofrecida && JSON.stringify(S.pedidos[0].data.targets.slice().sort()) !== JSON.stringify(targets.slice().sort())) Bd('M2 objetivos tras marcha a campo través', { exp: targets, motor: S.pedidos[0].data.targets });
  }
  // por carretera, solo caballería sola
  const cv = grupo.find(p => !p.dead && p.t === 'C' && p.pos == null); if (!cv) return; T.acted = {}; T.cross = {}; T.cmds = ri(0, 3);
  const rs = g.roadPaths(cv.id).filter(r => !r.atk && !r.nAtk && !r.steps.some(x => x.ent)); if (!rs.length) return;
  const r = pick(rs); const ult = r.steps.filter(x => x !== 'W').pop(); const dest = r.dest; const c0 = X.find(c => c.id === ult.c);
  const comp = c0.cc[dest]; const t = objetivos(g, side, dest, 'road', comp); S.plan = {}; S.plan[cv.id] = t.length ? pick(t) : null; S.pedidos = []; S.car++;
  const res = await g.roadMarch(cv.id, r.steps, null); if (!res.ok) { Bd('M3 roadMarch rechazó ruta ofrecida', {}); return; }
  const ofrecida = S.pedidos.length > 0; if (cv.dead || cv.loc !== dest) return;
  if (ofrecida !== (t.length > 0)) Bd('M4 pregunta tras marcha por carretera', { ofrecida, esperado: t, comp, dest });
  else if (ofrecida && JSON.stringify(S.pedidos[0].data.targets.slice().sort()) !== JSON.stringify(t.slice().sort())) Bd('M5 objetivos tras carretera (clase de la carretera de marcha)', { exp: t, motor: S.pedidos[0].data.targets, comp, dest, ruta: r.steps.map(x => x === 'W' ? 'W' : x.c) });
}
/* entrada de refuerzos de caballería: la carretera de marcha es la principal de entrada */
async function entradaCab(S) {
  const g = Game.create(D, { seed: ri(1, 1e6) }, {}); const s = g.s; const z = pick(['SALE', 'TORT', 'NOVI']); const loc = ZONAS[z]; s.round = 11; s.side = 'F';
  g.s.T = { side: 'F', cmds: 3, acted: {}, cross: {}, man: {}, noAcross: {}, noRoad: {}, org: {}, pontoon: false, roadAtk: {}, snapshots: 0, did: [] };
  const cav = s.pieces.find(p => p.side === 'F' && p.t === 'C' && p.hold); if (!cav) return; cav.hold = z; cav.loc = null;
  for (const p of s.pieces) if (p.side === 'A') { p.loc = null; p.hold = null; p.dead = true; }
  // enemigos en los locales vecinos del de entrada
  const vec = ADJ[loc].map(a => a.to); const ones = s.pieces.filter(p => p.side === 'A'); for (const p of ones) p.dead = false; vec.forEach((v, i) => { if (ones[i] && rnd() < 0.7) { ones[i].loc = v; } });
  const rs = g.roadPaths(cav.id).filter(r => !r.atk && !r.nAtk && r.steps.length === 1 && r.steps[0].ent); if (!rs.length) return;
  const ctl = { decide: async req => { if (req.type === 'continuation') { S.pedidos.push(req); return null; } return null; } }; g.ctl = { A: ctl, F: ctl }; S.pedidos = [];
  const mains = X.filter(c => (c.a === loc || c.b === loc) && c.main).map(c => c.cc[loc]); const comp = mains[0]; const t = objetivos(g, 'F', loc, 'road', comp); S.ent++;
  await g.roadMarch(cav.id, rs[0].steps, null); const ofrecida = S.pedidos.length > 0; const got = ofrecida ? S.pedidos[0].data.targets.slice().sort() : [];
  if (JSON.stringify(got) !== JSON.stringify(t.slice().sort())) Bd('E1 continuación de refuerzo de caballería: debe seguir la carretera principal de entrada', { zona: z, loc, exp: t, motor: got, comp });
}
/* integración con ataque de maniobra, marcha por carretera con ataque y asalto */
async function integracion(S) {
  const g = Game.create(D, { seed: ri(1, 1e6) }, {}); const s = g.s; const side = rnd() < 0.5 ? 'A' : 'F', opp = side === 'A' ? 'F' : 'A'; s.round = ri(1, 14); s.side = side;
  g.s.T = { side, cmds: ri(1, 3), acted: {}, cross: {}, man: {}, noAcross: {}, noRoad: {}, org: {}, pontoon: false, roadAtk: {}, snapshots: 0, did: [] };
  for (const p of s.pieces) { p.hold = null; p.loc = null; p.pos = null; p.org = true; p.dead = false; p.s = p.max; }
  const mine = s.pieces.filter(p => p.side === side), theirs = s.pieces.filter(p => p.side === opp);
  const cand = D.approaches.filter(a => !(a.sym[a.a] || []).includes('O') && !(a.sym[a.b] || []).includes('O')); const a = pick(cand); const flip = rnd() < 0.5; const La = flip ? a.a : a.b, Ld = flip ? a.b : a.a; const key = a.key;
  const nAt = ri(1, 3); const atk = []; const cnt = new Set(); for (let i = 0; i < nAt; i++) { const p = mine.pop(); p.t = i === 0 || rnd() < 0.6 ? 'C' : 'I'; p.s = p.t === 'C' ? ri(2, 3) : ri(2, 3); p.max = 3; p.loc = La; atk.push(p); }
  const nd = ri(1, 2); for (let i = 0; i < nd; i++) { const q = theirs.pop(); q.t = 'I'; q.s = 1; q.max = 2; q.loc = Ld; q.pos = null; }
  // un hueco de retirada: dejar vacíos otros vecinos; poner enemigos en algunos
  for (const q of theirs) if (rnd() < 0.2) { q.loc = pick(D.locales).id; q.pos = null; }
  const tp = rnd() < 0.5; const pedidos = []; const ctl = { decide: async req => { if (req.type === 'continuation') { pedidos.push(req); return null; } if (req.type === 'defResponse') return []; return null; } }; g.ctl = { A: ctl, F: ctl }; const modo = ['man', 'car', 'asa'][ri(0, 2)];
  S.int++;
  if (modo === 'man') { const ids = atk.map(p => p.id); const o = g.maneuverOptions(ids).find(x => x.key === key); if (!o) return; S.intM++; const r = await g.maneuverAttack(ids, key); if (!r.ok) return;
    const vivo = atk.filter(p => !p.dead && p.t === 'C' && p.loc === Ld && p.pos == null); const t = objetivos(g, side, Ld, 'any'); const gano = atk.some(p => p.loc === Ld);
    if (gano && pedidos.length !== ((vivo.length > 0 && t.length > 0) ? 1 : 0)) Bd('I1 continuación tras ataque de maniobra ganado', { pedidos: pedidos.length, vivos: vivo.length, objetivos: t });
    if (!gano && pedidos.length) Bd('I1b continuación tras ataque de maniobra perdido', {}); }
  else if (modo === 'car') { const cv = atk.find(p => p.t === 'C'); for (const p of atk) if (p !== cv) { p.loc = null; p.dead = true; } const cs = X.filter(c => (c.a === La && c.b === Ld) || (c.a === Ld && c.b === La)); if (!cs.length) return;
    const rs = g.roadPaths(cv.id).filter(r => r.atk && r.steps.length === 1 && r.steps[0].atk && r.atk.includes(key)); if (!rs.length) return; S.intC++; const res = await g.roadMarch(cv.id, rs[0].steps, key); if (!res.ok) return;
    const vivo = !cv.dead && cv.loc === Ld && cv.pos == null; const t = objetivos(g, side, Ld, 'any'); if (cv.loc === Ld || cv.dead || true) { const gano = !cv.dead && cv.loc === Ld;
      if (gano && pedidos.length !== (t.length > 0 ? 1 : 0)) Bd('I2 continuación tras ataque de maniobra ganado en marcha por carretera', { pedidos: pedidos.length, objetivos: t });
      if (!gano && pedidos.length) Bd('I2b continuación sin ganar el ataque por carretera', {}); } }
  else { const ids = atk.map(p => p.id); for (const p of atk) { p.pos = key; p.t = 'C'; p.s = 3; p.max = 3; } for (const q of theirs) if (q.loc === Ld) q.pos = key; if (g.has(key, Ld, 'O')) return;
    S.intA++; const r = await g.assault(key, La, { pieces: ids.slice(0, 3), leaders: ids.slice(0, 1) }); if (!r || !r.ok) return;
    const vivo = atk.filter(p => !p.dead && p.t === 'C' && p.loc === Ld && p.pos == null); const t = objetivos(g, side, Ld, 'any'); const gano = !!r.won;
    if (gano && pedidos.length !== ((vivo.length > 0 && t.length > 0) ? 1 : 0)) Bd('I3 continuación tras asalto ganado', { pedidos: pedidos.length, vivos: vivo.length, objetivos: t });
    if (!gano && pedidos.length) Bd('I3b continuación tras asalto perdido', {}); }
}
/* partidas reales: cada pregunta de continuación contra el modelo */
async function partidas(N, S) {
  for (let gi = 0; gi < N; gi++) {
    const lv = ['hard', 'medium', 'easy'][gi % 3]; const A = new AIm.AI('A', params, { level: lv, learn: false }), F = new AIm.AI('F', params, { level: lv, learn: false });
    const g = Game.create(D, { seed: 7000 + gi }, { A, F }); const o = g.continuation.bind(g);
    g.continuation = async (cavs, opt) => { g._co = { cavs: cavs.filter(p => !p.dead && p.loc != null && p.pos == null && p.t === 'C'), opt }; return o(cavs, opt); };
    for (const AI of [A, F]) { const dec = AI.decide.bind(AI); AI.decide = async (req, gg) => { if (req.type === 'continuation' && g._co) { S.real++;
      const { cavs, opt } = g._co; const side = g.T.side, loc = cavs[0].loc; const modo = opt.mode === 'road' ? 'road' : 'any'; const t = opt.only ? (objetivos(g, side, loc, 'any').includes(opt.only) ? [opt.only] : []) : objetivos(g, side, loc, modo, opt.roadComp);
      if (JSON.stringify(req.data.targets.slice().sort()) !== JSON.stringify(t.slice().sort())) Bd('G1 objetivos en partida real', { modo, comp: opt.roadComp, exp: t, motor: req.data.targets });
      if (modo === 'road' && opt.roadComp !== 'any' && opt.roadComp != null && !X.some(c => (c.a === loc || c.b === loc) && c.cc[loc] === opt.roadComp)) Bd('G2 clase de carretera inexistente en el locale', { loc, comp: opt.roadComp });
      if (side === 'F' && g.s.round === 0) Bd('G3 continuación francesa en ronda 0', {}); } return dec(req, gg); }; }
    let n = 0; while (!g.s.over && n++ < 40) { const ai = g.s.side === 'A' ? A : F; await ai.playTurn(g); if (g.s.over) break; await g.endTurn(); } S.part++;
  }
}
(async () => {
  const N = +process.argv[2] || 600; const S = { dir: 0, mov: 0, mar: 0, car: 0, ent: 0, real: 0, part: 0, int: 0, intM: 0, intC: 0, intA: 0, pedidos: [], plan: null };
  for (let i = 0; i < N; i++) { await directo(S); await marchas(S); if (i % 4 === 0) await entradaCab(S); await integracion(S); }
  await partidas(Math.max(6, Math.floor(N / 40)), S);
  console.log(JSON.stringify({ escenarios: N, directos: S.dir, con_movimiento: S.mov, marchas_campo: S.mar, marchas_carretera: S.car, entradas_refuerzo: S.ent, preguntas_reales_comprobadas: S.real, partidas: S.part, integracion: { man: S.intM, carretera: S.intC, asalto: S.intA },
    interpretaciones: ['tras ganar un ataque de maniobra en marcha por carretera la continuación no exige carretera', 'reparto no pagable: se conserva el mayor prefijo del plan'], discrepancias: bad.length, ejemplos: bad.slice(0, 6) }, null, 1)); process.exit(bad.length ? 1 : 0);
})();
