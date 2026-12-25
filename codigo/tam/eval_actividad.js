'use strict';
/* Medición sin trampas: la IA ACTIVA (política dada) frente a la PASIVA (misma política pero que nunca inicia órdenes; solo responde a lo que el juego la obliga).
 * node eval_actividad.js <params.json|shipped> [partidas_por_bando=60] [semilla] [nivel=medium]
 * Salida: JSON con victorias de la activa por bando y nivel + intervalo de Wilson 95 %. Código de salida 1 si la activa PIERDE (victorias < derrotas) en algún bando. */
const Game = require('./engine.js'); globalThis.TAMGame = Game; globalThis.window = globalThis; require('./pre.js'); const AIm = require('./ai.js');
const D = require('./data.json'); const fs = require('fs');
const arg = process.argv[2] || 'shipped', NG = +process.argv[3] || 60, SEED = +process.argv[4] || 700000, LV = process.argv[5] || 'medium';
const P = arg === 'shipped' ? AIm.loadParams(globalThis.TAMPRE) : AIm.loadParams(JSON.parse(fs.readFileSync(arg)));
const wilson = (w, n) => { if (!n) return [0, 1]; const z = 1.96, p = w / n, d = 1 + z * z / n, c = p + z * z / (2 * n), m = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)); return [+((c - m) / d).toFixed(3), +((c + m) / d).toFixed(3)]; };
async function game(pA, pF, mkA, mkF, seed, lvA, lvF) {
  const A = new AIm.AI('A', pA, Object.assign({ level: lvA }, mkA)), F = new AIm.AI('F', pF, Object.assign({ level: lvF }, mkF));
  const g = Game.create(D, { seed }, { A, F }); let n = 0;
  while (!g.s.over && n++ < 40) { const ai = g.s.side === 'A' ? A : F; await ai.playTurn(g); if (g.s.over) break; const r = await g.endTurn(); if (!r.ok) break; }
  const o = g.s.over || { winner: g.morale('A') >= g.morale('F') ? 'A' : 'F' }; return { w: o.winner, md: g.morale('A') - g.morale('F'), rounds: g.s.round };
}
(async () => {
  const out = { params: arg, nivel: LV, partidasPorBando: NG, activaVsPasiva: {}, activaVsReferencia: {} };
  let perdio = false;
  for (const side of ['A', 'F']) {   // la activa juega con Austria (A) o con Francia (F); la pasiva, el otro bando
    let w = 0, l = 0, md = 0, rounds = 0;
    for (let i = 0; i < NG; i++) {
      const r = side === 'A' ? await game(P, P, {}, { pasiva: true }, SEED + i, LV, LV) : await game(P, P, { pasiva: true }, {}, SEED + i, LV, LV);
      if (r.w === side) w++; else l++; md += side === 'A' ? r.md : -r.md; rounds += r.rounds;
    }
    out.activaVsPasiva[side === 'A' ? 'activa_Austria_vs_Francia_pasiva' : 'activa_Francia_vs_Austria_pasiva'] = { victorias: w, derrotas: l, wilson95: wilson(w, NG), margenMoralMedio: +(md / NG).toFixed(2), rondasMedias: +(rounds / NG).toFixed(1) };
    if (w < l) perdio = true;
  }
  // referencia: la política evaluada contra la política enviada hasta ahora, alternando bando (ambas activas)
  const ref = AIm.loadParams(globalThis.TAMPRE); let w = 0, n = 0;
  for (let i = 0; i < NG; i++) { const aA = i % 2 === 0; const r = await game(aA ? P : ref, aA ? ref : P, {}, {}, SEED + 5000 + i, LV, LV); n++; if ((r.w === 'A') === aA) w++; }
  out.activaVsReferencia = { victorias: w, partidas: n, wilson95: wilson(w, n), nota: 'política evaluada vs política enviada antes de la liga (50 % = igual)' };
  out.veredicto = perdio ? 'LA ACTIVA PIERDE contra la pasiva en algún bando' : 'la activa no pierde contra la pasiva';
  console.log(JSON.stringify(out, null, 1)); process.exit(perdio ? 1 : 0);
})();
