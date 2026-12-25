#!/usr/bin/env python3
"""Genera la app publicable (index.html + sw.js + manifest + iconos) a partir de tam_offline.html y sella la VERSIÓN del service worker
con la huella del contenido: cada cambio en el juego o en pwa/ produce una versión distinta y por tanto el aviso «Hay una versión nueva».
Uso: python3 construir_pwa.py [carpeta_salida]   (por defecto, la raíz del repositorio)"""
import hashlib, os, re, shutil, sys
R = os.path.dirname(os.path.abspath(__file__)); O = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else R
os.makedirs(O, exist_ok=True)
h = open(os.path.join(R, 'tam_offline.html'), encoding='utf8').read()
inj = '<link rel="manifest" href="manifest.webmanifest"><link rel="apple-touch-icon" href="icon-180.png"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Marengo"><meta name="theme-color" content="#2b2118">'
if '</head>' in h: h = h.replace('</head>', inj + '</head>', 1)
else: h = inj + h
tag = '<script src="pwa.js"></script>'
h = h.replace('</body>', tag + '</body>', 1) if '</body>' in h else h + tag
files = ['pwa.js', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png']
H = hashlib.sha256(h.encode('utf8'))
for f in files: H.update(open(os.path.join(R, 'pwa', f), 'rb').read())
sw = open(os.path.join(R, 'pwa', 'sw.js'), encoding='utf8').read()
V = 'tam-' + H.hexdigest()[:12]; sw = re.sub(r"const V = '[^']*';", "const V = '%s';" % V, sw, count=1)
open(os.path.join(O, 'index.html'), 'w', encoding='utf8').write(h); open(os.path.join(O, 'sw.js'), 'w', encoding='utf8').write(sw)
for f in files:
    if os.path.abspath(os.path.join(R, 'pwa', f)) != os.path.abspath(os.path.join(O, f)): shutil.copy(os.path.join(R, 'pwa', f), os.path.join(O, f))
open(os.path.join(O, '.nojekyll'), 'w').close()
print('versión', V)
