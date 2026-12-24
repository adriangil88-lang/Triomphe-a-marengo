/* ORÁCULO DE DECISIONES DE LA INTERFAZ (pasada 27). Chrome real (iPhone 14 Pro). Se usa una COPIA del HTML con un gancho de prueba (expone human, seen, g.P) y se juega por clics; cada vez que el motor pregunta
   al humano se comprueba: (1) opciones mostradas == opciones de la petición (cantidad, identidad #pid/etiqueta, orden), (2) fuga: ninguna pieza no vista muestra tipo o fuerza, (3) restricciones: Confirmar activo
   sii la selección es válida (min/max/líder), (4) lo devuelto al motor == lo elegido por los clics, (5) atascos: existe alguna respuesta válida, (6) teclas rápidas == nº de opciones, (7) ventana dentro de pantalla,
   (8) el motor no rechaza la respuesta. Uso: node uidec.js <html> <modo> <seg> <semilla> */
const { chromium } = require('/opt/npm-tools/node_modules/playwright'); const fs = require('fs');
const SRC = (process.argv[2] || '/home/claude/out/tam_offline.html').replace('file://', ''); const MODE = process.argv[3] || 'portrait2d'; const SEC = +process.argv[4] || 120; const SEED = +process.argv[5] || 11;
const VP = MODE.startsWith('land') ? { width: 852, height: 393 } : { width: 393, height: 852 };
function rng(s) { let a = s >>> 0; return () => { let t = a += 0x6D2B79F5; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
let html = fs.readFileSync(SRC, 'utf8'); const MARK = '/* ---------- overlays ---------- */';
if (!html.includes(MARK)) { console.log('FALLO: marca de parche no encontrada'); process.exit(2); }
html = html.replace(MARK, ';window.__H=human;window.__seen=id=>seen(g.P(id));window.__TN=TN;window.__P=id=>({t:g.P(id).t,s:g.P(id).s,side:g.P(id).side});window.__g=()=>g;window.__render=()=>render();window.__is3=()=>is3;window.__SC=SC;window.__H0=()=>H;window.__keys=()=>modalKeys?modalKeys.length:0;' + MARK);
const M3 = '    drawHi(); drawTokens(); drawLabels(); need(); kick();\n  }';
if (html.includes(M3)) html = html.replace(M3, "    window.__3d = Object.fromEntries(Object.entries(meshes).map(([id, r]) => [id, { vis: r.m.visible, key: r.key, x: r.tx, z: r.tz, dis: r.dis.visible, bomb: r.bomb.visible }])); window.__3dn = (window.__3dn || 0) + 1;\n" + M3);
else { console.log('FALLO: marca 3D no encontrada'); process.exit(2); }
const TMP = `/tmp/p27/uidec_${MODE}_${SEED}.html`; fs.writeFileSync(TMP, html);
(async () => {
  const r = rng(SEED); const R = n => Math.floor(r() * n);
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: VP, deviceScaleFactor: 1, isMobile: true, hasTouch: true }); const p = await ctx.newPage();
  const F = { tipos: {}, fallos: [], err: [], toast: new Set(), decisiones: 0, clics: 0 };
  const fail = (t, m) => { if (F.fallos.length < 40) F.fallos.push(t + ': ' + String(m).slice(0, 300)); F['n_' + t] = (F['n_' + t] || 0) + 1; };
  p.on('pageerror', e => F.err.push('PAGEERR ' + e.message)); p.on('console', m => { if (m.type() === 'error') F.err.push('CONSOLE ' + m.text().slice(0, 200)); });
  await p.goto('file://' + TMP); await p.waitForTimeout(1200);
  await p.evaluate(m => { try { const c = JSON.parse(localStorage.getItem('tam.cfg') || '{}'); c.niv = 'easy'; c.vista = m.includes('3d') ? '3d' : '2d'; c.vel = 0; localStorage.setItem('tam.cfg', JSON.stringify(c)); } catch (e) { } }, MODE);
  await p.reload(); await p.waitForTimeout(1000); await p.click('#ir'); await p.waitForTimeout(2500);
  await p.evaluate(() => { window.__ans = []; window.__cur = null; const H = window.__H, o = H.decide.bind(H); H.decide = async req => { window.__cur = JSON.parse(JSON.stringify(req)); window.__cur.__t = Date.now(); const v = await o(req); window.__ans.push({ type: req.type, v: JSON.parse(JSON.stringify(v === undefined ? null : v)) }); window.__cur = null; return v; }; });
  const state = () => p.evaluate(() => ({ modal: !document.getElementById('modal').hidden, tuto: [...document.querySelectorAll('button')].some(x => x.offsetParent && /^Saltar$/.test(x.textContent.trim())), msg: (document.getElementById('msg') || {}).textContent || '', acts: document.querySelectorAll('#acts button').length, dests: document.querySelectorAll('[data-dest]').length, toasts: [...document.querySelectorAll('#toasts *')].map(e => e.textContent.trim()).filter(Boolean).join(' || ') }));
  const strip = s => String(s).replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
  async function decision() {
    const req = await p.evaluate(() => window.__cur); if (!req) return false;
    const n0 = await p.evaluate(() => window.__ans.length); F.decisiones++; F.tipos[req.type] = (F.tipos[req.type] || 0) + 1;
    const o = req.options || [], d = req.data || {}; const ty = req.type; let esperado = null;
    const win = await p.evaluate(() => { const c = document.getElementById('mopc').parentElement.getBoundingClientRect(); return [c.left, c.top, c.right, c.bottom, innerWidth, innerHeight]; });
    if (win[0] < -1 || win[1] < -1 || win[2] > win[4] + 1 || win[3] > win[5] + 1) fail('ventana', ty + ' ' + win.map(Math.round));
    // fuga: toda opción con pid no vista no puede mostrar tipo/fuerza
    const leak = await p.evaluate(() => { const out = []; const txt = document.getElementById('modal').innerText; return txt; });
    for (const x of o) if (x.pid != null || ((['defResponse', 'defLeaders', 'counter', 'atkPieces'].includes(ty)) && x.id != null)) {
      const pid = x.pid != null ? x.pid : x.id; const info = await p.evaluate(id => { try { return { seen: window.__seen(id), pc: window.__P(id) }; } catch (e) { return null; } }, pid);
      if (info && !info.seen) { const need = info.pc.t + info.pc.s; const tn = await p.evaluate(t => window.__TN[t], info.pc.t); const chip = await p.evaluate(id => { const e = [...document.querySelectorAll('#mopc *')].find(z => z.children.length < 5 && z.textContent.includes('#' + id)); return e ? e.textContent : ''; }, pid); if (chip.includes(need) || chip.includes(tn)) fail('fuga', `${ty} pieza no vista #${pid} muestra «${chip}»`); }
    }
    const isChip = ['defResponse', 'defLeaders', 'counter', 'atkPieces'].includes(ty);
    if (ty === 'continuation') {
      const rows = await p.locator('#o > .fila').count(); if (rows !== d.cavs.length) fail('opciones', `continuation filas ${rows} != ${d.cavs.length}`);
      const plan = {}; for (let i = 0; i < d.cavs.length; i++) { const bs = p.locator('#o > .fila').nth(i).locator('button'); const nb = await bs.count(); if (nb !== d.targets.length + 1) fail('opciones', `continuation botones ${nb} != ${d.targets.length + 1}`); const k = R(nb); await bs.nth(k).click({ force: true }); plan[d.cavs[i]] = k === 0 ? null : d.targets[k - 1]; }
      if (r() < 0.2) { await p.locator('#no').click({ force: true }); esperado = null; } else { await p.locator('#ok').click({ force: true }); esperado = plan; }
    } else if (isChip) {
      const min = req.min || 0, max = req.max || 1; const chips = p.locator('#o .chip2'); const nc = await chips.count();
      if (nc !== o.length) fail('opciones', `${ty} chips ${nc} != opciones ${o.length}`);
      for (let i = 0; i < Math.min(nc, o.length); i++) { const t = strip(await chips.nth(i).innerText()); if (o[i].pid != null && !t.includes('#' + o[i].pid)) fail('opciones', `${ty} chip ${i} «${t}» sin #${o[i].pid}`); }
      if (ty === 'atkPieces') {
        const maxL = d.wide ? 2 : 1; const can = o.map((x, i) => [x, i]).filter(([x]) => x.canLead);
        if (!can.length) { fail('atasco', 'atkPieces sin ninguna pieza que pueda liderar'); esperado = '__ATASCO__'; await p.evaluate(() => { document.getElementById('modal').hidden = true; }); }
        else {
          const nsel = 1 + R(Math.min(3, o.length)); const idx = [...Array(o.length).keys()]; for (let i = idx.length - 1; i > 0; i--) { const j = R(i + 1);[idx[i], idx[j]] = [idx[j], idx[i]]; }
          let pick = idx.slice(0, nsel); if (!pick.some(i => o[i].canLead)) pick[0] = can[R(can.length)][1]; pick = [...new Set(pick)];
          const dis0 = await p.locator('#ok').isDisabled(); if (!dis0) fail('restriccion', 'atkPieces Atacar activo sin selección');
          for (const i of pick) await chips.nth(i).click({ force: true });
          const dis1 = await p.locator('#ok').isDisabled(); if (!dis1 && false) { }
          { const don = await p.locator('#ok').isDisabled(); if (!don) fail('restriccion', 'atkPieces Atacar activo sin líder elegido'); if (o.length > pick.length && pick.length === 3) { const ex = [...Array(o.length).keys()].find(i => !pick.includes(i)); await chips.nth(ex).click({ force: true }); const on = await p.locator('#o .chip2.on').count(); if (on > 3) fail('restriccion', 'atkPieces permite ' + on + ' piezas > 3'); } }
          const ld = []; const lc = p.locator('#o2 .chip2'); const nl = await lc.count(); const expectL = pick.filter(i => o[i].canLead).length; if (nl !== expectL) fail('opciones', `atkPieces líderes mostrables ${nl} != ${expectL}`);
          const nL = Math.min(maxL, nl); const lidx = [...Array(nl).keys()].sort(() => r() - 0.5).slice(0, 1 + R(nL));
          { for (let k = 0; k < nl; k++) await lc.nth(k).click({ force: true }); const onL = await p.locator('#o2 .chip2.on').count(); if (onL > maxL) fail('restriccion', 'atkPieces permite ' + onL + ' líderes > ' + maxL); for (let k = 0; k < nl; k++) { if (await lc.nth(k).evaluate(e => e.classList.contains('on'))) await lc.nth(k).click({ force: true }); } }
          for (const k of lidx) await lc.nth(k).click({ force: true });
          const leadersIds = pick.filter(i => o[i].canLead).map(i => o[i].id); const chosenL = lidx.map(k => leadersIds[k]);
          const dis2 = await p.locator('#ok').isDisabled(); if (dis2) fail('restriccion', 'atkPieces Atacar desactivado con selección válida');
          await p.locator('#ok').click({ force: true }); esperado = { pieces: new Set(pick.map(i => o[i].id)), leaders: new Set(chosenL), cap: maxL };
        }
      } else {
        const k = min + R(Math.min(max, nc) - min + 1); const idx = [...Array(nc).keys()].sort(() => r() - 0.5).slice(0, k);
        const dis0 = await p.locator('#ok').isDisabled(); if (dis0 !== (0 < min)) fail('restriccion', `${ty} Confirmar con 0 elegidas: desactivado=${dis0}, min=${min}`);
        for (const i of idx) await chips.nth(i).click({ force: true });
        const dis1 = await p.locator('#ok').isDisabled(); if (dis1 !== (k < min)) fail('restriccion', `${ty} Confirmar con ${k} elegidas: desactivado=${dis1}, min=${min}`);
        // intento de pasar de max: el (max+1)-ésimo clic no debe añadir
        if (nc > max) { const extra = [...Array(nc).keys()].find(i => !idx.includes(i)); if (idx.length === max && extra !== undefined) { await chips.nth(extra).click({ force: true }); const on = await p.locator('#o .chip2.on').count(); if (on > max) fail('restriccion', `${ty} permite ${on} > max ${max}`); } }
        await p.locator('#ok').click({ force: true }); esperado = new Set(idx.map(i => o[i].id));
      }
    } else {
      const bs = p.locator('#mopc button'); const nb = await bs.count(); const keys = await p.evaluate(() => window.__keys());
      if (nb !== o.length) fail('opciones', `${ty} botones ${nb} != opciones ${o.length} (${strip(req.title || '').slice(0, 60)})`);
      if (keys !== o.length) fail('teclas', `${ty} atajos ${keys} != opciones ${o.length}`);
      for (let i = 0; i < Math.min(nb, o.length); i++) { const t = strip(await bs.nth(i).innerText()); if (o[i].pid != null) { if (!t.includes('#' + o[i].pid)) fail('opciones', `${ty} opción ${i} «${t}» sin #${o[i].pid}`); } else if (o[i].label != null && !t.includes(strip(o[i].label))) fail('opciones', `${ty} opción ${i} «${t}» != «${strip(o[i].label)}»`); if (!t.startsWith(String(i + 1))) fail('teclas', `${ty} opción ${i} sin número ${i + 1}: «${t}»`); }
      if (!o.length) { fail('atasco', ty + ' sin opciones'); await p.evaluate(() => { document.getElementById('modal').hidden = true; }); esperado = '__ATASCO__'; }
      else { const k = R(Math.min(nb, o.length)); await bs.nth(k).click({ force: true, timeout: 2000 }); esperado = o[k].id; }
    }
    await p.waitForTimeout(150);
    if (esperado === '__ATASCO__') return true;
    const ans = await p.evaluate(n => window.__ans.slice(n), n0); if (!ans.length) { fail('respuesta', ty + ' sin respuesta devuelta tras los clics'); return true; }
    const v = ans[0].v;
    if (ty === 'continuation') { if (JSON.stringify(v) !== JSON.stringify(esperado)) fail('respuesta', `continuation ${JSON.stringify(v)} != ${JSON.stringify(esperado)}`); }
    else if (ty === 'atkPieces') { if (!v || new Set(v.pieces).size !== esperado.pieces.size || ![...esperado.pieces].every(x => v.pieces.includes(x)) || ![...esperado.leaders].every(x => v.leaders.includes(x)) || v.leaders.length !== esperado.leaders.size) fail('respuesta', `atkPieces ${JSON.stringify(v)} != piezas ${[...esperado.pieces]} líderes ${[...esperado.leaders]}`); }
    else if (['defResponse', 'defLeaders', 'counter'].includes(ty)) { if (!Array.isArray(v) || v.length !== esperado.size || !v.every(x => esperado.has(x))) fail('respuesta', `${ty} ${JSON.stringify(v)} != ${JSON.stringify([...esperado])}`); }
    else if (v !== esperado) fail('respuesta', `${ty} ${JSON.stringify(v)} != ${JSON.stringify(esperado)}`);
    return true;
  }


  const SYN = process.argv[6] === 'sint';
  if (SYN) {
    await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && /^Saltar$/.test(x.textContent.trim())); b && b.click(); });
    await p.waitForTimeout(500);
    const ids = await p.evaluate(() => window.__g().s.pieces.map(x => x.id)); const vis = await p.evaluate(() => window.__g().s.pieces.map(x => [x.id, window.__seen(x.id)]));
    const vs = vis.filter(x => x[1]).map(x => x[0]), hs = vis.filter(x => !x[1]).map(x => x[0]);
    F.piezas_vistas = vs.length; F.piezas_ocultas = hs.length;
    const DEF = ['artDefense', 'artTarget', 'assaultReduce', 'oddReduce', 'retreatWho', 'returnMorale', 'moraleMove', 'morale', 'moraleTake', 'bombReduce', 'advance', 'retreatDest', 'retreatReduce', 'move', 'turn', 'cualquierOtra'];
    const pick = (arr, n) => { const a = arr.slice().sort(() => r() - 0.5); return a.slice(0, n); };
    const NSYN = +process.argv[7] || 30;
    for (let it = 0; it < NSYN; it++) {
      const kind = ['def', 'chip', 'atk', 'cont'][it % 4]; let req;
      if (kind === 'def') { const t = DEF[R(DEF.length)]; const mix = r() < 0.5; const o = mix ? pick(ids, 1 + R(8)).map(i => ({ id: i, pid: i })) : Array.from({ length: 1 + R(7) }, (_, i) => ({ id: 'op' + i, label: 'Opción <b>' + i + '</b> locale ' + R(90) })); req = { type: t, title: 'Sintética ' + t, options: o, data: {} }; }
      else if (kind === 'chip') { const t = ['defResponse', 'defLeaders', 'counter'][R(3)]; const o = pick(vs.length > 1 ? vs : ids, 1 + R(6)).map(i => ({ id: i, pid: i })); const min = R(2), max = Math.max(1, Math.min(o.length, 1 + R(3))); req = { type: t, title: 'Sintética ' + t, options: o, min: Math.min(min, o.length), max, data: {} }; }
      else if (kind === 'atk') { const o = pick(vs, 1 + R(6)).map(i => ({ id: i, pid: i, canLead: r() < 0.5 })); o[R(o.length)].canLead = true; req = { type: 'atkPieces', title: 'Sintética ataque', options: o, data: { wide: r() < 0.5, dLead: [] } }; }
      else { req = { type: 'continuation', title: 'Sintética continuación', options: [], data: { cavs: pick(vs, 1 + R(3)), targets: pick(['11', '12', '13', '14', '15'], 1 + R(3)) } }; }
      await p.evaluate(r => { window.__synth = window.__H.decide(r); }, req); await p.waitForTimeout(80);
      const ok = await decision().catch(e => { fail('atasco', 'excepción ' + String(e.message).split('\n')[0]); return true; }); if (!ok) fail('atasco', 'sintética sin ventana ' + req.type);
      await p.evaluate(() => Promise.race([window.__synth, new Promise(r => setTimeout(r, 300))])); await p.evaluate(() => { document.getElementById('modal').hidden = true; });
    }
    F.toast = [...F.toast]; console.log(JSON.stringify(F, null, 1)); await b.close(); return;
  }

  const boardCheck = async () => {
    const res = await p.evaluate(() => {
      const V = []; const g = window.__g(); const H = window.__H0(); const SPR = window.TAMSPR; const D = g.d; const over = !!g.s.over;
      const onMap = g.onMap().filter(x => !x.dead); const ids = new Set(onMap.map(x => x.id));
      const seenExp = q => q.side === H || !!q.rev; const pre = q => q.side === 'F' ? 'FR' : 'AU';
      const keyExp = q => seenExp(q) ? pre(q) + { I: 'INF', C: 'CAV', A: 'ART' }[q.t] + q.s : pre(q) + 'back';
      const DIM = side => side === 'F' ? [112, 19] : [19, 112]; const SC = window.__SC || 1;
      const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
      const where = (q, x, y) => {
        if (q.pos == null) { const l = D.loc[q.loc]; const nn = onMap.filter(z => z.loc === q.loc && z.pos == null).length; if (dist([x, y], [l.ax, l.ay]) > (l.r || 150) * 1.6 + 60 + nn * (112 * (window.__SC || 1) + 6) / 2) V.push(`pieza #${q.id} en locale ${q.loc} dibujada a ${Math.round(dist([x, y], [l.ax, l.ay]))} px del ancla (r ${Math.round(l.r)})`); }
        else { const a = D.app[q.pos]; const mine = D.loc[q.loc]; const sideE = Math.sign((mine.ax - a.x) * a.nx + (mine.ay - a.y) * a.ny); const sideD = Math.sign((x - a.x) * a.nx + (y - a.y) * a.ny); if (sideE !== sideD) V.push(`pieza #${q.id} de la aproximación ${q.pos} de ${q.loc} dibujada en el lado del locale vecino`); { const n = onMap.filter(z => z.loc === q.loc && z.pos === q.pos).length; const lim = Math.hypot(66, (n - 1) / 2 * (112 * (window.__SC || 1) + 4)) + 10; if (dist([x, y], [a.x, a.y]) > lim) V.push(`pieza #${q.id} a ${Math.round(dist([x, y], [a.x, a.y]))} px del centro de su aproximación (límite ${Math.round(lim)}, ${n} piezas)`); } }
      };
      const pts = {};
      if (!window.__is3()) {
        const gs = [...document.querySelectorAll('g[data-pid]')].filter(e => e.closest('svg') && e.classList.length && /^pc[AF]$/.test(e.getAttribute('class')));
        const seenIds = gs.map(e => +e.getAttribute('data-pid')); if (new Set(seenIds).size !== seenIds.length) V.push('pieza dibujada dos veces');
        for (const id of seenIds) if (!ids.has(id)) V.push(`pieza #${id} dibujada pero no está viva en el mapa`);
        for (const id of ids) if (!seenIds.includes(id)) V.push(`pieza #${id} viva en el mapa y no dibujada`);
        for (const e of gs) { const id = +e.getAttribute('data-pid'); const q = g.P(id); if (!q || !ids.has(id)) continue;
          const imgs = [...e.querySelectorAll('image')].map(i => i.getAttribute('href')); const k = keyExp(q);
          if (imgs[0] !== SPR[k]) V.push(`pieza #${id} (${q.side}${q.t}${q.s}, vista=${seenExp(q)}) con sprite distinto del esperado ${k}`);
          { const act = !!(g.T && g.T.acted && g.T.acted[id] && q.side === g.T.side); const op = parseFloat(e.getAttribute('opacity')); if (Math.abs(op - (act ? 0.6 : 1)) > 0.01) V.push(`pieza #${id} opacidad ${op} esperada ${act ? 0.6 : 1} (activada=${act})`); }
          const dis = imgs.includes(SPR.dis), disE = q.side === 'F' && !q.org && seenExp(q); if (dis !== disE) V.push(`pieza #${id} marcador desorganizada=${dis} esperado=${disE}`);
          const bm = imgs.includes(SPR.i_bomb), bmE = !!q.bomb && q.side === H; if (bm !== bmE) V.push(`pieza #${id} marcador bombardeo=${bm} esperado=${bmE}`);
          const m = /translate\(([-\d.]+)px,\s*([-\d.]+)px\)/.exec(e.style.transform || ''); if (!m) V.push(`pieza #${id} sin posición`); else { pts[id] = [+m[1], +m[2]]; where(q, +m[1], +m[2]); }
        }
      } else {
        const T3 = window.__3d || {}; for (const id of Object.keys(T3)) { const r = T3[id]; const q = g.P(+id); if (!q) continue; const live = ids.has(+id);
          if (r.vis !== live) V.push(`3D pieza #${id} visible=${r.vis} esperado=${live}`); if (!live) continue;
          if (r.key !== keyExp(q)) V.push(`3D pieza #${id} textura ${r.key} esperada ${keyExp(q)}`);
          const disE = q.side === 'F' && !q.org && seenExp(q); if (r.dis !== disE) V.push(`3D pieza #${id} marcador desorganizada=${r.dis} esperado=${disE}`);
          const bmE = !!q.bomb && q.side === H; if (r.bomb !== bmE) V.push(`3D pieza #${id} marcador bombardeo=${r.bomb} esperado=${bmE}`); pts[+id] = [r.x, r.z]; where(q, r.x, r.z); }
        for (const id of ids) if (!(id in T3)) V.push(`3D pieza #${id} viva sin malla`);
      }
      // solapamiento: dos piezas del mismo grupo no se pisan (>3 px en ambos ejes)
      const arr = onMap.filter(q => pts[q.id]); for (let i = 0; i < arr.length; i++) for (let j = i + 1; j < arr.length; j++) { const a = arr[i], b = arr[j]; if (a.loc !== b.loc || a.pos !== b.pos) continue; const [wa, ha] = DIM(a.side), [wb, hb] = DIM(b.side); const dx = Math.abs(pts[a.id][0] - pts[b.id][0]), dy = Math.abs(pts[a.id][1] - pts[b.id][1]); if (dx < (wa + wb) / 2 * (window.__SC || 1) - 3 && dy < (ha + hb) / 2 * (window.__SC || 1) - 3) V.push(`piezas #${a.id} y #${b.id} se solapan en el dibujo`); }
      // invariantes de estado visibles
      for (const q of g.s.pieces) { if (q.s < 1 && !q.dead) V.push(`pieza #${q.id} viva con fuerza ${q.s}`); if (q.s > q.max) V.push(`pieza #${q.id} fuerza ${q.s} > max ${q.max}`); }
      return V;
    });
    for (const v of res) fail('tablero', v); F.chequeos_tablero = (F.chequeos_tablero || 0) + 1;
  };
  if (process.argv[6] === 'forzado') {
    await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && /^Saltar$/.test(x.textContent.trim())); b && b.click(); });
    await p.waitForTimeout(600);
    const NF = +process.argv[7] || 12;
    for (let it = 0; it < NF; it++) {
      const seedv = Math.floor(r() * 1e9);
      await p.evaluate(sv => {
        let a = sv >>> 0; const rr = () => { let t = a += 0x6D2B79F5; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; const R = n => Math.floor(rr() * n);
        const g = window.__g(); const D = g.d; const apps = Object.keys(D.app); const H = window.__H0();
        const aps = { A: apps.filter((_, i) => i % 2 === 0), F: apps.filter((_, i) => i % 2 === 1) }; const nloc = Object.keys(D.loc).length; const lp = side => { let l = 1 + R(nloc); if ((l % 2 === 0) !== (side === 'A')) l = l % nloc + 1; return D.loc[l] ? l : (side === 'A' ? 2 : 1); };
        for (const q of g.s.pieces) { q.hold = null; q.dead = false; q.s = 1 + R(q.max); q.org = rr() < 0.5; q.rev = rr() < 0.5; q.bomb = rr() < 0.3; q.dead = rr() < 0.1;
          if (rr() < 0.6) { const k = aps[q.side][R(aps[q.side].length)]; const ap = D.app[k]; q.loc = rr() < 0.5 ? ap.a : ap.b; q.pos = k; } else { q.pos = null; q.loc = lp(q.side); } }
        if (g.T) { g.T.acted = {}; for (const q of g.s.pieces) if (rr() < 0.3) g.T.acted[q.id] = true; }
        for (const side of ['A', 'F']) { const k0 = aps[side][R(aps[side].length)]; const ap0 = D.app[k0]; const ps = g.s.pieces.filter(q => q.side === side).slice(0, 3 + R(5)); for (const q of ps) { q.loc = ap0.a; q.pos = k0; }
          const L0 = lp(side); const pl = g.s.pieces.filter(q => q.side === side && !ps.includes(q)).slice(0, 3 + R(6)); for (const q of pl) { q.loc = L0; q.pos = null; } }
        window.__render();
      }, seedv);
      await p.waitForTimeout(300); await boardCheck().catch(e => fail('tablero', 'excepción ' + String(e.message).split('\n')[0]));
    }
    F.T = await p.evaluate(() => { const g = window.__g(); return g.T ? { side: g.T.side, n: Object.keys(g.T.acted || {}).length } : null; }); F.toast = [...F.toast]; console.log(JSON.stringify(F, null, 1)); await b.close(); return;
  }
  const t0 = Date.now(); let last = '', stall = 0; let lastBoard = '';
  while ((Date.now() - t0) / 1000 < SEC) {
    const S = await state(); if (S.toasts) for (const t of S.toasts.split(' || ')) F.toast.add(t.slice(0, 160));
    const key = S.msg + '|' + S.acts + '|' + S.dests + '|' + S.modal; stall = key === last ? stall + 1 : 0; last = key;
    if (/fin de la partida|ha ganado|victoria/i.test(S.msg) && !S.modal) { F.fin = S.msg.slice(0, 100); break; }
    if (!S.modal && !S.tuto && key !== lastBoard) { lastBoard = key; await p.waitForTimeout(250); await boardCheck().catch(e => fail('tablero', 'excepción ' + String(e.message).split('\n')[0])); }
    try {
      const tab = async name => { await p.locator('button:visible', { hasText: name }).first().click({ timeout: 800, force: true }).catch(() => { }); };
      if (S.tuto) { await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && /^Saltar$/.test(x.textContent.trim())); b && b.click(); }); }
      else if (S.modal) { const ok = await decision().catch(e => { fail('atasco', 'excepción ' + String(e.message).split('\n')[0]); return false; }); if (!ok) { const n = await p.locator('#mopc button').count(); if (n) await p.locator('#mopc button').nth(R(n)).click({ timeout: 1500, force: true }); else await p.evaluate(() => { document.getElementById('modal').hidden = true; }); } }
      else if (/Tu turno/.test(S.msg) || stall > 3) {
        const st = await p.evaluate(() => { if (!window.__auto) { const A = window.TAMAI; const g = window.__g(); const side = window.__H0(); window.__aiH = new A.AI(side, A.priorParams(), { level: 'easy' }); window.__autodone = false; window.__auto = true; window.__aiH.playTurn(g).then(() => { window.__autodone = true; }).catch(e => { window.__autodone = true; window.__autoerr = String(e); }); return 'start'; } return window.__autodone ? 'done' : 'run'; });
        if (st === 'done') { await p.evaluate(() => { window.__auto = false; }); await p.click('#bfin', { timeout: 1500 }).catch(() => { }); }
        else if (st === 'run') await p.waitForTimeout(200);
        F.clics++;
      } else await p.waitForTimeout(300);
    } catch (e) { F.err.push('CLICK ' + String(e.message).split('\n')[0].slice(0, 120)); }
    await p.waitForTimeout(100);
  }
  F.autoerr = await p.evaluate(() => window.__autoerr || null); F.toast = [...F.toast]; F.err = [...new Set(F.err)].slice(0, 10); console.log(JSON.stringify(F, null, 1)); await b.close();
})();
