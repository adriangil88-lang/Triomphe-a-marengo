'use strict';
/* ORÁCULO 28 — APRENDIZAJE Y DETERMINIZACIÓN DE LA IA (ai.js: reinforce, loadParams/priorParams, determinize, trainStep). Hasta ahora ai.js solo se auditaba por conducta (legalidad, fuga, niveles).
   G1 gradiente: la fórmula de REINFORCE-softmax (∇ log π = F[c] − Σ p·F) se comprueba contra diferencias finitas de log-softmax, independiente del código.
   G2 reinforce: reimplementación independiente (log-sum-exp, contadores por lado+clave, normalización, tope por paso y límite del parámetro) frente al resultado sobre trazas aleatorias, incluidas las que deben ignorarse (<2 opciones, clave sin parámetros).
   G3 propiedad de signo: con ventaja >0 sube la probabilidad de la opción elegida y con <0 baja (sin saturación); ventaja 0 no cambia nada; nunca NaN/∞; siempre dentro de ±límite.
   G4 parámetros: forma de priorParams (v3, 15+act claves, 36 coeficientes, A y F independientes), loadParams (acepta solo v3 con la longitud exacta, copia sin alias, conserva gen, ignora versiones antiguas) y shipped_params.json finito y completo.
   G5 determinize: no toca el original; deja intactas las piezas propias, reveladas, muertas y la artillería austriaca pública de la reserva inicial; permuta las caras ocultas del rival como tríos (tipo, fuerza, máximo) conservando el multiconjunto; no cambia posiciones; hideFor nulo; varía entre llamadas.
   G6 trainStep: recompensa y línea base recalculadas por separado (R = ±1 + 0,03·margen + 0,12·este/3; base += 0,05·(R−base)), gen+1, parámetros finitos y acotados; play() no modifica parámetros. Uso: node audit26_ia_aprendizaje.js [casos] [semilla] */
