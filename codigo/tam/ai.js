/* Triomphe à Marengo — AI v2
 * - Every optional decision (movement, attack, assault choices, defence, counter-attack, retreats, reductions,
 *   morale choices, cavalry continuation, passing) is sampled from a LEARNED softmax policy (theta), not a fixed rule.
 * - Learning: REINFORCE self-play (train()), parameters persisted by the UI (localStorage) and shipped pre-trained.
 * - 3 levels (easy / medium / hard): temperature, candidate breadth, look-ahead samples and random slips.
 * - The AI does not see the hidden faces of enemy blocks: it searches over determinised worlds (faces shuffled).
 */
(function (root) {
'use strict';
const G = root.TAMGame;
const OPP = G.OPP;

/* ---------------- position evaluation as a feature vector ---------------- */
const FEATS = ['art', 'bomb', 'morale', 'str', 'adv', 'east', 'org', 'block', 'thr', 'rsv', 'front', 'expo', 'supp', 'opp', 'com', 'urg'];
const SC = { art: 2, bomb: 2, morale: 12, str: 20, adv: 20, east: 15, org: 8, block: 8, thr: 4, rsv: 20, front: 6, expo: 8, supp: 15, opp: 6, com: 6, urg: 15 };
const DEF_W = { art: 2, bomb: 4, morale: 12, str: 3, adv: 2.5, east: 4, org: 1.5, block: 1.0, thr: 0.8, rsv: 0.4, cmd: 0.3, front: 0.6, expo: -0.3, supp: 0.3, opp: 0.4, com: 0.4, urg: 20 };

let VIEWER = null;   // bando que decide ahora sobre el juego REAL (no sobre mundos simulados): enmascara caras ocultas del rival
const mS = (g, q) => (VIEWER && !g.quiet && q.side !== VIEWER && !q.rev) ? 2 : q.s;
const mT = (g, q, t) => (VIEWER && !g.quiet && q.side !== VIEWER && !q.rev) ? 1 / 3 : (q.t === t ? 1 : 0);
function strOf(g, p, viewer) { return (p.side === viewer || p.rev) ? p.s : 2; }   // enemy hidden faces are unknown

function features(g, side) {
  const opp = OPP(side), f = {}; for (const k of FEATS) f[k] = 0;
  f.morale = g.morale(side) - g.morale(opp);
  let myStr = 0, opStr = 0; const mineByLoc = {}, oppByLoc = {};
  for (const p of g.onMap(side)) { myStr += p.s; mineByLoc[p.loc] = (mineByLoc[p.loc] || 0) + p.s; }
  for (const p of g.onMap(opp)) { opStr += p.s; oppByLoc[p.loc] = (oppByLoc[p.loc] || 0) + p.s; }
  const blocked = {};
  for (const p of g.onMap(side)) {
    const l = g.d.loc[p.loc], prog = l.ax / 2700;
    if (side === 'A') { f.adv += prog * p.s; f.urg += prog * p.s * Math.max(0, g.s.round) / 15; if (l.east) f.east += p.s; }
    else { f.adv += (1 - prog) * p.s * 0.6; if (l.east) f.east += 0.2 * p.s; f.org += p.org ? 1 : -1; }
    if (p.pos != null) {
      const M = g.other(p.pos, p.loc);
      if (g.occ(M, opp)) { f.block += 0.5; blocked[p.loc + '|' + p.pos] = (blocked[p.loc + '|' + p.pos] || 0) + 1; if (p.t === 'A' && !g.has(p.pos, M, 'A')) { f.art += 1; if (p.bomb) f.bomb += 1; } }
    }
  }
  for (const k in blocked) { const pos = k.split('|')[1]; if (blocked[k] >= g.need(pos)) f.front += 1; }
  if (side === 'F') for (const p of g.onMap(opp)) if (g.d.loc[p.loc].east) f.east -= p.s;
  f.str = myStr - opStr;
  for (const p of g.s.pieces) if (!p.dead && p.side === side && p.loc == null) f.rsv += p.s * (side === 'A' ? 0.5 : 1);
  const seen = {};
  for (const loc in mineByLoc) {
    let adjE = 0; for (const a of g.d.adj[loc]) adjE += oppByLoc[a.to] || 0;
    if (adjE) {
      f.supp += g.at(+loc, null, side).reduce((a, p) => a + p.s, 0);
      f.expo += Math.max(0, adjE - mineByLoc[loc]);
      for (const a of g.d.adj[loc]) if (oppByLoc[a.to] && !seen[a.to] && mineByLoc[loc] > oppByLoc[a.to]) { seen[a.to] = 1; f.opp += 1; }
    }
  }
  for (const p of g.onMap(side)) { if (p.s >= 2) continue; for (const a of g.d.adj[p.loc]) if (g.occ(a.to, opp)) { f.thr -= 1; break; } }
  let c1 = 0, c2 = 0; for (const k in g.s.com[side]) c1 += g.s.com[side][k]; for (const k in g.s.com[opp]) c2 += g.s.com[opp][k];
  f.com = c1 - c2;
  return f;
}
function featVec(g, side) { const f = features(g, side); return FEATS.map(k => f[k] / SC[k]); }
function evaluate(g, side, W) { W = W || DEF_W; const f = features(g, side); let v = 0; for (const k of FEATS) v += (W[k] || 0) * f[k]; return v; }

/* ---------------- learned parameters ---------------- */
const NB = 12, NCTX = 3;               // base features per option × context crossings
function priorParams() {
  const th = { act: FEATS.map(k => (DEF_W[k] || 0) * SC[k]) };
  const mk = (b) => { const v = new Array(NB * NCTX).fill(0); for (const i in b) v[+i] = b[i]; return v; };
  // priors encode the former fixed behaviour only as a *starting point*; training moves every number
  th.defResponse = mk({ 0: 0.3, 11: -0.2 }); th.defLeaders = mk({ 0: 0.8, 11: -0.3 }); th.counter = mk({ 0: 0.4, 11: -0.5 });
  th.atkPieces = mk({ 0: 0.8, 11: -1 }); th.atkLeaders = mk({ 0: 0.8 }); th.artDefense = mk({ 11: -0.3 }); th.advance = mk({ 0: 0.2 });
  th.retreatWho = mk({ 0: 0.6 }); th.retreatDest = mk({ 0: 0.5, 8: 0.2 }); th.roadAtkKey = mk({ 0: 0.5, 8: 0.2 }); th.reduce = mk({ 0: -0.6, 4: -0.2 });
  th.contPick = mk({ 0: 0.3, 11: -0.2 }); th.moraleTake = mk({ 0: 0.2 }); th.moraleMove = mk({ 11: 0.2 }); th.returnMorale = mk({ 11: 0.2 });
  th.pass = mk({}); return { v: 3, gen: 0, theta: { A: th, F: JSON.parse(JSON.stringify(th)) } };
}
function loadParams(obj) {
  const base = priorParams();
  if (obj && obj.v === 3 && obj.theta) for (const s of ['A', 'F']) for (const k in base.theta[s]) if (obj.theta[s] && obj.theta[s][k] && obj.theta[s][k].length === base.theta[s][k].length) base.theta[s][k] = obj.theta[s][k].slice();
  if (obj && obj.v === 3) base.gen = obj.gen || 0;
  return base;
}

/* ---------------- piece / locale features visible to the decider ---------------- */
function adjEnemyN(g, loc, side) { let n = 0; for (const a of g.d.adj[loc]) n += g.at(a.to, undefined, OPP(side)).length; return n; }
function pFeat(g, p, side) {
  const l = g.d.loc[p.loc]; const prog = l ? l.ax / 2700 : 0.5;
  let loc = 0; if (p.loc != null) loc = g.at(p.loc, undefined, side).reduce((a, q) => a + mS(g, q), 0) / 8;
  return [mS(g, p) / 3, mT(g, p, 'I'), mT(g, p, 'C'), mT(g, p, 'A'), mS(g, p) === 1 ? 1 : 0, p.org ? 1 : 0, p.pos != null ? 1 : 0, p.loc != null ? Math.min(1, adjEnemyN(g, p.loc, side) / 3) : 0, loc, side === 'A' ? prog : 1 - prog, l && l.east ? 1 : 0, 0];
}
function lFeat(g, M, side, from) {
  const l = g.d.loc[M], prog = l.ax / 2700, opp = OPP(side);
  return [side === 'A' ? prog : 1 - prog, Math.min(1, adjEnemyN(g, M, side) / 3), g.freeCount(side, M) / 6, l.east ? 1 : 0, g.at(M, undefined, side).reduce((a, q) => a + mS(g, q), 0) / 8, (g.s.com[side][M] || 0) / 2, g.occ(M, opp) ? 1 : 0, 0, 0, 0, 0, 0];
}
const NONE_ROW = () => { const r = new Array(NB).fill(0); r[11] = 1; return r; };
function cross(f, ctx) { const o = []; for (const c of ctx) for (const x of f) o.push(x * c); return o; }
function ctxOf(g, side) { return [1, (g.morale(side) - g.morale(OPP(side))) / 12, Math.max(0, g.s.round) / 15]; }

/* ---------------- levels ---------------- */
const LEVELS = {
  easy:   { tau: 2.2, tauAct: 8,   maxCand: 22,  slip: 0.14, samples: 1, top: 0, label: 'Fácil' },
  medium: { tau: 1.0, tauAct: 2.5, maxCand: 55,  slip: 0.03, samples: 1, top: 0, label: 'Medio' },
  hard:   { tau: 0.4, tauAct: 0.8, maxCand: 110, slip: 0,    samples: 3, top: 10, label: 'Difícil' },
};

function softmax(sc, tau) { const m = Math.max(...sc); const e = sc.map(x => Math.exp((x - m) / tau)); const z = e.reduce((a, b) => a + b, 0); return e.map(x => x / z); }
function sample(p, rnd) { let r = rnd(), a = 0; for (let i = 0; i < p.length; i++) { a += p[i]; if (r < a) return i; } return p.length - 1; }

/* ---------------- determinisation (the AI does not see hidden enemy faces) ---------------- */
function determinize(g, side, rnd) {
  const d = g.clone({ A: null, F: null }); d.hideFor = null;
  // the Austrian artillery stays face-up in its holding area until 7:00 AM (rules §15): its identity is public
  const hid = d.s.pieces.filter(p => !p.dead && p.side !== side && !p.rev && !(p.side === 'A' && p.t === 'A' && p.loc == null && d.s.round < 1));
  const faces = hid.map(p => [p.t, p.s, p.max]);
  for (let i = faces.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [faces[i], faces[j]] = [faces[j], faces[i]]; }
  hid.forEach((p, i) => { [p.t, p.s, p.max] = faces[i]; });
  return d;
}

/* ---------------- heuristic fallbacks used for simulated roll-outs only ---------------- */
function rolloutCtl(rng) {
  const R = rng || Math.random;
  return { decide(req, g) {
    const o = req.options || [], P = id => g.P(id);
    switch (req.type) {
      case 'defResponse': return o.map(x => x.id).slice(0, req.max);
      case 'continuation': { const plan = {}; req.data.cavs.forEach((id, i) => plan[id] = req.data.targets[i % req.data.targets.length]); return R() < 0.7 ? plan : null; }
      case 'advance': return 1;
      case 'roadAtkKey': return o[0].id;
      case 'retreatWho': { const c = o.map(x => P(x.id)).sort((a, b) => b.s - a.s); return c[0].id; }
      case 'defLeaders': { const c = o.map(x => P(x.id)).sort((a, b) => b.s - a.s); if (!c.length) return []; const t = c[0].t; return c.filter(p => p.t === t).slice(0, req.max).map(p => p.id); }
      case 'atkPieces': { const c = o.map(x => ({ x, p: P(x.id) })).sort((a, b) => b.p.s - a.p.s); const pieces = c.slice(0, 3).map(z => z.p.id); const ld = c.filter(z => z.x.canLead); const L = ld.length ? [ld[0].p.id] : []; if (L.length && !pieces.includes(L[0])) pieces[2] = L[0]; if (req.data.wide && ld.length > 1 && ld[1].p.t === ld[0].p.t) { L.push(ld[1].p.id); if (!pieces.includes(ld[1].p.id)) pieces[1] = ld[1].p.id; } return { pieces: [...new Set(pieces)], leaders: L }; }
      case 'artDefense': return o.length > 1 ? o[1].id : -1;
      case 'counter': { const c = o.map(x => P(x.id)).sort((a, b) => b.s - a.s); if (!c.length || R() < 0.35) return []; const t = c[0].t; return c.filter(p => p.t === t).slice(0, req.max).map(p => p.id); }
      case 'returnMorale': return o.length > 1 && R() < 0.5 ? o[1].id : -1;
      case 'moraleMove': return -1;
      case 'retreatReduce': case 'bombReduce': case 'assaultReduce': case 'artTarget': case 'oddReduce': { const c = o.map(x => P(x.id)); c.sort((a, b) => a.s - b.s); return c[0].id; }
      default: return o.length ? o[Math.floor(R() * o.length)].id : null;
    }
  } };
}

/* ---------------- action enumeration (unchanged semantics) ---------------- */
function enumerate(g) {
  const T = g.T, side = T.side, out = []; const mine = g.onMap(side).filter(p => !T.acted[p.id]);
  const groups = new Map();
  for (const p of mine) { const k = p.loc + '|' + p.pos; (groups.get(k) || groups.set(k, []).get(k)).push(p); }
  for (const [k, ps] of groups) {
    const sets = []; const ids = ps.map(p => p.id);
    sets.push(ids.slice(0, 3));
    for (const p of ps) sets.push([p.id]);
    if (ps.length > 1) sets.push(ids.slice(0, 2));
    if (ps.length > 3) { const b = ps.slice().sort((a, b) => b.s - a.s).slice(0, 3).map(p => p.id); sets.push(b); }
    const seen = new Set();
    for (const set of sets) { const sg = set.join(','); if (seen.has(sg)) continue; seen.add(sg);
      for (const d of g.offRoadDests(set)) out.push({ k: 'off', ids: set, d });
      for (const m of g.maneuverOptions(set)) out.push({ k: 'man', ids: set, key: m.key });
    }
    const pos = ps[0].pos; if (pos != null) { const a = g.assaultOptions(ids.slice(0, 3)); if (a) out.push({ k: 'asl', key: pos, loc: ps[0].loc }); }
    for (const p of ps) { if (g.bombCanComplete(p.id)) out.push({ k: 'bc', id: p.id }); else if (g.bombOptions(p.id) && !p.bomb) out.push({ k: 'bd', id: p.id }); }
  }
  for (const p of g.live()) {
    if (p.side !== side || T.acted[p.id]) continue;
    for (const r of g.roadPaths(p.id)) {
      if (r.atk) for (const ak of r.atk) out.push({ k: 'road', id: p.id, steps: r.steps, atk: ak });
      else out.push({ k: 'road', id: p.id, steps: r.steps });
    }
    for (const o of g.roadContOptions(p.id)) out.push({ k: 'rc', id: p.id, key: o.key });
  }
  if (side === 'F') { const by = g.organizeGroups(); for (const loc in by) { const ps = by[loc]; if (g.T.cmds < 1) break; const lim = g.organizeLimit([]); const take = ps.slice(0, lim); if (ps.length <= lim) out.push({ k: 'org', ids: take.map(p => p.id) }); } }
  return out;
}
async function apply(g, a) {
  switch (a.k) {
    case 'off': return g.offRoadMarch(a.ids, a.d);
    case 'man': return g.maneuverAttack(a.ids, a.key);
    case 'asl': return g.assault(a.key, a.loc);
    case 'bd': return g.bombDeclare(a.id);
    case 'bc': return g.bombComplete(a.id);
    case 'road': return g.roadMarch(a.id, a.steps, a.atk);
    case 'rc': return g.roadContMarch(a.id, a.key);
    case 'org': return g.organize(a.ids);
  }
}
function describe(g, a) {
  switch (a.k) {
    case 'off': return `marcha de ${a.ids.length} pieza(s) hacia el locale ${a.d.loc}`;
    case 'man': return `ataque de maniobra por la aproximación ${a.key}`;
    case 'asl': return `asalto desde el locale ${a.loc} por ${a.key}`;
    case 'road': return 'marcha por carretera de una pieza';
    case 'rc': return 'caballería avanza por la carretera';
    case 'org': return 'organiza piezas';
    case 'bd': return 'declara un bombardeo';
    case 'bc': return 'completa un bombardeo';
    default: return a.k;
  }
}

/* ---------------- the player ---------------- */
class AI {
  /** params: learned parameters ({v:2,theta}) — legacy objects are ignored. opts: level, learn, rng */
  constructor(side, params, opts) {
    this.side = side; this.P = loadParams(params);
    opts = opts || {};
    this.level = opts.level || 'medium'; this.L = Object.assign({}, LEVELS[this.level] || LEVELS.medium);
    if (opts.tau != null) this.L.tau = opts.tau; if (opts.tauAct != null) this.L.tauAct = opts.tauAct; if (opts.maxCand) this.L.maxCand = opts.maxCand; if (opts.samples) this.L.samples = opts.samples;
    this.learn = !!opts.learn; this.trace = []; this.rng = opts.rng || Math.random;
    this.pasiva = !!opts.pasiva; this.nDec = 0;   // pasiva: rival de referencia que nunca inicia órdenes (solo responde a lo que le obliga el juego)
    this.opts = { maxCand: this.L.maxCand };   // kept for the UI
  }
  setLevel(level) { this.level = level; this.L = Object.assign({}, LEVELS[level] || LEVELS.medium); this.opts.maxCand = this.L.maxCand; }
  _pick(key, rows, g, tauMul) {
    // rows: option feature rows (already crossed). Returns the chosen index; logs for learning.
    const th = this.P.theta[this.side][key]; const tau = this.L.tau * (tauMul || 1);
    const sc = rows.map(r => { let s = 0; for (let i = 0; i < r.length; i++) s += th[i] * r[i]; return s; });
    const p = softmax(sc, tau);
    let c; if (rows.length > 1) this.nRand = (this.nRand || 0) + 1;   // a genuinely sampled decision (used by the UI to lock undo)
    if (this.L.slip && rows.length > 1 && this.rng() < this.L.slip) c = Math.floor(this.rng() * rows.length); else c = sample(p, this.rng);
    if (this.learn) this.trace.push({ k: key, s: this.side, F: rows, c, tau });
    return c;
  }
  _rows(g, opts, fn, ctx, withStop) { const r = opts.map(o => cross(fn(o), ctx)); if (withStop) r.push(cross(NONE_ROW(), ctx)); return r; }
  /** sequential multi-pick (defResponse, counter, …) */
  _multi(key, g, side, pool, min, max, fn, ctx, filter) {
    const chosen = []; let rem = pool.slice();
    while (chosen.length < max && rem.length) {
      const cand = filter ? rem.filter(o => filter(o, chosen)) : rem; if (!cand.length) break;
      const canStop = chosen.length >= min;
      const rows = this._rows(g, cand, o => fn(o, chosen), ctx, canStop);
      const c = this._pick(key, rows, g);
      if (canStop && c === cand.length) break;
      chosen.push(cand[c]); rem = rem.filter(o => o !== cand[c]);
    }
    return chosen;
  }
  decide(req, g) {
    this.nDec++;
    const prev = VIEWER; VIEWER = req.side || this.side;
    try { return this._decide(req, g); } finally { VIEWER = prev; }
  }
  _decide(req, g) {
    const side = req.side || this.side, o = req.options || [], P = id => g.P(id), ctx = ctxOf(g, side);
    const pf = id => pFeat(g, P(id), side);
    const one = (key, fn, opts) => { opts = opts || o; if (!opts.length) return null; if (opts.length === 1) return opts[0]; return opts[this._pick(key, this._rows(g, opts, fn, ctx, false), g)]; };
    switch (req.type) {
      case 'defResponse': return this._multi('defResponse', g, side, o, 0, req.max, x => pf(x.id), ctx).map(x => x.id);
      case 'defLeaders': { const out = this._multi('defLeaders', g, side, o, 0, req.max, x => pf(x.id), ctx, (x, ch) => !ch.length || P(x.id).t === P(ch[0].id).t); return out.map(x => x.id); }
      case 'counter': { const out = this._multi('counter', g, side, o, 0, req.max, x => pf(x.id), ctx, (x, ch) => !ch.length || P(x.id).t === P(ch[0].id).t); return out.map(x => x.id); }
      case 'atkPieces': {
        const pcs = this._multi('atkPieces', g, side, o, 1, 3, x => { const f = pf(x.id); f[11] = x.canLead ? 0.5 : 0; return f; }, ctx);
        let pieces = pcs.map(x => x.id);
        let leadPool = pcs.filter(x => x.canLead);
        if (!leadPool.length) { const l = o.filter(x => x.canLead).sort((a, b) => P(b.id).s - P(a.id).s)[0]; if (l) { pieces = [l.id].concat(pieces).slice(0, 3); leadPool = [l]; } }
        const maxL = req.data.wide ? 2 : 1;
        const ld = this._multi('atkLeaders', g, side, leadPool, 1, maxL, x => pf(x.id), ctx, (x, ch) => !ch.length || P(x.id).t === P(ch[0].id).t);
        return { pieces, leaders: ld.map(x => x.id) };
      }
      case 'artDefense': { if (o.length <= 1) return -1; const rows = o.map((x, i) => cross(x.id < 0 ? NONE_ROW() : pf(x.id), ctx)); return o[this._pick('artDefense', rows, g)].id; }
      case 'advance': { const rows = o.map(x => { const f = new Array(NB).fill(0); if (x.id === 1) { const ps = req.data.ids.map(P).filter(p => !p.dead); f[0] = ps.reduce((a, p) => a + p.s, 0) / 6; f[7] = Math.min(1, adjEnemyN(g, req.data.loc, side) / 3); f[11] = 0; } else f[11] = 1; return cross(f, ctx); }); return o[this._pick('advance', rows, g)].id; }
      case 'roadAtkKey': return one('roadAtkKey', x => lFeat(g, req.data.Ld, side)).id;
      case 'retreatWho': return one('retreatWho', x => pf(x.id)).id;
      case 'retreatDest': { const r = one('retreatDest', x => lFeat(g, x.id, side)); return r.id; }
      case 'retreatReduce': case 'bombReduce': case 'assaultReduce': case 'artTarget': case 'oddReduce': return one('reduce', x => { const f = pf(x.id); f[11] = req.type === 'assaultReduce' ? 0.5 : 0; return f; }).id;
      case 'continuation': {
        const plan = {}; const targets = req.data.targets; let any = false;
        for (const id of req.data.cavs) {
          const opts = targets.map(k => ({ id: k })).concat([{ id: null }]);
          const rows = opts.map(x => { if (x.id == null) return cross(NONE_ROW(), ctx); const f = pFeat(g, P(id), side); const a = g.d.app[x.id]; const M = a ? g.other(x.id, req.data.loc) : req.data.loc; const lf = lFeat(g, M, side); f[7] = lf[1]; f[9] = lf[0]; f[10] = g.occ(M, OPP(side)) ? 1 : 0; f[11] = 0; return cross(f, ctx); });
          const c = this._pick('contPick', rows, g);
          if (opts[c].id != null) { plan[id] = opts[c].id; any = true; }
        }
        return any ? plan : null;
      }
      case 'moraleTake': { const r = one('moraleTake', x => { const f = lFeat(g, x.id, OPP(side)); f[7] = (g.s.com[OPP(side)][x.id] || 0) / 2; return f; }); return r.id; }
      case 'moraleMove': case 'returnMorale': {
        const key = req.type; const rows = o.map(x => cross(x.id < 0 ? NONE_ROW() : lFeat(g, x.id, req.type === 'returnMorale' ? side : OPP(side)), ctx));
        return o[this._pick(key, rows, g)].id;
      }
      default: if (o.length > 1) this.nRand = (this.nRand || 0) + 1; return o.length ? o[Math.floor(this.rng() * o.length)].id : null;
    }
  }
  _rollCtl(side, rnd) {
    const sub = Object.create(AI.prototype);
    sub.side = side; sub.P = this.P; sub.level = 'medium'; sub.L = Object.assign({}, LEVELS.medium, { slip: 0 }); sub.learn = false; sub.trace = []; sub.rng = rnd; sub.opts = {};
    return { decide: (req, g) => sub.decide(req, g) };
  }
  async playTurn(g, onAct) { const prev = VIEWER; VIEWER = this.side; try { return await this._playTurn(g, onAct); } finally { VIEWER = prev; } }
  async _playTurn(g, onAct) {
    const side = this.side, L = this.L; let guard = 0; const rnd = this.rng;
    const th = this.P.theta[side].act;
    const score = fv => { let s = 0; for (let i = 0; i < fv.length; i++) s += th[i] * fv[i]; return s; };
    // roll-outs model every forced / optional reply (defence, leaders, retreats, advances…) with the SAME learned policy, sampled — never a fixed script
    const rollA = this._rollCtl('A', rnd), rollF = this._rollCtl('F', rnd);
    while (!g.s.over && guard++ < 24) {
      if (this.pasiva) break;
      let cands = enumerate(g);
      if (g.T.cmds <= 0) cands = cands.filter(c => c.k !== 'org' && c.k !== 'asl' && c.k !== 'man');   // only actions that can be free
      if (!cands.length) break;
      if (cands.length > L.maxCand) { cands = cands.map(c => [rnd(), c]).sort((a, b) => a[0] - b[0]).slice(0, L.maxCand).map(x => x[1]); }
      // first pass: one determinised world, every candidate simulated
      const world = determinize(g, side, rnd);
      const simulate = async (w, c) => {
        const sim = w.clone({ A: rollA, F: rollF }); sim.quiet = true;
        try { const r = await apply(sim, Object.assign({}, c)); if (r && r.ok === false) return null; } catch (e) { return null; }
        if (g.T.cmds <= 0 && sim.T.cmds < 0) return null;
        return featVec(sim, side);
      };
      let res = [];
      for (const c of cands) { const fv = await simulate(world, c); if (fv) res.push({ c, fvs: [fv] }); }
      if (!res.length) break;
      if (L.samples > 1 && L.top) {
        res.sort((a, b) => score(b.fvs[0]) - score(a.fvs[0]));
        const top = res.slice(0, L.top);
        for (let s = 1; s < L.samples; s++) { const w2 = determinize(g, side, rnd); for (const r of top) { const fv = await simulate(w2, r.c); if (fv) r.fvs.push(fv); } }
        res = top;
      }
      // average feature vectors over the sampled worlds
      const rows = res.map(r => { const m = new Array(FEATS.length).fill(0); for (const fv of r.fvs) for (let i = 0; i < m.length; i++) m[i] += fv[i] / r.fvs.length; return m; });
      const passRow = featVec(determinize(g, side, rnd), side);
      const all = rows.concat([passRow]);
      // learned softmax over candidate outcomes (+ the option of doing nothing more)
      const sc = all.map(score); const p = softmax(sc, L.tauAct);
      let c = (L.slip && rnd() < L.slip) ? Math.floor(rnd() * all.length) : sample(p, rnd);
      if (this.learn) this.trace.push({ k: 'act', s: side, F: all, c, tau: L.tauAct });
      // expert iteration: the multi-world search (hard) chose `c`; a 1-world student (medium) must learn to pick it from its own, cheaper view
      if (this.learn && L.samples > 1 && L.top && c < rows.length) this.trace.push({ k: 'exit', s: side, F: res.map(r => r.fvs[0]).concat([passRow]), c, tau: LEVELS.medium.tauAct });
      if (c === rows.length) break;                      // pass: stop issuing orders
      const best = res[c].c;
      if (onAct) await onAct(describe(g, best), best);
      const r = await apply(g, best);
      if (r && r.ok === false) break;
    }
    // organise leftovers (French) so the turn can end legally
    let fix = 0; while (g.canEndTurn && !g.canEndTurn() && fix++ < 5) { const by = g.organizeGroups(); let did = false; for (const loc in by) { const ps = by[loc]; if (ps.some(p => p.org && g.T.org[p.id])) { const r = g.organize(ps.filter(p => !p.org).slice(0, 1).map(p => p.id)); did = r.ok; } } if (!did) break; }
  }
}

/* ---------------- learning (REINFORCE self-play) ---------------- */
function reinforce(params, traces, adv, lr, opt) {
  // opt.beta: bonus de entropía (solo donde varias opciones valen parecido: hueco de puntuación < opt.gap·tau);
  // opt.exit: peso de la imitación de la búsqueda (trazas 'exit', entropía cruzada hacia lo que eligió la búsqueda multi-mundo)
  opt = opt || {}; const beta = opt.beta || 0, gapT = opt.gap == null ? 1.5 : opt.gap, exW = opt.exit || 0;
  const cnt = {}; for (const t of traces) cnt[t.s + t.k] = (cnt[t.s + t.k] || 0) + 1;
  for (const t of traces) {
    const isExit = t.k === 'exit'; if (isExit && !exW) continue;
    const key = isExit ? 'act' : t.k, th = params.theta[t.s][key]; if (!th || t.F.length < 2) continue;
    const sc = t.F.map(r => { let s = 0; for (let i = 0; i < r.length; i++) s += th[i] * r[i]; return s; });
    const p = softmax(sc, t.tau);
    const isAct = key === 'act', norm = Math.min(1, 6 / cnt[t.s + t.k]) * (isAct ? 12 : 1.0), cap = isAct ? 1.5 : 0.05, lim = isAct ? 400 : 25;
    const A = isExit ? exW : adv;
    let useEnt = false; if (beta && !isExit) { const q = sc.slice().sort((a, b) => b - a); useEnt = (q[0] - q[1]) / t.tau < gapT; }
    for (let i = 0; i < th.length; i++) {
      let g = t.F[t.c][i], mean = 0; for (let j = 0; j < p.length; j++) { g -= p[j] * t.F[j][i]; mean += p[j] * t.F[j][i]; }
      let d = lr * A * g / t.tau * norm;
      if (useEnt) { let h = 0; for (let j = 0; j < p.length; j++) if (p[j] > 1e-12) h -= p[j] * Math.log(p[j]) * (t.F[j][i] - mean); d += lr * beta * h / t.tau * norm; }
      d = Math.max(-cap, Math.min(cap, d)); th[i] += d;
      if (th[i] > lim) th[i] = lim; if (th[i] < -lim) th[i] = -lim;
    }
  }
}
async function selfPlayGame(data, params, seed, opts) {
  opts = opts || {};
  const pickLv = () => { if (!opts.mix) return opts.level || 'medium'; const r = Math.random(); return r < 0.3 ? 'easy' : r < 0.8 ? 'medium' : 'hard'; };
  const mk = side => new AI(side, params, { level: pickLv(), learn: true, maxCand: opts.maxCand || 30, samples: 1 });
  const A = mk('A'), F = mk('F');
  const g = G.create(data, { seed }, { A, F }); let n = 0;
  while (!g.s.over && n++ < 40) { const ai = g.s.side === 'A' ? A : F; await ai.playTurn(g); if (g.s.over) break; const r = await g.endTurn(); if (!r.ok) break; }
  const o = g.s.over || { winner: g.morale('A') >= g.morale('F') ? 'A' : 'F' };
  return { g, A, F, winner: o.winner, md: g.morale('A') - g.morale('F') };
}
/** one learning iteration; returns {winner, md}. state.base = running baseline */
async function trainStep(data, params, state, seed, opts) {
  state = state || { b: { A: 0, F: 0 } };
  const r = await selfPlayGame(data, params, seed, opts);
  const lr = (opts && opts.lr) || 0.03;
  for (const [side, ai] of [['A', r.A], ['F', r.F]]) {
    const eastA = r.g.onMap('A').filter(p => r.g.d.loc[p.loc].east).length;
    const R = (r.winner === side ? 1 : -1) + 0.03 * (side === 'A' ? r.md : -r.md) + 0.12 * (side === 'A' ? 1 : -1) * Math.min(3, eastA) / 3;
    const adv = R - state.b[side];
    reinforce(params, ai.trace, adv, lr);
    state.b[side] += 0.05 * (R - state.b[side]);
  }
  params.gen = (params.gen || 0) + 1;
  return r;
}
/* ---------------- liga de autojuego (coevolución) ---------------- */
/** Ventaja de objetivo de un bando en este instante: Austria gana puntos al llevar piezas al este (hasta 3, su condición de victoria);
 *  Francia los gana impidiéndolo. Se mide por la VENTAJA que produce la posición, no por haber hecho una acción concreta. */
function objAdv(g, side) {
  const eastA = Math.min(3, g.onMap('A').filter(p => g.d.loc[p.loc].east).length) / 3;
  const md = (g.morale(side) - g.morale(OPP(side))) / 12;
  return (side === 'A' ? eastA : -eastA) + 0.5 * md;
}
/** Partida de liga: el aprendiz (learner, con trazas) contra un rival CONGELADO (otra política guardada, variante o pasivo).
 *  Devuelve también la señal por objetivos: ventaja media de objetivo y ventaja ganada en turnos en que el rival tuvo que decidir (forzado). */
async function leagueGame(data, learnerP, oppP, seed, o) {
  o = o || {}; const side = o.side || 'A', other = OPP(side);
  const mkL = new AI(side, learnerP, { level: o.lvL || 'medium', learn: true, maxCand: o.maxCand || 30, samples: 1 });
  const mkO = new AI(other, oppP, { level: o.lvO || 'medium', learn: false, maxCand: o.maxCand || 30, samples: 1, pasiva: !!o.pasiva });
  const ctl = { A: side === 'A' ? mkL : mkO, F: side === 'F' ? mkL : mkO };
  const g = G.create(data, { seed }, ctl); let n = 0; const rec = { obj: 0, objN: 0, forced: 0, acts: 0 };
  while (!g.s.over && n++ < 40) {
    const ai = g.s.side === 'A' ? ctl.A : ctl.F, mine = g.s.side === side;
    const md0 = g.morale(side) - g.morale(other), d0 = mkO.nDec;
    await ai.playTurn(g);
    if (mine) {
      const md1 = g.morale(side) - g.morale(other), forced = mkO.nDec - d0;
      rec.obj += objAdv(g, side); rec.objN++;
      if (forced > 0) rec.forced += Math.max(-1, Math.min(1, (md1 - md0) / 4));   // ventaja que produjo el turno en que el rival tuvo que responder
    }
    if (g.s.over) break; const r = await g.endTurn(); if (!r.ok) break;
  }
  const w = g.s.over ? g.s.over.winner : (g.morale('A') >= g.morale('F') ? 'A' : 'F');
  const md = g.morale(side) - g.morale(other);
  return { g, winner: w, won: w === side, md, trace: mkL.trace, rec, learner: mkL, opp: mkO };
}
/** recompensa de liga: resultado + margen + objetivo sostenido + ventaja obtenida al forzar al rival (todo medido en ventaja, no en acciones) */
function leagueReward(r, side, w) {
  const wo = (w && w.obj != null) ? w.obj : 0.30, wf = (w && w.forced != null) ? w.forced : 0.05;
  const eastA = r.g.onMap('A').filter(p => r.g.d.loc[p.loc].east).length;
  return (r.won ? 1 : -1) + 0.03 * r.md + 0.12 * (side === 'A' ? 1 : -1) * Math.min(3, eastA) / 3
    + wo * (r.rec.objN ? r.rec.obj / r.rec.objN : 0) + wf * Math.max(-3, Math.min(3, r.rec.forced));
}
async function play(data, seed, pA, pF, levA, levF) {
  const A = new AI('A', pA, { level: levA || 'medium' }), F = new AI('F', pF, { level: levF || 'medium' });
  const g = G.create(data, { seed }, { A, F }); let n = 0;
  while (!g.s.over && n++ < 40) { const ai = g.s.side === 'A' ? A : F; await ai.playTurn(g); if (g.s.over) break; const r = await g.endTurn(); if (!r.ok) break; }
  const o = g.s.over || { winner: g.morale('A') >= g.morale('F') ? 'A' : 'F' };
  return { winner: o.winner, md: g.morale('A') - g.morale('F'), g };
}

const out = { __viewer: () => VIEWER, AI, rolloutCtl, defaultCtl: rolloutCtl, evaluate, features, enumerate, apply, DEF_W, FEATS, LEVELS, priorParams, loadParams, trainStep, selfPlayGame, play, reinforce, determinize, leagueGame, leagueReward, objAdv };
if (typeof module !== 'undefined' && module.exports) module.exports = out; else root.TAMAI = out;
})(typeof window !== 'undefined' ? window : globalThis);
