'use strict';
/* ORÁCULO 3 — modelo sombra independiente.
   Reimplementa desde cero (a partir del texto del reglamento y de data.json, sin llamar a la lógica del motor) cada acción de nivel superior:
   toma una foto del estado antes, graba las decisiones de los jugadores (respuestas a ask()), calcula con su propio código el estado resultante
   exacto y lo compara pieza a pieza (posición, fuerza, organización, moral, fichas comprometidas, órdenes, restricciones del turno...).
   Los jugadores son controladores ALEATORIOS (no la IA), para visitar estados que la IA nunca alcanza.
   Uso: node audit3.js [partidas] [semilla0] */
const Game = require('./engine.js'); globalThis.TAMGame = Game; const AIm = require('./ai.js');
const D = require('./data.json');
const OPP = s => s === 'A' ? 'F' : 'A';
const LOC = {}, APP = {}, CR = {}; for (const l of D.locales) LOC[l.id] = l; for (const a of D.approaches) APP[a.key] = a; for (const c of D.crossings) CR[c.id] = c;
const ADJ = {}; for (const l of D.locales) ADJ[l.id] = [];
for (const a of D.approaches) { ADJ[a.a].push({ key: a.key, to: a.b }); ADJ[a.b].push({ key: a.key, to: a.a }); }
const BETWEEN = {}; for (const c of D.crossings) { const k = Math.min(c.a, c.b) + '-' + Math.max(c.a, c.b); (BETWEEN[k] = BETWEEN[k] || []).push(c.id); }
// zonas de espera (verificadas con el tablero): localidad de entrada y ronda a partir de la cual pueden entrar
const HOLDS = { AU: { loc: 1, side: 'A' }, TORT: { loc: 77, side: 'F' }, NOVI: { loc: 86, side: 'F' }, SALE: { loc: 81, side: 'F' } };

const V = [], REG = {}, COV = {}; let CUR = { seed: 0, act: '' };
function cov(k) { COV[k] = (COV[k] || 0) + 1; }
function ok(rule, cond, msg) { const r = REG[rule] = REG[rule] || { n: 0, bad: 0 }; r.n++; if (!cond) { r.bad++; if (V.length < 300) V.push({ rule, msg, seed: CUR.seed, act: CUR.act }); } return cond; }

const need = k => APP[k].wide ? 2 : 1;
const other = (k, l) => APP[k].a === l ? APP[k].b : APP[k].a;
const syms = (k, l) => APP[k].sym[l] || [];
const clone = o => JSON.parse(JSON.stringify(o));

/* ---------------- foto del estado del motor ---------------- */
function take(g) {
  const s = g.s, T = g.T;
  return {
    round: s.round, side: s.side, over: s.over ? s.over.winner : null, turnNo: s.turnNo,
    P: s.pieces.map(p => ({ id: p.id, side: p.side, t: p.t, s: p.s, max: p.max, loc: p.loc, pos: p.pos == null ? null : p.pos, dead: !!p.dead, org: !!p.org, hold: p.hold || null, bomb: p.bomb ? p.bomb.turn : null, bombTurn: p.bombTurn })),
    unc: clone(s.unc), com: clone(s.com), xfer: clone(s.xfer), lastEnter: clone(s.lastEnter), track: clone(s.track),
    T: T ? { cmds: T.cmds, acted: clone(T.acted), noAcross: clone(T.noAcross), noRoad: clone(T.noRoad), man: clone(T.man), roadAtk: clone(T.roadAtk), cross: clone(T.cross), org: clone(T.org) } : null,
  };
}
const P_ = (S, id) => S.P[id];
const alive = S => S.P.filter(p => !p.dead);
const at = (S, loc, pos, side) => S.P.filter(p => !p.dead && p.loc === loc && (pos === undefined || p.pos === pos) && (!side || p.side === side));
const occ = (S, loc, side) => S.P.some(p => !p.dead && p.loc === loc && p.side === side);
const turnIdx = S => S.round * 2 + (S.side === 'F' ? 1 : 0);
const morale = (S, side) => { let n = S.unc[side]; for (const k in S.com[side]) n += S.com[side][k]; return n; };
const canBlock = (S, side) => !(side === 'F' && S.round === 0);
function lockedSet(S, side) { const L = new Set(); for (const k in HOLDS) { const h = HOLDS[k]; if (h.side !== side && S.P.some(p => !p.dead && p.side === h.side && p.hold === k)) L.add(h.loc); } return L; }
const freeRoom = (S, side, loc) => LOC[loc].cap - at(S, loc, undefined, side).length;

/* ---------------- cola de decisiones grabadas ---------------- */
class Q {
  constructor(list) { this.l = list.slice(); this.used = 0; }
  take(type, side) { const i = this.l.findIndex(d => d.type === type && (!side || d.side === side)); if (i < 0) return null; this.used++; return this.l.splice(i, 1)[0]; }
  rest() { return this.l; }
}

/* ---------------- reglas: movimiento de piezas ---------------- */
function place(S, p, loc, pos) { if (p.loc !== loc) S.lastEnter[loc] = p.side; p.loc = loc; p.pos = pos; p.bomb = null; }
function mix(S, loc) { if (process.env.DBG2) console.error("mix", loc, JSON.stringify(at(S, loc, undefined, "F").map(p => [p.id, p.org]))); const ps = at(S, loc, undefined, 'F'); if (ps.length && ps.some(p => p.org) && ps.some(p => !p.org)) for (const p of ps) p.org = false; }
function reduceP(p, n) { let k = 0; while (n > 0 && p.s > 0) { p.s--; n--; k++; } if (p.s <= 0) { p.dead = true; p.loc = null; p.pos = null; p.bomb = null; } return k; }

/* ---------------- reglas: moral (sección 18) ---------------- */
function loseMorale(S, side, n, q) {
  if (n <= 0) return;
  for (let i = 0; i < n; i++) {
    if (S.unc[side] > 0) { S.unc[side]--; continue; }
    const ks = Object.keys(S.com[side]).filter(k => S.com[side][k] > 0); if (!ks.length) break;
    let k = ks[0];
    if (ks.length > 1) { const d = q.take('moraleTake'); if (!ok('Q-moraleTake', !!d, 'falta pregunta moraleTake')) { } else { const a = Array.isArray(d.ans) ? d.ans[0] : d.ans; ok('O-moraleTake', ks.map(Number).includes(a) && d.side === OPP(side), 'moraleTake: respuesta ilegal'); if (ks.includes('' + a)) k = '' + a; } }
    S.com[side][k]--; if (!S.com[side][k]) delete S.com[side][k];
  }
  if (morale(S, side) <= 0 && !S.over) S.over = OPP(side);
}
function commitMorale(S, side, loc, n, q) {
  for (let i = 0; i < n; i++) {
    if (S.unc[side] > 0) { S.unc[side]--; S.com[side][loc] = (S.com[side][loc] || 0) + 1; continue; }
    const ks = Object.keys(S.com[side]).filter(k => +k !== loc && S.com[side][k] > 0); if (!ks.length) break;
    const d = q.take('moraleMove'); if (!ok('Q-moraleMove', !!d, 'falta pregunta moraleMove')) break;
    const a = Array.isArray(d.ans) ? d.ans[0] : d.ans;
    ok('O-moraleMove', a == null || a === -1 || ks.map(Number).includes(a), 'moraleMove: respuesta ilegal');
    if (a != null && a >= 0 && S.com[side][a]) { S.com[side][a]--; if (!S.com[side][a]) delete S.com[side][a]; S.com[side][loc] = (S.com[side][loc] || 0) + 1; S.xfer[side][loc] = (S.xfer[side][loc] || 0) + 1; }
  }
}

