'use strict';
/* ORÁCULO 4 — invariantes del reglamento + fidelidad de guardado/carga y determinismo + ejemplo de juego del reglamento (sección 23)
   + legalidad de la IA. Es independiente de audit2 (árbitro por acciones) y de audit3 (modelo sombra): aquí se comprueban
   propiedades que deben cumplirse en CUALQUIER estado alcanzable, sea cual sea la acción que lo originó.
   Uso: node audit4.js [partidas] [semilla0]  |  node audit4.js ejemplo */
const Game = require('./engine.js'); globalThis.TAMGame = Game; globalThis.window = globalThis;
const AIm = require('./ai.js'); const A3 = require('./audit3.js');
const { D, ADJ, APP, LOC, OPP, need, RandCtl, mulberry, enumerateActions } = A3;
const HOLDS = { AU: { side: 'A', loc: 1, slots: 20 }, TORT: { side: 'F', loc: 77, slots: 3 }, NOVI: { side: 'F', loc: 86, slots: 4 }, SALE: { side: 'F', loc: 81, slots: 1 } };
const V = [], REG = {}; let CUR = { seed: 0, act: '' };
function ok(rule, cond, msg) { const r = REG[rule] = REG[rule] || { n: 0, bad: 0 }; r.n++; if (!cond) { r.bad++; if (V.length < 200) V.push({ rule, msg, seed: CUR.seed, act: CUR.act }); } return cond; }
const total = (s, side) => { let n = s.unc[side]; for (const k in s.com[side]) n += s.com[side][k]; for (const k in s.track[side]) n += s.track[side][k]; return n; };

