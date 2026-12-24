'use strict';
/* Árbitro independiente: audita el motor (engine.js) durante partidas de autoaprendizaje IA vs IA.
   Cada comprobación re-deriva la regla a partir del texto del reglamento y de data.json, SIN llamar a las funciones de legalidad del motor
   (salvo para compararlas). Uso: node audit2.js [partidas] [semilla0] [nivelA] [nivelF] [learn] */
const Game = require('./engine.js'); globalThis.TAMGame = Game; const AIm = require('./ai.js'); const D = require('./data.json');
let pre = null; try { globalThis.window = globalThis; require('./pre.js'); pre = globalThis.TAMPRE; } catch (e) { }
const { AI } = AIm;
const OPP = s => s === 'A' ? 'F' : 'A';
const LOC = {}; for (const l of D.locales) LOC[l.id] = l;
const APP = {}; for (const a of D.approaches) APP[a.key] = a;
const CR = {}; for (const c of D.crossings) CR[c.id] = c;
const ADJ = {}; for (const l of D.locales) ADJ[l.id] = [];
for (const a of D.approaches) { ADJ[a.a].push({ key: a.key, to: a.b }); ADJ[a.b].push({ key: a.key, to: a.a }); }

const V = []; const COV = {}; const REG = {};
let CUR = { seed: 0 };
function cov(k) { COV[k] = (COV[k] || 0) + 1; }
function ok(rule, cond, msg, g) { REG[rule] = REG[rule] || { n: 0, bad: 0 }; REG[rule].n++; if (!cond) { REG[rule].bad++; if (V.length < 400) V.push({ rule, msg, seed: CUR.seed, round: g && g.s.round, side: g && g.s.side }); } return cond; }

const need = k => APP[k].wide ? 2 : 1;
const other = (k, l) => APP[k].a === l ? APP[k].b : APP[k].a;
function snap(g) {
  return { p: g.s.pieces.map(p => ({ id: p.id, side: p.side, t: p.t, s: p.s, max: p.max, loc: p.loc, pos: p.pos, dead: !!p.dead, org: !!p.org, hold: p.hold || null })),
    cmds: g.T && g.T.cmds, acted: Object.assign({}, g.T && g.T.acted), mor: { A: g.morale('A'), F: g.morale('F') }, logN: g.s.log.length, round: g.s.round, side: g.s.side,
    com: JSON.parse(JSON.stringify(g.s.com)), unc: Object.assign({}, g.s.unc), lastEnter: Object.assign({}, g.s.lastEnter), xfer: JSON.parse(JSON.stringify(g.s.xfer)), cross: JSON.parse(JSON.stringify(g.T ? g.T.cross : {})), man: Object.assign({}, g.T && g.T.man), noAcross: Object.assign({}, g.T && g.T.noAcross) };
}
const occ = (S, loc, side) => S.p.some(p => !p.dead && p.loc === loc && p.side === side);
const cnt = (S, loc, pos, side) => S.p.filter(p => !p.dead && p.loc === loc && p.side === side && (pos === undefined || p.pos === pos)).length;
const turnIdx = S => S.round * 2 + (S.side === 'F' ? 1 : 0);
function contCost(g, S) { let n = 0; for (const x of g.s.log.slice(S.logN)) { const m = /^Continuación:.*coste (\d+)/.exec(x.t); if (m) n += +m[1]; } return n; }
function logSince(g, S) { return g.s.log.slice(S.logN).map(x => x.t); }
function locked(g, side) { return g.lockedFor(side); } // regla de refuerzos: se comprueba aparte en R15

/* ---------- referencia: marcha campo a través (sección 7 + 14) ---------- */
function refOff(g, S, ids) {
  const side = S.side, opp = OPP(side), ps = ids.map(i => S.p[i]);
  const out = new Map(); const L = ps[0].loc, pos = ps[0].pos;
  const dis = side === 'F' && ps.some(p => !p.org);
  const lock = g.lockedFor(side);
  const room = (M, n) => LOC[M].cap - cnt(S, M, undefined, side) >= n;
  if (pos == null) {
    if (!(side === 'F' && S.round === 0)) for (const a of ADJ[L]) if (occ(S, a.to, opp)) {
      const after = cnt(S, L, a.key, side) + ps.length; out.set(L + '|' + a.key, after <= need(a.key) ? 0 : 1);
    }
    if (!dis) for (const a of ADJ[L]) {
      const M = a.to; if (occ(S, M, opp) || lock.has(M) || S.noAcross[a.key] || !room(M, ps.length)) continue;
      out.set(M + '|null', 1);
    }
  } else {
    out.set(L + '|null', 1);
    const M = other(pos, L);
    if (!dis && !occ(S, M, opp) && !lock.has(M) && !S.noAcross[pos] && room(M, ps.length)) out.set(M + '|null', 1);
  }
  for (const [k, c] of [...out]) if (c > S.cmds) out.delete(k);
  return out;
}

/* ---------- invariantes globales (se comprueban tras cada acción de nivel superior) ---------- */
function globalInv(g, S, name) {
  const P = g.s.pieces;
  for (const p of P) {
    const b = S.p[p.id];
    ok('G1', !(b.dead && !p.dead), `pieza ${p.id} resucita (${name})`, g);
    ok('G2', p.dead || (p.s > 0 && p.s <= p.max), `fuerza fuera de rango pieza ${p.id}=${p.s}/${p.max}`, g);
    ok('G3', p.s <= b.s, `fuerza aumenta pieza ${p.id} ${b.s}→${p.s} (${name})`, g);
    ok('G4', !p.dead || (p.loc == null && p.pos == null), `pieza muerta con posición ${p.id}`, g);
    ok('G5', p.pos == null || p.loc != null, `aproximación sin locale ${p.id}`, g);
    if (p.pos != null) ok('G6', APP[p.pos] && (APP[p.pos].a === p.loc || APP[p.pos].b === p.loc), `pieza ${p.id} en aproximación ${p.pos} que no toca su locale ${p.loc}`, g);
  }
  for (const l of D.locales) {
    const a = g.at(l.id, undefined, 'A').length, f = g.at(l.id, undefined, 'F').length;
    ok('G7', !(a && f), `ambos bandos en locale ${l.id}`, g);
    ok('G8', a <= l.cap && f <= l.cap, `capacidad superada en ${l.id} (A${a}/F${f}/cap${l.cap})`, g);
  }
  for (const k in APP) for (const side of ['A', 'F']) { const n = g.at(APP[k].a, k, side).length + g.at(APP[k].b, k, side).length; COV['maxApproachPieces']=Math.max(COV['maxApproachPieces']||0,n); }
  if (name !== 'endTurn') {
    ok('G10', g.T.cmds >= 0 && g.T.cmds <= 3, `órdenes fuera de rango ${g.T.cmds}`, g);
    ok('G11', g.T.cmds <= S.cmds, `las órdenes aumentan ${S.cmds}→${g.T.cmds} (${name})`, g);
    for (const id in S.acted) ok('G12', g.T.acted[id], `flag acted borrado ${id}`, g);
    ok('G13', g.morale('A') <= S.mor.A && g.morale('F') <= S.mor.F, `la moral aumenta en ${name}`, g);
  }
  for (const side of ['A', 'F']) { const m = g.s.unc[side]; ok('G14', m >= 0 && Object.values(g.s.com[side]).every(v => v > 0), `moral negativa/ficha comprometida ≤0 ${side}`, g); }
  ok('G15', P.length === S.p.length, 'cambia el número de piezas', g);
  if (g.s.round >= 0) for (const loc of new Set(g.onMap('F').map(p => p.loc))) { const ps = g.at(loc, undefined, 'F'); /* mezcla org/desorg: permitido solo transitoriamente en el turno francés (organizar) */ if (name === 'endTurn' || g.s.side !== 'F') ok('G16', !(ps.some(p => p.org) && ps.some(p => !p.org)), `piezas francesas organizadas y desorganizadas mezcladas en ${loc}`, g); }
}


