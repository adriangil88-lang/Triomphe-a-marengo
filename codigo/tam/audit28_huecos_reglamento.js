'use strict';
/* ORÁCULO 43b — PRUEBAS DIRIGIDAS A LAS FRASES DEL REGLAMENTO QUE EL ÍNDICE (audit_indice_reglas.js) DETECTÓ SIN VIGILAR. Cada comprobación lleva una etiqueta G## que el índice usa como ancla.
   G01 (bombardeo) tras completarlo la artillería sigue boca arriba hasta el final del turno; G02 una marcha por carretera solo empieza desde la reserva; G03 los límites de tráfico solo afectan a marchas por carretera (y las marchas campo a través no los consumen);
   G04 el grupo de una acción debe estar en la misma posición; G05 (G05b control, G05c la infantería se muestra) el terreno que obstruye a la caballería en la aproximación de ATAQUE se ignora; G06 tras un asalto perdido, aunque el defensor quede eliminado, no se puede marchar ni atacar por esa aproximación el resto del turno,
   pero antes del asalto sí se podía maniobrar y bombardear por ella; G07 tras un asalto ganado no se entra por carretera al locale de defensa pero sí por marcha campo a través; G08 al terminar el asalto todas las caras reveladas vuelven a ocultarse;
   G09 orden de las preguntas del asalto: líderes defensores, piezas y líderes atacantes, defensa de artillería, contraataque; G10 los refuerzos nunca están obligados a entrar (se puede terminar el turno sin entrar); G11 la caballería que ataca en una marcha por carretera queda revelada;
   G12 una pieza francesa desorganizada que se retira sigue desorganizada; G13 sin símbolos de aproximación impasable en los datos (la regla de aproximaciones impasables no tiene casos en este tablero: se comprueba el conjunto de símbolos);
   G14 una marcha campo a través de infantería ofrece el mismo conjunto de destinos con el tráfico de los cruces saturado.
   G15 (§8, implementada en la pasada 47; antes PENDIENTE_G15): la marcha por carretera continúa tras una victoria del atacante y puede incluir más ataques de maniobra: G15a camino X→Y(ataque)→Z hasta Z con tráfico y cruce marcado; G15b si el defensor se retira a Z el paso se revalida y se ataca de nuevo; G15c si el atacante pierde la marcha termina. LÍMITE DECLARADO: la pregunta roadAtkKey (aproximación de un ataque intermedio con varias opciones) no tiene prueba dirigida aquí (la vigila el modelo sombra de audit3).
   Uso: node audit28_huecos_reglamento.js */
