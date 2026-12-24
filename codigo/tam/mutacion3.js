'use strict';
/* ORÁCULO 8 — MUTACIÓN. Genera mutantes de engine.js (operadores de comparación, lógicos, ±1, constantes, continue/break) en el código de reglas
   y ejecuta contra cada uno la batería rápida de oráculos. «Muerto» = algún oráculo lo detecta; «superviviente» = ningún oráculo ve el cambio
   (o es equivalente). Uso: node mutacion.js N semilla [desde]   → escribe mut_resultados.json (se reanuda). */
const fs = require('fs'), cp = require('child_process'), path = require('path');
const N = +process.argv[2] || 60, seed = +process.argv[3] || 1, from = +process.argv[4] || 0;
const src = fs.readFileSync('engine.js', 'utf8').split('\n');
let a = seed >>> 0; const rnd = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const OPS = [[/ < /, ' <= '], [/ <= /, ' < '], [/ > /, ' >= '], [/ >= /, ' > '], [/ && /, ' || '], [/ \|\| /, ' && '], [/ === /, ' !== '], [/ !== /, ' === '], [/ \+ 1\b/, ' - 1'], [/ - 1\b/, ' + 1'], [/\bcontinue;/, ''], [/\bbreak;/, ''], [/(?<=[ (\[,])2(?=[ ),;\]])/, '3'], [/(?<=[ (\[,])3(?=[ ),;\]])/, '2'], [/\.s >= 2/, '.s >= 1'], [/\.length > 1/, '.length > 2'], [/!this\.T\.acted/, 'this.T.acted']];
const cands = [];
src.forEach((ln, i) => { const L = i + 1; if (L < 245 || /^\s*(\/\/|\*|\/\*)/.test(ln) || /logm\(|title:|err:/.test(ln) && !/&&|\|\|/.test(ln.replace(/`[^`]*`|'[^']*'/g, ''))) return;
  const clean = ln.replace(/`[^`]*`|'[^']*'/g, m => '§'.repeat(m.length)); OPS.forEach(([re, to], k) => { const m = re.exec(clean); if (m) cands.push({ L, k, idx: m.index, len: m[0].length, to }); }); });
const pick = []; const used = new Set(); while (pick.length < Math.min(N, cands.length)) { const c = cands[Math.floor(rnd() * cands.length)]; const key = c.L + ':' + c.k; if (!used.has(key)) { used.add(key); pick.push(c); } }
pick.sort((x, y) => x.L - y.L);
const BAT = process.env.STAGE === '2' ? [['node',['audit21_continuacion_suelta.js','8','101']],['node',['audit22_asalto_robusto.js','150','5']],['node',['audit17_continuacion.js','300','2026']],['node',['audit10_carreteras.js','3','77']],['node',['audit11_marcha.js','3','5']],['node',['audit12_bombardeo.js','3','11']],['node',['audit13_turno.js','3','21']],['node',['audit3.js','8','31']],['node',['audit4.js','3','31']]] : [['node',['scen9.js']],['node',['scen.js']],['node',['scen2.js']],['node',['scen3.js']],['node',['scen4.js']],['node',['scen5.js']],['node',['scen6.js']],['node',['scen7.js']],['node',['scen8.js']],['node',['audit15_asalto.js','800','41']],['node',['audit14_maniobra.js','800','31']],['node',['audit16_refuerzos.js','200','2026']],['node',['audit18_retirada.js','3000','2026']],['node',['audit20_ataque_carretera.js','3','91']],['node',['audit21_continuacion_suelta.js','3','101']],['node',['audit22_asalto_robusto.js','60','5']],['node',['audit3.js','scen','400','31']],['node',['audit4.js','ejemplo']]];
const dead = out => /"pass": false|"ok": ?false|"violations": ?[1-9]|"DISCREP|"bad": ?\[\s*\{|"discrepancias": ?[1-9]|Error|TypeError|ReferenceError|Unhandled|"fail": ?[1-9]|"mismatch": ?[1-9]/.test(out);
const resF = 'mut5_resultados.json'; const R = fs.existsSync(resF) ? JSON.parse(fs.readFileSync(resF)) : {};
const dir = '/tmp/mut_' + process.pid; fs.mkdirSync(dir, { recursive: true });
for (const f of fs.readdirSync('.')) if (/\.(js|json)$/.test(f) && !/mut_/.test(f)) fs.copyFileSync(f, path.join(dir, f));
pick.slice(from).forEach((c, n) => {
  const id = c.L + ':' + c.k; if (R[id] && (R[id].muerto || !process.env.RETEST)) return; const lines = src.slice(); const ln = lines[c.L - 1]; lines[c.L - 1] = ln.slice(0, c.idx) + c.to + ln.slice(c.idx + c.len);
  if (lines[c.L - 1] === ln) return; fs.writeFileSync(path.join(dir, 'engine.js'), lines.join('\n'));
  let killedBy = null; for (const [cmd, args] of BAT) { const r = cp.spawnSync(cmd, args, { cwd: dir, encoding: 'utf8', timeout: 120000, maxBuffer: 1 << 26 }); const out = (r.stdout || '') + (r.stderr || ''); if (r.status !== 0 && r.status !== null && !/^\s*\{/.test(out) && dead(out) || dead(out) || r.signal) { killedBy = args.join(' '); break; } }
  R[id] = { L: c.L, antes: ln.trim().slice(0, 110), despues: lines[c.L - 1].trim().slice(0, 110), muerto: killedBy }; fs.writeFileSync(resF, JSON.stringify(R, null, 1));
  console.log((killedBy ? 'MUERTO ' : 'VIVO   ') + id + '  ' + ln.trim().slice(0, 80) + '  ->  ' + (killedBy || ''));
});