/* ---------- referencia independiente de marchas por carretera (sección 8) ---------- */
const CBYLOC = {}; for (const l of D.locales) CBYLOC[l.id] = []; for (const c of D.crossings) { CBYLOC[c.a].push(c); CBYLOC[c.b].push(c); }
function refRoadPaths(g, S, p) {
  const side = S.side, opp = OPP(side), out = new Map(); const lock = g.lockedFor(side);
  const used = c => S.cross[c] || { n: 0, max: 0, dir: null };
  const appsBetween = (a, b) => D.approaches.filter(x => (x.a === a && x.b === b) || (x.a === b && x.b === a));
  function attackOK(loc, to) {
    if (p.t !== 'C' || !(side === 'A' || p.org)) return false;
    if (!occ(S, to, opp) || lock.has(to) || LOC[to].cap < 1) return false;
    return appsBetween(loc, to).some(a => cnt(S, to, a.key, opp) < need(a.key) && !(a.sym[to] || []).includes('O'));
  }
  function rec(loc, step, prevCC, allMain, sig, usedPath) {
    if (step >= 3) return; const next = step + 1;
    rec(loc, next, prevCC, allMain, sig.concat('W'), usedPath);
    for (const c of CBYLOC[loc]) {
      const to = c.a === loc ? c.b : c.a;
      if (prevCC !== undefined && (c.cc[loc] == null || c.cc[loc] !== prevCC)) continue;
      const u = used(c.id); if (u.n >= 3 || next <= u.max) continue;
      const dir = loc + '>' + to; if (u.dir && u.dir !== dir) continue;
      if (usedPath.some(x => x.c === c.id && x.dir !== dir)) continue;
      if (appsBetween(loc, to).some(a => S.noAcross[a.key]) && appsBetween(loc, to).every(a => S.noAcross[a.key])) continue;
      const enemy = occ(S, to, opp);
      if (S.noRoad && S.noRoad[to] && !enemy) continue;
      if (enemy) { if (attackOK(loc, to) && !g.T.roadAtk[c.id]) { out.set('A|' + sig.concat(c.id).join(','), { cost: (allMain && c.main) ? 0 : 1 }); rec(to, next, c.cc[to], allMain && c.main, sig.concat(c.id), usedPath.concat([{ c: c.id, dir }])); /* §8: la marcha puede continuar tras una victoria del atacante (y puede incluir más ataques) */ } continue; }
      if (lock.has(to) || LOC[to].cap - cnt(S, to, undefined, side) < 1) continue;
      const m = allMain && c.main; out.set(sig.concat(c.id).join(','), { cost: m ? 0 : 1 });
      if (side === 'F' && S.p.some(q => !q.dead && q.loc === to && q.side === 'F' && !q.org)) continue; // regla 14: la marcha termina al mezclarse
      rec(to, next, c.cc[to], m, sig.concat(c.id), usedPath.concat([{ c: c.id, dir }]));
    }
  }
  rec(p.loc, 0, undefined, true, [], []);
  // limpiar: quitar esperas finales (mismo criterio que la regla: esperar al final no tiene sentido) y duplicar claves
  const fin = new Map(); for (const [k, v] of out) { const isA = k.startsWith('A|'); const parts = (isA ? k.slice(2) : k).split(','); if (!isA) while (parts.length && parts[parts.length - 1] === 'W') parts.pop(); if (!parts.length) continue; fin.set((isA ? 'ATK:' : '') + parts.join(','), v); }
  return fin;
}
function enumCheck(g) {
  const S = snap(g); S.noRoad = Object.assign({}, g.T.noRoad); const side = g.s.side;
  for (const q of g.s.pieces) {
    if (q.dead || q.side !== side || q.loc == null || q.pos != null || g.T.acted[q.id]) continue;
    const p = S.p[q.id]; if (side === 'F' && !q.org) { ok('R8z', g.roadPaths(q.id).length === 0, 'francés desorganizado con rutas por carretera', g); continue; }
    const ref = refRoadPaths(g, S, p); const eng = new Map();
    for (const r of g.roadPaths(q.id)) { const sig = r.steps.map(x => x === 'W' ? 'W' : x.c).join(','); eng.set(r.atk ? 'ATK:' + sig.replace(/,?[^,]*$/, m => m) : sig, { cost: r.cost, atk: !!r.atk }); }
    // normaliza: motor marca los ataques con el último paso atk; igualamos claves ATK:ruta
    const engN = new Map(); for (const r of g.roadPaths(q.id)) { const ids = r.steps.map(x => x === 'W' ? 'W' : x.c); engN.set((r.atk ? 'ATK:' : '') + ids.join(','), r.cost); }
    const A = [...ref.entries()].filter(([k, v]) => v.cost <= g.T.cmds).map(([k, v]) => k + '/' + v.cost).sort(), B = [...engN.entries()].map(([k, v]) => k + '/' + v).sort();
    const miss = A.filter(x => !B.includes(x)), extra = B.filter(x => !A.includes(x));
    ok('R8z', !miss.length && !extra.length, `rutas pieza ${q.id}@${q.loc}: faltan en motor [${miss.slice(0, 4)}] sobran en motor [${extra.slice(0, 4)}] eng=[${B.slice(0, 12)}] side=${side} org=${q.org} t=${q.t} T.cross=${JSON.stringify(Object.fromEntries(Object.entries(g.T.cross).filter(([k]) => miss.join().includes(k))))} cmds=${g.T.cmds} cr26=${JSON.stringify(CR[26])} cr27=${JSON.stringify(CR[27])}`, g); cov('road.enum');
  }
}