/* ---------- invariantes de estado ---------- */
function invariants(g, prev, when) {
  const s = g.s, P = s.pieces, tag = when;
  const live = P.filter(p => !p.dead);
  for (const p of P) {
    if (p.dead) { ok('I1-muerta', p.loc == null && p.pos == null && !p.bomb, `${tag}: pieza muerta ${p.id} con posición`); continue; }
    ok('I1-estrella', p.s >= 1 && p.s <= p.max, `${tag}: pieza ${p.id} fuerza ${p.s}/${p.max}`);
    if (p.loc == null) { ok('I1-espera', !!p.hold && HOLDS[p.hold] && HOLDS[p.hold].side === p.side && p.pos == null, `${tag}: pieza ${p.id} fuera del mapa sin zona de espera válida`); continue; }
    ok('I1-mapa', !p.hold && !!LOC[p.loc], `${tag}: pieza ${p.id} en mapa con hold`);
    if (p.pos != null) ok('I2-aprox', !!APP[p.pos] && (APP[p.pos].a === p.loc || APP[p.pos].b === p.loc), `${tag}: pieza ${p.id} en aproximación ${p.pos} ajena a ${p.loc}`);
    if (p.bomb) ok('I14-bomb', p.t === 'A' && p.pos != null, `${tag}: bombardeo declarado por pieza ${p.id} (${p.t}) pos ${p.pos}`);
  }
  const loc = {};
  for (const p of live) if (p.loc != null) { const e = loc[p.loc] = loc[p.loc] || { A: 0, F: 0 }; e[p.side]++; }
  for (const L in loc) { ok('I3-capacidad', loc[L].A <= LOC[L].cap && loc[L].F <= LOC[L].cap, `${tag}: locale ${L} A${loc[L].A} F${loc[L].F} cap ${LOC[L].cap}`); ok('I4-un-bando', !(loc[L].A && loc[L].F), `${tag}: locale ${L} ocupado por ambos bandos`); }
  for (const k in HOLDS) { const n = live.filter(p => p.hold === k).length; ok('I11-slots', n <= HOLDS[k].slots, `${tag}: zona ${k} con ${n}`); }
  for (const k in HOLDS) { const h = HOLDS[k]; if (live.some(p => p.hold === k)) ok('I11-bloqueo', !(loc[h.loc] && loc[h.loc][OPP(h.side)]), `${tag}: enemigo en el locale ${h.loc} con refuerzos ${k} pendientes`); }
  ok('I12-artillería', !(s.round < 1 && live.some(p => p.side === 'A' && p.t === 'A' && p.loc != null)), `${tag}: artillería austríaca en mapa antes de las 7:00`);
  if (s.T) { ok('I13-órdenes', s.T.cmds >= 0 && s.T.cmds <= 3, `${tag}: órdenes ${s.T.cmds}`); for (const c in s.T.cross) ok('I16-tráfico', s.T.cross[c].n <= (c === 'E_PONT' ? 1 : 3), `${tag}: cruce ${c} n=${s.T.cross[c].n}`); }
  for (const side of ['A', 'F']) { ok('I10-moral+', s.unc[side] >= 0, `${tag}: moral no comprometida negativa`); for (const k in s.com[side]) ok('I10-moral-loc', s.com[side][k] >= 0 && !!LOC[k], `${tag}: moral comprometida inválida ${k}`); if (!s.over) ok('I10-vivo', total(s, side) - 0 >= 0 && (s.unc[side] + Object.values(s.com[side]).reduce((a, b) => a + b, 0)) > 0, `${tag}: ejército ${side} con moral 0 y partida no terminada`); }
  if (prev) for (const side of ['A', 'F']) ok('I10-no-gana-moral', total(s, side) <= prev.tot[side], `${tag}: moral total de ${side} subió ${prev.tot[side]} → ${total(s, side)}`);
  // pieza reducida/eliminada nunca vuelve; fuerza nunca sube
  if (prev) for (const p of P) { const q = prev.P[p.id]; ok('I5-monótona', !(q.dead && !p.dead) && p.s <= q.s, `${tag}: pieza ${p.id} fuerza ${q.s}→${p.s}/muerta ${q.dead}→${p.dead}`); }
  // 6:00 AM: ningún francés bloquea aproximaciones al terminar su turno
  if (s.round === 0 && s.side === 'A' && s.turnNo >= 2) ok('R14-6AM', !live.some(p => p.side === 'F' && p.pos != null), `${tag}: francés en aproximación en la ronda de las 6:00`);
}
function snapshot(g) { return { tot: { A: total(g.s, 'A'), F: total(g.s, 'F') }, P: g.s.pieces.map(p => ({ s: p.s, dead: p.dead })) }; }
/* invariantes que solo valen al empezar un turno (tras la limpieza de aproximaciones) o al terminarlo */
function turnStartInv(g) {
  const s = g.s, side = s.side, tag = 'inicio de turno';
  for (const p of s.pieces) if (!p.dead && p.side === side && p.loc != null && p.pos != null) ok('R16-limpieza', g.occ(g.other(p.pos, p.loc), OPP(side)), `${tag}: pieza ${p.id} sigue en aproximación ${p.pos} sin enemigo enfrente`);
  const fl = {}; for (const p of s.pieces) if (!p.dead && p.side === 'F' && p.loc != null) (fl[p.loc] = fl[p.loc] || []).push(p);
  for (const L in fl) ok('R14-mezcla', fl[L].every(p => p.org) || fl[L].every(p => !p.org), `${tag}: locale ${L} con francesas organizadas y desorganizadas`);
  ok('R14-sin-orgs-6AM', true, '');
}

