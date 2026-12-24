#!/bin/bash
# Oráculo 7: cobertura combinada de todos los oráculos sobre engine.js y ai.js. Falla si aparecen líneas nunca ejecutadas fuera de la lista conocida.
cd "$(dirname "$0")"; rm -rf /tmp/cov; export NODE_V8_COVERAGE=/tmp/cov
node audit4.js 25 900 >/dev/null; node audit3.js 40 900 >/dev/null; node audit3.js scen 2000 900 >/dev/null; node scen.js >/dev/null; node scen2.js >/dev/null; node scen3.js >/dev/null; node audit4.js ejemplo >/dev/null; node audit6_meta.js 6 900 >/dev/null
unset NODE_V8_COVERAGE
node cobertura.js /tmp/cov engine.js --lista > /tmp/cov_e.txt; head -1 /tmp/cov_e.txt
# Líneas conocidas SIN ejecutar y por qué (código muerto o solo de la interfaz); cualquier otra línea nunca ejecutada es FALLO.
KNOWN='adjLocs|rnd\(\)|organizeOptions|if \(this.T.side !== .F. \|\| this.T.cmds < 1\) return null|const dis = this.onMap|return dis.length|fallback: best single|const b = aPool.filter'
echo "Nunca ejecutadas (excluidas las conocidas: adjLocs/rnd = código muerto, organizeOptions = ayuda solo de la UI):"
grep -P '\tno\t' /tmp/cov_e.txt | grep -v -E "$KNOWN" | tee /tmp/cov_new.txt
node cobertura.js /tmp/cov ai.js | head -1
[ -s /tmp/cov_new.txt ] && { echo 'RESULTADO: FALLO (líneas nuevas sin ejecutar)'; exit 1; } || echo 'RESULTADO: OK'