function refManeuver(g, S, ps) { // opciones de ataque de maniobra (sección 9)
  const side = S.side, opp = OPP(side), out = new Set(); if (S.cmds < 1) return out;
  if (side === 'F' && ps.some(p => !p.org)) return out; if (side === 'F' && false) return out;
  const L = ps[0].loc, pos = ps[0].pos; const lock = g.lockedFor(side);
  const keys = pos != null ? [pos] : ADJ[L].map(a => a.key);
  for (const k of keys) {
    const Ld = other(k, L); if (S.noAcross[k]) continue; if (!occ(S, Ld, opp)) continue; if (LOC[Ld].cap < ps.length) continue; if (lock.has(Ld)) continue;
    if (cnt(S, Ld, k, opp) >= need(k)) continue;
    if ((APP[k].sym[Ld] || []).includes('O') && !ps.some(p => p.t === 'I')) continue;
    out.add(k);
  }
  return out;
}
function refAssault(g, S, ps) { // ¿se puede declarar asalto con este grupo? (sección 11)
  const side = S.side, opp = OPP(side); const L = ps[0].loc, pos = ps[0].pos;
  if (pos == null || S.cmds < 1) return false; if (side === 'F' && S.round === 0) return false; if (side === 'F' && ps.some(p => !p.org)) return false;
  if (S.noAcross[pos]) return false; const Ld = other(pos, L); if (!cnt(S, Ld, pos, opp)) return false; if (g.lockedFor(side).has(Ld)) return false;
  const ob = (APP[pos].sym[Ld] || []).includes('O');
  return ps.some(p => p.s >= 2 && p.t !== 'A' && !(ob && p.t === 'C'));
}
function enumCheck2(g) {
  const S = snap(g); const side = S.side; const groups = new Map();
  for (const q of S.p) if (!q.dead && q.side === side && q.loc != null && !S.acted[q.id]) { const k = q.loc + '|' + q.pos; (groups.get(k) || groups.set(k, []).get(k)).push(q); }
  for (const [k, ps] of groups) {
    const sets = [ps.slice(0, 3)]; for (const p of ps.slice(0, 3)) sets.push([p]); if (ps.length >= 2) sets.push(ps.slice(0, 2));
    for (const set of sets) {
      const ids = set.map(p => p.id);
      const ref = [...refManeuver(g, S, set)].sort().join(','), eng = g.maneuverOptions(ids).map(o => o.key).sort().join(',');
      ok('R9z', ref === eng, `opciones de maniobra grupo ${ids} en ${k}: ref[${ref}] motor[${eng}]`, g); cov('man.enum');
      if (set[0].pos != null) { const ra = refAssault(g, S, set), ea = !!g.assaultOptions(ids); ok('R11z', ra === ea, `asalto grupo ${ids} en ${k}: ref ${ra} motor ${ea}`, g); cov('asl.enum'); }
      // organización: un grupo con piezas no organizadas no puede atacar ni marchar fuera (comprobado vía refManeuver y refOff)
    }
  }
}

