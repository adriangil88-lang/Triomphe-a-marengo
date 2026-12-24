/* ORÁCULO DE INTERFAZ — pantallas estáticas: título, tutorial (todos los pasos), reglas, partidas, ajustes, entrenar, online, PDFs.
   Para cada pantalla y orientación: sin errores JS, sin desborde horizontal, contenido de ventanas dentro de la pantalla, botones ≥ 30 px, y norma de carátula. */
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const HTML = process.argv[2] || 'file:///home/claude/out/tam_offline.html';
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }); const out = { fallos: [], pantallas: 0, normas: {} };
  for (const [name, vp] of [['vertical', { width: 393, height: 852 }], ['horizontal', { width: 852, height: 393 }], ['ipad', { width: 820, height: 1180 }]]) {
    const ctx = await b.newContext({ viewport: vp, isMobile: name !== 'ipad', hasTouch: true }); const p = await ctx.newPage(); const errs = [];
    p.on('pageerror', e => errs.push('PAGEERR ' + e.message)); p.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text().slice(0, 150)); });
    await p.goto(HTML); await p.waitForTimeout(1200);
    const check = async tag => {
      out.pantallas++;
      const r = await p.evaluate(() => {
        const bad = []; const iw = innerWidth, ih = innerHeight;
        if (document.documentElement.scrollWidth > iw + 1) bad.push('desborde horizontal ' + document.documentElement.scrollWidth + '>' + iw);
        for (const e of document.querySelectorAll('button,select,input,a')) { if (!e.offsetParent) continue; const lb = e.closest('label'); const q = (e.type==='checkbox'&&lb? lb : e).getBoundingClientRect(); if (q.width > 0 && Math.min(q.width, q.height) < 30) bad.push('pequeño ' + (e.id || e.textContent.trim().slice(0, 14)) + ' ' + Math.round(q.width) + 'x' + Math.round(q.height)); if (q.right > iw + 1 || q.left < -1) bad.push('fuera ' + (e.id || e.textContent.trim().slice(0, 14))); }
        for (const id of ['modal', 'tuto', 'reglas', 'partidas', 'ajustes', 'train', 'online', 'docs', 'zcard', 'zloc']) { const e = document.getElementById(id); if (!e || e.hidden || !e.offsetParent) continue; const c = e.firstElementChild || e; const q = c.getBoundingClientRect(); if (q.left < -1 || q.right > iw + 1 || q.top < -1 || q.bottom > ih + 1) { const sc = c.scrollHeight > c.clientHeight && getComputedStyle(c).overflowY !== 'visible'; if (!sc) bad.push(`ventana #${id} fuera de pantalla [${Math.round(q.left)},${Math.round(q.top)},${Math.round(q.right)},${Math.round(q.bottom)}] en ${iw}x${ih}`); } }
        return bad;
      });
      for (const x of r) out.fallos.push(`${name}/${tag}: ${x}`);
    };
    await check('título');
    // norma de carátula (portada visual con arte del juego) en el menú principal
    const cover = await p.evaluate(() => { const els = [...document.querySelectorAll('img,canvas,svg')].filter(e => e.getClientRects().length); return els.some(e => { const q = e.getBoundingClientRect(); return q.width >= Math.min(innerWidth * 0.6, 300) && q.height >= 100; }); });
    out.normas['carátula-' + name] = cover;
    for (const t of ['Cómo se juega', 'Reglas en breve', 'Partida online', 'Entrenar la IA', 'Importar', 'Reglamento y hojas']) {
      const btn = p.locator('button:visible', { hasText: t }).first(); if (!(await btn.count())) { out.fallos.push(`${name}: falta botón ${t}`); continue; }
      await btn.click({ timeout: 2000 }).catch(e => out.fallos.push(`${name}: no se pudo abrir ${t}`)); await p.waitForTimeout(500); await check(t);
      if (t === 'Cómo se juega') for (let i = 0; i < 6; i++) { const n = p.locator('button:visible', { hasText: /^Siguiente$/ }).first(); if (await n.count()) { await n.click({ timeout: 800 }).catch(() => { }); await p.waitForTimeout(250); await check('tutorial paso ' + (i + 2)); } }
      // cerrar: botón Cerrar/Volver/✕ visible o Escape
      await p.evaluate(() => { for (const x of document.querySelectorAll('button')) if (x.offsetParent && /^(Cerrar|Volver|✕|×|Saltar|Listo)$/.test(x.textContent.trim())) { x.click(); return; } }); await p.keyboard.press('Escape'); await p.waitForTimeout(250);
    }
    for (const e of [...new Set(errs)]) out.fallos.push(`${name}: ${e}`); await ctx.close();
  }
  out.fallos = [...new Set(out.fallos)]; console.log(JSON.stringify(out, null, 1)); await b.close();
})();
