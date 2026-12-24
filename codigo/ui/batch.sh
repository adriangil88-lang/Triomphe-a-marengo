#!/bin/bash
# uso: batch.sh <html> <prefijo> <semillas...>
H=$1; P=$2; shift 2
for s in "$@"; do
 for m in portrait2d land2d; do timeout 260 node uidec.js $H $m 200 $s > ${P}_${m}_$s.json 2>&1 & done; wait
done
