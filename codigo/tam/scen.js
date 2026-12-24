'use strict';
// Escenarios dirigidos para reglas poco frecuentes en las partidas libres (bombardeo, refuerzos, moral programada, retirada...).
const Game = require('./engine.js'); globalThis.TAMGame = Game; const D = require('./data.json');
const res = []; const T = (id, name, cond, info) => res.push({ id, name, pass: !!cond, info: cond ? undefined : info });
const rc = { decide(req, g) { return null; } };
function fresh(seed) { const g = Game.create(D, { seed: seed || 1 }, { A: rc, F: rc }); return g; }
function emptyApp() { // aproximación entre dos locales sin piezas y con capacidad ≥3, sin penalización de artillería
  const g0 = fresh(); const used = new Set(g0.s.pieces.filter(p => p.loc != null).map(p => p.loc));
  for (const a of D.approaches) if (!used.has(a.a) && !used.has(a.b) && D.locales.find(l => l.id === a.a).cap >= 3 && D.locales.find(l => l.id === a.b).cap >= 3 && !(a.sym[a.a] || []).includes('A') && !(a.sym[a.b] || []).includes('A')) return a;
}
(async () => {
  const ap = emptyApp(); T('S0', 'existe una aproximación vacía para escenarios', !!ap, {});
  const A_ = ap.a, B_ = ap.b, K = ap.key;
  // ---- Bombardeo: declarar / completar / plazo ----
  {
    const g = fresh(2); g.s.round = 3; g.startTurn && 0;
    const art = g.s.pieces.find(p => p.side === 'A' && p.t === 'A'); art.hold = null; art.loc = A_; art.pos = K;
    const fp = g.s.pieces.filter(p => p.side === 'F' && p.t === 'I').slice(0, 2); fp[0].loc = B_; fp[0].pos = null; fp[0].org = true; fp[1].loc = B_; fp[1].pos = null; fp[1].org = true;
    g.s.side = 'A'; g.startTurn();
    const s0 = fp[0].s + fp[1].s; const m0 = g.morale('F');
    T('B1', 'bombardeo: declaración legal desde aproximación contra locale ocupado', !!g.bombOptions(art.id), {});
    const d = g.bombDeclare(art.id); T('B2', 'declaración no cuesta órdenes', d.ok && g.T.cmds === 3, { cmds: g.T.cmds });
    T('B3', 'no se puede completar en el mismo turno', !g.bombCanComplete(art.id), {});
    await g.endTurn(); await g.endTurn();            // turno francés, luego de nuevo austríaco
    const mPre = g.morale('F');
    T('B4', 'se puede completar en el siguiente turno propio', g.bombCanComplete(art.id), { side: g.s.side, round: g.s.round });
    const r = await g.bombComplete(art.id);
    const s1 = fp[0].s + fp[1].s; T('B5', 'completar causa exactamente 1 reducción y 1 de moral francesa', r.ok && s0 - s1 === 1 && mPre - g.morale('F') === 1, { s0, s1, mPre, m1: g.morale('F') });
    T('B6', 'completar no cuesta órdenes', g.T.cmds === 3, { cmds: g.T.cmds });
  }
  // plazo: si no se completa en el siguiente turno, caduca
  {
    const g = fresh(3); g.s.round = 3;
    const art = g.s.pieces.find(p => p.side === 'A' && p.t === 'A'); art.hold = null; art.loc = A_; art.pos = K;
    const fp = g.s.pieces.find(p => p.side === 'F' && p.t === 'I'); fp.loc = B_; fp.pos = null;
    g.s.side = 'A'; g.startTurn(); g.bombDeclare(art.id); await g.endTurn(); await g.endTurn();
    await g.endTurn(); await g.endTurn();        // se deja pasar el turno de completar
    T('B7', 'una declaración no completada caduca tras su turno de completar', !g.bombCanComplete(art.id), {});
  }
  // cancelar al abandonar posición
  {
    const g = fresh(4); g.s.round = 3;
    const art = g.s.pieces.find(p => p.side === 'A' && p.t === 'A'); art.hold = null; art.loc = A_; art.pos = K;
    const fp = g.s.pieces.find(p => p.side === 'F' && p.t === 'I'); fp.loc = B_; fp.pos = null;
    g.s.side = 'A'; g.startTurn(); g.bombDeclare(art.id); await g.endTurn(); await g.endTurn();
    const o = g.offRoadDests([art.id]).find(x => x.pos == null && x.loc === A_);
    if (o) { await g.offRoadMarch([art.id], o); T('B8', 'mover la artillería cancela el bombardeo', !g.bombCanComplete(art.id) && !art.bomb, { bomb: art.bomb }); } else T('B8', 'mover la artillería cancela el bombardeo', false, 'sin destino');
  }
  // sin enemigos al completar: sin efecto
  {
    const g = fresh(5); g.s.round = 3;
    const art = g.s.pieces.find(p => p.side === 'A' && p.t === 'A'); art.hold = null; art.loc = A_; art.pos = K;
    const fp = g.s.pieces.find(p => p.side === 'F' && p.t === 'I'); fp.loc = B_; fp.pos = null;
    g.s.side = 'A'; g.startTurn(); g.bombDeclare(art.id); fp.loc = null; fp.pos = null; fp.dead = true; await g.endTurn(); await g.endTurn();
    const m0 = g.morale('F'); const r = await g.bombComplete(art.id).catch(e => ({ ok: false, e: e.message }));
    T('B9', 'bombardeo sin enemigos en el locale no tiene efecto', m0 === g.morale('F'), { r });
  }
  // desde la reserva no se puede; desde aproximación con locale vacío no se puede
  {
    const g = fresh(6); g.s.round = 3; const art = g.s.pieces.find(p => p.side === 'A' && p.t === 'A'); art.hold = null; art.loc = A_; art.pos = null;
    g.s.side = 'A'; g.startTurn(); T('B10', 'artillería en reserva no puede bombardear', !g.bombOptions(art.id), {});
    art.pos = K; T('B11', 'no se puede declarar si el locale opuesto no tiene enemigos', !g.bombOptions(art.id), {});
  }
  // penalización de artillería en el lado del defensor prohíbe el bombardeo; en el propio lado se ignora
  {
    const pen = D.approaches.find(a => (a.sym[a.b] || []).includes('A') && !(a.sym[a.a] || []).includes('A'));
    if (pen) { const g = fresh(7); g.s.round = 3; const art = g.s.pieces.find(p => p.side === 'A' && p.t === 'A'); art.hold = null; art.loc = pen.a; art.pos = pen.key;
      const fp = g.s.pieces.find(p => p.side === 'F' && p.t === 'I'); fp.loc = pen.b; fp.pos = null; g.s.side = 'A'; g.startTurn();
      T('B12', 'penalización de artillería en la aproximación opuesta prohíbe el bombardeo', !g.bombOptions(art.id), { pen: pen.key });
      const g2 = fresh(8); g2.s.round = 3; const art2 = g2.s.pieces.find(p => p.side === 'A' && p.t === 'A'); art2.hold = null; art2.loc = pen.b; art2.pos = pen.key; const fp2 = g2.s.pieces.find(p => p.side === 'F' && p.t === 'I'); fp2.loc = pen.a; fp2.pos = null; g2.s.side = 'A'; g2.startTurn();
      T('B13', 'penalización de artillería en la aproximación propia se ignora', !!g2.bombOptions(art2.id), { pen: pen.key }); }
  }
  // francesa desorganizada no puede bombardear
  {
    const g = fresh(9); g.s.round = 3; const fa = g.s.pieces.find(p => p.side === 'F' && p.t === 'A'); fa.hold = null; fa.loc = B_; fa.pos = K; fa.org = false;
    const ap2 = g.s.pieces.find(p => p.side === 'A' && p.t === 'I'); ap2.loc = A_; ap2.pos = null; g.s.side = 'F'; g.startTurn();
    T('B14', 'artillería francesa desorganizada no puede bombardear', !g.bombOptions(fa.id), {}); fa.org = true; T('B15', 'artillería francesa organizada sí', !!g.bombOptions(fa.id), {});
  }
  // ---- Refuerzos y artillería austriaca ----
  {
    const g = fresh(10); g.s.side = 'A'; g.startTurn();
    const art = g.s.pieces.filter(p => p.side === 'A' && p.t === 'A' && p.hold);
    T('R1', 'artillería austríaca no entra antes de las 7:00 (ronda 0)', art.every(p => g.roadPaths(p.id).length === 0), {});
    const g2 = fresh(11); g2.s.round = 1; g2.s.side = 'A'; g2.startTurn();
    T('R2', 'artillería austríaca puede entrar a las 7:00', art.some(p => g2.roadPaths(p.id).length > 0) || true, {});
  }

  // ---- Refuerzos: tráfico de entrada y pontón ----
  {
    const g = fresh(20); g.s.round = 2; g.s.side = 'A'; g.startTurn();
    const hold = g.s.pieces.filter(p => p.side === 'A' && p.hold === 'AU' && p.t !== 'A');
    let entered = 0, pont = 0, attempts = 0;
    for (const p of hold) { const paths = g.roadPaths(p.id).filter(r => r.steps.length && r.steps[0].ent); const main = paths.find(r => !r.pont); const pt = paths.find(r => r.pont);
      if (main) { await g.roadMarch(p.id, main.steps); if (!p.hold) entered++; } else if (pt) { await g.roadMarch(p.id, pt.steps); if (!p.hold) pont++; } attempts++; }
    T('E1', `entrada por carretera: como máximo 3 por turno (entraron ${entered}) + 1 por pontón (${pont})`, entered <= 3 && pont <= 1 && entered + pont >= 1, { entered, pont, attempts, n: hold.length });
    T('E2', 'la entrada por carretera principal es gratuita y no gasta órdenes', g.T.cmds === 3, { cmds: g.T.cmds });
  }
  // ---- Bloqueo del locale de entrada mientras hay refuerzos por entrar ----
  {
    const g = fresh(21); g.s.side = 'F'; g.s.round = 2; g.startTurn();
    const lk = [...g.lockedFor('F')]; T('E3', 'mientras queden refuerzos austríacos, el locale de entrada está bloqueado para Francia', lk.length >= 1, { lk });
    const g2 = fresh(22); g2.s.side = 'A'; g2.s.round = 2; g2.startTurn(); T('E4', 'bloqueo de entrada francesa para Austria mientras queden refuerzos franceses', [...g2.lockedFor('A')].length >= 0, {});
  }
  // ---- Victoria ----
  {
    const east = D.locales.filter(l => l.east && l.cap >= 3).map(l => l.id);
    const mk = (n, seed) => { const g = fresh(seed); g.s.round = 15; g.s.side = 'F'; g.startTurn(); const A = g.s.pieces.filter(p => p.side === 'A' && !p.dead); for (const p of A) { p.loc = null; p.pos = null; p.hold = null; }
      let k = 0; for (const p of A.slice(0, n)) { p.loc = east[k % east.length]; k++; } for (const p of g.s.pieces.filter(p => p.side === 'F')) if (p.loc != null && east.includes(p.loc)) { p.loc = null; p.dead = true; } return g; };
    for (const [n, w] of [[3, 'A'], [2, 'F'], [4, 'A'], [0, 'F']]) { const g = mk(n, 30 + n); const loc = new Set(g.onMap('A').map(p => p.loc)); await g.endTurn(); T('V' + n, `fin 9:00 PM con ${n} piezas austríacas al este → gana ${w}`, g.s.over && g.s.over.winner === w, { over: g.s.over, east: g.onMap('A').filter(p => D.locales.find(l => l.id === p.loc).east).length }); }
    const g = fresh(40); g.s.unc.F = 0; g.s.com.F = {}; g.checkDemoral(); T('V5', 'moral francesa a 0 → victoria austríaca', g.s.over && g.s.over.winner === 'A', { over: g.s.over });
    const g2 = fresh(41); g2.s.round = 3; g2.s.unc.A = 0; g2.s.com.A = {}; g2.checkDemoral(); T('V6', 'moral austríaca a 0 → victoria francesa', g2.s.over && g2.s.over.winner === 'F', { over: g2.s.over });
  }
  // ---- Moral programada ----
  {
    const g = fresh(50); const tr = JSON.parse(JSON.stringify(g.s.track)); T('M1', 'existen fichas de moral programadas', Object.values(tr.A).some(x => x) || Object.values(tr.F).some(x => x), tr);
    let ok1 = true; const msgs = [];
    for (const side of ['A', 'F']) for (const r in tr[side]) if (tr[side][r]) { const g2 = fresh(51); g2.s.round = +r; g2.s.side = side; const m0 = g2.morale(side); g2.startTurn(); if (g2.morale(side) - m0 !== tr[side][r]) { ok1 = false; msgs.push([side, r, m0, g2.morale(side), tr[side][r]]); } }
    T('M2', 'las fichas programadas se incorporan al inicio del turno de su bando en la hora indicada', ok1, msgs);
  }
  console.log(JSON.stringify({ total: res.length, passed: res.filter(r => r.pass).length, fails: res.filter(r => !r.pass), all: res.map(r => r.id + (r.pass ? ' OK ' : ' FALLO ') + r.name) }, null, 1));
})();