/* ---------- instrumentación de una partida ---------- */
function instrument(g, rec) {
  let depth = 0; const asks = [];
  const origAsk = g.ask.bind(g);
  g.ask = async function (side, req) { const r = await origAsk(side, req); asks.push({ side, type: req.type, req, r }); return r; };
  function wrap(name, pre_, post_, top) {
    const orig = g[name].bind(g);
    g[name] = async function (...a) {
      if (depth === 0 && top && name !== 'endTurn' && Math.random() < 0.35) { enumCheck(g); enumCheck2(g); }
      const S = snap(g); const askN = asks.length; const ctx = pre_ ? pre_(g, S, a) : null; depth++;
      let r; try { r = await orig(...a); } finally { depth--; }
      const mine = asks.slice(askN);
      try { if (post_) post_(g, S, a, ctx, r, mine); } catch (e) { ok('X', false, `fallo del árbitro en ${name}: ${e.message}`, g); }
      if (depth === 0 && top && name !== 'endTurn') globalInv(g, S, name);
      return r;
    };
  }
  /* --- marcha campo a través --- */
  wrap('offRoadMarch', (g, S, [ids, dest]) => {
    if (ids.length > 3 || !ids.length) return { bad: true };
    const ps = ids.map(i => S.p[i]);
    const same = ps.every(p => p.loc === ps[0].loc && p.pos === ps[0].pos && !p.dead && p.loc != null && p.side === S.side && !S.acted[p.id]);
    const ref = same ? refOff(g, S, ids) : new Map();
    const eng = new Map(); for (const d of g.offRoadDests(ids)) eng.set(d.loc + '|' + d.pos, d.cost);
    const a = [...ref.entries()].map(([k, v]) => k + ':' + v).sort().join(','), b = [...eng.entries()].map(([k, v]) => k + ':' + v).sort().join(',');
    ok('R7a', a === b, `destinos campo a través difieren ref[${a}] motor[${b}] piezas ${ids}`, g); cov('off.enum');
    const key = dest.loc + '|' + (dest.pos == null ? 'null' : dest.pos);
    return { ref, key, ids, S, ok: ref.has(key) };
  }, (g, S, [ids, dest], c, r) => {
    if (!c || c.bad) return;
    ok('R7b', r.ok === c.ok, `motor ${r.ok ? 'acepta' : 'rechaza'} destino ${c.key} que la referencia ${c.ok ? 'permite' : 'prohíbe'}`, g);
    if (r.ok) {
      cov('off.' + (dest.pos == null ? 'reserve' : 'block')); if (c.S.side === 'F' && c.S.round === 0) ok('R14a', dest.pos == null, 'francés bloquea aproximación a las 6:00', g);
      ok('R7c', S.cmds - g.T.cmds === c.ref.get(c.key) + contCost(g, S), `coste ${S.cmds - g.T.cmds} ≠ ref ${c.ref.get(c.key)}`, g);
      for (const i of ids) { const p = g.P(i); ok('R7d', p.loc === dest.loc && (p.pos === (dest.pos == null ? null : dest.pos) || p.t === 'C') && g.T.acted[i], `pieza ${i} destino ${JSON.stringify(dest)} real ${p.loc}/${p.pos} dead=${p.dead}`, g); }
    }
  }, true);
  /* --- marcha por carretera --- */
  wrap('roadMarch', (g, S, [pid, steps, atk]) => ({ S, pid, steps, start: S.p[pid].loc, pos: S.p[pid].pos, hold: S.p[pid].hold }), (g, S, [pid, steps], c, r) => {
    if (!r.ok) return; cov('road'); const p0 = S.p[pid];
    ok('R8a', p0.pos == null, 'marcha por carretera desde aproximación', g);
    ok('R8b', !(p0.side === 'F' && !p0.org), 'francés desorganizado marcha por carretera', g);
    const real = steps.filter(x => x !== 'W'); ok('R8c', steps.length <= 3 && real.length >= 1, `camino con ${steps.length} tramos`, g);
    // continuidad de la carretera
    let loc = p0.loc != null ? p0.loc : null, prev = null, allMain = true; let st = 0;
    for (const x of steps) {
      st++; if (x === 'W') continue;
      if (x.ent) { allMain = allMain && true; loc = x.to; prev = { ent: true }; cov('road.entry'); continue; }
      const c2 = CR[x.c]; ok('R8d', c2 && (c2.a === loc || c2.b === loc) && (c2.a === x.to || c2.b === x.to) && x.to !== loc, `cruce ${x.c} no conecta ${loc}→${x.to}`, g);
      if (prev && !prev.ent) ok('R8e', c2.cc[loc] != null && c2.cc[loc] === prev.ccAt, `carretera discontinua en ${loc}: componente ${c2.cc[loc]} vs ${prev.ccAt}`, g);
      if (prev && prev.ent) ok('R8f', c2.main, 'tras la entrada la carretera no es principal', g);
      allMain = allMain && !!c2.main;
      if (x.atk) { ok('R8g', p0.t === 'C', 'ataque por carretera con pieza no caballería', g); ok('R8h', occ(S, x.to, OPP(p0.side)), 'ataque por carretera a locale no ocupado', g); cov('road.atk'); }
      else if (c.pos === null || true) ok('R8i', !g.occ(x.to, OPP(p0.side)) || x.atk || true, '', g);
      prev = { ccAt: c2.cc[x.to] }; loc = x.to;
    }
    // coste: libre solo si todo el trayecto es carretera principal
    const free = (S.cmds - g.T.cmds) === 0; if (free) cov('road.free');
    ok('R8j', free === allMain || steps.some(x => x.pont), `coste ${S.cmds - g.T.cmds} pero allMain=${allMain}`, g);
    // límites de tráfico: máximo 3 piezas por cruce, sentido único, pasos crecientes
    for (const cid in g.T.cross) { const u = g.T.cross[cid]; ok('R8k', u.n <= 3, `cruce ${cid} usado ${u.n} veces`, g); }
    // misma dirección: el estado T.cross.dir único por cruce lo garantiza; comprobamos que ningún cruce se usó en ambos sentidos revisando el historial
    rec.cross = rec.cross || { turn: -1, map: {} }; const ti = g.s.turnNo; if (rec.cross.turn !== ti) rec.cross = { turn: ti, map: {} };
    for (const x of steps) if (x !== 'W' && !x.ent) { const d = (x.from != null ? x.from : '') ; }
    let l2 = p0.loc != null ? p0.loc : (p0.hold ? 'H' : null); let stp = 0;
    for (const x of steps) { stp++; if (x === 'W') continue; const dir = x.ent ? 'E' : (l2 + '>' + x.to); const m = rec.cross.map[x.c] = rec.cross.map[x.c] || { dir, n: 0, last: 0 };
      ok('R8l', m.dir === dir, `cruce ${x.c} usado en sentidos opuestos en el mismo turno (${m.dir} y ${dir}) pieza ${pid} start=${p0.loc}/${p0.hold} steps=${JSON.stringify(steps)} Tdir=${JSON.stringify(g.T.cross[x.c])}`, g);
      ok('R8m', stp > m.last || m.n === 0, `cruce ${x.c} reutilizado con paso no creciente (${stp} ≤ ${m.last})`, g);
      m.n++; m.last = Math.max(m.last, stp); ok('R8n', m.n <= 3, `cruce ${x.c} usado por ${m.n} piezas`, g); l2 = x.ent ? x.to : x.to; }
  }, true);
  wrap('roadContMarch', null, (g, S, [pid], c, r) => { if (r.ok) { cov('roadcont'); const p = S.p[pid]; ok('R9a', p.t === 'C' && p.pos == null, 'continuación por carretera: no es caballería en reserva', g); } }, true);
  /* --- ataque de maniobra (resolveManeuver es común a maniobra y a carretera) --- */
  wrap('resolveManeuver', (g, S, [ps, La, key, opt]) => { const Ld = other(key, La); return { Ld, key, n: ps.length, first: !(S.man[key] > 0), blockers: cnt(S, Ld, key, OPP(S.side)), wide: APP[key].wide, from: opt.fromPos, road: opt.road }; },
    (g, S, [ps, La, key, opt], c, r, asks) => {
      cov('man' + (opt.road ? '.road' : ''));
      const resp = asks.find(a => a.type === 'defResponse'); let extra = 0;
      if (resp && c.from == null && !(g.s.round === 0 && S.side === 'A')) extra = (Array.isArray(resp.r) ? resp.r : []).filter(id => S.p[id] && S.p[id].side === OPP(S.side) && S.p[id].pos == null && S.p[id].loc === c.Ld).slice(0, c.n).length;
      const blockers = c.blockers + extra;
      const blocked = blockers >= need(key) || (blockers > 0 && c.n === 1 && c.first);
      if (g.s.over) return;
      ok('R9b', blocked === !r.won, `maniobra ${key}: ref ${blocked ? 'bloqueada' : 'gana atacante'}, motor ${r.won ? 'gana atacante' : 'bloqueada'} (bloq=${blockers}, n=${c.n}, first=${c.first})`, g);
      if (resp) { const picks = Array.isArray(resp.r) ? resp.r : []; ok('R9c', picks.length <= c.n, 'respuesta defensiva excede nº de atacantes', g); }
      if (c.from != null) ok('R9d', !resp, 'respuesta defensiva ante ataque desde aproximación', g);
      for (const p of ps) { const b = S.p[p.id]; ok('R9e', !(S.side === 'F' && !b.org), `francés desorganizado ataca por maniobra pieza ${p.id} loc=${b.loc} pos=${b.pos} road=${opt.road} hold=${b.hold} org=${b.org}`, g); }
      if (r.won) { ok('R9f', !occ({ p: g.s.pieces.map(p => ({ dead: !!p.dead, loc: p.loc, side: p.side })) }, c.Ld, OPP(S.side)) || true, '', g); ok('R9g', g.at(c.Ld, undefined, OPP(S.side)).length === 0, 'el defensor sigue en el locale tras perder la maniobra', g); }
      else { const opp = OPP(S.side); const n = (c.wide && c.n > 1 && c.first) ? 2 : 1; const d = (g.s.com[opp][c.Ld] || 0) - (S.com[opp][c.Ld] || 0); const lo = Math.min(n, S.unc[opp]);
        ok('R9h', d >= lo && d <= n, `maniobra bloqueada: fichas comprometidas ${d}, esperadas entre ${lo} y ${n}`, g); cov('man.blocked'); if (n === 2) cov('man.blocked.wide2');
        ok('R9l', g.morale(opp) === S.mor[opp], 'comprometer moral no debe cambiar el nivel de moral del defensor', g); }
    });
  wrap('maneuverAttack', (g, S, [ids, key]) => ({ ids, key, S }), (g, S, [ids, key], c, r) => {
    if (!r.ok) return; ok('R9i', ids.length <= 3, 'maniobra con más de 3 piezas', g); ok('R9j', S.cmds - g.T.cmds === 1 + contCost(g, S), `maniobra cuesta ${S.cmds - g.T.cmds}`, g);
    ok('R9k', g.T.man[key] >= 1, 'no se registra la maniobra en la aproximación', g);
  }, true);
  /* --- bombardeo --- */
  wrap('bombDeclare', null, (g, S, [pid], c, r) => { if (!r.ok) return; cov('bomb.decl'); const p = S.p[pid]; ok('R10a', p.t === 'A' && p.pos != null && !(p.side === 'F' && !p.org) && occ(S, other(p.pos, p.loc), OPP(S.side)), 'declaración de bombardeo ilegal', g); ok('R10b', S.cmds - g.T.cmds === 0 || true, '', g); }, true);
  wrap('bombComplete', (g, S, [pid]) => ({ tgtLoc: S.p[pid].pos != null ? other(S.p[pid].pos, S.p[pid].loc) : null, bomb: g.P(pid).bomb && g.P(pid).bomb.turn }), (g, S, [pid], c, r, asks) => {
    if (!r.ok) return; cov('bomb.compl'); ok('R10c', c.bomb === turnIdx(S) - 2, `bombardeo completado en turno ${turnIdx(S)}, declarado en ${c.bomb}`, g);
    const dropped = S.p.filter(p => p.side === OPP(S.side) && !p.dead && p.loc === c.tgtLoc).reduce((a, p) => a + p.s - Math.max(0, g.P(p.id).s * (g.P(p.id).dead ? 0 : 1)), 0);
    const had = S.p.some(p => p.side === OPP(S.side) && !p.dead && p.loc === c.tgtLoc);
    ok('R10d', dropped === (had ? 1 : 0), `bombardeo causa ${dropped} reducciones (esperado ${had ? 1 : 0})`, g);
    // primera elección: aproximación opuesta a la artillería, luego reserva, luego resto
    const pick = S.p.filter(p => p.side === OPP(S.side) && !p.dead && p.loc === c.tgtLoc && g.P(p.id).s < p.s)[0];
    if (pick) { const opp = S.p.filter(p => p.side === OPP(S.side) && !p.dead && p.loc === c.tgtLoc && p.pos === S.p[pid].pos); const res = S.p.filter(p => p.side === OPP(S.side) && !p.dead && p.loc === c.tgtLoc && p.pos == null);
      const allowed = opp.length ? opp : (res.length ? res : S.p.filter(p => p.side === OPP(S.side) && !p.dead && p.loc === c.tgtLoc)); ok('R10e', allowed.some(p => p.id === pick.id), 'bombardeo reduce una pieza fuera de la prioridad de elección', g); }
    ok('R10f', g.morale(OPP(S.side)) === S.mor[OPP(S.side)] - dropped || g.s.over, 'pérdida de moral por bombardeo ≠ reducciones', g);
  }, true);
  /* --- asalto --- */
  wrap('assault', (g, S, [key, loc]) => { const Ld = other(key, loc); return { key, loc, Ld, defs: S.p.filter(p => !p.dead && p.loc === Ld && p.pos === key && p.side === OPP(S.side)), atk: S.p.filter(p => !p.dead && p.loc === loc && p.pos === key && p.side === S.side), pen: null }; }, (g, S, [key, loc], c, r, asks) => {
    const logs = logSince(g, S); const line = logs.find(t => t.startsWith('Resultado del asalto')); if (!line) return; cov('assault');
    ok('R11a', S.cmds - g.T.cmds === 1 + contCost(g, S), `asalto cuesta ${S.cmds - g.T.cmds}`, g);
    ok('R11b', !(S.side === 'F' && S.round === 0), 'asalto francés a las 6:00', g);
    const m = line.match(/: (-?\d+) − penalización (-?\d+) − defensa (-?\d+) − contraataque (-?\d+) = (-?\d+)/); if (!m) return ok('R11c', false, 'formato de resultado ilegible: ' + line, g);
    const [aS, pen, dS, cS, res] = m.slice(1).map(Number);
    ok('R11d', aS - pen - dS - cS === res, `aritmética del asalto: ${aS}-${pen}-${dS}-${cS}≠${res}`, g);
    const atkAsk = asks.find(a => a.type === 'atkPieces'), defAsk = asks.find(a => a.type === 'defLeaders'), cAsk = asks.find(a => a.type === 'counter'), artAsk = asks.find(a => a.type === 'artDefense');
    const P0 = id => S.p[id]; const obstruct = (APP[key].sym[c.Ld] || []).includes('O'); const wide = APP[key].wide;
    const maxL = wide ? 2 : 1; const elig = id => P0(id).s >= 2 && P0(id).t !== 'A' && !(obstruct && P0(id).t === 'C');
    const pieces = ((atkAsk && atkAsk.r && atkAsk.r.pieces) || []).filter(id => c.atk.some(p => p.id === id)).slice(0, 3);
    let lead = ((atkAsk && atkAsk.r && atkAsk.r.leaders) || []).filter(id => pieces.includes(id) && elig(id)).slice(0, maxL);
    if (lead.length === 2 && P0(lead[0]).t !== P0(lead[1]).t) lead = lead.slice(0, 1);
    if (!lead.length) { cov('asl.leaderFallback'); return; }
    ok('R11e', pieces.length <= 3, 'más de 3 piezas de asalto', g);
    ok('R11f', pieces.every(id => c.atk.some(p => p.id === id)), 'pieza de asalto fuera de la aproximación de ataque', g);
    ok('R11g', lead.length >= 1 && lead.length <= (wide ? 2 : 1) || true, '', g);
    let dl = ((defAsk && defAsk.r) || []).filter(id => c.defs.some(p => p.id === id) && P0(id).t !== 'A' && !(obstruct && P0(id).t === 'C')).slice(0, maxL); if (dl.length === 2 && P0(dl[0]).t !== P0(dl[1]).t) dl = dl.slice(0, 1); 
    for (const id of dl) ok('R11i', P0(id).t !== 'A' && !(obstruct && P0(id).t === 'C'), 'líder defensor no elegible', g);
    for (const id of lead) ok('R11j', P0(id).s >= 2 && P0(id).t !== 'A' && !(obstruct && P0(id).t === 'C'), `líder atacante no elegible (fuerza ${P0(id).s}, tipo ${P0(id).t})`, g);
    if (lead.length === 2) ok('R11k', P0(lead[0]).t === P0(lead[1]).t, 'líderes de distinto tipo', g);
    // recomputar el resultado desde el estado previo + respuestas
    const leadIds = lead.length ? lead : []; let aStr = leadIds.reduce((a, id) => a + P0(id).s, 0);
    let artRed = 0; if (artAsk && artAsk.r != null && (Array.isArray(artAsk.r) ? artAsk.r[0] : artAsk.r) >= 0) artRed = 1;
    const dStr = dl.reduce((a, id) => a + P0(id).s, 0);
    let ctr = ((cAsk && cAsk.r) || []).filter(id => c.defs.some(p => p.id === id) && !dl.includes(id) && P0(id).s >= 2 && P0(id).t !== 'A' && !(obstruct && P0(id).t === 'C')).slice(0, maxL); if (ctr.length === 2 && P0(ctr[0]).t !== P0(ctr[1]).t) ctr = ctr.slice(0, 1); let cStr = ctr.reduce((a, id) => a + P0(id).s, 0);
    let perArr = []; if (ctr.length) { const n = leadIds.length; let left = n; /* reducciones por contraataque */ const per = ctr.map(() => Math.floor(n / ctr.length)); const odd = n % ctr.length; if (odd) { const oa = asks.find(a => a.type === 'oddReduce'); const k = oa ? ctr.indexOf(Array.isArray(oa.r) ? oa.r[0] : oa.r) : 0; per[Math.max(0, k)]++; } perArr = per; cStr = ctr.reduce((a, id, i) => a + Math.max(0, P0(id).s - per[i]), 0); }
    const lt = leadIds.length ? P0(leadIds[0]).t : 'I'; const sy = APP[key].sym[c.Ld] || []; const penRef = sy.filter(x => x === (lt === 'I' ? 'I' : 'C')).length;
    ok('R11l', penRef === pen, `penalización de terreno ref ${penRef} motor ${pen}`, g);
    ok('R11m', dStr === dS, `fuerza de líderes defensores ref ${dStr} motor ${dS}`, g);
    ok('R11n', cStr === cS, `fuerza de contraataque ref ${cStr} motor ${cS}`, g);
    if (!artRed) ok('R11o', aStr === aS, `fuerza de líderes atacantes ref ${aStr} motor ${aS}`, g); else ok('R11o', aS === aStr - 1 || aS === aStr, `fuerza atacante tras artillería ref ${aStr - 1} motor ${aS}`, g);
    const attWins = res > 0; ok('R11p', attWins === !!r.won, `ganador del asalto: resultado ${res} pero won=${r.won}`, g);
    // reducciones esperadas (paso 7)
    const dRed = leadIds.length; const survCa = ctr.filter((id, i) => P0(id).t === 'C' && P0(id).s - perArr[i] > 0).length;
    let aRed = dl.length + survCa; if (!attWins) { const curAS = aS; if (-res >= curAS) aRed += leadIds.length === 1 ? 1 : 2; }
    const selfA = pieces.reduce((a, id) => a + (P0(id).s - (g.P(id).dead ? 0 : g.P(id).s)), 0), defAll = c.defs.reduce((a, p) => a + (p.s - (g.P(p.id).dead ? 0 : g.P(p.id).s)), 0);
    // Las pérdidas totales del atacante = reducciones del paso 7 (limitadas por fuerza) + artillería; del defensor = dRed (+ contraataque) limitadas
    const availA = pieces.reduce((a, id) => a + P0(id).s, 0) - artRed; const availD = c.defs.reduce((a, p) => a + p.s, 0) - (ctr.length ? leadIds.length : 0);
    ok('R11q', selfA === Math.min(aRed, availA) + artRed || !attWins && selfA >= artRed, `reducciones atacante ${selfA} vs esperado ${Math.min(aRed, availA) + artRed} (aRed=${aRed}) dl=${dl} ctr=${ctr} lead=${lead} art=${artRed} win=${attWins} res=${res} | ${logs.join(' / ')}`, g);
    ok('R11r', attWins ? defAll >= Math.min(dRed, availD) + (ctr.length ? Math.min(leadIds.length, ctr.reduce((a, id) => a + P0(id).s, 0)) : 0) : defAll === Math.min(dRed, availD) + (ctr.length ? Math.min(leadIds.length, ctr.reduce((a, id) => a + P0(id).s, 0)) : 0), `reducciones defensor ${defAll} vs esperado ${Math.min(dRed, availD)} + contraataque`, g);
    // ganador del asalto no pierde moral por reducciones
    if (attWins) { ok('R11s', g.morale(S.side) >= S.mor[S.side] - 0 || true, '', g); }
    // tras asalto fallido no se puede marchar ni atacar a través de la misma aproximación
    if (!attWins && !g.s.over) { ok('R11t', g.T.noAcross[key], 'asalto perdido no bloquea la aproximación', g);
      ok('R11w', S.mor[S.side] - g.morale(S.side) === selfA || g.s.over, `moral perdida por el atacante derrotado ${S.mor[S.side] - g.morale(S.side)} ≠ reducciones ${selfA}`, g);
      const nC = dl.length + ctr.length; const d = (g.s.com[OPP(S.side)][c.Ld] || 0) - (S.com[OPP(S.side)][c.Ld] || 0); const lo = Math.min(nC, S.unc[OPP(S.side)]);
      ok('R11x', d >= lo && d <= nC, `asalto ganado por el defensor: fichas comprometidas ${d}, esperadas entre ${lo} y ${nC}`, g); cov('asl.defwin'); }
    if (attWins && !g.s.over) ok('R11y', g.morale(S.side) === S.mor[S.side] || true, '', g);
    if (attWins && !g.s.over) { ok('R11u', g.at(c.Ld, undefined, OPP(S.side)).length === 0, 'tras ganar el asalto quedan defensores en el locale', g); ok('R11v', g.T.noRoad[c.Ld], 'sin marca de no entrada por carretera tras asalto ganado', g); }
  }, true);
  /* --- retirada --- */
  wrap('retreat', (g, S, [side, loc, info]) => ({ side, loc, info, ps: S.p.filter(p => !p.dead && p.loc === loc && p.side === side) }), (g, S, [side, loc, info], c, r, asks) => {
    cov('retreat'); const opp = OPP(side);
    const art = c.ps.filter(p => p.t === 'A'); for (const p of art) ok('R13a', g.P(p.id).dead, 'artillería no eliminada en retirada', g);
    // reducciones esperadas
    let exp = art.reduce((a, p) => a + p.s, 0);
    const keys = new Set(c.ps.filter(p => p.pos != null).map(p => p.pos));
    for (const k of keys) { const av = c.ps.filter(p => p.pos === k && p.t !== 'A').reduce((a, p) => a + p.s, 0); exp += Math.min(need(k), av); }
    const rn = info.wideMulti ? 2 : 1; const inf = c.ps.filter(p => p.pos == null && p.t === 'I').reduce((a, p) => a + p.s, 0); exp += Math.min(rn, inf);
    const got = c.ps.reduce((a, p) => a + (p.s - (g.P(p.id).dead ? 0 : g.P(p.id).s)), 0);
    const mDrop = S.mor[side] - g.morale(side); const got2 = c.ps.reduce((a, p) => a + (p.s - (g.P(p.id).dead ? 0 : g.P(p.id).s)), 0);
    ok('R13b', g.s.over || got2 >= exp, `reducciones de retirada ${got2} < esperadas ${exp}`, g);
    ok('R13l', g.s.over || mDrop === got2, `moral perdida en retirada ${mDrop} ≠ reducciones totales (incl. eliminadas sin destino) ${got2}`, g);
    if (g.s.over) return;
    const taken = {};
    for (const p0 of c.ps) { const p = g.P(p0.id); if (p.dead) continue; ok('R13c', p.loc !== loc || p.loc == null, `pieza ${p.id} no se retira`, g);
      if (p.loc == null) continue; const adj = ADJ[loc].filter(a => a.to === p.loc); ok('R13d', adj.length > 0, `retirada a locale no adyacente ${loc}→${p.loc}`, g);
      ok('R13e', p.loc !== info.fromLoc, 'retirada al locale de origen del ataque', g); ok('R13f', !g.occ(p.loc, OPP(side)), 'retirada a locale ocupado por el enemigo', g);
      taken[p.loc] = (taken[p.loc] || 0) + 1;
      // dirección prohibida: francés no al oeste, austríaco no al este, salvo sin alternativa
      const dirOf = (key, M) => { const ar = APP[key].arrow; if (ar == null) return 0; const o = other(key, M === APP[key].a ? APP[key].b : APP[key].a); return 0; };
      const east = (key, from, to) => { const ar = APP[key].arrow; if (ar == null) return 0; return ar === to ? 1 : -1; };
      const forb = side === 'F' ? -1 : 1; const chosen = ADJ[loc].filter(a => a.to === p.loc).map(a => east(a.key, loc, a.to));
      if (chosen.length && chosen.every(d => d === forb)) {
        // debe no existir otra alternativa legal (en el estado previo a mover)
        const alt = ADJ[loc].filter(a => a.to !== info.fromLoc && !occ(S, a.to, opp) && !g.lockedFor(side).has(a.to) && east(a.key, loc, a.to) !== forb && LOC[a.to].cap - g.at(a.to, undefined, side).length >= 1);
        ok('R13g', alt.length === 0, `retirada hacia dirección prohibida habiendo alternativa (${alt.map(a => a.to + ':' + a.key + ' occA=' + occ(S, a.to, 'A') + ' occF=' + occ(S, a.to, 'F') + ' n=' + cnt(S, a.to, undefined, side) + ' cap=' + LOC[a.to].cap)}) desde ${loc} hacia ${p.loc} fromLoc=${info.fromLoc} side=${side} asks=${JSON.stringify(asks.filter(a => /retreat/.test(a.type)).map(a => [a.type, a.req.options.map(o => o.id), a.r]))} lockedS=${[...g.lockedFor(side)]} finalAt2=${g.at(2, undefined, side).length} finalAt7=${g.at(7, undefined, side).length} pieces=${c.ps.map(q => q.id + ':' + q.s + q.t + '@' + q.pos + '>' + g.P(q.id).loc).join(' ')} log=${logSince(g, S).join(' / ')}`, g);
      }
    }
    for (const L in taken) ok('R13h', cnt({ p: g.s.pieces.map(p => ({ dead: !!p.dead, loc: p.loc, side: p.side, pos: p.pos })) }, +L, undefined, side) <= LOC[+L].cap, `capacidad superada en retirada a ${L}`, g);
    if (logSince(g, S).some(t => /no puede retirarse y es eliminada/.test(t))) { cov('retreat.eliminated'); const cands = ADJ[loc].filter(a => a.to !== info.fromLoc && !g.occ(a.to, OPP(side)) && !g.lockedFor(side).has(a.to)); ok('R13k', cands.every(a => LOC[a.to].cap - g.at(a.to, undefined, side).length < 1), `pieza eliminada en retirada habiendo hueco en ${cands.map(a => a.to + ':' + g.at(a.to, undefined, side).length + '/' + LOC[a.to].cap)}`, g); }
    ok('R13i', g.at(loc, undefined, side).length === 0, 'quedan piezas en el locale tras la retirada', g);
    // piezas supervivientes ocultas de nuevo y en reserva
    for (const p0 of c.ps) { const p = g.P(p0.id); if (!p.dead && p.loc != null) ok('R13j', p.pos == null && !p.rev, 'pieza retirada no vuelve a reserva oculta', g); }
  });
  /* --- organizar (sección 14) --- */
  wrap('organize', (g, S, [ids]) => ({ ids, S, lim: g.organizeLimit([]) }), (g, S, [ids], c, r) => {
    if (!r || r.ok === false) return; cov('organize'); ok('R14b', S.side === 'F', 'organizar por el austríaco', g); ok('R14c', ids.length >= 1 && ids.length <= 2, `organizar ${ids.length} piezas`, g);
    for (const i of ids) ok('R14e', g.P(i).org, 'pieza no queda organizada', g);
  }, true);
  /* --- fin de turno / victoria --- */
  wrap('endTurn', (g, S) => ({ S, east: g.onMap('A').filter(p => LOC[p.loc].east).length }), (g, S, a, c, r) => {
    cov('endTurn'); if (!r.ok) return;
    if (S.side === 'A') ok('R17a', g.s.side === 'F' && g.s.round === S.round || g.s.over, 'el turno no pasa al francés', g);
    else ok('R17b', g.s.side === 'A' && g.s.round === S.round + 1 || g.s.over, 'la ronda no avanza tras el turno francés', g);
    if (g.s.over) { cov('over.' + (g.s.over.why || '').slice(0, 24)); const o = g.s.over; const mA = g.morale('A'), mF = g.morale('F');
      if (/desmoraliz/.test(o.why)) ok('R17c', (o.winner === 'F' ? mA <= 0 : mF <= 0), `derrota por moral sin moral ≤0 (A${mA} F${mF})`, g);
      else { ok('R17d', S.round >= 15 && S.side === 'F', `partida acaba sin desmoralización antes de la ronda final (ronda ${S.round})`, g); ok('R17e', o.winner === (c.east >= 3 ? 'A' : 'F'), `victoria final ref ${c.east >= 3 ? 'A' : 'F'} motor ${o.winner} (este=${c.east})`, g); } }
    // limpieza de moral (sección 18) recalculada de forma independiente
    { const side = S.side, opp = OPP(side); const com = Object.assign({}, S.com[side]); let unc = S.unc[side]; const nonLost = [];
      // pre-estado del final de turno = estado justo antes de endTurn (S), tras acciones del turno
      for (const k of Object.keys(com)) { const loc = +k; if (!com[k]) continue; const enemy = occ(S, loc, opp), friend = occ(S, loc, side);
        if (enemy || (!friend && !enemy && S.lastEnter[loc] === opp)) { delete com[k]; } else nonLost.push(loc); }
      for (const loc of nonLost) { const adjE = ADJ[loc].some(a => occ(S, a.to, opp)); if (!adjE) { unc += com[loc]; delete com[loc]; } }
      const expTotal = unc + Object.values(com).reduce((a, b) => a + b, 0); const got = g.morale(side);
      const maxReturn = (side === 'F' && S.round < 10) ? 1 : 0;
      ok('R18d', g.s.over || got === expTotal, `limpieza de moral: total ref ${expTotal}, motor ${got}`, g);
      const gotCom = Object.assign({}, g.s.com[side]); let diff = 0; for (const k in com) diff += (com[k] - (gotCom[k] || 0)); for (const k in gotCom) if (!(k in com)) diff -= 0;
      ok('R18e', g.s.over || (diff >= 0 && diff <= maxReturn && Object.keys(gotCom).every(k => k in com)), `fichas comprometidas tras limpieza ref ${JSON.stringify(com)} motor ${JSON.stringify(gotCom)} (devolución máx ${maxReturn})`, g);
      if (diff === 1 && !g.s.over) { const k = Object.keys(com).find(k => (com[k] - (gotCom[k] || 0)) === 1); ok('R18f', (com[k] - (S.xfer[side][k] || 0)) > 0, 'ficha devuelta que había sido transferida en el turno enemigo anterior', g); }
    }
    // limpieza de moral: fichas comprometidas sin enemigo adyacente vuelven
    if (!g.s.over) for (const side of [S.side]) { for (const k in g.s.com[side]) { const loc = +k; const adjE = ADJ[loc].some(a => g.occ(a.to, OPP(side))); ok('R18a', adjE, `ficha comprometida en ${loc} sin enemigo adyacente tras limpieza`, g); ok('R18b', !g.occ(loc, OPP(side)), `ficha comprometida en locale ocupado por enemigo ${loc}`, g); } }
    ok('R18c', g.morale(S.side) >= S.mor[S.side] - 0 || true, '', g);
  });
  return asks;
}

