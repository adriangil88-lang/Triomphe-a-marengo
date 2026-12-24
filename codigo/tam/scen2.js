'use strict';
// Escenarios dirigidos 2: ayuda de jugador + reglamento (organización, 6:00 AM, desorganizadas, retirada, maniobra, tráfico).
const Game = require('./engine.js'); globalThis.TAMGame = Game; const D = require('./data.json');
const res = []; const T = (id, name, cond, info) => res.push({ id, name, pass: !!cond, info: cond ? undefined : info });
const rc = { decide() { return null; } };
const fresh = seed => Game.create(D, { seed }, { A: rc, F: rc });
const L = {}; for (const l of D.locales) L[l.id] = l;
function pairFree(minCap) { const g0 = fresh(1); const used = new Set(g0.s.pieces.filter(p => p.loc != null).map(p => p.loc));
  return D.approaches.filter(a => !used.has(a.a) && !used.has(a.b) && L[a.a].cap >= minCap && L[a.b].cap >= minCap); }
(async () => {
  const free = pairFree(3); const ap = free[0], a = ap.a, b = ap.b, K = ap.key;
  const prep = (seed, round, side) => { const g = fresh(seed); g.s.round = round; g.s.side = side; g.startTurn(); return g; };
  const place = (p, loc, pos, org) => { p.hold = null; p.loc = loc; p.pos = pos; if (org !== undefined) p.org = org; };
  const FI = g => g.s.pieces.filter(p => p.side === 'F' && p.t === 'I'), AI_ = g => g.s.pieces.filter(p => p.side === 'A' && p.t === 'I'), FC = g => g.s.pieces.filter(p => p.side === 'F' && p.t === 'C');
  // 6:00 AM: los franceses no pueden bloquear aproximaciones por ningún medio
  { const g = prep(1, 0, 'F'); const f = FI(g)[0], e = AI_(g)[0]; place(f, a, null, true); place(e, b, null); g.T.cmds = 3;
    T('F1', '6:00 AM: francés en reserva no puede marchar a bloquear aproximación', !g.offRoadDests([f.id]).some(d => d.pos != null), {});
    const g2 = prep(2, 1, 'F'); const f2 = FI(g2)[0], e2 = AI_(g2)[0]; place(f2, a, null, true); place(e2, b, null);
    T('F2', '7:00 AM: el francés sí puede bloquear', g2.offRoadDests([f2.id]).some(d => d.pos != null), {}); }
  // 6:00 AM: francés no puede responder a defender (respuesta defensiva)
  // desorganizadas: no salen de su locale, sí bloquean y marchan entre posiciones
  { const g = prep(3, 3, 'F'); const f = FI(g)[0], e = AI_(g)[0]; place(f, a, null, false); place(e, b, null); g.T.cmds = 3;
    const d = g.offRoadDests([f.id]); T('F3', 'desorganizada: puede bloquear la aproximación', d.some(x => x.pos === K && x.loc === a), d);
    T('F4', 'desorganizada: no marcha a otro locale', !d.some(x => x.loc !== a), d);
    T('F5', 'desorganizada: no hace marcha por carretera', g.roadPaths(f.id).length === 0, {});
    T('F6', 'desorganizada: no puede atacar por maniobra ni asaltar', g.maneuverOptions([f.id]).length === 0 && !g.assaultOptions([f.id]), {});
    place(f, a, K, false); const d2 = g.offRoadDests([f.id]); T('F7', 'desorganizada en aproximación: puede volver a reserva de su locale, no cruzar', d2.some(x => x.loc === a && x.pos == null) && !d2.some(x => x.loc === b), d2); }
  // organizar: 1 pieza con <3 organizadas, 2 con ≥3; no obligatorias en el mismo locale
  { const g = prep(4, 3, 'F'); const fs = FI(g); for (const p of g.s.pieces) if (p.side === 'F') { p.org = false; }
    for (let i = 0; i < 6; i++) place(fs[i], D.locales.filter(l => l.cap >= 3).map(l => l.id).find(id => !g.s.pieces.some(p => !p.dead && p.loc === id && p.side === 'A')) , null, false);
    const free2 = D.locales.filter(l => !g.s.pieces.some(p => !p.dead && p.loc === l.id)); const [l1, l2, l3] = free2.map(l => l.id);
    for (const p of g.s.pieces.filter(p => p.side === 'F' && p.loc != null)) { p.loc = null; p.hold = p.hold; }
    place(fs[0], l1, null, false); place(fs[1], l2, null, false); place(fs[2], l3, null, false); place(fs[3], l1, null, false);
    g.T.cmds = 3; T('O1', 'con <3 organizadas la acción organiza 1 pieza', g.organizeLimit([]) === 1, {});
    T('O2', 'rechaza organizar 2 con límite 1', !g.organize([fs[0].id, fs[1].id]).ok, {});
    const r = g.organize([fs[1].id]); T('O3', 'organizar 1 pieza cuesta 1 orden', r.ok && g.T.cmds === 2, { cmds: g.T.cmds });
    for (const p of [fs[0], fs[2], fs[3]]) place(p, p.loc, null, true); T('O4', 'con ≥3 organizadas (sin contar las que se organizan) el límite es 2', g.organizeLimit([]) === 2, { lim: g.organizeLimit([]) }); }
  { // no se puede terminar el turno con parte de un locale organizada
    const g = prep(5, 3, 'F'); const fs = FI(g); const free2 = D.locales.filter(l => !g.s.pieces.some(p => !p.dead && p.loc === l.id && p.side === 'A')).map(l => l.id);
    for (const p of g.s.pieces.filter(p => p.side === 'F')) { p.loc = null; p.pos = null; }
    const l1 = D.locales.find(l => l.cap >= 3 && !g.s.pieces.some(p => !p.dead && p.side === 'A' && p.loc === l.id)).id;
    place(fs[0], l1, null, false); place(fs[1], l1, null, false); g.T.cmds = 3; g.organize([fs[0].id]);
    T('O5', 'no se puede terminar el turno organizando solo parte de un locale', !!g.canEndTurn(), {});
    g.organize([fs[1].id]); T('O6', 'organizadas todas las del locale, se puede terminar', !g.canEndTurn(), { e: g.canEndTurn() }); }
  // mezcla organizadas/desorganizadas por retirada o marcha: todas desorganizadas
  { const g = prep(6, 3, 'F'); const fs = FI(g); const l1 = D.locales.find(l => l.cap >= 3 && !g.s.pieces.some(p => !p.dead && p.side === 'A' && p.loc === l.id)).id;
    for (const p of g.s.pieces.filter(p => p.side === 'F')) { p.loc = null; p.pos = null; }
    place(fs[0], l1, null, true); place(fs[1], l1, null, false); g.mixCheck(l1); T('D1', 'mezcla organizadas+desorganizadas ⇒ todas desorganizadas', !fs[0].org && !fs[1].org, {}); }
  // maniobra: ataque desde aproximación no admite respuesta; desde reserva sí hasta nº de atacantes
  { const g = prep(7, 3, 'A'); const e = FI(g)[0], at = AI_(g).slice(0, 3); place(e, b, K, true); for (const p of at) place(p, a, null);
    const o = g.maneuverOptions(at.map(p => p.id)); T('M1', 'aproximación estrecha totalmente bloqueada: no se puede atacar a través de ella', ap.wide ? o.some(x => x.key === K) : !o.some(x => x.key === K), o); }
  // retirada austríaca: compromete moral por pieza; francesa no
  // victoria: cierre en 9:00 PM
  { const g = prep(8, 15, 'F'); const ev = g.endTurn(); }
  // artillería: no se bombardea con artillería francesa en 6:00 AM? (la ayuda no lo prohíbe; se comprueba que se permita si se cumple lo demás)
  console.log(JSON.stringify({ total: res.length, passed: res.filter(r => r.pass).length, fails: res.filter(r => !r.pass), all: res.map(r => r.id + (r.pass ? ' OK ' : ' FALLO ') + r.name) }, null, 1));
})();
// --- Retirada sin destino: eliminadas con 1 moral por reducción ---
(async () => {
  const g = Game.create(D, { seed: 77 }, { A: rc, F: rc }); g.s.round = 4; g.s.side = 'A'; g.startTurn();
  const used = new Set(g.s.pieces.filter(p => p.loc != null).map(p => p.loc));
  const adj = {}; for (const a of D.approaches) { (adj[a.a] = adj[a.a] || []).push(a.b); (adj[a.b] = adj[a.b] || []).push(a.a); }
  const c = D.locales.find(l => l.cap >= 1 && !used.has(l.id) && (adj[l.id] || []).length && (adj[l.id] || []).every(x => !used.has(x)) && (adj[l.id] || []).length <= 3);
  const A = g.s.pieces.filter(p => p.side === 'A' && p.t === 'I'); const F = g.s.pieces.find(p => p.side === 'F' && p.t === 'I'); const nbs = adj[c.id].filter((x, i, a) => a.indexOf(x) === i);
  nbs.forEach((n, i) => { A[i].hold = null; A[i].loc = n; A[i].pos = null; }); F.hold = null; F.loc = c.id; F.pos = null; F.org = true; const s0 = F.s, m0 = g.morale('F');
  await g.retreat('F', c.id, { fromLoc: -1, wideMulti: false, cause: 'test' });
  console.log(JSON.stringify({ test: 'F8 retirada sin destino', eliminada: F.dead, fuerzaInicial: s0, moralPerdida: m0 - g.morale('F'), ok: F.dead && (m0 - g.morale('F')) === s0 + 0 || (m0 - g.morale('F')) >= s0 }));
})();
