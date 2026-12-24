'use strict';
/* ORÁCULO 30 — EL ESTADO ES TODO Y SE PUEDE GUARDAR, CARGAR Y DESHACER (g.s). La interfaz guarda con JSON, carga con `new Game(D, JSON.parse(...))`, copia por código y deshace con `g.s = JSON.parse(pila.pop())`.
   Eso solo es correcto si (a) todo lo que influye en las reglas vive en g.s y (b) g.s sobrevive a JSON sin pérdidas. Se comprueba sobre partidas IA vs IA con acciones reales a mitad de turno:
   R1 reanudación: tras guardar g.s a texto, la misma acción (con el mismo generador) en una partida RECARGADA desde ese texto da exactamente el mismo estado final, el mismo resultado y el mismo registro que en la original;
   R2 deshacer: restaurar g.s desde el texto y repetir la acción da de nuevo el mismo estado (sin restos fuera de g.s);
   R3 el estado contiene solo JSON puro (sin undefined, NaN, ∞, funciones, Map/Set) y JSON.parse(JSON.stringify(s)) reproduce s exactamente;
   R4 el estado recargado también es jugable hasta el final de la partida con el mismo resultado que el original (misma semilla del generador). Uso: node audit27_estado_serializable.js [partidas] [semilla] */
const fs = require('fs'); const Game = require('./engine.js'); globalThis.TAMGame = Game; globalThis.window = globalThis; const AIm = require('./ai.js'); const D = require('./data.json'); const params = JSON.parse(fs.readFileSync('shipped_params.json'));
let S = 1; const R = { next() { let a = (S = (S + 0x6D2B79F5) >>> 0); let t = Math.imul(a ^ a >>> 15, a | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; } }; const rng = () => R.next(); const reseed = x => { S = x >>> 0; };
const bad = []; const B = (t, x) => { if (bad.length < 30) bad.push(Object.assign({ tipo: t }, x)); }; let seed = +process.argv[3] || 19; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
function pure(v, path, depth) { if (depth > 12) return; if (v === undefined) return B('R3 undefined', { path }); if (typeof v === 'number' && !Number.isFinite(v)) return B('R3 número no finito', { path, v }); if (typeof v === 'function') return B('R3 función', { path }); if (v instanceof Map || v instanceof Set) return B('R3 Map/Set', { path });
  if (v && typeof v === 'object') for (const k of Object.keys(v)) pure(v[k], path + '.' + k, depth + 1); }
(async () => {
  const N = +process.argv[2] || 10; let acts = 0, r4 = 0;
  for (let gi = 0; gi < N; gi++) {
    const lv = ['easy', 'medium', 'hard'][gi % 3]; const mk = sd => new AIm.AI(sd, params, { level: lv, learn: false, rng }); const A = mk('A'), F = mk('F'); reseed(gi * 977 + 5); const g = Game.create(D, { seed: 12000 + gi }, { A, F }); let n = 0;
    while (!g.s.over && n++ < 36) {
      const ai = g.s.side === 'A' ? A : F; const k = Math.floor(rnd() * 4);
      for (let i = 0; i < k && !g.s.over; i++) { const opts = AIm.enumerate(g); if (!opts.length) break; const a = opts[Math.floor(rnd() * opts.length)]; const snap = JSON.stringify(g.s); const base = (gi * 131 + n * 17 + i) >>> 0;
        if (rnd() < 0.5) pure(g.s, 's', 0); if (JSON.stringify(JSON.parse(snap)) !== snap) B('R3 el JSON no se reproduce', { gi, n });
        reseed(base); const r1 = await AIm.apply(g, a); const f1 = JSON.stringify(g.s); acts++;
        const g2 = new Game(D, JSON.parse(snap), { A, F }); reseed(base); const r2 = await AIm.apply(g2, a); const f2 = JSON.stringify(g2.s);
        if (f1 !== f2 || JSON.stringify(r1) !== JSON.stringify(r2)) B('R1 la partida recargada diverge', { gi, n, a: a.k, ok1: r1 && r1.ok, ok2: r2 && r2.ok });
        g2.s = JSON.parse(snap); reseed(base); const r3 = await AIm.apply(g2, a); if (JSON.stringify(g2.s) !== f1 || JSON.stringify(r3) !== JSON.stringify(r1)) B('R2 deshacer + repetir diverge', { gi, n, a: a.k });
        if (g.s.over) break; }
      if (g.s.over) break; reseed(gi * 31 + n); await ai.playTurn(g); if (g.s.over) break; await g.endTurn();
      if (rnd() < 0.2) { const snap = JSON.stringify(g.s); const g2 = new Game(D, JSON.parse(snap), { A, F }); const lim = n + 6 + Math.floor(rnd() * 4); const run = async gg => { let m = n; while (!gg.s.over && m++ < lim) { const x = gg.s.side === 'A' ? A : F; reseed(777 + m); await x.playTurn(gg); if (gg.s.over) break; await gg.endTurn(); } return JSON.stringify(gg.s); };
        const fa = await run(g), fb = await run(g2); r4++; if (fa !== fb) B('R4 partida recargada distinta al jugar varios turnos', { gi, n }); n = lim; }
    }
  }
  console.log(JSON.stringify({ partidas: N, acciones_repetidas: acts, recargas_hasta_varios_turnos: r4, discrepancias: bad.length, ejemplos: bad.slice(0, 4) }, null, 1)); process.exit(bad.length ? 1 : 0);
})();
