#!/bin/bash
# mutantes de la UI: cada línea "nombre|||viejo|||nuevo"
SRC=/home/claude/out/tam_offline.html
i=0
while IFS= read -r line; do
  [ -z "$line" ] && continue
  name="${line%%|||*}"; rest="${line#*|||}"; old="${rest%%|||*}"; new="${rest#*|||}"
  python3 - "$name" "$old" "$new" <<'PY'
import sys
n,o,w=sys.argv[1:4]; h=open('/home/claude/out/tam_offline.html',encoding='utf8').read()
c=h.count(o)
if c!=1: print('MUTANTE NO APLICABLE',n,c); sys.exit(3)
open('/tmp/p27/mut_%s.html'%n,'w',encoding='utf8').write(h.replace(o,w))
PY
  [ $? -ne 0 ] && continue
  r=$(timeout 280 node uidec.js /tmp/p27/mut_$name.html portrait2d 60 9 sint 100 2>&1 | python3 -c "import json,sys
try:
 d=json.load(sys.stdin);n=sum(v for k,v in d.items() if k.startswith('n_'));print('DETECTADO' if (n or d['err']) else 'NO DETECTADO',n,d['err'][:1])
except Exception as e: print('DETECTADO (fallo de ejecución)')")
  echo "$name: $r"
done < muts.txt
