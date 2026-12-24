'use strict';
// Escenarios dirigidos 3 (pasada 7, guiados por el oráculo de cobertura): líderes de asalto — ramas que ningún oráculo ejercitaba.
// Reglamento: «Two leading pieces must be the same type» (atacante y defensor), el atacante no puede nombrar cero líderes ni líderes de fuerza 1,
// los defensores pueden nombrar cero; la artillería no lidera.
const Game = require('./engine.js'); globalThis.TAMGame = Game; const D = require('./data.json');
const res = []; const T = (id, name, cond, info) => res.push({ id, name, pass: !!cond, info: cond ? undefined : info });
const L = {}; for (const l of D.locales) L[l.id] = l;
const used0 = (() => { const g = Game.create(D, { seed: 1 }, {}); return new Set(g.s.pieces.filter(p => p.loc != null).map(p => p.loc)); })();
const cand = D.approaches.filter(a => !used0.has(a.a) && !used0.has(a.b) && L[a.a].cap >= 3 && L[a.b].cap >= 3 && !Object.values(a.sym || {}).flat().some(x => x === 'O'));
const wide = cand.find(a => a.wide), narrow = cand.find(a => !a.wide);
async function run(ap, ans, setup) {
  const asked = []; const ctl = { decide: async req => { asked.push(req.type); return ans(req); } };
  const g = Game.create(D, { seed: 7 }, { A: ctl, F: ctl }); g.s.round = 2; g.s.side = 'A'; g.startTurn(); g.T.cmds = 3;
  const mk = (side, t, s, loc, pos) => { const p = g.s.pieces.find(q => q.side === side && q.t === t && q.hold && !q.used); p.used = true; p.hold = null; p.loc = loc; p.pos = pos; p.s = p.max = s; p.org = true; return p; };
  const P = setup(g, mk, ap); const r = await g.assault(ap.key, ap.a);
  return { g, r, P, asked, log: g.s.log.map(x => x.t).join('\n') };
}
(async () => {
  if (!wide || !narrow) { T('S0', 'hay aproximaciones libres ancha y estrecha', false, { wide: !!wide, narrow: !!narrow }); }
  else {
    // S1: el defensor nombra infantería+caballería (distinto tipo) → solo una líder defensora
    { const x = await run(wide, req => req.type === 'defLeaders' ? req.options.map(o => o.id).slice(0, 2) : req.type === 'atkPieces' ? { pieces: req.options.map(o => o.id).slice(0, 2), leaders: req.options.filter(o => o.canLead).map(o => o.id).slice(0, 1) } : null,
        (g, mk, ap) => { const a1 = mk('A', 'I', 3, ap.a, ap.key), a2 = mk('A', 'I', 2, ap.a, ap.key); const d1 = mk('F', 'I', 2, ap.b, ap.key), d2 = mk('F', 'C', 2, ap.b, ap.key); return { a1, a2, d1, d2 }; });
      const m = x.log.match(/Líderes defensores: ([^\n]*?)\.(?:\n|$)/); const n = m ? m[1].split(',').length : -1;
      T('S1', 'defensor nombra 2 líderes de distinto tipo → solo 1 (§ «mismo tipo»)', n === 1, { linea: m && m[1], asked: x.asked }); }
    // S2: atacante en aproximación ancha nombra dos líderes de distinto tipo → solo 1
    { const x = await run(wide, req => req.type === 'defLeaders' ? [] : req.type === 'atkPieces' ? { pieces: req.options.map(o => o.id).slice(0, 3), leaders: [req.options.find(o => / I\d/.test(o.label)).id, req.options.find(o => / C\d/.test(o.label)).id] } : null,
        (g, mk, ap) => { mk('A', 'I', 3, ap.a, ap.key); mk('A', 'C', 3, ap.a, ap.key); mk('A', 'I', 2, ap.a, ap.key); mk('F', 'I', 2, ap.b, ap.key); });
      const m = x.log.match(/Líderes atacantes: ([^\n]*?)\. Líderes defensores/); const n = m ? m[1].split(',').length : -1;
      T('S2', 'atacante con 2 líderes de distinto tipo → solo 1', n === 1, { linea: m && m[1] }); }
    // S3: atacante sin líderes → el motor exige uno (no puede cero): elige el más fuerte elegible; las de fuerza 1 no lideran
    { const x = await run(narrow, req => req.type === 'defLeaders' ? [] : req.type === 'atkPieces' ? { pieces: req.options.map(o => o.id).slice(0, 3), leaders: [] } : null,
        (g, mk, ap) => { const lo = mk('A', 'I', 1, ap.a, ap.key), hi = mk('A', 'I', 3, ap.a, ap.key); mk('F', 'I', 2, ap.b, ap.key); return { lo, hi }; });
      T('S3', 'atacante sin líderes: no puede ser cero, se usa el elegible más fuerte, nunca uno de fuerza 1', x.r && x.r.ok !== false && /Líderes atacantes: Aus I3#/.test(x.log), { r: x.r, log: x.log.slice(0, 300) }); }
    // S4: líder atacante de fuerza 1 propuesto explícitamente → no se acepta
    { const x = await run(narrow, req => req.type === 'defLeaders' ? [] : req.type === 'atkPieces' ? { pieces: req.options.map(o => o.id).slice(0, 3), leaders: req.options.map(o => o.id).slice(0, 1) } : null,
        (g, mk, ap) => { mk('A', 'I', 1, ap.a, ap.key); mk('A', 'I', 2, ap.a, ap.key); mk('F', 'I', 2, ap.b, ap.key); });
      T('S4', 'líder de fuerza 1 propuesto → rechazado, lidera la de fuerza ≥2', x.r && x.r.ok !== false && !/Líderes atacantes: Aus I1#/.test(x.log), { log: x.log.slice(0, 300) }); }
    // S5: la artillería no lidera: solo artillería disponible → «Ninguna pieza puede liderar»
    { const x = await run(narrow, req => req.type === 'defLeaders' ? [] : null, (g, mk, ap) => { mk('A', 'A', 3, ap.a, ap.key); mk('F', 'I', 2, ap.b, ap.key); });
      T('S5', 'solo artillería: el asalto no es posible (no hay líder elegible)', x.r && x.r.ok === false, { r: x.r }); }
    // S6: defensor sin líderes permitido (cero) y la artillería no puede liderar la defensa
    { const x = await run(narrow, req => req.type === 'defLeaders' ? (req.options.every(o => !/A\d/.test(o.label)) ? [] : req.options.map(o => o.id)) : req.type === 'atkPieces' ? { pieces: req.options.map(o => o.id).slice(0, 2), leaders: req.options.filter(o => o.canLead).map(o => o.id).slice(0, 1) } : null,
        (g, mk, ap) => { mk('A', 'I', 3, ap.a, ap.key); mk('F', 'A', 2, ap.b, ap.key); mk('F', 'I', 2, ap.b, ap.key); });
      const optsLabels = x.g.s.log.length; T('S6', 'el defensor puede nombrar cero líderes', /Líderes defensores: ninguno/.test(x.log), { log: x.log.slice(0, 300) }); }
    // S7: contraataque con dos piezas de distinto tipo → solo una (§ «mismo tipo»)
    { const x = await run(wide, req => req.type === 'defLeaders' ? [] : req.type === 'atkPieces' ? { pieces: req.options.map(o => o.id).slice(0, 1), leaders: req.options.filter(o => o.canLead).map(o => o.id).slice(0, 1) } : req.type === 'counter' ? req.options.map(o => o.id) : null,
        (g, mk, ap) => { mk('A', 'I', 3, ap.a, ap.key); mk('F', 'I', 2, ap.b, ap.key); mk('F', 'C', 2, ap.b, ap.key); });
      const m = x.log.match(/Contraataque: ([^\n]*?)\.(?:\n|$)/); T('S7', 'contraataque con 2 piezas de distinto tipo → solo 1', m && m[1].split(',').length === 1, { linea: m && m[1], asked: x.asked }); }
    // S8: cancelar una declaración de bombardeo no tiene coste ni penalización (§10): la pieza queda libre y no cuenta como «declaró bombardeo en el turno previo» para la defensa de artillería
    { const x = await run(narrow, () => null, (g, mk, ap) => { g.s.round = 2; const art = mk('A', 'A', 3, ap.a, ap.key); mk('F', 'I', 2, ap.b, null); return { art }; });
      const g = x.g, art = x.P.art; const pre = art.bombTurn; const d = g.bombDeclare(art.id); const c = g.bombCancel(art.id);
      T('S8', 'bombardeo declarado y cancelado: sin penalización (bomb nulo, bombTurn restaurado, sin coste)', (d.ok && c.ok && art.bomb == null && art.bombTurn === pre && g.T.cmds === 3), { d, c, bomb: art.bomb, bt: art.bombTurn, pre }); }
  }
  const bad = res.filter(r => !r.pass); console.log(JSON.stringify(res, null, 1)); console.log(res.length - bad.length + '/' + res.length); process.exit(bad.length ? 1 : 0);
})();