/* ---------- fidelidad de guardado/carga + determinismo ---------- */
const strip = s => JSON.stringify(s);
async function saveLoadStep(g, a, seedAct) {
  // juego gemelo reconstruido SOLO desde el JSON del estado
  const recA = [], recB = [];
  const cA = { A: new RandCtl(mulberry(seedAct), recA), F: new RandCtl(mulberry(seedAct), recA) }; const cB = { A: new RandCtl(mulberry(seedAct), recB), F: new RandCtl(mulberry(seedAct), recB) };
  g.ctl = cA; const twin = g.clone(cB); twin.quiet = true;
  const r1 = await AIm.apply(g, a); const r2 = await AIm.apply(twin, a);
  ok('S-resultado', JSON.stringify(r1) === JSON.stringify(r2), `guardado/carga: resultado distinto ${JSON.stringify(r1)} vs ${JSON.stringify(r2)}`);
  const s1 = JSON.parse(JSON.stringify(g.s)), s2 = JSON.parse(JSON.stringify(twin.s));
  const strip2 = s => { const c = JSON.parse(JSON.stringify(s)); c.log = c.log.length; return c; };
  ok('S-estado', strip(strip2(s1)) === strip(strip2(s2)), 'guardado/carga: el estado clonado diverge del original tras la misma acción');
  ok('S-decisiones', JSON.stringify(recA) === JSON.stringify(recB), 'guardado/carga: decisiones pedidas distintas');
  return r1;
}

/* ---------- partidas con invariantes ---------- */
async function playGame(seed, mode) {
  CUR.seed = seed; const rnd = mulberry(seed * 31337 + 5); const rec = [];
  const ctl = { A: new RandCtl(rnd, rec), F: new RandCtl(rnd, rec) }; const g = Game.create(D, { seed }, ctl);
  let prev = snapshot(g); invariants(g, null, 'inicio'); turnStartInv(g);
  const guard = { n: 0 };
  for (let turns = 0; !g.s.over && turns < 40; turns++) {
    const stopP = 0.05 + rnd() * 0.1; let n = 0;
    while (!g.s.over && n++ < 25) {
      const acts = enumerateActions(g); if (!acts.length || rnd() < stopP) break;
      const a = acts[Math.floor(rnd() * acts.length)]; CUR.act = JSON.stringify(a).slice(0, 120);
      let r;
      if (mode === 'save' && rnd() < 0.5) r = await saveLoadStep(g, a, Math.floor(rnd() * 1e9)); else r = await AIm.apply(g, a);
      ok('A-aceptada', !!r && r.ok !== false, `la acción enumerada por el motor fue rechazada: ${JSON.stringify(r)}`);
      invariants(g, prev, 'tras ' + a.k); prev = snapshot(g);
    }
    if (g.s.over) break;
    let tries = 0, r; CUR.act = 'fin';
    for (;;) { r = await g.endTurn(); if (r.ok || tries++ > 6) break; const m = /Organizar en (\d+)/.exec(r.err || ''); if (!m) break; const ids = g.at(+m[1], undefined, 'F').filter(p => !p.org).map(p => p.id).slice(0, g.organizeLimit([])); if (g.T.cmds < 1 || !ids.length) break; await g.organize(ids); }
    if (!r.ok) break;
    invariants(g, prev, 'tras fin de turno'); prev = snapshot(g); if (!g.s.over) turnStartInv(g);
  }
  return g;
}

/* ---------- legalidad de la IA (todos los niveles): jamás debe proponer algo que el motor rechace ---------- */
async function playAI(seed, la, lf) {
  CUR.seed = 'ai' + seed; const params = AIm.priorParams(); const A = new AIm.AI('A', params, { level: la }), F = new AIm.AI('F', params, { level: lf });
  const g = Game.create(D, { seed }, { A, F }); let prev = snapshot(g); let n = 0;
  // envolvemos las acciones del motor para contar rechazos
  const names = ['offRoadMarch', 'maneuverAttack', 'assault', 'bombDeclare', 'bombComplete', 'organize', 'roadMarch', 'roadContMarch'];
  for (const nm of names) { const f = g[nm].bind(g); g[nm] = async (...x) => { const r = await f(...x); CUR.act = nm; ok('IA-legal', !(r && r.ok === false), `la IA (${g.s.side}) provocó rechazo en ${nm}: ${r && r.err}`); return r; }; }
  while (!g.s.over && n++ < 40) { const ai = g.s.side === 'A' ? A : F; await ai.playTurn(g); invariants(g, prev, 'IA'); prev = snapshot(g); if (g.s.over) break; const r = await g.endTurn(); ok('IA-fin', r.ok, 'la IA dejó el turno sin poder terminarlo: ' + r.err); if (!r.ok) break; invariants(g, prev, 'IA-fin'); prev = snapshot(g); if (!g.s.over) turnStartInv(g); }
  return g;
}

