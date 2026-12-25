/* Triomphe à Marengo — modo sin conexión y aviso de versión nueva (PWA). */
(function () {
  if (!('serviceWorker' in navigator)) return;
  var hadCtl = !!navigator.serviceWorker.controller, shown = false;
  function css() {
    if (document.getElementById('pwaCss')) return;
    var s = document.createElement('style'); s.id = 'pwaCss';
    s.textContent = '#updBar,#offBar{position:fixed;left:0;right:0;bottom:0;z-index:99999;display:flex;gap:10px;align-items:center;justify-content:center;flex-wrap:wrap;padding:10px 14px calc(10px + env(safe-area-inset-bottom,0px));background:#2b2118;color:#f6ead3;font:600 15px system-ui,-apple-system,sans-serif;box-shadow:0 -4px 18px rgba(0,0,0,.35)}#updBar button,#offBar button{font:inherit;border:0;border-radius:12px;padding:8px 16px;cursor:pointer}#updBar .ok{background:#e0a73c;color:#2b2118}#updBar .no,#offBar .no{background:transparent;color:#f6ead3;font-size:18px;padding:6px 10px}';
    document.head.appendChild(s);
  }
  function bar(id, html) {
    css(); var old = document.getElementById(id); if (old) old.remove();
    var d = document.createElement('div'); d.id = id; d.setAttribute('role', 'status'); d.innerHTML = html; document.body.appendChild(d); return d;
  }
  function nueva() {
    if (shown) return; shown = true;
    var d = bar('updBar', '<span>Hay una versión nueva</span><button class="ok" type="button">Actualizar</button><button class="no" type="button" aria-label="Más tarde">✕</button>');
    d.querySelector('.ok').onclick = function () { location.reload(); };
    d.querySelector('.no').onclick = function () { d.remove(); shown = false; };
  }
  function aviso(t) { var d = bar('offBar', '<span>' + t + '</span><button class="no" type="button" aria-label="Cerrar">✕</button>'); d.querySelector('.no').onclick = function () { d.remove(); }; setTimeout(function () { if (d.parentNode) d.remove(); }, 6000); }
  navigator.serviceWorker.addEventListener('controllerchange', function () {
    if (hadCtl) nueva(); else { hadCtl = true; aviso('Instalación completa: el juego ya funciona sin conexión'); }
  });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(function (reg) {
    var chk = function () { try { reg.update().catch(function () {}); } catch (e) {} };
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') chk(); });
    addEventListener('pageshow', chk); setInterval(chk, 30 * 60 * 1000);
    window.TAMPWA = { buscar: chk, estado: function () { return { controlado: !!navigator.serviceWorker.controller, aviso: shown }; } };
  }).catch(function () {});
})();
