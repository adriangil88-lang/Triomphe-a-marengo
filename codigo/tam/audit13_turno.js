'use strict';
/* ORÁCULO 17 — FIN DE TURNO, MORAL Y VICTORIA (reglamento §16 limpieza de aproximaciones, §18 moral, §19 victoria), modelo independiente.
   A partir de un estado (real de partida IA vs IA, con moral comprometida, marcas de última entrada, transferencias y posiciones aleatorias) calcula el estado esperado tras endTurn y startTurn y lo compara con el motor:
   M1 limpieza de moral propia: pierde las fichas de un locale enemigo-ocupado o vacío con última entrada enemiga; M2 las fichas restantes de locales sin enemigos adyacentes vuelven a la reserva;
   M3 desmoralización (moral total ≤ 0, salvo la excepción austriaca del primer turno) termina la partida con victoria del otro; M4 Francia antes de las 16:00 (ronda < 10) puede devolver 1 ficha comprometida no transferida el turno anterior;
   M5 avance de reloj: A→F, F→A con ronda+1; tras la ronda 15 (21:00) gana A si ≥3 piezas austriacas al este de la línea, si no F; M6 al empezar el turno: ficha programada pasa a reserva (y se vacía la casilla) y las piezas propias en aproximación cuyo locale opuesto no tiene enemigos vuelven a reserva;
   M7 se anulan los bombardeos caducados al terminar turno. Uso: node audit13_turno.js [partidas] [semilla] */
