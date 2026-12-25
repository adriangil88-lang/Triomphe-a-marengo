'use strict';
/* Robustez: política evaluada vs rivales ACTIVOS NO vistos en el entrenamiento (variantes con otros pesos y otros ruidos), alternando bando.
 * node eval_liga_robustez.js <params.json|shipped> [partidas_por_rival=40] [nivel=medium] */
const Game = require('./engine.js'); globalThis.TAMGame = Game; globalThis.window = globalThis; require('./pre.js'); const AIm = require('./ai.js'); const D = require('./data.json'); const fs = require('fs');
const arg = process.argv[2] || 'shipped', NG = +process.argv[3] || 40, LV = process.argv[4] || 'medium';
const clone = p => JSON.parse(JSON.stringify(p)); const FE = AIm.FEATS; const ship = AIm.loadParams(globalThis.TAMPRE);
const P = arg === 'shipped' ? ship : AIm.loadParams(JSON.parse(fs.readFileSync(arg)));
let rs = 4242; const rnd = () => { rs = (rs * 1664525 + 1013904223) >>> 0; return rs / 4294967296; };
const variant = (b, m) => { const p = clone(b); for (const s of ['A', 'F']) for (const k in m) p.theta[s].act[FE.indexOf(k)] *= m[k]; return p; };
const noisy = (b, sig) => { const p = clone(b); for (const s of ['A', 'F']) p.theta[s].act = p.theta[s].act.map(w => w + (rnd() + rnd() + rnd() - 1.5) * (sig * Math.abs(w) + 2)); return p; };
const RIV = { materialista: variant(ship, { str: 3, morale: 2, adv: 0.3 }), sin_prisa: variant(ship, { urg: 0.1, east: 0.5 }), artillera: variant(ship, { art: 4, bomb: 4 }), ruido_fuerte: noisy(ship, 1.2), ruido_suave: noisy(ship, 0.3) };
const wilson = (w, n) => { const z = 1.96, p = w / n, d = 1 + z * z / n, c = p + z * z / (2 * n), m = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)); return [+((c - m) / d).toFixed(3), +((c + m) / d).toFixed(3)]; };
(async () => { const out = { params: arg, nivel: LV, rivales: {} }; let W = 0, N = 0;
  for (const k in RIV) { let w = 0; for (let i = 0; i < NG; i++) { const aA = i % 2 === 0; const A = new AIm.AI('A', aA ? P : RIV[k], { level: LV }), F = new AIm.AI('F', aA ? RIV[k] : P, { level: LV }); const g = Game.create(D, { seed: 900000 + i }, { A, F }); let n = 0;
      while (!g.s.over && n++ < 40) { const ai = g.s.side === 'A' ? A : F; await ai.playTurn(g); if (g.s.over) break; const r = await g.endTurn(); if (!r.ok) break; }
      const o = g.s.over || { winner: g.morale('A') >= g.morale('F') ? 'A' : 'F' }; if ((o.winner === 'A') === aA) w++; }
    out.rivales[k] = { victorias: w, partidas: NG, wilson95: wilson(w, NG) }; W += w; N += NG; }
  out.total = { victorias: W, partidas: N, wilson95: wilson(W, N) }; console.log(JSON.stringify(out)); })();
