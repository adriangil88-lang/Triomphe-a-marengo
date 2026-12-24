/* Triomphe à Marengo — rules engine (browser + node). State is plain JSON in game.s */
(function (root) {
'use strict';

const TIMES = ['6:00 AM','7:00 AM','8:00 AM','9:00 AM','10:00 AM','11:00 AM','12:00 PM','1:00 PM','2:00 PM','3:00 PM','4:00 PM','5:00 PM','6:00 PM','7:00 PM','8:00 PM','9:00 PM'];
const SIDE_NAME = { A: 'Austria', F: 'Francia' };
const OPP = s => (s === 'A' ? 'F' : 'A');
const TYPE_NAME = { I: 'Infantería', C: 'Caballería', A: 'Artillería' };
// French set-up locales (symbol count = pieces) and reinforcement holding areas
const FR_SETUP = [9, 5, 5, 8, 10, 10, 15, 17, 24, 26, 26];
const HOLD = {
  SALE: { name: 'Sale (5 PM)', round: 11, loc: 81, slots: 1 },
  TORT: { name: 'Tortona (11 AM)', round: 5, loc: 77, slots: 3 },
  NOVI: { name: 'Novi (4 PM)', round: 10, loc: 86, slots: 4 },
  AU:   { name: 'Alessandria', round: 0, loc: 1, slots: 20 },
};
// Order of battle. Strength = number of symbols.
const FR_START = [['I',3],['I',2],['I',2],['I',2],['I',3],['I',2],['I',2],['I',2],['C',2],['C',2],['C',2]];
const FR_REINF = [['I',3],['I',2],['I',2],['C',2],['I',3],['I',2],['I',2],['A',1]];
const AU_OOB = [['I',2],['I',3],['I',3],['I',3],['I',2],['I',2],['I',2],['I',2],['I',2],['I',2],['I',2],['I',2],['I',2],['C',2],['C',2],['C',2],['C',2],['C',2],['C',2],['A',1]];

class RNG { constructor(seed){ this.a = (seed >>> 0) || 123456789; }
  next(){ let t = this.a += 0x6D2B79F5; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }
  int(n){ return Math.floor(this.next() * n); }
  shuffle(a){ for (let i = a.length - 1; i > 0; i--) { const j = this.int(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; } }

class Game {
  constructor(data, state, ctl) {
    this.d = data.__idx || (data.__idx = Game.index(data));
    this.s = state;
    this.ctl = ctl || {};
    this.onEvent = null; // UI hook
  }
  static index(data) {
    const I = { loc: {}, app: {}, adj: {}, between: {}, crossBetween: {}, crossById: {}, crossByLoc: {} };
    for (const l of data.locales) { I.loc[l.id] = l; I.adj[l.id] = []; I.crossByLoc[l.id] = []; }
    for (const a of data.approaches) {
      I.app[a.key] = a;
      I.adj[a.a].push({ key: a.key, to: a.b });
      I.adj[a.b].push({ key: a.key, to: a.a });
      const bk = Math.min(a.a, a.b) + '-' + Math.max(a.a, a.b);
      (I.between[bk] = I.between[bk] || []).push(a.key);
    }
    for (const c of data.crossings) {
      I.crossById[c.id] = c;
      const bk = Math.min(c.a, c.b) + '-' + Math.max(c.a, c.b);
      (I.crossBetween[bk] = I.crossBetween[bk] || []).push(c.id);
      I.crossByLoc[c.a].push(c.id); I.crossByLoc[c.b].push(c.id);
      // approach that this road crossing passes through = nearest approach between the two locales
      let best = null, bd = 1e18;
      for (const k of (I.between[bk] || [])) { const a = I.app[k]; const dd = (a.x - c.x) ** 2 + (a.y - c.y) ** 2; if (dd < bd) { bd = dd; best = k; } }
      c.appKey = best;
    }
    // virtual entry crossings
    I.entry = {};
    for (const k of Object.keys(HOLD)) { I.entry[k] = { id: 'E_' + k, loc: HOLD[k].loc, main: true }; }
    return I;
  }
  static newState(data, opts) {
    opts = opts || {};
    const rng = new RNG(opts.seed || (Math.random() * 1e9));
    const s = { v: 1, seed: opts.seed || 0, rngState: rng.a, round: 0, side: 'A', over: null, pieces: [], log: [],
      unc: { A: 0, F: 3 }, com: { A: {}, F: {} }, track: { A: {}, F: {} }, xfer: { A: {}, F: {} }, lastEnter: {},
      T: null, turnNo: 0 };
    for (let i = 0; i < 6; i++) { s.track.A[i] = 2; s.track.F[i] = 1; }
    s.track.F[6] = 2; s.track.F[10] = 3; s.track.F[11] = 1;
    let id = 0;
    const mk = (side, t, st, extra) => Object.assign({ id: id++, side, t, s: st, max: st, loc: null, pos: null, hold: null, org: true, dead: false, rev: false, bomb: null, bombTurn: -9, mv: 0 }, extra || {});
    // Austrians
    for (const [t, st] of AU_OOB) s.pieces.push(mk('A', t, st, { hold: 'AU' }));
    // French at-start: random draw into set-up locales
    const fs = rng.shuffle(FR_START.slice());
    fs.forEach(([t, st], i) => { s.pieces.push(mk('F', t, st, { loc: FR_SETUP[i], org: false })); s.lastEnter[FR_SETUP[i]] = 'F'; });
    // French reinforcements: random into holding slots
    const slots = []; for (const k of ['SALE', 'TORT', 'NOVI']) for (let i = 0; i < HOLD[k].slots; i++) slots.push(k);
    const fr = rng.shuffle(FR_REINF.slice());
    fr.forEach(([t, st], i) => s.pieces.push(mk('F', t, st, { hold: slots[i] })));
    s.rngState = rng.a;
    return s;
  }
  static create(data, opts, ctl) { const g = new Game(data, Game.newState(data, opts), ctl); g.startTurn(); return g; }
  clone(ctl) { const g = new Game({ __idx: this.d }, JSON.parse(JSON.stringify(this.s)), ctl || this.ctl); g.d = this.d; g.quiet = true; return g; }
  rnd() { const r = new RNG(this.s.rngState); const v = r.next(); this.s.rngState = r.a; return v; }

  // ---------- queries ----------
  get T() { return this.s.T; }
  P(id) { return this.s.pieces[id]; }
  live() { return this.s.pieces.filter(p => !p.dead); }
  onMap(side) { return this.s.pieces.filter(p => !p.dead && p.loc != null && (!side || p.side === side)); }
  at(loc, pos, side) { return this.s.pieces.filter(p => !p.dead && p.loc === loc && (pos === undefined || p.pos === pos) && (!side || p.side === side)); }
  occ(loc, side) { return this.s.pieces.some(p => !p.dead && p.loc === loc && p.side === side); }
  cap(loc) { return this.d.loc[loc].cap; }
  need(key) { return this.d.app[key].wide ? 2 : 1; }
  other(key, loc) { const a = this.d.app[key]; return a.a === loc ? a.b : a.a; }
  syms(key, loc) { return this.d.app[key].sym[loc] || []; }
  has(key, loc, sym) { return this.syms(key, loc).includes(sym); }
  cnt(key, loc, sym) { return this.syms(key, loc).filter(x => x === sym).length; }
  turnIdx() { return this.s.round * 2 + (this.s.side === 'F' ? 1 : 0); }
  morale(side) { let n = this.s.unc[side]; for (const k in this.s.com[side]) n += this.s.com[side][k]; return n; }
  isHoldActive(h, side) { return this.s.pieces.some(p => !p.dead && p.side === side && p.hold === h); }
  // locales an enemy of `side` may not enter because reinforcements wait to enter there
  lockedFor(side) {
    const L = new Set();
    for (const k of Object.keys(HOLD)) { if (k === 'AU' ? this.isHoldActive('AU', 'A') && side === 'F' : this.isHoldActive(k, 'F') && side === 'A') L.add(HOLD[k].loc); }
    return L;
  }
  freeCount(side, loc) { return this.cap(loc) - this.at(loc, undefined, side).length; }
  adjLocs(loc) { return this.d.adj[loc]; }
  dirOf(key, from, to) { const ar = this.d.app[key].arrow; if (ar == null) return 0; return ar === to ? 1 /*east*/ : -1 /*west*/; }
  name(p) { if (this.hideFor && (this.hideFor === '*' || p.side === this.hideFor) && !p.rev) return `${p.side === 'A' ? 'Aus' : 'Fra'} (oculta)#${p.id}`; return `${p.side === 'A' ? 'Aus' : 'Fra'} ${p.t}${p.s}#${p.id}`; }
  logm(t) { this.s.log.push({ n: this.s.turnNo, r: this.s.round, side: this.s.side, t }); if (this.onEvent) this.onEvent({ type: 'log', t }); }
  ev(e) { if (this.onEvent) this.onEvent(e); }
  async ask(side, req) {
    req.side = side;
    const c = this.ctl[side];
    if (!c) throw new Error('no controller ' + side);
    return c.decide(req, this);
  }

  // ---------- turn flow ----------
  startTurn() {
    const s = this.s, side = s.side;
    s.turnNo++;
    // scheduled morale
    const tk = s.track[side][s.round] || 0;
    if (tk) { s.unc[side] += tk; s.track[side][s.round] = 0; this.logm(`${SIDE_NAME[side]} recibe ${tk} ficha(s) de moral programada(s).`); }
    s.T = { side, cmds: 3, acted: {}, cross: {}, man: {}, noAcross: {}, noRoad: {}, org: {}, pontoon: false, roadAtk: {}, snapshots: 0, did: [] };
    // approach clean-up
    for (const p of this.onMap(side)) {
      if (p.pos != null && !this.occ(this.other(p.pos, p.loc), OPP(side))) { p.pos = null; p.bomb = null; this.logm(`Limpieza de aproximación: ${this.name(p)} vuelve a la reserva de ${p.loc}.`); }
    }
    for (const p of this.s.pieces) if (!p.dead && p.side === side) p.rev = false;
    this.ev({ type: 'turn' });
  }
  mixCheck(loc) {
    const ps = this.at(loc, undefined, 'F');
    if (ps.length && ps.some(p => p.org) && ps.some(p => !p.org)) { for (const p of ps) p.org = false; this.logm(`Locale ${loc}: piezas francesas organizadas y desorganizadas se mezclan → todas desorganizadas.`); }
  }
  enterLoc(p, loc) { this.s.lastEnter[loc] = p.side; }
  canEndTurn() {
    const T = this.T;
    if (T.side === 'F') {
      for (const loc of new Set(this.onMap('F').map(p => p.loc))) {
        const ps = this.at(loc, undefined, 'F');
        if (ps.some(p => p.org && T.org[p.id]) && ps.some(p => !p.org)) return `Organizar en ${loc}: hay que organizar todas las piezas del locale o ninguna.`;
      }
    }
    return null;
  }
  async endTurn() {
    const s = this.s, side = s.side;
    const err = this.canEndTurn(); if (err) return { ok: false, err };
    // lapsed bombardments
    for (const p of this.s.pieces) if (!p.dead && p.side === side && p.bomb && p.bomb.turn <= this.turnIdx() - 2) { p.bomb = null; }
    // morale clean-up
    const com = s.com[side], opp = OPP(side);
    for (const k of Object.keys(com)) {
      const loc = +k; if (!com[k]) continue;
      const enemyOcc = this.occ(loc, opp), friendOcc = this.occ(loc, side);
      if (enemyOcc || (!friendOcc && !enemyOcc && s.lastEnter[loc] === opp)) { this.logm(`${SIDE_NAME[side]} pierde ${com[k]} ficha(s) de moral comprometida(s) en ${loc}.`); delete com[k]; s.xfer[side][k] = 0; }
    }
    for (const k of Object.keys(com)) {
      const loc = +k; if (!com[k]) continue;
      const adjEnemy = this.d.adj[loc].some(a => this.occ(a.to, opp));
      if (!adjEnemy) { s.unc[side] += com[k]; this.logm(`${SIDE_NAME[side]} recupera ${com[k]} ficha(s) de moral de ${loc}.`); delete com[k]; s.xfer[side][k] = 0; }
    }
    if (this.checkDemoral()) return { ok: true, over: true };
    if (side === 'F' && s.round < 10) {
      const el = [];
      for (const k of Object.keys(com)) { const n = com[k] - (s.xfer[side][k] || 0); if (n > 0) el.push({ id: +k, label: `Locale ${k}` }); }
      if (el.length) {
        const r = await this.ask('F', { type: 'returnMorale', title: 'Moral: devolver una ficha comprometida a la reserva (opcional)', options: [{ id: -1, label: 'No devolver' }].concat(el) });
        const pick = Array.isArray(r) ? r[0] : r;
        if (pick != null && pick >= 0 && com[pick]) { com[pick]--; if (!com[pick]) delete com[pick]; s.unc.F++; this.logm('Francia devuelve una ficha de moral comprometida a la reserva.'); }
      }
    }
    s.xfer[side] = {};
    for (const p of this.s.pieces) p.rev = false;
    // advance clock
    if (side === 'A') s.side = 'F';
    else { s.side = 'A'; s.round++; }
    if (s.round > 15) { this.finish(); return { ok: true, over: true }; }
    this.startTurn();
    return { ok: true };
  }
  finish() {
    const east = this.onMap('A').filter(p => this.d.loc[p.loc].east).length;
    this.s.over = east >= 3 ? { winner: 'A', why: `Victoria marginal austriaca: ${east} piezas al este de la línea de objetivo.` } : { winner: 'F', why: `Victoria marginal francesa: solo ${east} pieza(s) austriaca(s) al este de la línea de objetivo.` };
    this.logm(this.s.over.why);
    this.ev({ type: 'over' });
  }
  checkDemoral() {
    if (this.s.over) return true;
    for (const side of ['A', 'F']) if (this.morale(side) <= 0 && !(side === 'A' && this.s.round === 0 && this.s.side === 'A' && this.s.turnNo <= 1)) {
      this.s.over = { winner: OPP(side), why: `Victoria decisiva: ${SIDE_NAME[side]} desmoralizada.` };
      this.logm(this.s.over.why); this.ev({ type: 'over' }); return true;
    }
    return false;
  }

  // ---------- morale ----------
  async loseMorale(side, n, why) {
    const s = this.s; if (n <= 0) return;
    let lost = 0;
    for (let i = 0; i < n; i++) {
      if (s.unc[side] > 0) { s.unc[side]--; lost++; continue; }
      const ks = Object.keys(s.com[side]).filter(k => s.com[side][k] > 0);
      if (!ks.length) break;
      let k = ks[0];
      if (ks.length > 1) {
        const r = await this.ask(OPP(side), { type: 'moraleTake', title: `Elige una ficha de moral de ${SIDE_NAME[side]} comprometida en un locale (pérdida)`, options: ks.map(k => ({ id: +k, label: `Locale ${k} (${s.com[side][k]})` })), data: { victim: side } });
        const pk = Array.isArray(r) ? r[0] : r; if (pk != null && s.com[side][pk]) k = '' + pk;
      }
      s.com[side][k]--; if (!s.com[side][k]) delete s.com[side][k]; lost++;
    }
    if (lost) this.logm(`${SIDE_NAME[side]} pierde ${lost} de moral${why ? ' (' + why + ')' : ''}. Moral: ${this.morale(side)}.`);
    this.ev({ type: 'morale' });
    this.checkDemoral();
  }
  async commitMorale(side, loc, n) {
    const s = this.s; let done = 0;
    for (let i = 0; i < n; i++) {
      if (s.unc[side] > 0) { s.unc[side]--; s.com[side][loc] = (s.com[side][loc] || 0) + 1; done++; continue; }
      const ks = Object.keys(s.com[side]).filter(k => +k !== loc && s.com[side][k] > 0);
      if (!ks.length) break;
      const r = await this.ask(OPP(side), { type: 'moraleMove', title: `Moral de ${SIDE_NAME[side]}: ¿trasladar una ficha comprometida a ${loc}? (opcional)`, options: [{ id: -1, label: 'No trasladar' }].concat(ks.map(k => ({ id: +k, label: `Desde locale ${k}` }))), data: { victim: side, to: loc } });
      const pk = Array.isArray(r) ? r[0] : r;
      if (pk != null && pk >= 0 && s.com[side][pk]) {
        s.com[side][pk]--; if (!s.com[side][pk]) delete s.com[side][pk];
        s.com[side][loc] = (s.com[side][loc] || 0) + 1; s.xfer[side][loc] = (s.xfer[side][loc] || 0) + 1; done++;
      }
    }
    if (done) this.logm(`${SIDE_NAME[side]} compromete ${done} ficha(s) de moral en el locale ${loc}.`);
    this.ev({ type: 'morale' });
  }

  // ---------- reductions ----------
  reduce(p, n) { // returns reductions actually applied
    let k = 0; while (n > 0 && p.s > 0) { p.s--; n--; k++; }
    if (p.s <= 0) { p.dead = true; p.loc = null; p.pos = null; p.bomb = null; }
    p.bomb = p.dead ? null : p.bomb;
    return k;
  }

  // ---------- generic helpers ----------
  spend(n) { this.T.cmds -= n; }
  canBlock(side) { return !(side === 'F' && this.s.round === 0); }
  pieceOK(p, side) { return p && !p.dead && p.side === side && p.loc != null; }
  setPlace(p, loc, pos) {
    if (p.loc !== loc) { this.enterLoc(p, loc); p.mv++; }
    p.loc = loc; p.pos = pos; p.bomb = null;
  }
  startFrom(ids) { // validate group at one place; returns {ps, loc, pos} or error string
    const side = this.T.side;
    if (!ids.length || ids.length > 3) return 'Una acción admite de 1 a 3 piezas.';
    const ps = ids.map(i => this.P(i));
    for (const p of ps) { if (!this.pieceOK(p, side)) return 'Pieza no válida.'; if (this.T.acted[p.id]) return 'Esa pieza ya actuó este turno.'; }
    const loc = ps[0].loc, pos = ps[0].pos;
    if (ps.some(p => p.loc !== loc || p.pos !== pos)) return 'Todas las piezas deben estar en el mismo locale y posición.';
    return { ps, loc, pos };
  }

  // ---------- OFF-ROAD MARCH ----------
  /** Return legal off-road destinations for a group: [{loc,pos,cost}] */
  offRoadDests(ids) {
    const g = this.startFrom(ids); if (typeof g === 'string') return [];
    const { ps, loc, pos } = g; const side = this.T.side, opp = OPP(side), out = [];
    const locked = this.lockedFor(side);
    const dis = side === 'F' && ps.some(p => !p.org);
    if (pos == null) {
      // block an approach of own locale
      if (this.canBlock(side)) for (const a of this.d.adj[loc]) {
        if (!this.occ(a.to, opp)) continue;
        const have = this.at(loc, a.key, side).length, after = have + ps.length;
        out.push({ loc, pos: a.key, cost: after <= this.need(a.key) ? 0 : 1 });
      }
      if (!dis) for (const a of this.d.adj[loc]) {
        const M = a.to; if (this.occ(M, opp) || locked.has(M)) continue;
        if (this.T.noAcross[a.key]) continue; // no march across an approach where an assault was lost this turn
        if (this.freeCount(side, M) < ps.length) continue;
        if (!out.some(o => o.loc === M && o.pos == null)) out.push({ loc: M, pos: null, cost: 1 });
      }
    } else {
      out.push({ loc, pos: null, cost: 1 });
      const M = this.other(pos, loc);
      if (!dis && !this.occ(M, opp) && !locked.has(M) && !this.T.noAcross[pos] && this.freeCount(side, M) >= ps.length) out.push({ loc: M, pos: null, cost: 1 });
    }
    return out.filter(o => o.cost <= this.T.cmds);
  }
  async offRoadMarch(ids, dest, contPlan) {
    const g = this.startFrom(ids); if (typeof g === 'string') return { ok: false, err: g };
    const o = this.offRoadDests(ids).find(x => x.loc === dest.loc && x.pos === (dest.pos == null ? null : dest.pos));
    if (!o) return { ok: false, err: 'Destino no permitido.' };
    const side = this.T.side;
    this.spend(o.cost);
    for (const p of g.ps) { this.setPlace(p, dest.loc, o.pos); this.T.acted[p.id] = true; }
    this.mixCheck(dest.loc);
    this.logm(`${SIDE_NAME[side]}: marcha campo a través de ${g.ps.length} pieza(s) ${g.loc}${g.pos ? '/' + g.pos : ''} → ${dest.loc}${o.pos ? '/' + o.pos : ''} (coste ${o.cost}).`);
    this.ev({ type: 'move' });
    if (o.pos == null) await this.continuation(g.ps.filter(p => p.t === 'C'), { mode: 'any', ids: g.ps.map(p => p.id) });
    return { ok: true };
  }

  // ---------- CAVALRY CONTINUATION ----------
  contTargets(loc, mode, roadComp) {
    const side = this.T.side, opp = OPP(side), out = [];
    if (!this.canBlock(side)) return out;
    for (const a of this.d.adj[loc]) {
      if (!this.occ(a.to, opp)) continue;
      if (mode === 'road') {
        const cs = (this.d.crossBetween[Math.min(loc, a.to) + '-' + Math.max(loc, a.to)] || []).filter(c => { const c0 = this.d.crossById[c]; return roadComp == null || roadComp === 'any' || (c0.cc[loc] != null && c0.cc[loc] === roadComp); });
        if (!cs.length) continue;
      }
      out.push(a.key);
    }
    return out;
  }
  /** cavs: cavalry pieces now in reserve of the same locale. mode: any|road|attack(key). */
  async continuation(cavs, opt) {
    cavs = cavs.filter(p => !p.dead && p.loc != null && p.pos == null && p.t === 'C');
    if (!cavs.length) return;
    const side = this.T.side, loc = cavs[0].loc;
    let targets = opt.only ? (this.contTargets(loc, 'any').includes(opt.only) ? [opt.only] : []) : this.contTargets(loc, opt.mode === 'road' ? 'road' : 'any', opt.roadComp);
    if (!targets.length) return;
    const plan = await this.ask(side, { type: 'continuation', title: 'Continuación de caballería: ¿avanzar a bloquear una aproximación?', data: { cavs: cavs.map(p => p.id), targets, loc, extraCost: this.T.cmds, all: opt.ids }, options: targets.map(k => ({ id: k, label: `Aproximación ${k}` })) });
    // plan: {pid: key|null}
    if (!plan) return;
    const dests = new Set();
    const others = (opt.ids || []).filter(i => !cavs.some(c => c.id === i) && !this.P(i).dead && this.P(i).loc === loc && this.P(i).pos == null).length;
    let moved = [];
    for (const p of cavs) { const k = plan[p.id]; if (k != null && targets.includes(k)) { dests.add(k); moved.push([p, k]); } }
    if (!moved.length) return;
    const stays = others > 0 || cavs.length > moved.length;
    const nd = dests.size + (stays ? 1 : 0);
    let extra = Math.max(0, nd - 1);
    // costs: first destination free (continuation is not an action) — splitting costs commands
    while (extra > this.T.cmds && moved.length) { const m = moved.pop(); dests.clear(); moved.forEach(([, k]) => dests.add(k)); extra = Math.max(0, dests.size + 1 - 1); if (!moved.length) break; }
    if (extra > this.T.cmds) return;
    for (const [p, k] of moved) { this.setPlace(p, loc, k); p.rev = true; }
    if (extra) this.spend(extra);
    this.logm(`Continuación: ${moved.length} caballería(s) avanzan a bloquear (${[...dests].join(', ')})${extra ? '; coste ' + extra : ''}.`);
    this.ev({ type: 'move' });
  }

  // ---------- ROAD MARCH ----------
  /** enumerate road paths reachable for piece: [{steps:[{c,to,atk?}|'W'], dest, cost, free, endComp}] */
  roadPaths(pid) {
    const p = this.P(pid), side = this.T.side, opp = OPP(side), T = this.T;
    const res = [];
    if (p.dead || p.side !== side || T.acted[pid]) return res;
    if (side === 'F' && !p.org) return res;
    const locked = this.lockedFor(side);
    let start, firstEntry = null;
    if (p.loc != null) { if (p.pos != null) return res; start = p.loc; }
    else if (p.hold) {
      const h = HOLD[p.hold];
      if (this.s.round < h.round) return res;
      if (p.side === 'A' && p.t === 'A' && this.s.round < 1) return res;
      if (p.side !== (p.hold === 'AU' ? 'A' : 'F')) return res;
      start = h.loc; firstEntry = this.d.entry[p.hold];
    } else return res;
    const self = this;
    function used(c) { return T.cross[c] || { n: 0, max: 0, dir: null }; }
    function canCross(c, from, to, step) {
      const u = used(c); if (u.n >= 3 || step <= u.max) return false;
      const dir = from + '>' + to; if (u.dir && u.dir !== dir) return false; return true;
    }
    const rec = (loc, step, lastC, lastComp, mainSoFar, steps, ended) => {
      // option: wait
      if (step < 3) {
        // try crossings
        const nextStep = step + 1;
        const cands = [];
        if (firstEntry && !steps.some(x => x !== 'W')) {
          cands.push({ c: firstEntry.id, to: firstEntry.loc, main: true, comp: 'any', ent: true });
          if (p.hold === 'AU' && steps.length === 0) cands.push({ c: 'E_PONT', to: firstEntry.loc, main: true, comp: 'any', ent: true, pont: true });
        } else {
          for (const cid of this.d.crossByLoc[loc]) {
            const c = this.d.crossById[cid];
            const to = c.a === loc ? c.b : c.a;
            if (lastC != null && !lastC.ent) {
              if (c.cc[loc] == null || lastComp == null || c.cc[loc] !== lastComp.cc) continue;
            } else if (lastC != null && lastC.ent) {
              if (!c.main) continue; // entry road is a main road
            }
            cands.push({ c: cid, to, main: c.main, comp: { cc: c.cc[to], mc: c.mc[to] }, from: loc, ent: false });
          }
        }
        for (const cd of cands) {
          const m = mainSoFar && cd.main;
          if (cd.ent) {
            const u = used(cd.c); if (u.n >= (cd.pont ? 1 : 3) || (!cd.pont && nextStep <= u.max)) continue;
            if (cd.pont) { if (this.freeCount(side, cd.to) < 1) continue; const st0 = steps.concat([{ c: cd.c, to: cd.to, ent: true, pont: true }]); res.push({ steps: st0, dest: cd.to, free: true, endComp: 'any', main: true, atk: null, pont: true }); continue; }
            if (this.T.pontoon === 'x') continue;
            const to = cd.to; if (this.freeCount(side, to) < 1) continue;
            const st = steps.concat([{ c: cd.c, to, ent: true }]);
            const np = { loc: to, steps: st, main: m };
            res.push({ steps: st, dest: to, free: m, endComp: 'any', main: m, atk: null });
            if (side === 'F' && this.at(to, undefined, 'F').some(x => !x.org)) continue; // regla 14: al mezclarse con desorganizadas, la marcha termina aquí
            rec(to, nextStep, { ent: true }, { cc: 'any' }, m, st);
            continue;
          }
          const to = cd.to;
          if (!canCross(cd.c, loc, to, nextStep)) continue;
          if (steps.some(x => x !== 'W' && !x.ent && x.c === cd.c && x.from !== loc)) continue; // regla: ningún cruce en sentidos opuestos en el mismo turno (tampoco la misma pieza dentro de su marcha)
          { const ck = this.d.crossById[cd.c].appKey; if (ck != null && T.noAcross[ck]) continue; }
          if (this.T.noRoad[to] && !this.occ(to, opp)) continue;
          if (this.occ(to, opp)) {
            if (p.t !== 'C' || !p.org) continue;
            if (this.T.roadAtk[cd.c]) continue;
            if (locked.has(to)) continue;
            // cavalry may attack here: choose defense approach later (UI/AI)
            const aks = this.attackKeys(loc, to, 1, [p]);
            if (!aks.length) continue;
            const st = steps.concat([{ c: cd.c, to, from: loc, atk: true, aks }]);
            res.push({ steps: st, dest: to, free: m, endComp: cd.comp, main: m, atk: aks, attackFrom: loc, lastIsAttack: true });
            // reglamento §8: la marcha por carretera puede continuar tras una victoria del atacante (y puede incluir más ataques de maniobra)
            rec(to, nextStep, { ent: false, id: cd.c }, { cc: cd.comp.cc }, m, st);
            continue;
          }
          if (locked.has(to)) continue;
          if (this.freeCount(side, to) < 1) continue;
          const st = steps.concat([{ c: cd.c, to, from: loc }]);
          res.push({ steps: st, dest: to, free: m, endComp: cd.comp, main: m, atk: null });
          if (side === 'F' && this.at(to, undefined, 'F').some(x => !x.org)) continue; // regla 14: la marcha termina al mezclarse con desorganizadas
          rec(to, nextStep, { ent: false, id: cd.c }, { cc: cd.comp.cc }, m, st);
        }
        // wait
        if (steps.length || step === 0) {
          rec(loc, step + 1, lastC, lastComp, mainSoFar, steps.concat(['W']));
        }
      }
    };
    // initial: at start the piece has no previous crossing; any crossing of the locale is usable
    rec(start, 0, null, null, true, []);
    // zero-crossing "road march" (cavalry continuation to approach on main road) handled separately
    // de-duplicate by (dest, path signature) and prune trailing waits
    const out = []; const seen = new Set();
    for (const r of res) {
      const st = r.steps.slice(); while (st.length && st[st.length - 1] === 'W') st.pop();
      if (!st.length) continue;
      const sig = JSON.stringify(st.map(x => x === 'W' ? 'W' : x.c)); if (seen.has(sig)) continue; seen.add(sig);
      r.steps = st; r.nAtk = st.filter(x => x.atk).length; r.cost = r.free ? 0 : 1; if (r.cost > T.cmds) continue; out.push(r); // solo se ofrecen marchas que se pueden pagar
    }
    return out;
  }
  attackKeys(La, Ld, nAtk, ps) { // legal defense approaches for an attack from reserve of La into Ld
    const side = this.T.side, opp = OPP(side), out = [];
    if (!this.occ(Ld, opp)) return out;
    if (this.cap(Ld) < nAtk) return out;
    if (this.lockedFor(side).has(Ld)) return out;
    for (const a of this.d.adj[La]) {
      if (a.to !== Ld) continue;
      const bl = this.at(Ld, a.key, opp).length;
      if (bl >= this.need(a.key)) continue;
      if (this.has(a.key, Ld, 'O') && !ps.some(p => p.t === 'I')) continue;
      out.push(a.key);
    }
    return out;
  }
  /** steps: array of {c,to,atk?} / 'W', as returned by roadPaths. atkKey: defense approach for a final cavalry attack. */
  async roadMarch(pid, steps, atkKey) {
    const paths = this.roadPaths(pid);
    const sig = JSON.stringify(steps.map(x => x === 'W' ? 'W' : x.c));
    const path = paths.find(r => JSON.stringify(r.steps.map(x => x === 'W' ? 'W' : x.c)) === sig);
    if (!path) return { ok: false, err: 'Camino no permitido.' };
    if (path.cost > this.T.cmds) return { ok: false, err: 'Sin órdenes suficientes.' };
    const p = this.P(pid), side = this.T.side, T = this.T;
    const fromHold = p.loc == null;
    this.spend(path.cost);
    T.acted[pid] = true;
    let step = 0, loc = fromHold ? HOLD[p.hold].loc : p.loc, lastComp = null, attacked = false, ended = false, wonAtk = false, lostAtk = false, endsWonAtk = false;
    const startLoc = p.loc;
    let lastCid = null;
    const lastStep = path.steps[path.steps.length - 1];
    for (const st0 of path.steps) {
      let st = st0;
      step++;
      if (st === 'W') continue;
      if (attacked && !st.ent) {
        // tras una victoria el camino se revalida con el estado real: la retirada del defensor pudo ocupar o llenar el siguiente locale (reglamento §8)
        const occ = this.occ(st.to, OPP(side));
        if (occ) {
          const okAtk = p.t === 'C' && p.org && !T.roadAtk[st.c] && !this.lockedFor(side).has(st.to) && this.attackKeys(loc, st.to, 1, [p]).length;
          if (!okAtk) { this.logm('La marcha por carretera termina: el camino está ocupado por el enemigo.'); break; }
          st = Object.assign({}, st, { atk: true });
        } else {
          if (this.lockedFor(side).has(st.to) || this.freeCount(side, st.to) < 1 || T.noRoad[st.to]) { this.logm('La marcha por carretera termina: el siguiente locale no está disponible.'); break; }
          st = Object.assign({}, st, { atk: false });
        }
      }
      const u = T.cross[st.c] || (T.cross[st.c] = { n: 0, max: 0, dir: null });
      u.n++; u.max = step; u.dir = st.ent ? 'E' : (loc + '>' + st.to);
      lastCid = st.c;
      if (st.ent) {
        const hold = p.hold; p.hold = null; p.loc = st.to; p.pos = null; this.enterLoc(p, st.to); p.mv++;
        p.org = p.side === 'F' ? true : p.org; loc = st.to; this.mixCheck(loc);
        if (p.side === 'F' && !p.org) break;
        continue;
      }
      if (st.atk) {
        const attackedBefore = attacked;
        T.roadAtk[st.c] = true; attacked = true;
        const keys = attackedBefore ? this.attackKeys(loc, st.to, 1, [p]) : (st.aks || path.atk);
        let key = atkKey && keys.includes(atkKey) && st0 === lastStep ? atkKey : keys[0];
        if (st0 !== lastStep && keys.length > 1) { const r0 = await this.ask(side, { type: 'roadAtkKey', title: `Marcha por carretera: ¿por qué aproximación atacas ${st.to}?`, options: keys.map(k => ({ id: k, label: `Aproximación ${k}` })), data: { loc, Ld: st.to } }); const v0 = Array.isArray(r0) ? r0[0] : r0; if (keys.includes(v0)) key = v0; }
        const r = await this.resolveManeuver([p], loc, key, { road: true });
        wonAtk = r.won; if (this.s.over) return { ok: true };
        if (r.won) { loc = st.to; endsWonAtk = true; if (p.dead) break; continue; }
        ended = true; lostAtk = true; break;
      }
      endsWonAtk = false;
      this.setPlace(p, st.to, null); loc = st.to; this.mixCheck(loc);
      if (p.side === 'F' && !p.org) break;
    }
    this.logm(`${SIDE_NAME[side]}: marcha por carretera ${this.name(p)} → locale ${loc} (coste ${path.cost}).`);
    this.ev({ type: 'move' });
    if (p.t === 'C' && !p.dead && p.pos == null && p.loc != null && !lostAtk) {
      if (!endsWonAtk) {
        const c0 = lastCid != null && T.cross[lastCid] ? this.d.crossById[lastCid] : null;
        let comp = 'any';
        if (c0) comp = c0.cc[loc];
        else if (typeof lastCid === 'string' && lastCid.startsWith('E_')) { const mc = (this.d.crossByLoc[loc] || []).map(id => this.d.crossById[id]).find(c => c.main); if (mc) comp = mc.cc[loc]; } // la entrada de refuerzos es por carretera principal
        await this.continuation([p], { mode: 'road', roadComp: comp, ids: [p.id] });
      } else { await this.continuation([p], { mode: 'any', ids: [p.id] }); } // la continuación al final de un ataque de maniobra ganado termina la marcha (§12)
    }
    return { ok: true };
  }
  /** cavalry in reserve may follow a road to an approach of its own locale ("zero crossing" march) */
  roadContOptions(pid) {
    const p = this.P(pid), side = this.T.side;
    if (!p || p.dead || p.t !== 'C' || p.loc == null || p.pos != null || this.T.acted[pid] || (side === 'F' && !p.org)) return [];
    const out = [];
    for (const k of this.contTargets(p.loc, 'any')) {
      const a = this.d.app[k], M = this.other(k, p.loc);
      const cs = this.d.crossBetween[Math.min(p.loc, M) + '-' + Math.max(p.loc, M)] || [];
      if (cs.length) { const main = cs.some(c => this.d.crossById[c].main); if (main || this.T.cmds >= 1) out.push({ key: k, main }); }
    }
    return out;
  }
  async roadContMarch(pid, key) {
    const o = this.roadContOptions(pid).find(x => x.key === key); if (!o) return { ok: false, err: 'No permitido.' };
    const p = this.P(pid); const cost = o.main ? 0 : 1; if (cost > this.T.cmds) return { ok: false, err: 'Sin órdenes.' };
    this.spend(cost); this.T.acted[pid] = true; this.setPlace(p, p.loc, key); p.rev = true;
    this.logm(`${SIDE_NAME[this.T.side]}: caballería ${this.name(p)} sigue la carretera hasta la aproximación ${key} (coste ${cost}).`);
    this.ev({ type: 'move' }); return { ok: true };
  }

  // ---------- MANEUVER ATTACK ----------
  maneuverOptions(ids) {
    const g = this.startFrom(ids); if (typeof g === 'string') return [];
    const { ps, loc, pos } = g, side = this.T.side; if (side === 'F' && ps.some(p => !p.org)) return [];
    if (ps.some(p => p.loc == null)) return [];
    if (this.T.cmds < 1) return [];
    const out = [];
    if (pos != null) { const Ld = this.other(pos, loc); if (this.attackKeys(loc, Ld, ps.length, ps).includes(pos)) out.push({ key: pos, Ld }); if (this.T.noAcross[pos]) return []; }
    else for (const a of this.d.adj[loc]) { if (this.T.noAcross[a.key]) continue; if (this.attackKeys(loc, a.to, ps.length, ps).includes(a.key)) out.push({ key: a.key, Ld: a.to }); }
    return out;
  }
  async maneuverAttack(ids, key) {
    const g = this.startFrom(ids); if (typeof g === 'string') return { ok: false, err: g };
    if (!this.maneuverOptions(ids).some(o => o.key === key)) return { ok: false, err: 'Ataque de maniobra no permitido.' };
    this.spend(1);
    for (const p of g.ps) this.T.acted[p.id] = true;
    await this.resolveManeuver(g.ps, g.loc, key, { road: false, fromPos: g.pos });
    return { ok: true };
  }
  async resolveManeuver(ps, La, key, opt) {
    const s = this.s, side = this.T.side, opp = OPP(side), T = this.T;
    const Ld = this.other(key, La), fromPos = opt.road ? null : (opt.fromPos == null ? null : opt.fromPos);
    const wide = this.d.app[key].wide;
    const first = !(T.man[key] > 0);
    this.logm(`${SIDE_NAME[side]} ataque de maniobra: ${ps.map(p => this.name(p)).join(', ')} ${La}${fromPos ? '/' + fromPos : ''} → ${Ld} (aprox. ${key}).`);
    // cavalry-obstructing proof
    if (this.has(key, Ld, 'O')) { const inf = ps.find(p => p.t === 'I'); if (inf) { inf.rev = true; this.logm('Se muestra una pieza de infantería para el ataque a través de terreno que obstruye a la caballería.'); } }
    if (opt.road) for (const p of ps) p.rev = true;
    // defense response (only from reserve)
    if (fromPos == null && this.canBlock(opp)) {
      const res = this.at(Ld, null, opp);
      const here = this.at(Ld, key, opp).length;
      if (res.length) {
        const r = await this.ask(opp, { type: 'defResponse', title: `Defensa: ¿mover hasta ${ps.length} pieza(s) de la reserva de ${Ld} a la aproximación ${key}?`, options: res.map(p => ({ id: p.id, label: this.name(p), pid: p.id })), min: 0, max: Math.min(ps.length, res.length), data: { loc: Ld, key, attackers: ps.map(p => p.id), here, need: this.need(key) } });
        const picks = (Array.isArray(r) ? r : []).filter(id => res.some(p => p.id === id)).slice(0, ps.length);
        for (const id of picks) { this.setPlace(this.P(id), Ld, key); }
        if (picks.length) { this.logm(`${SIDE_NAME[opp]} responde con ${picks.length} pieza(s) a la aproximación ${key} de ${Ld}.`); this.ev({ type: 'move' }); }
      }
    }
    const blockers = this.at(Ld, key, opp).length;
    let blocked = blockers >= this.need(key) || (blockers > 0 && ps.length === 1 && first);
    T.man[key] = (T.man[key] || 0) + 1;
    if (blocked) {
      this.logm(`Ataque bloqueado en ${Ld}. Gana la defensa.`);
      const n = (wide && ps.length > 1 && first) ? 2 : 1;
      await this.commitMorale(opp, Ld, n);
      if (fromPos == null && !opt.road && this.canBlock(side)) {
        const r = await this.ask(side, { type: 'advance', title: `El ataque fracasó: ¿avanzar las piezas a la aproximación ${key} de ${La}?`, options: [{ id: 1, label: 'Avanzar todas' }, { id: 0, label: 'Quedarse en la reserva' }], data: { ids: ps.map(p => p.id), key, loc: La } });
        const v = Array.isArray(r) ? r[0] : r;
        if (v === 1) { for (const p of ps) if (!p.dead) this.setPlace(p, La, key); this.logm('Los atacantes avanzan a la aproximación.'); this.ev({ type: 'move' }); }
      }
      if (opt.road) { /* cavalry stays in attack locale */ }
      for (const p of ps) p.rev = false;
      return { won: false };
    }
    this.logm(`El atacante gana en ${Ld}: la defensa se retira.`);
    const surv = ps.length;
    await this.retreat(opp, Ld, { fromLoc: La, wideMulti: wide && ps.length > 1, cause: 'maneuver' });
    if (s.over) return { won: true };
    for (const p of ps) { if (p.dead) continue; this.setPlace(p, Ld, null); }
    this.mixCheck(Ld);
    this.ev({ type: 'move' });
    for (const p of ps) p.rev = false;
    if (!opt.road) await this.continuation(ps.filter(p => p.t === 'C' && !p.dead), { mode: 'any', ids: ps.map(p => p.id) });
    /* road march: continuation only at the end of the march */
    return { won: true };
  }

  // ---------- RETREAT ----------
  async retreat(side, loc, info) {
    const s = this.s, opp = OPP(side);
    const ps = this.at(loc, undefined, side);
    if (!ps.length) return;
    this.logm(`${SIDE_NAME[side]} se retira de ${loc}.`);
    for (const p of ps) p.rev = true;
    // 1. reductions
    let red = 0;
    const art = ps.filter(p => p.t === 'A');
    for (const p of art) { red += this.reduce(p, p.s); this.logm(`Artillería ${this.name(p)} eliminada en la retirada.`); }
    // approach positions
    const apps = new Set(ps.filter(p => !p.dead && p.pos != null).map(p => p.pos));
    for (const key of apps) {
      let n = this.need(key);
      const ids = [];
      while (n > 0 && this.at(loc, key, side).filter(p => p.t !== 'A').length) {
        const c = this.at(loc, key, side).filter(p => p.t !== 'A');
        let pick = c[0];
        if (c.length > 1) { const r = await this.ask(side, { type: 'retreatReduce', title: `Retirada: elige la pieza que sufre una reducción en la aproximación ${key}`, options: c.map(p => ({ id: p.id, label: this.name(p) + ' (fue)', pid: p.id })), data: { loc, key } }); const id = Array.isArray(r) ? r[0] : r; pick = c.find(p => p.id === id) || c[0]; }
        red += this.reduce(pick, 1); n--;
      }
    }
    // reserve infantry
    let rn = info.wideMulti ? 2 : 1;
    while (rn > 0) {
      const c = this.at(loc, null, side).filter(p => p.t === 'I');
      if (!c.length) break;
      let pick = c[0];
      if (c.length > 1) { const r = await this.ask(side, { type: 'retreatReduce', title: 'Retirada: elige la infantería de la reserva que sufre una reducción', options: c.map(p => ({ id: p.id, label: this.name(p), pid: p.id })), data: { loc, key: null } }); const id = Array.isArray(r) ? r[0] : r; pick = c.find(p => p.id === id) || c[0]; }
      red += this.reduce(pick, 1); rn--;
    }
    if (red) await this.loseMorale(side, red, 'retirada');
    if (s.over) return;
    // 2. move survivors
    let rest = this.at(loc, undefined, side);
    let elimRed = 0; // piezas sin destino: se reducen hasta ser eliminadas y cuesta 1 moral por reducción (ayuda de jugador, Retirada)
    const locked = this.lockedFor(side);
    const fromComeAttack = info.fromLoc;
    const legalDest = (p) => {
      let L = [];
      for (const a of this.d.adj[loc]) {
        const M = a.to;
        if (M === fromComeAttack) continue;
        if (this.occ(M, opp)) continue;
        if (locked.has(M)) continue;
        if (this.freeCount(side, M) < 1) continue; // freeCount ya cuenta las piezas retiradas hasta ahora

        L.push({ M, key: a.key, dir: this.dirOf(a.key, loc, M) });
      }
      const forb = side === 'F' ? -1 : 1;
      const pref = L.filter(x => x.dir !== forb);
      return pref.length ? pref : L;
    };
    const queue = rest.slice();
    while (queue.length) {
      // if capacity cannot take every retreating piece, the retreating player chooses which ones retreat (rest are eliminated)
      let p = queue[0];
      if (queue.length > 1) {
        const slots = new Set(legalDest(p).map(x => x.M)); let free = 0; for (const M of slots) free += this.freeCount(side, M);
        if (free < queue.length && free > 0) {
          const r = await this.ask(side, { type: 'retreatWho', title: `Capacidad insuficiente en los locales de destino: elige qué pieza se retira ahora (quedan ${free} hueco(s); las demás se eliminan)`, options: queue.map(q => ({ id: q.id, label: this.name(q), pid: q.id })), data: { loc } });
          const id = Array.isArray(r) ? r[0] : r; p = queue.find(q => q.id === id) || queue[0];
        }
      }
      queue.splice(queue.indexOf(p), 1);
      const L = legalDest(p); const uniq = [...new Map(L.map(x => [x.M, x])).values()];
      if (!uniq.length) { elimRed += this.reduce(p, p.s); this.logm(`${this.name(p)} no puede retirarse y es eliminada.`); continue; }
      let dest = uniq[0];
      if (uniq.length > 1) {
        const r = await this.ask(side, { type: 'retreatDest', title: `Retirada de ${this.name(p)}: elige locale de destino`, options: uniq.map(x => ({ id: x.M, label: `Locale ${x.M}` })), data: { pid: p.id, loc } });
        const id = Array.isArray(r) ? r[0] : r; dest = uniq.find(x => x.M === id) || uniq[0];
      }
      // Austrian morale penalty for retreating (only survivors)
      p.loc = dest.M; p.pos = null; p.bomb = null; p.rev = false; this.enterLoc(p, dest.M); p.mv++;
    }
    if (elimRed) await this.loseMorale(side, elimRed, 'retirada sin destino');
    for (const L of new Set(rest.map(p => p.loc).filter(x => x != null))) if (side === 'F') this.mixCheck(L);
    if (side === 'A') { const n = rest.filter(p => !p.dead && p.loc !== loc).length; if (n) await this.commitMorale('A', loc, n); }
    for (const p of this.s.pieces) if (p.side === side) p.rev = false;
    this.ev({ type: 'move' });
  }

  // ---------- BOMBARDMENT ----------
  bombOptions(pid) {
    const p = this.P(pid), side = this.T.side;
    if (!p || p.dead || p.side !== side || p.t !== 'A' || p.loc == null || p.pos == null || this.T.acted[pid]) return null;
    if (side === 'F' && !p.org) return null;
    const M = this.other(p.pos, p.loc);
    if (!this.occ(M, OPP(side))) return null;
    if (this.has(p.pos, M, 'A')) return null;
    if (this.T.noAcross[p.pos]) return null;
    return { key: p.pos, target: M };
  }
  bombDeclare(pid) {
    const o = this.bombOptions(pid); if (!o) return { ok: false, err: 'No se puede declarar bombardeo.' };
    const p = this.P(pid); if (p.bomb) return { ok: false, err: 'Ya declarado.' };
    p.bomb = { turn: this.turnIdx() }; p.bombTurn = this.turnIdx(); p.rev = true; this.T.acted[pid] = true;
    this.logm(`${SIDE_NAME[this.T.side]} declara bombardeo de ${this.name(p)} sobre el locale ${o.target}.`);
    this.ev({ type: 'move' }); return { ok: true };
  }
  bombCancel(pid) { const p = this.P(pid); if (p && p.bomb) { p.bomb = null; p.bombTurn = -9; p.rev = false; this.logm('Bombardeo cancelado.'); this.ev({ type: 'move' }); return { ok: true }; } return { ok: false }; }
  bombCanComplete(pid) {
    const p = this.P(pid), side = this.T.side;
    return !!(p && !p.dead && p.side === side && p.bomb && p.bomb.turn === this.turnIdx() - 2 && p.loc != null && p.pos != null && !this.T.noAcross[p.pos] && !this.T.acted[pid] && !(side === 'F' && !p.org));
  }
  async bombComplete(pid) {
    if (!this.bombCanComplete(pid)) return { ok: false, err: 'No se puede completar.' };
    const p = this.P(pid), side = this.T.side, opp = OPP(side), M = this.other(p.pos, p.loc);
    this.T.acted[pid] = true; p.bombTurn = this.turnIdx(); p.bomb = null; p.rev = true;
    const targets = this.at(M, undefined, opp);
    this.logm(`${SIDE_NAME[side]} completa el bombardeo de ${this.name(p)} sobre ${M}.`);
    if (targets.length) {
      let c = targets.filter(t => t.pos === p.pos);
      if (!c.length) c = targets.filter(t => t.pos == null);
      if (!c.length) c = targets;
      let pick = c[0];
      if (c.length > 1) { const r = await this.ask(opp, { type: 'bombReduce', title: `Bombardeo sobre ${M}: elige la pieza que sufre una reducción`, options: c.map(t => ({ id: t.id, label: this.name(t) + (t.pos ? ' (aprox. ' + t.pos + ')' : ' (reserva)'), pid: t.id })), data: { loc: M } }); const id = Array.isArray(r) ? r[0] : r; pick = c.find(t => t.id === id) || c[0]; }
      pick.rev = true;
      const n = this.reduce(pick, 1);
      this.logm(`${this.name(pick)} sufre una reducción.`);
      await this.loseMorale(opp, n, 'bombardeo');
      pick.rev = false;
    } else this.logm('No hay enemigos en el locale: sin efecto.');
    this.ev({ type: 'move' }); return { ok: true }; // la artillería sigue boca arriba hasta el final del turno (reglamento §10, paso 3); endTurn() la oculta
  }

  // ---------- ASSAULT ----------
  assaultOptions(ids) {
    const g = this.startFrom(ids); if (typeof g === 'string') return null;
    const { ps, loc, pos } = g, side = this.T.side, opp = OPP(side);
    if (pos == null || this.T.cmds < 1) return null;
    if (!this.canBlock(side)) return null;
    if (side === 'F' && ps.some(p => !p.org)) return null;
    if (this.T.noAcross[pos]) return null;
    const Ld = this.other(pos, loc);
    const defs = this.at(Ld, pos, opp); if (!defs.length) return null;
    if (this.lockedFor(side).has(Ld)) return null;
    const obstruct = this.has(pos, Ld, 'O');
    const elig = ps.filter(p => p.s >= 2 && p.t !== 'A' && !(obstruct && p.t === 'C'));
    if (!elig.length) return null;
    return { key: pos, Ld, loc, obstruct, wide: this.d.app[pos].wide };
  }
  /** assault pieces are all pieces in the attack approach; the attacker may choose up to 3 */
  async assault(key, loc, chosen /* optional preset: {pieces:[ids], leaders:[ids]} */) {
    const side = this.T.side, opp = OPP(side), s = this.s;
    // validate with the largest group (may include pieces that cannot lead)
    const Ld = this.other(key, loc), wide = this.d.app[key].wide;
    const obstruct = this.has(key, Ld, 'O');
    if (this.T.cmds < 1 || this.T.noAcross[key]) return { ok: false, err: 'Asalto no permitido.' };
    if (!this.canBlock(side)) return { ok: false, err: 'No se puede asaltar en esta ronda.' };
    const defs = this.at(Ld, key, opp); if (!defs.length) return { ok: false, err: 'No hay defensores en la aproximación.' };
    if (this.lockedFor(side).has(Ld)) return { ok: false, err: 'Locale bloqueado por refuerzos.' };
    // 2. defender names leaders
    const canLead = (p, ob) => p.t !== 'A' && !(ob && p.t === 'C');
    const dOpts = defs.filter(p => canLead(p, obstruct));
    this.logm(`${SIDE_NAME[side]} declara asalto desde ${loc} sobre ${Ld} (aprox. ${key}).`);
    for (const p of defs) p.rev = false;
    let dLead = [];
    {
      const maxL = wide ? 2 : 1;
      const r = await this.ask(opp, { type: 'defLeaders', title: `Asalto en ${Ld}: elige las piezas que lideran la defensa (0–${maxL}, mismo tipo)`, options: dOpts.map(p => ({ id: p.id, label: this.name(p), pid: p.id })), min: 0, max: maxL, data: { loc: Ld, key, obstruct, wide, defs: defs.map(p => p.id) } });
      dLead = (Array.isArray(r) ? r : []).filter(id => dOpts.some(p => p.id === id)).slice(0, maxL);
      if (dLead.length === 2 && this.P(dLead[0]).t !== this.P(dLead[1]).t) dLead = dLead.slice(0, 1);
    }
    for (const id of dLead) this.P(id).rev = true;
    // 3. attacker names assault pieces and leaders
    const aPool = this.at(loc, key, side).filter(p => !this.T.acted[p.id] && (side !== 'F' || p.org));
    const aElig = p => p.s >= 2 && canLead(p, obstruct);
    if (!aPool.some(aElig)) return { ok: false, err: 'Ninguna pieza puede liderar.' };
    let aPieces = [], aLead = [];
    {
      const r = await this.ask(side, { type: 'atkPieces', title: 'Asalto: elige hasta 3 piezas de asalto y entre ellas las líderes', options: aPool.map(p => ({ id: p.id, label: this.name(p), pid: p.id, canLead: aElig(p) })), data: { loc, key, wide, obstruct, dLead: dLead.slice() } });
      if (r && r.pieces) { aPieces = r.pieces.filter(id => aPool.some(p => p.id === id)).slice(0, 3); aLead = (r.leaders || []).filter(id => aPieces.includes(id) && aElig(this.P(id))); }
      const maxL = wide ? 2 : 1;
      aLead = aLead.slice(0, maxL);
      if (aLead.length === 2 && this.P(aLead[0]).t !== this.P(aLead[1]).t) aLead = aLead.slice(0, 1);
      if (!aLead.length) { // fallback: best single leader
        const b = aPool.filter(aElig).sort((a, b) => b.s - a.s)[0]; aLead = [b.id]; if (!aPieces.includes(b.id)) aPieces = [b.id].concat(aPieces).slice(0, 3);
      }
    }
    this.spend(1);
    for (const id of aPieces) this.T.acted[id] = true;
    for (const id of aLead) this.P(id).rev = true;
    const A = aPieces.map(id => this.P(id)), AL = aLead.map(id => this.P(id));
    let DL = dLead.map(id => this.P(id));
    const D = defs.slice();
    this.logm(`Líderes atacantes: ${AL.map(p => this.name(p)).join(', ')}. Líderes defensores: ${DL.length ? DL.map(p => this.name(p)).join(', ') : 'ninguno'}.`);
    let defMoraleLoss = 0, atkMoraleDeferred = 0;
    // 4. artillery defense
    const artC = D.filter(p => p.t === 'A' && !dLead.includes(p.id) && p.bombTurn !== this.turnIdx() - 1 && !this.has(key, loc, 'A') && !p.dead);
    let artReds = 0;
    if (artC.length) {
      const r = await this.ask(opp, { type: 'artDefense', title: '¿Defensa con artillería? (el atacante sufre una reducción en un líder)', options: [{ id: -1, label: 'No' }].concat(artC.map(p => ({ id: p.id, label: 'Sí: ' + this.name(p), pid: p.id }))), data: { loc: Ld, key } });
      const id = Array.isArray(r) ? r[0] : r;
      if (id != null && id >= 0 && artC.some(p => p.id === id)) {
        this.P(id).rev = true; this.logm('Defensa con artillería.');
        let tgt = AL[0];
        if (AL.length > 1) { const r2 = await this.ask(side, { type: 'artTarget', title: 'Defensa de artillería: elige el líder que sufre la reducción', options: AL.map(p => ({ id: p.id, label: this.name(p), pid: p.id })) }); const t = Array.isArray(r2) ? r2[0] : r2; tgt = AL.find(p => p.id === t) || AL[0]; }
        artReds += this.reduce(tgt, 1); atkMoraleDeferred += 1;
        this.logm(`${this.name(tgt)} sufre una reducción por la artillería.`);
      }
    }
    for (const p of D) if (p.t === 'A') p.rev = p.rev && false;
    // 5. counter-attack
    let CA = [];
    {
      const maxC = wide ? 2 : 1;
      const cOpts = D.filter(p => !p.dead && !dLead.includes(p.id) && p.s >= 2 && p.t !== 'A' && !(obstruct && p.t === 'C'));
      if (cOpts.length) {
        const r = await this.ask(opp, { type: 'counter', title: `Contraataque: elige ${wide ? '1–2' : '1'} pieza(s) (mismo tipo, fuerza ≥2) o ninguna`, options: cOpts.map(p => ({ id: p.id, label: this.name(p), pid: p.id })), min: 0, max: maxC, data: { loc: Ld, key, nLeadAtk: AL.filter(p => !p.dead).length } });
        let ids = (Array.isArray(r) ? r : []).filter(id => cOpts.some(p => p.id === id)).slice(0, maxC);
        if (ids.length === 2 && this.P(ids[0]).t !== this.P(ids[1]).t) ids = ids.slice(0, 1);
        CA = ids.map(id => this.P(id));
      }
      if (CA.length) {
        for (const p of CA) p.rev = true;
        this.logm(`Contraataque: ${CA.map(p => this.name(p)).join(', ')}.`);
        let n = AL.length; // reductions equal to attacker leading pieces (at declaration)
        const per = CA.map(() => Math.floor(n / CA.length)); let odd = n % CA.length;
        if (odd) { let k = 0; if (CA.length > 1) { const r2 = await this.ask(opp, { type: 'oddReduce', title: 'Contraataque: elige la pieza que sufre la reducción impar', options: CA.map(p => ({ id: p.id, label: this.name(p), pid: p.id })) }); const t = Array.isArray(r2) ? r2[0] : r2; k = Math.max(0, CA.findIndex(p => p.id === t)); } per[k] += odd; }
        CA.forEach((p, i) => { const a = this.reduce(p, per[i]); defMoraleLoss += a; });
      }
    }
    // 6. result
    const aStr = AL.reduce((a, p) => a + (p.dead ? 0 : p.s), 0);
    let pen = 0; const lt = AL.length ? AL[0].t : 'I';
    pen = this.cnt(key, Ld, lt === 'I' ? 'I' : 'C');
    const dStr = DL.reduce((a, p) => a + p.s, 0), cStr = CA.reduce((a, p) => a + (p.dead ? 0 : p.s), 0);
    const result = aStr - pen - dStr - cStr;
    const attWins = result > 0;
    this.logm(`Resultado del asalto: ${aStr} − penalización ${pen} − defensa ${dStr} − contraataque ${cStr} = ${result} → ${attWins ? 'gana el atacante' : 'gana el defensor'}.`);
    // 7. reduction calculation
    let aRed = DL.length, dRed = AL.length;
    aRed += CA.filter(p => !p.dead && p.t === 'C').length;
    if (!attWins) { const curAS = AL.reduce((a, p) => a + (p.dead ? 0 : p.s), 0); if (-result >= curAS) aRed += AL.length === 1 ? 1 : 2; }
    // 8. assessment
    const applyReds = async (who, leads, pieces, n) => {
      let total = 0; const L = leads.filter(p => !p.dead);
      let left = n;
      // lead first, evenly
      while (left > 0 && L.some(p => !p.dead && p.s > 0)) {
        const live = L.filter(p => !p.dead);
        if (!live.length) break;
        let pick;
        if (live.length === 1) pick = live[0];
        else {
          const mx = Math.max(...live.map(p => p.s)); // divide as evenly as possible: all equal → player chooses
          const taken = live.map(p => p._tk || 0); const minTk = Math.min(...taken);
          const cands = live.filter(p => (p._tk || 0) === minTk);
          pick = cands[0];
          if (cands.length > 1) { const r = await this.ask(who, { type: 'assaultReduce', title: 'Asalto: elige el líder que sufre la reducción', options: cands.map(p => ({ id: p.id, label: this.name(p), pid: p.id })) }); const t = Array.isArray(r) ? r[0] : r; pick = cands.find(p => p.id === t) || cands[0]; }
        }
        pick._tk = (pick._tk || 0) + 1; total += this.reduce(pick, 1); left--;
      }
      for (const p of leads) delete p._tk;
      while (left > 0) {
        const others = pieces.filter(p => !p.dead && !leads.includes(p));
        if (!others.length) break;
        let pick = others[0];
        if (others.length > 1) { const r = await this.ask(who, { type: 'assaultReduce', title: 'Asalto: elige la pieza (no líder) que sufre una reducción', options: others.map(p => ({ id: p.id, label: this.name(p), pid: p.id })) }); const t = Array.isArray(r) ? r[0] : r; pick = others.find(p => p.id === t) || others[0]; }
        total += this.reduce(pick, 1); left--;
      }
      return total;
    };
    const aTot = await applyReds(side, AL, A, aRed);
    const dTot = await applyReds(opp, DL, D, dRed);
    for (const p of this.s.pieces) p.rev = false;
    // morale: loser loses one per reduction including artillery and counter-attack ones
    if (attWins) {
      await this.loseMorale(opp, dTot + defMoraleLoss, 'asalto');
    } else {
      await this.loseMorale(side, aTot + atkMoraleDeferred, 'asalto');
    }
    if (this.s.over) return { ok: true, won: attWins };
    // 9. completion
    if (attWins) {
      await this.retreat(opp, Ld, { fromLoc: loc, wideMulti: wide && A.filter(p => !p.dead).length > 1, cause: 'assault' });
      if (this.s.over) return { ok: true, won: true };
      const surv = A.filter(p => !p.dead);
      for (const p of surv) this.setPlace(p, Ld, null);
      this.mixCheck(Ld);
      this.T.noRoad[Ld] = true;
      this.ev({ type: 'move' });
      await this.continuation(surv.filter(p => p.t === 'C'), { mode: 'any', ids: surv.map(p => p.id) });
    } else {
      this.T.noAcross[key] = true;
      const n = DL.filter(p => !p.dead || true).length + CA.length;
      await this.commitMorale(opp, Ld, n);
    }
    return { ok: true, won: attWins };
  }

  // ---------- ORGANIZE ----------
  organizeLimit(ids) {
    const orgOnMap = this.onMap('F').filter(p => p.org && !ids.includes(p.id)).length;
    return orgOnMap < 3 ? 1 : 2;
  }
  organizeOptions() {
    if (this.T.side !== 'F' || this.T.cmds < 1) return null;
    const dis = this.onMap('F').filter(p => !p.org);
    return dis.length ? dis : null;
  }
  organize(ids) {
    if (this.T.side !== 'F') return { ok: false, err: 'Solo Francia organiza.' };
    if (this.T.cmds < 1) return { ok: false, err: 'Sin órdenes.' };
    const ps = ids.map(i => this.P(i));
    if (!ps.length || ps.some(p => !p || p.dead || p.side !== 'F' || p.loc == null || p.org)) return { ok: false, err: 'Piezas no válidas.' };
    const lim = this.organizeLimit(ids);
    if (ps.length > lim) return { ok: false, err: `Esta acción solo puede organizar ${lim} pieza(s).` };
    this.spend(1);
    for (const p of ps) { p.org = true; this.T.org[p.id] = true; }
    this.logm(`Francia organiza ${ps.map(p => this.name(p)).join(', ')}.`);
    this.ev({ type: 'move' }); return { ok: true };
  }
  /** all legal "pieces to organize" sets (heuristic helper for AI/UI hints) */
  organizeGroups() {
    const dis = this.onMap('F').filter(p => !p.org); const by = {};
    for (const p of dis) (by[p.loc] = by[p.loc] || []).push(p);
    return by;
  }
}

Game.TIMES = TIMES; Game.SIDE_NAME = SIDE_NAME; Game.OPP = OPP; Game.HOLD = HOLD; Game.RNG = RNG; Game.TYPE_NAME = TYPE_NAME;
if (typeof module !== 'undefined' && module.exports) module.exports = Game; else root.TAMGame = Game;
})(typeof window !== 'undefined' ? window : globalThis);