const fs = require('fs'); const Game = require('./engine.js'); globalThis.TAMGame = Game; globalThis.window = globalThis; const AI = require('./ai.js'); const D = require('./data.json');
let seed = +process.argv[3] || 55; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const bad = []; const B = (t, x) => { if (bad.length < 30) bad.push(Object.assign({ tipo: t }, x)); }; const fin = v => Number.isFinite(v);
const lse = (x, tau) => { const m = Math.max(...x.map(v => v / tau)); return m + Math.log(x.reduce((a, v) => a + Math.exp(v / tau - m), 0)); };
const logp = (th, F, c, tau) => { const sc = F.map(r => r.reduce((a, v, i) => a + v * th[i], 0)); return sc[c] / tau - lse(sc, tau); };
const NBX = 36; (async () => {
  // G1
  let g1 = 0; for (let t = 0; t < 200; t++) { const n = ri(2, 5), d = 6, tau = 0.3 + rnd() * 3, F = Array.from({ length: n }, () => Array.from({ length: d }, () => rnd() * 2 - 1)), th = Array.from({ length: d }, () => rnd() * 2 - 1), c = ri(0, n - 1);
    const sc = F.map(r => r.reduce((a, v, i) => a + v * th[i], 0)); const m = Math.max(...sc), e = sc.map(x => Math.exp((x - m) / tau)), z = e.reduce((a, b) => a + b, 0), p = e.map(x => x / z);
    for (let i = 0; i < d; i++) { let an = F[c][i]; for (let j = 0; j < n; j++) an -= p[j] * F[j][i]; an /= tau; const h = 1e-6, t1 = th.slice(), t2 = th.slice(); t1[i] += h; t2[i] -= h; const num = (logp(t1, F, c, tau) - logp(t2, F, c, tau)) / (2 * h); g1++; if (Math.abs(an - num) > 1e-5) B('G1 gradiente', { t, i, an, num }); } }
  // G2/G3
  const mkParams = () => { const P = AI.priorParams(); for (const s of ['A', 'F']) for (const k in P.theta[s]) P.theta[s][k] = P.theta[s][k].map(v => v + (rnd() - 0.5) * 2); return P; };
  let g2 = 0, skipped = 0, sat = 0;
  for (let t = 0; t < 400; t++) {
    const P = mkParams(), ref = JSON.parse(JSON.stringify(P)); const keys = Object.keys(P.theta.A); const traces = [];
    for (let q = ri(1, 8); q > 0; q--) { const k = rnd() < 0.3 ? 'act' : keys[ri(0, keys.length - 2)], s = rnd() < 0.5 ? 'A' : 'F', n = rnd() < 0.1 ? 1 : ri(2, 6), len = P.theta[s][k] ? P.theta[s][k].length : 36; const bogus = rnd() < 0.05;
      traces.push({ k: bogus ? 'noexiste' : k, s, F: Array.from({ length: n }, () => Array.from({ length: len }, () => (rnd() < 0.4 ? 0 : rnd() * 3 - 1))), c: ri(0, n - 1), tau: [0.4, 1, 2.2, 0.8, 2.5, 8][ri(0, 5)] }); }
    const adv = (rnd() - 0.5) * (rnd() < 0.2 ? 0 : 4), lr = [0.03, 0.01, 0.1][ri(0, 2)];
    // modelo
    const cnt = {}; for (const tr of traces) cnt[tr.s + tr.k] = (cnt[tr.s + tr.k] || 0) + 1;
    for (const tr of traces) { const th = ref.theta[tr.s][tr.k]; if (!th || tr.F.length < 2) { skipped++; continue; }
      const sc = tr.F.map(r => r.reduce((a, v, i) => a + v * th[i], 0)); const L = lse(sc, tr.tau); const p = sc.map(x => Math.exp(x / tr.tau - L)); const act = tr.k === 'act';
      const norm = Math.min(1, 6 / cnt[tr.s + tr.k]) * (act ? 12 : 1), cap = act ? 1.5 : 0.05, lim = act ? 400 : 25;
      for (let i = 0; i < th.length; i++) { const gr = tr.F[tr.c][i] - p.reduce((a, pj, j) => a + pj * tr.F[j][i], 0); let d = lr * adv * gr / tr.tau * norm; d = Math.min(cap, Math.max(-cap, d)); th[i] = Math.min(lim, Math.max(-lim, th[i] + d)); } }
    const before = JSON.parse(JSON.stringify(P)); AI.reinforce(P, traces, adv, lr); g2++;
    for (const s of ['A', 'F']) for (const k in P.theta[s]) { const a = P.theta[s][k], b = ref.theta[s][k]; for (let i = 0; i < a.length; i++) { if (!fin(a[i])) B('G3 no finito', { t, s, k, i }); else if (Math.abs(a[i] - b[i]) > 1e-9) { B('G2 reinforce', { t, s, k, i, motor: a[i], modelo: b[i] }); break; } const lim = k === 'act' ? 400 : 25; if (Math.abs(a[i]) > lim + 1e-9) B('G3 fuera de límite', { s, k, i, v: a[i] }); } }
    if (adv === 0) { if (JSON.stringify(P) !== JSON.stringify(before)) B('G3 ventaja 0 cambia parámetros', { t }); }
    else if (traces.length === 1 && traces[0].F.length >= 2 && P.theta[traces[0].s][traces[0].k]) { const tr = traces[0]; const k = tr.k, s = tr.s; const l0 = logp(before.theta[s][k], tr.F, tr.c, tr.tau), l1 = logp(P.theta[s][k], tr.F, tr.c, tr.tau); const moved = P.theta[s][k].some((v, i) => v !== before.theta[s][k][i]);
      const clipped = P.theta[s][k].some(v => Math.abs(v) >= (k === 'act' ? 400 : 25) - 1e-9); if (moved && !clipped) { if (adv > 0 && l1 < l0 - 1e-9) B('G3 con ventaja>0 baja la prob', { t, l0, l1 }); if (adv < 0 && l1 > l0 + 1e-9) B('G3 con ventaja<0 sube la prob', { t, l0, l1 }); } else sat++; } }
  // G4
  const pr = AI.priorParams(); const nk = Object.keys(pr.theta.A); if (pr.v !== 3 || pr.gen !== 0 || nk.length !== 17 || JSON.stringify(nk) !== JSON.stringify(Object.keys(pr.theta.F))) B('G4 forma de priorParams', { v: pr.v, nk });
  for (const k of nk) if (k !== 'act' && pr.theta.A[k].length !== 36) B('G4 longitud', { k }); if (pr.theta.A.act.length !== AI.FEATS.length) B('G4 act', {}); for (let i = 0; i < AI.FEATS.length; i++) { const w = AI.DEF_W[AI.FEATS[i]] || 0; if ((w === 0) !== (pr.theta.A.act[i] === 0) || Math.sign(w) !== Math.sign(pr.theta.A.act[i])) B('G4 prior de act', { f: AI.FEATS[i], w, v: pr.theta.A.act[i] }); } pr.theta.F.pass[0] = 9; if (pr.theta.A.pass[0] === 9 || AI.priorParams().theta.F.pass[0] === 9) B('G4 A/F comparten memoria', {});
  { const src = mkParams(); src.gen = 17; const L = AI.loadParams(src); if (L.gen !== 17 || JSON.stringify(L.theta) !== JSON.stringify(src.theta)) B('G4 loadParams v3', {}); L.theta.A.advance[0] += 5; if (src.theta.A.advance[0] === L.theta.A.advance[0]) B('G4 loadParams con alias', {});
    const bad1 = JSON.parse(JSON.stringify(src)); bad1.theta.A.advance = [1, 2, 3]; bad1.theta.F.act = null; const L2 = AI.loadParams(bad1); if (JSON.stringify(L2.theta.A.advance) !== JSON.stringify(AI.priorParams().theta.A.advance) || JSON.stringify(L2.theta.F.act) !== JSON.stringify(AI.priorParams().theta.F.act)) B('G4 loadParams longitud/valor inválido', {});
    for (const o of [null, undefined, {}, { v: 2, theta: src.theta, gen: 5 }, { v: 3 }]) { const L3 = AI.loadParams(o); const p0 = AI.priorParams(); if (JSON.stringify(L3.theta) !== JSON.stringify(p0.theta) || L3.gen !== (o && o.v === 3 ? (o.gen || 0) : 0)) B('G4 loadParams entrada inválida', { o: JSON.stringify(o).slice(0, 40) }); } }
  { const sp = JSON.parse(fs.readFileSync('shipped_params.json')); const L = AI.loadParams(sp); if (sp.v !== 3) B('G4 shipped versión', { v: sp.v }); for (const s of ['A', 'F']) for (const k of nk) { const v = sp.theta[s][k]; if (!v || v.length !== L.theta[s][k].length || !v.every(fin)) B('G4 shipped incompleto/no finito', { s, k }); } }
  // G5
  let g5 = 0, varied = 0; for (let gi = 0; gi < 12; gi++) { const A = new AI.AI('A', AI.loadParams(JSON.parse(fs.readFileSync('shipped_params.json'))), { level: 'easy' }), F = new AI.AI('F', AI.loadParams(JSON.parse(fs.readFileSync('shipped_params.json'))), { level: 'easy' });
    const g = Game.create(D, { seed: 3000 + gi }, { A, F }); const nT = gi < 4 ? gi % 2 : ri(0, 14); for (let n = 0; n < nT && !g.s.over; n++) { const ai = g.s.side === 'A' ? A : F; await ai.playTurn(g); if (g.s.over) break; await g.endTurn(); }
    for (const p of g.s.pieces) if (rnd() < 0.15) p.rev = true; for (const side of ['A', 'F']) { const snap = JSON.stringify(g.s); const d = AI.determinize(g, side, rnd); g5++; if (JSON.stringify(g.s) !== snap) B('G5 modifica el original', { gi, side }); if (d.hideFor !== null) B('G5 hideFor', {});
      const pub = p => p.dead || p.side === side || p.rev || (p.side === 'A' && p.t === 'A' && p.loc == null && g.s.round < 1); const hidO = g.s.pieces.filter(p => !pub(p)), hid2 = d.s.pieces.filter((p, i) => !pub(g.s.pieces[i]));
      g.s.pieces.forEach((p, i) => { const q = d.s.pieces[i]; if (p.loc !== q.loc || p.pos !== q.pos || p.dead !== q.dead || p.side !== q.side || p.rev !== q.rev || p.id !== q.id || p.hold !== q.hold) B('G5 cambia ubicación/estado', { gi, i }); if (pub(p) && (p.t !== q.t || p.s !== q.s || p.max !== q.max)) B('G5 altera una pieza visible', { gi, i }); });
      const key = ps => ps.map(p => p.t + p.s + '/' + p.max).sort().join(','); if (key(hidO) !== key(hid2)) B('G5 multiconjunto de caras ocultas', { gi, side }); if (hidO.length > 2 && hidO.some((p, i) => p.t !== hid2[i].t || p.s !== hid2[i].s)) varied++; } }
  { // uniformidad del barajado: 3 caras ocultas distintas, 6 permutaciones equiprobables con un generador uniforme
    const A = new AI.AI('A', null, { level: 'easy' }), F = new AI.AI('F', null, { level: 'easy' }); const g = Game.create(D, { seed: 4242 }, { A, F }); for (const p of g.s.pieces) p.rev = p.side === 'A'; // las francesas son lo propio, las austriacas reveladas
    const fr = g.s.pieces.filter(p => p.side === 'F' && !p.dead); for (const p of fr) p.rev = false; const three = fr.slice(0, 3); for (const p of fr.slice(3)) p.rev = true; three[0].t = 'I'; three[0].s = 3; three[0].max = 3; three[1].t = 'C'; three[1].s = 2; three[1].max = 2; three[2].t = 'A'; three[2].s = 1; three[2].max = 1;
    const fq = {}; let z = 1234567; const u = () => { z = (z * 1664525 + 1013904223) >>> 0; return z / 4294967296; }; const M = 6000; for (let q = 0; q < M; q++) { const d = AI.determinize(g, 'A', u); const k = three.map(p => d.s.pieces[p.id].t + d.s.pieces[p.id].s).join('|'); fq[k] = (fq[k] || 0) + 1; }
    const ks = Object.keys(fq); if (ks.length !== 6) B('G5 barajado: no aparecen las 6 permutaciones', { ks }); for (const k of ks) if (fq[k] < M / 6 * 0.85 || fq[k] > M / 6 * 1.15) B('G5 barajado no uniforme', { k, n: fq[k], esperado: M / 6 }); }
  { // artillería austriaca de la reserva inicial: pública antes de las 7:00 (ronda<1), oculta desde la ronda 1 (se baraja con las demás)
    const A = new AI.AI('A', null, { level: 'easy' }), F = new AI.AI('F', null, { level: 'easy' }); const mkG = () => Game.create(D, { seed: 777 }, { A, F }); let ch0 = 0, ch1 = 0;
    for (const rd of [0, 1]) for (let q = 0; q < 120; q++) { const g = mkG(); g.s.round = rd; for (const p of g.s.pieces) p.rev = p.side === 'F'; const art = g.s.pieces.find(p => p.side === 'A' && p.t === 'A'); art.loc = null; const d = AI.determinize(g, 'F', rnd); if (d.s.pieces[art.id].t !== 'A') { if (rd === 0) ch0++; else ch1++; } }
    if (ch0 !== 0) B('G5 la artillería pública de la ronda 0 se baraja', { ch0 }); if (ch1 < 20) B('G5 en la ronda 1 la artillería sigue pública', { ch1 }); }
  { // una IA no hace nada con la partida terminada (justifica que los bucles de partida no necesiten salvaguarda adicional)
    const P = AI.loadParams(JSON.parse(fs.readFileSync('shipped_params.json'))); const r = await AI.play(D, 31, P, P, 'easy', 'easy'); const g = r.g; if (!g.s.over) B('G5 partida sin terminar', {}); const h0 = JSON.stringify(g.s); for (const sd of ['A', 'F']) { const x = new AI.AI(sd, P, { level: 'easy' }); try { await x.playTurn(g); } catch (e) { B('G5 playTurn tras el final lanza', { e: String(e).slice(0, 60) }); } } if (JSON.stringify(g.s) !== h0) B('G5 playTurn modifica una partida terminada', {}); }
  if (varied < 5) B('G5 la determinización no varía', { varied });
  // G6
  let g6 = 0; const P6 = AI.loadParams(JSON.parse(fs.readFileSync('shipped_params.json'))); const st = { b: { A: 0.1, F: -0.2 } };
  for (let gi = 0; gi < 5; gi++) { const gen0 = P6.gen, b0 = { A: st.b.A, F: st.b.F }; const r = await AI.trainStep(D, P6, st, 9000 + gi, { level: 'easy', maxCand: 12 }); g6++; const g = r.g; const eastA = g.onMap('A').filter(p => g.d.loc[p.loc].east).length;
    for (const side of ['A', 'F']) { const R = (r.winner === side ? 1 : -1) + 0.03 * (side === 'A' ? r.md : -r.md) + 0.12 * (side === 'A' ? 1 : -1) * Math.min(3, eastA) / 3; const exp = b0[side] + 0.05 * (R - b0[side]); if (Math.abs(st.b[side] - exp) > 1e-12) B('G6 línea base', { gi, side, motor: st.b[side], modelo: exp }); }
    if (P6.gen !== gen0 + 1) B('G6 gen', { gi }); for (const s of ['A', 'F']) for (const k in P6.theta[s]) for (const v of P6.theta[s][k]) if (!fin(v) || Math.abs(v) > (k === 'act' ? 400 : 25) + 1e-9) B('G6 parámetro fuera de rango', { s, k, v }); }
  { // partidas fijadas (generador determinista) con 5 y 3 piezas austriacas al este: comprueba el tope de 3 en la recompensa
    const real = Math.random; try { let hechos = 0, sobreTope = 0; for (let i = 1; i <= 120 && (hechos < 2 || !sobreTope); i++) { let a = (i * 7919 + 5) >>> 0; Math.random = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
      const st2 = { b: { A: 0.2, F: -0.1 } }, b0 = { A: 0.2, F: -0.1 }; const r = await AI.trainStep(D, AI.priorParams(), st2, 9100 + i, { level: 'easy', maxCand: 12 });   /* política previa fija: la cobertura de esta prueba no depende de lo que haya aprendido la IA enviada */ g6++; const g = r.g; const eastA = g.onMap('A').filter(p => g.d.loc[p.loc].east).length; if (eastA < 3) continue; hechos++; if (eastA > 3) sobreTope++; /* la partida fijada se busca entre las semillas 1..120 (el desarrollo de la partida cambia cuando cambia el motor) */
      for (const side of ['A', 'F']) { const R = (r.winner === side ? 1 : -1) + 0.03 * (side === 'A' ? r.md : -r.md) + 0.12 * (side === 'A' ? 1 : -1) * Math.min(3, eastA) / 3; const exp = b0[side] + 0.05 * (R - b0[side]); if (Math.abs(st2.b[side] - exp) > 1e-12) B('G6 recompensa con tope de 3', { i, side, eastA, motor: st2.b[side], modelo: exp }); } } if (hechos < 2 || !sobreTope) B('G6 cobertura: no se halló partida fijada con ≥3 y otra con >3 piezas al este', { hechos, sobreTope }); } finally { Math.random = real; } }
  { const snap = JSON.stringify(P6); await AI.play(D, 777, P6, P6, 'easy', 'medium'); if (JSON.stringify(P6) !== snap) B('G6 play() modifica los parámetros', {}); }
  // G7 _pick: softmax y muestreo por función de distribución inversa con un generador controlado (modelo independiente); deslizamiento (slip) del nivel fácil
  let g7 = 0, fb = 0; for (let t = 0; t < 600; t++) { const lv = ['easy', 'medium', 'hard'][ri(0, 2)]; const calls = []; let seq = []; const ai = new AI.AI('A', mkParams(), { level: lv, rng: () => { const v = seq.shift(); calls.push(v); return v; } }); const key = 'advance'; const n = ri(2, 6), rows = Array.from({ length: n }, () => Array.from({ length: 36 }, () => rnd() < 0.5 ? 0 : rnd() * 2 - 1)); const mul = [undefined, 0.5, 2][ri(0, 2)];
    const th = ai.P.theta.A[key], tau = ai.L.tau * (mul || 1), sc = rows.map(r => r.reduce((a, v, i) => a + v * th[i], 0)), L = lse(sc, tau), p = sc.map(x => Math.exp(x / tau - L)); const r1 = rnd() < 0.15 ? 1 - 2 ** -53 : rnd(), r2 = rnd(); seq = [r1, r2, 0.5];
    const got = ai._pick(key, rows, null, mul); g7++; let exp; const slip = ai.L.slip; if (slip && r1 < slip) exp = Math.floor(r2 * n); else { const r = slip ? r2 : r1; let a = 0, e = n - 1; for (let i = 0; i < n; i++) { a += p[i]; if (r < a) { e = i; break; } } exp = e; if (r > 0.999999) fb++; }
    if (!slip) { /* sin slip solo se consume un número */ } if (got !== exp && !(slip && r1 >= slip && false)) { // con slip y r1>=slip la muestra usa el SEGUNDO número del generador
      B('G7 _pick', { t, lv, got, exp, r1, r2 }); } }
  // G8 selfPlayGame/play: opciones y valores por defecto
  { const real = Math.random; const P8 = AI.loadParams(JSON.parse(fs.readFileSync('shipped_params.json'))); const lvOf = async v => { Math.random = () => v; try { const r = await AI.selfPlayGame(D, P8, 11, { mix: true, maxCand: 8 }); return [r.A.level, r.F.level]; } finally { Math.random = real; } };
    const exp = v => v < 0.3 ? 'easy' : v < 0.8 ? 'medium' : 'hard'; for (const v of [0.29, 0.3, 0.79, 0.8, 0.95]) { const got = await lvOf(v); if (got[0] !== exp(v) || got[1] !== exp(v)) B('G8 reparto de niveles con mix', { v, got, exp: exp(v) }); }
    const a = await AI.selfPlayGame(D, P8, 12); if (a.A.level !== 'medium' || !a.A.learn || a.A.L.maxCand !== 30 || a.A.L.samples !== 1 || !a.g.s.over) B('G8 valores por defecto de selfPlayGame', { lv: a.A.level, learn: a.A.learn, mc: a.A.L.maxCand, sm: a.A.L.samples, over: !!a.g.s.over });
    const b = await AI.selfPlayGame(D, P8, 13, { level: 'hard', maxCand: 9 }); if (b.A.level !== 'hard' || b.F.L.maxCand !== 9 || b.A.L.samples !== 1 || !b.g.s.over || b.g.s.turnNo > 34) B('G8 opciones de selfPlayGame', { lv: b.A.level, mc: b.F.L.maxCand, sm: b.A.L.samples, tn: b.g.s.turnNo });
    const c = await AI.play(D, 14, P8, P8); if (c.g.ctl.A.level !== 'medium' || c.g.ctl.F.level !== 'medium') B('G8 play nivel por defecto', { a: c.g.ctl.A.level });  const c2 = await AI.play(D, 14, P8, P8, 'easy', 'hard'); if (c2.g.ctl.A.level !== 'easy' || c2.g.ctl.F.level !== 'hard') B('G8 play niveles dados', {}); if (!c.g.s.over || !c2.g.s.over) B('G8 play no termina', {}); }
  // G9 entropía: el paso de reinforce con ventaja 0 y beta>0 sigue el gradiente de la entropía H (diferencias finitas, independiente) y solo actúa donde las opciones valen parecido
  let g9 = 0, g9gate = 0;
  for (let t = 0; t < 150; t++) {
    const d = 8, n = ri(2, 5), tau = 0.5 + rnd() * 2, F = Array.from({ length: n }, () => Array.from({ length: d }, () => rnd() * 2 - 1)), th0 = Array.from({ length: d }, () => (rnd() - 0.5) * (t % 3 ? 0.4 : 6));
    const H = th => { const sc = F.map(r => r.reduce((a, v, i) => a + v * th[i], 0)), m = Math.max(...sc), e = sc.map(x => Math.exp((x - m) / tau)), z = e.reduce((a, b) => a + b, 0); return -e.reduce((a, x) => a + (x / z) * Math.log(x / z + 1e-300), 0); };
    const P = AI.priorParams(); P.theta.A.retreatDest = th0.concat(new Array(36 - d).fill(0)); const F36 = F.map(r => r.concat(new Array(36 - d).fill(0)));
    const sc = F.map(r => r.reduce((a, v, i) => a + v * th0[i], 0)).sort((a, b) => b - a), gate = (sc[0] - sc[1]) / tau < 1.5;
    const before = P.theta.A.retreatDest.slice(); AI.reinforce(P, [{ k: 'retreatDest', s: 'A', F: F36, c: 0, tau }], 0, 0.03, { beta: 0.5, gap: 1.5 });
    const dv = P.theta.A.retreatDest.map((v, i) => v - before[i]);
    if (!gate) { g9gate++; if (dv.some(v => v !== 0)) B('G9 entropía actúa con hueco grande', { t }); continue; }
    for (let i = 0; i < d; i++) { const h = 1e-6, a = th0.slice(), b = th0.slice(); a[i] += h; b[i] -= h; const gr = (H(a) - H(b)) / (2 * h); const exp = Math.max(-0.05, Math.min(0.05, 0.03 * 0.5 * Math.min(1, 6 / 1) * gr)); if (Math.abs(dv[i] - exp) > 1e-7 + 1e-4 * Math.abs(exp)) B('G9 gradiente de entropía', { t, i, got: dv[i], exp }); }
    g9++;
  }
  // G10 imitación de la búsqueda: la traza 'exit' se ignora con exit=0 y con exit>0 sube la probabilidad de lo que eligió la búsqueda (parámetro 'act' del bando)
  let g10 = 0;
  for (let t = 0; t < 120; t++) {
    const d = AI.FEATS.length, n = ri(2, 6), tau = 2.5, F = Array.from({ length: n }, () => Array.from({ length: d }, () => rnd() * 2 - 1)), c = ri(0, n - 1), P = AI.priorParams();
    const ref = JSON.stringify(P); AI.reinforce(P, [{ k: 'exit', s: 'F', F, c, tau }], 0.7, 0.03); if (JSON.stringify(P) !== ref) B('G10 exit sin peso modifica', { t });
    const th0 = P.theta.F.act.slice(); const l0 = logp(th0, F, c, tau); AI.reinforce(P, [{ k: 'exit', s: 'F', F, c, tau }], 0.7, 0.03, { exit: 0.4 });
    if (JSON.stringify(P.theta.A) !== JSON.stringify(AI.priorParams().theta.A)) B('G10 toca el otro bando', { t });
    const l1 = logp(P.theta.F.act, F, c, tau); const moved = P.theta.F.act.some((v, i) => v !== th0[i]), clipped = P.theta.F.act.some(v => Math.abs(v) >= 399.999);
    if (moved && !clipped && l1 < l0 - 1e-9) B('G10 exit baja la prob del objetivo', { t, l0, l1 }); g10++;
  }
  // G11 liga: el rival pasivo nunca inicia órdenes; el aprendiz sí deja trazas; recompensa recalculada aparte; el archivo de la liga se juega con rival congelado (sin trazas)
  const P11 = AI.loadParams(JSON.parse(fs.readFileSync('shipped_params.json'))); let g11 = 0, ordenesPasiva = 0;
  for (const side of ['A', 'F']) for (let k = 0; k < 3; k++) {
    const r = await AI.leagueGame(D, P11, P11, 900 + k, { side, lvL: 'medium', lvO: 'medium', pasiva: true });
    const opp = r.opp; if (!opp.pasiva || opp.trace.length || opp.learn) B('G11 rival pasivo con trazas/aprendizaje', { side, k });
    if (!r.trace.length) B('G11 aprendiz sin trazas', { side, k }); if (r.trace.some(t => t.s !== side)) B('G11 trazas del bando equivocado', { side, k });
    const eastA = r.g.onMap('A').filter(p => r.g.d.loc[p.loc].east).length, other = side === 'A' ? 'F' : 'A';
    const exp = (r.won ? 1 : -1) + 0.03 * (r.g.morale(side) - r.g.morale(other)) + 0.12 * (side === 'A' ? 1 : -1) * Math.min(3, eastA) / 3 + 0.30 * (r.rec.objN ? r.rec.obj / r.rec.objN : 0) + 0.05 * Math.max(-3, Math.min(3, r.rec.forced));
    if (Math.abs(AI.leagueReward(r, side) - exp) > 1e-9) B('G11 recompensa de liga', { side, k, got: AI.leagueReward(r, side), exp });
    if (r.rec.objN < 1) B('G11 sin turnos medidos', { side, k }); g11++;
    // la pasiva no emite ninguna orden: contamos con onAct
    const ctlP = new AI.AI(side === 'A' ? 'F' : 'A', P11, { level: 'medium', pasiva: true }); const gg = Game.create(D, { seed: 5 }, { A: ctlP, F: ctlP }); let calls = 0; await ctlP.playTurn(gg, () => { calls++; }); ordenesPasiva += calls;
  }
  if (ordenesPasiva) B('G11 la pasiva emite órdenes', { ordenesPasiva });
  // G12 VARIACIÓN en cada clase de decisión (medida sin trampas): partidas reales con la política enviada; cada decisión con ≥2 opciones se vuelve a muestrear 24 veces desde su misma distribución
  const P12 = AI.loadParams(JSON.parse(fs.readFileSync('shipped_params.json'))); const cls = {};
  for (let k = 0; k < 60; k++) { const LV12 = ['easy', 'medium', 'hard'][k % 3]; const r = await AI.selfPlayGame(D, P12, 4000 + k, { level: LV12, maxCand: 30 });
    for (const ai of [r.A, r.F]) for (const t of ai.trace) { if (t.k === 'exit' || t.F.length < 2) continue; const th = P12.theta[t.s][t.k]; const sc = t.F.map(row => row.reduce((a, v, i) => a + v * th[i], 0)), m = Math.max(...sc), e = sc.map(x => Math.exp((x - m) / t.tau)), z = e.reduce((a, b) => a + b, 0), p = e.map(x => x / z);
      const o = cls[t.k + '|' + LV12] || (cls[t.k + '|' + LV12] = { n: 0, ent: 0, var: 0, pmax: 0 }); o.n++; o.ent += -p.reduce((a, x) => a + (x > 0 ? x * Math.log(x) : 0), 0) / Math.log(p.length); o.pmax += Math.max(...p);
      const seen = new Set(); for (let q = 0; q < 24; q++) { let u = rnd(), a = 0, ch = p.length - 1; for (let i = 0; i < p.length; i++) { a += p[i]; if (u < a) { ch = i; break; } } seen.add(ch); } if (seen.size > 1) o.var++; } }
  const clases = {}, sinDatos = []; for (const k in cls) { const o = cls[k]; if (o.n < 25) { sinDatos.push(k + ':' + o.n); continue; } clases[k] = { decisiones: o.n, entropiaNormMedia: +(o.ent / o.n).toFixed(3), fraccionConVariacion: +(o.var / o.n).toFixed(3), pmaxMedia: +(o.pmax / o.n).toFixed(3) };
    if (o.var / o.n < 0.15) B('G12 clase de decisión casi determinista', { clase: k, fraccionConVariacion: +(o.var / o.n).toFixed(3), n: o.n }); }
  if (!Object.keys(clases).length) B('G12 sin clases medidas', {});
  console.log('G9-G12', JSON.stringify({ entropia_pruebas: g9, entropia_puerta_cerrada: g9gate, exit_pruebas: g10, liga_pruebas: g11, variacion_por_clase: clases, clases_sin_datos_suficientes: sinDatos }));
  console.log(JSON.stringify({ gradientes: g1, trazas_reinforce: g2, trazas_ignoradas: skipped, saturadas: sat, determinizaciones: g5, con_variacion: varied, pasos_de_entrenamiento: g6, _pick: g7, _pick_con_fallback: fb, discrepancias: bad.length, ejemplos: bad.slice(0, 5) }, null, 1)); process.exit(bad.length ? 1 : 0);
})();