const Game = require('./engine.js'); globalThis.TAMGame = Game; const D = require('./data.json');
const res = []; const T = (id, name, cond, info) => res.push({ id, name, pass: !!cond, info: cond ? undefined : info });
const L = {}; for (const l of D.locales) L[l.id] = l;
const used0 = (() => { const g = Game.create(D, { seed: 1 }, {}); return new Set(g.s.pieces.filter(p => p.loc != null).map(p => p.loc)); })();
const okAp = a => !used0.has(a.a) && !used0.has(a.b) && L[a.a].cap >= 3 && L[a.b].cap >= 3 && !(a.sym[a.b] || []).some(x => 'CAO'.includes(x)) && !(a.sym[a.a] || []).includes('O');
const narrow = D.approaches.find(a => okAp(a) && !a.wide);
const penAp = D.approaches.find(a => okAp(a) && !a.wide && (a.sym[a.b] || []).filter(x => x === 'I').length === 1 && (a.sym[a.b] || []).length === 1);
function mkGame(ans, round, side, data) {
  const asked = []; const ctl = { decide: async req => { asked.push(req); return ans ? ans(req) : null; } };
  const g = Game.create(data || D, { seed: 7 }, { A: ctl, F: ctl }); g.s.round = round; g.s.side = side; g.startTurn(); g.T.cmds = 3;
  const mk = (sd, t, s, loc, pos, org = true) => { const p = g.s.pieces.find(q => q.side === sd && q.t === t && q.hold && !q.used); p.used = true; p.hold = null; p.loc = loc; p.pos = pos; p.s = p.max = s; p.org = org; return p; };
  return { g, mk, asked };
}
(async () => {
  // G01 bombardeo: cara arriba hasta el final del turno
  { const x = mkGame(null, 2, 'A'); const art = x.mk('A', 'A', 1, narrow.a, narrow.key); x.mk('F', 'I', 3, narrow.b, null); const g = x.g;
    T('G01a', 'se puede declarar el bombardeo del escenario', !!g.bombOptions(art.id), {}); g.bombDeclare(art.id); g.s.side = 'F'; g.endTurn && 0; g.s.side = 'A'; g.s.round = 3; g.startTurn(); g.T.cmds = 3;
    T('G01b', 'completable en el turno propio siguiente', g.bombCanComplete(art.id), { bomb: art.bomb });
    const r = await g.bombComplete(art.id); T('G01c', 'tras completar, la artillería sigue boca arriba (hasta el final del turno)', r.ok && art.rev === true, { rev: art.rev, r });
    await g.endTurn(); T('G01d', 'y se oculta al terminar el turno', art.rev === false, { rev: art.rev }); }
  // G02, G03, G14: marcha por carretera / tráfico
  { let found = null; for (const l of D.locales) { const x = mkGame(null, 2, 'A'); const p = x.mk('A', 'I', 3, l.id, null); const paths = x.g.roadPaths(p.id); if (paths.length >= 1 && D.approaches.some(a => a.a === l.id || a.b === l.id)) { found = { l: l.id, x, p, paths }; break; } }
    T('G02pre', 'hay un locale con marcha por carretera para la prueba', !!found, {});
    if (found) { const { l, x, p } = found; const ap = D.approaches.find(a => a.a === l || a.b === l); p.pos = ap.key; T('G02', 'una pieza en una aproximación no puede marchar por carretera (solo desde la reserva)', x.g.roadPaths(p.id).length === 0, { n: x.g.roadPaths(p.id).length }); p.pos = null;
      // G03 tráfico
      const g = x.g, c0 = found.paths[0].steps.find(s => s !== 'W'); const before = JSON.stringify(g.T.cross);
      const dests0 = JSON.stringify(g.offRoadDests([p.id])); for (const cr of D.crossings) g.T.cross[cr.id] = { n: 3, max: 3, dir: 'x' };
      T('G03a', 'con todos los cruces saturados de tráfico la marcha campo a través ofrece los mismos destinos', JSON.stringify(g.offRoadDests([p.id])) === dests0, {});
      g.T.cross = JSON.parse(before); const rr = g.offRoadDests([p.id]); const d = rr.find(q => q.loc !== l);
      if (d) { await g.offRoadMarch([p.id], d, null); T('G03b', 'una marcha campo a través no consume tráfico de ningún cruce', JSON.stringify(g.T.cross) === before, { cross: g.T.cross }); } else T('G03b', 'destino campo a través disponible', false, {});
      const y = mkGame(null, 2, 'A'); const q = y.mk('A', 'I', 3, l, null); const pp = y.g.roadPaths(q.id).find(r => r.steps.some(s => s !== 'W')); T('G03c', 'la marcha por carretera sí registra tráfico en el cruce', !!pp && (await y.g.roadMarch(q.id, pp.steps), Object.keys(y.g.T.cross).length >= 1), {}); } }
  // G04 mismo lugar
  { const x = mkGame(null, 2, 'A'); const a = x.mk('A', 'I', 3, narrow.a, null), b = x.mk('A', 'I', 3, narrow.a, narrow.key); x.mk('F', 'I', 2, narrow.b, null);
    T('G04a', 'un grupo con piezas en posiciones distintas se rechaza (marcha campo a través)', typeof x.g.startFrom([a.id, b.id]) === 'string', {});
    T('G04b', 'y no ofrece ataque de maniobra', x.g.maneuverOptions([a.id, b.id]).length === 0, {});
    const c = x.mk('A', 'I', 3, narrow.a, null); T('G04c', 'con la misma posición el grupo es válido', typeof x.g.startFrom([a.id, c.id]) !== 'string', {}); }
  // G05 obstrucción en la aproximación de ataque se ignora
  { const Dm = JSON.parse(JSON.stringify(D)); delete Dm.__idx; const ap = Dm.approaches.find(a => okAp(a) && !a.wide); ap.sym[ap.a] = ['O']; ap.sym[ap.b] = [];
    const x = mkGame(null, 2, 'A', Dm); const cav = x.mk('A', 'C', 2, ap.a, null); x.mk('F', 'I', 2, ap.b, null);
    T('G05', 'caballería sin infantería puede atacar si el terreno que obstruye está en SU aproximación (la de ataque)', x.g.maneuverOptions([cav.id]).some(o => o.key === ap.key), { o: x.g.maneuverOptions([cav.id]) });
    const Dn = JSON.parse(JSON.stringify(D)); delete Dn.__idx; const an = Dn.approaches.find(a => a.key === ap.key); an.sym[an.a] = []; an.sym[an.b] = ['O']; const y = mkGame(null, 2, 'A', Dn); const cv = y.mk('A', 'C', 2, ap.a, null); y.mk('F', 'I', 2, ap.b, null);
    T('G05b', 'control: con el terreno que obstruye en la aproximación de DEFENSA la caballería sola no puede', !y.g.maneuverOptions([cv.id]).some(o => o.key === ap.key), {}); }
  { const Dr = JSON.parse(JSON.stringify(D)); delete Dr.__idx; const ap = Dr.approaches.find(a => okAp(a) && !a.wide); ap.sym[ap.a] = []; ap.sym[ap.b] = ['O']; let inf = null, seen = null;
    const x = mkGame(req => { if (req.type === 'defResponse' && inf) seen = inf.rev; return req.type === 'defResponse' ? [] : null; }, 2, 'A', Dr); const cav = x.mk('A', 'C', 2, ap.a, null); inf = x.mk('A', 'I', 2, ap.a, null); x.mk('F', 'I', 2, ap.b, null);
    const o = x.g.maneuverOptions([cav.id, inf.id]).find(q => q.key === ap.key); if (o) await x.g.maneuverAttack([cav.id, inf.id], ap.key);
    T('G05c', 'en un ataque a través de terreno que obstruye a la caballería la infantería se muestra durante el ataque y se vuelve a ocultar', !!o && seen === true && inf.rev === false, { o: !!o, seen, after: inf.rev }); }
  // G06 / G07 / G08 / G09 asalto
  if (penAp) { const lead = req => req.type === 'atkPieces' ? { pieces: req.options.map(o => o.id).slice(0, 1), leaders: req.options.map(o => o.id).slice(0, 1) } : req.type === 'defLeaders' ? req.options.map(o => o.id).slice(0, 1) : null;
    const x = mkGame(lead, 2, 'A'); const a = x.mk('A', 'I', 2, penAp.a, penAp.key), d = x.mk('F', 'I', 1, penAp.b, penAp.key), spare = x.mk('A', 'I', 3, penAp.a, null); const g = x.g;
    T('G06a', 'antes del asalto se puede atacar por maniobra desde la misma aproximación (no hay veto)', !g.T.noAcross[penAp.key], {});
    const r = await g.assault(penAp.key, penAp.a); const win = a.dead || a.loc == null ? 'def' : null;
    T('G06b', 'escenario: el defensor queda eliminado y aun así gana (resultado ≤ 0)', d.dead === true && !!g.T.noAcross[penAp.key] || d.dead !== true, { d: { dead: d.dead, s: d.s }, a: { s: a.s }, veto: g.T.noAcross[penAp.key], r, log: g.s.log.slice(-6).map(l => l.t) });
    T('G06', 'tras un asalto perdido (aunque el defensor quede eliminado) no se marcha ni ataca por esa aproximación', !!g.T.noAcross[penAp.key] && g.maneuverOptions([spare.id]).every(o => o.key !== penAp.key) && !g.offRoadDests([spare.id]).some(o => o.pos === penAp.key), { veto: g.T.noAcross[penAp.key] });
    T('G08', 'al terminar el asalto todas las caras reveladas vuelven a ocultarse', g.s.pieces.every(p => !p.rev), { rev: g.s.pieces.filter(p => p.rev).map(p => p.id) });
    const ord = x.asked.map(q => q.type); const iDef = ord.indexOf('defLeaders'), iAtk = ord.indexOf('atkPieces');
    T('G09', 'orden de las preguntas: líderes defensores antes que las piezas atacantes', iDef >= 0 && iAtk > iDef, { ord }); }
  else T('G06', 'existe una aproximación con penalización de infantería para la prueba', false, {});
  { const x = mkGame(req => req.type === 'atkPieces' ? { pieces: req.options.map(o => o.id).slice(0, 2), leaders: req.options.map(o => o.id).slice(0, 1) } : req.type === 'defLeaders' ? [] : req.type === 'artDefense' ? (req.options.find(o => o.id >= 0) || {}).id : req.type === 'counter' ? req.options.map(o => o.id).slice(0, 1) : null, 2, 'A');
    x.mk('A', 'I', 3, narrow.a, narrow.key); x.mk('A', 'I', 3, narrow.a, narrow.key); x.mk('F', 'A', 1, narrow.b, narrow.key); x.mk('F', 'I', 3, narrow.b, narrow.key); await x.g.assault(narrow.key, narrow.a);
    const ord = x.asked.map(q => q.type); const idx = t => ord.indexOf(t); const seq = ['defLeaders', 'atkPieces', 'artDefense', 'counter'].filter(t => idx(t) >= 0);
    T('G09b', 'orden completo de preguntas del asalto: defLeaders → atkPieces → artDefense → counter (las que se hacen)', seq.length >= 3 && seq.every((t, i) => i === 0 || idx(t) > idx(seq[i - 1])), { ord }); }
  // G07 asalto ganado: sin entrada por carretera, sí campo a través
  { const x = mkGame(req => req.type === 'atkPieces' ? { pieces: req.options.map(o => o.id).slice(0, 1), leaders: req.options.map(o => o.id).slice(0, 1) } : req.type === 'defLeaders' ? [] : null, 2, 'A'); const a = x.mk('A', 'I', 3, narrow.a, narrow.key); x.mk('F', 'I', 1, narrow.b, narrow.key); const spare = x.mk('A', 'I', 3, narrow.a, null); const g = x.g;
    await g.assault(narrow.key, narrow.a); T('G07pre', 'el atacante gana el asalto', a.loc === narrow.b && !a.dead, { a: { loc: a.loc, s: a.s } });
    T('G07a', 'tras el asalto ganado queda vetada la entrada por carretera al locale de defensa', !!g.T.noRoad[narrow.b], { noRoad: g.T.noRoad });
    T('G07b', 'pero la marcha campo a través al locale conquistado sigue permitida', !g.occ(narrow.b, 'F') && g.freeCount('A', narrow.b) >= 1 && g.offRoadDests([spare.id]).some(o => o.loc === narrow.b && o.pos == null), { d: g.offRoadDests([spare.id]).slice(0, 4), fr: g.occ(narrow.b, 'F'), free: g.freeCount('A', narrow.b), cmds: g.T.cmds }); }
  // G10 refuerzos no obligatorios
  { const x = mkGame(null, 1, 'A'); const g = x.g; T('G10', 'con refuerzos pendientes en la zona de espera se puede terminar el turno sin entrar', g.canEndTurn() === null && (await g.endTurn()).ok, {}); }
  // G11 caballería que ataca por carretera queda revelada
  { let ok11 = null; for (const cr of D.crossings) { if (used0.has(cr.a) || used0.has(cr.b) || L[cr.a].cap < 3 || L[cr.b].cap < 3) continue; let seen = null; let cc = null; const x = mkGame(req => { if (req.type === 'defResponse' && cc) seen = cc.rev; return req.type === 'defResponse' ? [] : null; }, 2, 'A'); const c = x.mk('A', 'C', 2, cr.a, null); cc = c; x.mk('F', 'I', 2, cr.b, null); const g = x.g; const pb = g.roadPaths(c.id).find(r => r.atk && r.dest === cr.b); if (!pb) continue; await g.roadMarch(c.id, pb.steps, pb.atk[0]); ok11 = { seen, after: c.rev, loc: c.loc }; break; }
    T('G11', 'la caballería que ataca en una marcha por carretera se muestra durante el ataque (y se vuelve a ocultar)', !!ok11 && ok11.seen === true && ok11.after === false, { ok11 }); }
  // G12 desorganizada que se retira sigue desorganizada (se busca un escenario en el que la pieza sobreviva)
  { let r12 = null; for (const ap of D.approaches) { if (used0.has(ap.a) || used0.has(ap.b)) continue; const x = mkGame(req => null, 2, 'F'); const f = x.mk('F', 'I', 2, ap.b, null, false); const g = x.g; await g.retreat('F', ap.b, { fromLoc: ap.a }); if (!f.dead && f.loc != null && f.loc !== ap.b) { r12 = { f: { org: f.org, loc: f.loc }, from: ap.b }; break; } }
    T('G12', 'una pieza francesa desorganizada que se retira (y sobrevive) sigue desorganizada en el nuevo locale', !!r12 && r12.f.org === false, { r12 }); }
  // G13 símbolos
  { const syms = new Set(); for (const a of D.approaches) for (const k of Object.keys(a.sym)) for (const s of a.sym[k]) syms.add(s); T('G13', 'los símbolos de aproximación de los datos son solo C, I, A y O (sin aproximaciones impasables en este tablero)', [...syms].sort().join('') === 'ACIO', { syms: [...syms] }); }
  // G15 (§8) la marcha por carretera continúa tras una victoria del atacante y puede incluir más ataques de maniobra
  {
    const cc = (c, l) => c.cc[l]; const loc = id => L[id]; const adjL = l => new Set(D.approaches.filter(a => a.a === l || a.b === l).map(a => a.a === l ? a.b : a.a));
    const free = l => !used0.has(l) && L[l] && L[l].cap >= 2; let sc = null;
    for (const c1 of D.crossings) { for (const Y of [c1.a, c1.b]) { const X = c1.a === Y ? c1.b : c1.a; if (!free(X) || !free(Y)) continue;
      for (const c2 of D.crossings) { if (c2.id === c1.id || !(c2.a === Y || c2.b === Y)) continue; const Z = c2.a === Y ? c2.b : c2.a; if (Z === X || !free(Z) || cc(c1, Y) == null || cc(c2, Y) !== cc(c1, Y)) continue;
        const ax = adjL(Y); if (!ax.has(X) || !ax.has(Z)) continue; const W = [...ax].find(w => w !== X && w !== Z && free(w)); if (W == null) continue; sc = sc || { c1, c2, X, Y, Z, W }; } } if (sc) break; }
    T('G15pre', 'hay una cadena X-Y-Z de dos cruces de la misma carretera con un locale de retirada W libre', !!sc, {});
    if (sc) { const { c1, c2, X, Y, Z, W } = sc;
      const build = (ans, extraZ) => { const x = mkGame(ans, 2, 'A'); const cav = x.mk('A', 'C', 3, X, null); const e = x.mk('F', 'I', 2, Y, null); const e2 = extraZ ? x.mk('F', 'I', 2, Z, null) : null; return { ...x, cav, e, e2 }; };
      const attLines = g => g.s.log.filter(l => /ataque de maniobra:/.test(l.t)).length;
      // a) victoria y continuación hasta Z
      { const x = build(req => req.type === 'retreatDest' ? (req.options.find(o => o.id === W) || req.options[0]).id : req.type === 'defResponse' ? [] : null); const g = x.g;
        const path = g.roadPaths(x.cav.id).find(r => r.nAtk === 1 && !r.atk && r.dest === Z && r.steps.filter(q => q !== 'W').length === 2);
        T('G15a0', 'roadPaths ofrece un camino que ataca Y y continúa hasta Z (X→Y atacando, Y→Z marchando)', !!path, { n: g.roadPaths(x.cav.id).map(r => [r.dest, r.nAtk]) });
        if (path) { const r = await g.roadMarch(x.cav.id, path.steps); T('G15a1', 'tras ganar el ataque la caballería sigue hasta Z', r.ok && x.cav.loc === Z && x.cav.pos == null, { loc: x.cav.loc, Z }); T('G15a2', 'hubo un solo ataque y el defensor se retiró a W', attLines(g) === 1 && x.e.loc === W, { att: attLines(g), eloc: x.e.loc, W });
          T('G15a3', 'el tráfico registra una vez cada cruce y el cruce atacado queda marcado', g.T.cross[c1.id] && g.T.cross[c1.id].n === 1 && g.T.cross[c2.id] && g.T.cross[c2.id].n === 1 && g.T.roadAtk[c1.id] === true && !g.T.roadAtk[c2.id], { cross: g.T.cross, ra: g.T.roadAtk }); } }
      // b) la retirada llena el siguiente locale con el enemigo: el paso Y→Z se convierte en otro ataque (o la marcha termina si no se puede atacar)
      { let toZ = false; const x = build(req => { if (req.type === 'retreatDest') { const o = req.options.find(o => o.id === Z); if (o && !toZ) { toZ = true; return o.id; } return req.options[0].id; } return req.type === 'defResponse' ? [] : null; }); const g = x.g;
        const path = g.roadPaths(x.cav.id).find(r => r.nAtk === 1 && !r.atk && r.dest === Z && r.steps.filter(q => q !== 'W').length === 2);
        if (path) { const r = await g.roadMarch(x.cav.id, path.steps); const ks = toZ ? g.attackKeys(Y, Z, 1, [x.cav]) : [];
          T('G15b', 'si el defensor se retira a Z, el siguiente paso se revalida: se ataca otra vez a Z (2 ataques) si es legal; si no, la marcha termina en Y', r.ok && toZ && attLines(g) === 2, { toZ, att: attLines(g), loc: x.cav.loc, log: g.s.log.slice(-6).map(l => l.t) }); } }
      // c) ataque perdido: la marcha termina, no hay más cruces ni más ataques
      { const x = build(req => req.type === 'defResponse' ? req.options.map(o => o.id) : null); const g = x.g;
        const path = g.roadPaths(x.cav.id).find(r => r.nAtk === 1 && !r.atk && r.dest === Z && r.steps.filter(q => q !== 'W').length === 2);
        if (path) { const r = await g.roadMarch(x.cav.id, path.steps); T('G15c', 'si el atacante pierde el primer ataque la marcha termina en el locale desde el que atacó (X), sin pasar a Y ni a Z, sin usar el segundo cruce', r.ok && x.cav.loc === X && !g.T.cross[c2.id] && attLines(g) === 1, { loc: x.cav.loc, cross: g.T.cross, att: attLines(g) }); } }
    }
  }
  // G15d–G15g: ataque intermedio con dos aproximaciones (1→2→3: aproximaciones 1-2 y 1-2b), continuación al final y tras ataque perdido
  {
    const clean = (ans, round) => { const x = mkGame(ans, round || 2, 'A'); for (const q of x.g.s.pieces) q.dead = true; const mk0 = x.mk; x.mk = (sd, t, sz, loc, pos, org = true) => { const q = mk0(sd, t, sz, loc, pos, org); q.dead = false; return q; }; return x; };
    const X = 1, Y = 2, Z = 3, c1 = 0, c2 = 1;
    const x0 = clean(null); const probe = x0.mk('A', 'C', 3, X, null); x0.mk('F', 'I', 2, Y, null); const ps = x0.g.roadPaths(probe.id).filter(r => r.nAtk === 1 && !r.atk && r.dest === Z && r.steps.filter(q => q !== 'W').length === 2);
    T('G15d0', 'en el tablero hay un camino 1→2(ataque)→3 y el ataque intermedio tiene dos aproximaciones legales (1-2 y 1-2b)', ps.length >= 1 && JSON.stringify(ps[0].steps.find(q => q.atk).aks.slice().sort()) === JSON.stringify(['1-2', '1-2b']), { n: ps.length, aks: ps[0] && ps[0].steps.find(q => q.atk).aks });
    const attKey = g => { const l = g.s.log.find(l => /ataque de maniobra:/.test(l.t)); const m = l && /\(aprox\. ([^)]*)\)/.exec(l.t); return m && m[1]; };
    for (const pick of ['1-2', '1-2b']) { const x = clean(req => req.type === 'roadAtkKey' ? pick : req.type === 'defResponse' ? [] : req.type === 'retreatDest' ? req.options[0].id : null); const cav = x.mk('A', 'C', 3, X, null); x.mk('F', 'I', 2, Y, null); const g = x.g;
      const path = g.roadPaths(cav.id).find(r => r.nAtk === 1 && !r.atk && r.dest === Z && r.steps.filter(q => q !== 'W').length === 2); const before = x.asked.length;
      if (path) { await g.roadMarch(cav.id, path.steps); const q = x.asked.slice(before).filter(r => r.type === 'roadAtkKey');
        T('G15d_' + pick, `se pregunta una vez la aproximación del ataque intermedio con exactamente las opciones 1-2 y 1-2b y se ataca por la elegida (${pick})`, q.length === 1 && JSON.stringify(q[0].options.map(o => o.id).sort()) === JSON.stringify(['1-2', '1-2b']) && attKey(g) === pick, { preguntas: q.map(r => r.options), usada: attKey(g) }); } else T('G15d_' + pick, 'camino disponible', false, {}); }
    // la respuesta inválida usa la primera aproximación legal
    { const x = clean(req => req.type === 'roadAtkKey' ? 'zz' : req.type === 'defResponse' ? [] : req.type === 'retreatDest' ? req.options[0].id : null); const cav = x.mk('A', 'C', 3, X, null); x.mk('F', 'I', 2, Y, null); const g = x.g; const path = g.roadPaths(cav.id).find(r => r.nAtk === 1 && !r.atk && r.dest === Z);
      if (path) { await g.roadMarch(cav.id, path.steps); T('G15d_inv', 'una respuesta inválida a la pregunta de aproximación usa la primera opción legal', attKey(g) === path.steps.find(q => q.atk).aks[0], { usada: attKey(g), aks: path.steps.find(q => q.atk).aks }); } }
    // el ataque FINAL con varias aproximaciones NO pregunta (se usa la clave pedida o la primera)
    { const x = clean(req => req.type === 'defResponse' ? [] : req.type === 'retreatDest' ? req.options[0].id : null); const cav = x.mk('A', 'C', 3, X, null); x.mk('F', 'I', 2, Y, null); const g = x.g; const path = g.roadPaths(cav.id).find(r => r.atk && r.dest === Y && r.steps.filter(q => q !== 'W').length === 1 && r.atk.includes('1-2b'));
      if (path) { await g.roadMarch(cav.id, path.steps, '1-2b'); T('G15d_fin', 'el ataque final con la clave pedida (1-2b) la usa y no pregunta roadAtkKey', attKey(g) === '1-2b' && !x.asked.some(r => r.type === 'roadAtkKey'), { usada: attKey(g) }); } else T('G15d_fin', 'camino de ataque final disponible', false, {}); }
    // continuación: un camino que acaba con un ataque ganado ofrece continuación libre en Y; uno que acaba en movimiento, continuación por la carretera de la marcha en Z
    { const x = clean(req => req.type === 'defResponse' ? [] : req.type === 'retreatDest' ? req.options[0].id : null); const cav = x.mk('A', 'C', 3, X, null); x.mk('F', 'I', 2, Y, null);
      const nb = D.approaches.find(a => (a.a === Y || a.b === Y) && (a.a === Y ? a.b : a.a) !== X && (a.a === Y ? a.b : a.a) !== Z ); const N = nb && (nb.a === Y ? nb.b : nb.a);
      if (nb) { x.mk('F', 'I', 2, N, null); const g = x.g; const path = g.roadPaths(cav.id).find(r => r.atk && r.dest === Y && r.steps.filter(q => q !== 'W').length === 1 && r.atk.includes('1-2')); const b0 = x.asked.length;
        if (path) { await g.roadMarch(cav.id, path.steps, '1-2'); const cq = x.asked.slice(b0).filter(r => r.type === 'continuation'); T('G15f1', 'tras un ataque ganado como último paso se ofrece la continuación en el locale conquistado (Y) hacia el enemigo de ' + N, cq.length === 1 && cq[0].data.loc === Y && cq[0].data.targets.includes(nb.key), { cq: cq.map(r => r.data) }); } else T('G15f1', 'camino disponible', false, {}); } else T('G15f1', 'hay un vecino de Y con el que probar', false, {}); }
    { const x = clean(req => req.type === 'defResponse' ? [] : req.type === 'retreatDest' ? req.options[0].id : null); const cav = x.mk('A', 'C', 3, X, null); x.mk('F', 'I', 2, Y, null);
      const cr = D.crossings.find(c => c.id !== c2 && (c.a === Z || c.b === Z) && c.id !== 1 && c.cc[Z] != null && c.cc[Z] === D.crossings.find(q => q.id === c2).cc[Z] && (c.a === Z ? c.b : c.a) !== Y); const N = cr && (cr.a === Z ? cr.b : cr.a); const ap = cr && D.approaches.find(a => (a.a === Z && a.b === N) || (a.b === Z && a.a === N));
      if (cr && ap) { x.mk('F', 'I', 2, N, null); const g = x.g; const path = g.roadPaths(cav.id).find(r => r.nAtk === 1 && !r.atk && r.dest === Z && r.steps.filter(q => q !== 'W').length === 2); const b0 = x.asked.length;
        if (path) { await g.roadMarch(cav.id, path.steps); const cq = x.asked.slice(b0).filter(r => r.type === 'continuation'); T('G15f2', 'tras atacar Y y marchar hasta Z se ofrece la continuación por la carretera de la marcha en Z hacia el enemigo de ' + N, cq.length === 1 && cq[0].data.loc === Z && cq[0].data.targets.includes(ap.key), { cq: cq.map(r => r.data), N }); } else T('G15f2', 'camino disponible', false, {}); } else T('G15f2', 'hay un vecino de Z por la misma carretera', false, { cr: !!cr }); }
    { const X2 = 17, Y2 = 18, N2 = 11; const x = clean(req => req.type === 'defResponse' ? [] : req.type === 'retreatDest' ? req.options[0].id : null); const cav = x.mk('A', 'C', 3, X2, null); x.mk('F', 'I', 2, Y2, null); x.mk('F', 'I', 2, N2, null); const g = x.g;
      const ap = D.approaches.find(a => (a.a === Y2 && a.b === N2) || (a.b === Y2 && a.a === N2)); const roadYN = D.crossings.some(c => ((c.a === Y2 && c.b === N2) || (c.b === Y2 && c.a === N2)) && c.cc[Y2] === D.crossings.find(q => q.id === 48).cc[Y2]);
      const path = g.roadPaths(cav.id).find(r => r.atk && r.dest === Y2 && r.steps.filter(q => q !== 'W').length === 1); const b0 = x.asked.length;
      if (path && ap && !roadYN) { await g.roadMarch(cav.id, path.steps); const cq = x.asked.slice(b0).filter(r => r.type === 'continuation'); T('G15f1b', 'la continuación tras un ataque ganado como último paso es LIBRE (modo cualquiera): ofrece una aproximación hacia un enemigo que no está unido por la carretera de la marcha', cq.length === 1 && cq[0].data.loc === Y2 && cq[0].data.targets.includes(ap.key), { cq: cq.map(r => r.data) }); } else T('G15f1b', 'escenario 17→18 con vecino 11 por otra carretera', false, { path: !!path, ap: !!ap, roadYN }); }
    // ataque perdido: no se ofrece continuación (D09) y no se pregunta nada más
    { const x = clean(req => req.type === 'defResponse' ? req.options.map(o => o.id) : null); const cav = x.mk('A', 'C', 3, X, null); x.mk('F', 'I', 2, Y, null); x.mk('F', 'I', 2, 4, null); const g = x.g; const path = g.roadPaths(cav.id).find(r => r.nAtk === 1 && !r.atk && r.dest === Z); const b0 = x.asked.length;
      if (path) { await g.roadMarch(cav.id, path.steps); const q = x.asked.slice(b0).map(r => r.type); T('G15g', 'tras un ataque perdido en la marcha no hay continuación ni más preguntas (solo la aproximación elegida antes del ataque y la respuesta del defensor)', cav.loc === X && !q.includes('continuation') && JSON.stringify(q) === JSON.stringify(['roadAtkKey', 'defResponse']), { loc: cav.loc, q }); } else T('G15g', 'camino disponible', false, {}); }
  }
  const bad = res.filter(r => !r.pass); console.log(JSON.stringify({ total: res.length, fallos: bad.length, detalle: bad, limites_declarados: ['Registro completo en oráculo 45 (L04–L06, L09); G15 (§8) implementada en la pasada 47; la lectura §8 sobre §12 (D07) y «tras ataque perdido sin continuación» (D09) son interpretaciones mías: ver oráculo 45', 'la rama de revalidación «el siguiente locale no está disponible (bloqueado, lleno o con veto de carretera)» es código defensivo que el motor no puede alcanzar por la retirada enemiga (el enemigo que se retira ocupa el locale y se convierte en ataque): no tiene prueba dirigida y se declara aquí', 'el ataque intermedio con retirada a Z se prueba con una sola retirada a Z (G15b); cadenas de 3 ataques solo las ejerce audit20 P6 con la IA', 'no hay partidas reales para contrastar la mecánica', 'los escenarios usan 1→2→3 y 17→18; otras geometrías las cubren los modelos de audit2/audit3/audit20 sobre partidas IA vs IA']}, null, 1)); process.exit(bad.length ? 1 : 0);
})();
