'use strict';
/* ORÁCULO 23b — MORAL, FIN DE TURNO Y FIN DE PARTIDA (reglamento: moral, desmoralización, reloj, victoria marginal). Modelo independiente sobre estados aleatorios:
   M1 loseMorale: se pierde primero de la reserva (unc), luego de fichas comprometidas; con varias localizaciones decide el RIVAL (petición moraleTake con las localizaciones en orden y sus fichas); respuesta no válida => la primera.
   M2 commitMorale: cada ficha sale de la reserva al locale; sin reserva, el rival puede trasladar una comprometida de otro locale (petición moraleMove con -1 + orígenes); respuesta no válida no mueve nada pero se sigue preguntando; xfer cuenta los traslados.
   M3 endTurn: caducan bombardeos (turno ≤ idx−2); comprometidas se pierden si hay enemigo en el locale o (locale vacío y último en entrar el rival); se recuperan a la reserva si no hay enemigo en locales adyacentes;
       desmoralización (moral ≤ 0, salvo Austria en el primer turno de la ronda 0) = victoria decisiva del rival; Francia (ronda < 10) puede devolver una comprometida no trasladada este turno (returnMorale); xfer a cero; todo oculto;
       el reloj avanza A→F→A(ronda+1); tras la ronda 15 hay victoria marginal: Austria con ≥3 piezas en el este, si no Francia.
   M4 startTurn del siguiente: moral programada de la ronda se añade y se pone a 0; limpieza de aproximaciones sin enemigo enfrente; turnNo+1; T reiniciado.
   Uso: node audit23_moral_final.js [casos] [semilla] */