/* ---------------- reglas: retirada (sección 13) ---------------- */
function retreat(S, side, loc, fromLoc, wideMulti, q, Z) {
  const opp = OPP(side); const ps0 = at(S, loc, undefined, side); if (!ps0.length) return;
  let red = 0;
  // 1) la artillería se elimina
  for (const p of ps0.filter(p => p.t === 'A')) red += reduceP(p, p.s);
  // 2) por cada aproximación: 1 reducción (estrecha) o 2 (ancha), a infantería/caballería que bloquea
  const keys = []; for (const p of ps0) if (!p.dead && p.pos != null && !keys.includes(p.pos)) keys.push(p.pos);
  for (const key of keys) {
    let n = need(key);
    while (n > 0) {
      const c = at(S, loc, key, side).filter(p => p.t !== 'A'); if (!c.length) break;
      let pick = c[0];
      if (c.length > 1) { const d = q.take('retreatReduce', side); if (ok('Q-retreatReduce', !!d, 'falta retreatReduce (aprox)')) { const a = Array.isArray(d.ans) ? d.ans[0] : d.ans; ok('O-retreatReduce', c.some(p => p.id === a), 'retreatReduce ilegal'); pick = c.find(p => p.id === a) || c[0]; } }
      red += reduceP(pick, 1); n--;
    }
  }
  // 3) infantería en reserva: 1 reducción (2 si el ataque cruzó una aproximación ancha con varias piezas avanzando); caballería en reserva nunca
  let rn = wideMulti ? 2 : 1;
  while (rn > 0) {
    const c = at(S, loc, null, side).filter(p => p.t === 'I'); if (!c.length) break;
    let pick = c[0];
    if (c.length > 1) { const d = q.take('retreatReduce', side); if (ok('Q-retreatReduce2', !!d, 'falta retreatReduce (reserva)')) { const a = Array.isArray(d.ans) ? d.ans[0] : d.ans; ok('O-retreatReduce2', c.some(p => p.id === a), 'retreatReduce reserva ilegal'); pick = c.find(p => p.id === a) || c[0]; } }
    red += reduceP(pick, 1); rn--;
  }
  if (red) loseMorale(S, side, red, q);
  if (process.env.DBG2) console.error('after red', red, S.over, JSON.stringify(S.unc), JSON.stringify(S.com));
  if (S.over) return;
  // 4) las supervivientes se retiran una a una (el oráculo recalcula destinos legales y verifica cada respuesta)
  const surv = at(S, loc, undefined, side).map(p => p.id);
  const lock = lockedSet(S, side), forb = side === 'F' ? -1 : 1;
  const dirOf = (key, to) => { const a = APP[key].arrow; return a == null ? 0 : (a === to ? 1 : -1); };
  const legal = () => { const L = []; for (const a of ADJ[loc]) { const M = a.to; if (M === fromLoc || occ(S, M, opp) || lock.has(M) || freeRoom(S, side, M) < 1) continue; L.push({ M, dir: dirOf(a.key, M) }); } const pref = L.filter(x => x.dir !== forb); return [...new Set((pref.length ? pref : L).map(x => x.M))]; };
  const queue = surv.slice(); let elim = 0;
  while (queue.length) {
    let id = queue[0]; let ms = legal();
    if (queue.length > 1) { let free = 0; for (const M of ms) free += freeRoom(S, side, M);
      if (free < queue.length && free > 0) { const d = q.take('retreatWho', side); if (ok('Q-retWho', !!d, 'falta retreatWho')) { ok('O-retWho-opts', JSON.stringify(d.opts.slice().sort()) === JSON.stringify(queue.slice().sort()), 'retreatWho: opciones distintas'); const a = Array.isArray(d.ans) ? d.ans[0] : d.ans; if (queue.includes(a)) id = a; } } }
    queue.splice(queue.indexOf(id), 1); const p = S.P[id]; ms = legal();
    if (!ms.length) { elim += reduceP(p, p.s); cov('retreat.elim'); continue; }
    let M = ms[0];
    if (ms.length > 1) { const d = q.take('retreatDest', side); if (ok('Q-retDest', !!d, 'falta retreatDest')) { ok('O-retDest-opts', JSON.stringify(d.opts.slice().sort((x, y) => x - y)) === JSON.stringify(ms.slice().sort((x, y) => x - y)), `retreatDest: opciones ${d.opts} ≠ legales ${ms}`); const a = Array.isArray(d.ans) ? d.ans[0] : d.ans; if (ms.includes(a)) M = a; } }
    place(S, p, M, null); cov('retreat.moved');
  }
  if (elim) loseMorale(S, side, elim, q);
  if (S.over) return;
  if (process.env.DBG2) console.error('retreat tail', side, surv, surv.map(id => S.P[id].loc), S.over);
  if (side === 'F') for (const L of new Set(surv.map(id => S.P[id].loc).filter(x => x != null))) mix(S, L);
  if (side === 'A') { const n = surv.filter(id => !S.P[id].dead && S.P[id].loc !== loc).length; if (n) commitMorale(S, 'A', loc, n, q); }
}

/* ---------------- reglas: continuación de caballería (sección 12) ---------------- */
function contTargets(S, side, loc, mode, comp) {
  const out = []; if (!canBlock(S, side)) return out;
  for (const a of ADJ[loc]) {
    if (!occ(S, a.to, OPP(side))) continue;
    if (mode === 'road') { const cs = (BETWEEN[Math.min(loc, a.to) + '-' + Math.max(loc, a.to)] || []).filter(c => comp == null || comp === 'any' || (CR[c].cc[loc] != null && CR[c].cc[loc] === comp)); if (!cs.length) continue; }
    out.push(a.key);
  }
  return out;
}
function continuation(S, side, cavs, groupIds, mode, comp, q) {
  cavs = cavs.filter(p => !p.dead && p.loc != null && p.pos == null && p.t === 'C'); if (!cavs.length) return;
  const loc = cavs[0].loc; const targets = contTargets(S, side, loc, mode, comp); if (!targets.length) return;
  const d = q.take('continuation', side); if (!ok('Q-cont', !!d, 'falta pregunta continuation')) return;
  ok('O-cont-targets', JSON.stringify(d.data.targets.slice().sort()) === JSON.stringify(targets.slice().sort()), `continuación: objetivos ofrecidos ${d.data.targets} ≠ legales ${targets}`);
  const plan = d.ans || {}; const dests = new Set(); const moved = [];
  for (const p of cavs) { const k = plan[p.id]; if (k != null) { if (!ok('O-cont-plan', targets.includes(k), 'continuación a aproximación ilegal')) continue; dests.add(k); moved.push([p, k]); } }
  if (!moved.length) return;
  const others = (groupIds || []).filter(i => !cavs.some(c => c.id === i) && !S.P[i].dead && S.P[i].loc === loc && S.P[i].pos == null).length;
  const stays = others > 0 || cavs.length > moved.length;
  const extra = Math.max(0, dests.size + (stays ? 1 : 0) - 1);
  ok('O-cont-afford', extra <= S.T.cmds, 'plan de continuación no asumible');
  if (extra > S.T.cmds) return;
  for (const [p, k] of moved) place(S, p, loc, k);
  S.T.cmds -= extra; cov('cont.' + (extra ? 'split' : 'single'));
}

/* ---------------- reglas: ataque de maniobra (sección 9) ---------------- */
function maneuver(S, side, ids, La, key, road, fromPos, q, Z) {
  const opp = OPP(side), Ld = other(key, La), wide = APP[key].wide; const ps = ids.map(i => S.P[i]); const T = S.T;
  const first = !(T.man[key] > 0);
  if (fromPos == null && canBlock(S, opp)) {
    const res = at(S, Ld, null, opp);
    if (res.length) {
      const d = q.take('defResponse', opp);
      if (ok('Q-defResp', !!d, 'falta defResponse')) {
        const a = Array.isArray(d.ans) ? d.ans : []; ok('O-defResp', a.length <= ps.length && a.every(i => res.some(p => p.id === i)) && new Set(a).size === a.length && d.opts.length === res.length, 'defResponse: respuesta/opciones ilegales');
        for (const i of a) if (res.some(p => p.id === i)) place(S, S.P[i], Ld, key);
      }
    } else ok('Q-defResp0', q.rest().filter(d => d.type === 'defResponse').length <= (S.laterAtk || 0), 'defResponse sin piezas en reserva'); /* en una marcha por carretera con varios ataques quedan en la cola las preguntas de los ataques posteriores */
  }
  const blockers = at(S, Ld, key, opp).length;
  const blocked = blockers >= need(key) || (blockers > 0 && ps.length === 1 && first);
  T.man[key] = (T.man[key] || 0) + 1;
  if (blocked) {
    commitMorale(S, opp, Ld, (wide && ps.length > 1 && first) ? 2 : 1, q); cov('man.blocked');
    if (fromPos == null && !road && canBlock(S, side)) {
      const d = q.take('advance', side); if (ok('Q-advance', !!d, 'falta advance')) { const v = Array.isArray(d.ans) ? d.ans[0] : d.ans; if (v === 1) for (const p of ps) if (!p.dead) place(S, p, La, key); }
    }
    return false;
  }
  cov('man.won');
  retreat(S, opp, Ld, La, wide && ps.length > 1, q, Z);
  if (S.over) return true;
  for (const p of ps) if (!p.dead) place(S, p, Ld, null);
  mix(S, Ld);
  if (!road) continuation(S, side, ps.filter(p => p.t === 'C' && !p.dead), ids, 'any', null, q);
  return true;
}

