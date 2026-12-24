'use strict';
/* ORÁCULO 10a — JERARQUÍA DE NIVELES DE LA IA. Propiedad: difícil ≥ medio ≥ fácil en partidas reales, con parámetros entrenados (trained_params.json) y lados alternados.
   Mide tasa de victoria (empate 0,5) con intervalo de Wilson 90 % y falla si un nivel superior pierde significativamente contra uno inferior.
   Uso: node audit7_nivel.js [partidas_por_emparejamiento] [semilla0] */
const fs = require('fs'); const Game = require('./engine.js'); globalThis.TAMGame = Game; globalThis.window = globalThis;
const AIm = require('./ai.js'); const { D } = require('./audit3.js');
const PF = process.env.PARAMS || 'trained_params.json'; const params = fs.existsSync(PF) ? JSON.parse(fs.readFileSync(PF)) : AIm.priorParams();
async function game(seed, lvA, lvF) {
  const A = new AIm.AI('A', params, { level: lvA, learn: false }), F = new AIm.AI('F', params, { level: lvF, learn: false });
  const g = Game.create(D, { seed }, { A, F }); let n = 0;
  while (!g.s.over && n++ < 40) { const ai = g.s.side === 'A' ? A : F; await ai.playTurn(g); if (g.s.over) break; await g.endTurn(); }
  return g.s.over ? g.s.over.winner : null;
}
const wilson = (w, n) => { const z = 1.645, p = w / n, d = 1 + z * z / n, c = p + z * z / (2 * n), h = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)); return [(c - h) / d, (c + h) / d]; };
(async () => {
  const N = +process.argv[2] || 30, s0 = +process.argv[3] || 5000, out = []; let fail = 0;
  for (const [hi, lo] of [['hard', 'easy'], ['medium', 'easy'], ['hard', 'medium']]) {
    let w = 0, n = 0, nd = 0;
    for (let i = 0; i < N; i++) { const hiIsA = i % 2 === 0; const r = await game(s0 + i, hiIsA ? hi : lo, hiIsA ? lo : hi); n++; if (!r) { nd++; w += 0.5; } else if ((r === 'A') === hiIsA) w++; }
    const [lo90, hi90] = wilson(w, n); const bad = hi90 < 0.5; if (bad) fail++;
    out.push({ par: hi + ' vs ' + lo, partidas: n, victorias_nivel_alto: w, tasa: +(w / n).toFixed(3), IC90: [+lo90.toFixed(3), +hi90.toFixed(3)], sin_final: nd, veredicto: bad ? 'FALLO (el alto pierde significativamente)' : lo90 > 0.5 ? 'OK (significativamente mejor)' : 'OK (no significativo)' });
  }
  console.log(JSON.stringify(out, null, 1)); process.exit(fail ? 1 : 0);
})();
