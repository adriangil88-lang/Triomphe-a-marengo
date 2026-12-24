'use strict';
/* ORÁCULO 22 — RETIRADA (reglamento §13 y §18), modelo independiente que reproduce el procedimiento desde el texto.
   Se llama a `retreat(lado, locale, {fromLoc, wideMulti})` sobre escenarios aleatorios (piezas en reserva y en aproximaciones, artillería, caballería, infantería, enemigos y huecos de capacidad en los locales vecinos,
   locales bloqueados por refuerzos, moral sin comprometer y comprometida, estado francés organizado/desorganizado) con un controlador que responde al azar (también con respuestas inválidas o nulas).
   El modelo repite el procedimiento y comprueba, en el orden en que se hacen, cada pregunta (tipo y conjunto exacto de opciones) y el estado final:
   R1 artillería en cualquier posición eliminada; R2 en cada aproximación 1 reducción (estrecha) o 2 (ancha) a infantería/caballería de esa aproximación, a elección; R3 infantería en reserva 1 reducción (2 si el ataque fue por aproximación ancha con varios atacantes avanzando);
   la caballería en reserva no sufre reducciones; R4 pérdida de moral = reducciones (la pérdida usa primero la moral sin comprometer, luego fichas comprometidas elegidas por el rival); desmoralización termina la partida;
   R5 destinos: aproximaciones del locale, nunca el locale del que vino el ataque, ni ocupado por el enemigo, ni bloqueado por refuerzos, ni sin hueco; los franceses no al oeste y los austriacos no al este salvo que no haya otra alternativa (sin preferencia entre este y sin marca);
   R6 capacidad insuficiente: el jugador elige qué piezas se retiran, el resto se eliminan reduciéndose hasta 0 con 1 de moral por reducción; R7 austriacas que se retiran: 1 ficha de moral comprometida en el locale abandonado por pieza que sobrevive
   (sin uncommitted: traslado opcional elegido por el rival desde otros locales); R8 francesas mezcladas organizadas/desorganizadas quedan desorganizadas; R9 última entrada, contador de movimientos, piezas reveladas se ocultan.
   Uso: node audit18_retirada.js [casos] [semilla]. Interpretaciones: respuesta inválida o nula ⇒ primera opción ofrecida; en retirada sin destino la pieza se elimina por completo y cuesta tanta moral como fuerza tuviera. */