/* ---------------- reglas: asalto (sección 11) ---------------- */
function assault(S, side, key, loc, q, Z) {
  const opp = OPP(side), Ld = other(key, loc), wide = APP[key].wide, T = S.T;
  const obstruct = syms(key, Ld).includes('O');
  const defs = at(S, Ld, key, opp);
  const lead = (p) => p.t !== 'A' && !(obstruct && p.t === 'C');
  // 2. el defensor nombra pilotos (0..1 estrecha, 0..2 ancha, mismo tipo)
  let dLead = [];
  { const d = q.take('defLeaders', opp); if (!ok('Q-defLead', !!d, 'falta defLeaders')) return;
    const exp = defs.filter(lead).map(p => p.id); ok('O-defLead-opts', JSON.stringify(d.opts.slice().sort()) === JSON.stringify(exp.slice().sort()), `defLeaders: opciones ${d.opts} ≠ legales ${exp}`);
    dLead = Array.isArray(d.ans) ? d.ans : []; ok('O-defLead', dLead.length <= (wide ? 2 : 1) && dLead.every(i => exp.includes(i)) && new Set(dLead.map(i => S.P[i].t)).size <= 1, 'defLeaders: respuesta ilegal'); }
  // 3. el atacante nombra piezas de asalto (≤3) y entre ellas los líderes (≥2 de fuerza, no artillería, mismo tipo, 1 o 2)
  const pool = at(S, loc, key, side).filter(p => !T.acted[p.id] && (side !== 'F' || p.org));
  const aElig = p => p.s >= 2 && lead(p);
  const dsel = q.take('atkPieces', side); if (!ok('Q-atkPieces', !!dsel, 'falta atkPieces')) return;
  ok('O-atk-opts', JSON.stringify(dsel.opts.slice().sort()) === JSON.stringify(pool.map(p => p.id).sort()), 'atkPieces: piscina distinta');
  const A = dsel.ans.pieces.map(i => S.P[i]), AL = dsel.ans.leaders.map(i => S.P[i]);
  ok('O-atk', A.length >= 1 && A.length <= 3 && A.every(p => pool.some(x => x.id === p.id)) && AL.length >= 1 && AL.length <= (wide ? 2 : 1) && AL.every(p => A.includes(p) && aElig(p)) && new Set(AL.map(p => p.t)).size === 1, 'atkPieces: selección ilegal');
  T.cmds -= 1; for (const p of A) T.acted[p.id] = true;
  const DL = dLead.map(i => S.P[i]); const D_ = defs;
  let atkDeferred = 0;
  // 4. defensa con artillería
  const artC = D_.filter(p => p.t === 'A' && !dLead.includes(p.id) && p.bombTurn !== turnIdx(S) - 1 && !syms(key, loc).includes('A'));
  if (artC.length) {
    const d = q.take('artDefense', opp); if (ok('Q-artDef', !!d, 'falta artDefense')) {
      ok('O-artDef-opts', JSON.stringify(d.opts.filter(x => x >= 0).sort()) === JSON.stringify(artC.map(p => p.id).sort()), `artDefense: candidatas ${d.opts} ≠ ${artC.map(p => p.id)}`);
      const id = Array.isArray(d.ans) ? d.ans[0] : d.ans;
      if (id != null && id >= 0) {
        let tgt = AL[0];
        if (AL.length > 1) { const d2 = q.take('artTarget', side); if (ok('Q-artTgt', !!d2, 'falta artTarget')) { const t = Array.isArray(d2.ans) ? d2.ans[0] : d2.ans; tgt = AL.find(p => p.id === t) || AL[0]; } }
        reduceP(tgt, 1); atkDeferred++; cov('asl.artdef');
      }
    }
  } else ok('Q-artDef0', !q.rest().some(d => d.type === 'artDefense'), 'artDefense preguntada sin artillería legal');
  // 5. contraataque
  let CA = [], defMorale = 0;
  const cOpts = D_.filter(p => !p.dead && !dLead.includes(p.id) && p.s >= 2 && p.t !== 'A' && !(obstruct && p.t === 'C'));
  if (cOpts.length) {
    const d = q.take('counter', opp); if (ok('Q-counter', !!d, 'falta counter')) {
      ok('O-counter-opts', JSON.stringify(d.opts.slice().sort()) === JSON.stringify(cOpts.map(p => p.id).sort()), `counter: opciones ${d.opts} ≠ ${cOpts.map(p => p.id)}`);
      const ids = Array.isArray(d.ans) ? d.ans : []; ok('O-counter', ids.length <= (wide ? 2 : 1) && ids.every(i => cOpts.some(p => p.id === i)) && new Set(ids.map(i => S.P[i].t)).size <= 1, 'counter ilegal');
      CA = ids.map(i => S.P[i]);
    }
  } else ok('Q-counter0', !q.rest().some(d => d.type === 'counter'), 'counter preguntado sin candidatas');
  if (CA.length) {
    const n = AL.length; const per = CA.map(() => Math.floor(n / CA.length)); const odd = n % CA.length;
    if (odd) { let k = 0; if (CA.length > 1) { const d2 = q.take('oddReduce', opp); if (ok('Q-odd', !!d2, 'falta oddReduce')) { const t = Array.isArray(d2.ans) ? d2.ans[0] : d2.ans; k = Math.max(0, CA.findIndex(p => p.id === t)); } } per[k] += odd; }
    CA.forEach((p, i) => { defMorale += reduceP(p, per[i]); });
  }
  // 6. resultado
  const aStr = AL.reduce((a, p) => a + (p.dead ? 0 : p.s), 0); const lt = AL[0].t;
  const pen = syms(key, Ld).filter(x => x === (lt === 'I' ? 'I' : 'C')).length;
  const dStr = DL.reduce((a, p) => a + p.s, 0), cStr = CA.reduce((a, p) => a + (p.dead ? 0 : p.s), 0);
  const result = aStr - pen - dStr - cStr, attWins = result > 0;
  // 7. cálculo de reducciones
  let aRed = DL.length, dRed = AL.length;
  aRed += CA.filter(p => !p.dead && p.t === 'C').length;
  if (!attWins) { const cur = AL.reduce((a, p) => a + (p.dead ? 0 : p.s), 0); if (-result >= cur) aRed += AL.length === 1 ? 1 : 2; }
  // 8. aplicación de reducciones: primero a las líderes repartidas lo más igual posible, luego al resto de piezas de asalto
  const applyReds = (who, leads, pieces, n) => {
    let total = 0, left = n; const taken = new Map();
    while (left > 0) {
      const live = leads.filter(p => !p.dead); if (!live.length) break;
      const mn = Math.min(...live.map(p => taken.get(p.id) || 0)); const c = live.filter(p => (taken.get(p.id) || 0) === mn);
      let pick = c[0];
      if (c.length > 1) { const d = q.take('assaultReduce', who); if (ok('Q-asReduce', !!d, 'falta assaultReduce (líder)')) { const t = Array.isArray(d.ans) ? d.ans[0] : d.ans; ok('O-asReduce', c.some(p => p.id === t), 'assaultReduce líder ilegal'); pick = c.find(p => p.id === t) || c[0]; } }
      taken.set(pick.id, (taken.get(pick.id) || 0) + 1); total += reduceP(pick, 1); left--;
    }
    while (left > 0) {
      const o = pieces.filter(p => !p.dead && !leads.includes(p)); if (!o.length) break;
      let pick = o[0];
      if (o.length > 1) { const d = q.take('assaultReduce', who); if (ok('Q-asReduce2', !!d, 'falta assaultReduce (resto)')) { const t = Array.isArray(d.ans) ? d.ans[0] : d.ans; ok('O-asReduce2', o.some(p => p.id === t), 'assaultReduce resto ilegal'); pick = o.find(p => p.id === t) || o[0]; } }
      total += reduceP(pick, 1); left--;
    }
    return total;
  };
  const aTot = applyReds(side, AL, A, aRed); const dTot = applyReds(opp, DL, D_, dRed);
  if (attWins) loseMorale(S, opp, dTot + defMorale, q); else loseMorale(S, side, aTot + atkDeferred, q);
  cov(attWins ? 'asl.won' : 'asl.lost');
  if (S.over) return;
  if (attWins) {
    retreat(S, opp, Ld, loc, wide && A.filter(p => !p.dead).length > 1, q, Z);
    if (S.over) return;
    const surv = A.filter(p => !p.dead); for (const p of surv) place(S, p, Ld, null);
    mix(S, Ld); T.noRoad[Ld] = true;
    continuation(S, side, surv.filter(p => p.t === 'C'), surv.map(p => p.id), 'any', null, q);
  } else {
    T.noAcross[key] = true; commitMorale(S, opp, Ld, DL.length + CA.length, q);
  }
}

