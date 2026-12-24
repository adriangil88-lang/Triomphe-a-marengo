/* ORÁCULO 33 — COPIA DE SEGURIDAD EN LA INTERFAZ REAL (Chrome, iPhone 14 Pro), sin ganchos: usa la página tal cual, los botones de Ajustes,
   la descarga real y el selector de archivos real. Comprueba:
   B1 exportar: nombre «marengo-copia-AAAA-MM-DD.json» con la fecha de hoy, JSON {app:'tam',v:1,t,data}; data contiene exactamente las claves «tam.*» de localStorage (con valores idénticos, incluidos unicode y 300 KB) y ninguna otra;
   B2 importar (ida y vuelta): con el almacén vaciado, importar el archivo restaura todas las claves (localStorage e IndexedDB), recarga la página y no deja errores;
   B3 archivos no válidos (no JSON, otra app, sin data, vacío, null, lista): no cambian nada, no recargan y avisan «No se pudo importar»; B4 selector sin archivo: no hace nada;
   B5 archivo mixto: solo se restauran claves que empiezan por «tam.» (sensibles a mayúsculas) y el aviso cuenta exactamente esas;
   B6 espejo IndexedDB: con localStorage vacío y IndexedDB lleno la página restaura una sola vez (sin bucle); con localStorage lleno el espejo se actualiza con lo que hay en localStorage.
   Uso: node uicopia.js <html> */
