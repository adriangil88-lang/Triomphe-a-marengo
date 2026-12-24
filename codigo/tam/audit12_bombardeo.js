'use strict';
/* ORÁCULO 16 — BOMBARDEO (reglamento §10, §11 «Artillery penalties», regla 6:00/versión 2 «no marchar y declarar el mismo turno»), enumerador y modelo de efecto independientes.
   B1 opciones de declaración: solo artillería propia, viva, en aproximación, sin haber actuado, (francesa organizada), con enemigo en el locale opuesto, sin penalización de artillería en la aproximación
      opuesta (la propia se ignora) y sin veto de asalto perdido en esa aproximación. B2 declarar: marca turno, activa la pieza, la muestra, sin coste de órdenes. B3 completar solo en el turno propio siguiente
      (índice +2), con la pieza aún en su posición, sin haber actuado y sin veto. B4 efecto: el defensor elige entre sus piezas de la aproximación opuesta; si no hay, de la reserva; si no hay, del resto del locale;
      se reduce EXACTAMENTE 1 pieza en 1 punto y el defensor pierde tantas fichas de moral como reducciones aplicadas; sin enemigos no hay efecto. B5 cancelar devuelve a la pieza libre (sin penalización de turno).
   Estados reales de partidas IA vs IA con reubicaciones/vetos/organización aleatorios. Uso: node audit12_bombardeo.js [partidas] [semilla] */