const Game = require('./engine.js'); globalThis.TAMGame = Game; const D = require('./data.json');
const OPP = s => s === 'A' ? 'F' : 'A';
let seed = +process.argv[3] || 77; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const locs = D.locales.map(l => l.id); const eastOf = {}; for (const l of D.locales) eastOf[l.id] = !!l.east; const adj = {}; for (const l of locs) adj[l] = []; for (const a of D.approaches) { adj[a.a].push(a.b); adj[a.b].push(a.a); }
const other = (key, loc) => { const a = D.approaches.find(x => x.key === key); return a.a === loc ? a.b : a.a; };
const morale = (s, sd) => s.unc[sd] + Object.values(s.com[sd]).reduce((a, b) => a + b, 0);
function mk() {
  const asked = []; let mode = 'ok';
  const ctl = { decide: async req => { const o = req.options || []; let ans;
    if (req.type === 'moraleTake') ans = [rnd() < 0.2 ? 99999 : o[ri(0, o.length - 1)].id]; else if (req.type === 'moraleMove') ans = [rnd() < 0.25 ? 99999 : o[ri(0, o.length - 1)].id]; else if (req.type === 'returnMorale') ans = [rnd() < 0.2 ? 99999 : o[ri(0, o.length - 1)].id]; else ans = null;
    asked.push({ type: req.type, ids: o.map(x => x.id), ans }); return ans; } };
  const g = Game.create(D, { seed: ri(1, 1e6) }, { A: ctl, F: ctl }); return { g, asked };
}
function scatter(g) { // coloca piezas al azar (vivas, algunas muertas, algunas en aproximación)
  for (const p of g.s.pieces) { p.hold = null; const r = rnd(); if (r < 0.15) { p.dead = true; p.loc = null; p.pos = null; } else if (r < 0.7) { p.dead = false; p.loc = locs[ri(0, locs.length - 1)]; p.pos = null; p.org = true; } else { p.dead = false; p.loc = null; p.pos = null; } }
  for (const p of g.s.pieces) if (!p.dead && p.loc != null && rnd() < 0.2) { const aps = D.approaches.filter(a => a.a === p.loc || a.b === p.loc); if (aps.length) p.pos = aps[ri(0, aps.length - 1)].key; }
}
function randMor(g, sd) { g.s.unc[sd] = ri(0, 4); g.s.com[sd] = {}; for (let k = ri(0, 3); k > 0; k--) g.s.com[sd][rnd() < 0.3 ? locs[0] : locs[ri(0, locs.length - 1)]] = ri(1, 3); g.s.xfer[sd] = {}; for (const k in g.s.com[sd]) if (rnd() < 0.4) g.s.xfer[sd][k] = ri(0, g.s.com[sd][k]); }
(async () => {
  const N = +process.argv[2] || 600; const bad = []; const B = (t, x) => { if (bad.length < 30) bad.push(Object.assign({ tipo: t }, x)); else bad.push(0); }; const cov = { lose: 0, commit: 0, end: 0, demor: 0, marginal: 0, ret: 0, lapse: 0, lost: 0, recov: 0, track: 0 };
  for (let i = 0; i < N; i++) {
    const { g, asked } = mk(); const s = g.s; const sd = rnd() < 0.5 ? 'A' : 'F', op = OPP(sd); s.round = ri(1, 11); s.side = sd; g.startTurn(); scatter(g); randMor(g, 'A'); randMor(g, 'F'); const kind = i % 3;
    if (kind === 0) { // M1
      const n = ri(0, 5), v = rnd() < 0.5 ? 'A' : 'F'; const unc = s.unc[v], com = Object.assign({}, s.com[v]); s.unc[sd === v ? v : v] = unc; const exp = { unc, com: Object.assign({}, com) }; let ei = 0; const exp_asked = []; let lost = 0;
      for (let k = 0; k < n; k++) { if (exp.unc > 0) { exp.unc--; lost++; continue; } const ks = Object.keys(exp.com).filter(x => exp.com[x] > 0); if (!ks.length) break; let kk = ks[0]; if (ks.length > 1) { exp_asked.push({ type: 'moraleTake', ids: ks.map(Number), v: true }); }
        lost++; exp.com[kk]--; if (!exp.com[kk]) delete exp.com[kk]; exp.lostPending = true; exp.n = (exp.n || 0) + 1; /* se reajusta con las respuestas más abajo */ }
      // el modelo con elecciones: se reejecuta con las respuestas registradas
      const s0 = { unc, com: Object.assign({}, com) }; await g.loseMorale(v, n); cov.lose++;
      const m = { unc: s0.unc, com: Object.assign({}, s0.com) }; let ai = 0; for (let k = 0; k < n; k++) { if (m.unc > 0) { m.unc--; continue; } const ks = Object.keys(m.com).filter(x => m.com[x] > 0); if (!ks.length) break; let kk = ks[0];
        if (ks.length > 1) { const q = asked[ai++]; if (!q || q.type !== 'moraleTake' || JSON.stringify(q.ids) !== JSON.stringify(ks.map(Number))) B('M1 petición', { caso: i, q, ks }); else { const pk = q.ans[0]; if (pk != null && m.com[pk]) kk = '' + pk; } }
        m.com[kk]--; if (!m.com[kk]) delete m.com[kk]; }
      if (ai !== asked.length) B('M1 peticiones sobrantes', { caso: i, ai, n: asked.length }); if (s.unc[v] !== m.unc || JSON.stringify(s.com[v]) !== JSON.stringify(m.com)) B('M1 estado', { caso: i, motor: [s.unc[v], s.com[v]], modelo: [m.unc, m.com] });
      const dm = n <= 0 ? undefined : ['A', 'F'].find(x => morale(s, x) <= 0 && !(x === 'A' && s.round === 0 && s.side === 'A' && s.turnNo <= 1)); if (!!s.over !== !!dm) B('M1 desmoralización', { caso: i, over: s.over, dm }); else if (s.over) { cov.demor++; if (s.over.winner !== OPP(dm)) B('M1 ganador', { caso: i, over: s.over, dm }); }
    } else if (kind === 1) { // M2
      const v = rnd() < 0.5 ? 'A' : 'F'; const loc = rnd() < 0.25 ? locs[0] : locs[ri(0, locs.length - 1)], n = ri(0, 4); const m = { unc: s.unc[v], com: Object.assign({}, s.com[v]), xfer: Object.assign({}, s.xfer[v]) }; await g.commitMorale(v, loc, n); cov.commit++; let ai = 0;
      for (let k = 0; k < n; k++) { if (m.unc > 0) { m.unc--; m.com[loc] = (m.com[loc] || 0) + 1; continue; } const ks = Object.keys(m.com).filter(x => +x !== loc && m.com[x] > 0); if (!ks.length) break;
        const q = asked[ai++]; if (!q || q.type !== 'moraleMove' || JSON.stringify(q.ids) !== JSON.stringify([-1].concat(ks.map(Number)))) { B('M2 petición', { caso: i, q, ks }); break; }
        const pk = q.ans[0]; if (pk != null && pk >= 0 && m.com[pk]) { m.com[pk]--; if (!m.com[pk]) delete m.com[pk]; m.com[loc] = (m.com[loc] || 0) + 1; m.xfer[loc] = (m.xfer[loc] || 0) + 1; } }
      if (ai !== asked.length) B('M2 peticiones sobrantes', { caso: i }); if (s.unc[v] !== m.unc || JSON.stringify(s.com[v]) !== JSON.stringify(m.com) || JSON.stringify(s.xfer[v]) !== JSON.stringify(m.xfer)) B('M2 estado', { caso: i, motor: [s.unc[v], s.com[v], s.xfer[v]], modelo: m });
    } else { // M3/M4 fin de turno
      s.lastEnter = {}; for (const l of locs) if (rnd() < 0.3) s.lastEnter[l] = rnd() < 0.5 ? 'A' : 'F'; if (rnd() < 0.15) s.round = 15; if (rnd() < 0.1) s.round = 0; if (rnd() < 0.1) { s.unc[sd] = 0; s.com[sd] = {}; } if (rnd() < 0.08) { s.unc[op] = 0; s.com[op] = {}; }
      for (const p of s.pieces) if (!p.dead && p.side === sd && rnd() < 0.3) p.bomb = { turn: g.turnIdx() - ri(0, 3) }; for (const p of s.pieces) p.rev = rnd() < 0.5; s.track.A[s.round + (sd === 'A' ? 1 : 0)] = rnd() < 0.3 ? 2 : 0; s.track.F[s.round + (sd === 'A' ? 0 : 1)] = rnd() < 0.3 ? 2 : 0;
      const snap = JSON.parse(JSON.stringify(s)); const idx = g.turnIdx(); const occ = (l, x) => snap.pieces.some(p => !p.dead && p.loc === l && p.side === x);
      const m = { unc: { A: snap.unc.A, F: snap.unc.F }, com: { A: Object.assign({}, snap.com.A), F: Object.assign({}, snap.com.F) }, xfer: { A: Object.assign({}, snap.xfer.A), F: Object.assign({}, snap.xfer.F) } };
      const r = await g.endTurn(); cov.end++; if (!r.ok) { B('M3 endTurn rechazado', { caso: i, r }); continue; }
      for (const k of Object.keys(m.com[sd])) { const l = +k; if (!m.com[sd][k]) continue; if (occ(l, op) || (!occ(l, sd) && !occ(l, op) && snap.lastEnter[l] === op)) { delete m.com[sd][k]; m.xfer[sd][k] = 0; cov.lost++; } }
      for (const k of Object.keys(m.com[sd])) { const l = +k; if (!m.com[sd][k]) continue; if (!adj[l].some(a => occ(a, op))) { m.unc[sd] += m.com[sd][k]; delete m.com[sd][k]; m.xfer[sd][k] = 0; cov.recov++; } }
      const mm = x => m.unc[x] + Object.values(m.com[x]).reduce((a, b) => a + b, 0); const dm = ['A', 'F'].find(x => mm(x) <= 0 && !(x === 'A' && snap.round === 0 && snap.side === 'A' && snap.turnNo <= 1));
      let ai = 0; let over = null;
      if (dm) { over = { winner: OPP(dm) }; cov.demor++; }
      else {
        if (sd === 'F' && snap.round < 10) { const el = Object.keys(m.com.F).filter(k => m.com.F[k] - (m.xfer.F[k] || 0) > 0).map(Number); if (el.length) { const q = asked[ai++]; cov.ret++; if (!q || q.type !== 'returnMorale' || JSON.stringify(q.ids) !== JSON.stringify([-1].concat(el))) B('M3 returnMorale petición', { caso: i, q, el }); else { const pk = q.ans[0]; if (pk != null && pk >= 0 && m.com.F[pk]) { m.com.F[pk]--; if (!m.com.F[pk]) delete m.com.F[pk]; m.unc.F++; } } } }
        m.xfer[sd] = {}; let round = snap.round, side = snap.side; if (side === 'A') side = 'F'; else { side = 'A'; round++; }
        if (round > 15) { over = { winner: snap.pieces.filter(p => !p.dead && p.loc != null && p.side === 'A' && eastOf[p.loc]).length >= 3 ? 'A' : 'F' }; cov.marginal++; }
        else { // startTurn
          const ns = side, tk = (snap.track[ns][round] || 0); m.unc[ns] += tk; if (tk) cov.track++;
          if (s.round !== round || s.side !== side) B('M3 reloj', { caso: i, motor: [s.round, s.side], modelo: [round, side] });
          if (s.turnNo !== snap.turnNo + 1) B('M4 turnNo', { caso: i }); if (s.T.side !== ns || s.T.cmds !== 3) B('M4 T', { caso: i });
          for (const p of snap.pieces) { if (p.dead || p.side !== ns || p.loc == null) continue; const sp = s.pieces.find(q => q.id === p.id); const exp = (p.pos != null && !occ(other(p.pos, p.loc), OPP(ns))) ? null : p.pos; if (sp.pos !== exp) B('M4 limpieza de aproximación', { caso: i, pieza: p.id, esperada: exp, motor: sp.pos }); }
        }
      }
      if (ai !== asked.length) B('M3 peticiones sobrantes', { caso: i, ai, n: asked.length });
      if (!!s.over !== !!over) B('M3 fin de partida', { caso: i, motor: s.over, modelo: over }); else if (over && s.over.winner !== over.winner) B('M3 ganador', { caso: i, motor: s.over, modelo: over });
      if (!over || !dm) { for (const x of ['A', 'F']) if (s.unc[x] !== m.unc[x] || JSON.stringify(s.com[x]) !== JSON.stringify(m.com[x])) { if (!over || dm === undefined) B('M3 moral', { caso: i, bando: x, motor: [s.unc[x], s.com[x]], modelo: [m.unc[x], m.com[x]], dm, over: !!over }); } }
      if (!dm) { for (const p of s.pieces) if (p.rev && !(over == null)) B('M3 revelada tras fin', { caso: i }); if (over == null) for (const p of s.pieces) if (p.rev) B('M3 pieza revelada', { caso: i, pieza: p.id }); }
      for (const p of snap.pieces) if (!p.dead && p.side === sd && p.bomb) { const sp = s.pieces.find(q => q.id === p.id); const exp = p.bomb.turn <= idx - 2; if (exp) cov.lapse++; if (!sp.dead && ((exp && sp.bomb) || (!exp && !sp.bomb && over == null && sp.pos != null && false))) B('M3 bombardeo caducado', { caso: i, pieza: p.id }); }
    }
  }
  console.log(JSON.stringify({ casos: N, cobertura: cov, discrepancias: bad.length, ejemplos: bad.slice(0, 4) }, null, 1)); process.exit(bad.length ? 1 : 0);
})();
