/* ORÁCULO 44 — PRUEBA VISUAL DE VENTANAS en la interfaz real (Chrome; móvil vertical 393×852, móvil horizontal 852×393, móvil pequeño 360×640, tablet 1024×768 y 768×1024).
   W1 la página no se desborda en horizontal (menú y partida) y no hay errores de consola ni de página en toda la prueba;
   W2 cada ventana (tutorial, reglas, partidas, ajustes, entrenamiento, partida en línea, decisión con 10 opciones largas, ficha grande, listado de locale) cabe en la pantalla: tarjeta dentro del viewport, sin desbordamiento horizontal
      interno y todo texto visible dentro de la tarjeta (si la altura sobra, la tarjeta se desplaza por dentro: scrollHeight ≥ clientHeight y overflow auto);
   W3 arrastre con toques reales (CDP): arrastrar por el título mueve la tarjeta exactamente (dx,dy) mientras quepa; un arrastre más allá del borde la deja dentro de la pantalla; arrastrar desde un botón no la mueve; al reabrir vuelve al centro;
   W4 dados: el juego no tiene tiradas (reglamento: «roll dice, none»); se comprueba que no existe ningún elemento de dados en la interfaz (límite declarado abajo).
   Límites declarados (imprimidos): no se mide en dispositivo real (iPhone/iPad) sino en Chrome de escritorio emulando tamaño y toque; no se miden gestos táctiles sobre el mapa (lo hace el oráculo 40), ni rendimiento/fluidez, ni el teclado virtual,
   ni la barra del navegador de iOS ni el área segura real (notch); la decisión de combate real de una partida no se abre aquí: se mide con una decisión sintética de peor caso (10 opciones largas); los textos se miden por geometría, no se leen.
   Uso: node uiventanas.js <html> */
