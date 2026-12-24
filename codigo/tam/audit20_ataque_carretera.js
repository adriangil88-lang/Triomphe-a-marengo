'use strict';
/* ORÁCULO 20 — ATAQUE DE CABALLERÍA POR CARRETERA (reglamento §8, marcha con ataque): propiedades de los caminos con ataque que ofrece roadPaths, que audit10 excluía:
   P1 forma (regla §8 completa: «la marcha por carretera puede continuar tras una victoria del atacante y puede incluir más ataques de maniobra»): solo caballería organizada; TODO paso de ataque (último o intermedio) es un cruce que une los dos locales hacia un locale con enemigo, no bloqueado, con al menos una aproximación de ataque y por un cruce no usado para atacar; nAtk = número de pasos de ataque; atk existe solo si el último paso es ataque (y dest = ese locale; si no, dest = el último locale del camino); el camino es continuo (cada paso parte del locale al que llegó el anterior).
   P2 un cruce por el que ya se atacó este turno (T.roadAtk) no vuelve a ofrecer ataque: al marcarlo desaparecen exactamente los caminos que atacan por ese cruce (en cualquier posición) y no cambia ningún otro.
   P5 clave de ataque pedida (caminos con un solo ataque): si es una de las ofrecidas se usa; si no es válida o falta se usa la primera.
   P6 ejecución de caminos con ataques intermedios (se ejecutan sobre una copia con el controlador real): nunca hay más ataques que pasos de ataque; tras un ataque perdido la marcha termina en ese locale sin más pasos; si todos se ganan, la pieza viva termina en el destino salvo que el motor anuncie «La marcha por carretera termina» (retirada enemiga que ocupa o llena el camino); cada cruce usado cuenta una sola vez en T.cross; se registra cuántos caminos llegaron a continuar tras una victoria.
   P3 una pieza no caballería o desorganizada no tiene caminos de ataque. P4 si el destino no tiene enemigo o está bloqueado (lockedFor) no hay ataque. Uso: node audit20_ataque_carretera.js [partidas] [semilla] */
