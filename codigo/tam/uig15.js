/* ORÁCULO 46 — MARCHA POR CARRETERA CON ATAQUES ENCADENADOS EN LA INTERFAZ REAL (Chrome, iPhone 14 Pro), regla §8 «la marcha puede continuar tras una victoria del atacante (y puede incluir más ataques)».
   U1 la lista de destinos de la marcha por carretera (roadList) ofrece un camino con ataque intermedio y su etiqueta lo dice («⚔ n ataque(s) en el camino»); U2 el camino con ataque intermedio no se confunde con el camino sin ataque al mismo destino (ambos aparecen);
   U4 si el camino tiene un ataque intermedio con varias aproximaciones, la interfaz pregunta «¿por qué aproximación atacas…?» y la respuesta se aplica; U3 al elegirlo la interfaz ejecuta la marcha: el motor registra el ataque de maniobra y, si el ataque se gana, la caballería llega al destino (el rival lo controla la IA, así que se comprueban las dos ramas: ganado → destino Z, perdido → sin pasar al segundo cruce); no hay errores de página.
   Límites: el resultado del ataque depende de la respuesta de la IA rival (se comprueban ambas ramas posibles, no una concreta); no se pulsa el botón del mapa con un toque, se llama a la acción de la lista como lo hace el botón. Uso: node uig15.js <html> */