const { chromium } = require('/opt/npm-tools/node_modules/playwright'); const fs = require('fs');
const SRC = (process.argv[2] || '/home/claude/out/tam_offline.html').replace('file://', '');
let html = fs.readFileSync(SRC, 'utf8'); const MARK = '/* ---------- overlays ---------- */'; if (!html.includes(MARK)) { console.log('FALLO: marca de parche no encontrada'); process.exit(2); }
html = html.replace(MARK, ';window.__v={g:()=>g,H:()=>H,emp:(s,sd)=>empezar(s,sd),showCard:id=>showCard(id),showLoc:id=>showLoc(id),modal:(f)=>modal(f)};\n' + MARK);
const TMP = `/tmp/p47/v_${process.pid}.html`; fs.writeFileSync(TMP, html);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const VIEWS = [['móvil vertical', 393, 852, true], ['móvil horizontal', 852, 393, true], ['móvil pequeño', 360, 640, true], ['tablet horizontal', 1024, 768, true], ['tablet vertical', 768, 1024, true]];
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const F = [], N = {}, err = []; const ok = (c, t, m) => { N[t] = (N[t] || 0) + 1; if (!c) F.push(t + ': ' + String(m).slice(0, 300)); };
  for (const [name, w, h, touch] of VIEWS) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, isMobile: true, hasTouch: touch }); const p = await ctx.newPage();
    p.on('pageerror', e => err.push(name + ' PAGEERR ' + e.message)); p.on('console', m => { if (m.type() === 'error') err.push(name + ' CONSOLE ' + m.text().slice(0, 200)); });
    const cdp = await ctx.newCDPSession(p); const T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y]) => ({ x, y, id: 0, radiusX: 1, radiusY: 1, force: 1 })) });
    await p.goto('file://' + TMP); await sleep(1200);
    await p.evaluate(() => { localStorage.setItem('tam.cfg', JSON.stringify({ niv: 'easy', vista: '2d', vel: '.05', coachDone: true, cam: false, conf: false })); localStorage.setItem('tam.tuto', '1'); });
    const noH = async tag => { const r = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, bw: document.body.scrollWidth, iw: innerWidth })); ok(r.sw <= r.iw + 1 && r.bw <= r.iw + 1, 'W1', `${name} ${tag}: scrollWidth ${r.sw}/${r.bw} > ${r.iw}`); };
    await noH('menú');
    const geom = id => p.evaluate(id => { const o = document.getElementById(id), c = o.querySelector('.card'); if (!c || o.hidden) return null; const cr = c.getBoundingClientRect(), W = innerWidth, H = innerHeight;
      const bad = []; const els = c.querySelectorAll('*'); for (const e of els) { const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden') continue; let hasText = false; for (const n of e.childNodes) if (n.nodeType === 3 && n.textContent.trim()) hasText = true; if (!hasText) continue;
        // un texto dentro de un contenedor con desplazamiento propio solo se mide en horizontal
        const r = e.getBoundingClientRect(); if (r.width === 0 || r.height === 0) continue; if (r.right > cr.right + 1.5 || r.left < cr.left - 1.5) bad.push((e.id || e.tagName) + ':' + Math.round(r.left) + '-' + Math.round(r.right)); }
      return { l: cr.left, t: cr.top, r: cr.right, b: cr.bottom, w: cr.width, h: cr.height, W, H, sx: c.scrollWidth - c.clientWidth, ov: getComputedStyle(c).overflowY, sh: c.scrollHeight - c.clientHeight, bad }; }, id);
    const fits = async (id, tag) => { const g = await geom(id); ok(!!g, 'W2', `${name} ${tag}: no se abrió`); if (!g) return; const e = 1.5;
      ok(g.l >= -e && g.t >= -e && g.r <= g.W + e && g.b <= g.H + e, 'W2', `${name} ${tag}: tarjeta fuera de pantalla ${Math.round(g.l)},${Math.round(g.t)}-${Math.round(g.r)},${Math.round(g.b)} en ${g.W}×${g.H}`);
      ok(g.sx <= 1, 'W2', `${name} ${tag}: desbordamiento horizontal interno ${g.sx}`); ok(g.bad.length === 0, 'W2', `${name} ${tag}: texto fuera de la tarjeta ${g.bad.slice(0, 3)}`);
      if (g.sh > 1) ok(['auto', 'scroll'].includes(g.ov), 'W2', `${name} ${tag}: contenido más alto que la tarjeta sin desplazamiento (${g.ov})`); };
    const drag = async (id, tag) => { const g = await geom(id); if (!g) return; const hx = await p.evaluate(id => { const c = document.getElementById(id).querySelector('.card'); const h = c.querySelector('h2') || c.firstElementChild; const r = h.getBoundingClientRect(); return [r.left + Math.min(20, r.width / 3), r.top + r.height / 2]; }, id);
      const tr = () => p.evaluate(id => { const r = document.getElementById(id).querySelector('.card').getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }, id);
      const r0 = await tr(); const room = [Math.min(30, g.W - r0[2]), Math.min(20, g.H - r0[3])]; const dx = room[0] > 1 ? room[0] : -Math.min(30, r0[0]), dy = room[1] > 1 ? room[1] : -Math.min(20, r0[1]);
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) { ok(true, 'W3', ''); } else {
        await T('touchStart', [[hx[0], hx[1]]]); for (let i = 1; i <= 6; i++) { await sleep(20); await T('touchMove', [[hx[0] + dx * i / 6, hx[1] + dy * i / 6]]); } await T('touchEnd', []); await sleep(80);
        const r1 = await tr(); ok(Math.abs(r1[0] - r0[0] - dx) <= 1.5 && Math.abs(r1[1] - r0[1] - dy) <= 1.5, 'W3', `${name} ${tag}: arrastre (${dx},${dy}) movió (${Math.round(r1[0] - r0[0])},${Math.round(r1[1] - r0[1])})`); }
      // más allá del borde: queda dentro
      const hx2 = await p.evaluate(id => { const c = document.getElementById(id).querySelector('.card'); const h = c.querySelector('h2') || c.firstElementChild; const r = h.getBoundingClientRect(); return [r.left + Math.min(20, r.width / 3), r.top + r.height / 2]; }, id);
      await T('touchStart', [[hx2[0], hx2[1]]]); for (let i = 1; i <= 6; i++) { await sleep(20); await T('touchMove', [[hx2[0] + 900 * i / 6, hx2[1] + 900 * i / 6]]); } await T('touchEnd', []); await sleep(80);
      const r2 = await tr(); ok(r2[2] <= g.W + 1.5 && r2[3] <= g.H + 1.5 && r2[0] >= -1.5 && r2[1] >= -1.5 || g.h > g.H || g.w > g.W, 'W3', `${name} ${tag}: tras arrastrar fuera la tarjeta salió de pantalla ${r2.map(Math.round)}`);
      // desde un botón no se mueve
      const bt = await p.evaluate(id => { const c = document.getElementById(id).querySelector('.card'); const b = c.querySelector('button'); if (!b) return null; const r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, id);
      if (bt && bt[0] > 0 && bt[1] > 0 && bt[0] < g.W && bt[1] < g.H) { const q0 = await tr(); await T('touchStart', [[bt[0], bt[1]]]); for (let i = 1; i <= 4; i++) { await sleep(20); await T('touchMove', [[bt[0] - 8 * i, bt[1] - 8 * i]]); } await T('touchEnd', []); await sleep(80); const q1 = await tr(); ok(Math.abs(q1[0] - q0[0]) <= 1 && Math.abs(q1[1] - q0[1]) <= 1, 'W3', `${name} ${tag}: arrastrar desde un botón movió la tarjeta`); } };
    const reopens = async (id, close, open, tag) => { await p.evaluate(close); await sleep(60); await p.evaluate(open); await sleep(120); const t = await p.evaluate(id => document.getElementById(id).querySelector('.card').style.transform, id); ok(t === '' || /translate\(0px, ?0px\)/.test(t), 'W3', `${name} ${tag}: al reabrir no vuelve al centro (${t})`); };
    const O = { tutorial: ['tuto', "TAM.tuto()", "TAM.tuto(false)"], reglas: ['reglas', "TAM.reglas()", "TAM.reglas(false)"], partidas: ['partidas', "TAM.partidas()", "TAM.partidas(false)"], ajustes: ['ajustes', "TAM.ajustes()", "TAM.ajustes(false)"], entrenamiento: ['train', "TAM.trainPanel(true)", "TAM.trainPanel(false)"], 'en línea': ['online', "TAM.olPanel(true)", "TAM.olPanel(false)"] };
    for (const [tag, [id, open, close]] of Object.entries(O)) { await p.evaluate(open); await sleep(150); await fits(id, tag); await drag(id, tag); await reopens(id, close, open, tag); await p.evaluate(close); await sleep(60); }
    // decisión sintética de peor caso
    await p.evaluate(() => { window.__mres = null; window.__v.modal((t, c, done) => { t.innerHTML = 'Elige qué hacer con la pieza <b>Infantería austriaca 3</b> en una situación con un enunciado deliberadamente largo para forzar varias líneas en la tarjeta de decisión y comprobar el ajuste'; for (let i = 0; i < 10; i++) { const bt = document.createElement('button'); bt.textContent = 'Opción ' + (i + 1) + ': mover desde Marengo por la carretera hasta Spinetta Marengo y atacar con todas las piezas disponibles'; bt.onclick = () => done(i); c.appendChild(bt); } }).then(v => { window.__mres = v; }); }); await sleep(150);
    await fits('modal', 'decisión (10 opciones)'); await drag('modal', 'decisión'); await p.evaluate(() => document.querySelector('#mopc button').click()); await sleep(100); ok((await p.evaluate(() => window.__mres)) === 0, 'W3', `${name}: botón de la decisión no responde tras arrastrar`);
    // partida: ficha grande y listado
    await p.evaluate(() => window.__v.emp('A', 4242)); await sleep(2500); if (await p.evaluate(() => !!document.getElementById('tuto') && !document.getElementById('tuto').hidden)) await p.evaluate(() => TAM.tuto(false));
    await p.evaluate(() => { for (const id of ['zcard', 'zloc']) document.getElementById(id).hidden = true; }); await noH('partida');
    const ids = await p.evaluate(() => { const g = window.__v.g(); const a = []; for (const s of ['A', 'F']) for (const pc of g.s.pieces) if (pc.side === s && !pc.dead && pc.loc != null) a.push([pc.id, pc.loc]); return a; });
    ok(ids.length > 0, 'W2', `${name}: sin piezas`);
    for (const [pid, loc] of [ids[0], ids[ids.length - 1]]) { await p.evaluate(id => window.__v.showCard(id), pid); await sleep(250); await fits('zcard', 'ficha grande ' + pid); await drag('zcard', 'ficha ' + pid); await p.evaluate(() => TAM.zcClose()); await sleep(60);
      await p.evaluate(l => window.__v.showLoc(l), loc); await sleep(250); await fits('zloc', 'locale ' + loc); await drag('zloc', 'locale ' + loc); await p.evaluate(() => TAM.zlClose()); await sleep(60); }
    // W4 dados
    const dice = await p.evaluate(() => /dado|dice|tirada/i.test(document.body.innerText) || !!document.querySelector('[class*=dice],[id*=dice],[class*=dado],[id*=dado]')); ok(!dice, 'W4', `${name}: hay elementos de dados en un juego sin dados`);
    await ctx.close();
  }
  ok(err.length === 0, 'W1', 'errores de consola/página: ' + err.slice(0, 3).join(' | '));
  console.log(JSON.stringify({ vistas: VIEWS.map(v => v[0]), comprobaciones: N, fallos: F.length ? F : 'ninguno', errores_consola: err.length, limites: ['no se mide en dispositivo real (iPhone/iPad), solo Chrome de escritorio emulando tamaño y toque', 'gestos táctiles del mapa: oráculo 40; aquí solo el arrastre de ventanas', 'sin medir rendimiento/fluidez, teclado virtual, barra de iOS ni área segura real (notch)', 'el juego no tiene dados (reglamento «roll dice, none»): solo se comprueba que no hay elementos de dados', 'la decisión de combate real no se abre; se mide con una decisión sintética de peor caso', 'los textos se miden por geometría, no se leen'] }, null, 1));
  await b.close(); process.exit(F.length || err.length ? 1 : 0);
})();
