'use strict';
/* ORÁCULO 6a — FUGA DE INFORMACIÓN OCULTA. Propiedad: la IA de un bando nunca lee las caras ocultas (tipo/fuerza) de las piezas del rival
   (reglamento §2: «los jugadores ocultan las caras de sus piezas»). Método independiente de los demás oráculos: instrumentación.
   Antes de cada turno, las propiedades t/s/max de cada pieza oculta (de ambos bandos; lector legítimo = la IA del propio bando) se sustituyen por accesores que registran la lectura
   cuando el LECTOR DIRECTO (primer marco de la pila) es código de ai.js y NO pasa por clone() (que es la vía legítima hacia determinize). Todo acceso es una FUGA.
   Uso: node audit6_leak.js [partidas] [semilla0] */
const Game = require('./engine.js'); globalThis.TAMGame = Game; globalThis.window = globalThis;
const AIm = require('./ai.js'); const A3 = require('./audit3.js'); const { D } = A3;
const leaks = {}; let reads = 0, legit = 0, instrumented = 0;
function hideFaces(g, viewer) {
  const undo = [];
  for (const p of g.s.pieces) {
    if (p.dead || p.rev) continue;
    if (p.side === 'A' && p.t === 'A' && p.loc == null && g.s.round < 1) continue;           // artillería austríaca visible hasta las 7:00
    for (const k of ['t', 's', 'max']) {
      let v = p[k]; instrumented++;
      Object.defineProperty(p, k, { configurable: true, enumerable: true,
        get() { reads++; const st = new Error().stack.split('\n').slice(2);
          const ai = /ai\.js/.test(st[0] || '') ? [st[0]] : [], cl = st.some(l => /clone|JSON\.stringify|\.toJSON/.test(l) && !/ai\.js/.test(l)) || st.some(l => /Game\.clone|clone \(/.test(l));
          if (this.rev || AIm.__viewer() === this.side) { legit++; return v; }
          if (ai.length && !cl) { if (process.env.DBG && !globalThis.__d) { globalThis.__d = 1; console.log(new Error().stack, 'VIEWER?'); } const key = k + ' @ ' + ai[0].trim().replace(/\(.*[\\/]/, '(').slice(0, 90); leaks[key] = (leaks[key] || 0) + 1; } else legit++;
          return v; },
        set(x) { v = x; } });
      undo.push([p, k, v]);
    }
  }
  return () => { for (const [p, k] of undo) { const v = p[k]; Object.defineProperty(p, k, { value: v, writable: true, configurable: true, enumerable: true }); } };
}
async function game(seed, la, lf) {
  const params = AIm.priorParams(); const A = new AIm.AI('A', params, { level: la }), F = new AIm.AI('F', params, { level: lf });
  const g = Game.create(D, { seed }, { A, F }); let n = 0;
  while (!g.s.over && n++ < 40) {
    const ai = g.s.side === 'A' ? A : F, viewer = g.s.side;
    const undo = hideFaces(g, viewer);
    try { await ai.playTurn(g); } finally { undo(); }
    if (g.s.over) break; await g.endTurn();
  }
}
(async () => {
  const N = +process.argv[2] || 6, s0 = +process.argv[3] || 1, lv = ['easy', 'medium', 'hard'];
  for (let i = 0; i < N; i++) await game(s0 + i, lv[i % 3], lv[(i + 1) % 3]);
  const nl = Object.values(leaks).reduce((a, b) => a + b, 0);
  console.log(JSON.stringify({ partidas: N, piezas_rivales_instrumentadas: instrumented, lecturas_totales: reads, lecturas_legitimas: legit, FUGAS: nl, detalle: leaks }, null, 1));
  process.exit(nl ? 1 : 0);
})();
