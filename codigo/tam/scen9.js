'use strict';
// Escenarios 9 (pasada 13): cierre de mutantes supervivientes — organizar (solo Francia, con orden), asalto ignora piezas que ya actuaron, entrada por carretera a locale lleno.
const Game = require('./engine.js'); globalThis.TAMGame = Game; const D = require('./data.json');
const res = []; const T = (id, name, cond, info) => res.push({ id, name, pass: !!cond, info: cond ? undefined : info });
const L = {}; for (const l of D.locales) L[l.id] = l;
const used0 = (() => { const g = Game.create(D, { seed: 1 }, {}); return new Set(g.s.pieces.filter(p => p.loc != null).map(p => p.loc)); })();
const narrow = D.approaches.find(a => !used0.has(a.a) && !used0.has(a.b) && L[a.a].cap >= 3 && L[a.b].cap >= 3 && !a.wide && !(a.sym[a.b] || []).some(x => 'CO'.includes(x)) && !(a.sym[a.a] || []).includes('O'));
function mkGame(ans, round, side) {
  const asked = []; const ctl = { decide: async req => { asked.push(req); return ans ? ans(req) : null; } };
  const g = Game.create(D, { seed: 7 }, { A: ctl, F: ctl }); g.s.round = round; g.s.side = side; g.startTurn(); g.T.cmds = 3;
  const mk = (sd, t, s, loc, pos, org = true) => { const p = g.s.pieces.find(q => q.side === sd && q.t === t && q.hold && !q.used); p.used = true; p.hold = null; p.loc = loc; p.pos = pos; p.s = p.max = s; p.org = org; return p; };
  return { g, mk, asked };
}
(async () => {
  // S1 organizar: solo el bando francés, y solo con ≥1 orden
  { const x = mkGame(null, 2, 'F'); const f = x.mk('F', 'I', 3, narrow.a, null, false);
    const o1 = x.g.organizeOptions(); T('S1a', 'Francia con orden y pieza desorganizada: organizar disponible', o1 && o1.some(p => p.id === f.id), { o1 });
    x.g.T.cmds = 0; T('S1b', 'sin órdenes no hay organizar', x.g.organizeOptions() === null, {});
    const y = mkGame(null, 2, 'A'); y.mk('F', 'I', 3, narrow.a, null, false); T('S1c', 'en turno austriaco no hay organizar', y.g.organizeOptions() === null, {});
    const z = mkGame(null, 2, 'F'); z.g.s.pieces.forEach(p => { if (p.side === 'F') p.org = true; }); T('S1d', 'si todas las francesas en mapa están organizadas no hay organizar', z.g.organizeOptions() === null, {}); }
  // S2 asalto: las piezas que ya actuaron este turno no pueden asaltar
  { const x = mkGame(req => req.type === 'atkPieces' ? { pieces: req.options.map(o => o.id).slice(0, 3), leaders: [] } : null, 2, 'A');
    const a1 = x.mk('A', 'I', 3, narrow.a, narrow.key), a2 = x.mk('A', 'I', 3, narrow.a, narrow.key), a3 = x.mk('A', 'I', 3, narrow.a, narrow.key); x.mk('F', 'I', 2, narrow.b, narrow.key);
    x.g.T.acted[a1.id] = true; x.g.T.acted[a2.id] = true;
    await x.g.assault(narrow.key, narrow.a); const q = x.asked.find(r => r.type === 'atkPieces'); const ids = q ? q.options.map(o => o.id) : [];
    T('S2', 'el asalto sólo ofrece piezas que no han actuado (y se pregunta)', !!q && !ids.includes(a1.id) && !ids.includes(a2.id) && ids.includes(a3.id), { ids, a1: a1.id, a2: a2.id, a3: a3.id, asked: x.asked.map(r => r.type) }); }
  // S3 entrada por carretera: un locale lleno no es destino (no pontón)
  { const g = mkGame(null, 1, 'A').g; const au = g.s.pieces.filter(p => p.side === 'A' && p.hold === 'AU' && !p.dead);
    const paths = id => g.roadPaths(id).filter(r => !r.pont && r.steps[0] && r.steps[0].ent);
    const p0 = paths(au[0].id); T('S3a', 'hay entradas ordinarias por carretera', p0.length >= 1, {});
    if (p0.length) { const E = p0[0].steps[0].to; const spare = au.slice(1); let n = 0; while (g.freeCount('A', E) > 0 && n < spare.length) { const q = spare[n++]; q.hold = null; q.loc = E; q.pos = null; }
      T('S3b', 'con el locale de entrada lleno la entrada ordinaria por carretera NO se ofrece', g.freeCount('A', E) === 0 && !paths(au[0].id).some(r => r.steps[0].to === E), { free: g.freeCount('A', E) }); } }

  // ---- Parte B (mutación ampliada): límites exactos y validación de entradas ----
  { const x = mkGame(null, 2, 'F'); const g = x.g; const f = x.mk('F', 'I', 3, narrow.a, null, false);
    g.T.cmds = 1; T('B1', 'organizar con exactamente 1 orden está permitido', !!(g.organizeOptions() || []).some(p => p.id === f.id), {});
    const fs3 = [x.mk('F', 'I', 3, narrow.a, null, true), x.mk('F', 'I', 3, narrow.a, null, true), x.mk('F', 'I', 3, narrow.a, null, true)];
    g.s.pieces.forEach(p => { if (p.side === 'F' && !fs3.includes(p) && p !== f) p.org = false; });
    T('B2a', 'con exactamente 3 organizadas el límite de organizar es 2', g.organizeLimit([]) === 2, { lim: g.organizeLimit([]) });
    T('B2b', 'con 2 organizadas el límite es 1', (() => { fs3[2].org = false; return g.organizeLimit([]) === 1; })(), {}); }
  { const x = mkGame(req => req.type === 'defLeaders' ? [] : req.type === 'atkPieces' ? { pieces: req.options.map(o => o.id).slice(0, 1), leaders: [] } : null, 2, 'A');
    const a1 = x.mk('A', 'I', 3, narrow.a, narrow.key); x.mk('F', 'I', 2, narrow.b, narrow.key); x.g.T.cmds = 1; const r = await x.g.assault(narrow.key, narrow.a);
    T('B3', 'asalto con exactamente 1 orden se pregunta (no se rechaza por órdenes)', x.asked.some(q => q.type === 'atkPieces') || (r && r.err !== 'Asalto no permitido.'), { r }); 
    const y = mkGame(null, 2, 'A'); y.mk('A', 'I', 3, narrow.a, narrow.key); y.mk('F', 'I', 2, narrow.b, narrow.key); y.g.T.cmds = 0; const r0 = await y.g.assault(narrow.key, narrow.a);
    T('B3b', 'asalto con 0 órdenes se rechaza', r0 && r0.ok === false, { r0 }); }
  { const g = mkGame(null, 1, 'A').g; const au = g.s.pieces.filter(p => p.side === 'A' && p.hold === 'AU' && !p.dead);
    const paths = id => g.roadPaths(id).filter(r => !r.pont && r.steps[0] && r.steps[0].ent); const p0 = paths(au[0].id);
    if (p0.length) { const E = p0[0].steps[0].to; const spare = au.slice(1); let n = 0; while (g.freeCount('A', E) > 1 && n < spare.length) { const q = spare[n++]; q.hold = null; q.loc = E; q.pos = null; }
      T('B4', 'con exactamente 1 hueco libre la entrada ordinaria por carretera SÍ se ofrece', g.freeCount('A', E) === 1 && paths(au[0].id).some(r => r.steps[0].to === E), { free: g.freeCount('A', E) }); } }
  { const x = mkGame(null, 2, 'A'); const g = x.g; const a1 = x.mk('A', 'I', 3, narrow.a, narrow.key), a2 = x.mk('A', 'I', 3, narrow.a, narrow.key), a3 = x.mk('A', 'I', 3, narrow.a, narrow.key), a4 = x.mk('A', 'I', 3, narrow.a, narrow.key); const e = x.mk('F', 'I', 3, narrow.b, narrow.key);
    T('V1', 'una acción rechaza 0 piezas y 4 piezas, acepta 1 y 3', typeof g.startFrom([]) === 'string' && typeof g.startFrom([a1.id, a2.id, a3.id, a4.id]) === 'string' && typeof g.startFrom([a1.id]) !== 'string' && typeof g.startFrom([a1.id, a2.id, a3.id]) !== 'string', {});
    a4.dead = true; T('V2', 'una pieza muerta, enemiga o sin colocar no es válida', typeof g.startFrom([a4.id]) === 'string' && typeof g.startFrom([e.id]) === 'string' && !g.pieceOK(null, 'A'), {});
    T('V3', 'roadPaths de pieza enemiga o que ya actuó = vacío', g.roadPaths(e.id).length === 0 && (() => { g.T.acted[a1.id] = true; return g.roadPaths(a1.id).length === 0; })(), {});
    const art = x.mk('A', 'A', 3, narrow.a, null); T('V4', 'bombOptions de pieza inexistente, enemiga o no artillería = null', g.bombOptions(-5) === null && g.bombOptions(e.id) === null && g.bombOptions(a2.id) === null, {});
    T('V5', 'bombCancel sin bombardeo declarado no hace nada', (() => { const r = g.bombCancel(art.id); return !(r && r.ok); })() && (() => { const r = g.bombCancel(-5); return !(r && r.ok); })(), {}); }
  const bad = res.filter(r => !r.pass); console.log(JSON.stringify(bad, null, 1)); console.log(res.length - bad.length + '/' + res.length); process.exit(bad.length ? 1 : 0);
})();
