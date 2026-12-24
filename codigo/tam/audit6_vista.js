'use strict';
/* ORÁCULO 6b — FUGA HACIA EL JUGADOR HUMANO. Con hideFor = bando de la IA (como en la UI), ningún texto de registro ni evento que reciba la interfaz
   puede contener la cara (tipo+fuerza) de una pieza del bando oculto que no esté revelada (rev) en ese instante (reglamento §2).
   Uso: node audit6_vista.js [partidas] [semilla0] */
const Game = require('./engine.js'); globalThis.TAMGame = Game; globalThis.window = globalThis;
const AIm = require('./ai.js'); const { D } = require('./audit3.js');
let checked = 0, evTypes = {}; const bad = [];
async function game(seed, lv) {
  const params = AIm.priorParams(); const A = new AIm.AI('A', params, { level: lv }), F = new AIm.AI('F', params, { level: lv });
  const H = seed % 2 ? 'F' : 'A', hide = H === 'F' ? 'A' : 'F';      // H = «humano» (otra IA que juega a ver), hide = bando de la IA rival
  const g = Game.create(D, { seed }, { A, F }); g.hideFor = hide; let n = 0;
  g.onEvent = e => {
    evTypes[e.type] = (evTypes[e.type] || 0) + 1; checked++;
    const txt = JSON.stringify(e);
    for (const m of txt.matchAll(/(?:Aus|Fra) ([ICA])(\d)#(\d+)/g)) { const p = g.s.pieces.find(q => q.id === +m[3]); if (p && p.side === hide && !p.rev) bad.push({ seed, tipo: e.type, texto: m[0] }); }
    if (e.type !== 'log') for (const m of txt.matchAll(/"(?:id|pid)":(\d+)[^{}]*?"(?:t|s)":/g)) { const p = g.s.pieces.find(q => q.id === +m[1]); if (p && p.side === hide && !p.rev) bad.push({ seed, tipo: e.type, texto: m[0].slice(0, 80) }); }
  };
  // peticiones de decisión que recibe el «humano»: tampoco pueden llevar caras ocultas del rival
  const hum = g.ctl[H], hd = hum.decide.bind(hum); let asks = 0;
  hum.decide = (req, gg) => { asks++; checked++; const txt = JSON.stringify(req);
    for (const m of txt.matchAll(/(?:Aus|Fra) ([ICA])(\d)#(\d+)/g)) { const p = g.s.pieces.find(q => q.id === +m[3]); if (p && p.side === hide && !p.rev) bad.push({ seed, tipo: 'ask:' + req.type, texto: m[0] }); }
    for (const m of txt.matchAll(/\{[^{}]*"id":(\d+)[^{}]*"(?:t|s)":[^{}]*\}/g)) { const p = g.s.pieces.find(q => q.id === +m[1]); if (p && p.side === hide && !p.rev) bad.push({ seed, tipo: 'ask:' + req.type, texto: m[0].slice(0, 80) }); }
    evTypes['ask:' + req.type] = (evTypes['ask:' + req.type] || 0) + 1; return hd(req, gg); };
  while (!g.s.over && n++ < 40) { const ai = g.s.side === 'A' ? A : F; await ai.playTurn(g); if (g.s.over) break; await g.endTurn(); }
}
(async () => {
  const N = +process.argv[2] || 10, s0 = +process.argv[3] || 1;
  for (let i = 0; i < N; i++) await game(s0 + i, ['easy', 'medium', 'hard'][i % 3]);
  console.log(JSON.stringify({ partidas: N, eventos_revisados: checked, tipos: evTypes, FUGAS: bad.length, muestra: bad.slice(0, 8) }, null, 1)); process.exit(bad.length ? 1 : 0);
})();
