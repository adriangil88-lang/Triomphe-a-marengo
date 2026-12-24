/* ORÁCULO DE INTERFAZ — navegador real (Chrome headless) con el tamaño del iPhone 14 Pro.
   Juega por clics aleatorios sobre la interfaz real y comprueba: errores JS, ventanas dentro de la pantalla, desbordes,
   tamaño táctil, mensajes de rechazo del motor (la UI ofreció algo ilegal), y los estados guardados cumplen los invariantes del reglamento. */
const { chromium } = require('/opt/npm-tools/node_modules/playwright'); const fs = require('fs');
const HTML = process.argv[2] || 'file:///home/claude/out/tam_offline.html'; const MODE = process.argv[3] || 'portrait2d'; const SEC = +process.argv[4] || 120; const SEED = +process.argv[5] || 7;
const VP = MODE.startsWith('land') ? { width: 852, height: 393 } : { width: 393, height: 852 };
function rng(s) { let a = s >>> 0; return () => { let t = a += 0x6D2B79F5; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
(async () => {
  const r = rng(SEED); const R = n => Math.floor(r() * n);
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: VP, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const p = await ctx.newPage(); const F = { err: [], toast: new Set(), modalOut: [], overflow: [], small: new Set(), clicks: 0, saves: [], modals: 0, turns: new Set() };
  p.on('pageerror', e => F.err.push('PAGEERR ' + e.message)); p.on('console', m => { if (m.type() === 'error') F.err.push('CONSOLE ' + m.text().slice(0, 200)); });
  await p.goto(HTML); await p.waitForTimeout(1200);
  // ajustes: nivel fácil para que la IA juegue rápido; vista 2D o 3D
  await p.evaluate(m => { try { const c = JSON.parse(localStorage.getItem('tam.cfg') || '{}'); c.niv = 'easy'; c.vista = m.includes('3d') ? '3d' : '2d'; c.vel = 0; localStorage.setItem('tam.cfg', JSON.stringify(c)); } catch (e) { } }, MODE);
  await p.reload(); await p.waitForTimeout(1000);
  await p.click('#ir'); await p.waitForTimeout(2500);
  const t0 = Date.now(); let last = '', stall = 0;
  const state = () => p.evaluate(() => ({
    modal: !document.getElementById('modal').hidden, tuto: [...document.querySelectorAll('button')].some(x => x.offsetParent && /^Saltar$/.test(x.textContent.trim())),
    msg: (document.getElementById('msg') || {}).textContent || '', over: /fin de la partida|victoria|desmoraliz/i.test((document.getElementById('msg') || {}).textContent || ''),
    acts: [...document.querySelectorAll('#acts button')].length, dests: document.querySelectorAll('[data-dest]').length,
    sw: document.documentElement.scrollWidth, iw: innerWidth, toasts: [...document.querySelectorAll('#toasts *')].map(e => e.textContent.trim()).filter(Boolean).join(' || ')
  }));
  const audit = async () => {
    const o = await p.evaluate(() => {
      const out = { modalOut: null, small: [] };
      const m = document.getElementById('modal'); if (m && !m.hidden) { const c = m.querySelector('*[id=mopc]') ? document.getElementById('mopc').parentElement : m; const q = c.getBoundingClientRect(); if (q.left < -1 || q.top < -1 || q.right > innerWidth + 1 || q.bottom > innerHeight + 1) out.modalOut = [Math.round(q.left), Math.round(q.top), Math.round(q.right), Math.round(q.bottom), innerWidth, innerHeight]; }
      for (const e of document.querySelectorAll('button')) { if (!e.offsetParent) continue; const q = e.getBoundingClientRect(); if (q.width > 0 && Math.min(q.width, q.height) < 30) out.small.push((e.id || e.textContent.trim().slice(0, 12)) + ':' + Math.round(q.width) + 'x' + Math.round(q.height)); }
      return out;
    }); if (o.modalOut) F.modalOut.push(o.modalOut.join(',')); for (const s of o.small) F.small.add(s);
  };
  const snapSave = async () => { const s = await p.evaluate(() => localStorage.getItem('tam.save')); if (s && s !== F.lastSave) { F.lastSave = s; F.saves.push(s); } };
  while ((Date.now() - t0) / 1000 < SEC) {
    const S = await state(); await audit();
    if (S.toasts) for (const t of S.toasts.split(' || ')) F.toast.add(t.slice(0, 160));
    if (S.sw > S.iw + 1) F.overflow.push(S.sw + '>' + S.iw);
    const key = S.msg + '|' + S.acts + '|' + S.dests + '|' + S.modal; stall = key === last ? stall + 1 : 0; last = key;
    if (/fin de la partida|ha ganado|victoria/i.test(S.msg) && !S.modal) { F.ended = S.msg.slice(0, 120); break; }
    try {
      const tab = async name => { await p.locator('button:visible', { hasText: name }).first().click({ timeout: 800, force: true }).catch(() => { }); };
      const cardOpen = await p.evaluate(() => ['zcard', 'zloc'].some(id => { const e = document.getElementById(id); return e && !e.hidden && e.offsetParent; }));
      if (S.tuto) { await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && /^Saltar$/.test(x.textContent.trim())); b && b.click(); }); }
      else if (S.modal) { F.modals++; const n = await p.locator('#mopc button').count(); if (n) await p.locator('#mopc button').nth(R(n)).click({ timeout: 1500, force: true }); else await p.evaluate(() => { document.getElementById('modal').hidden = true; }); }
      else if (cardOpen) { await p.evaluate(() => { for (const id of ['zcard', 'zloc']) { const e = document.getElementById(id); if (e && !e.hidden) { const b = [...e.querySelectorAll('button')].find(x => /Cerrar|✕|×/.test(x.textContent)); b && b.click(); } } }); }
      else if (/Tu turno/.test(S.msg) || stall > 3) {
        const roll = r();
        if (stall > 10 || roll < 0.05) { await p.click('#bfin', { timeout: 1500 }).catch(() => { }); }
        else if (S.dests && roll < 0.55) { await p.locator('[data-dest]').nth(R(S.dests)).click({ timeout: 1500, force: true }); }
        else if (S.acts && roll < 0.8) { await tab('Acción'); const k = await p.locator('#acts button:visible').count(); if (k) await p.locator('#acts button:visible').nth(R(k)).click({ timeout: 1500, force: true }); }
        else if (roll < 0.9) { await tab('Refuerzos'); const n = await p.locator('.chip2[data-pid]:visible').count(); if (n) await p.locator('.chip2[data-pid]:visible').nth(R(n)).click({ timeout: 1500, force: true }); }
        else { const n = await p.locator('g.pcA[data-pid]:visible').count(); if (n) await p.locator('g.pcA[data-pid]:visible').nth(R(n)).click({ timeout: 1500, force: true }); else { await tab('Refuerzos'); const m = await p.locator('.chip2[data-pid]:visible').count(); if (m) await p.locator('.chip2[data-pid]:visible').nth(R(m)).click({ timeout: 1500, force: true }); } }
        F.clicks++;
      } else { await p.waitForTimeout(400); }
    } catch (e) { F.err.push('CLICK ' + String(e.message).split('\n')[0].slice(0, 120)); }
    await p.waitForTimeout(120); await snapSave();
  }
  await p.screenshot({ path: `ui_${MODE}.png` });
  F.toast = [...F.toast]; F.small = [...F.small]; F.saveCount = F.saves.length; fs.writeFileSync(`ui_saves_${MODE}.json`, JSON.stringify(F.saves)); delete F.saves; delete F.lastSave; F.modalOut = [...new Set(F.modalOut)].slice(0, 10); F.err = [...new Set(F.err)].slice(0, 15);
  console.log(JSON.stringify(F, null, 1)); await b.close();
})();