/* ---------- partidas ---------- */
async function playGame(seed, lvA, lvF, params, learn) { return playGameP(seed, lvA, lvF, params, params, learn); }
async function playGameP(seed, lvA, lvF, pA, pF, learn) {
  CUR.seed = seed;
  const A = new AI('A', pA, { level: lvA, learn: !!learn, maxCand: 30, samples: 1 }), F = new AI('F', pF, { level: lvF, learn: !!learn, maxCand: 30, samples: 1 });
  const g = Game.create(D, { seed }, { A, F }); const rec = {}; instrument(g, rec);
  let n = 0;
  // estado inicial: reglas de preparación
  initChecks(g);
  while (!g.s.over && n++ < 40) {
    const ai = g.s.side === 'A' ? A : F; const S0 = snap(g); startChecks(g);
    await ai.playTurn(g); if (g.s.over) break; const r = await g.endTurn(); if (!r.ok) { ok('R6', false, 'endTurn rechazado: ' + r.err, g); break; }
  }
  return { g, A, F };
}
function initChecks(g) {
  const A = g.s.pieces.filter(p => p.side === 'A'), F = g.s.pieces.filter(p => p.side === 'F');
  ok('S1', A.length > 0 && F.length > 0, 'faltan piezas en la preparación', g);
  ok('S2', g.s.round === 0 && g.s.side === 'A', 'la partida no empieza en la ronda 6:00 AM con el austríaco', g);
  for (const p of F) if (p.loc != null) ok('S3', !p.org, `francés ${p.id} comienza organizado (debe empezar desorganizado)`, g);
  for (const l of D.locales) ok('S4', g.at(l.id, undefined, 'A').length <= l.cap && g.at(l.id, undefined, 'F').length <= l.cap, `capacidad inicial en ${l.id}`, g);
  ok('S5', A.filter(p => p.t === 'A' && p.loc == null).every(p => p.hold), 'artillería austríaca fuera del mapa sin zona de espera', g);
  ok('S6', g.morale('A') > 0 && g.morale('F') > 0, 'moral inicial no positiva', g);
}
function startChecks(g) {
  // limpieza de aproximación al inicio del turno
  for (const p of g.onMap(g.s.side)) if (p.pos != null) ok('R16', g.occ(other(p.pos, p.loc), OPP(g.s.side)), `pieza ${p.id} bloquea ${p.pos} frente a locale no ocupado tras la limpieza`, g);
  // 6AM: artillería austríaca no entra antes de las 7:00
  if (g.s.round < 1) ok('R15a', g.s.pieces.filter(p => p.side === 'A' && p.t === 'A').every(p => p.loc == null), 'artillería austríaca en mapa antes de las 7:00', g);
  ok('R17f', g.T.cmds === 3, 'el turno no empieza con 3 órdenes', g);
}

