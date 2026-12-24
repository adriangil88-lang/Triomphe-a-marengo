'use strict';
/* ORÁCULO 15 — MARCHA FUERA DE CARRETERA, enumerador independiente (reglamento §7, §14, §16 y regla del 6:00).
   Para cada grupo posible (1–3 piezas propias no activadas en el mismo locale y posición) calcula por su cuenta los destinos legales y su coste y los compara con offRoadDests.
   Reglas: desde reserva → bloquear una aproximación propia si el locale opuesto está ocupado por el enemigo (no francesas en la ronda 0; coste 0 si tras mover no hay más piezas
   que las necesarias para bloquear —2 si ancha, 1 si estrecha— y 1 si hay más), o ir a la reserva de un locale adyacente (no desorganizadas; no enemigo; no bloqueado; no tras una
   aproximación vetada por asalto perdido; con hueco para todo el grupo; coste 1). Desde aproximación → reserva de su locale (coste 1, también desorganizadas) o reserva del locale opuesto (mismas
   condiciones que el salto adyacente). Solo se ofrecen destinos con coste ≤ órdenes. Uso: node audit11_marcha.js [partidas] [semilla] */
const fs = require('fs'); const Game = require('./engine.js'); globalThis.TAMGame = Game; globalThis.window = globalThis;
const AIm = require('./ai.js'); const D = require('./data.json'); const params = JSON.parse(fs.readFileSync('shipped_params.json'));
const cap = {}; for (const l of D.locales) cap[l.id] = l.cap; const AP = {}; for (const a of D.approaches) AP[a.key] = a;
let seed = +process.argv[3] || 5; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
function subsets(arr) { const out = []; const n = arr.length; for (let i = 0; i < n; i++) { out.push([arr[i]]); for (let j = i + 1; j < n; j++) { out.push([arr[i], arr[j]]); for (let k = j + 1; k < n; k++) out.push([arr[i], arr[j], arr[k]]); } } return out; }
function expected(g, ps) {
  const side = g.T.side, enemy = side === 'A' ? 'F' : 'A', s = g.s, T = g.T, locked = g.lockedFor(side), n = ps.length, res = new Map();
  const alive = s.pieces.filter(p => !p.dead && p.loc != null);
  const occE = L => alive.some(p => p.side === enemy && p.loc === L);
  const free = L => cap[L] - alive.filter(p => p.side === side && p.loc === L).length;
  const loc = ps[0].loc, pos = ps[0].pos, dis = side === 'F' && ps.some(p => !p.org);
  const add = (L, P, c) => { if (c <= T.cmds) res.set(L + '/' + P, c); };
  const jump = (M, key) => { if (dis || occE(M) || locked.has(M) || T.noAcross[key] || free(M) < n) return; add(M, null, 1); };
  if (pos == null) {
    for (const a of D.approaches) { if (a.a !== loc && a.b !== loc) continue; const M = a.a === loc ? a.b : a.a;
      if (!(side === 'F' && s.round === 0) && occE(M)) { const have = alive.filter(p => p.side === side && p.loc === loc && p.pos === a.key).length; add(loc, a.key, have + n <= (a.wide ? 2 : 1) ? 0 : 1); }
      jump(M, a.key); }
  } else { const a = AP[pos]; const M = a.a === loc ? a.b : a.a; add(loc, null, 1); jump(M, pos); }
  return res;
}
(async () => {
  const N = +process.argv[2] || 10; let groups = 0, dests = 0, bad = [];
  for (let gi = 0; gi < N; gi++) {
    const lv = ['hard', 'medium', 'easy'][gi % 3]; const A = new AIm.AI('A', params, { level: lv, learn: false }), F = new AIm.AI('F', params, { level: lv, learn: false });
    const g = Game.create(D, { seed: 6000 + gi }, { A, F }); let n = 0;
    while (!g.s.over && n++ < 40) {
      for (let rep = 0; rep < 3; rep++) {
        const sv = [g.T.cmds, g.T.noAcross, g.T.acted]; if (rep) { g.T.cmds = Math.floor(rnd() * 4); g.T.noAcross = {}; for (const a of D.approaches) if (rnd() < 0.15) g.T.noAcross[a.key] = true; g.T.acted = {}; for (const p of g.s.pieces) if (rnd() < 0.1) g.T.acted[p.id] = true; }
        const svp = g.s.pieces.map(p => [p.pos, p.org]); if (rep === 2) for (const p of g.s.pieces) if (!p.dead && p.loc != null) { if (rnd() < 0.35) { const ks = D.approaches.filter(a => a.a === p.loc || a.b === p.loc); if (ks.length) p.pos = ks[Math.floor(rnd() * ks.length)].key; } if (p.side === 'F' && rnd() < 0.3) p.org = !p.org; }
        const mine = g.s.pieces.filter(p => !p.dead && p.side === g.T.side && p.loc != null && !g.T.acted[p.id]); const byPlace = {};
        for (const p of mine) (byPlace[p.loc + '/' + p.pos] = byPlace[p.loc + '/' + p.pos] || []).push(p);
        for (const grp of Object.values(byPlace)) for (const ps of subsets(grp)) {
          groups++; const ex = expected(g, ps); const en = new Map(); for (const o of g.offRoadDests(ps.map(p => p.id))) en.set(o.loc + '/' + o.pos, o.cost);
          dests += ex.size; for (const [k, c] of ex) if (en.get(k) !== c) bad.push({ tipo: 'falta/coste', grupo: ps.map(p => p.id), k, oraculo: c, motor: en.has(k) ? en.get(k) : null, round: g.s.round });
          for (const [k, c] of en) if (!ex.has(k)) bad.push({ tipo: 'sobra en motor', grupo: ps.map(p => p.id), k, motor: c, round: g.s.round }); }
        [g.T.cmds, g.T.noAcross, g.T.acted] = sv; g.s.pieces.forEach((p, i) => { p.pos = svp[i][0]; p.org = svp[i][1]; });
      }
      const ai = g.s.side === 'A' ? A : F; await ai.playTurn(g); if (g.s.over) break; await g.endTurn();
    }
  }
  console.log(JSON.stringify({ grupos: groups, destinos_comparados: dests, discrepancias: bad.length, ejemplos: bad.slice(0, 5) }, null, 1)); process.exit(bad.length ? 1 : 0);
})();
