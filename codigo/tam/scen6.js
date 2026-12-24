'use strict';
// Escenarios 6 (pasada 9): validación de acciones inválidas (el motor debe RECHAZAR lo que el reglamento prohíbe, no solo no ofrecerlo).
const Game = require('./engine.js'); globalThis.TAMGame = Game; const D = require('./data.json');
const res = []; const T = (id, name, cond, info) => res.push({ id, name, pass: !!cond, info: cond ? undefined : info });
const L = {}; for (const l of D.locales) L[l.id] = l;
const used0 = (() => { const g = Game.create(D, { seed: 1 }, {}); return new Set(g.s.pieces.filter(p => p.loc != null).map(p => p.loc)); })();
const free = D.approaches.filter(a => !used0.has(a.a) && !used0.has(a.b) && L[a.a].cap >= 3 && L[a.b].cap >= 3);
const ap = free[0];
function mkGame(round = 3, side = 'F') {
  const ctl = { decide: async () => null }; const g = Game.create(D, { seed: 7 }, { A: ctl, F: ctl }); g.s.round = round; g.s.side = side; g.startTurn(); g.T.cmds = 3;
  const mk = (sd, t, s, loc, pos, org = true) => { const p = g.s.pieces.find(q => q.side === sd && q.t === t && q.hold && !q.used); p.used = true; p.hold = null; p.loc = loc; p.pos = pos; p.s = p.max = s; p.org = org; return p; };
  return { g, mk };
}
(async () => {
  { const x = mkGame(); const f = x.mk('F', 'I', 2, ap.a, ap.key); x.mk('A', 'I', 2, ap.b, ap.key); x.g.T.noAcross[ap.key] = true; const r = await x.g.assault(ap.key, ap.a);
    T('V1', 'asalto por una aproximación con prohibición de cruzar (noAcross) → rechazado', r && r.ok === false, { r }); }
  { const x = mkGame(); x.mk('F', 'I', 2, ap.a, ap.key); x.mk('A', 'I', 2, ap.b, ap.key); x.g.T.cmds = 0; const r = await x.g.assault(ap.key, ap.a); T('V2', 'asalto sin órdenes → rechazado', r && r.ok === false, { r }); }
  { const x = mkGame(); const a = x.mk('A', 'I', 2, ap.a, null, true); const r = x.g.organize ? x.g.organize([a.id]) : (x.g.doOrganize ? x.g.doOrganize([a.id]) : { ok: 'sin-api' }); T('V3', 'organizar una pieza austriaca → rechazado', r && r.ok === false, { r }); }
  { const x = mkGame(); const f = x.mk('F', 'I', 2, ap.a, null, true); const r = x.g.organize([f.id]); T('V4', 'organizar una pieza francesa ya organizada → rechazado', r && r.ok === false, { r }); }
  { const x = mkGame(); const r = x.g.organize([]); T('V5', 'organizar sin piezas → rechazado', r && r.ok === false, { r }); }
  { const x = mkGame(); const f = x.mk('F', 'I', 2, ap.a, null, false); const r = x.g.organize([f.id]); T('V6', 'organizar una pieza francesa desorganizada → permitido (control positivo)', r && r.ok === true, { r }); }
  { const x = mkGame(); const i = x.mk('F', 'I', 2, ap.a, null, true), c = x.mk('F', 'C', 2, ap.a, null, true); c.dead = true;
    T('V7', 'continuación de caballería: infantería y caballería muerta no tienen opciones', x.g.roadContOptions(i.id).length === 0 && x.g.roadContOptions(c.id).length === 0 && x.g.roadContOptions(99999).length === 0, {}); }
  const bad = res.filter(r => !r.pass); console.log(JSON.stringify(bad, null, 1)); console.log(res.length - bad.length + '/' + res.length); process.exit(bad.length ? 1 : 0);
})();