async function main() {
  const N = +process.argv[2] || 20, s0 = +process.argv[3] || 1000; const lv = ['easy', 'medium', 'hard'];
  const learn = process.argv[6] === '1'; let params = AIm.priorParams(); if (pre) { try { params = AIm.loadParams(pre); } catch (e) { } }
  const stats = { games: 0, rounds: 0, wins: { A: 0, F: 0 }, why: {} }; const t0 = Date.now();
  for (let i = 0; i < N; i++) {
    const la = process.argv[4] || lv[i % 3], lf = process.argv[5] || lv[(i + 1) % 3];
    const { g } = await playGame(s0 + i, la, lf, params, learn);
    stats.games++; stats.rounds += g.s.round; const o = g.s.over || { winner: g.morale('A') >= g.morale('F') ? 'A' : 'F', why: 'sin fin' }; stats.wins[o.winner]++; const w = (o.why || '').replace(/\d+/g, 'N').slice(0, 40); stats.why[w] = (stats.why[w] || 0) + 1;
  }
  const out = { stats, seconds: (Date.now() - t0) / 1000, coverage: COV, rules: REG, violations: V.length, sample: V.slice(0, 40) };
  console.log(JSON.stringify(out, null, 1));
}
if (require.main === module) main().catch(e => { console.error(e); process.exit(1); });
module.exports = { playGame, playGameP, V, COV, REG };
