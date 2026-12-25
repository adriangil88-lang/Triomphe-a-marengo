'use strict';
/* Liga de autojuego (coevolución) con entropía, imitación de la búsqueda (expert iteration) y recompensa por objetivos.
 * node liga.js <partidas> [semilla] [--reanudar]      guarda liga_params.json (política) y liga_poblacion.json (archivo de versiones anteriores) */
const Game = require('./engine.js'); globalThis.TAMGame = Game; globalThis.window = globalThis; require('./pre.js'); const AIm = require('./ai.js');
const D = require('./data.json'); const fs = require('fs');
const N = +process.argv[2] || 300, SEED = +process.argv[3] || 100000, RESUME = process.argv.includes('--reanudar');
const CFG = { lr: 0.03, beta: +(process.env.BETA || 0.05), gap: +(process.env.GAP || 1.5), exit: +(process.env.EXIT || 0.25), snapEvery: +(process.env.SNAP || 100), maxArchive: 12 };
const clone = p => JSON.parse(JSON.stringify(p));
const FE = AIm.FEATS;
function variant(base, mult) { const p = clone(base); for (const s of ['A', 'F']) for (const k in mult) { const i = FE.indexOf(k); p.theta[s].act[i] *= mult[k]; } return p; }
function noisy(base, rnd) { const p = clone(base); for (const s of ['A', 'F']) for (const k in p.theta[s]) p.theta[s][k] = p.theta[s][k].map(w => w + (rnd() + rnd() + rnd() - 1.5) * (0.6 * Math.abs(w) + (k === 'act' ? 2 : 0.05))); return p; }
let rs = SEED; const rnd = () => { rs = (rs * 1664525 + 1013904223) >>> 0; return rs / 4294967296; };
(async () => {
  const shipped = AIm.loadParams(globalThis.TAMPRE);
  let params = clone(shipped), archive = [], st = { b: { A: 0, F: 0 }, g: 0 };
  if (RESUME && fs.existsSync((process.env.OUT||'liga')+'_params.json')) { params = AIm.loadParams(JSON.parse(fs.readFileSync((process.env.OUT||'liga')+'_params.json'))); const pb = JSON.parse(fs.readFileSync((process.env.OUT||'liga')+'_poblacion.json')); archive = pb.archive.map(a => ({ gen: a.gen, p: AIm.loadParams(a.p) })); st = pb.st; }
  if (!archive.length) archive.push({ gen: params.gen || 0, p: clone(params) });
  const fixed = { prior: AIm.loadParams(null), agresiva: variant(shipped, { adv: 2.5, east: 2.5, bomb: 2, art: 2 }), defensiva: variant(shipped, { adv: 0.2, east: 0.2, block: 2.5, front: 2.5, thr: 2 }) };
  const stats = {}; const bump = (k, w, ent, pas) => { const o = stats[k] || (stats[k] = { n: 0, w: 0 }); o.n++; o.w += w ? 1 : 0; };
  let entAcc = 0, entN = 0, actN = 0, passN = 0; const t0 = Date.now(); let done = 0;
  for (let i = 0; i < N; i++) {
    const r = rnd(); let kind, opp, pasiva = false;
    if (r < 0.35) { kind = 'archivo'; opp = archive[Math.floor(rnd() * archive.length)].p; }
    else if (r < 0.50) { kind = 'pasiva'; opp = shipped; pasiva = true; }
    else if (r < 0.60) { kind = 'prior'; opp = fixed.prior; }
    else if (r < 0.70) { kind = 'azar'; opp = noisy(shipped, rnd); }
    else if (r < 0.77) { kind = 'agresiva'; opp = fixed.agresiva; }
    else if (r < 0.85) { kind = 'defensiva'; opp = fixed.defensiva; }
    else { kind = 'copia'; opp = clone(params); }
    const side = i % 2 ? 'F' : 'A', lvL = rnd() < 0.65 ? 'medium' : 'hard', q = rnd(), lvO = pasiva ? 'medium' : q < 0.2 ? 'easy' : q < 0.75 ? 'medium' : 'hard';
    const res = await AIm.leagueGame(D, params, opp, SEED + i, { side, lvL, lvO, pasiva });
    const R = AIm.leagueReward(res, side, { obj: +(process.env.OBJW || 0.9), forced: +(process.env.FORCW || 0.15) }), adv = R - st.b[side];
    AIm.reinforce(params, res.trace, adv, CFG.lr, { beta: CFG.beta, exit: CFG.exit, gap: CFG.gap });
    st.b[side] += 0.05 * (R - st.b[side]); params.gen = (params.gen || 0) + 1; st.g++; done++;
    bump(kind, res.won); bump('nivel_' + lvL, res.won);
    for (const t of res.trace) if (t.k === 'act') { actN++; if (t.c === t.F.length - 1) passN++; }
    if (st.g % CFG.snapEvery === 0) { archive.push({ gen: params.gen, p: clone(params) }); if (archive.length > CFG.maxArchive) archive.splice(1 + Math.floor(rnd() * (archive.length - 5)), 1); }
    if ((i + 1) % 50 === 0 || i === N - 1) {
      fs.writeFileSync((process.env.OUT||'liga')+'_params.json', JSON.stringify({ v: 3, gen: params.gen, theta: params.theta }));
      fs.writeFileSync((process.env.OUT||'liga')+'_poblacion.json', JSON.stringify({ st, archive: archive.map(a => ({ gen: a.gen, p: { v: 3, gen: a.p.gen, theta: a.p.theta } })) }));
      const out = { partidas: i + 1, gen: params.gen, seg: Math.round((Date.now() - t0) / 1000), archivo: archive.length, pasesAct: +(passN / Math.max(1, actN)).toFixed(3), win: Object.fromEntries(Object.entries(stats).map(([k, v]) => [k, `${v.w}/${v.n}`])), cfg: CFG };
      console.log(JSON.stringify(out));
    }
  }
})();