const Game = require('./engine.js'); globalThis.TAMGame = Game; globalThis.window = globalThis;
const D = require('./data.json');
const ADJ = {}; for (const a of D.approaches) { (ADJ[a.a] = ADJ[a.a] || []).push({ key: a.key, to: a.b, arrow: a.arrow }); (ADJ[a.b] = ADJ[a.b] || []).push({ key: a.key, to: a.a, arrow: a.arrow }); }
const APP = {}; for (const a of D.approaches) APP[a.key] = a; const cap = L => D.locales.find(l => l.id === L).cap;
let seed = +process.argv[3] || 5151; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1)); const pick = a => a[Math.floor(rnd() * a.length)];
const bad = []; const Bd = (t, o) => bad.push(Object.assign({ tipo: t }, o)); const clone = x => JSON.parse(JSON.stringify(x));
const OP = s => s === 'A' ? 'F' : 'A'; const HOLDLOC = { SALE: 81, TORT: 77, NOVI: 86, AU: 1 };
const ancha = k => !!APP[k].wide;
/* dirección: 1 este, -1 oeste, 0 sin marca (la flecha apunta al locale de destino este) */
const dir = (k, to) => APP[k].arrow == null ? 0 : (APP[k].arrow === to ? 1 : -1);
/* ---- modelo ---- */
function modelo(s0, side, loc, info, rec) {
  const s = clone(s0), opp = OP(side); let qi = 0; const P = s.pieces; const vivos = () => P.filter(p => !p.dead);
  const at = (L, key, sd) => vivos().filter(p => p.loc === L && (key === undefined || p.pos === key) && (!sd || p.side === sd));
  const occ = (L, sd) => vivos().some(p => p.loc === L && p.side === sd);
  const preg = (tipo, ids) => { const r = rec[qi++]; if (!r) { Bd('Q0 falta pregunta ' + tipo, { ids }); return { ans: null, ok: false }; } if (r.type !== tipo || JSON.stringify(r.ids.slice().sort((a, b) => a - b)) !== JSON.stringify(ids.slice().sort((a, b) => a - b))) Bd('Q1 pregunta distinta', { esperado: [tipo, ids], motor: [r.type, r.ids] }); return { ans: r.ans, ok: true }; };
  const elegir = (ids, tipo) => { const r = preg(tipo, ids); const a = Array.isArray(r.ans) ? r.ans[0] : r.ans; return ids.includes(a) ? a : ids[0]; };
  const moral = sd => s.unc[sd] + Object.values(s.com[sd]).reduce((a, b) => a + b, 0);
  const acabar = () => { for (const sd of ['A', 'F']) if (moral(sd) <= 0 && !(sd === 'A' && s.round === 0 && s.side === 'A' && s.turnNo <= 1)) { if (!s.over) s.over = { winner: OP(sd) }; } };
  const perder = (sd, n) => { for (let i = 0; i < n; i++) { if (s.unc[sd] > 0) { s.unc[sd]--; continue; } const ks = Object.keys(s.com[sd]).filter(k => s.com[sd][k] > 0); if (!ks.length) break; let k = ks[0];
      if (ks.length > 1) { const r = preg('moraleTake', ks.map(Number)); const pk = Array.isArray(r.ans) ? r.ans[0] : r.ans; if (pk != null && s.com[sd][pk]) k = '' + pk; } s.com[sd][k]--; if (!s.com[sd][k]) delete s.com[sd][k]; } acabar(); };
  const comprometer = (sd, L, n) => { for (let i = 0; i < n; i++) { if (s.unc[sd] > 0) { s.unc[sd]--; s.com[sd][L] = (s.com[sd][L] || 0) + 1; continue; } const ks = Object.keys(s.com[sd]).filter(k => +k !== L && s.com[sd][k] > 0); if (!ks.length) break;
      const r = preg('moraleMove', [-1].concat(ks.map(Number))); const pk = Array.isArray(r.ans) ? r.ans[0] : r.ans; if (pk != null && pk >= 0 && s.com[sd][pk]) { s.com[sd][pk]--; if (!s.com[sd][pk]) delete s.com[sd][pk]; s.com[sd][L] = (s.com[sd][L] || 0) + 1; s.xfer[sd][L] = (s.xfer[sd][L] || 0) + 1; } } };
  const reducir = (p, n) => { let k = 0; while (n > 0 && p.s > 0) { p.s--; n--; k++; } if (p.s <= 0) { p.dead = true; p.loc = null; p.pos = null; p.bomb = null; } return k; };
  const ps = at(loc, undefined, side); if (!ps.length) return s;
  for (const p of ps) p.rev = true;
  let red = 0;
  for (const p of ps.filter(p => p.t === 'A')) red += reducir(p, p.s);                                                          // R1
  const aprox = []; for (const p of ps) if (!p.dead && p.pos != null && !aprox.includes(p.pos)) aprox.push(p.pos);
  for (const key of aprox) { let n = ancha(key) ? 2 : 1; while (n > 0) { const c = at(loc, key, side).filter(p => p.t !== 'A'); if (!c.length) break; let q = c[0]; if (c.length > 1) { const id = elegir(c.map(p => p.id), 'retreatReduce'); q = c.find(p => p.id === id); } red += reducir(q, 1); n--; } }   // R2
  { let rn = info.wideMulti ? 2 : 1; while (rn > 0) { const c = at(loc, null, side).filter(p => p.t === 'I'); if (!c.length) break; let q = c[0]; if (c.length > 1) { const id = elegir(c.map(p => p.id), 'retreatReduce'); q = c.find(p => p.id === id); } red += reducir(q, 1); rn--; } }   // R3
  if (red) perder(side, red);
  if (s.over) return s;
  const bloq = new Set(); { const vivoH = (sd, h) => P.some(p => !p.dead && p.side === sd && p.hold === h); if (side === 'A') { for (const z of ['SALE', 'TORT', 'NOVI']) if (vivoH('F', z)) bloq.add(HOLDLOC[z]); } else if (vivoH('A', 'AU')) bloq.add(HOLDLOC.AU); }
  const libre = M => cap(M) - at(M, undefined, side).length;
  const destinos = () => { const L = []; for (const a of ADJ[loc]) { const M = a.to; if (M === info.fromLoc || occ(M, opp) || bloq.has(M) || libre(M) < 1) continue; L.push({ M, d: dir(a.key, M) }); }
    const prohib = side === 'F' ? -1 : 1; const pref = L.filter(x => x.d !== prohib); return pref.length ? pref : L; };            // R5
  const rest = at(loc, undefined, side); const queue = rest.slice(); let elim = 0; const movidos = [];
  while (queue.length) {
    let p = queue[0];
    if (queue.length > 1) { const slots = [...new Set(destinos().map(x => x.M))]; let free = 0; for (const M of slots) free += libre(M);
      if (free < queue.length && free > 0) { const id = elegir(queue.map(q => q.id), 'retreatWho'); p = queue.find(q => q.id === id); } }          // R6
    queue.splice(queue.indexOf(p), 1);
    const L = destinos(); const uniq = []; for (const x of L) if (!uniq.some(u => u.M === x.M)) uniq.push(x);
    if (!uniq.length) { elim += reducir(p, p.s); continue; }
    let d = uniq[0]; if (uniq.length > 1) { const id = elegir(uniq.map(u => u.M), 'retreatDest'); d = uniq.find(u => u.M === id); }
    p.loc = d.M; p.pos = null; p.bomb = null; p.rev = false; s.lastEnter[d.M] = side; p.mv++; movidos.push(p);
  }
  if (elim) perder(side, elim);
  if (side === 'F') for (const L of new Set(rest.map(p => p.loc).filter(x => x != null))) { const f = at(L, undefined, 'F'); if (f.length && f.some(p => p.org) && f.some(p => !p.org)) for (const p of f) p.org = false; }   // R8
  if (side === 'A') { const n = rest.filter(p => !p.dead && p.loc !== loc).length; if (n) comprometer('A', loc, n); }                                                 // R7
  for (const p of P) if (p.side === side) p.rev = false;
  return s;
}
const vista = s => ({ over: s.over ? s.over.winner : null, unc: s.unc, com: s.com, xfer: s.xfer, lastEnter: s.lastEnter, piezas: s.pieces.map(p => [p.id, p.loc, p.pos, p.s, !!p.dead, !!p.rev, !!p.org, p.mv, p.bomb]) });
/* ---- escenario ---- */
function escenario() {
  const g = Game.create(D, { seed: ri(1, 1e6) }, {}); const s = g.s; const side = rnd() < 0.5 ? 'A' : 'F', opp = OP(side);
  s.round = ri(0, 15); s.side = rnd() < 0.5 ? 'A' : 'F'; s.turnNo = ri(1, 30); g.s.T = { side: s.side, cmds: 3, acted: {}, cross: {}, man: {}, noAcross: {}, noRoad: {}, org: {}, pontoon: false, roadAtk: {}, snapshots: 0, did: [] };
  const loc = pick(D.locales).id; const vec = ADJ[loc]; const from = pick(vec).to;
  const mios = s.pieces.filter(p => p.side === side), suyos = s.pieces.filter(p => p.side === opp);
  for (const p of s.pieces) { if (p.hold && rnd() < 0.7) { /* se queda en la zona de refuerzo: bloquea */ if (rnd() < 0.3) p.dead = true; continue; } p.hold = null; p.loc = null; p.pos = null; p.dead = rnd() < 0.2; }
  const libres = s.pieces.filter(p => !p.hold && !p.dead);
  const m = libres.filter(p => p.side === side), e = libres.filter(p => p.side === opp);
  const n = Math.min(m.length, cap(loc), rnd() < 0.2 ? ri(8, 14) : ri(1, 7)); const grupo = []; for (let i = 0; i < n; i++) { const p = m.pop(); p.loc = loc; p.pos = rnd() < 0.5 ? null : pick(vec).key; p.t = rnd() < 0.2 ? 'A' : pick(['I', 'I', 'C']); p.s = ri(1, p.t === 'A' ? 2 : 3); p.max = 3; p.rev = rnd() < 0.3; p.org = rnd() < 0.5; grupo.push(p); }
  for (const a of vec) { if (rnd() < 0.25) { const q = e.pop(); if (q) { q.loc = a.to; q.pos = null; } } else if (rnd() < 0.7) { const k = rnd() < 0.5 ? Math.max(0, cap(a.to) - ri(0, 2)) : ri(0, cap(a.to)); for (let i = 0; i < k && m.length; i++) { const p = m.pop(); p.loc = a.to; p.pos = null; p.org = rnd() < 0.5; } } }
  for (const p of m) if (rnd() < 0.3) { p.loc = pick(D.locales).id; if (p.loc === loc) p.loc = null; p.pos = null; }
  // moral
  s.unc[side] = pick([0, 2, 4, 6, 9, 12]); s.unc[opp] = ri(2, 6); s.com[side] = {}; for (let i = 0, k = ri(0, 3); i < k; i++) s.com[side][pick(D.locales).id] = ri(1, 3); s.com[opp] = {};
  if (rnd() < 0.4) { s.unc[side] = ri(0, 1); for (let i = 0, k = ri(1, 4); i < k; i++) { const L = pick(D.locales).id; if (L !== loc) s.com[side][L] = ri(1, 4); } }
  if (rnd() < 0.15) { s.unc[side] = ri(0, 2); s.com[side] = {}; }
  return { g, s, side, loc, info: { fromLoc: from, wideMulti: rnd() < 0.4, cause: 'maneuver' } };
}
(async () => {
  const N = +process.argv[2] || 3000; let ejec = 0, preguntas = 0, elimSD = 0, over = 0, aus = 0, trasl = 0, capIns = 0;
  const cont = { A: 0, F: 0, rep: 0 };
  for (let i = 0; i < N; i++) {
    const { g, s, side, loc, info } = escenario(); const s0 = clone(s); const rec = [];
    const dec = async req => { const r = rnd(); let ans; const ids = req.options.map(o => o.id);
      ans = r < 0.1 ? null : r < 0.2 ? [999] : r < 0.3 ? 0 : [pick(ids)];
      rec.push({ type: req.type, ids, ans }); return ans; };
    g.ctl = { A: { decide: dec }, F: { decide: dec } };
    await g.retreat(side, loc, info); ejec++;
    const e2 = modelo(s0, side, loc, info, rec.slice()); preguntas += rec.length;
    const vm = vista(g.s), ve = vista(e2); for (const k of Object.keys(ve)) if (JSON.stringify(ve[k]) !== JSON.stringify(vm[k])) Bd('S1 estado final: ' + k, { caso: i, side, loc, info, oraculo: ve[k], motor: vm[k] });
    if (g.s.over) over++; if (side === 'A') aus++; if (rec.some(r => r.type === 'retreatWho')) capIns++; if (rec.some(r => r.type === 'moraleMove')) trasl++;
    // eliminaciones sin destino
    if (vm.piezas.some(p => p[4]) ) elimSD++;
    // invariantes del reglamento, independientes del modelo
    if (!g.s.over) for (const p of g.s.pieces) if (!p.dead && p.side === side && p.loc != null) { const antes = s0.pieces[p.id]; if (antes.loc === loc && p.loc !== loc) { if (p.loc === info.fromLoc) Bd('I1 retirada al locale de origen del ataque', { caso: i }); if (g.s.pieces.some(q => !q.dead && q.side === OP(side) && q.loc === p.loc)) Bd('I2 retirada a locale enemigo', { caso: i }); if (g.s.pieces.filter(q => !q.dead && q.side === side && q.loc === p.loc).length > cap(p.loc)) Bd('I3 capacidad excedida', { caso: i }); if (p.t === 'A') Bd('I4 artillería sobrevivió', { caso: i }); } }
  }
  console.log(JSON.stringify({ casos: N, retiradas: ejec, preguntas_comprobadas: preguntas, con_capacidad_insuficiente: capIns, con_traslado_de_moral: trasl, partidas_terminadas_por_moral: over, austriacas: aus, discrepancias: bad.length, ejemplos: bad.slice(0, 6) }, null, 1)); process.exit(bad.length ? 1 : 0);
})();
