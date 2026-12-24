'use strict';
/* ORÁCULO 6c — PROPIEDAD METAMÓRFICA: el reglamento (§6) dice que las piezas de una acción en grupo participan "a la vez": el ORDEN en que se
   listan no puede cambiar el resultado. En estados alcanzados por partidas IA vs IA se aplica cada acción de grupo (marcha fuera de carretera, ataque de maniobra)
   con los ids en orden original e invertido sobre dos clones con el mismo generador y mismas respuestas, y deben dar el mismo estado y resultado.
   Uso: node audit6_meta.js [partidas] [semilla0] */
const Game = require('./engine.js'); globalThis.TAMGame = Game; globalThis.window = globalThis;
const AIm = require('./ai.js'); const { D, RandCtl, mulberry } = require('./audit3.js');
let n = 0, bad = []; const kinds = {};
async function tryAct(g, a, seed) {
  const ra = [], rb = [];
  // controlador determinista e insensible al orden de las opciones: elige la de menor id/clave (no un índice aleatorio)
  const pick = async req => { const o = req.options || []; if (!o.length) return null; const key = x => (x && typeof x === 'object') ? (x.id != null ? x.id : JSON.stringify(x)) : x; return o.slice().sort((p, q) => (key(p) > key(q)) - (key(p) < key(q)))[0].id != null ? o.slice().sort((p, q) => (key(p) > key(q)) - (key(p) < key(q)))[0].id : null; };
  const mk = rec => ({ A: { decide: pick }, F: { decide: pick } });
  const g1 = g.clone(mk(ra)), g2 = g.clone(mk(rb)); g1.quiet = g2.quiet = true;
  const a2 = Object.assign({}, a, { ids: a.ids.slice().reverse() });
  const r1 = await AIm.apply(g1, Object.assign({}, a)), r2 = await AIm.apply(g2, a2);
  const strip = s => { const c = JSON.parse(JSON.stringify(s)); c.log = c.log.map(x => x.t.replace(/#\d+/g, '#').replace(/ [ICA]\d/g, ' ')).sort(); c.pieces.sort((p, q) => p.id - q.id); return JSON.stringify(c); };
  n++; kinds[a.k] = (kinds[a.k] || 0) + 1;
  const o1 = JSON.stringify({ ok: r1 && r1.ok }), o2 = JSON.stringify({ ok: r2 && r2.ok });
  if (o1 !== o2) bad.push({ seed, k: a.k, motivo: 'resultado ' + o1 + ' vs ' + o2 });
  else if (r1 && r1.ok !== false) { const s1 = JSON.parse(JSON.stringify(g1.s)), s2 = JSON.parse(JSON.stringify(g2.s)); delete s1.rngState; delete s2.rngState; if (strip(s1) !== strip(s2)) { const x1 = JSON.parse(strip(s1)), x2 = JSON.parse(strip(s2)); const dif = []; const walk = (p, u, v) => { if (JSON.stringify(u) === JSON.stringify(v)) return; if (u && v && typeof u === 'object' && typeof v === 'object') { for (const k of new Set([...Object.keys(u), ...Object.keys(v)])) walk(p + '.' + k, u[k], v[k]); } else dif.push(p + ': ' + JSON.stringify(u) + ' vs ' + JSON.stringify(v)); }; walk('s', x1, x2); bad.push({ seed, k: a.k, motivo: 'estado distinto tras reordenar ids ' + JSON.stringify(a.ids), dif: dif.slice(0, 6) }); } }
}
(async () => {
  const N = +process.argv[2] || 6, s0 = +process.argv[3] || 1;
  for (let i = 0; i < N; i++) {
    const params = AIm.priorParams(); const A = new AIm.AI('A', params, { level: 'easy' }), F = new AIm.AI('F', params, { level: 'easy' });
    const g = Game.create(D, { seed: s0 + i }, { A, F }); let t = 0;
    while (!g.s.over && t++ < 30) {
      const c = AIm.enumerate(g).filter(a => (a.k === 'off' || a.k === 'man') && a.ids && a.ids.length >= 2).slice(0, 8);
      for (const a of c) await tryAct(g, a, 1000 + i * 77 + t);
      const ai = g.s.side === 'A' ? A : F; await ai.playTurn(g); if (g.s.over) break; await g.endTurn();
    }
  }
  console.log(JSON.stringify({ partidas: N, acciones_comparadas: n, por_tipo: kinds, DISCREPANCIAS: bad.length, muestra: bad.slice(0, 6) }, null, 1)); process.exit(bad.length ? 1 : 0);
})();
