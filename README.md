# Triomphe à Marengo — digitalización offline

- `tam_offline.html`: la build (un solo archivo; se abre en el navegador, sin red).
- `AUDITORIA_REGLAS.md`: informe de auditoría pasada a pasada, con límites declarados.
- `codigo/`: motor (`tam/engine.js`), IA, datos, oráculos de reglas (`tam/audit*.js`), oráculos de interfaz (`ui/`) y `EJECUTAR_ORACULO.sh`.

Límite abierto declarado: PENDIENTE_G15 (la marcha por carretera no continúa tras una victoria del atacante).

## Modo sin conexión y actualización automática (PWA)
- La app se publica en GitHub Pages (flujo `.github/workflows/pages.yml`): en cada subida a `main`, `construir_pwa.py` genera `index.html` + `sw.js` + manifiesto + iconos y sella en `sw.js` una versión (huella del contenido) distinta en cada cambio.
- Primera vez: abrir la URL de Pages en el iPhone/iPad y «Añadir a pantalla de inicio»; tras «Instalación completa» funciona sin conexión.
- Al abrir la app o volver a ella, busca versión nueva; si la hay aparece «Hay una versión nueva» con «Actualizar». No recarga sola a mitad de partida.
- Probar en local: `python3 construir_pwa.py /tmp/site` y servir esa carpeta.