/* ---------------- reglas: bombardeo (sección 10) ---------------- */
function bombDeclare(S, id) { const p = S.P[id]; p.bomb = turnIdx(S); p.bombTurn = turnIdx(S); S.T.acted[id] = true; }
function bombComplete(S, id, q) {
  const p = S.P[id], side = p.side, opp = OPP(side), M = other(p.pos, p.loc);
  S.T.acted[id] = true; p.bombTurn = turnIdx(S); p.bomb = null;
  const tg = at(S, M, undefined, opp); if (!tg.length) return;
  let c = tg.filter(t => t.pos === p.pos); if (!c.length) c = tg.filter(t => t.pos == null); if (!c.length) c = tg;
  let pick = c[0];
  if (c.length > 1) { const d = q.take('bombReduce', opp); if (ok('Q-bombRed', !!d, 'falta bombReduce')) { const a = Array.isArray(d.ans) ? d.ans[0] : d.ans; ok('O-bombRed', c.some(x => x.id === a) && JSON.stringify(d.opts.slice().sort()) === JSON.stringify(c.map(x => x.id).sort()), 'bombReduce: opciones/respuesta ilegales (prioridad aproximación → reserva → resto)'); pick = c.find(x => x.id === a) || c[0]; } }
  const n = reduceP(pick, 1); loseMorale(S, opp, n, q); cov('bomb.done');
}

/* ---------------- fin de turno (secciones 5, 16, 18, 19) ---------------- */
function startTurn(S) {
  const side = S.side; S.turnNo++;
  const tk = S.track[side][S.round] || 0; if (tk) { S.unc[side] += tk; S.track[side][S.round] = 0; }
  S.T = { cmds: 3, acted: {}, noAcross: {}, noRoad: {}, man: {}, roadAtk: {}, cross: {}, org: {} };
  for (const p of S.P) if (!p.dead && p.side === side && p.loc != null && p.pos != null && !occ(S, other(p.pos, p.loc), OPP(side))) { p.pos = null; p.bomb = null; }
}
function endTurn(S, q) {
  const side = S.side, opp = OPP(side);
  if (side === 'F') for (const loc of new Set(S.P.filter(p => !p.dead && p.side === 'F' && p.loc != null).map(p => p.loc))) { const ps = at(S, loc, undefined, 'F'); if (ps.some(p => p.org && S.T.org[p.id]) && ps.some(p => !p.org)) return false; }
  for (const p of S.P) if (!p.dead && p.side === side && p.bomb != null && p.bomb <= turnIdx(S) - 2) p.bomb = null;
  const com = S.com[side];
  for (const k of Object.keys(com)) { const loc = +k; if (!com[k]) continue; const e = occ(S, loc, opp), f = occ(S, loc, side); if (e || (!f && S.lastEnter[loc] === opp)) { delete com[k]; S.xfer[side][k] = 0; } }
  for (const k of Object.keys(com)) { const loc = +k; if (!com[k]) continue; if (!ADJ[loc].some(a => occ(S, a.to, opp))) { S.unc[side] += com[k]; delete com[k]; S.xfer[side][k] = 0; } }
  if (morale(S, 'A') <= 0 || morale(S, 'F') <= 0) { S.over = morale(S, 'A') <= 0 ? 'F' : 'A'; return true; }
  if (side === 'F' && S.round < 10) {
    const el = Object.keys(com).filter(k => com[k] - (S.xfer[side][k] || 0) > 0).map(Number);
    if (el.length) { const d = q.take('returnMorale', 'F'); if (ok('Q-retMor', !!d, 'falta returnMorale')) { const a = Array.isArray(d.ans) ? d.ans[0] : d.ans; ok('O-retMor', a === -1 || a == null || el.includes(a), 'returnMorale ilegal'); if (a != null && a >= 0 && com[a]) { com[a]--; if (!com[a]) delete com[a]; S.unc.F++; } } }
    else ok('Q-retMor0', !q.rest().some(d => d.type === 'returnMorale'), 'returnMorale sin fichas elegibles');
  }
  S.xfer[side] = {}; for (const p of S.P) p.rev = false;
  if (side === 'A') S.side = 'F'; else { S.side = 'A'; S.round++; }
  if (S.round > 15) { const east = S.P.filter(p => !p.dead && p.side === 'A' && p.loc != null && LOC[p.loc].east).length; S.over = east >= 3 ? 'A' : 'F'; return true; }
  startTurn(S); return true;
}

/* ---------------- comparación de estados ---------------- */
function diff(E, Z) {
  const out = [];
  const eq = (a, b, name) => { if (JSON.stringify(a) !== JSON.stringify(b)) out.push(`${name}: esperado ${JSON.stringify(a)} real ${JSON.stringify(b)}`); };
  eq(E.round, Z.round, 'round'); eq(E.side, Z.side, 'side'); eq(E.over, Z.over, 'over'); eq(E.turnNo, Z.turnNo, 'turnNo');
  for (let i = 0; i < E.P.length; i++) {
    const a = E.P[i], b = Z.P[i];
    for (const f of ['loc', 'pos', 's', 'dead', 'org', 'hold']) if (a[f] !== b[f] && !(f === 'org' && E.over)) out.push(`pieza ${i} (${a.side}${a.t}) ${f}: esperado ${a[f]} real ${b[f]}`);
    if (!a.dead && a.pos != null && a.bomb !== b.bomb) out.push(`pieza ${i} bomb: esperado ${a.bomb} real ${b.bomb}`);
    if (a.bombTurn !== b.bombTurn && !(a.bombTurn == null && b.bombTurn == null)) out.push(`pieza ${i} bombTurn: esperado ${a.bombTurn} real ${b.bombTurn}`);
  }
  const nz = o => { const r = {}; for (const k in o) if (o[k]) r[k] = o[k]; return r; };
  eq(E.unc, Z.unc, 'unc'); eq({ A: nz(E.com.A), F: nz(E.com.F) }, { A: nz(Z.com.A), F: nz(Z.com.F) }, 'com'); 
  eq(nz(E.xfer.F), nz(Z.xfer.F), 'xfer-F'); eq(nz(E.xfer.A), nz(Z.xfer.A), 'xfer-A2');
  // lastEnter: solo locales donde hay piezas o fichas comprometidas pueden importar, pero se compara entero
  eq(E.lastEnter, Z.lastEnter, 'lastEnter'); eq(E.track, Z.track, 'track');
  if (E.T || Z.T) {
    if (!E.T || !Z.T) out.push('T: presencia distinta'); else {
      eq(E.T.cmds, Z.T.cmds, 'cmds'); for (const f of ['acted', 'noAcross', 'noRoad', 'man', 'roadAtk', 'org']) eq(nz(E.T[f]), nz(Z.T[f]), 'T.' + f); eq(E.T.cross, Z.T.cross, 'T.cross');
    }
  }
  return out;
}

