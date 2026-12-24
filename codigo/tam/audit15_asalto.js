'use strict';
/* ORÁCULO 19 — ASALTO (reglamento §11), modelo independiente sobre escenarios aleatorios.
   Monta atacantes en la aproximación de ataque (1–4 piezas I/C/A, fuerzas 1–3) y defensores en la aproximación de defensa (1–4) y reserva; el controlador decide al azar (incluidas selecciones inválidas) y el modelo
   re-deriva las normas de selección y el resultado:
   S1 líderes defensores (0–1/2, mismo tipo, sin artillería, sin caballería si la aproximación obstruye); S2 piezas y líderes atacantes (≤3 piezas, 1 o 1–2 líderes del mismo tipo, fuerza ≥2, no artillería ni caballería si obstruye; sin líder válido se usa el mejor candidato);
   S3 defensa de artillería solo si hay artillería defensora que no lidera, no declaró/completó bombardeo en el turno previo del defensor y no hay penalización de artillería en la aproximación de ataque (y cuesta 1 reducción a un líder atacante);
   S4 contraataque (piezas no líderes de fuerza ≥2 no artillería, mismo tipo, sin caballería si obstruye; ≤1 estrecha / ≤2 ancha) con tantas reducciones como líderes atacantes, repartidas lo más igual posible;
   R1 resultado = fuerza de líderes atacantes − penalizaciones del tipo del líder − fuerza de líderes defensores − fuerza de contraatacantes; gana el atacante solo si > 0;
   R2 reducciones: cada bando sufre una por líder enemigo; el atacante una más por cada caballería contraatacante viva; si el atacante pierde y −resultado ≥ fuerza actual de sus líderes, +1 (un líder) o +2 (dos);
   R3 reparto: primero a líderes lo más igual posible, el resto a otras piezas de asalto, el exceso se ignora; M1 moral: el perdedor pierde una por reducción (+ artillería/contraataque diferidos), el ganador ninguna;
   C1 si gana el atacante: los supervivientes pasan a la reserva del locale, la defensa se retira y la entrada por carretera queda vedada; si gana el defensor: veto de marcha/ataque por esa aproximación y compromete 1 ficha por líder defensor y por contraatacante. Uso: node audit15_asalto.js [casos] [semilla] */
