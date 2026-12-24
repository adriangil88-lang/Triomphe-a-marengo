#!/bin/bash
# usage: run.sh name 'sed-expr'
cd /home/claude/tam; rm -rf /tmp/mut/$1; mkdir -p /tmp/mut/$1; cp engine.js ai.js data.json audit3.js pre.js /tmp/mut/$1/
cd /tmp/mut/$1; sed -i "$2" engine.js; cmp -s engine.js /home/claude/tam/engine.js && { echo "$1: MUTATION NOT APPLIED"; exit; }
timeout 300 node audit3.js scen 4000 90000 3 2>&1 | python3 -c "
import sys,json
try:
  d=json.load(sys.stdin);print('$1:',d['violations'],'violaciones;',d['bad'][:4])
except Exception as e: print('$1: crash/detected by exception')"
