#!/bin/bash
cd /home/claude/tam; rm -rf /tmp/mut/$1; mkdir -p /tmp/mut/$1; cp engine.js ai.js data.json audit3.js audit4.js pre.js /tmp/mut/$1/
cd /tmp/mut/$1; sed -i "$2" engine.js; cmp -s engine.js /home/claude/tam/engine.js && { echo "$1: NO APLICADA"; exit; }
timeout 100 node audit4.js 40 700 2>&1 | python3 -c "
import sys,json
try:
  d=json.load(sys.stdin);print('$1:',d['violations'],'violaciones;',d['bad'][:4])
except Exception as e: print('$1: excepción (detectada)')"
