'use strict';
/* ORÁCULO 20 — ATAQUE DE CABALLERÍA POR CARRETERA (reglamento §8, marcha con ataque): propiedades de los caminos con ataque que ofrece roadPaths, que audit10 excluía:
   P1 forma: solo caballería organizada; el último paso es un cruce hacia un locale con enemigo, no bloqueado; ningún otro paso es ataque; dest = ese locale; atk lista aproximaciones entre ambos locales.
   P2 un cruce por el que ya se atacó este turno (T.roadAtk) no vuelve a ofrecer ataque: al marcarlo desaparecen exactamente los caminos de ataque cuyo último cruce es ese y no cambia ningún otro.
   P5 clave de ataque pedida: si es una de las ofrecidas se usa; si no es válida o falta se usa la primera.
   P3 una pieza no caballería o desorganizada no tiene caminos de ataque. P4 si el destino no tiene enemigo o está bloqueado (lockedFor) no hay ataque. Uso: node audit20_ataque_carretera.js [partidas] [semilla] */
const fs = require('fs'); const Game = require('./engine.js'); globalThis.TAMGame = Game; globalThis.window = globalThis;
const AIm = require('./ai.js'); const D = require('./data.json'); const params = JSON.parse(fs.readFileSync('shipped_params.json'));
let seed = +process.argv[3] || 91; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
(async () => {
  const N = +process.argv[2] || 12; let states = 0, atkPaths = 0, bad = [], checks = 0; const B = (t, x) => { if (bad.length < 20) bad.push(Object.assign({ tipo: t }, x)); else bad.push(0); };
  for (let gi = 0; gi < N; gi++) {
    const lv = ['hard', 'medium', 'easy'][gi % 3]; const A = new AIm.AI('A', params, { level: lv, learn: false }), F = new AIm.AI('F', params, { level: lv, learn: false });
    const g = Game.create(D, { seed: 6000 + gi }, { A, F }); let n = 0;
    while (!g.s.over && n++ < 40) {
      for (let rep = 0; rep < 2; rep++) {
        states++; const cm = g.T.cmds; g.T.roadAtk = {}; if (rep) g.T.cmds = 3;
        const side = g.s.side, opp = side === 'A' ? 'F' : 'A'; const locked = g.lockedFor(side);
        for (const p of g.s.pieces) {
          if (p.dead || p.side !== side) continue; const paths = g.roadPaths(p.id); const atk = paths.filter(r => r.atk);
          if (p.t !== 'C' || !p.org) { if (atk.length) B('P3 sin derecho a atacar', { pieza: p.id, t: p.t, org: p.org }); continue; }
          for (const r of atk) {
            atkPaths++; checks++; const last = r.steps[r.steps.length - 1];
            if (!last.atk) B('P1 último paso no es ataque', { pieza: p.id });
            if (r.steps.slice(0, -1).some(s => s !== 'W' && s.atk)) B('P1 ataque intermedio', { pieza: p.id });
            if (r.dest !== last.to) B('P1 dest != locale atacado', { pieza: p.id });
            if (!g.occ(last.to, opp)) B('P4 ataque a locale sin enemigo', { pieza: p.id, to: last.to });
            if (locked.has(last.to)) B('P4 ataque a locale bloqueado', { pieza: p.id, to: last.to });
            const cx = D.crossings.find(c => c.id === last.c); if (!cx || !((cx.a === last.from && cx.b === last.to) || (cx.b === last.from && cx.a === last.to))) B('P1 cruce no une los locales', { pieza: p.id, c: last.c });
            if (!r.atk.length) B('P1 sin aproximaciones de ataque', { pieza: p.id });
          }
          // P5 la clave de ataque elegida se respeta si es una de las ofrecidas; si no, se usa la primera
          for (const r of atk) { if (rnd() > 0.25) continue;
            for (const k of r.atk.concat(['zz', null])) {
              const snap = JSON.stringify(g.s), c0 = g.T.cmds; g.T.cmds = Math.max(g.T.cmds, 3); const n0 = g.s.log.length; let res;
              try { res = await g.roadMarch(p.id, r.steps, k == null ? undefined : k); } catch (e) { B('P5 excepción', { pieza: p.id, e: String(e).slice(0, 80) }); }
              const exp = k != null && r.atk.includes(k) ? k : r.atk[0]; const line = g.s.log.slice(n0).find(l => /ataque de maniobra/.test(l.t)); checks++;
              if (res && res.ok && line && !line.t.includes('(aprox. ' + exp + ')')) B('P5 clave de ataque', { pieza: p.id, pedida: k, esperada: exp, linea: line.t.slice(-60) });
              g.s = JSON.parse(snap); g.T.cmds = c0;
            } }
          // P2
          const sig = r => JSON.stringify(r.steps.map(s => s === 'W' ? 'W' : s.c));
          const before = new Map(atk.map(r => [sig(r), r])); const crossings = new Set(atk.map(r => r.steps[r.steps.length - 1].c));
          for (const c of crossings) {
            g.T.roadAtk[c] = true; checks++; const after = g.roadPaths(p.id).filter(r => r.atk); const as = new Set(after.map(sig));
            for (const [k, r] of before) { const lc = r.steps[r.steps.length - 1].c; if (lc === c && as.has(k)) B('P2 ataque por cruce ya usado', { pieza: p.id, c }); if (lc !== c && !as.has(k)) B('P2 desaparece un ataque por otro cruce', { pieza: p.id, c, k }); }
            for (const k of as) if (!before.has(k)) B('P2 aparece un ataque nuevo', { pieza: p.id, c, k });
            delete g.T.roadAtk[c];
          }
        }
        g.T.cmds = cm; g.T.roadAtk = {};
      }
      const ai = g.s.side === 'A' ? A : F; await ai.playTurn(g); if (g.s.over) break; await g.endTurn();
    }
  }
  console.log(JSON.stringify({ estados: states, caminos_de_ataque: atkPaths, comprobaciones: checks, discrepancias: bad.length, ejemplos: bad.slice(0, 5) }, null, 1)); process.exit(bad.length || atkPaths < 20 ? 1 : 0);
})();