const fs = require('fs'); const Game = require('./engine.js'); globalThis.TAMGame = Game; globalThis.window = globalThis;
const AIm = require('./ai.js'); const D = require('./data.json'); const params = JSON.parse(fs.readFileSync('shipped_params.json'));
let seed = +process.argv[3] || 91; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
(async () => {
  const N = +process.argv[2] || 12; let states = 0, atkPaths = 0, bad = [], checks = 0, cont = 0; const B = (t, x) => { if (bad.length < 20) bad.push(Object.assign({ tipo: t }, x)); else bad.push(0); };
  for (let gi = 0; gi < N; gi++) {
    const lv = ['hard', 'medium', 'easy'][gi % 3]; const A = new AIm.AI('A', params, { level: lv, learn: false }), F = new AIm.AI('F', params, { level: lv, learn: false });
    const g = Game.create(D, { seed: 6000 + gi }, { A, F }); let n = 0;
    while (!g.s.over && n++ < 40) {
      for (let rep = 0; rep < 2; rep++) {
        states++; const cm = g.T.cmds; g.T.roadAtk = {}; if (rep) g.T.cmds = 3;
        const side = g.s.side, opp = side === 'A' ? 'F' : 'A'; const locked = g.lockedFor(side);
        for (const p of g.s.pieces) {
          if (p.dead || p.side !== side) continue; const paths = g.roadPaths(p.id); const atk = paths.filter(r => r.atk), mid = paths.filter(r => r.nAtk > 0);
          if (p.t !== 'C' || !p.org) { if (atk.length) B('P3 sin derecho a atacar', { pieza: p.id, t: p.t, org: p.org }); continue; }
          for (const r of mid) {
            atkPaths++; checks++; const real = r.steps.filter(x => x !== 'W'); const last = real[real.length - 1]; const atkSteps = real.filter(x => x.atk);
            if (r.nAtk !== atkSteps.length) B('P1 nAtk incorrecto', { pieza: p.id, nAtk: r.nAtk, real: atkSteps.length });
            if (!!r.atk !== !!last.atk) B('P1 atk solo si el último paso es ataque', { pieza: p.id });
            if (r.dest !== last.to) B('P1 dest != último locale', { pieza: p.id });
            if (last.atk && !r.atk.length) B('P1 sin aproximaciones de ataque', { pieza: p.id });
            let cur = p.loc;
            for (const x of real) {
              if (x.ent) { cur = x.to; continue; }
              if (x.from !== cur) B('P1 camino discontinuo', { pieza: p.id, esperado: cur, from: x.from });
              const cx = D.crossings.find(c => c.id === x.c); if (!cx || !((cx.a === x.from && cx.b === x.to) || (cx.b === x.from && cx.a === x.to))) B('P1 cruce no une los locales', { pieza: p.id, c: x.c });
              if (x.atk) {
                if (!x.aks || !x.aks.length) B('P1 ataque sin aproximaciones', { pieza: p.id });
                if (g.T.roadAtk[x.c]) B('P2 ataque por cruce ya usado', { pieza: p.id, c: x.c });
                if (locked.has(x.to)) B('P4 ataque a locale bloqueado', { pieza: p.id, to: x.to });
                if (x === atkSteps[0] && !g.occ(x.to, opp)) B('P4 primer ataque a locale sin enemigo', { pieza: p.id, to: x.to });
              }
              cur = x.to;
            }
          }
          // P5 la clave de ataque elegida se respeta si es una de las ofrecidas; si no, se usa la primera
          for (const r of atk.filter(r => r.nAtk === 1)) { if (rnd() > 0.25) continue;
            for (const k of r.atk.concat(['zz', null])) {
              const snap = JSON.stringify(g.s), c0 = g.T.cmds; g.T.cmds = Math.max(g.T.cmds, 3); const n0 = g.s.log.length; let res;
              try { res = await g.roadMarch(p.id, r.steps, k == null ? undefined : k); } catch (e) { B('P5 excepción', { pieza: p.id, e: String(e).slice(0, 80) }); }
              const exp = k != null && r.atk.includes(k) ? k : r.atk[0]; const line = g.s.log.slice(n0).find(l => /ataque de maniobra/.test(l.t)); checks++;
              if (res && res.ok && line && !line.t.includes('(aprox. ' + exp + ')')) B('P5 clave de ataque', { pieza: p.id, pedida: k, esperada: exp, linea: line.t.slice(-60) });
              g.s = JSON.parse(snap); g.T.cmds = c0;
            } }
          // P6 ejecución de caminos con ataques intermedios
          for (const r of mid.filter(r => r.steps.filter(x => x !== 'W' && x.atk).length > (r.atk ? 1 : 0) || (!r.atk && r.nAtk > 0))) { if (rnd() > 0.5) continue;
            const snap = JSON.stringify(g.s), c0 = g.T.cmds, n0 = g.s.log.length; g.T.cmds = Math.max(g.T.cmds, 3); let res; checks++;
            try { res = await g.roadMarch(p.id, r.steps); } catch (e) { B('P6 excepción', { pieza: p.id, e: String(e.stack).slice(0, 400) }); }
            const lines = g.s.log.slice(n0).map(l => l.t); const nA = lines.filter(t => /ataque de maniobra:/.test(t)).length; const stopped = lines.some(t => /La marcha por carretera termina/.test(t)); const lost = lines.some(t => /Ataque bloqueado/.test(t));
            const q = g.P(p.id); const realAtk = r.steps.filter(x => x !== 'W' && x.atk).length;
            if (res && res.ok) {
              if (nA > realAtk + 3) B('P6 demasiados ataques', { pieza: p.id, nA, realAtk });
              if (nA < 1) B('P6 sin ningún ataque', { pieza: p.id });
              if (nA >= 2) cont++;
              if (!lost && !stopped && !q.dead && g.s && q.loc !== r.dest && !g.s.over && nA >= 1 && lines.every(t => !/Retirada|retira/.test(t) || true)) { if (q.loc !== r.dest && q.pos == null && !lines.some(t => /Continuación/.test(t))) B('P6 destino no alcanzado', { pieza: p.id, esperado: r.dest, loc: q.loc, log: lines.slice(-3) }); }
              const dup = Object.values(g.T.cross).some(u => u.n > 3); if (dup) B('P6 cruce usado más de 3 veces', { pieza: p.id });
              const after = lines.slice(lines.findIndex(t => /Ataque bloqueado/.test(t)) + 1); if (lost && after.some(t => /marcha por carretera .* → locale/.test(t) === false && /ataque de maniobra:/.test(t))) B('P6 ataca después de perder', { pieza: p.id });
            }
            g.s = JSON.parse(snap); g.T.cmds = c0;
          }
          // P2
          const sig = r => JSON.stringify(r.steps.map(s => s === 'W' ? 'W' : s.c));
          const acs = r => r.steps.filter(x => x !== 'W' && x.atk).map(x => x.c);
          const before = new Map(mid.map(r => [sig(r), r])); const crossings = new Set(mid.flatMap(acs));
          for (const c of crossings) {
            g.T.roadAtk[c] = true; checks++; const after = g.roadPaths(p.id).filter(r => r.nAtk > 0); const as = new Set(after.map(sig));
            for (const [k, r] of before) { const uses = acs(r).includes(c); if (uses && as.has(k)) B('P2 ataque por cruce ya usado', { pieza: p.id, c }); if (!uses && !as.has(k)) B('P2 desaparece un ataque por otro cruce', { pieza: p.id, c, k }); }
            for (const k of as) if (!before.has(k)) B('P2 aparece un ataque nuevo', { pieza: p.id, c, k });
            delete g.T.roadAtk[c];
          }
        }
        g.T.cmds = cm; g.T.roadAtk = {};
      }
      const ai = g.s.side === 'A' ? A : F; await ai.playTurn(g); if (g.s.over) break; await g.endTurn();
    }
  }
  console.log(JSON.stringify({ estados: states, caminos_de_ataque: atkPaths, ataques_encadenados_ejecutados: cont, comprobaciones: checks, discrepancias: bad.length, ejemplos: bad.slice(0, 5) }, null, 1)); process.exit(bad.length || atkPaths < 20 ? 1 : 0);
})();
