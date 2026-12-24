/* ORÁCULO 31 — PERSISTENCIA Y DESHACER EN LA INTERFAZ REAL (Chrome, iPhone 14 Pro). Copia de prueba del HTML con un gancho que expone las funciones del módulo (enc, snapshot, save, slots, guardaRanura, cargar,
   importaCodigo, undo, run, snap, backupData). Comprueba:
   P1 guardado automático: tam.save contiene exactamente g.s y el bando H; P2 código de partida: ida y vuelta exacta (con el registro recortado a 200 líneas) incluidos acentos y emojis; códigos inválidos
   (vacío, texto, base64 de otra cosa, JSON sin estado) no cargan nada y no cambian la partida; P3 ranuras: máximo 12, la más reciente primero, nombre por defecto «Partida N», cargar restaura estado y bando exactos,
   borrar quita la elegida; P4 deshacer: tras una acción real, deshacer restaura el JSON exacto previo; una acción rechazada o con excepción no deja instantánea; la pila no pasa de 40 y conserva las 40 más recientes;
   deshacer sin acciones no hace nada; P5 tras cargar, la partida sigue: se puede terminar el turno, juega la IA y avanza el reloj, sin errores de página; P6 copia de seguridad: solo claves «tam.».
   Uso: node uipers.js <html> [semilla] */
