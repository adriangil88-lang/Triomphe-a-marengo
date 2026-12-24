'use strict';
/* ORÁCULO 14 — MARCHA POR CARRETERA, enumerador independiente por fuerza bruta (reglamento §8).
   Reglas codificadas aquí, sin reutilizar roadPaths: hasta 3 pasos; cada paso = cruzar un cruce desde el locale actual o esperar; la carretera debe ser continua
   (clase de carretera cc igual en el locale compartido); cada cruce admite 3 piezas por turno, cada una en un paso estrictamente mayor que la anterior, y siempre en el mismo sentido
   (tampoco la misma pieza en sentidos opuestos); no se entra en locale enemigo (los ataques de caballería se excluyen de la comparación); el destino de cada paso necesita hueco libre,
   no puede estar bloqueado ni vetado (noRoad/noAcross); una francesa que entra donde hay desorganizadas termina ahí; coste 0 si todos los cruces son de carretera principal, si no 1 (solo si hay órdenes).
   Compara con roadPaths del motor sobre estados reales de partidas IA vs IA con tráfico aleatorio previo. Uso: node audit10_carreteras.js [partidas] [semilla] */
const fs = require('fs'); const Game = require('./engine.js'); globalThis.TAMGame = Game; globalThis.window = globalThis;
const AIm = require('./ai.js'); const D = require('./data.json'); const params = JSON.parse(fs.readFileSync('shipped_params.json'));
const X = D.crossings, byLoc = {}; for (const c of X) for (const l of [c.a, c.b]) (byLoc[l] = byLoc[l] || []).push(c);
let seed = +process.argv[3] || 77; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
function oracle(g, p) {
  const side = g.T.side, T = g.T, out = new Map(); const locked = g.lockedFor(side);
  if (p.loc == null || p.pos != null || p.dead || p.side !== side || T.acted[p.id] || (side === 'F' && !p.org)) return null;
  const dfn = (side === 'A' ? 'F' : 'A');
  const use = c => T.cross[c] || { n: 0, max: 0, dir: null };
  (function go(loc, k, steps, prev, allMain) {
    if (k === 3) return;
    // esperar
    go(loc, k + 1, steps.concat(['W']), prev, allMain);
    for (const c of (byLoc[loc] || [])) {
      const to = c.a === loc ? c.b : c.a, st = k + 1;
      if (prev && (c.cc[loc] == null || c.cc[loc] !== prev.cc)) continue;
      const u = use(c.id); if (u.n >= 3 || st <= u.max) continue;
      if (u.dir && u.dir !== loc + '>' + to) continue;
      if (steps.some(s => s !== 'W' && s.c === c.id && s.from !== loc)) continue;
      if (c.appKey != null && T.noAcross[c.appKey]) continue;
      const enemy = g.occ(to, dfn); if (T.noRoad[to] && !enemy) continue;
      if (enemy) continue;                      // ataques de caballería: fuera de este oráculo
      if (locked.has(to) || g.freeCount(side, to) < 1) continue;
      const ns = steps.concat([{ c: c.id, from: loc }]), nm = allMain && c.main;
      const trimmed = ns.slice(); const sig = JSON.stringify(trimmed.map(s => s === 'W' ? 'W' : s.c));
      if (!out.has(sig)) out.set(sig, { dest: to, free: nm });
      if (side === 'F' && g.at(to, undefined, 'F').some(x => !x.org)) continue;
      go(to, st, ns, { cc: c.cc[to] }, nm);
    }
  })(p.loc, 0, [], null, true);
  const res = new Map(); for (const [sig, v] of out) { if (!v.free && T.cmds < 1) continue; res.set(sig, v); }
  return res;
}
(async () => {
  const N = +process.argv[2] || 12; let states = 0, pieces = 0, paths = 0, bad = [];
  for (let gi = 0; gi < N; gi++) {
    const lv = ['hard', 'medium', 'easy'][gi % 3]; const A = new AIm.AI('A', params, { level: lv, learn: false }), F = new AIm.AI('F', params, { level: lv, learn: false });
    const g = Game.create(D, { seed: 4000 + gi }, { A, F }); let n = 0;
    while (!g.s.over && n++ < 40) {
      for (let rep = 0; rep < 3; rep++) {            // tres variantes de tráfico/órdenes por estado real
        g.T.cross = {}; if (rep) for (const c of X) if (rnd() < 0.25 * rep) g.T.cross[c.id] = { n: Math.floor(rnd() * 4), max: Math.floor(rnd() * 4), dir: rnd() < 0.5 ? null : (rnd() < 0.5 ? c.a + '>' + c.b : c.b + '>' + c.a) };
        const cm = g.T.cmds; if (rep === 2) g.T.cmds = Math.floor(rnd() * 3); states++;
        for (const p of g.s.pieces) { const o = oracle(g, p); if (o === null) { const ex = g.roadPaths(p.id).filter(r => !r.steps.some(s => s.ent)); if (ex.length) bad.push({ tipo: 'ruta para pieza que no puede marchar', pieza: p.id, n: ex.length }); continue; } pieces++;
          const e = new Map(); for (const r of g.roadPaths(p.id)) { if (r.atk || r.nAtk || r.pont || r.steps.some(s => s.ent)) continue; e.set(JSON.stringify(r.steps.map(s => s === 'W' ? 'W' : s.c)), { dest: r.dest, free: !!r.free }); }
          // el motor poda marchas no pagables; el oráculo igual. Comparar conjuntos.
          for (const [k, v] of o) { paths++; const w = e.get(k); if (!w || w.dest !== v.dest || w.free !== v.free) bad.push({ tipo: 'falta/difiere en motor', game: gi, turno: g.s.round, pieza: p.id, ruta: k, oraculo: v, motor: w || null }); }
          for (const [k, w] of e) if (!o.has(k)) bad.push({ tipo: 'sobra en motor', game: gi, turno: g.s.round, pieza: p.id, ruta: k, motor: w }); }
        g.T.cmds = cm; g.T.cross = {};
      }
      const ai = g.s.side === 'A' ? A : F; await ai.playTurn(g); if (g.s.over) break; await g.endTurn();
    }
  }
  console.log(JSON.stringify({ estados: states, piezas: pieces, rutas_comparadas: paths, discrepancias: bad.length, ejemplos: bad.slice(0, 5) }, null, 1)); process.exit(bad.length ? 1 : 0);
})();