/* ---------------- sombra de cada acción ---------------- */
function shadow(S0, act, rec, Z) {
  const S = clone(S0); const q = new Q(rec); const side = S.side; const T = S.T;
  switch (act.k) {
    case 'off': {
      const ps = act.ids.map(i => S.P[i]); const loc = ps[0].loc, pos = ps[0].pos, d = act.d;
      let cost;
      if (d.pos != null) cost = (at(S, loc, d.pos, side).length + ps.length <= need(d.pos)) ? 0 : 1; else cost = 1;
      T.cmds -= cost; for (const p of ps) { place(S, p, d.loc, d.pos == null ? null : d.pos); T.acted[p.id] = true; }
      mix(S, d.loc);
      if (d.pos == null) continuation(S, side, ps.filter(p => p.t === 'C'), act.ids, 'any', null, q);
      break;
    }
    case 'man': {
      const ps = act.ids.map(i => S.P[i]); const La = ps[0].loc, fromPos = ps[0].pos;
      T.cmds -= 1; for (const p of ps) T.acted[p.id] = true;
      maneuver(S, side, act.ids, La, act.key, false, fromPos, q, Z); break;
    }
    case 'asl': assault(S, side, act.key, act.loc, q, Z); break;
    case 'bd': bombDeclare(S, act.id); break;
    case 'bc': bombComplete(S, act.id, q); break;
    case 'org': { const lim = S.P.filter(p => !p.dead && p.side === 'F' && p.loc != null && p.org && !act.ids.includes(p.id)).length < 3 ? 1 : 2; ok('R15-orglimit', act.ids.length >= 1 && act.ids.length <= lim && act.ids.every(i => { const p = S.P[i]; return !p.dead && p.side === 'F' && p.loc != null && !p.org; }) && side === 'F' && T.cmds >= 1, `organize ${act.ids} excede límite ${lim} o piezas no válidas`); for (const i of act.ids) { S.P[i].org = true; T.org[i] = true; } T.cmds -= 1; break; }
    case 'rc': { const cs = BETWEEN; const p = S.P[act.id]; const M = other(act.key, p.loc); const main = (BETWEEN[Math.min(p.loc, M) + '-' + Math.max(p.loc, M)] || []).some(c => CR[c].main); T.cmds -= main ? 0 : 1; T.acted[act.id] = true; place(S, p, p.loc, act.key); break; }
    case 'road': roadMarch(S, side, act, q, Z); break;
    case 'end': { const r = endTurn(S, q); if (!r) return null; break; }
  }
  for (const d of q.rest()) ok('Q-extra', false, `decisión grabada que el oráculo no esperaba: ${d.type} (${act.k})`);
  return S;
}
function roadMarch(S, side, act, q, Z) {
  const p = S.P[act.id], T = S.T; const steps = act.steps; const fromHold = p.loc == null;
  const HOLDLOC = { AU: 1, TORT: 77, NOVI: 86, SALE: 81 };
  let free = true; for (const st of steps) if (st !== 'W' && !st.ent && !CR[st.c].main) free = false;
  // el coste solo se conoce por las órdenes realmente gastadas: el oráculo lo calcula aquí
  const pont = steps.some(st => st !== 'W' && st.pont);
  T.cmds -= (free || pont) ? 0 : 1; T.acted[act.id] = true;
  let step = 0, loc = fromHold ? HOLDLOC[p.hold] : p.loc, attacked = false, won = false, lastCid = null, lost = false, endsWon = false;
  const opp = OPP(side), lock = lockedSet(S, side), lastStep = steps[steps.length - 1];
  // aproximaciones legales de ataque de una pieza de reserva de La contra Ld (reglamento §9, escrito aquí de forma independiente)
  const keysFor = (La, Ld) => ADJ[La].filter(a => a.to === Ld && occ(S, Ld, opp) && LOC[Ld].cap >= 1 && !lock.has(Ld) && at(S, Ld, a.key, opp).length < need(a.key) && !(syms(a.key, Ld).includes('O') && p.t !== 'I')).map(a => a.key);
  for (const st0 of steps) {
    let st = st0; step++; if (st === 'W') continue;
    if (attacked && !st.ent) { // tras una victoria el camino se revalida con el estado real (§8: la marcha continúa tras la victoria del atacante)
      if (occ(S, st.to, opp)) { if (!(p.t === 'C' && p.org && !T.roadAtk[st.c] && !lock.has(st.to) && keysFor(loc, st.to).length)) break; st = Object.assign({}, st, { atk: true }); }
      else { if (lock.has(st.to) || freeRoom(S, side, st.to) < 1 || T.noRoad[st.to]) break; st = Object.assign({}, st, { atk: false }); }
    }
    const u = T.cross[st.c] || (T.cross[st.c] = { n: 0, max: 0, dir: null });
    ok('R8-traffic', u.n < 3 && step > u.max || st.pont, `tráfico: cruce ${st.c} n=${u.n} max=${u.max} paso=${step}`);
    u.n++; u.max = step; u.dir = st.ent ? 'E' : (loc + '>' + st.to); lastCid = st.c;
    if (st.ent) { p.hold = null; place(S, p, st.to, null); if (p.side === 'F') p.org = true; loc = st.to; mix(S, loc); if (p.side === 'F' && !p.org) break; continue; }
    if (st.atk) {
      const before = attacked; T.roadAtk[st.c] = true; attacked = true;
      const ks = keysFor(loc, st.to); let key = ks.includes(act.atk) && st0 === lastStep ? act.atk : ks[0];
      if (st0 !== lastStep && ks.length > 1) { const d = q.take('roadAtkKey', side); if (ok('Q-roadAtkKey', !!d, 'falta roadAtkKey')) { const a = Array.isArray(d.ans) ? d.ans[0] : d.ans; ok('O-roadAtkKey', ks.includes(a) && d.opts.length === ks.length && d.opts.every(o => ks.includes(o.id)), 'roadAtkKey ilegal'); if (ks.includes(a)) key = a; } }
      S.laterAtk = steps.slice(steps.indexOf(st0) + 1).filter(x => x !== 'W' && !x.ent).length; won = maneuver(S, side, [p.id], loc, key, true, null, q, Z); S.laterAtk = 0; if (S.over) return;
      if (won) { loc = st.to; endsWon = true; if (p.dead) break; continue; } lost = true; break;
    }
    endsWon = false;
    place(S, p, st.to, null); loc = st.to; mix(S, loc); if (p.side === 'F' && !p.org) break;
  }
  if (p.t === 'C' && !p.dead && p.pos == null && p.loc != null && !lost) {
    if (!endsWon) { const c0 = lastCid != null && T.cross[lastCid] ? CR[lastCid] : null; continuation(S, side, [p], [p.id], 'road', c0 ? c0.cc[loc] : 'any', q); }
    else continuation(S, side, [p], [p.id], 'any', null, q);
  }
}


