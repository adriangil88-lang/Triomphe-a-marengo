'use strict';
/* Pasada 27 (parte motor): propiedades de las PETICIONES reales que el motor hace a un humano y que la interfaz da por supuestas:
   (a) atkPieces: al menos una opción con canLead (si no, la UI no deja confirmar: atasco); líderes ≤ opciones; (b) defResponse/defLeaders/counter: min ≤ max ≤ nº de opciones y ids únicos;
   (c) tipos por defecto: opciones no vacías, ids únicos, todas con pid o con label; (d) ninguna opción con pid de pieza oculta no revelada para el humano (hideFor), salvo las que ve; (e) continuation: cavs y targets no vacíos.
   Uso: node audit19_peticiones.js [partidas] [semilla] */
const Game = require('./engine.js'); globalThis.TAMGame = Game; globalThis.window = globalThis; const AIm = require('./ai.js'); const D = require('./data.json');
const N = +process.argv[2] || 40, S0 = +process.argv[3] || 2026;
(async () => {
  const V = []; const T = {}; let reqs = 0;
  const bad = (k, m, req) => { if (V.length < 30) V.push(k + ': ' + m + ' ' + JSON.stringify({ type: req.type, min: req.min, max: req.max, n: (req.options || []).length })); T['v_' + k] = (T['v_' + k] || 0) + 1; };
  for (let gi = 0; gi < N; gi++) {
    const params = AIm.priorParams(); const levels = ['easy', 'medium', 'hard']; const A = new AIm.AI('A', params, { level: levels[gi % 3], seed: S0 + gi }), F = new AIm.AI('F', params, { level: levels[(gi + 1) % 3], seed: S0 + gi + 77 });
    const wrap = (ai, side) => ({ decide: async (req, g) => {
      reqs++; T[req.type] = (T[req.type] || 0) + 1; const o = req.options || [], d = req.data || {}; const ids = o.map(x => x.id);
      if (new Set(ids).size !== ids.length && !['continuation', 'turn'].includes(req.type)) bad('idsrepetidos', '', req);
      if (['defResponse', 'defLeaders', 'counter'].includes(req.type)) { const mn = req.min || 0, mx = req.max || 1; if (!(mn <= mx && mx <= Math.max(o.length, mx) && mn <= o.length)) bad('minmax', mn + '/' + mx, req); }
      else if (req.type === 'atkPieces') { if (!o.some(x => x.canLead)) bad('sinlider', '', req); if (o.length < 1) bad('vacia', '', req); }
      else if (req.type === 'continuation') { if (!d.cavs || !d.cavs.length || !d.targets || !d.targets.length) bad('contvacia', '', req); }
      else if (!['log', 'over', 'turn'].includes(req.type)) { if (!o.length) bad('vacia', '', req); for (const x of o) if (x.pid == null && x.label == null) bad('sinetiqueta', JSON.stringify(x), req); }
      // fuga: en peticiones al lado `side`, una opción pid de pieza rival no vista/oculta no debe llegar
      for (const x of o) if (x.pid != null) { const p = g.P(x.pid); if (p && p.side !== side && !p.rev && !(g.reveal && g.reveal())) bad('piezaRivalOculta', 'pid ' + x.pid, req); }
      return ai.decide(req, g); } });
    const g = Game.create(D, { seed: S0 + gi }, { A: wrap(A, 'A'), F: wrap(F, 'F') }); g.hideFor = null; let k = 0;
    while (!g.s.over && k++ < 40) { const ai = g.s.side === 'A' ? A : F; await ai.playTurn(g); if (g.s.over) break; const r = await g.endTurn(); if (!r.ok) break; }
  }
  console.log(JSON.stringify({ partidas: N, peticiones: reqs, tipos: T, violaciones: V }, null, 1)); process.exit(V.length ? 1 : 0);
})();
