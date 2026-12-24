'use strict';
// Escenarios 7 (pasada 10): CONTINUACIÓN de caballería (§ «Cavalry Continuation»): no gasta orden salvo al repartir piezas entre varios destinos
// (cada destino adicional = 1 orden); solo caballería en reserva; el locale opuesto debe estar ocupado por el enemigo.
const Game = require('./engine.js'); globalThis.TAMGame = Game; const D = require('./data.json');
const res = []; const T = (id, name, cond, info) => res.push({ id, name, pass: !!cond, info: cond ? undefined : info });
const L = {}; for (const l of D.locales) L[l.id] = l;
const used0 = (() => { const g = Game.create(D, { seed: 1 }, {}); return new Set(g.s.pieces.filter(p => p.loc != null).map(p => p.loc)); })();
// locale a con ≥2 aproximaciones libres hacia locales distintos
const byLoc = {}; for (const a of D.approaches) { if (used0.has(a.a) || used0.has(a.b) || L[a.a].cap < 3 || L[a.b].cap < 3) continue; (byLoc[a.a] = byLoc[a.a] || []).push(a); }
const two = Object.values(byLoc).find(v => new Set(v.map(a => a.b)).size >= 2 && v.length >= 2); const A1 = two && two[0], A2 = two && two.find(a => a.b !== A1.b);
function mkGame(plan, cmds, round = 2, side = 'A') {
  const asked = []; const ctl = { decide: async req => { asked.push(req.type); return req.type === 'continuation' ? plan(req) : null; } };
  const g = Game.create(D, { seed: 7 }, { A: ctl, F: ctl }); g.s.round = round; g.s.side = side; g.startTurn(); g.T.cmds = cmds;
  const mk = (sd, t, s, loc, pos, org = true) => { const p = g.s.pieces.find(q => q.side === sd && q.t === t && q.hold && !q.used); p.used = true; p.hold = null; p.loc = loc; p.pos = pos; p.s = p.max = s; p.org = org; return p; };
  return { g, mk, asked };
}
(async () => {
  T('K0', 'hay un locale con dos aproximaciones libres a locales distintos', !!A1 && !!A2, {});
  if (A1 && A2) {
    const run = async (cmds, setup, planF) => { const x = mkGame(req => planF(x, req), cmds); const s = setup(x); x.g.mixCheck && 0; const c0 = x.g.T.cmds; await x.g.continuation(s.cavs, { mode: 'any', ids: s.ids }); return { x, s, spent: c0 - x.g.T.cmds }; };
    const setup2 = x => { x.mk('F', 'I', 2, A1.b, null); x.mk('F', 'I', 2, A2.b, null); const c1 = x.mk('A', 'C', 2, A1.a, null), c2 = x.mk('A', 'C', 2, A1.a, null); return { cavs: [c1, c2], ids: [c1.id, c2.id], c1, c2 }; };
    { const o = await run(2, setup2, (x, req) => ({ [req.data.cavs[0]]: A1.key, [req.data.cavs[1]]: A1.key })); T('K1', 'dos caballerías al mismo destino, ninguna se queda: continuación gratis', o.spent === 0 && o.s.c1.pos === A1.key && o.s.c2.pos === A1.key, { spent: o.spent, p: [o.s.c1.pos, o.s.c2.pos] }); }
    { const o = await run(2, setup2, (x, req) => ({ [req.data.cavs[0]]: A1.key })); T('K2', 'una avanza y otra se queda en reserva (reparto en 2 posiciones): cuesta 1', o.spent === 1 && o.s.c1.pos === A1.key && o.s.c2.pos == null, { spent: o.spent, p: [o.s.c1.pos, o.s.c2.pos] }); }
    { const o = await run(2, setup2, (x, req) => ({ [req.data.cavs[0]]: A1.key, [req.data.cavs[1]]: A2.key })); T('K3', 'dos caballerías a dos destinos distintos: cuesta 1', o.spent === 1 && o.s.c1.pos === A1.key && o.s.c2.pos === A2.key, { spent: o.spent, p: [o.s.c1.pos, o.s.c2.pos] }); }
    { const o = await run(1, setup2, (x, req) => ({ [req.data.cavs[0]]: A1.key })); T('K4', 'con exactamente 1 orden se puede pagar el reparto (no hace falta una de sobra)', o.spent === 1 && o.s.c1.pos === A1.key, { spent: o.spent, p: [o.s.c1.pos, o.s.c2.pos] }); }
    { const o = await run(0, setup2, (x, req) => ({ [req.data.cavs[0]]: A1.key })); T('K5', 'sin órdenes no se puede repartir: nadie avanza', o.spent === 0 && o.s.c1.pos == null && o.s.c2.pos == null, { spent: o.spent, p: [o.s.c1.pos, o.s.c2.pos] }); }
    { const o = await run(0, setup2, (x, req) => ({ [req.data.cavs[0]]: A1.key, [req.data.cavs[1]]: A1.key })); T('K6', 'sin órdenes, avanzar todas juntas sigue siendo gratis', o.spent === 0 && o.s.c1.pos === A1.key && o.s.c2.pos === A1.key, { spent: o.spent }); }
    { const o = await run(2, x => { x.mk('F', 'I', 2, A1.b, null); const c = x.mk('A', 'C', 2, A1.a, null), i = x.mk('A', 'I', 2, A1.a, null); return { cavs: [c, i], ids: [c.id, i.id], c, i }; }, (x, req) => { const o = {}; for (const id of req.data.cavs) o[id] = A1.key; return o; });
      T('K7', 'la infantería nunca continúa; si se mueve la caballería y la infantería se queda en reserva, es un reparto (cuesta 1)', o.s.i.pos == null && o.s.c.pos === A1.key && o.spent === 1, { spent: o.spent, ci: o.s.i.pos, cc: o.s.c.pos }); }
    { const o = await run(2, x => { const c = x.mk('A', 'C', 2, A1.a, null); return { cavs: [c], ids: [c.id], c }; }, (x, req) => ({ [req.data.cavs[0]]: A1.key })); T('K8', 'si el locale opuesto NO está ocupado por el enemigo no hay continuación', o.s.c.pos == null && o.x.asked.length === 0, { asked: o.x.asked, pos: o.s.c.pos }); }
    { const o = await run(2, x => { x.mk('F', 'I', 2, A1.b, null); const c = x.mk('A', 'C', 2, A1.a, A1.key); return { cavs: [c], ids: [c.id], c }; }, (x, req) => ({ [req.data.cavs[0]]: A2.key })); T('K9', 'una caballería ya posicionada en una aproximación no puede continuar', o.s.c.pos === A1.key && o.x.asked.length === 0, { asked: o.x.asked, pos: o.s.c.pos }); }
  }
  const bad = res.filter(r => !r.pass); console.log(JSON.stringify(bad, null, 1)); console.log(res.length - bad.length + '/' + res.length); process.exit(bad.length ? 1 : 0);
})();