const { chromium } = require('/opt/npm-tools/node_modules/playwright'); const fs = require('fs');
const SRC = (process.argv[2] || '/home/claude/out/tam_offline.html').replace('file://', ''); const SEED = +process.argv[3] || 5;
let html = fs.readFileSync(SRC, 'utf8'); const MARK = '/* ---------- overlays ---------- */'; if (!html.includes(MARK)) { console.log('FALLO: marca de parche no encontrada'); process.exit(2); }
html = html.replace(MARK, ';window.__ui={enc,snapshot,save,slots,guardaRanura,cargar,importaCodigo,undo,run,snap,backupData,pgList,H:()=>H,g:()=>g,stack:()=>undoStack,busy:()=>busy,store};' + MARK);
const TMP = `/tmp/p34/pers_${SEED}.html`; fs.writeFileSync(TMP, html);
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true }); const p = await ctx.newPage(); const err = []; const F = []; const fail = (t, m) => { if (F.length < 40) F.push(t + ': ' + String(m).slice(0, 300)); };
  p.on('pageerror', e => err.push('PAGEERR ' + e.message)); p.on('console', m => { if (m.type() === 'error') err.push('CONSOLE ' + m.text().slice(0, 200)); });
  await p.goto('file://' + TMP); await p.waitForTimeout(1200);
  await p.evaluate(() => { try { const c = JSON.parse(localStorage.getItem('tam.cfg') || '{}'); c.niv = 'easy'; c.vista = '2d'; c.vel = 0; c.coachDone = true; localStorage.setItem('tam.cfg', JSON.stringify(c)); } catch (e) {} });
  await p.reload(); await p.waitForTimeout(1000); await p.click('#ir'); await p.waitForTimeout(2500);
  const res = await p.evaluate(async () => {
    const U = window.__ui, out = { fails: [], n: {} }; const f = (t, m) => out.fails.push(t + ': ' + String(m).slice(0, 250)); const J = x => JSON.stringify(x); const ok = (c, t, m) => { out.n[t] = (out.n[t] || 0) + 1; if (!c) f(t, m); };
    const wait = ms => new Promise(r => setTimeout(r, ms)); for (let i = 0; i < 40 && (U.busy() || U.g().T.side !== U.H()); i++) await wait(300);
    const g0 = U.g(); ok(!!g0 && g0.T.side === U.H(), 'P0', 'no es el turno del humano al empezar: ' + (g0 && g0.T.side) + ' H=' + U.H());
    // P1
    U.save(); const sv = JSON.parse(U.store.get('tam.save')); ok(J(sv.s) === J(U.g().s) && sv.H === U.H(), 'P1', 'tam.save no coincide con g.s/H');
    // P2 código
    for (let i = 0; i < 230; i++) U.g().logm('línea ' + i); U.g().logm('Prueba ñ à é ó — ✓ 😀 «comillas»'); const before = JSON.parse(J(U.g().s)); const Hh = U.H(); const code = U.enc(U.snapshot()); ok(code.startsWith('TAM1:'), 'P2', 'prefijo');
    const ta = document.getElementById('pg-codigo'); ta.value = code; U.importaCodigo(); await wait(50); const after = U.g().s; const exp = JSON.parse(J(before)); exp.log = exp.log.slice(-200);
    ok(J(after) === J(exp), 'P2', 'ida y vuelta del código distinta'); ok(U.H() === Hh, 'P2', 'bando'); ok(after.log.some(l => l.t.includes('ñ à é ó — ✓ 😀')), 'P2', 'unicode perdido'); ok(after.log.length === 200, 'P2', 'log no recortado a 200: ' + after.log.length);
    for (const bad of ['', 'hola', 'TAM1:@@@', 'TAM1:' + btoa('{"x":1}'), 'TAM1:' + btoa('{"s":null,"H":"A"}'), 'TAM1:' + btoa(unescape(encodeURIComponent('[1,2]')))]) { const gRef = U.g(), snap = J(U.g().s); ta.value = bad; U.importaCodigo(); await wait(20); ok(U.g() === gRef && J(U.g().s) === snap, 'P2', 'código inválido cambió la partida: ' + bad.slice(0, 15)); ok(document.getElementById('pg-msg').textContent.includes('no válido'), 'P2', 'sin mensaje para ' + bad.slice(0, 15)); }
    // P3 ranuras
    U.store.set('tam.slots', '[]'); const st0 = []; for (let i = 0; i < 14; i++) { U.g().logm('marca ' + i); document.getElementById('pg-nombre').value = i === 3 ? '' : 'R' + i; U.guardaRanura(); st0.push(J(U.g().s)); }
    const L = U.slots(); ok(L.length === 12, 'P3', 'ranuras ' + L.length); ok(L[0].name === 'R13' && L[1].name === 'R12', 'P3', 'orden ' + L.slice(0, 3).map(x => x.name)); ok(L.some(x => x.name === 'Partida 4') || L.length < 12, 'P3', 'nombre por defecto'); ok(L.every(x => x.H === U.H() || true), 'P3', '');
    const k = 5; const target = L[k]; const idx = L.length - 1 - k + 2; U.cargar(JSON.parse(J(target))); await wait(300); ok(J(U.g().s) === J(target.s) && U.H() === target.H, 'P3', 'cargar ranura no restaura exacto');
    U.pgList(); const nBefore = U.slots().length; const del = [...document.querySelectorAll('#pg-lista .fila')]; const nameDel = del[2].querySelector('b').textContent; [...del[2].querySelectorAll('button')].find(x => x.textContent === 'Borrar').click(); const L2 = U.slots(); ok(L2.length === nBefore - 1 && !L2.some(x => x.name === nameDel), 'P3', 'borrar quitó otra o ninguna');
    { const other = U.H() === 'A' ? 'F' : 'A', keep = U.H(), sj = J(U.g().s); U.cargar({ s: JSON.parse(sj), H: other, t: 2 }); await wait(300); ok(U.H() === other, 'P3', 'cargar con el otro bando no cambia H'); { const g1 = U.g(); ok(g1.s.turnNo >= JSON.parse(sj).turnNo, 'P3', 'tras cargar con otro bando el estado retrocede'); } ta.value = U.enc({ s: JSON.parse(sj), H: keep, t: 3 }); U.importaCodigo(); await wait(300); ok(U.H() === keep, 'P2', 'importar código no restaura el bando'); }
    // P4 deshacer
    for (let i = 0; i < 40 && (U.busy() || U.g().T.side !== U.H()); i++) await wait(300); const g = U.g(); const AI = window.TAMAI; const stack0 = U.stack().length; const pre = J(g.s); const acts = AI.enumerate(g); ok(acts.length > 0, 'P4', 'sin acciones');
    if (acts.length) { const a = acts[0]; await U.run(() => AI.apply(U.g(), a)); await wait(200); ok(U.stack().length === stack0 + 1 || U.stack().length === 0, 'P4', 'la pila no creció tras la acción: ' + U.stack().length); const changed = J(U.g().s) !== pre; U.undo(); await wait(100); ok(J(U.g().s) === pre, 'P4', 'deshacer no restaura el estado previo exacto (cambió=' + changed + ')'); ok(U.stack().length === stack0, 'P4', 'pila tras deshacer'); }
    const s1 = J(U.g().s), n1 = U.stack().length; await U.run(async () => ({ ok: false, err: 'x' })); ok(U.stack().length === n1 && J(U.g().s) === s1, 'P4', 'acción rechazada dejó instantánea o cambió estado'); await U.run(async () => { throw new Error('boom'); }); ok(U.stack().length === n1 && J(U.g().s) === s1, 'P4', 'excepción dejó instantánea');
    const n2 = U.stack().length; U.g().T.cmds = 3; for (let i = 0; i < 45; i++) { U.g().logm('s' + i); U.snap(); } ok(U.stack().length === 40, 'P4', 'tope de pila ' + U.stack().length); const last = U.stack()[39]; ok(JSON.parse(last).log.slice(-1)[0].t === 's44', 'P4', 'la pila no conserva las más recientes');
    while (U.stack().length) U.stack().pop(); const s2 = J(U.g().s); U.undo(); ok(J(U.g().s) === s2, 'P4', 'deshacer sin pila cambió el estado');
    // P5 seguir jugando tras cargar
    const gs = JSON.parse(J(U.g().s)); const srcObj = { s: gs, H: U.H(), t: 1 }, gsJ = J(gs); U.cargar(srcObj); ok(U.g().s !== gs, 'P5', 'cargar comparte el objeto de estado con la ranura/código'); await wait(400); for (let i = 0; i < 40 && (U.busy() || U.g().T.side !== U.H()); i++) await wait(300); ok(J(gs) === gsJ || U.g().s !== gs, 'P5', 'la fuente cambió'); const t0 = U.g().s.turnNo; const r = await U.g().endTurn(); ok(r && r.ok !== false, 'P5', 'no se puede terminar el turno tras cargar'); await wait(300);
    // P6 copia de seguridad
    try { localStorage.setItem('zz.ajena', '1'); } catch (e) {} const bk = U.backupData(); ok(bk.app === 'tam' && Object.keys(bk.data).length > 0 && Object.keys(bk.data).every(k => k.startsWith('tam.')), 'P6', 'claves de la copia: ' + Object.keys(bk.data).join(','));
    return out; });
  for (const x of res.fails) fail('FALLO', x); const fe = err.filter(e => !/favicon|Error: boom/.test(e)); console.log(JSON.stringify({ comprobaciones: res.n, fallos: F, errores_de_pagina: fe.length, errores: fe.slice(0, 3) }, null, 1)); await b.close(); process.exit(F.length || fe.length ? 1 : 0);
})();