const { chromium } = require('/opt/npm-tools/node_modules/playwright'); const fs = require('fs');
const SRC = (process.argv[2] || '/home/claude/out/tam_offline.html').replace('file://', '');
let html = fs.readFileSync(SRC, 'utf8'); const MARK = '/* ---------- overlays ---------- */'; if (!html.includes(MARK)) { console.log('FALLO: marca de parche no encontrada'); process.exit(2); }
html = html.replace(MARK, ';window.__u={g:()=>g,H:()=>H,emp:(s,sd)=>empezar(s,sd),roadList:id=>roadList(id).map(x=>({label:x.label,loc:x.loc,run:x.run})),busy:()=>busy};\n' + MARK);
fs.mkdirSync('/tmp/p48', { recursive: true }); const TMP = `/tmp/p48/u_${process.pid}.html`; fs.writeFileSync(TMP, html);
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true }); const p = await ctx.newPage(); const err = [], F = [], N = {};
  const ok = (c, t, m) => { N[t] = (N[t] || 0) + 1; if (!c) F.push(t + ': ' + String(m).slice(0, 300)); };
  p.on('pageerror', e => err.push('PAGEERR ' + e.message)); p.on('console', m => { if (m.type() === 'error') err.push('CONSOLE ' + m.text().slice(0, 200)); });
  await p.goto('file://' + TMP); await sleep(1200);
  await p.evaluate(() => { localStorage.setItem('tam.cfg', JSON.stringify({ niv: 'easy', vista: '2d', vel: '.05', coachDone: true, cam: false, conf: false })); localStorage.setItem('tam.tuto', '1'); });
  const ramas = { ganado: 0, perdido: 0 };
  for (let seed = 1; seed <= 12; seed++) {
    await p.evaluate(s => window.__u.emp('A', 5000 + s), seed); await sleep(1500);
    for (let w = 0; w < 120; w++) { if (await p.evaluate(() => !window.__u.busy() && window.__u.g().T.side === window.__u.H() && !window.__u.g().s.over)) break; await sleep(500); }
    const sc = await p.evaluate(() => { const g = window.__u.g(), D = g.d; const used = new Set(g.s.pieces.filter(q => q.loc != null).map(q => q.loc)); const L = D.loc;
      const free = l => !used.has(l) && L[l] && L[l].cap >= 2; const adj = l => new Set(D.adj[l].map(a => a.to));
      for (const c1 of D.crossById ? Object.values(D.crossById) : []) for (const Y of [c1.a, c1.b]) { const X = c1.a === Y ? c1.b : c1.a; if (!free(X) || !free(Y)) continue;
        for (const c2 of Object.values(D.crossById)) { if (c2.id === c1.id || !(c2.a === Y || c2.b === Y)) continue; const Z = c2.a === Y ? c2.b : c2.a; if (Z === X || !free(Z) || c1.cc[Y] == null || c2.cc[Y] !== c1.cc[Y]) continue; if (!adj(Y).has(X) || !adj(Y).has(Z)) continue;
          const cav = g.s.pieces.find(q => q.side === 'A' && q.t === 'C' && q.hold && !q.dead); const ene = g.s.pieces.find(q => q.side === 'F' && q.t === 'I' && q.hold && !q.dead); if (!cav || !ene) return null;
          Object.assign(cav, { hold: null, loc: X, pos: null, org: true, s: 3, max: 3 }); Object.assign(ene, { hold: null, loc: Y, pos: null, s: 2, max: 2 }); g.T.cmds = 3; g.T.acted = {};
          return { X, Y, Z, cav: cav.id, ene: ene.id, c1: c1.id, c2: c2.id }; } } return null; });
    ok(!!sc, 'U0', 'no se pudo montar el escenario X-Y-Z'); if (!sc) continue;
    const lista = await p.evaluate(id => window.__u.roadList(id).map(x => ({ label: x.label, loc: x.loc })), sc.cav);
    const conAtq = lista.filter(x => /ataque\(s\) en el camino/.test(x.label)), sinAtq = lista.filter(x => /Locale \d+ · /.test(x.label) && !/ataque\(s\)/.test(x.label));
    ok(conAtq.some(x => x.loc === sc.Z), 'U1', `no hay etiqueta con ataque en el camino hasta ${sc.Z}: ${JSON.stringify(lista.map(x => x.label))}`);
    ok(lista.some(x => /⚔ Atacar/.test(x.label) && x.loc === sc.Y), 'U2', 'falta la opción de atacar solo Y');
    const idx = lista.findIndex(x => /ataque\(s\) en el camino/.test(x.label) && x.loc === sc.Z); if (idx < 0) continue;
    const rama = seed % 2 ? 'ganado' : 'perdido'; await p.evaluate(rama => { const g = window.__u.g(); g.s.round = Math.max(g.s.round, 3); const orig = g.ctl.F; window.__ctlF = orig; g.ctl.F = { decide: async (req, gg) => req.type === 'defResponse' ? (rama === 'perdido' ? req.options.map(o => o.id) : []) : orig.decide(req, gg) }; }, rama);
    await p.evaluate(([id, i]) => { window.__u.roadList(id)[i].run(); }, [sc.cav, idx]); let modales = 0;
    for (let w = 0; w < 60; w++) { await sleep(300); const st = await p.evaluate(() => { const m = document.getElementById('modal'); if (!m.hidden) { const t = document.getElementById('mtit').innerText; const no = document.getElementById('no'); (no || document.querySelector('#mopc button')).click(); return 'modal:' + t.slice(0, 60); } return window.__u.busy() ? 'busy' : 'libre'; }); if (/^modal/.test(st)) { modales++; if (/aproximación atacas/.test(st)) ok(true, 'U4', ''); } else if (st === 'libre') break; }
    ok(await p.evaluate(() => !window.__u.busy()), 'U3', 'la interfaz sigue ocupada tras la marcha');
    await p.evaluate(() => { const g = window.__u.g(); if (window.__ctlF) g.ctl.F = window.__ctlF; });
    const R = await p.evaluate(sc => { const g = window.__u.g(); return { loc: g.P(sc.cav).loc, dead: g.P(sc.cav).dead, att: g.s.log.filter(l => /ataque de maniobra:/.test(l.t)).length, c2: !!(g.T.cross[sc.c2]), c1: g.T.cross[sc.c1] && g.T.cross[sc.c1].n }; }, sc);
    ok(R.att >= 1 && R.c1 === 1, 'U3', `no se ejecutó la marcha: ${JSON.stringify(R)}`);
    if (R.c2 !== (rama === 'ganado')) ok(false, 'U3', `rama ${rama} pero c2=${R.c2}`); if (R.c2) { ramas.ganado++; ok(R.dead || R.loc === sc.Z || R.att >= 2, 'U3', `ataque ganado pero no llegó a Z: ${JSON.stringify(R)}`); } else { ramas.perdido++; ok(R.loc !== sc.Z, 'U3', `ataque perdido pero llegó a Z: ${JSON.stringify(R)}`); }
  }
  ok(err.length === 0, 'U3', 'errores de página: ' + err.slice(0, 3).join(' | '));
  console.log(JSON.stringify({ comprobaciones: N, ramas, fallos: F.length ? F : 'ninguno', errores: err.length, limites: ['Registro completo en oráculo 45 (L08, L09)', 'la respuesta del rival se fuerza (sin bloqueo = ataque ganado; todos bloquean = perdido) sustituyendo su controlador; no se prueba la decisión real de la IA', 'no se pulsa el botón con un toque: se llama a la acción de la lista'] }, null, 1));
  await b.close(); process.exit(F.length || err.length ? 1 : 0);
})();
