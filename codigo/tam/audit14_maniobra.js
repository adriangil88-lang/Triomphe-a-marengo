'use strict';
/* ORÁCULO 18 — ATAQUE DE MANIOBRA y RETIRADA (reglamento §9 y §13), modelo independiente sobre escenarios aleatorios exhaustivos.
   Cada caso monta atacantes (1–3, infantería/caballería, desde reserva o desde la aproximación), defensores (aproximación 0–2, reserva 0–3, otra aproximación 0–1; I/C/A, fuerzas 1–3) y número de ataque previo por la aproximación.
   L1 legalidad (enemigo en el locale, no totalmente bloqueada, cabida del grupo, cavalry-obstructing exige infantería, no desorganizadas, órdenes≥1, veto de asalto perdido);
   R1 respuesta de la defensa solo desde reserva y como máximo tantas piezas como atacantes; B1 resultado: bloqueo total, o parcial con exactamente 1 atacante y primer ataque por esa aproximación;
   C1 moral comprometida si gana la defensa: 1, o 2 si aproximación ancha + varios atacantes + primer ataque; V1 si gana la defensa los atacantes permanecen (desde aproximación) o avanzan todos/ninguno (desde reserva);
   W1 si gana el atacante: todos los atacantes pasan a la reserva del locale atacado; ningún defensor queda allí; ninguno se retira al locale de origen del ataque ni a un locale ocupado por el atacante ni por encima de la capacidad;
   W2 reducciones de retirada: artillería eliminada; por aproximación, total de 1 (estrecha) o 2 (ancha) sobre no artillería; reserva: infantería 1 (o 2 si ancha y varios atacantes); caballería de reserva nunca; exceso ignorado;
   W3 conservación: la moral perdida por el defensor = puntos de fuerza perdidos (incluye eliminados sin destino); W4 si el defensor es austriaco, compromete 1 ficha en el locale por cada pieza que sale viva. Uso: node audit14_maniobra.js [casos] [semilla] */
