'use strict';
/* ORÁCULO 7 — COBERTURA: qué código de engine.js/ai.js no ejecuta NINGÚN oráculo (V8 block coverage, sin dependencias).
   Uso: NODE_V8_COVERAGE=/tmp/cov node ...oráculos...; node cobertura.js /tmp/cov engine.js [--lista] */
const fs = require('fs'), path = require('path');
const dir = process.argv[2], file = path.resolve(process.argv[3] || 'engine.js'), src = fs.readFileSync(file, 'utf8');
const cov = new Uint8Array(src.length);      // 1 = ejecutado en algún proceso
for (const f of fs.readdirSync(dir)) {
  const j = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
  for (const r of j.result) { if (r.url !== 'file://' + file) continue;
    const mine = new Uint8Array(src.length).fill(0); const fn = [];
    for (const fx of r.functions) for (const rg of fx.ranges) fn.push(rg);
    fn.sort((a, b) => (a.startOffset - b.startOffset) || (b.endOffset - a.endOffset));   // exteriores primero → los interiores sobrescriben
    for (const rg of fn) mine.fill(rg.count > 0 ? 1 : 0, rg.startOffset, Math.min(rg.endOffset, src.length));
    for (let i = 0; i < src.length; i++) if (mine[i]) cov[i] = 1;
  }
}
const lines = src.split('\n'); let off = 0, tot = 0, hit = 0; const un = [];
lines.forEach((ln, i) => {
  const s = off, e = off + ln.length; off = e + 1; const t = ln.trim();
  if (!t || /^(\/\/|\/\*|\*)/.test(t) || /^[}\])]+[;,]?$/.test(t)) return;
  let any = 0, n = 0; for (let k = s; k < e; k++) if (!/\s/.test(src[k])) { n++; any += cov[k]; }
  if (!n) return; tot++; if (any === n) hit++; else if (any === 0) un.push([i + 1, t.slice(0, 150), 'no']); else { let frag = '', cur = ''; for (let k = s; k < e; k++) { if (!cov[k]) cur += src[k]; else { if (cur.trim().length > 3) frag += ' ⟦' + cur.trim().slice(0, 70) + '⟧'; cur = ''; } } if (cur.trim().length > 3) frag += ' ⟦' + cur.trim().slice(0, 70) + '⟧'; un.push([i + 1, frag, 'parcial']); }
});
const noN = un.filter(x => x[2] === 'no').length;
console.log(JSON.stringify({ archivo: path.basename(file), lineas: tot, cubiertas_totalmente: hit, parciales: un.length - noN, nunca_ejecutadas: noN, porcentaje: +(100 * hit / tot).toFixed(1) }));
if (process.argv.includes('--lista')) for (const x of un) console.log(x[0] + '\t' + x[2] + '\t' + x[1]);