const { chromium } = require('/opt/npm-tools/node_modules/playwright'); const fs = require('fs');
const SRC = (process.argv[2] || '/home/claude/out/tam_offline.html').replace('file://', '');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, acceptDownloads: true }); const p = await ctx.newPage();
  const err = [], F = [], N = {}; const fail = (t, m) => F.push(t + ': ' + String(m).slice(0, 250)); const ok = (c, t, m) => { N[t] = (N[t] || 0) + 1; if (!c) fail(t, m); };
  p.on('pageerror', e => err.push('PAGEERR ' + e.message)); p.on('console', m => { if (m.type() === 'error') err.push('CONSOLE ' + m.text().slice(0, 200)); });
  const URL = 'file://' + SRC; const sleep = ms => new Promise(r => setTimeout(r, ms));
  const ls = () => p.evaluate(() => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return o; });
  const idbAll = () => p.evaluate(() => new Promise(res => { const r = indexedDB.open('tam-mirror', 1); r.onsuccess = () => { const db = r.result, o = {}; const q = db.transaction('kv', 'readonly').objectStore('kv').openCursor(); q.onsuccess = () => { const c = q.result; if (c) { o[c.key] = c.value; c.continue(); } else { db.close(); res(o); } }; }; r.onerror = () => res(null); }));
  const idbClear = () => p.evaluate(() => new Promise(res => { const r = indexedDB.open('tam-mirror', 1); r.onsuccess = () => { const db = r.result; const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').clear(); tx.oncomplete = () => { db.close(); res(1); }; }; r.onerror = () => res(0); }));
  const openSet = async () => { await p.evaluate(() => window.TAM.ajustes()); await sleep(400); };
  const J = JSON.stringify; const tamOnly = o => Object.fromEntries(Object.entries(o).filter(([k]) => k.indexOf('tam.') === 0));
  await p.goto(URL); await sleep(1200);
  await p.evaluate(() => { try { const c = JSON.parse(localStorage.getItem('tam.cfg') || '{}'); c.niv = 'easy'; c.vista = '2d'; c.vel = 0; c.coachDone = true; localStorage.setItem('tam.cfg', JSON.stringify(c)); localStorage.setItem('tam.tuto', '1'); } catch (e) {} });
  await p.reload(); await sleep(1000); await p.click('#ir'); await sleep(2500);
  const BIG = 'x'.repeat(300000) + 'ñ✓😀';
  await p.evaluate(b => { localStorage.setItem('tam.prueba1', 'Prueba ñ à é ó — ✓ 😀 «comillas» "q" \\n'); localStorage.setItem('tam.grande', b); localStorage.setItem('otra.clave', 'ajena'); localStorage.setItem('TAM.mayus', 'no'); localStorage.setItem('xtam.a', 'no'); localStorage.setItem('tam.vacio', ''); }, BIG);
  // B1
  await openSet(); const [dl] = await Promise.all([p.waitForEvent('download'), p.click('text=⬇ Exportar copia')]);
  const nm = dl.suggestedFilename(); const hoy = new Date().toISOString().slice(0, 10); ok(nm === 'marengo-copia-' + hoy + '.json', 'B1', 'nombre ' + nm);
  const path = '/tmp/p36/copia.json'; await dl.saveAs(path); const raw = fs.readFileSync(path, 'utf8'); let o = null; try { o = JSON.parse(raw); } catch (e) { fail('B1', 'no es JSON'); }
  const lsNow = await ls(); const expect = tamOnly(lsNow);
  if (o) { ok(o.app === 'tam' && o.v === 1 && typeof o.t === 'number' && Math.abs(Date.now() - o.t) < 120000, 'B1', 'cabecera ' + J({ a: o.app, v: o.v, t: o.t })); ok(J(Object.keys(o.data).sort()) === J(Object.keys(expect).sort()), 'B1', 'claves distintas: ' + J(Object.keys(o.data).sort()) + ' vs ' + J(Object.keys(expect).sort()));
    for (const k in expect) ok(o.data[k] === expect[k], 'B1', 'valor distinto en ' + k); ok(!('otra.clave' in o.data) && !('TAM.mayus' in o.data) && !('xtam.a' in o.data), 'B1', 'clave ajena exportada'); ok(o.data['tam.vacio'] === '' && o.data['tam.grande'] === BIG, 'B1', 'vacío/grande'); }
  const toastTxt = () => p.evaluate(() => document.body.innerText);
  ok((await toastTxt()).includes('Copia de seguridad generada'), 'B1', 'sin aviso de copia generada');
  // B2: vaciar todo y restaurar
  const importar = async (fileObj, esperaRecarga) => { await openSet(); const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('text=⬆ Importar copia')]); await p.evaluate(() => { window.__marca = 1; }); const nav = esperaRecarga ? p.waitForEvent('load', { timeout: 15000 }).then(() => 1, () => 0) : Promise.resolve(0); await fc.setFiles(fileObj); const rec = await nav; if (!esperaRecarga) await sleep(1800); else await sleep(1500); return rec; };
  await p.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.indexOf('tam.') === 0) localStorage.removeItem(k); try { sessionStorage.setItem('tam.rest', '1'); } catch (e) {} }); await idbClear();
  ok(!Object.keys(await ls()).some(k => k.indexOf('tam.') === 0), 'B2', 'no se vació');
  const rec = await importar(path, true); ok(rec === 1, 'B2', 'no recargó tras importar'); await sleep(2500);
  const after = await ls(); for (const k in expect) { if (k === 'tam.save') continue; ok(after[k] === expect[k], 'B2', 'clave no restaurada: ' + k); } ok(after['otra.clave'] === 'ajena', 'B2', 'tocó clave ajena');
  const idbA = await idbAll(); for (const k in expect) { if (k === 'tam.save') continue; ok(idbA && idbA[k] === expect[k], 'B2', 'espejo IndexedDB sin ' + k); }
  // B3 inválidos
  await p.click('#ir').catch(() => {}); await sleep(1500); const snapLS = J(await ls());
  const malos = [['no_json', 'esto no es json'], ['otra_app', J({ app: 'otra', v: 1, data: { 'tam.x': '1' } })], ['sin_data', J({ app: 'tam', v: 1 })], ['vacio', ''], ['nulo', 'null'], ['lista', '[1,2,3]'], ['objeto_vacio', '{}'], ['data_nulo', J({ app: 'tam', data: null })], ['app_mayus', J({ app: 'TAM', data: { 'tam.x': '1' } })]];
  for (const [nmB, txt] of malos) { await p.evaluate(() => { window.__marca = 0; }); const rr = await importar({ name: nmB + '.json', mimeType: 'application/json', buffer: Buffer.from(txt) }, false); const mk = await p.evaluate(() => window.__marca); ok(mk === 1, 'B3', nmB + ': recargó la página'); ok(J(await ls()) === snapLS, 'B3', nmB + ': cambió el almacén'); ok((await toastTxt()).includes('No se pudo importar'), 'B3', nmB + ': sin aviso'); await sleep(4600); }
  // B4 sin archivo
  { await openSet(); const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('text=⬆ Importar copia')]); await p.evaluate(() => { window.__marca = 1; }); await fc.setFiles([]); await sleep(1500); ok((await p.evaluate(() => window.__marca)) === 1 && J(await ls()) === snapLS, 'B4', 'cambió algo sin archivo'); ok(!(await toastTxt()).includes('No se pudo importar'), 'B4', 'cancelar el selector muestra un error'); await sleep(4600); }
  // B5 mixto
  { const data = { 'tam.m1': 'uno', 'tam.m2': 'dos ñ😀', 'TAM.m3': 'no', 'xtam.m4': 'no', 'evil': 'no', 'tam.': 'solo prefijo', 'tam.cfg': (await ls())['tam.cfg'] }; const pre = await ls(); const rr = await importar({ name: 'mixto.json', mimeType: 'application/json', buffer: Buffer.from(J({ app: 'tam', v: 1, t: 1, data })) }, true);
    ok(rr === 1, 'B5', 'no recargó'); await sleep(2500); const a2 = await ls(); ok(a2['tam.m1'] === 'uno' && a2['tam.m2'] === 'dos ñ😀' && a2['tam.'] === 'solo prefijo', 'B5', 'claves tam.* no restauradas'); ok(!('TAM.m3' in a2) && !('xtam.m4' in a2) && !('evil' in a2), 'B5', 'restauró claves ajenas'); ok(a2['otra.clave'] === 'ajena', 'B5', 'tocó clave ajena'); }
  // aviso con el recuento exacto: nueva importación sin esperar la recarga
  { await p.click('#ir').catch(() => {}); await sleep(1200); await openSet(); const data = { 'tam.c1': '1', 'tam.c2': '2', 'tam.c3': '3', 'z': '9' }; const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('text=⬆ Importar copia')]); await fc.setFiles({ name: 'c.json', mimeType: 'application/json', buffer: Buffer.from(J({ app: 'tam', data })) }); await p.waitForFunction(() => document.body.innerText.includes('datos restaurados'), null, { timeout: 5000 }).catch(() => {}); const tx = await toastTxt(); ok(/\b3 datos restaurados/.test(tx), 'B5', 'recuento del aviso: ' + (tx.match(/\d+ datos restaurados/) || ['ninguno'])[0]); await sleep(3000); }
  // B6 espejo
  { await p.evaluate(() => { try { sessionStorage.removeItem('tam.rest'); } catch (e) {} }); const A = tamOnly(await ls()); await sleep(300); const idb0 = await idbAll(); ok(idb0 && Object.keys(A).filter(k => k !== 'tam.save').every(k => idb0[k] === A[k]), 'B6', 'espejo desfasado antes de vaciar');
    await p.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.indexOf('tam.') === 0) localStorage.removeItem(k); try { sessionStorage.removeItem('tam.rest'); } catch (e) {} });
    await p.reload(); await sleep(3500); const R = tamOnly(await ls()); for (const k in A) { if (k === 'tam.save') continue; ok(R[k] === A[k], 'B6', 'espejo no restauró ' + k); }
    ok(await p.evaluate(() => sessionStorage.getItem('tam.rest')) === '1', 'B6', 'sin marca anti-bucle');
    // sin bucle: vaciar solo localStorage con la marca puesta -> no restaura
    await p.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.indexOf('tam.') === 0) localStorage.removeItem(k); }); await p.reload(); await sleep(3000); const R2 = tamOnly(await ls()); ok(!('tam.prueba1' in R2), 'B6', 'restauró con la marca anti-bucle puesta (bucle posible)');
    // solo tam.cfg presente: no cuenta como almacén vacío, no se restaura desde el espejo
    await p.evaluate(() => { const c = localStorage.getItem('tam.cfg'); for (const k of Object.keys(localStorage)) if (k.indexOf('tam.') === 0) localStorage.removeItem(k); localStorage.setItem('tam.cfg', c || '{}'); try { sessionStorage.removeItem('tam.rest'); } catch (e) {} }); await idbClear(); await p.evaluate(() => new Promise(res => { const r = indexedDB.open('tam-mirror', 1); r.onsuccess = () => { const db = r.result; const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').put('espejo', 'tam.prueba1'); tx.oncomplete = () => { db.close(); res(1); }; }; }));
    await p.reload(); await sleep(3000); ok(!('tam.prueba1' in tamOnly(await ls())), 'B6', 'restauró desde el espejo con tam.cfg presente');
    // localStorage lleno: actualiza el espejo con localStorage
    await p.evaluate(() => { try { sessionStorage.removeItem('tam.rest'); } catch (e) {} localStorage.setItem('tam.cfg', JSON.stringify({ niv: 'easy', vista: '2d', vel: 0, coachDone: true, marcaB6: 7 })); localStorage.setItem('tam.tuto', '1'); }); await p.reload(); await sleep(3000);
    const l3 = await ls(), i3 = await idbAll(); ok(l3['tam.cfg'] && l3['tam.cfg'].includes('marcaB6') && i3['tam.cfg'] === l3['tam.cfg'], 'B6', 'el espejo no se actualizó con localStorage'); }
  console.log(J({ comprobaciones: N, fallos: F, errores_de_pagina: err.length, errores: err.slice(0, 6), limites: ['valores no cadena en el archivo (número, null, objeto) no se prueban: una copia generada por la propia página solo contiene cadenas', 'el diálogo nativo del sistema (Archivos de iOS) se sustituye por el selector de Playwright; la descarga se comprueba en Chrome, no en Safari'] }, null, 1)); await b.close();
})().catch(e => { console.log('EXCEPCION', e.message); process.exit(1); });