const fs = require('fs'); const Game = require('./engine.js'); globalThis.TAMGame = Game; const D = require('./data.json');
const L = {}; for (const l of D.locales) L[l.id] = l; const AP = {}; for (const a of D.approaches) AP[a.key] = a;
const used0 = (() => { const g = Game.create(D, { seed: 1 }, {}); return new Set(g.s.pieces.filter(p => p.loc != null).map(p => p.loc)); })();
const free = D.approaches.filter(a => !used0.has(a.a) && !used0.has(a.b));
let seed = +process.argv[3] || 31; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const sumS = ps => ps.reduce((a, p) => a + (p.dead ? 0 : p.s), 0); const mor = (s, sd) => s.unc[sd] + Object.values(s.com[sd]).reduce((a, b) => a + b, 0);
(async () => {
  const N = +process.argv[2] || 600; const bad = []; const B = (t, x) => bad.push(Object.assign({ tipo: t }, x)); let legal = 0, ilegal = 0, win = 0, lose = 0, retr = 0;
  for (let i = 0; i < N; i++) {
    const a = free[ri(0, free.length - 1)], flip = rnd() < 0.5, La = flip ? a.b : a.a, Ld = flip ? a.a : a.b, key = a.key, wide = !!a.wide;
    const side = rnd() < 0.5 ? 'A' : 'F', opp = side === 'A' ? 'F' : 'A'; const advanceChoice = rnd() < 0.5 ? 1 : 0; let respond = rnd(), picksWanted = ri(0, 4);
    const asked = []; const dec = async req => { asked.push(req.type);
      if (req.type === 'defResponse') return req.options.slice(0, picksWanted).map(o => o.id); if (req.type === 'advance') return [advanceChoice];
      if (req.type === 'retreatReduce' || req.type === 'retreatWho' || req.type === 'retreatDest') return [req.options[ri(0, req.options.length - 1)].id]; return null; };
    const ctl = { decide: dec }; const g = Game.create(D, { seed: 5 + i }, { A: ctl, F: ctl }); g.s.round = 2; g.s.side = side; g.startTurn(); g.T.cmds = rnd() < 0.08 ? 0 : ri(1, 3); const s = g.s;
    const mk = (sd, t, st, loc, pos, org = true) => { const p = [t, 'I', 'C'].map(tt => s.pieces.find(q => q.side === sd && q.t === tt && q.hold && !q.used)).find(Boolean); p.used = true; p.hold = null; p.loc = loc; p.pos = pos; p.s = st; p.max = Math.max(st, p.max); p.org = org; return p; };
    const nAtk = ri(1, 3), fromApp = rnd() < 0.35; const atk = []; for (let k = 0; k < nAtk; k++) atk.push(mk(side, rnd() < 0.5 ? 'I' : 'C', ri(1, 3), La, fromApp ? key : null, !(side === 'F' && rnd() < 0.1)));
    const nA = ri(0, 2), nR = ri(0, 3), nO = ri(0, 1); const def = []; const dt = () => ['I', 'C', 'A'][ri(0, 2)];
    for (let k = 0; k < nA; k++) def.push(mk(opp, dt(), ri(1, 3), Ld, key)); for (let k = 0; k < nR; k++) def.push(mk(opp, dt(), ri(1, 3), Ld, null));
    const other = D.approaches.find(x => (x.a === Ld || x.b === Ld) && x.key !== key); if (other) for (let k = 0; k < nO; k++) def.push(mk(opp, dt(), ri(1, 3), Ld, other.key));
    s.unc[opp] = 40; s.unc[side] = 40; const first = rnd() < 0.5; if (!first) g.T.man[key] = 1; if (rnd() < 0.08) g.T.noAcross[key] = true;
    const ids = atk.map(p => p.id), cmds0 = g.T.cmds;
    // --- L1 legalidad esperada
    const defAll = def.filter(p => !p.dead), blockers0 = defAll.filter(p => p.pos === key).length, need = wide ? 2 : 1;
    const obstructed = (a.sym[Ld] || []).includes('O');
    let eLegal = defAll.length > 0 && blockers0 < need && L[Ld].cap >= nAtk && cmds0 >= 1 && !g.T.noAcross[key] && !(obstructed && !atk.some(p => p.t === 'I')) && !(side === 'F' && atk.some(p => !p.org)) && !g.lockedFor(side).has(Ld);
    const opts = g.maneuverOptions(ids); const mLegal = opts.some(o => o.key === key); if (eLegal !== mLegal) B('L1', { caso: i, eLegal, mLegal, nAtk, blockers0, need, cap: L[Ld].cap, cmds0, obstructed, fromApp });
    if (!eLegal && !mLegal) { ilegal++; continue; } if (!mLegal) continue; legal++;
    // modelo previo al resultado
    const resv = defAll.filter(p => p.pos == null).map(p => p.id); let picks = []; const canBlockOpp = !(opp === 'F' && s.round === 0);
        const defBefore = def.map(p => ({ id: p.id, s: p.s, t: p.t, pos: p.pos })), iniS = sumS(def), morBefore = mor(s, opp), morAtk = mor(s, side);
    let offered = null; const dec0 = ctl.decide; ctl.decide = async req => { if (req.type === 'defResponse') { offered = req.options.map(o => o.id); picks = offered.slice(0, picksWanted).slice(0, nAtk); if (req.max !== Math.min(nAtk, offered.length)) B('R1 máximo ofrecido', { caso: i, max: req.max }); } return dec0(req); };
    if (process.env.DBG && +process.env.DBG === i) console.log('PRE', JSON.stringify(defBefore), 'unc', s.unc, 'com', s.com, 'pieces on Ld', s.pieces.filter(q => q.loc === Ld).map(q => [q.id, q.side, q.t, q.s, q.pos]));
    const r = await g.maneuverAttack(ids, key); ctl.decide = dec0; if (process.env.DBG && +process.env.DBG === i) { console.log('DEBUG', i, JSON.stringify({ side, La, Ld, key, wide, nAtk, fromApp, first, picksWanted, atk: atk.map(p => [p.id, p.t, p.s, p.loc, p.pos, p.dead]), def: def.map(p => [p.id, p.t, p.s, p.loc, p.pos, p.dead]), over: s.over, log: s.log.slice(-12).map(x => x.t) })); } const blockers = blockers0 + picks.length; const eBlocked = blockers >= need || (blockers > 0 && nAtk === 1 && first);
    if (offered && JSON.stringify(offered.slice().sort((x, y) => x - y)) !== JSON.stringify(resv.slice().sort((x, y) => x - y))) B('R1 candidatos', { caso: i, offered, resv }); if (!r.ok) { B('L1 acción rechazada', { caso: i, r }); continue; }
    if (g.T.cmds !== cmds0 - 1) B('L1 coste', { caso: i, cmds: g.T.cmds }); if (!asked.includes('defResponse') !== (fromApp || resv.length === 0 || !canBlockOpp)) B('R1 pregunta', { caso: i, asked, fromApp, resv: resv.length });
    if ((g.T.man[key] || 0) !== (first ? 1 : 2)) B('B1 contador', { caso: i, man: g.T.man[key] });
    if (eBlocked) { lose++;
      const k = (wide && nAtk > 1 && first) ? 2 : 1; if ((s.com[opp][Ld] || 0) !== k || mor(s, opp) !== morBefore) B('C1', { caso: i, com: s.com[opp][Ld] || 0, esperado: k, moral: mor(s, opp), antes: morBefore });
      for (const d of defBefore) { const q = s.pieces.find(x => x.id === d.id); const exp = picks.includes(d.id) ? key : d.pos; if (q.loc !== Ld || q.pos !== exp || q.s !== d.s) B('R1 defensor movido/alterado', { caso: i, id: d.id, pos: q.pos, exp }); }
      for (const p of atk) { const adv = !fromApp && advanceChoice === 1 && !(side === 'F' && s.round === 0); const expPos = fromApp ? key : adv ? key : null; if (p.loc !== La || p.pos !== expPos) B('V1', { caso: i, id: p.id, pos: p.pos, expPos, fromApp }); }
      if (!fromApp && !asked.includes('advance')) B('V1 sin pregunta de avance', { caso: i });
    } else { win++; for (const d of defBefore) if (picks.includes(d.id)) d.pos = key;
      const att = atk.filter(p => !p.dead); for (const p of att) if (p.loc !== Ld || p.pos !== null) B('W1 atacante', { caso: i, id: p.id, loc: p.loc, pos: p.pos });
      // reducciones esperadas de la retirada (paso 1)
      const live = def.map(p => p); const post = new Map(defBefore.map(d => [d.id, d])); let red = 0;
      const art = defBefore.filter(d => d.t === 'A').reduce((x, d) => x + d.s, 0); red += art;
      const apps = new Map(); for (const d of defBefore) if (d.t !== 'A') { const pp = d.pos === null ? null : d.pos; if (pp !== null) apps.set(pp, (apps.get(pp) || 0) + d.s); }
      for (const [k2, pts] of apps) red += Math.min(AP[k2].wide ? 2 : 1, pts);
      const resI = defBefore.filter(d => d.t === 'I' && d.pos === null).reduce((x, d) => x + d.s, 0); red += Math.min((wide && nAtk > 1) ? 2 : 1, resI);
      for (const d of defBefore) if (d.t === 'C' && d.pos === null) { const q = s.pieces.find(x => x.id === d.id); if (!q.dead && q.s !== d.s) B('W2 caballería de reserva reducida', { caso: i, id: d.id, antes: d.s, ahora: q.s }); }
      const finS = sumS(def), lost = iniS - finS; if (lost < red) B('W2 menos reducciones de las debidas', { caso: i, lost, red });
      const moralLost = morBefore - mor(s, opp) + (s.com[opp][Ld] || 0) * 0; const retreated = def.filter(p => !p.dead);
      // W3 conservación: moral perdida = fuerza perdida (la moral comprometida de retirada austriaca no baja el total, solo cambia de casilla)
      if (moralLost !== lost) B('W3 conservación moral/fuerza', { caso: i, moralLost, lost, red });
      for (const p of retreated) { if (p.loc === Ld || p.loc === La) B('W1 defensor en locale prohibido', { caso: i, id: p.id, loc: p.loc, Ld, La }); else { const adj = D.approaches.some(x => (x.a === Ld && x.b === p.loc) || (x.b === Ld && x.a === p.loc)); if (!adj) B('W1 retirada no adyacente', { caso: i, id: p.id, loc: p.loc }); if (p.pos !== null) B('W1 retirada a posición', { caso: i, id: p.id, pos: p.pos }); if (s.pieces.some(q => !q.dead && q.side === side && q.loc === p.loc)) B('W1 retirada a locale con atacante', { caso: i, loc: p.loc });
        if (s.pieces.filter(q => !q.dead && q.side === opp && q.loc === p.loc).length > L[p.loc].cap) B('W1 capacidad', { caso: i, loc: p.loc }); } }
      if (side === 'F') { const n = retreated.length; if ((s.com.A[Ld] || 0) !== n) B('W4 moral comprometida austriaca', { caso: i, com: s.com.A[Ld] || 0, esperado: n }); }
      else if (Object.keys(s.com.F).length) B('W4 francesa no compromete por retirada', { caso: i, com: s.com.F }); retr += retreated.length;
      if (mor(s, side) !== morAtk) B('W3 el atacante no pierde moral', { caso: i });
    }
  }
  console.log(JSON.stringify({ casos: N, legales: legal, ilegales: ilegal, defensa_gana: lose, atacante_gana: win, piezas_retiradas: retr, discrepancias: bad.length, ejemplos: bad.slice(0, 6) }, null, 1)); process.exit(bad.length ? 1 : 0);
})();
