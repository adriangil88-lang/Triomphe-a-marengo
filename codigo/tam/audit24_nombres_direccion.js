'use strict';
/* ORÁCULO 24 — NOMBRES VISIBLES Y DIRECCIÓN DE APROXIMACIÓN (exhaustivo, sin muestreo).
   N1 name(p): con hideFor nulo se ve «Aus/Fra tipo+fuerza#id»; con hideFor '*' toda pieza no revelada sale «(oculta)#id»; con hideFor = bando, solo las de ese bando no rereveladas; una pieza revelada siempre se ve.
      Se prueban las 4 opciones de hideFor × 2 bandos × revelada o no × todos los tipos y fuerzas 1–3 del conjunto de piezas real; y que el texto oculto no contiene tipo ni fuerza.
   N2 dirOf(key, from, to): para TODAS las aproximaciones y ambos sentidos: sin flecha → 0; con flecha igual al destino → 1 (este); si no → −1; y la flecha, si existe, es uno de los dos locales.
   N3 el modelo de «este» de dirOf concuerda con el flag east de los locales (la flecha apunta hacia el locale este de los dos) salvo que ambos tengan el mismo valor. Uso: node audit24_nombres_direccion.js */
const Game = require('./engine.js'); globalThis.TAMGame = Game; const D = require('./data.json');
const g = Game.create(D, { seed: 3 }, {}); const bad = []; const B = (t, x) => bad.push(Object.assign({ tipo: t }, x)); let nN = 0, nD = 0, same = 0, diff = 0;
for (const hf of [null, '*', 'A', 'F']) for (const p of g.s.pieces) for (const rev of [false, true]) {
  g.hideFor = hf; const sv = [p.rev, p.s]; p.rev = rev; nN++; const got = g.name(p);
  const hidden = hf && (hf === '*' || p.side === hf) && !rev; const exp = hidden ? `${p.side === 'A' ? 'Aus' : 'Fra'} (oculta)#${p.id}` : `${p.side === 'A' ? 'Aus' : 'Fra'} ${p.t}${p.s}#${p.id}`;
  if (got !== exp) B('N1 nombre', { hf, pieza: p.id, rev, got, exp }); if (hidden && (got.includes(p.t + p.s) || /\d/.test(got.replace('#' + p.id, '')))) B('N1 fuga en nombre oculto', { got });
  p.rev = sv[0]; }
g.hideFor = null;
for (const a of D.approaches) for (const [from, to] of [[a.a, a.b], [a.b, a.a]]) {
  nD++; const ar = a.arrow; const got = g.dirOf(a.key, from, to); const exp = ar == null ? 0 : (ar === to ? 1 : -1); if (got !== exp) B('N2 dirOf', { key: a.key, from, to, got, exp });
  if (ar != null && ar !== a.a && ar !== a.b) B('N2 flecha fuera de la aproximación', { key: a.key, ar });
  if (ar != null && from === a.a) { const east = D.locales.find(l => l.id === ar).east, west = D.locales.find(l => l.id === (ar === a.a ? a.b : a.a)).east; if (east === west) same++; else if (east && !west) diff++; else B('N3 flecha hacia el locale no este', { key: a.key, ar }); }
}
console.log(JSON.stringify({ nombres: nN, direcciones: nD, flecha_con_east_igual: same, flecha_hacia_este: diff, discrepancias: bad.length, ejemplos: bad.slice(0, 5) }, null, 1)); process.exit(bad.length ? 1 : 0);
