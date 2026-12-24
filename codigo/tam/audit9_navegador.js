'use strict';
/* ORÁCULO 12 — DIFERENCIAL NAVEGADOR vs NODE. Ejecuta partidas IA vs IA completas con el motor/IA/datos EMBEBIDOS en tam_offline.html dentro de Chrome real
   y las mismas partidas en Node con las fuentes auditadas, ambas con el mismo PRNG sembrado sustituyendo Math.random. Deben coincidir el hash del estado final,
   el del registro y el ganador. Uso: node audit9_navegador.js [html] [partidas] */
const fs = require('fs'), crypto = require('crypto');
const html = process.argv[2] || '/home/claude/out/tam_offline.html', N = +process.argv[3] || 12;
const levels = [['hard', 'easy'], ['medium', 'hard'], ['easy', 'medium'], ['hard', 'hard']];
const BODY = `
function mulberry(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
async function play(Game,AIm,D,params,seed,la,lf){
  Math.random=mulberry(seed*7919+13);
  const A=new AIm.AI('A',params,{level:la,learn:false}),F=new AIm.AI('F',params,{level:lf,learn:false});
  const g=Game.create(D,{seed},{A,F});let n=0;
  while(!g.s.over&&n++<40){const ai=g.s.side==='A'?A:F;await ai.playTurn(g);if(g.s.over)break;await g.endTurn();}
  return {over:g.s.over?JSON.stringify(g.s.over):null,turns:n,state:JSON.stringify(g.s),log:JSON.stringify(g.s.log||g.log||null)};
}`;
const H = s => crypto.createHash('sha256').update(s).digest('hex').slice(0, 16);
(async () => {
  const { chromium } = require('/opt/npm-tools/node_modules/playwright');
  const br = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }); const pg = await br.newPage(); const errs = [];
  pg.on('pageerror', e => errs.push(String(e))); await pg.goto('file://' + html); await pg.waitForTimeout(1500);
  const Game = require('./engine.js'); globalThis.TAMGame = Game; globalThis.window = globalThis; const AIm = require('./ai.js'); const { D } = require('./audit3.js');
  const params = JSON.parse(fs.readFileSync('shipped_params.json'));
  const play = new Function(BODY + '; return play;')();
  let bad = 0, rows = [];
  for (let i = 0; i < N; i++) {
    const [la, lf] = levels[i % levels.length], seed = 9100 + i;
    const rn = await play(Game, AIm, D, params, seed, la, lf);
    const rb = await pg.evaluate(async ([body, seed, la, lf]) => { const play = new Function(body + '; return play;')(); const r = await play(window.TAMGame, window.TAMAI, window.TAMDATA, window.TAMPRE, seed, la, lf); return r; }, [BODY, seed, la, lf]);
    const eq = H(rn.state) === H(rb.state) && rn.over === rb.over && rn.turns === rb.turns;
    if (!eq) bad++; rows.push(`${eq ? 'OK   ' : 'FALLA'} seed ${seed} ${la}/${lf} turnos ${rn.turns} fin ${rn.over && rn.over.slice(0, 40)} hashNode ${H(rn.state)} hashChrome ${H(rb.state)}`);
  }
  console.log(rows.join('\n')); console.log('errores de página:', errs.length, errs.slice(0, 2).join(' | '));
  await br.close(); process.exit(bad || errs.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