const fs = require('fs'); const Game = require('./engine.js'); globalThis.TAMGame = Game; const D = require('./data.json');
const L = {}; for (const l of D.locales) L[l.id] = l; const AP = {}; for (const a of D.approaches) AP[a.key] = a;
const used0 = (() => { const g = Game.create(D, { seed: 1 }, {}); return new Set(g.s.pieces.filter(p => p.loc != null).map(p => p.loc)); })();
const free = D.approaches.filter(a => !used0.has(a.a) && !used0.has(a.b));
let seed = +process.argv[3] || 41; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const mor = (s, sd) => s.unc[sd] + Object.values(s.com[sd]).reduce((a, b) => a + b, 0);
const sub = (arr, k) => { const c = arr.slice(); const out = []; while (out.length < k && c.length) out.push(c.splice(ri(0, c.length - 1), 1)[0]); return out; };
(async () => {
  const N = +process.argv[2] || 600; const bad = []; const B = (t, x) => bad.push(Object.assign({ tipo: t }, x)); let ok = 0, awin = 0, dwin = 0, arts = 0, ctr = 0, ill = 0;
  for (let i = 0; i < N; i++) {
    const wideL = free.filter(x => x.wide); const a = (rnd() < 0.5 && wideL.length) ? wideL[ri(0, wideL.length - 1)] : free[ri(0, free.length - 1)], flip = rnd() < 0.5, La = flip ? a.b : a.a, Ld = flip ? a.a : a.b, key = a.key, wide = !!a.wide;
    const side = rnd() < 0.5 ? 'A' : 'F', opp = side === 'A' ? 'F' : 'A'; const obstruct = (a.sym[Ld] || []).includes('O'); const maxL = wide ? 2 : 1;
    const forced = rnd() < 0.25 && wide && !obstruct; const dec = {}; const asked = {};
    const ctl = { decide: async req => { asked[req.type] = req; const t = req.type;
      if (t === 'defLeaders') { dec.dl = forced ? req.options.map(o => o.id).slice(0, 2) : sub(req.options.map(o => o.id), ri(0, 3)); return dec.dl; }
      if (t === 'atkPieces') { const ids = req.options.map(o => o.id); dec.ap = forced ? ids.slice(0, 3) : sub(ids, ri(1, 4)); const eli = req.options.filter(o => o.canLead).map(o => o.id); dec.al = forced ? eli.slice(0, 2) : sub(dec.ap.filter(x => rnd() < 0.8 || eli.includes(x)), ri(0, 3)); return { pieces: dec.ap, leaders: dec.al }; }
      if (t === 'artDefense') { dec.art = req.options.length > 1 && rnd() < 0.7 ? req.options[ri(1, req.options.length - 1)].id : -1; return [dec.art]; }
      if (t === 'artTarget') { dec.tgt = req.options[ri(0, req.options.length - 1)].id; return [dec.tgt]; }
      if (t === 'counter') { dec.ca = sub(req.options.map(o => o.id), ri(0, 3)); return dec.ca; }
      if (t === 'oddReduce') { dec.odd = req.options[ri(0, req.options.length - 1)].id; return [dec.odd]; }
      if (t === 'assaultReduce' || t.startsWith('retreat')) return [req.options[ri(0, req.options.length - 1)].id]; return null; } };
    const g = Game.create(D, { seed: 5 + i }, { A: ctl, F: ctl }); g.s.round = rnd() < 0.5 ? 2 : 3; g.s.side = side; g.startTurn(); g.T.cmds = rnd() < 0.08 ? 0 : ri(1, 3); const s = g.s; const idx = g.turnIdx();
    const mk = (sd, t, st, loc, pos, org = true) => { const p = [t, 'I', 'C'].map(tt => s.pieces.find(q => q.side === sd && q.t === tt && q.hold && !q.used)).find(Boolean); p.used = true; p.hold = null; p.loc = loc; p.pos = pos; p.s = st; p.max = Math.max(st, p.max); p.org = org; return p; };
    const nAt = forced ? 3 : ri(1, 4); const atk = []; for (let k = 0; k < nAt; k++) atk.push(mk(side, forced ? 'I' : ['I', 'I', 'C', 'A'][ri(0, 3)], forced ? ri(2, 3) : ri(1, 3), La, key, !(side === 'F' && rnd() < 0.07)));
    for (const p of atk) if (rnd() < 0.15) g.T.acted[p.id] = true;
    const nD = forced ? 4 : ri(0, 4), nR = ri(0, 2); const def = []; for (let k = 0; k < nD; k++) def.push(mk(opp, forced ? 'I' : ['I', 'I', 'C', 'A'][ri(0, 3)], forced ? 3 : ri(1, 3), Ld, key)); for (let k = 0; k < nR; k++) def.push(mk(opp, ['I', 'C'][ri(0, 1)], ri(1, 3), Ld, null));
    for (const p of def) if (p.t === 'A' && rnd() < 0.3) p.bombTurn = idx - 1; if (rnd() < 0.08) g.T.noAcross[key] = true;
    s.unc[opp] = 60; s.unc[side] = 60;
    // legalidad (assaultOptions)
    const eli0 = atk.filter(p => p.s >= 2 && p.t !== 'A' && !(obstruct && p.t === 'C'));
    const eLegal = g.T.cmds >= 1 && !(side === 'F' && s.round === 0) && !(side === 'F' && atk.some(p => !p.org)) && !g.T.noAcross[key] && def.some(p => p.pos === key) && !g.lockedFor(side).has(Ld) && eli0.length > 0;
    const grpA = atk.filter(p => !g.T.acted[p.id]).slice(0, 3); if (!grpA.length) { ill++; continue; } const ids = grpA.map(p => p.id); const mOpt = g.assaultOptions(ids); const mLegal = !!mOpt;
    // assaultOptions valida el grupo de ≤3; la legalidad del grupo depende de sus tres primeras piezas
    const grp = grpA; const eLegalG = g.T.cmds >= 1 && !(side === 'F' && grp.some(p => !p.org)) && !g.T.noAcross[key] && def.some(p => p.pos === key) && !g.lockedFor(side).has(Ld) && grp.some(p => p.s >= 2 && p.t !== 'A' && !(obstruct && p.t === 'C')) && !(side === 'F' && s.round === 0);
    if (eLegalG !== mLegal) B('L1 legalidad', { caso: i, eLegalG, mLegal, cmds: g.T.cmds }); if (!eLegalG) { ill++; continue; }
    const actedPre = new Set(Object.keys(g.T.acted).map(Number));
    const before = new Map(s.pieces.map(p => [p.id, { s: p.s, dead: p.dead, loc: p.loc, pos: p.pos, t: p.t }])); const morD0 = mor(s, opp), morA0 = mor(s, side), cmds0 = g.T.cmds;
    const defApp = def.filter(p => p.pos === key).map(p => p.id).sort((x, y) => x - y);
    const r = await g.assault(key, La); if (!r.ok) { if (!asked.atkPieces) { /* Ninguna pieza puede liderar con el grupo completo del pool */ } B('L2 asalto rechazado', { caso: i, r: r.err }); continue; } ok++;
    // S1
    const dOptsE = def.filter(p => before.get(p.id).pos === key && p.t !== 'A' && !(obstruct && p.t === 'C')).map(p => p.id).sort((x, y) => x - y);
    if (asked.defLeaders && JSON.stringify(asked.defLeaders.options.map(o => o.id).sort((x, y) => x - y)) !== JSON.stringify(dOptsE)) B('S1 candidatos de líder defensor', { caso: i, e: dOptsE, m: asked.defLeaders.options.map(o => [o.id, o.label]), defs: def.map(p => [p.id, p.t, p.s, p.pos, p.dead]), obstruct, key, Ld, La });
    let DL = (dec.dl || []).filter(id => dOptsE.includes(id)).slice(0, maxL); if (DL.length === 2 && before.get(DL[0]).t !== before.get(DL[1]).t) DL = DL.slice(0, 1);
    // S2
    const poolE = atk.filter(p => !(side === 'F' && !p.org) && !actedPre.has(p.id)).map(p => p.id); const aElig = id => { const b = before.get(id); return b.s >= 2 && b.t !== 'A' && !(obstruct && b.t === 'C'); };
    if (JSON.stringify(asked.atkPieces.options.map(o => o.id).sort((x, y) => x - y)) !== JSON.stringify(poolE.slice().sort((x, y) => x - y))) B('S2 candidatos de piezas', { caso: i });
    for (const o of asked.atkPieces.options) if (!!o.canLead !== aElig(o.id)) B('S2 canLead', { caso: i, id: o.id });
    const poolOrder = asked.atkPieces.options.map(o => o.id); let AP_ = (dec.ap || []).filter(id => poolOrder.includes(id)).slice(0, 3); let AL = (dec.al || []).filter(id => AP_.includes(id) && aElig(id)).slice(0, maxL);
    if (AL.length === 2 && before.get(AL[0]).t !== before.get(AL[1]).t) AL = AL.slice(0, 1);
    if (!AL.length) { const cand = poolOrder.filter(aElig).sort((x, y) => before.get(y).s - before.get(x).s)[0]; AL = [cand]; if (!AP_.includes(cand)) AP_ = [cand].concat(AP_).slice(0, 3); }
    // S3 artillería
    const artE = def.filter(p => before.get(p.id).pos === key && p.t === 'A' && !DL.includes(p.id) && p.bombTurn !== idx - 1 && !(a.sym[La] || []).includes('A')).map(p => p.id).sort((x, y) => x - y);
    const artOff = asked.artDefense ? asked.artDefense.options.filter(o => o.id >= 0).map(o => o.id).sort((x, y) => x - y) : [];
    if (JSON.stringify(artE) !== JSON.stringify(artOff)) B('S3 candidatos de artillería', { caso: i, artE, artOff });
    let tgt = null; if (artE.length && dec.art >= 0 && artE.includes(dec.art)) { arts++; tgt = AL.length > 1 ? (dec.tgt != null && AL.includes(dec.tgt) ? dec.tgt : AL[0]) : AL[0]; if (AL.length > 1 && !asked.artTarget) B('S3 sin elección de líder', { caso: i }); }
    const sNow = id => { const b = before.get(id); return b.s - (tgt === id ? 1 : 0); };
    // S4 contraataque
    const caE = def.filter(p => before.get(p.id).pos === key && !DL.includes(p.id) && before.get(p.id).s >= 2 && p.t !== 'A' && !(obstruct && p.t === 'C')).map(p => p.id).sort((x, y) => x - y); const caOff = asked.counter ? asked.counter.options.map(o => o.id).sort((x, y) => x - y) : [];
    if (JSON.stringify(caE) !== JSON.stringify(caOff)) B('S4 candidatos de contraataque', { caso: i, caE, caOff });
    let CA = asked.counter ? (dec.ca || []).filter(id => caE.includes(id)).slice(0, wide ? 2 : 1) : []; if (CA.length === 2 && before.get(CA[0]).t !== before.get(CA[1]).t) CA = CA.slice(0, 1); if (CA.length) ctr++;
    const caRed = new Map(); if (CA.length) { const n = AL.length; CA.forEach(id => caRed.set(id, Math.floor(n / CA.length))); if (n % CA.length) { const pk = CA.length > 1 ? (dec.odd != null && CA.includes(dec.odd) ? dec.odd : CA[0]) : CA[0]; caRed.set(pk, caRed.get(pk) + 1); } }
    const caS = id => Math.max(0, before.get(id).s - (caRed.get(id) || 0)); let caApplied = 0; for (const id of CA) caApplied += Math.min(before.get(id).s, caRed.get(id));
    // R1
    const aStr = AL.reduce((x, id) => x + sNow(id), 0), lt = before.get(AL[0]).t, pen = (a.sym[Ld] || []).filter(x => x === (lt === 'I' ? 'I' : 'C')).length;
    const dStr = DL.reduce((x, id) => x + before.get(id).s, 0), cStr = CA.reduce((x, id) => x + caS(id), 0); const result = aStr - pen - dStr - cStr, attWins = result > 0;
    // R2
    let aRed = DL.length + CA.filter(id => before.get(id).t === 'C' && caS(id) > 0).length; if (!attWins && -result >= aStr) aRed += AL.length === 1 ? 1 : 2; const dRed = AL.length;
    // observado
    const fin = id => { const q = s.pieces.find(x => x.id === id); return q.dead ? 0 : q.s; };
    const aSet = AP_; const aTotE = (() => { const tot = aSet.reduce((x, id) => x + sNow(id), 0); return Math.min(aRed, tot); })();
    const dSetIds = defApp; const dTot0 = dSetIds.reduce((x, id) => x + (CA.includes(id) ? caS(id) : before.get(id).s), 0); const dTotE = Math.min(dRed, dTot0);
    const aLost = aSet.reduce((x, id) => x + (before.get(id).s - fin(id)), 0); const aLostNoArt = aLost - (tgt != null ? 1 : 0);
    if (aLostNoArt !== aTotE) B('R2/R3 reducciones atacantes', { caso: i, observado: aLostNoArt, esperado: aTotE, aRed, attWins, result }); 
    // reducciones de la defensa en el asalto: solo comprobable si pierde (en victoria atacante se suma la retirada)
    const dLostNow = dSetIds.reduce((x, id) => x + (before.get(id).s - fin(id)), 0);
    if (!attWins) { if (dLostNow !== caApplied + dTotE) B('R2/R3 reducciones defensoras', { caso: i, observado: dLostNow, esperado: caApplied + dTotE }); }
    else if (dLostNow < caApplied + dTotE) B('R2/R3 defensoras (cota inferior)', { caso: i, observado: dLostNow, esperado: caApplied + dTotE });
    // R3 líderes primero
    const lev = (ldrs, others, n, strOf) => { const SL = ldrs.reduce((x, id) => x + strOf(id), 0); const applied = Math.min(n, SL + others.reduce((x, id) => x + strOf(id), 0)); const onL = Math.min(applied, SL); const lostL = ldrs.map(id => strOf(id) - fin(id)); const lostO = others.reduce((x, id) => x + strOf(id) - fin(id), 0);
      return { lostLsum: lostL.reduce((x, y) => x + y, 0), onL, lostO, expO: applied - onL, lostL }; };
    { const o = lev(AL, aSet.filter(id => !AL.includes(id)), aRed, sNow); if (o.lostLsum !== o.onL || o.lostO !== o.expO) B('R3 líderes atacantes primero', { caso: i, o });
      if (AL.length === 2) { const [r1, r2] = o.lostL; const s1 = sNow(AL[0]), s2 = sNow(AL[1]); if (Math.abs(r1 - r2) > 1 && r1 < s1 && r2 < s2) B('R3 reparto desigual atacantes', { caso: i, r1, r2 }); } }
    if (!attWins) { const strD = id => CA.includes(id) ? caS(id) : before.get(id).s; const o = lev(DL, dSetIds.filter(id => !DL.includes(id)), dRed, strD); if (o.lostLsum + 0 !== o.onL && !CA.some(c => DL.includes(c))) B('R3 líderes defensores primero', { caso: i, o });
      if (DL.length === 2) { const [r1, r2] = o.lostL; const s1 = strD(DL[0]), s2 = strD(DL[1]); if (Math.abs(r1 - r2) > 1 && r1 < s1 && r2 < s2) B('R3 reparto desigual defensores', { caso: i, r1, r2 }); } }
    // M1 y C1
    const dMorLost = morD0 - mor(s, opp), aMorLost = morA0 - mor(s, side);
    if (attWins) { dwin += 0; awin++; if (aMorLost !== 0) B('M1 el ganador pierde moral', { caso: i, aMorLost });
      const dLostAll = [...def].reduce((x, p) => x + (before.get(p.id).s - fin(p.id)), 0); if (dMorLost !== dLostAll) B('M1 conservación moral defensora', { caso: i, dMorLost, dLostAll }); if (dMorLost < caApplied + dTotE) B('M1 cota inferior', { caso: i });
      for (const id of AP_) { const q = s.pieces.find(x => x.id === id); if (!q.dead && (q.loc !== Ld || q.pos !== null)) B('C1 avance', { caso: i, id }); } if (def.some(p => !p.dead && p.loc === Ld)) B('C1 retirada incompleta', { caso: i }); if (!g.T.noRoad[Ld]) B('C1 sin veto de carretera', { caso: i });
    } else { dwin++; if (dMorLost !== 0 && s.com[opp][Ld] === undefined) B('M1 el defensor ganador pierde moral', { caso: i, dMorLost });
      const exp = aTotE + (tgt != null ? 1 : 0); if (aMorLost !== exp) B('M1 moral atacante', { caso: i, aMorLost, exp }); const k = DL.length + CA.length; if ((s.com[opp][Ld] || 0) !== k || mor(s, opp) !== morD0) B('C1 moral comprometida', { caso: i, com: s.com[opp][Ld] || 0, esperado: k });
      if (!g.T.noAcross[key]) B('C1 sin veto de aproximación', { caso: i }); for (const id of AP_) { const q = s.pieces.find(x => x.id === id); if (!q.dead && (q.loc !== La || q.pos !== key)) B('C1 el atacante perdedor se mueve', { caso: i, id }); } }
    if (g.T.cmds !== cmds0 - 1) B('L1 coste', { caso: i, cmds: g.T.cmds }); for (const id of AP_) if (!g.T.acted[id]) B('L1 pieza sin marcar como activada', { caso: i, id }); for (const id of actedPre) if (AP_.includes(id)) B('L1 pieza ya activada participó', { caso: i, id });
  }
  console.log(JSON.stringify({ casos: N, ilegales: ill, asaltos: ok, gana_atacante: awin, gana_defensor: dwin, con_defensa_artilleria: arts, con_contraataque: ctr, discrepancias: bad.length, ejemplos: bad.slice(0, 6) }, null, 1)); process.exit(bad.length ? 1 : 0);
})();
