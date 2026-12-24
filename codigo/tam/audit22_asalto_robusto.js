'use strict';
/* ORÁCULO 22b — ASALTO: robustez de las respuestas y petición de objetivo de artillería (complementa el 19/audit15).
   D1 diferencial: el mismo escenario se juega dos veces con las mismas decisiones válidas; en la segunda se añade BASURA a las respuestas (ids inexistentes, ids de piezas enemigas o ya activadas,
      ids repetidos, líderes que no están entre las piezas o que no pueden liderar, id de artillería no ofrecida, objetivo de artillería inexistente). El estado final y el registro deben ser idénticos.
   D2 petición «artTarget» solo si hay más de un líder atacante, y con exactamente esos líderes como opciones; la reducción recae en el elegido (o el primero si la respuesta no es válida).
   D3 tras el asalto ninguna artillería defensora queda revelada.
   Uso: node audit22_asalto_robusto.js [casos] [semilla] */
const Game = require('./engine.js'); globalThis.TAMGame = Game; const D = require('./data.json');
const used0 = (() => { const g = Game.create(D, { seed: 1 }, {}); return new Set(g.s.pieces.filter(p => p.loc != null).map(p => p.loc)); })();
const free = D.approaches.filter(a => !used0.has(a.a) && !used0.has(a.b));
const mkr = sd => { let s = sd >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
async function play(i, junk, S0) {
  const R = mkr(S0 * 7919 + i), ri = (a, b) => a + Math.floor(R() * (b - a + 1)), DR = mkr(S0 * 104729 + i * 31 + 7), dri = (a, b) => a + Math.floor(DR() * (b - a + 1));
  const a = free[ri(0, free.length - 1)], flip = R() < 0.5, La = flip ? a.b : a.a, key = a.key, wide = !!a.wide; const side = R() < 0.5 ? 'A' : 'F', opp = side === 'A' ? 'F' : 'A';
  const info = { art: null, tgtAsked: null, nAL: null, revAtCounter: [] }; let gRef = null, defRef = []; const log = [];
  const sub = (arr, k) => { const c = arr.slice(), out = []; while (out.length < k && c.length) out.push(c.splice(dri(0, c.length - 1), 1)[0]); return out; };
  const ctl = { decide: async req => { const t = req.type; log.push(t);
    if (t === 'defLeaders') { const ids = sub(req.options.map(o => o.id), dri(0, 2)); return junk ? ids.concat([99999, -5]) : ids; }
    if (t === 'atkPieces') { const ids = req.options.map(o => o.id); const ap = sub(ids, dri(2, 3)); const eli = req.options.filter(o => o.canLead).map(o => o.id); const al = sub(ap.filter(x => eli.includes(x)), dri(1, 2));
      if (!junk) return { pieces: ap, leaders: al };
      const non = req.options.filter(o => !o.canLead).map(o => o.id); return { pieces: [88888].concat(ap), leaders: non.filter(x => ap.includes(x)).concat([77777]).concat(al) }; }
    if (t === 'artDefense') { info.art = req.options.map(o => o.id); const pick = req.options.length > 1 && dri(0, 9) < 7 ? req.options[dri(1, req.options.length - 1)].id : -1; const off = req.options.map(o => o.id); const alien = gRef.s.pieces.find(q => !off.includes(q.id) && q.id >= 0 && !q.dead); const d1 = dri(0, 1), d2 = dri(0, 1); return [pick === -1 && junk && d1 ? (d2 ? 99999 : alien.id) : pick]; }
    if (t === 'artTarget') { info.tgtAsked = req.options.map(o => o.id); const v = req.options[dri(0, req.options.length - 1)].id, b = dri(0, 1); return b ? [junk ? 66666 : req.options[0].id] : [v]; }
    if (t === 'counter') info.revAtCounter = defRef.filter(p => p.t === 'A' && !p.dead).map(p => p.rev); if (t === 'counter') return sub(req.options.map(o => o.id), dri(0, 2)); if (t === 'oddReduce') return [req.options[dri(0, req.options.length - 1)].id];
    if (t === 'assaultReduce' || t.startsWith('retreat')) return [req.options[dri(0, req.options.length - 1)].id]; return null; } };
  const g = Game.create(D, { seed: 5 + i }, { A: ctl, F: ctl }); gRef = g; g.s.round = 2; g.s.side = side; g.startTurn(); g.T.cmds = 3; const s = g.s;
  const mk = (sd, t, st, loc, pos) => { const p = [t, 'I', 'C'].map(tt => s.pieces.find(q => q.side === sd && q.t === tt && q.hold && !q.used)).find(Boolean); p.used = true; p.hold = null; p.loc = loc; p.pos = pos; p.s = st; p.max = Math.max(st, p.max); p.org = true; return p; };
  const Ld = flip ? a.a : a.b; const atk = []; for (let k = 0; k < ri(2, 4); k++) atk.push(mk(side, ['I', 'I', 'C', 'A'][ri(0, 3)], ri(2, 3), La, key)); atk.push(mk(side, 'I', 3, La, key));
  const def = []; for (let k = 0; k < ri(1, 4); k++) def.push(mk(opp, ['I', 'I', 'C', 'A', 'A'][ri(0, 4)], ri(1, 3), Ld, key)); def.push(mk(opp, 'A', 2, Ld, key)); defRef = def; for (const p of def) if (p.t === 'A') p.rev = ri(0, 1) === 1;
  s.unc[opp] = 60; s.unc[side] = 60; if (!g.assaultOptions(atk.slice(0, 3).map(p => p.id))) return null;
  const r = await g.assault(key, La); return { r, state: JSON.stringify(g.s), logs: JSON.stringify(g.s.log || g.log || null), info, artRev: def.filter(p => p.t === 'A' && !p.dead).map(p => p.rev), seq: log.join(',') };
}
(async () => {
  const N = +process.argv[2] || 300, S0 = +process.argv[3] || 5; const bad = []; const B = (t, x) => bad.push(Object.assign({ tipo: t }, x)); let n = 0, tgt = 0, art = 0;
  for (let i = 0; i < N; i++) {
    let c, j; try { c = await play(i, false, S0); j = await play(i, true, S0); } catch (e) { B('excepción', { caso: i, e: String(e.stack).slice(0, 300) }); continue; }
    if (!c) continue; n++; if (!c.r.ok || !j || !j.r.ok) { B('rechazo', { caso: i, c: c.r, j: j && j.r }); continue; }
    if (c.state !== j.state) B('D1 basura altera el estado', { caso: i, seqC: c.seq, seqJ: j.seq });
    if (c.seq !== j.seq) B('D1 basura altera las peticiones', { caso: i });
    if (c.info.tgtAsked) { tgt++; if (c.info.tgtAsked.length < 2) B('D2 artTarget con <2 líderes', { caso: i, o: c.info.tgtAsked }); }
    if (c.info.art) art++; if (c.info.revAtCounter.some(x => x)) B('D3 artillería defensora revelada al contraatacar', { caso: i }); if (c.artRev.some(x => x)) B('D3 artillería defensora sigue revelada', { caso: i, rev: c.artRev });
  }
  console.log(JSON.stringify({ casos: n, con_artTarget: tgt, con_artDefense: art, discrepancias: bad.length, ejemplos: bad.slice(0, 4) }, null, 1)); process.exit(bad.length || tgt < 5 ? 1 : 0);
})();
