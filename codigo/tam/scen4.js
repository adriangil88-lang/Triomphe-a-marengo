'use strict';
// Escenarios dirigidos 4 (pasada 8, guiados por los mutantes supervivientes del oráculo de mutación): fronteras exactas de capacidad,
// resultado de asalto en el límite (-resultado = fuerza líder), máximo de líderes en aproximación ancha, desorganizadas, agrupación de piezas.
const Game = require('./engine.js'); globalThis.TAMGame = Game; const D = require('./data.json');
const res = []; const T = (id, name, cond, info) => res.push({ id, name, pass: !!cond, info: cond ? undefined : info });
const L = {}; for (const l of D.locales) L[l.id] = l;
const used0 = (() => { const g = Game.create(D, { seed: 1 }, {}); return new Set(g.s.pieces.filter(p => p.loc != null).map(p => p.loc)); })();
const noPen = a => !(a.sym[a.b] || []).some(x => 'CO'.includes(x)) && !(a.sym[a.a] || []).some(x => x === 'O');   // atacantes de caballería: sin penalización de caballería en la aproximación defensora
const free = D.approaches.filter(a => !used0.has(a.a) && !used0.has(a.b) && L[a.a].cap >= 3 && L[a.b].cap >= 3 && noPen(a));
const wide = free.find(a => a.wide), narrow = free.find(a => !a.wide);
function mkGame(ans, round = 2, side = 'A') {
  const asked = []; const ctl = { decide: async req => { asked.push(req.type); return ans(req); } };
  const g = Game.create(D, { seed: 7 }, { A: ctl, F: ctl }); g.s.round = round; g.s.side = side; g.startTurn(); g.T.cmds = 3;
  const mk = (sd, t, s, loc, pos, org = true) => { const p = g.s.pieces.find(q => q.side === sd && q.t === t && q.hold && !q.used); p.used = true; p.hold = null; p.loc = loc; p.pos = pos; p.s = p.max = s; p.org = org; return p; };
  return { g, mk, asked };
}
(async () => {
  T('S0', 'hay aproximaciones libres sin penalización', !!wide && !!narrow, { wide: !!wide, narrow: !!narrow });
  const lead = (x, k) => (x.match(new RegExp(k + ': ([^\\n]*?)\\.(?: Líderes|\\n|$)')) || [])[1];
  const assaultResult = async (ap, aS, dS, cS) => {          // atacante I(aS) líder; defensor líder I(dS) y contraataque I(cS) opcional
    const x = mkGame(req => req.type === 'defLeaders' ? [req.options.find(o => / I\d/.test(o.label)).id] : req.type === 'atkPieces' ? { pieces: [req.options[0].id], leaders: [req.options[0].id] } : req.type === 'counter' && cS ? [req.options[0].id] : null);
    const a = x.mk('A', 'C', aS, ap.a, ap.key); const d = x.mk('F', 'I', dS, ap.b, ap.key); const c = cS ? x.mk('F', 'I', cS, ap.b, ap.key) : null;
    const r = await x.g.assault(ap.key, ap.a); return { x, a, d, c, r, log: x.g.s.log.map(q => q.t).join('\n') }; };
  if (wide && narrow) {
    // Resultado -1 (2−3): −resultado (1) < fuerza líder (2) → sin reducción adicional: el atacante pierde 1 (por el líder defensor) y sobrevive con 1
    { const o = await assaultResult(narrow, 2, 3, 0); T('A1', 'pierde por 1 con líder de fuerza 2: solo 1 reducción, sobrevive con fuerza 1', !o.a.dead && o.a.s === 1, { s: o.a.s, dead: o.a.dead, log: o.log.slice(-300) }); }
    // Resultado -2 (2−2−(3−1 por la reducción inmediata del contraataque)): −resultado (2) = fuerza líder (2) → «igual o mayor»: +1 reducción adicional → el líder atacante se elimina
    { const o = await assaultResult(narrow, 2, 2, 3); T('A2', 'pierde por 2 con líder de fuerza 2 (igual): reducción adicional, líder eliminado', o.a.dead, { s: o.a.s, dead: o.a.dead, log: o.log.slice(-400) }); }
    // Resultado 0 (2−2): gana el defensor (≤0); −0 = 0 < 2 → 1 reducción
    { const o = await assaultResult(narrow, 2, 2, 0); T('A3', 'resultado 0: gana el defensor, atacante con 1 reducción', !o.a.dead && o.a.s === 1, { s: o.a.s, log: o.log.slice(-300) }); }
    // Máximo de líderes: en aproximación ancha, defensor nombra 3 de mismo tipo → solo 2
    { const x = mkGame(req => req.type === 'defLeaders' ? req.options.map(o => o.id) : req.type === 'atkPieces' ? { pieces: [req.options[0].id], leaders: [req.options[0].id] } : null);
      x.mk('A', 'C', 3, wide.a, wide.key); x.mk('F', 'I', 2, wide.b, wide.key); x.mk('F', 'I', 2, wide.b, wide.key); x.mk('F', 'I', 3, wide.b, wide.key);
      await x.g.assault(wide.key, wide.a); const t = x.g.s.log.map(q => q.t).join('\n'); const m = lead(t, 'Líderes defensores'); T('A4', 'aproximación ancha: máximo 2 líderes defensores aunque se nombren 3', m && m.split(',').length === 2, { m }); }
    // Francesas desorganizadas no pueden ser piezas de asalto (§14): solo hay desorganizadas → no hay líder posible
    { const x = mkGame(req => req.type === 'defLeaders' ? [] : req.type === 'atkPieces' ? { pieces: req.options.map(o => o.id), leaders: req.options.map(o => o.id) } : null, 3, 'F');
      x.mk('F', 'C', 3, narrow.a, narrow.key, false); x.mk('A', 'I', 2, narrow.b, narrow.key); const r = await x.g.assault(narrow.key, narrow.a);
      T('A5', 'francesa desorganizada no puede asaltar', r && r.ok === false, { r }); }
    { const x = mkGame(req => req.type === 'defLeaders' ? [] : req.type === 'atkPieces' ? { pieces: req.options.map(o => o.id), leaders: req.options.map(o => o.id).slice(0, 1) } : null, 3, 'F');
      x.mk('F', 'C', 3, narrow.a, narrow.key, true); x.mk('A', 'I', 2, narrow.b, narrow.key); const r = await x.g.assault(narrow.key, narrow.a);
      T('A6', 'francesa organizada sí puede asaltar', r && r.ok !== false, { r }); }
    // Dos líderes atacantes que pierden por mucho: +2 reducciones adicionales (no +1 ni +3); el exceso cae en otra pieza de asalto
    { const x = mkGame(req => req.type === 'defLeaders' ? req.options.filter(o => / I\d/.test(o.label)).slice(0, 2).map(o => o.id) : req.type === 'atkPieces' ? { pieces: req.options.map(o => o.id).slice(0, 3), leaders: req.options.filter(o => o.canLead).map(o => o.id).slice(0, 2) } : req.type === 'counter' ? req.options.filter(o => !o.id || true).map(o => o.id).slice(0, 2) : null);
      const l1 = x.mk('A', 'C', 2, wide.a, wide.key), l2 = x.mk('A', 'C', 2, wide.a, wide.key), third = x.mk('A', 'C', 3, wide.a, wide.key);
      x.mk('F', 'I', 3, wide.b, wide.key); x.mk('F', 'I', 3, wide.b, wide.key); x.mk('F', 'I', 3, wide.b, wide.key); x.mk('F', 'I', 3, wide.b, wide.key);
      await x.g.assault(wide.key, wide.a); const t = x.g.s.log.map(q => q.t).join('\n');
      T('A11', 'dos líderes con derrota ≥ su fuerza: 2 reducciones adicionales exactas (el tercero conserva fuerza 3)', l1.dead && l2.dead && !third.dead && third.s === 3, { l1: l1.s, l2: l2.s, third: third.s, log: t.slice(-500) }); }
    // Caballería francesa desorganizada no hace marcha de continuación; organizada sí (control positivo)
    { let done = false; for (const ap of free) { for (const org of [true, false]) { const x = mkGame(() => null, 3, 'F'); const c = x.mk('F', 'C', 2, ap.a, null, org); x.mk('A', 'I', 2, ap.b, null); const o = x.g.roadContOptions(c.id); (org ? (x.__o = o.length) : (x.__d = o.length)); if (!org && x.__d !== 0) { T('A12', 'desorganizada: sin continuación', false, { o }); done = true; } } if (done) break; }
      let pos = null; for (const ap of free) { const x = mkGame(() => null, 3, 'F'); const c = x.mk('F', 'C', 2, ap.a, null, true); x.mk('A', 'I', 2, ap.b, null); if (x.g.roadContOptions(c.id).length) { pos = ap; break; } }
      if (!done) T('A12', 'caballería francesa organizada con enemigo adyacente y camino: tiene opción de continuación; desorganizada no', pos != null, { nota: 'ninguna aproximación libre ofrece continuación por carretera' }); }
    // Retirada tras asalto por aproximación ANCHA: infantería en reserva sufre 2 reducciones solo con ≥2 atacantes supervivientes avanzando (§12), si no 1
    const retr = async (nAtt) => { const x = mkGame(req => req.type === 'defLeaders' ? req.options.filter(o => / I\d/.test(o.label)).slice(0, 1).map(o => o.id) : req.type === 'atkPieces' ? { pieces: req.options.map(o => o.id).slice(0, 3), leaders: req.options.filter(o => o.canLead).map(o => o.id).slice(0, nAtt === 1 ? 1 : 2) } : null);
      for (let i = 0; i < nAtt; i++) x.mk('A', 'C', 3, wide.a, wide.key);
      x.mk('F', 'I', 2, wide.b, wide.key); const rsv = x.mk('F', 'I', 3, wide.b, null); x.mk('F', 'C', 2, wide.b, null);
      const r = await x.g.assault(wide.key, wide.a); const t = x.g.s.log.map(q => q.t).join('\n'); return { r, rsv, t }; };
    { const o1 = await retr(1), o2 = await retr(2), o3 = await retr(3);
      const lost = o => (3 - (o.rsv.dead ? 0 : o.rsv.s));
      T('A13', 'ancha, 1 atacante superviviente: la infantería en reserva pierde 1', o1.r && o1.r.won && lost(o1) === 1, { won: o1.r, lost: lost(o1), t: o1.t.slice(-300) });
      T('A14', 'ancha, 2 atacantes supervivientes: pierde 2', o2.r && o2.r.won && lost(o2) === 2, { lost: lost(o2), t: o2.t.slice(-300) });
      T('A15', 'ancha, 3 atacantes supervivientes: pierde 2 (no más)', o3.r && o3.r.won && lost(o3) === 2, { lost: lost(o3), t: o3.t.slice(-300) }); }
    // Máximo de líderes atacantes y de piezas de contraataque en aproximación ancha: 2 (aunque se nombren 3)
    { const x = mkGame(req => req.type === 'defLeaders' ? [] : req.type === 'atkPieces' ? { pieces: req.options.map(o => o.id).slice(0, 3), leaders: req.options.map(o => o.id).slice(0, 3) } : req.type === 'counter' ? req.options.map(o => o.id) : null);
      for (let i = 0; i < 3; i++) x.mk('A', 'C', 3, wide.a, wide.key); for (let i = 0; i < 4; i++) x.mk('F', 'I', 3, wide.b, wide.key);
      await x.g.assault(wide.key, wide.a); const t = x.g.s.log.map(q => q.t).join('\n');
      const la = (t.match(/Líderes atacantes: ([^\n]*?)\. Líderes defensores/) || [])[1], co = (t.match(/Contraataque: ([^\n]*?)\./) || [])[1];
      T('A16', 'ancha: máximo 2 líderes atacantes aunque se nombren 3', la && la.split(',').length === 2, { la });
      T('A17', 'ancha: máximo 2 piezas de contraataque aunque se nombren 3', co && co.split(',').length === 2, { co }); }
    // Marcha por carretera a un locale con exactamente 1 hueco libre: permitida (freeCount < 1 es lo que impide, no ≤ 1)
    { let ok = null; for (const c of D.crossings.filter(c => c.main)) { const a = c.a, b = c.b; if (used0.has(a) || used0.has(b) || L[b].cap < 2 || L[a].cap < 1) continue;
        const x = mkGame(() => null, 2, 'A'); const p = x.mk('A', 'I', 2, a, null); for (let i = 0; i < L[b].cap - 1; i++) x.mk('A', 'I', 1, b, null);
        const paths = x.g.roadPaths(p.id); const ent = paths.filter(r => r.dest === b); if (ent.length) { ok = { c: c.id, a, b, cap: L[b].cap }; break; } }
      T('A18', 'marcha por carretera: entra en un locale con exactamente 1 hueco', ok != null, { ok }); }
    // Capacidad exacta: un grupo de k piezas puede marchar a un locale con exactamente k huecos (>=, no >)
    { const x = mkGame(() => null); const g = x.g; const ap = narrow; const M = ap.b, cap = L[M].cap;
      const fs = []; for (let i = 0; i < 2; i++) fs.push(x.mk('A', 'I', 2, ap.a, ap.key));
      // el enemigo debe ocupar algo para poder usar la aproximación; aquí marcha a reserva del locale vecino libre de enemigos
      const fillers = cap - 2; for (let i = 0; i < fillers; i++) x.mk('A', 'C', 1, M, null);
      const d = g.offRoadDests(fs.map(p => p.id)); T('A7', `capacidad exacta: 2 piezas a un locale con 2 huecos (cap ${cap}) permitido`, d.some(o => o.loc === M && o.pos == null), { cap, fillers, d });
      x.mk('A', 'C', 1, M, null); const d2 = g.offRoadDests(fs.map(p => p.id)); T('A8', 'un hueco menos: ya no cabe el grupo de 2', !d2.some(o => o.loc === M && o.pos == null), { d2 }); }
    // Agrupación de piezas de una acción: deben estar en el mismo locale y posición
    { const x = mkGame(() => null); const p1 = x.mk('A', 'I', 2, narrow.a, null), p2 = x.mk('A', 'I', 2, narrow.b, null);
      const e = x.g.startFrom([p1.id, p2.id]); T('A9', 'piezas en distinto locale no pueden actuar juntas', typeof e === 'string', { e });
      const p3 = x.mk('A', 'I', 2, narrow.a, narrow.key); const e2 = x.g.startFrom([p1.id, p3.id]); T('A10', 'mismo locale pero distinta posición no pueden actuar juntas', typeof e2 === 'string', { e2 }); }
  }
  const bad = res.filter(r => !r.pass); console.log(JSON.stringify(res.filter(r => !r.pass), null, 1)); console.log(res.length - bad.length + '/' + res.length); process.exit(bad.length ? 1 : 0);
})();