/* ---------------- enumerador de legalidad independiente (sección 6-11 del reglamento) ---------------- */
function indepOff(S, ps) {
  const side = S.side, opp = OPP(side), T = S.T, n = ps.length, loc = ps[0].loc, pos = ps[0].pos, out = [];
  const lock = lockedSet(S, side); const dis = side === 'F' && ps.some(p => !p.org);
  const room = M => freeRoom(S, side, M) >= n;
  if (pos == null) {
    if (canBlock(S, side)) for (const a of ADJ[loc]) if (occ(S, a.to, opp)) out.push({ loc, pos: a.key, cost: at(S, loc, a.key, side).length + n <= need(a.key) ? 0 : 1 });
    if (!dis) for (const a of ADJ[loc]) { const M = a.to; if (occ(S, M, opp) || lock.has(M) || T.noAcross[a.key] || !room(M)) continue; if (!out.some(o => o.loc === M && o.pos == null)) out.push({ loc: M, pos: null, cost: 1 }); }
  } else {
    out.push({ loc, pos: null, cost: 1 }); const M = other(pos, loc);
    if (!dis && !occ(S, M, opp) && !lock.has(M) && !T.noAcross[pos] && room(M)) out.push({ loc: M, pos: null, cost: 1 });
  }
  return out.filter(o => o.cost <= T.cmds);
}
function indepMan(S, ps) {
  const side = S.side, opp = OPP(side), T = S.T, n = ps.length, loc = ps[0].loc, pos = ps[0].pos, out = [];
  if (T.cmds < 1 || (side === 'F' && ps.some(p => !p.org))) return out;
  const lock = lockedSet(S, side);
  for (const a of ADJ[loc]) {
    if (pos != null && pos !== a.key) continue; if (T.noAcross[a.key]) continue;
    const Ld = a.to; if (!occ(S, Ld, opp) || lock.has(Ld) || LOC[Ld].cap < n) continue;
    if (at(S, Ld, a.key, opp).length >= need(a.key)) continue;
    if (syms(a.key, Ld).includes('O') && !ps.some(p => p.t === 'I')) continue;
    out.push(a.key);
  }
  return out;
}
function indepAsl(S, ps) {
  const side = S.side, opp = OPP(side), T = S.T, loc = ps[0].loc, pos = ps[0].pos;
  if (pos == null || T.cmds < 1 || !canBlock(S, side) || (side === 'F' && ps.some(p => !p.org)) || T.noAcross[pos]) return false;
  const Ld = other(pos, loc); if (!at(S, Ld, pos, opp).length || lockedSet(S, side).has(Ld)) return false;
  const ob = syms(pos, Ld).includes('O'); return ps.some(p => p.s >= 2 && p.t !== 'A' && !(ob && p.t === 'C'));
}
function indepBomb(S, p) { // puede declararse
  const side = S.side, opp = OPP(side), T = S.T;
  if (p.dead || p.t !== 'A' || p.loc == null || p.pos == null || T.acted[p.id] || (side === 'F' && !p.org)) return false;
  const M = other(p.pos, p.loc); return occ(S, M, opp) && !syms(p.pos, M).includes('A') && !T.noAcross[p.pos];
}
function compareLegal(g) {
  const S = take(g); if (!S.T || S.over != null) return; const side = S.side;
  if (ROADEVERY++ % 2 === 0) compareRoad(g, S);
  const mine = S.P.filter(p => !p.dead && p.side === side && p.loc != null && !S.T.acted[p.id]);
  const by = {}; for (const p of mine) (by[p.loc + '|' + p.pos] = by[p.loc + '|' + p.pos] || []).push(p);
  for (const k in by) {
    const grp = by[k]; const sets = [];
    for (let i = 0; i < grp.length; i++) { sets.push([grp[i]]); for (let j = i + 1; j < grp.length; j++) { sets.push([grp[i], grp[j]]); for (let l = j + 1; l < grp.length; l++) sets.push([grp[i], grp[j], grp[l]]); } }
    for (const ps of sets.slice(0, 14)) {
      const ids = ps.map(p => p.id); const lab = `ids ${ids} en ${k}`;
      const e1 = g.offRoadDests(ids).map(o => `${o.loc}/${o.pos == null ? '-' : o.pos}/${o.cost}`).sort().join(); const m1 = indepOff(S, ps).map(o => `${o.loc}/${o.pos == null ? '-' : o.pos}/${o.cost}`).sort().join();
      ok('L-off', e1 === m1, `${lab}: marcha off-road motor [${e1}] ≠ oráculo [${m1}]`);
      const e2 = g.maneuverOptions(ids).map(o => o.key).sort().join(); const m2 = indepMan(S, ps).sort().join();
      ok('L-man', e2 === m2, `${lab}: maniobra motor [${e2}] ≠ oráculo [${m2}]`);
      const e3 = !!g.assaultOptions(ids), m3 = indepAsl(S, ps);
      ok('L-asl', e3 === m3, `${lab}: asalto motor ${e3} ≠ oráculo ${m3}`);
    }
    for (const p of grp) { const e = !!(g.bombOptions(p.id) && !g.P(p.id).bomb), m = indepBomb(S, p) && p.bomb == null; ok('L-bomb', e === m, `bombardeo pieza ${p.id}: motor ${e} ≠ oráculo ${m}`); }
  }
}


/* ---------------- enumerador independiente de marchas por carretera (sección 8 y 15) ---------------- */
function indepRoad(S, g, p) {
  const side = S.side, opp = OPP(side), T = S.T, out = new Map();
  if (p.dead || p.side !== side || T.acted[p.id] || (side === 'F' && !p.org)) return out;
  const lock = lockedSet(S, side); const H = Game.HOLD; let start, entry = null;
  if (p.loc != null) { if (p.pos != null) return out; start = p.loc; }
  else if (p.hold) { const h = H[p.hold]; if (S.round < h.round || (p.side === 'A' && p.t === 'A' && S.round < 1)) return out; if (p.side !== (p.hold === 'AU' ? 'A' : 'F')) return out; start = h.loc; entry = p.hold; } else return out;
  const used = c => T.cross[c] || { n: 0, max: 0, dir: null };
  const rec = (loc, step, lastCC, afterEntry, free, sig, usedHere, moved) => {
    if (step >= 3) return;
    const ns = step + 1;
    if (entry && !moved) {
      const eid = 'E_' + entry, u = used(eid);
      if (u.n < 3 && ns > u.max && freeRoom(S, side, H[entry].loc) >= 1) { const to = H[entry].loc; const sg = sig.concat([eid]); out.set(sg.join(','), { dest: to, free: true, atk: null }); if (!(side === 'F' && at(S, to, undefined, 'F').some(x => !x.org))) rec(to, ns, 'any', true, true, sg, usedHere.concat([{ c: eid, from: null }]), true); }
      if (p.hold === 'AU' && sig.length === 0) { const u2 = used('E_PONT'); if (u2.n < 1 && freeRoom(S, side, H[entry].loc) >= 1) out.set('E_PONT', { dest: H[entry].loc, free: true, atk: null }); }
    } else {
      for (const c of D.crossings) {
        if (c.a !== loc && c.b !== loc) continue; const to = c.a === loc ? c.b : c.a;
        if (!moved && false) continue;
        if (moved) { if (afterEntry) { if (!c.main) continue; } else if (c.cc[loc] == null || lastCC == null || c.cc[loc] !== lastCC) continue; }
        const u = used(c.id); if (u.n >= 3 || ns <= u.max) continue; if (u.dir && u.dir !== loc + '>' + to) continue;
        if (usedHere.some(x => x.c === c.id && x.from !== loc)) continue;
        const ak = g.d.crossById[c.id].appKey; if (ak != null && T.noAcross[ak]) continue;
        if (T.noRoad[to] && !occ(S, to, opp)) continue;
        const f2 = free && c.main, sg = sig.concat([c.id]);
        if (occ(S, to, opp)) {
          if (p.t !== 'C' || !p.org || T.roadAtk[c.id] || lock.has(to)) continue;
          const aks = []; for (const a of ADJ[loc]) { if (a.to !== to) continue; if (at(S, to, a.key, opp).length >= need(a.key)) continue; if (syms(a.key, to).includes('O') && p.t !== 'I') continue; if (LOC[to].cap < 1) continue; aks.push(a.key); }
          if (aks.length) { out.set(sg.join(','), { dest: to, free: f2, atk: aks.sort().join() }); rec(to, ns, c.cc[to], false, f2, sg, usedHere.concat([{ c: c.id, from: loc }]), true); /* §8: la marcha continúa tras la victoria del atacante */ } continue;
        }
        if (lock.has(to) || freeRoom(S, side, to) < 1) continue;
        out.set(sg.join(','), { dest: to, free: f2, atk: null });
        if (side === 'F' && at(S, to, undefined, 'F').some(x => !x.org)) continue;
        rec(to, ns, c.cc[to], false, f2, sg, usedHere.concat([{ c: c.id, from: loc }]), true);
      }
    }
    rec(loc, ns, lastCC, afterEntry, free, sig.concat(['W']), usedHere, moved);
  };
  rec(start, 0, null, false, true, [], [], false);
  // normaliza: quita esperas finales y descarta rutas sin cruces
  const res = new Map();
  for (const [k, v] of out) { if (!v.free && T.cmds < 1) continue; const a = k.split(','); while (a.length && a[a.length - 1] === 'W') a.pop(); if (!a.length || a.every(x => x === 'W')) continue; res.set(a.join(','), v); }
  return res;
}
function compareRoad(g, S) {
  for (const p of S.P) {
    if (p.dead || p.side !== S.side || S.T.acted[p.id]) continue;
    if (p.loc != null && p.pos != null) continue;
    const e = new Map(); for (const r of g.roadPaths(p.id)) e.set(r.steps.map(x => x === 'W' ? 'W' : x.c).join(','), { dest: r.dest, free: !!r.free, atk: r.atk ? r.atk.slice().sort().join() : null });
    const m = indepRoad(S, g, p);
    const ks = new Set([...e.keys(), ...m.keys()]); let bad = [];
    for (const k of ks) { const a = e.get(k), b = m.get(k); if (!a || !b || a.dest !== b.dest || a.free !== b.free || a.atk !== b.atk) bad.push(`${k}: motor ${JSON.stringify(a)} oráculo ${JSON.stringify(b)}`); }
    ok('L-road', !bad.length, `pieza ${p.id} (${p.side}${p.t}) en ${p.loc ?? p.hold}: ${bad.length} rutas distintas, p.ej. ${bad.slice(0, 2).join(' || ')}`);
  }
}

