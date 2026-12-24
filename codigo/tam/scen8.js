'use strict';
// Escenarios 8 (pasada 10): PUENTE DE PONTONES (§ refuerzos): una pieza austriaca extra por turno; no gasta orden; debe acabar en el locale de entrada; necesita hueco libre.
const Game = require('./engine.js'); globalThis.TAMGame = Game; const D = require('./data.json');
const res = []; const T = (id, name, cond, info) => res.push({ id, name, pass: !!cond, info: cond ? undefined : info });
function mk(round) { const ctl = { decide: async () => null }; const g = Game.create(D, { seed: 3 }, { A: ctl, F: ctl }); g.s.round = round; g.s.side = 'A'; g.startTurn(); g.T.cmds = 3; return g; }
(async () => {
  const g = mk(1); const au = g.s.pieces.filter(p => p.side === 'A' && p.hold === 'AU' && !p.dead);
  T('P0', 'hay piezas austriacas en el área de entrada AU', au.length >= 2, { n: au.length });
  if (au.length >= 2) {
    const pont = pid => g.roadPaths(pid).filter(r => r.pont);
    const r0 = pont(au[0].id); T('P1', 'una pieza AU tiene ruta de pontón, gratis (coste 0) y termina en el locale de entrada', r0.length >= 1 && r0.every(r => r.cost === 0 && r.steps.length === 1), { r0: r0.map(r => ({ cost: r.cost, dest: r.dest, n: r.steps.length })) });
    if (r0.length) {
      const E = r0[0].dest; const cap = D.locales.find(l => l.id === E).cap;
      const fcnt = () => g.freeCount('A', E);
      // hueco exacto = 1 → permitido; 0 → no
      const fill = []; while (fcnt() > 1) { const q = au.slice(2).find(p => !fill.includes(p)); if (!q) break; q.hold = null; q.loc = E; q.pos = null; fill.push(q); }
      T('P2', 'con exactamente 1 hueco libre en el locale de entrada el pontón está permitido', fcnt() === 1 && pont(au[0].id).length >= 1, { free: fcnt(), cap });
      const q2 = au.slice(2).find(p => !fill.includes(p)); if (q2) { q2.hold = null; q2.loc = E; q2.pos = null; }
      T('P3', 'con 0 huecos libres el pontón NO está permitido', fcnt() === 0 && pont(au[0].id).length === 0, { free: fcnt() });
      if (q2) { q2.hold = 'AU'; q2.loc = null; }
      for (const f of fill) { f.hold = 'AU'; f.loc = null; }
      // una sola pieza por turno por el pontón
      const first = pont(au[0].id)[0]; const rr = await g.roadMarch(au[0].id, first.steps); const second = pont(au[1].id);
      T('P4', 'tras entrar una pieza por el pontón, la segunda no puede ese turno', rr && rr.ok !== false && second.length === 0 && g.T.cmds === 3, { rr, second: second.length, cmds: g.T.cmds });
    }
  }
  const bad = res.filter(r => !r.pass); console.log(JSON.stringify(bad, null, 1)); console.log(res.length - bad.length + '/' + res.length); process.exit(bad.length ? 1 : 0);
})();