const fs = require('fs'); const Game = require('./engine.js'); globalThis.TAMGame = Game; globalThis.window = globalThis;
const AIm = require('./ai.js'); const D = require('./data.json'); const params = JSON.parse(fs.readFileSync('shipped_params.json'));
const AP = {}; for (const a of D.approaches) AP[a.key] = a;
let seed = +process.argv[3] || 11; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const idx = g => g.s.round * 2 + (g.s.side === 'F' ? 1 : 0);
const alive = g => g.s.pieces.filter(p => !p.dead && p.loc != null);
const morale = (g, side) => g.s.unc[side] + Object.values(g.s.com[side]).reduce((a, b) => a + b, 0);
function expOpt(g, p) {
  const side = g.T.side, enemy = side === 'A' ? 'F' : 'A';
  if (p.dead || p.side !== side || p.t !== 'A' || p.loc == null || p.pos == null || g.T.acted[p.id]) return null;
  if (side === 'F' && !p.org) return null;
  const a = AP[p.pos], M = a.a === p.loc ? a.b : a.a;
  if (!alive(g).some(q => q.side === enemy && q.loc === M)) return null;
  if ((a.sym[M] || []).includes('A')) return null;
  if (g.T.noAcross[p.pos]) return null;
  return { key: p.pos, target: M };
}
function expComplete(g, p) { const side = g.T.side; return !!(p.bomb && p.bomb.turn === idx(g) - 2 && !p.dead && p.side === side && p.loc != null && p.pos != null && !g.T.noAcross[p.pos] && !g.T.acted[p.id] && !(side === 'F' && !p.org)); }
(async () => {
  const N = +process.argv[2] || 10; let nOpt = 0, nCmp = 0, nEff = 0, bad = []; const B = (t, x) => bad.push(Object.assign({ tipo: t }, x));
  for (let gi = 0; gi < N; gi++) {
    const lv = ['hard', 'medium', 'easy'][gi % 3]; const A = new AIm.AI('A', params, { level: lv, learn: false }), F = new AIm.AI('F', params, { level: lv, learn: false });
    const g = Game.create(D, { seed: 8000 + gi }, { A, F }); let n = 0;
    while (!g.s.over && n++ < 40) {
      for (let rep = 0; rep < 4; rep++) {
        const snap = JSON.stringify(g.s); const ctl0 = g.ctl;
        if (rep) { for (const p of g.s.pieces) if (!p.dead && p.loc != null) { if (rnd() < 0.3) { p.loc = D.locales[Math.floor(rnd() * D.locales.length)].id; p.pos = null; }
          if (rnd() < 0.4) { const ks = D.approaches.filter(a => a.a === p.loc || a.b === p.loc); if (ks.length) p.pos = ks[Math.floor(rnd() * ks.length)].key; } if (p.side === 'F' && rnd() < 0.25) p.org = !p.org; if (rnd() < 0.08) g.T.acted[p.id] = true; }
          g.T.noAcross = {}; for (const a of D.approaches) if (rnd() < 0.12) g.T.noAcross[a.key] = true; }
        for (const p of g.s.pieces) {
          if (p.t !== 'A') { if (g.bombOptions(p.id) !== null) B('B1 no-artillería con opción', { p: p.id }); continue; }
          const e = expOpt(g, p), m = g.bombOptions(p.id); nOpt++;
          if (JSON.stringify(e) !== JSON.stringify(m)) B('B1', { p: p.id, oraculo: e, motor: m });
          // declarar
          if (e && !p.bomb) { const c0 = g.T.cmds; const r = g.bombDeclare(p.id); if (!r.ok || !p.bomb || p.bomb.turn !== idx(g) || !g.T.acted[p.id] || !p.rev || g.T.cmds !== c0) B('B2', { p: p.id, r, bomb: p.bomb }); if (g.bombCancel(p.id).ok !== true || p.bomb !== null || p.rev) B('B5', { p: p.id }); g.T.acted[p.id] = false; }
          else if (!e) { const r = g.bombDeclare(p.id); if (r.ok) B('B2 declaración ilegal aceptada', { p: p.id }); }
          // completar
          for (const dt of [2, 1, 3, 0]) { p.bomb = { turn: idx(g) - dt }; const ec = expComplete(g, p); nCmp++; if (g.bombCanComplete(p.id) !== ec) B('B3', { p: p.id, dt, oraculo: ec, motor: !ec }); }
        }
        // efecto B4 sobre artillería capaz de completar
        for (const p of g.s.pieces) {
          if (p.t !== 'A') continue; p.bomb = { turn: idx(g) - 2 }; if (!expComplete(g, p)) { p.bomb = null; continue; }
          const side = g.T.side, enemy = side === 'A' ? 'F' : 'A', a = AP[p.pos], M = a.a === p.loc ? a.b : a.a; const tg = alive(g).filter(q => q.side === enemy && q.loc === M);
          const inApp = tg.filter(q => q.pos === p.pos), inRes = tg.filter(q => q.pos == null); const cand = (inApp.length ? inApp : inRes.length ? inRes : tg).map(q => q.id).sort((x, y) => x - y);
          const before = new Map(g.s.pieces.map(q => [q.id, q.s + (q.dead ? -99 : 0)])), mb = morale(g, enemy); let offered = null, picked = null;
          g.ctl = { A: { decide: async req => { if (req.type === 'bombReduce') { offered = req.options.map(o => o.id).sort((x, y) => x - y); picked = req.options[Math.floor(rnd() * req.options.length)].id; return picked; } return req.options ? req.options[0].id : null; } }, F: { decide: async req => { if (req.type === 'bombReduce') { offered = req.options.map(o => o.id).sort((x, y) => x - y); picked = req.options[Math.floor(rnd() * req.options.length)].id; return picked; } return req.options ? req.options[0].id : null; } } };
          const sv = JSON.stringify(g.s); const r = await g.bombComplete(p.id); nEff++;
          if (!r.ok) { B('B4 no completa', { p: p.id }); g.s = JSON.parse(sv); g.ctl = ctl0; continue; }
          if (cand.length > 1 && JSON.stringify(offered) !== JSON.stringify(cand)) B('B4 opciones', { p: p.id, oraculo: cand, motor: offered });
          if (cand.length === 1 && offered) B('B4 pregunta con único candidato', { p: p.id });
          if (!cand.length) { if (morale(g, enemy) !== mb) B('B4 sin enemigos pero hay pérdida', { p: p.id }); }
          else { const chosen = cand.length === 1 ? cand[0] : picked; let changed = 0, drop = 0; for (const q of g.s.pieces) { const nowS = q.s + (q.dead ? -99 : 0); const was = before.get(q.id); if (q.dead && was > 0 && was !== -99) { drop += was; changed++; if (q.id !== chosen) B('B4 reducida otra pieza', { p: p.id, q: q.id, chosen }); } else if (nowS !== was) { changed++; drop += (was - nowS); if (q.id !== chosen) B('B4 reducida otra pieza', { p: p.id, q: q.id, chosen }); } }
            if (drop !== 1 || changed !== 1) B('B4 efecto distinto de 1 reducción', { p: p.id, changed, drop });
            const lostM = mb - morale(g, enemy); if (lostM !== Math.min(drop, mb)) B('B4 moral', { p: p.id, lostM, drop }); }
          if (p.bomb !== null || !g.T.acted[p.id]) B('B4 estado final', { p: p.id, bomb: p.bomb });
          g.s = JSON.parse(sv); g.ctl = ctl0; if (!g.s.pieces) break;
        }

        // cobertura forzada: enemigo colocado en el locale opuesto de cada artillería (activa la comprobación de penalización de artillería) y todas las combinaciones de colocación del objetivo
        { const side = g.T.side, enemy = side === 'A' ? 'F' : 'A'; const ens = g.s.pieces.filter(q => q.side === enemy && !q.dead).slice(0, 3);
          for (const p of g.s.pieces) { if (p.t !== 'A' || p.dead || p.side !== side || p.loc == null || p.pos == null) continue; const a = AP[p.pos], M = a.a === p.loc ? a.b : a.a; const other = D.approaches.find(x => (x.a === M || x.b === M) && x.key !== p.pos);
            if (ens.length < 3 || !other) continue; const sv = JSON.stringify(g.s);
            for (let mask = 1; mask < 8; mask++) {
              g.s = JSON.parse(sv); const E = g.s.pieces.filter(q => q.side === enemy && !q.dead).slice(0, 3); const P = g.s.pieces.find(q => q.id === p.id); P.org = true; g.T.acted[P.id] = false; g.T.noAcross = {};
              E.forEach((q, i) => { if (mask & (1 << i)) { q.loc = M; q.pos = i === 0 ? P.pos : i === 1 ? null : other.key; } else { q.loc = null; q.pos = null; q.hold = 'XX'; } });
              nOpt++; const e = expOpt(g, P), m = g.bombOptions(P.id); if (JSON.stringify(e) !== JSON.stringify(m)) B('B1 forzado', { p: P.id, mask, oraculo: e, motor: m });
              g.T.noAcross[P.pos] = true; { const e2 = expOpt(g, P), m2 = g.bombOptions(P.id); if (e2 !== null || m2 !== null) B('B1 veto de asalto perdido', { p: P.id, mask, motor: m2 }); P.bomb = { turn: idx(g) - 2 }; if (g.bombCanComplete(P.id)) B('B3 veto', { p: P.id }); } g.T.noAcross = {};
              P.bomb = { turn: idx(g) - 2 }; if (!expComplete(g, P)) continue;
              const EM = alive(g).filter(q => q.side === enemy && q.loc === M); const allB = new Map(EM.map(q => [q.id, q.s]));
              const cand = ((q) => (q.a.length ? q.a : q.r.length ? q.r : q.t))({ a: EM.filter(q => q.pos === P.pos), r: EM.filter(q => q.pos == null), t: EM }).map(q => q.id).sort((x, y) => x - y);
              let offered = null; const mb = morale(g, enemy); const before = allB;
              const dec = async req => { if (req.type === 'bombReduce') { offered = req.options.map(o => o.id).sort((x, y) => x - y); return req.options[req.options.length - 1].id; } return req.options ? req.options[0].id : null; };
              g.ctl = { A: { decide: dec }, F: { decide: dec } }; await g.bombComplete(P.id); nEff++;
              if (cand.length > 1 && JSON.stringify(offered) !== JSON.stringify(cand)) B('B4 prioridad de objetivo', { p: P.id, mask, oraculo: cand, motor: offered });
              if (cand.length === 1 && offered) B('B4 pregunta con único candidato', { p: P.id, mask });
              const chosen = cand.length === 1 ? cand[0] : cand[cand.length - 1]; const ch = EM.find(q => q.id === chosen); const red = before.get(chosen) - (ch.dead ? 0 : ch.s);
              const others = EM.filter(q => q.id !== chosen).some(q => q.s !== before.get(q.id) || q.dead);
              if (red !== 1 || others || mb - morale(g, enemy) !== 1) B('B4 efecto forzado', { p: P.id, mask, red, others, perdida: mb - morale(g, enemy) });
            }
            g.s = JSON.parse(sv); g.ctl = ctl0; } }

        // penalización de artillería: para cada lado de aproximación con símbolo 'A', artillería propia en la aproximación opuesta y enemigo en el locale
        { const side = g.T.side, enemy = side === 'A' ? 'F' : 'A'; const art = g.s.pieces.find(p => p.t === 'A' && p.side === side && !p.dead), en = g.s.pieces.find(q => q.side === enemy && !q.dead);
          if (art && en) { const sv = JSON.stringify(g.s); for (const a of D.approaches) for (const [Mk, Lk] of [[a.a, a.b], [a.b, a.a]]) { g.s = JSON.parse(sv); const P = g.s.pieces.find(q => q.id === art.id), E = g.s.pieces.find(q => q.id === en.id); P.loc = Lk; P.pos = a.key; P.org = true; g.T.acted = {}; g.T.noAcross = {}; E.loc = Mk; E.pos = null; for (const q of g.s.pieces) if (q.side === enemy && q.id !== E.id) { q.loc = null; q.hold = 'XX'; }
              nOpt++; const e = expOpt(g, P), m = g.bombOptions(P.id); if (JSON.stringify(e) !== JSON.stringify(m)) B('B1 penalización de artillería', { key: a.key, M: Mk, oraculo: e, motor: m }); if ((a.sym[Mk] || []).includes('A') && m !== null) B('B1 penalización ignorada', { key: a.key, M: Mk }); } g.s = JSON.parse(sv); g.ctl = ctl0; } }
        g.s = JSON.parse(snap); g.ctl = ctl0;
      }
      const ai = g.s.side === 'A' ? A : F; await ai.playTurn(g); if (g.s.over) break; await g.endTurn();
    }
  }
  console.log(JSON.stringify({ artilleria_comprobadas: nOpt, completaciones_comprobadas: nCmp, efectos_simulados: nEff, discrepancias: bad.length, ejemplos: bad.slice(0, 6) }, null, 1)); process.exit(bad.length ? 1 : 0);
})();
