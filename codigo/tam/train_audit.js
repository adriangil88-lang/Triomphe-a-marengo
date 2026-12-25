'use strict';
// Autoaprendizaje (REINFORCE) con el árbitro de reglas activo en TODAS las partidas.
const Game = require('./engine.js'); globalThis.TAMGame = Game; const AIm = require('./ai.js'); globalThis.window = globalThis; require('./pre.js');
const Au = require('./audit2.js'); const D = require('./data.json'); const fs = require('fs');
const N = +process.argv[2] || 100, E = +process.argv[3] || 40, seed0 = +process.argv[4] || 50000;
(async () => {
  const base = AIm.loadParams(globalThis.TAMPRE);           // parámetros preentrenados de partida
  const params = JSON.parse(JSON.stringify(base)); const st = { b: { A: 0, F: 0 } };
  const curve = []; let win = { A: 0, F: 0 }, mdAcc = 0, acc = [];
  const t0 = Date.now();
  for (let i = 0; i < N; i++) {
    const lv = ['easy', 'medium', 'hard'][i % 3 === 0 ? 0 : i % 3 === 1 ? 1 : 2], lv2 = ['medium', 'hard', 'medium'][i % 3];
    const { g, A, F } = await Au.playGame(seed0 + i, lv, lv2, params, true);
    const o = g.s.over || { winner: g.morale('A') >= g.morale('F') ? 'A' : 'F' }; const md = g.morale('A') - g.morale('F');
    for (const [side, ai] of [['A', A], ['F', F]]) {
      const eastA = g.onMap('A').filter(p => g.d.loc[p.loc].east).length;
      const R = (o.winner === side ? 1 : -1) + 0.03 * (side === 'A' ? md : -md) + 0.12 * (side === 'A' ? 1 : -1) * Math.min(3, eastA) / 3;
      AIm.reinforce(params, ai.trace, R - st.b[side], 0.03); st.b[side] += 0.05 * (R - st.b[side]);
    }
    params.gen = (params.gen || 0) + 1; win[o.winner]++; acc.push(g.s.round);
    if ((i + 1) % 25 === 0) { curve.push({ games: i + 1, winA: win.A, winF: win.F, avgRounds: +(acc.reduce((a, b) => a + b, 0) / acc.length).toFixed(1), violationsSoFar: Au.V.length }); win = { A: 0, F: 0 }; acc = []; }
  }
  // evaluación: política entrenada vs política de partida (mismo nivel 'hard'), alternando bandos, con árbitro
  const ev = { trainedWins: 0, baseWins: 0, games: 0 };
  for (let i = 0; i < E; i++) {
    const trainedA = i % 2 === 0; const pa = trainedA ? params : base, pf = trainedA ? base : params;
    Au.COV.evalGames = (Au.COV.evalGames || 0) + 1;
    const { g } = await Au.playGameP(seed0 + 9000 + i, 'hard', 'hard', pa, pf);
    const o = g.s.over || { winner: g.morale('A') >= g.morale('F') ? 'A' : 'F' };
    ev.games++; if ((o.winner === 'A') === trainedA) ev.trainedWins++; else ev.baseWins++;
  }
  fs.writeFileSync('/home/claude/tam/trained_params.json', JSON.stringify({ v: 3, gen: params.gen, theta: params.theta }));
  console.log(JSON.stringify({ seconds: (Date.now() - t0) / 1000, curve, eval: ev, coverage: Au.COV, rules: Au.REG, violations: Au.V.length, sample: Au.V.slice(0, 30) }, null, 1));
})();
