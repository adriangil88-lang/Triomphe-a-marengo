#!/bin/bash
# Ejecutor único del oráculo (pasadas 1–5). Uso: ./EJECUTAR_ORACULO.sh <tam_offline.html> <BOARD.BIG.jpg del módulo VASSAL>
HTML=${1:-../out/tam_offline.html}; IMG=$2; cd "$(dirname "$0")"; fail=0
echo "== Reglas: audit2 (árbitro)";      (cd tam && node audit2.js 40 1 | tail -3) || fail=1
echo "== Reglas: audit3 (sombra+escenarios)"; (cd tam && node audit3.js 100 1 | tail -3 && node audit3.js scen 3000 1 | tail -3) || fail=1
echo "== Reglas: audit4 (invariantes, guardado, ejemplo del reglamento)"; (cd tam && node audit4.js 40 1 | tail -3 && node audit4.js ejemplo | tail -2) || fail=1
echo "== Pasada 6: fuga de información oculta (IA), vista del humano, orden de piezas en acciones de grupo"; (cd tam && node audit6_leak.js 12 100 | grep -E 'FUGAS|partidas' ; node audit6_vista.js 8 1 | grep -E 'FUGAS|partidas'; node audit6_meta.js 20 50 | grep -E 'DISCREP|acciones') || fail=1
echo "== Pasada 7: escenarios de líderes/bombardeo (scen3) y COBERTURA de todos los oráculos"; (cd tam && node scen3.js | tail -1 && ./cobertura_ejecutar.sh | tail -4) || fail=1
echo "== Pasada 8: escenarios guiados por mutación (scen4) e informe de mutación (164 mutantes registrados; node mutacion.js N semilla para generar más)"; (cd tam && node scen4.js | tail -1 && node scen5.js | tail -1 && node scen6.js | tail -1 && node scen7.js | tail -1 && node scen8.js | tail -1 && node scen9.js | tail -1 && TOPE=33 node mutacion_informe.js | head -1) || fail=1
echo "== Pasada 10: jerarquía de niveles de la IA (difícil>medio>fácil, 30 partidas por par)"; (cd tam && node audit8_entrega.js ../tam_offline.html && PARAMS=shipped_params.json node audit7_nivel.js 30 5000 | grep -E 'par|tasa|veredicto') || fail=1
echo "== Tablero: oráculo de imagen"; [ -n "$IMG" ] && (cd datos_tablero && python3 oraculo_tablero.py "$IMG" ../tam/data.json | grep -v '^     locale'; python3 oraculo_geodesico.py "$IMG" ../tam/data.json | head -1; python3 oraculo_carreteras_resumen.py | grep -v '^  clase D (lista)') || echo "(sin imagen: omitido)"
echo "== Interfaz: pantallas estáticas (3 formatos) + norma de carátula"; node ui/uiscreens.js "file://$(realpath $HTML)" | head -40
echo "== Interfaz: partidas por clics (vertical/horizontal, 2D/3D)"; for m in portrait2d landscape2d portrait3d landscape3d; do node ui/uioracle.js "file://$(realpath $HTML)" $m 120 7 | head -c 400; echo; done
echo "== Interfaz: estados guardados por la UI contra invariantes"; (cd tam && node audit5_ui_states.js ../ui_saves_*.json)
echo "== Pasada 12: diferencial Chrome (HTML entregado) vs Node (fuentes), mismo PRNG sembrado"
(cd tam && node audit9_navegador.js ../tam_offline.html 12) || fail=1
echo "== Pasada 14: marcha por carretera, enumerador independiente por fuerza bruta vs roadPaths"
(cd tam && node audit10_carreteras.js 14 2026) || fail=1
echo "== Pasada 15: marcha fuera de carretera, enumerador independiente vs offRoadDests"
(cd tam && node audit11_marcha.js 12 2026) || fail=1
echo "== Pasada 16: bombardeo, enumerador y modelo de efecto independientes"
(cd tam && node audit12_bombardeo.js 10 2026) || fail=1
echo "== Pasada 17: fin de turno, moral y victoria, modelo independiente"
(cd tam && node audit13_turno.js 10 2026) || fail=1
echo "== Pasada 18: ataque de maniobra y retirada, modelo independiente (8000 casos)"
(cd tam && node audit14_maniobra.js 8000 2026) || fail=1
echo "== Pasada 19: asalto, modelo independiente (6000 casos)"
(cd tam && node audit15_asalto.js 6000 2026) || fail=1
echo "== Pasada 20: preparación, refuerzos, desorganización y bloqueo (3000 escenarios)"
(cd tam && node audit16_refuerzos.js 3000 2026 >/dev/null) || fail=1
echo "== Pasada 21: continuación de caballería (4000 escenarios)"
(cd tam && node audit17_continuacion.js 4000 2026 >/dev/null) || fail=1
echo "== Pasada 22: retirada (40000 casos)"
(cd tam && node audit18_retirada.js 40000 2026 >/dev/null) || fail=1
echo "== Pasada 23: carreteras locales, 3 métodos de imagen + votación + verdades visuales"
(cd datos_tablero && python3 oraculo_carreteras_v3.py "${1:-Triomphe-a-Marengo.BOARD.BIG.jpg}" ../tam/data.json >/dev/null) || fail=1
echo "== Pasada 26: carreteras por píxeles, determinista (sin revisión a ojo)"
(cd datos_tablero && python3 oraculo_carreteras_v4.py "${1:-Triomphe-a-Marengo.BOARD.BIG.jpg}" ../tam/data.json >/dev/null) || fail=1
echo "== Pasada 27a: peticiones reales del motor (100 partidas)"
(cd tam && node audit19_peticiones.js 100 4242 >/dev/null) || fail=1
echo "== Pasada 27b: decisiones de la interfaz en Chrome (sintéticas 120 + partidas reales con autopiloto)"
(cd ui && node uidec.js ../tam_offline.html portrait2d 60 8 sint 120 | python3 -c "import json,sys;d=json.load(sys.stdin);sys.exit(1 if any(k.startswith('n_') for k in d) or d['err'] else 0)") || fail=1
(cd ui && node uidec.js ../tam_offline.html land2d 200 51 | python3 -c "import json,sys;d=json.load(sys.stdin);sys.exit(1 if any(k.startswith('n_') for k in d) or d['err'] else 0)") || fail=1
echo "== Pasada 28: dibujo del tablero 2D/3D contra el estado (escenarios forzados + partidas)"
for m in portrait2d portrait3d; do (cd ui && node uidec.js ../tam_offline.html $m 60 71 forzado 14 | python3 -c "import json,sys;d=json.load(sys.stdin);sys.exit(1 if any(k.startswith('n_') for k in d) or d['err'] else 0)") || fail=1; done
echo "== Pasada 29: ataques por carretera (20), continuación suelta de caballería (21), tabla de residuos de mutación (22), mutación completa (mutacion2.js)"
(cd tam && node audit20_ataque_carretera.js 12 92 && node audit21_continuacion_suelta.js 12 101 && node mutacion_residuos.js)
echo "== Pasada 30: asalto robusto (22), clave de ataque por carretera (20, P5), tabla de residuos de mutación (23), mutación completa (mutacion3.js)"
(cd tam && node audit22_asalto_robusto.js 400 5 && node audit20_ataque_carretera.js 12 92 && node mutacion_residuos.js)
echo "== Pasada 31: moral/fin de turno/fin de partida (23b), nombres visibles y dirección (24), tabla de residuos ampliada (25), mutación de turno y moral (mutacion4.js)"
(cd tam && node audit23_moral_final.js 1500 77 && node audit24_nombres_direccion.js && node mutacion_residuos.js)
echo "== Pasada 32: preparación de partida, índices de datos y consultas básicas (26), residuos de mutación ampliados (27), mutación de las líneas 5–99 (mutacion5.js)"
(cd tam && node audit25_inicio_indices.js 120 400 && node mutacion_residuos.js)
echo "== Pasada 33: aprendizaje y determinización de la IA (28), residuos de mutación con ai.js (29), mutación de ai.js (mutacion6.js)"
(cd tam && node audit26_ia_aprendizaje.js && node mutacion_residuos.js)
echo "== Pasada 34: estado serializable, guardar/cargar/deshacer (30) y persistencia en la interfaz real (31)"
(cd tam && node audit27_estado_serializable.js 10 19)
(cd ui && node uipers.js ../tam_offline.html 5 && bash mutui3.sh)
echo "== Pasada 35: modo online (ORÁCULO 32): redacción de piezas ocultas, rpc, fragmentos, lado del invitado"
(cd ui && node uionline.js ../tam_offline.html 7)
echo "== Pasada 35: mutantes del código online (13)"
(cd ui && ./mutui4.sh)
echo "== Pasada 36: copia de seguridad (ORÁCULO 33): exportar, importar por archivo, espejo IndexedDB"
(cd ui && node uicopia.js ../tam_offline.html)
echo "== Pasada 36: mutantes de la copia de seguridad (18)"
(cd ui && ./mutui5.sh)
echo "== Pasada 37: modo online con WebRTC real (ORÁCULO 34)"
(cd ui && node uiwebrtc.js ../tam_offline.html)
echo "== Pasada 37: mutantes del intercambio de códigos y la conexión (12)"
(cd ui && ./mutui6.sh)
echo "== Pasada 38: ayuda de reglas de la app contra el motor (ORÁCULO 35)"
(cd tam && node audit35_ayuda.js 60 23)
echo "== Pasada 38: mutantes del motor y del texto de la ayuda (36)"
(cd tam && python3 mutacion7_ayuda.py 14 19)
echo "== Pasada 39: repetición del turno del rival y diario (ORÁCULO 36)"
(cd ui && node uireplay.js ../tam_offline.html 5)
echo "== Pasada 39: mutantes de la repetición y el diario (18)"
(cd ui && ./mutui8.sh)
echo "== Pasada 40: ajustes, accesibilidad, guía, confirmaciones y panel de combate (ORÁCULO 37)"
(cd ui && node uiajustes.js ../tam_offline.html 7)
echo "== Pasada 40: mutantes de ajustes y panel de combate (23)"
(cd ui && ./mutui9.sh)
echo "== Pasada 41: visor de documentos (PDF, búsqueda, zoom, teclas) (ORÁCULO 38)"
(cd ui && node uidocs.js ../tam_offline.html 3)
echo "== Pasada 41: mutantes del visor (15)"
(cd ui && ./mutui10.sh)
echo "== Pasada 42: atajos de teclado y panel de entrenamiento de la IA (ORÁCULO 39)"
(cd ui && node uiatajos.js ../tam_offline.html 7)
echo "== Pasada 42: mutantes de atajos y entrenamiento (35)"
(cd ui && ./mutui11.sh)
echo "== Pasada 43: gestos táctiles y ratón sobre el mapa (ORÁCULO 40)"
(cd ui && node uigestos.js ../tam_offline.html 7)
echo "== Pasada 43: mutantes de gestos (23)"
(cd ui && ./mutui12.sh)
echo "== Pasada 44: vista 3D (cámara, controles, toques) (ORÁCULO 41)"
(cd ui && node uivista3d.js ../tam_offline.html 7)
echo "== Pasada 44: mutantes de la vista 3D (29)"
(cd ui && ./mutui13.sh)
echo "== Pasada 45: cámara automática y centrado (ORÁCULO 42)"
(cd ui && node uicamara.js ../tam_offline.html 7)
echo "== Pasada 45: mutantes de la cámara automática (32)"
(cd ui && ./mutui14.sh)
echo "== Pasada 46: índice frase a frase del reglamento contra las pruebas (ORÁCULO 43; necesita pdftotext y el PDF; añadir --ejecutar para correr cada prueba citada)"
(cd tam && node audit_indice_reglas.js /ruta/al/Triomphe-a-Marengo.Rules.pdf)
echo "== Pasada 46: pruebas dirigidas a las frases sin vigilar (ORÁCULO 43b) y sus 14 mutantes del motor"
(cd tam && node audit28_huecos_reglamento.js && python3 mutacion_huecos.py)
echo "== Pasada 47: dudas de interpretación + partidas reales (ORÁCULO 45; --ejecutar corre cada prueba citada)"
(cd tam && node audit30_dudas.js --ejecutar)
echo "== Pasada 47: mutación del motor en el combate (18 mutantes) contra el modelo independiente de asalto"
(cd tam && python3 mutacion_combate.py)
echo "== Pasada 47: prueba visual de ventanas en 5 tamaños y arrastre con toques (ORÁCULO 44)"
(cd ui && node uiventanas.js ../tam_offline.html)
echo "== Pasada 47: mutantes de la interfaz de ventanas (9)"
(cd ui && python3 mutui15.py)
echo "== Pasada 48: marcha por carretera con ataques encadenados (§8, mecánica implementada): G15 y sus 4 mutantes (dentro de mutacion_huecos.py), audit20 P1/P2/P6, modelos sombra audit2/audit3"
(cd tam && node audit28_huecos_reglamento.js && python3 mutacion_huecos.py && node audit20_ataque_carretera.js 12 92 && node audit2.js >/dev/null && node audit3.js >/dev/null)
echo "== Pasada 48: la interfaz ofrece, pregunta y ejecuta el camino con ataques encadenados (ORÁCULO 46)"
(cd ui && node uig15.js ../tam_offline.html)
echo "== Pasada 52: IA con liga de autojuego (coevolución, entropía, expert iteration, recompensa por objetivos): audit26 G9-G12 (variación por clase de decisión) y eval_actividad (la activa no pierde contra la pasiva)"
(cd tam && node audit26_ia_aprendizaje.js && node eval_actividad.js shipped 20 7 medium && node eval_liga_robustez.js shipped 20)
echo "LÍMITES Pasada 52 (declarados): (1) recompensa por objetivos 0,50 y por forzar 0,10 es decisión de diseño pedida por el usuario, no del reglamento; (2) la mejora frente a la IA anterior (37/60 medio, 20/30 difícil) y frente a rivales no vistos (135/200) es medida con muestras pequeñas: intervalos Wilson 95 % anchos; (3) expert iteration solo destila la media multi-mundo del difícil (3 muestras), no mira más turnos hacia delante: la búsqueda más profunda NO está implementada; (4) sacrificar/forzar/posicionarse no son parámetros propios: se aprenden por rasgos del estado resultante y la recompensa; (5) clases con pocas decisiones figuran como 'sin datos suficientes' en G12; (6) pasiva = nunca inicia órdenes pero responde decisiones forzadas; (7) audit/ia_autoaprendizaje.js del usuario no existe en el proyecto: lo cubre audit26; (8) ~4.600 partidas de liga en total, el archivo de versiones anteriores se llena pronto (12)."
