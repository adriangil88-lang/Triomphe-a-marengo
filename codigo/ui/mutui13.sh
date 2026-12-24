#!/bin/bash
while IFS= read -r line; do
  [ -z "$line" ] && continue
  name="${line%%|||*}"; rest="${line#*|||}"; old="${rest%%|||*}"; new="${rest#*|||}"
  python3 - "$name" "$old" "$new" <<'PY' || { echo "$name: NO APLICABLE"; continue; }
import sys
n,o,w=sys.argv[1:4]; h=open('/home/claude/out/tam_offline.html',encoding='utf8').read(); c=h.count(o)
if c!=1: print('MUTANTE NO APLICABLE',n,c); sys.exit(3)
open('/tmp/p34/mut_%s.html'%n,'w',encoding='utf8').write(h.replace(o,w))
PY
  r=$(timeout 900 node uivista3d.js /tmp/p34/mut_$name.html 7 2>&1 | python3 -c "import json,sys
try:
 d=json.load(sys.stdin);f=d['fallos'];e=d['errores_de_pagina'];print('DETECTADO' if (f or e) else 'NO DETECTADO',len(f),e,(f or [''])[0][:80])
except Exception as e: print('DETECTADO (fallo de ejecución)')")
  echo "$name: $r"
done < muts13.txt
