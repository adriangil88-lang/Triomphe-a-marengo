'use strict';
/* Parte del oráculo de interfaz: los estados que la UI guardó durante partidas reales por clics se reconstruyen en el motor y deben cumplir
   los invariantes del reglamento (audit4) y ser jugables (partida continua con la IA sin rechazos). Uso: node audit5_ui_states.js ui_saves_*.json */
const Game = require('./engine.js'); globalThis.TAMGame = Game; globalThis.window = globalThis;
const AIm = require('./ai.js'); const A4 = require('./audit4.js'); const D = require('./data.json'); const fs = require('fs');
(async () => {
  let n = 0, bad = 0, cont = 0; const msgs = [];
  for (const f of process.argv.slice(2)) {
    const saves = JSON.parse(fs.readFileSync(f, 'utf8'));
    for (const raw of saves) {
      let s; try { s = JSON.parse(raw); } catch (e) { bad++; msgs.push(f + ': guardado no es JSON'); continue; }
      const st = s.s || s.state || s; if (!st.pieces) { bad++; msgs.push(f + ': guardado sin piezas, claves ' + Object.keys(s).slice(0, 8)); continue; }
      n++; const g = new Game(D, JSON.parse(JSON.stringify(st)), {}); if (!g.s.T) g.startTurn();
      const before = A4.V.length; A4.invariants(g, null, 'guardado UI'); if (A4.V.length > before) { bad++; msgs.push(f + ': ' + JSON.stringify(A4.V[A4.V.length - 1])); }
    }
    // el último estado debe poder seguir jugándose IA contra IA hasta el final sin rechazos
    const last = JSON.parse(saves[saves.length - 1]); const st = last.s || last.state || last;
    if (st.pieces && !st.over) {
      const params = AIm.priorParams(); const A = new AIm.AI('A', params, { level: 'easy' }), F = new AIm.AI('F', params, { level: 'easy' });
      const g = new Game(D, JSON.parse(JSON.stringify(st)), { A, F }); if (!g.s.T) g.startTurn(); let k = 0, ok = true;
      while (!g.s.over && k++ < 40) { const ai = g.s.side === 'A' ? A : F; await ai.playTurn(g); if (g.s.over) break; const r = await g.endTurn(); if (!r.ok) { ok = false; msgs.push(f + ': no se pudo terminar turno ' + r.err); break; } }
      if (ok) cont++;
    }
  }
  console.log(JSON.stringify({ estadosUI: n, invalidos: bad, continuaciones_ok: cont, mensajes: msgs.slice(0, 8), invariantes_violados: A4.V.length }, null, 1));
})();