/* ---------------- controladores aleatorios ---------------- */
function mulberry(seed) { let a = seed >>> 0; return () => { let t = a += 0x6D2B79F5; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
class RandCtl {
  constructor(rnd, rec) { this.r = rnd; this.rec = rec; }
  pick(a) { return a[Math.floor(this.r() * a.length)]; }
  async decide(req, g) {
    const o = req.options || [], P = id => g.P(id), r = this.r; let ans;
    switch (req.type) {
      case 'defResponse': { const n = Math.floor(r() * (req.max + 1)); ans = this.shuffle(o.map(x => x.id)).slice(0, n); break; }
      case 'defLeaders': case 'counter': {
        const max = req.max, ids = this.shuffle(o.map(x => x.id)); const k = Math.floor(r() * (max + 1)); const ch = [];
        for (const id of ids) { if (ch.length >= k) break; if (ch.length && P(id).t !== P(ch[0]).t) continue; if (req.type === 'counter' && P(id).s < 2) continue; ch.push(id); }
        ans = ch; break;
      }
      case 'atkPieces': {
        const pool = this.shuffle(o.slice()); const el = pool.filter(x => x.canLead); const maxL = req.data.wide ? 2 : 1;
        const lt = this.pick(el); const leaders = [lt.id]; if (maxL === 2 && r() < 0.6) { const m = el.find(x => x.id !== lt.id && P(x.id).t === P(lt.id).t); if (m) leaders.push(m.id); }
        const pieces = leaders.slice(); for (const x of pool) { if (pieces.length >= 3) break; if (!pieces.includes(x.id) && r() < 0.6) pieces.push(x.id); }
        ans = { pieces, leaders }; break;
      }
      case 'artDefense': ans = r() < 0.6 ? this.pick(o.slice(1)).id : -1; break;
      case 'advance': ans = r() < 0.5 ? 1 : 0; break;
      case 'continuation': {
        const plan = {}; const cmds = req.data.extraCost; const cavs = req.data.cavs; const ks = req.data.targets; let dests = new Set();
        for (const id of cavs) { if (r() < 0.65) { const k = this.pick(ks); plan[id] = k; } else plan[id] = null; }
        // asegura que el plan es asumible
        const stays = (req.data.all || []).some(i => !cavs.includes(i) && !g.P(i).dead) || cavs.some(i => plan[i] == null);
        const ds = new Set(cavs.map(i => plan[i]).filter(x => x != null)); const extra = Math.max(0, ds.size + (stays ? 1 : 0) - 1);
        if (extra > cmds) { for (const id of cavs) plan[id] = null; }
        ans = plan; break;
      }
      case 'returnMorale': ans = r() < 0.5 ? this.pick(o).id : -1; break;
      case 'moraleMove': ans = r() < 0.5 ? this.pick(o).id : -1; break;
      default: ans = o.length ? this.pick(o).id : null;
    }
    this.rec.push({ type: req.type, side: req.side, opts: o.map(x => x.id), data: JSON.parse(JSON.stringify(req.data || {})), ans: JSON.parse(JSON.stringify(ans === undefined ? null : ans)) });
    return ans;
  }
  shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
}

/* ---------------- instrumentación de acciones ---------------- */
let REC = null, GAME = null, ROADEVERY = 0;
async function audited(g, act, run) {
  const S0 = take(g); REC.length = 0; CUR.act = JSON.stringify(act).slice(0, 140);
  const ret = await run();
  const Z = take(g); const recd = REC.slice();
  const accepted = act.k === 'end' ? !(ret && ret.ok === false) : !(ret && ret.ok === false);
  if (!accepted) { const d = diff(S0, Z); ok('R-refuse', d.length === 0, `acción rechazada (${ret && ret.err}) pero cambió el estado: ${d.slice(0, 3)}`); return ret; }
  const E = shadow(S0, act, recd, Z);
  if (E == null) { ok('R-endrefused', false, 'el motor aceptó terminar el turno pero el oráculo lo rechaza'); return ret; }
  const d = diff(E, Z); ok('X-' + act.k, d.length === 0, d.slice(0, 5).join(' | '));
  if (d.length && process.env.DBG) { console.error('ACT', JSON.stringify(act)); console.error('PRE', JSON.stringify(S0.P.filter(p => !p.dead))); console.error('REC', JSON.stringify(recd)); console.error('POST', JSON.stringify(Z.P.filter(p => !p.dead))); }
  return ret;
}

/* ---------------- jugador aleatorio ---------------- */
function enumerateActions(g) {
  const acts = AIm.enumerate(g).map(a => {
    switch (a.k) { case 'off': return { k: 'off', ids: a.ids, d: { loc: a.d.loc, pos: a.d.pos == null ? null : a.d.pos } }; case 'road': return { k: 'road', id: a.id, steps: a.steps, atk: a.atk }; default: return a; }
  });
  return acts;
}
async function play(seed, opts) {
  CUR.seed = seed; const rnd = mulberry(seed * 7919 + 13); REC = []; const ctl = { A: new RandCtl(rnd, REC), F: new RandCtl(rnd, REC) };
  const g = Game.create(D, { seed }, ctl); GAME = g; let turns = 0;
  const wA = opts && opts.aggr != null ? opts.aggr : 0.55;
  while (!g.s.over && turns++ < 40) {
    const side = g.s.side; let guard = 0;
    const stopP = 0.04 + rnd() * 0.12;
    while (!g.s.over && guard++ < 30) {
      CUR.act = 'legal'; compareLegal(g);
      const acts = enumerateActions(g); if (!acts.length || rnd() < stopP) break;
      const MODES = [['man', 'asl', 'bc', 'bd'], ['bd', 'bc'], ['asl'], ['rc', 'road'], ['org', 'off'], ['man'], ['off', 'asl', 'bd'], ['road']];
      const kinds = MODES[(opts && opts.mode) || 0]; const atk = acts.filter(a => kinds.includes(a.k));
      let a; if (atk.length && rnd() < wA) a = atk[Math.floor(rnd() * atk.length)]; else a = acts[Math.floor(rnd() * acts.length)];
      await audited(g, a, () => AIm.apply(g, a));
    }
    if (g.s.over) break;
    // terminar turno (organizando lo que haga falta)
    let tries = 0, r;
    for (;;) {
      r = await audited(g, { k: 'end' }, () => g.endTurn());
      if (r.ok || tries++ > 6) break;
      const m = /Organizar en (\d+)/.exec(r.err || ''); if (!m) break;
      const ids = g.at(+m[1], undefined, 'F').filter(p => !p.org).map(p => p.id).slice(0, g.organizeLimit([]));
      if (g.T.cmds < 1 || !ids.length) { break; }
      await audited(g, { k: 'org', ids }, async () => g.organize(ids));
    }
    if (!r.ok) { cov('stuck'); break; }
  }
  // invariantes finales
  return g;
}


/* ---------------- fuzzer de escenarios aleatorios densos (alcanza ramas raras) ---------------- */
async function playScenario(seed) {
  CUR.seed = 's' + seed; const rnd = mulberry(seed * 104729 + 7); REC = [];
  const ctl = { A: new RandCtl(rnd, REC), F: new RandCtl(rnd, REC) }; const g = Game.create(D, { seed }, ctl); GAME = g; const s = g.s;
  const R = n => Math.floor(rnd() * n), pk = a => a[R(a.length)];
  for (const p of s.pieces) { p.dead = true; p.loc = null; p.pos = null; p.hold = null; p.bomb = null; p.bombTurn = undefined; p.org = false; }
  s.round = R(16); s.side = rnd() < 0.5 ? 'A' : 'F'; s.over = null; s.unc = { A: 3 + R(5), F: 3 + R(5) }; s.com = { A: {}, F: {} }; s.xfer = { A: {}, F: {} }; s.lastEnter = {};
  const nA = 0; const free = side => s.pieces.filter(p => p.dead && p.side === side && !p.hold);
  const put = (side, loc, pos) => { const c = free(side); if (!c.length) return null; const p = pk(c); p.dead = false; p.s = 1 + R(p.max || p.s || 3); p.loc = loc; p.pos = pos; p.org = side === 'F' ? rnd() < 0.85 : false; if (p.t === 'A' && rnd() < 0.5) p.bombTurn = s.round * 2 + (R(2)) - (R(3)); return p; };
  // región: un locale central con vecinos
  const L0 = pk(D.locales).id; const nb = ADJ[L0]; const regions = [L0].concat(nb.map(a => a.to));
  const tidy = new Set(regions);
  for (const L of regions) { const cap = LOC[L].cap; const sideOcc = rnd() < 0.75 ? pk(['A', 'F']) : null; for (const sd of ['A', 'F']) { if (sd !== sideOcc && !(L === L0 && rnd() < 0.5)) { if (rnd() < 0.7) continue; } const n = 1 + R(Math.min(cap, 4)); for (let i = 0; i < n; i++) put(sd, L, null); } }
  // piezas en aproximaciones
  for (const a of nb) { if (rnd() < 0.7) { for (const sd of ['A', 'F']) { const opp = OPP(sd); if (!occ(take(g), a.to, opp) && !s.pieces.some(p => !p.dead && p.loc === a.to && p.side === opp)) continue; const mine = s.pieces.filter(p => !p.dead && p.loc === L0 && p.pos == null && p.side === sd); const k = Math.min(mine.length, need(a.key) + R(2)); for (let i = 0; i < k; i++) if (rnd() < 0.8) mine[i].pos = a.key; } } }
  // enfrentamientos en aproximaciones (para asaltos): ambos lados bloquean la misma aproximación
  for (const a of nb) { if (rnd() > 0.55) continue; const sdA = pk(['A', 'F']), sdD = OPP(sdA); const atk = s.pieces.filter(p => !p.dead && p.loc === L0 && p.side === sdA && p.pos == null); const def = s.pieces.filter(p => !p.dead && p.loc === a.to && p.side === sdD && p.pos == null); if (!atk.length || !def.length) continue; atk.slice(0, 1 + R(3)).forEach(p => p.pos = a.key); def.slice(0, 1 + R(need(a.key))).forEach(p => p.pos = a.key); }
  // coherencia: sin mezcla F organizada/desorganizada (salvo que lo diga el azar de la regla 14: se normaliza como lo haría el juego)
  for (const L of tidy) g.mixCheck(L);
  // capacidad: elimina el exceso
  for (const L of tidy) for (const sd of ['A', 'F']) { let ps = s.pieces.filter(p => !p.dead && p.loc === L && p.side === sd); while (ps.length > LOC[L].cap) { const p = ps.pop(); p.dead = true; p.loc = null; p.pos = null; } }
  g.startTurn();
  if (rnd() < 0.5) { const T = g.T; T.cmds = 1 + R(3); for (const a of nb) { if (rnd() < 0.2) T.noAcross[a.key] = true; if (rnd() < 0.25) T.man[a.key] = 1; } for (const c of D.crossings.filter(c => regions.includes(c.a) && regions.includes(c.b))) if (rnd() < 0.3) T.cross[c.id] = { n: R(4), max: R(3), dir: rnd() < 0.5 ? c.a + '>' + c.b : c.b + '>' + c.a }; }
  // piezas con bombardeo declarado hace dos turnos (listas para completar)
  for (const p of s.pieces) if (!p.dead && p.t === 'A' && p.pos != null && p.side === s.side && rnd() < 0.5) { p.bomb = { turn: g.turnIdx() - 2 }; p.bombTurn = g.turnIdx() - 2; }
  let steps = 1 + R(6);
  while (!s.over && steps-- > 0) {
    CUR.act = 'legal'; compareLegal(g);
    const acts = enumerateActions(g); if (!acts.length) break;
    const MODES = [['asl'], ['man', 'asl'], ['bc', 'bd', 'asl'], ['road', 'rc'], ['org', 'off', 'asl']]; const kinds = MODES[R(MODES.length)];
    const pr = acts.filter(a => kinds.includes(a.k)); const a = pr.length && rnd() < 0.8 ? pk(pr) : pk(acts);
    await audited(g, a, () => AIm.apply(g, a));
  }
  if (!s.over) { for (let t = 0; t < 7 && !s.over; t++) { const r = await audited(g, { k: 'end' }, () => g.endTurn()); if (r.ok) break; const m = /Organizar en (\d+)/.exec(r.err || ''); if (!m) break; const ids = g.at(+m[1], undefined, 'F').filter(p => !p.org).map(p => p.id).slice(0, g.organizeLimit([])); if (g.T.cmds < 1 || !ids.length) break; await audited(g, { k: 'org', ids }, async () => g.organize(ids)); } }
}

async function main() {
  if (process.argv[2] === "scen") { const N = +process.argv[3] || 2000, s0 = +process.argv[4] || 1; const t0 = Date.now(); for (let i = 0; i < N; i++) await playScenario(s0 + i); let checks = 0; for (const k in REG) checks += REG[k].n; console.log(JSON.stringify({ scenarios: N, seconds: (Date.now() - t0) / 1000, checks, violations: V.length, cov: COV, bad: Object.entries(REG).filter(([, v]) => v.bad).map(([k, v]) => k + ':' + v.bad + '/' + v.n), reg: REG, sample: V.slice(0, +process.argv[5] || 25) }, null, 1)); return; }
  const N = +process.argv[2] || 20, s0 = +process.argv[3] || 70000; const t0 = Date.now(); const st = { games: 0, rounds: 0, over: {} };
  for (let i = 0; i < N; i++) { const g = await play(s0 + i, { aggr: 0.35 + 0.5 * ((i % 5) / 4), mode: i % 8 }); st.games++; st.rounds += g.s.round; const w = g.s.over ? g.s.over.why.replace(/\d+/g, 'N').slice(0, 34) : 'sin fin'; st.over[w] = (st.over[w] || 0) + 1; }
  let checks = 0; for (const k in REG) checks += REG[k].n;
  console.log(JSON.stringify({ stats: st, seconds: (Date.now() - t0) / 1000, checks, rules: Object.keys(REG).length, violations: V.length, cov: COV, reg: REG, bad: Object.entries(REG).filter(([, v]) => v.bad).map(([k, v]) => k + ':' + v.bad + '/' + v.n), sample: V.slice(0, +process.argv[4] || 25) }, null, 1));
}
if (require.main === module) main().catch(e => { console.error(e); process.exit(1); });
module.exports = { play, playScenario, V, REG, COV, take, RandCtl, mulberry, enumerateActions, D, ADJ, APP, LOC, CR, need, OPP };
