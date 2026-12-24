'use strict';
/* ORÁCULO 21 — «caballería sigue la carretera hasta una aproximación» (roadContOptions / roadContMarch), acción suelta de caballería que no estaba cubierta por audit17.
   Modelo independiente desde datos y estado: elegible = caballería viva en reserva (loc, sin pos), no activada, francesa solo si organizada, y el bando puede bloquear (no francés en ronda 0);
   objetivo = aproximación a un locale vecino con pieza enemiga y al menos un cruce entre ambos locales; coste 0 si algún cruce es de carretera principal, si no 1 y solo se ofrece con ≥1 orden.
   Ejecución: gasta el coste, marca activada, coloca la pieza en la aproximación, la revela; clave no ofrecida => rechazo sin cambios. Uso: node audit21_continuacion_suelta.js [partidas] [semilla] */
const fs = require('fs'); const Game = require('./engine.js'); globalThis.TAMGame = Game; globalThis.window = globalThis;
const AIm = require('./ai.js'); const D = require('./data.json'); const params = JSON.parse(fs.readFileSync('shipped_params.json'));
let seed = +process.argv[3] || 101; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const adj = {}; for (const a of D.approaches) { for (const [x, y] of [[a.a, a.b], [a.b, a.a]]) (adj[x] = adj[x] || []).push({ to: y, key: a.key }); }
(async () => {
  const N = +process.argv[2] || 12; let states = 0, elig = 0, opts = 0, exec = 0, rej = 0, bad = []; const B = (t, x) => { if (bad.length < 20) bad.push(Object.assign({ tipo: t }, x)); else bad.push(0); };
  for (let gi = 0; gi < N; gi++) {
    const lv = ['hard', 'medium', 'easy'][gi % 3]; const A = new AIm.AI('A', params, { level: lv, learn: false }), F = new AIm.AI('F', params, { level: lv, learn: false });
    const g = Game.create(D, { seed: 8000 + gi }, { A, F }); let n = 0;
    while (!g.s.over && n++ < 40) {
      for (let rep = 0; rep < 3; rep++) {
        states++; const side = g.s.side, opp = side === 'A' ? 'F' : 'A'; const cm0 = g.T.cmds; g.T.cmds = rep === 0 ? cm0 : Math.floor(rnd() * 4); g.T.acted = rep === 2 ? Object.fromEntries(g.s.pieces.filter(() => rnd() < 0.3).map(p => [p.id, true])) : g.T.acted;
        const snap = JSON.stringify(g.s);
        for (const p of g.s.pieces) {
          if (p.side !== side) continue; const got = g.roadContOptions(p.id);
          const canBlock = !(side === 'F' && g.s.round === 0);
          const e = !p.dead && p.t === 'C' && p.loc != null && p.pos == null && !g.T.acted[p.id] && !(side === 'F' && !p.org);
          const exp = [];
          if (e && canBlock) for (const a of (adj[p.loc] || [])) {
            if (!g.s.pieces.some(q => !q.dead && q.side === opp && q.loc === a.to)) continue;
            const cs = D.crossings.filter(c => (c.a === p.loc && c.b === a.to) || (c.b === p.loc && c.a === a.to)); if (!cs.length) continue;
            const main = cs.some(c => c.main); if (main || g.T.cmds >= 1) exp.push({ key: a.key, main });
          }
          if (e) elig++; opts += got.length;
          const ks = x => JSON.stringify(x.map(o => [o.key, !!o.main]).sort()); if (ks(got) !== ks(exp)) B('opciones', { pieza: p.id, cmds: g.T.cmds, motor: ks(got), oraculo: ks(exp) });
          // ejecución de una opción, y rechazo de una no ofrecida
          if (got.length && rnd() < 0.5) {
            const o = got[Math.floor(rnd() * got.length)]; const c0 = g.T.cmds; const r = await g.roadContMarch(p.id, o.key); exec++;
            const cost = o.main ? 0 : 1; const q = g.P(p.id);
            if (!r.ok) B('rechaza opción ofrecida', { pieza: p.id, o, r }); else { if (g.T.cmds !== c0 - cost) B('coste', { pieza: p.id, c0, ahora: g.T.cmds, cost }); if (!g.T.acted[p.id]) B('no activada', { pieza: p.id }); if (q.pos !== o.key || q.loc !== p.loc) B('colocación', { pieza: p.id, pos: q.pos, esperado: o.key }); if (!q.rev) B('no revelada', { pieza: p.id }); }
            g.s = JSON.parse(snap);
          }
          const bogus = (D.approaches.map(a => a.key).find(k => !got.some(o => o.key === k))); if (bogus && rnd() < 0.3) {
            const before = JSON.stringify(g.s); const r = await g.roadContMarch(p.id, bogus); rej++; if (r.ok) B('acepta opción no ofrecida', { pieza: p.id, bogus }); else if (JSON.stringify(g.s) !== before) B('rechazo con cambios', { pieza: p.id }); g.s = JSON.parse(before);
          }
        }
        g.s = JSON.parse(snap); g.T.cmds = cm0;
      }
      const ai = g.s.side === 'A' ? A : F; await ai.playTurn(g); if (g.s.over) break; await g.endTurn();
    }
  }
  console.log(JSON.stringify({ estados: states, elegibles: elig, opciones: opts, ejecutadas: exec, rechazos: rej, discrepancias: bad.length, ejemplos: bad.slice(0, 5) }, null, 1)); process.exit(bad.length || opts < 50 ? 1 : 0);
})();