const fs = require('fs'); const Game = require('./engine.js'); globalThis.TAMGame = Game; globalThis.window = globalThis;
const AIm = require('./ai.js'); const D = require('./data.json'); const params = JSON.parse(fs.readFileSync('shipped_params.json'));
const ADJ = {}; for (const a of D.approaches) { (ADJ[a.a] = ADJ[a.a] || new Set()).add(a.b); (ADJ[a.b] = ADJ[a.b] || new Set()).add(a.a); }
const EAST = new Set(D.locales.filter(l => l.east).map(l => l.id));
let seed = +process.argv[3] || 21; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const sum = o => Object.values(o).reduce((a, b) => a + b, 0), clone = x => JSON.parse(JSON.stringify(x));
function model(s0, pick) {
  const s = clone(s0), side = s.side, opp = side === 'A' ? 'F' : 'A'; const P = s.pieces.filter(p => !p.dead && p.loc != null);
  const occ = (L, sd) => P.some(p => p.loc === L && p.side === sd); const com = s.com[side]; const mor = sd => s.unc[sd] + sum(s.com[sd]);
  for (const p of s.pieces) if (!p.dead && p.side === side && p.bomb && p.bomb.turn <= s.round * 2 + (side === 'F' ? 1 : 0) - 2) p.bomb = null;                      // M7
  for (const k of Object.keys(com)) { const L = +k; if (!com[k]) continue; if (occ(L, opp) || (!occ(L, side) && s.lastEnter[L] === opp)) { delete com[k]; s.xfer[side][k] = 0; } }   // M1
  for (const k of Object.keys(com)) { const L = +k; if (!com[k]) continue; if (![...(ADJ[L] || [])].some(M => occ(M, opp))) { s.unc[side] += com[k]; delete com[k]; s.xfer[side][k] = 0; } }   // M2
  for (const sd of ['A', 'F']) if (mor(sd) <= 0 && !(sd === 'A' && s.round === 0 && s.side === 'A' && s.turnNo <= 1)) { s.over = { winner: sd === 'A' ? 'F' : 'A' }; return s; }  // M3
  if (side === 'F' && s.round < 10) { const el = Object.keys(com).filter(k => com[k] - (s.xfer[side][k] || 0) > 0).map(Number); const c = pick(el); if (c != null && c >= 0 && com[c]) { com[c]--; if (!com[c]) delete com[c]; s.unc.F++; } }   // M4
  s.xfer[side] = {};
  if (side === 'A') s.side = 'F'; else { s.side = 'A'; s.round++; }
  if (s.round > 15) { const east = P.filter(p => p.side === 'A' && EAST.has(p.loc)).length; s.over = { winner: east >= 3 ? 'A' : 'F' }; return s; }   // M5
  s.turnNo++; const ns = s.side, nopp = ns === 'A' ? 'F' : 'A'; const tk = (s.track[ns] || {})[s.round] || 0; if (tk) { s.unc[ns] += tk; s.track[ns][s.round] = 0; }   // M6
  for (const p of s.pieces) if (!p.dead && p.side === ns && p.loc != null && p.pos != null) { const a = D.approaches.find(x => x.key === p.pos); const M = a.a === p.loc ? a.b : a.a; if (!occ(M, nopp)) { p.pos = null; p.bomb = null; } }
  return s;
}
const view = s => ({ over: s.over ? s.over.winner : null, side: s.side, round: s.round, turnNo: s.turnNo, unc: s.unc, com: s.com, xfer: s.xfer, pieces: s.pieces.map(p => [p.id, p.loc, p.pos, !!p.dead, p.bomb ? p.bomb.turn : null]), track: s.track });
(async () => {
  const N = +process.argv[2] || 10; let cases = 0, bad = [], overs = 0, returns = 0;
  for (let gi = 0; gi < N; gi++) {
    const lv = ['hard', 'medium', 'easy'][gi % 3]; const A = new AIm.AI('A', params, { level: lv, learn: false }), F = new AIm.AI('F', params, { level: lv, learn: false });
    const g = Game.create(D, { seed: 9000 + gi }, { A, F }); let n = 0;
    while (!g.s.over && n++ < 40) {
      const ctl0 = g.ctl;
      for (let rep = 0; rep < 12; rep++) {
        const snap = JSON.stringify(g.s);
        if (rep) { const s = g.s, side = s.side; s.unc[side] = Math.floor(rnd() * 4); s.com[side] = {}; for (let i = 0; i < Math.floor(rnd() * 6); i++) { const L = D.locales[Math.floor(rnd() * D.locales.length)].id; s.com[side][L] = (s.com[side][L] || 0) + 1 + Math.floor(rnd() * 2); }
          s.xfer[side] = {}; for (const k in s.com[side]) if (rnd() < 0.3) s.xfer[side][k] = 1; if (rnd() < 0.2) s.unc[side === 'A' ? 'F' : 'A'] = 0; if (rnd() < 0.2) s.com[side === 'A' ? 'F' : 'A'] = {};
          for (const L of D.locales) if (rnd() < 0.4) s.lastEnter[L.id] = rnd() < 0.5 ? 'A' : 'F';
          for (const p of s.pieces) if (!p.dead && p.loc != null) { if (rnd() < 0.2) { p.loc = D.locales[Math.floor(rnd() * D.locales.length)].id; p.pos = null; } if (rnd() < 0.3) { const ks = D.approaches.filter(a => a.a === p.loc || a.b === p.loc); if (ks.length) p.pos = ks[Math.floor(rnd() * ks.length)].key; } if (p.bomb === null && p.t === 'A' && rnd() < 0.3) p.bomb = { turn: s.round * 2 + (s.side === 'F' ? 1 : 0) - Math.floor(rnd() * 4) }; }
          if (rep % 4 === 3) { s.round = 15; s.side = 'F'; } else if (rep % 4 === 2 && s.round < 14) { s.round = 9 + Math.floor(rnd() * 3); s.side = 'F'; } s.turnNo = Math.max(s.turnNo, 2); }
        const s0 = clone(g.s); let picked = null; const pick = el => { picked = el.length && rnd() < 0.8 ? el[Math.floor(rnd() * el.length)] : -1; return picked; };
        const exp = model(s0, el => { const c = pick(el); return c === -1 ? null : c; });
        g.ctl = { A: { decide: async req => req.type === 'returnMorale' ? [picked != null ? picked : -1] : null }, F: { decide: async req => req.type === 'returnMorale' ? [picked != null ? picked : -1] : null } };
        // el motor consulta al controlador después de calcular; para hacer coincidir la elección con la del modelo, se ofrece la misma elección por id
        const r = await g.endTurn(); cases++; if (exp.over) overs++; if (picked != null && picked >= 0) returns++;
        const ve = view(exp), vm = view(g.s); if (!r.ok) { /* canEndTurn: organizar a medias; no aplicable a este oráculo */ g.s = JSON.parse(snap); g.ctl = ctl0; continue; }
        for (const key of Object.keys(ve)) if (JSON.stringify(ve[key]) !== JSON.stringify(vm[key])) { bad.push({ game: gi, rep, round: s0.round, side: s0.side, campo: key, oraculo: ve[key], motor: vm[key] }); break; }
        g.s = JSON.parse(snap); g.ctl = ctl0;
      }

      // casos forzados de devolución de moral francesa (límite 16:00 = ronda 10; fichas transferidas el turno enemigo anterior no son elegibles)
      { const snap = JSON.stringify(g.s); const P = g.s.pieces.filter(p => !p.dead && p.loc != null); const occ = (L, sd) => P.some(p => p.loc === L && p.side === sd);
        const cand = D.locales.map(l => l.id).filter(L => !occ(L, 'A') && [...(ADJ[L] || [])].some(M => occ(M, 'A')));
        if (cand.length) for (const rd of [9, 10, 11]) for (const xf of [0, 1, 2]) {
          g.s = JSON.parse(snap); const s = g.s; s.side = 'F'; s.round = rd; s.turnNo = Math.max(s.turnNo, 3); s.com.F = { [cand[0]]: 2 }; s.lastEnter[cand[0]] = 'F'; s.xfer.F = xf ? { [cand[0]]: xf } : {}; s.unc.F = 1; s.unc.A = 3;
          const s0 = clone(s); const asked = []; const exp = model(s0, el => { return el.length ? el[0] : null; });
          const dec = async req => { if (req.type === 'returnMorale') { asked.push(req.options.map(o => o.id)); return [req.options[req.options.length - 1].id]; } return null; }; g.ctl = { A: { decide: dec }, F: { decide: dec } };
          const r = await g.endTurn(); cases++; const el = (rd < 10 && 2 - xf > 0) ? 1 : 0;
          if (!r.ok) { g.s = JSON.parse(snap); g.ctl = ctl0; continue; }
          if ((asked.length > 0) !== !!el) bad.push({ forzado: 'devolución ofrecida', ronda: rd, xfer: xf, ofrecida: asked.length > 0, esperada: !!el });
          const ret = (g.s.unc.F === 2 ? 1 : 0); if (ret !== el) bad.push({ forzado: 'devolución aplicada', ronda: rd, xfer: xf, unc: g.s.unc.F, esperada: el });
          g.s = JSON.parse(snap); g.ctl = ctl0; } }
      const ai = g.s.side === 'A' ? A : F; await ai.playTurn(g); if (g.s.over) break; await g.endTurn();
    }
  }
  console.log(JSON.stringify({ casos: cases, finales_de_partida: overs, devoluciones_francesas: returns, discrepancias: bad.length, ejemplos: bad.slice(0, 4) }, null, 1)); process.exit(bad.length ? 1 : 0);
})();