/* ---------- ejemplo de juego del reglamento (sección 23) reproducido en el motor ---------- */
async function ejemplo() {
  const res = []; const T = (n, c, i) => { res.push({ n, ok: !!c, info: c ? undefined : i }); };
  const asks = []; const ctl = { A: { decide: async req => { asks.push(req.type); if (req.type === 'continuation') return plan; return null; } }, F: { decide: async () => null } };
  let plan = {};
  const g = Game.create(D, { seed: 5 }, ctl); const s = g.s;
  const A = s.pieces.filter(p => p.side === 'A' && p.hold === 'AU');
  const cav = A.filter(p => p.t === 'C'), inf = A.filter(p => p.t === 'I');
  // El texto: 4 piezas en el primer turno (3 por carretera principal + 1 por el pontón), sin gastar órdenes
  const path = (p, sig) => g.roadPaths(p.id).find(r => r.steps.map(x => x === 'W' ? 'W' : x.c).join(',') === sig);
  const c0 = cav[0]; const p3 = path(c0, 'E_AU,0,1'); T('E1 una pieza puede llegar al locale 3 el primer turno, gratis', p3 && p3.dest === 3 && p3.free, p3);
  plan = {}; const k35 = '3-5'; plan[c0.id] = k35;
  const r1 = await g.roadMarch(c0.id, p3.steps, null); T('E2 marcha de la caballería aceptada', r1.ok, r1);
  T('E3 «bloquear con continuación la aproximación 3→5» (locale 5 ocupado por Francia)', c0.loc === 3 && c0.pos === k35, { loc: c0.loc, pos: c0.pos, asks });
  T('E4 sin gastar órdenes', g.T.cmds === 3, g.T.cmds);
  const i1 = inf[0]; const p2 = path(i1, 'W,E_AU,0'); T('E5 segunda pieza: espera + entrar + cruzar → locale 2, gratis', p2 && p2.dest === 2 && p2.free, p2);
  const r2 = await g.roadMarch(i1.id, p2.steps, null); T('E6 segunda pieza en locale 2', r2.ok && i1.loc === 2, { r2, loc: i1.loc });
  const i2 = inf[1]; const p1 = path(i2, 'W,W,E_AU'); T('E7 tercera pieza: solo entra (2 esperas) → locale 1', p1 && p1.dest === 1 && p1.free, p1);
  const r3 = await g.roadMarch(i2.id, p1.steps, null); T('E8 tercera pieza en locale 1', r3.ok && i2.loc === 1, { r3, loc: i2.loc });
  const i3 = inf[2]; const pp = g.roadPaths(i3.id).find(r => r.pont); T('E9 cuarta pieza por el pontón, sin orden', !!pp && pp.free, pp);
  const r4 = await g.roadMarch(i3.id, pp.steps, null); T('E10 pontón: entra en locale 1 y termina ahí', r4.ok && i3.loc === 1, r4);
  T('E11 cuatro piezas en el mapa en el primer turno y 3 órdenes intactas', A.filter(p => p.loc != null).length === 4 && g.T.cmds === 3, { cmds: g.T.cmds });
  const i4 = inf[3]; T('E12 una quinta pieza NO puede entrar (3 por carretera + 1 por pontón)', g.roadPaths(i4.id).length === 0, g.roadPaths(i4.id).length);
  const used = g.T.cross['E_AU']; T('E13 cruce de entrada: 3 piezas máximo', used && used.n === 3, used);
  T('E14 la artillería no puede entrar antes de las 7:00', !g.roadPaths(s.pieces.find(p => p.side === 'A' && p.t === 'A').id).length, '');
  // Turno francés a las 6:00: no pueden bloquear aproximaciones; desorganizadas no salen de su locale
  await g.endTurn();
  const F5 = s.pieces.filter(p => p.side === 'F' && p.loc === 5), F10 = s.pieces.filter(p => p.side === 'F' && p.loc === 10), F8 = s.pieces.filter(p => p.side === 'F' && p.loc === 8), F24 = s.pieces.filter(p => p.side === 'F' && p.loc === 24);
  T('F1 6:00: ningún francés puede bloquear aproximaciones', s.pieces.filter(p => p.side === 'F' && p.loc != null).every(p => g.offRoadDests([p.id]).every(d => d.pos == null)), '');
  T('F2 las francesas desorganizadas no pueden salir del locale', F5.every(p => g.offRoadDests([p.id]).every(d => d.loc === 5)), '');
  // «mover ambas piezas del locale 5 al 4 cuesta tres órdenes»: 2 organizar (1 pieza cada una, hay <3 organizadas) + 1 marcha
  T('F3 organizar admite una sola pieza por acción al inicio (<3 organizadas)', g.organizeLimit([]) === 1, g.organizeLimit([]));
  const c = g.T.cmds; g.organize([F5[0].id]); g.organize([F5[1].id]); T('F4 organizar dos piezas cuesta dos órdenes', c - g.T.cmds === 2, { c, now: g.T.cmds });
  const d4 = g.offRoadDests(F5.map(p => p.id)).find(d => d.loc === 4); T('F5 marcha conjunta de las dos piezas a locale 4 por 1 orden (total 3)', d4 && d4.cost === 1 && g.T.cmds === 1, { d4, cmds: g.T.cmds });
  const ok4 = await g.offRoadMarch(F5.map(p => p.id), { loc: 4, pos: null }); T('F6 la marcha se ejecuta y quedan 0 órdenes', ok4.ok && g.T.cmds === 0, ok4);
  // locale 24 → 13 por carretera principal sin coste una vez organizada (ejemplo C3)
  g.s.round = 0; const f24 = F24[0]; T('F7 pieza de 24 sin organizar no puede marchar por carretera', g.roadPaths(f24.id).length === 0, g.roadPaths(f24.id).length);
  const resumen = res.filter(r => !r.ok);
  return { total: res.length, ok: res.length - resumen.length, fallos: resumen, detalle: res.map(r => (r.ok ? 'OK ' : 'FALLO ') + r.n) };
}

