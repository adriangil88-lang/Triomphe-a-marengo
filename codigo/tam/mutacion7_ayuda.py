#!/usr/bin/env python3
"""Mutación del motor y del texto de la ayuda contra el ORÁCULO 35 (audit35_ayuda.js). Lee muts7.json [[nombre, archivo, viejo, nuevo], ...]. Uso: python3 mutacion7_ayuda.py [N partidas] [semilla] [filtro]"""
import json,sys,os,shutil,subprocess,glob
here=os.path.dirname(os.path.abspath(__file__)); N=sys.argv[1] if len(sys.argv)>1 else '14'; S=sys.argv[2] if len(sys.argv)>2 else '19'; flt=sys.argv[3] if len(sys.argv)>3 else ''
ms=json.load(open(os.path.join(here,'muts7.json'),encoding='utf8')); res={}
for name,f,o,n in ms:
    if flt and flt not in name: continue
    d='/tmp/mt35'; shutil.rmtree(d,ignore_errors=True); os.makedirs(d)
    for x in glob.glob(here+'/*.js')+glob.glob(here+'/*.json'): shutil.copy(x,d)
    p=os.path.join(d,f); s=open(p,encoding='utf8').read()
    if s.count(o)!=1: print(name,'NO APLICABLE',s.count(o)); continue
    open(p,'w',encoding='utf8').write(s.replace(o,n))
    try:
        r=subprocess.run(['node','audit35_ayuda.js',N,S],cwd=d,capture_output=True,text=True,timeout=300,env=dict(os.environ,UISRC=d+'/ui2_main.js')); out=json.loads(r.stdout)
        fa=out['fallos']; st='NO DETECTADO' if fa=='ninguno' else 'DETECTADO %d %s'%(len(fa),fa[0]['tipo'] if fa and fa[0] else '')
    except Exception as e: st='DETECTADO (fallo de ejecución)'
    res[name]=st; print(name,st,flush=True)
