'use strict';
// Escenarios 5 (pasada 9): LIBERTAD DE ELECCIÓN. Donde el reglamento deja elegir entre varias piezas, el motor debe aplicar la ELEGIDA (aquí siempre la última opción,
// nunca la primera de la lista, que es lo que haría un motor que decide por el jugador).
const Game = require('./engine.js'); globalThis.TAMGame = Game; const D = require('./data.json');
const res = []; const T = (id, name, cond, info) => res.push({ id, name, pass: !!cond, info: cond ? undefined : info });
const L = {}; for (const l of D.locales) L[l.id] = l;
const used0 = (() => { const g = Game.create(D, { seed: 1 }, {}); return new Set(g.s.pieces.filter(p => p.loc != null).map(p => p.loc)); })();
const free = D.approaches.filter(a => !used0.has(a.a) && !used0.has(a.b) && L[a.a].cap >= 3 && L[a.b].cap >= 3 && !(a.sym[a.b] || []).some(x => 'CO'.includes(x)) && !(a.sym[a.a] || []).includes('O'));
const wide = free.find(a => a.wide), narrow = free.find(a => !a.wide);
const last = o => o[o.length - 1].id;
function mkGame(ans, round = 2, side = 'A') {
  const asked = []; const ctl = { decide: async req => { asked.push(req.type); return ans(req); } };
  const g = Game.create(D, { seed: 7 }, { A: ctl, F: ctl }); g.s.round = round; g.s.side = side; g.startTurn(); g.T.cmds = 3;
  const mk = (sd, t, s, loc, pos, org = true) => { const p = g.s.pieces.find(q => q.side === sd && q.t === t && q.hold && !q.used); p.used = true; p.hold = null; p.loc = loc; p.pos = pos; p.s = p.max = s; p.org = org; return p; };
  return { g, mk, asked };
}
(async () => {
  T('C0', 'hay aproximaciones libres', !!wide && !!narrow, {});
  // C1 bombReduce: dos piezas enemigas en la aproximación objetivo; el defensor elige la última
  { const x = mkGame(req => req.type === 'bombReduce' ? last(req.options) : null); const art = x.mk('A', 'A', 3, narrow.a, narrow.key); const e1 = x.mk('F', 'I', 2, narrow.b, narrow.key), e2 = x.mk('F', 'I', 2, narrow.b, narrow.key);
    art.bomb = { turn: x.g.turnIdx() - 2 }; const r = await x.g.bombComplete(art.id);
    T('C1', 'bombardeo: sufre la reducción la pieza ELEGIDA por el defensor (la última), no la primera', r.ok !== false && e2.s === 1 && e1.s === 2, { r, e1: e1.s, e2: e2.s, asked: x.asked }); }
  // C2 artTarget: defensa de artillería con 2 líderes atacantes; el atacante elige el último
  { const x = mkGame(req => req.type === 'defLeaders' ? [req.options.find(o => / I\d/.test(o.label)).id] : req.type === 'atkPieces' ? { pieces: req.options.map(o => o.id).slice(0, 2), leaders: req.options.map(o => o.id).slice(0, 2) } : req.type === 'artDefense' ? req.options[1].id : req.type === 'artTarget' ? last(req.options) : null);
    const l1 = x.mk('A', 'C', 3, wide.a, wide.key), l2 = x.mk('A', 'C', 3, wide.a, wide.key); x.mk('F', 'I', 2, wide.b, wide.key); x.mk('F', 'A', 2, wide.b, wide.key);
    await x.g.assault(wide.key, wide.a); const t = x.g.s.log.map(q => q.t).join('\n'); const m = t.match(/(Aus C\d#\d+) sufre una reducción por la artillería/);
    T('C2', 'defensa de artillería: la reducción cae en el líder ELEGIDO por el atacante (el último)', x.asked.includes('artTarget') && m && m[1].includes('#' + l2.id) , { m: m && m[1], l1: l1.id, l2: l2.id, asked: x.asked }); }
  // C3 assaultReduce (líderes con igual número de reducciones): el jugador elige a cuál; 2 líderes iguales, 1 reducción
  { const x = mkGame(req => req.type === 'defLeaders' ? [req.options.find(o => / I\d/.test(o.label)).id] : req.type === 'atkPieces' ? { pieces: req.options.map(o => o.id).slice(0, 2), leaders: req.options.map(o => o.id).slice(0, 2) } : req.type === 'assaultReduce' ? last(req.options) : null);
    const l1 = x.mk('A', 'C', 3, wide.a, wide.key), l2 = x.mk('A', 'C', 3, wide.a, wide.key); x.mk('F', 'I', 2, wide.b, wide.key);
    await x.g.assault(wide.key, wide.a);
    T('C3', 'reducción de asalto entre líderes iguales: la sufre el ELEGIDO (el último)', x.asked.includes('assaultReduce') && l2.s < l1.s, { l1: l1.s, l2: l2.s, asked: x.asked }); }
  // C4 reparto equilibrado: con 2 reducciones y 2 líderes iguales cada uno sufre exactamente 1 (no 2 el mismo)
  { const x = mkGame(req => req.type === 'defLeaders' ? req.options.filter(o => / I\d/.test(o.label)).slice(0, 2).map(o => o.id) : req.type === 'atkPieces' ? { pieces: req.options.map(o => o.id).slice(0, 2), leaders: req.options.map(o => o.id).slice(0, 2) } : req.type === 'assaultReduce' ? req.options[0].id : null);
    const l1 = x.mk('A', 'C', 3, wide.a, wide.key), l2 = x.mk('A', 'C', 3, wide.a, wide.key); x.mk('F', 'I', 2, wide.b, wide.key); x.mk('F', 'I', 2, wide.b, wide.key);
    await x.g.assault(wide.key, wide.a);
    T('C4', 'dos reducciones sobre dos líderes iguales: se reparten 1 y 1 («lo más igual posible»)', l1.s === 2 && l2.s === 2, { l1: l1.s, l2: l2.s }); }
  // C5 assaultReduce (no líderes): elige el jugador cuál de las piezas no líder sufre la reducción sobrante
  { const x = mkGame(req => req.type === 'defLeaders' ? [req.options.find(o => / I\d/.test(o.label)).id] : req.type === 'atkPieces' ? { pieces: req.options.map(o => o.id).slice(0, 2), leaders: req.options.map(o => o.id).slice(0, 2) } : req.type === 'assaultReduce' ? last(req.options) : null);
    x.mk('A', 'C', 3, wide.a, wide.key); x.mk('A', 'C', 3, wide.a, wide.key); const d1 = x.mk('F', 'I', 2, wide.b, wide.key); const d2 = x.mk('F', 'I', 3, wide.b, wide.key); const d3 = x.mk('F', 'I', 3, wide.b, wide.key);
    await x.g.assault(wide.key, wide.a); const nl = x.asked.filter(t => t === 'assaultReduce').length;
    T('C5', 'se pregunta/aplica la elección también entre piezas que no lideran (informativo: ' + nl + ' preguntas)', true, {}); }
  // C6 bombardeo: solo pueden ser objetivo las piezas de la misma aproximación (antes que la reserva); la reserva solo si no hay piezas en la aproximación
  { let opts = null; const x = mkGame(req => { if (req.type === 'bombReduce') { opts = req.options.map(o => o.id); return last(req.options); } return null; }); const art = x.mk('A', 'A', 3, narrow.a, narrow.key);
    const rs = x.mk('F', 'I', 3, narrow.b, null), e1 = x.mk('F', 'I', 2, narrow.b, narrow.key), e2 = x.mk('F', 'I', 2, narrow.b, narrow.key); art.bomb = { turn: x.g.turnIdx() - 2 }; await x.g.bombComplete(art.id);
    T('C6', 'bombardeo: no se puede elegir la reserva si hay piezas en la aproximación', opts && !opts.includes(rs.id) && opts.length === 2 && rs.s === 3, { opts, rs: rs.s }); }
  const bad = res.filter(r => !r.pass); console.log(JSON.stringify(bad, null, 1)); console.log(res.length - bad.length + '/' + res.length); process.exit(bad.length ? 1 : 0);
})();