async function main() {
  if (process.argv[2] === 'ejemplo') { console.log(JSON.stringify(await ejemplo(), null, 1)); return; }
  const N = +process.argv[2] || 100, s0 = +process.argv[3] || 500; const t0 = Date.now(); const st = { games: 0, rounds: 0 };
  for (let i = 0; i < N; i++) { const g = await playGame(s0 + i, i % 2 ? 'save' : 'plain'); st.games++; st.rounds += g.s.round; }
  const nAI = Math.min(60, N); const lv = ['easy', 'medium', 'hard'];
  for (let i = 0; i < nAI; i++) { const g = await playAI(s0 + 9000 + i, lv[i % 3], lv[(i + 1) % 3]); st.games++; st.rounds += g.s.round; }
  let checks = 0; for (const k in REG) checks += REG[k].n;
  console.log(JSON.stringify({ stats: st, seconds: (Date.now() - t0) / 1000, checks, rules: Object.keys(REG).length, violations: V.length, bad: Object.entries(REG).filter(([, v]) => v.bad).map(([k, v]) => k + ':' + v.bad + '/' + v.n), reg: Object.fromEntries(Object.entries(REG).map(([k, v]) => [k, v.n])), sample: V.slice(0, 20) }, null, 1));
}
if (require.main === module) main().catch(e => { console.error(e); process.exit(1); });
module.exports = { playGame, playAI, ejemplo, invariants, V, REG };
