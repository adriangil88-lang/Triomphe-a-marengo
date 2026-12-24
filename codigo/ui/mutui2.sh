#!/bin/bash
while IFS= read -r line; do
  [ -z "$line" ] && continue
  name="${line%%|||*}"; rest="${line#*|||}"; old="${rest%%|||*}"; new="${rest#*|||}"
  python3 - "$name" "$old" "$new" <<'PY' || continue
import sys
n,o,w=sys.argv[1:4]; o=o.replace("@@","\n"); w=w.replace("@@","\n"); h=open('/home/claude/out/tam_offline.html',encoding='utf8').read(); c=h.count(o)
if c!=1: print('MUTANTE NO APLICABLE',n,c); sys.exit(3)
open('/tmp/p27/mut_%s.html'%n,'w',encoding='utf8').write(h.replace(o,w))
PY
  m=portrait2d; case $name in r09*|r1*) m=portrait3d;; esac
  r=$(timeout 280 node uidec.js /tmp/p27/mut_$name.html $m 60 71 forzado 14 2>&1 | python3 -c "import json,sys
try:
 d=json.load(sys.stdin);n=d.get('n_tablero',0);print('DETECTADO' if n else 'NO DETECTADO',n,(d['fallos'] or [''])[0][:90])
except Exception as e: print('DETECTADO (fallo de ejecución)')")
  echo "$name: $r"
done < muts2.txt
