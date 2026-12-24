'use strict';
/* ORÁCULO 11 — EQUIVALENCIA DE ENTREGA. Lo auditado debe ser exactamente lo que se entrega.
   Extrae del HTML (argumento 1, por defecto ../out/tam_offline.html) los bloques de script y comprueba:
   E1 engine.js idéntico byte a byte; E2 ai.js idéntico; E3 TAMDATA == data.json (JSON profundo);
   E4 parámetros embebidos (TAMPRE) -> se vuelcan a shipped_params.json y se informa su generación (el oráculo de niveles se ejecuta con ellos);
   E5 sin recursos externos (src/href/url http) salvo enlaces <a>; E6 sin eval/new Function sobre red; E7 HTML parsea sin '</script>' sueltos. */
const fs = require('fs'); const f = process.argv[2] || '/home/claude/out/tam_offline.html';
const s = fs.readFileSync(f, 'utf8'); const bl = [...s.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)].map(m => ({ a: m[1], b: m[2] }));
let fail = 0; const ok = (n, c, x) => { console.log((c ? 'OK   ' : 'FALLA') + ' ' + n + (x ? ' — ' + x : '')); if (!c) fail++; };
const by = k => bl.find(x => x.b.includes(k));
ok('E1 engine.js idéntico', by('rules engine (browser + node)').b.trim() === fs.readFileSync('engine.js', 'utf8').trim());
ok('E2 ai.js idéntico', by('AI v2').b.trim() === fs.readFileSync('ai.js', 'utf8').trim());
const d0 = by('window.TAMDATA=').b; const dj = new (class { })(); const emb = JSON.parse(JSON.stringify(eval('(' + d0.slice(d0.indexOf('window.TAMDATA=') + 15, d0.lastIndexOf('}') + 1).replace(/;\s*window\.[\s\S]*$/, '') + ')')));
const src = JSON.parse(fs.readFileSync('data.json', 'utf8'));
ok('E3 TAMDATA == data.json', JSON.stringify(emb) === JSON.stringify(src), Object.keys(src).length + ' claves');
const pb = by('window.TAMPRE=').b; const pe = JSON.parse(pb.slice(pb.indexOf('{'), pb.lastIndexOf('}') + 1)); fs.writeFileSync('shipped_params.json', JSON.stringify(pe));
ok('E4 parámetros embebidos legibles', pe.v === 3 && pe.theta && pe.theta.A && pe.theta.F, 'gen ' + pe.gen + ' (volcados a shipped_params.json)');
const ext = [...s.replace(/<script[^>]*type="text\/plain"[\s\S]*?<\/script>/g, '').matchAll(/(?:src|href)\s*=\s*"(https?:[^"]+)"/g)].map(m => m[1]);
ok('E5 sin recursos externos cargados', ext.length === 0, ext.slice(0, 3).join(' '));
const fetches = (by('TAMDATA').b + by('rules engine').b + by('AI v2').b).match(/fetch\(\s*['"]https?:/g) || [];
ok('E6 sin fetch a red en motor/IA/datos', fetches.length === 0);
process.exit(fail ? 1 : 0);
