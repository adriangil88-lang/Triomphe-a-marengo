import json,glob,sys,collections
pre=sys.argv[1]; T=collections.Counter(); N=collections.Counter(); fall=[]; errs=set(); fin=0; files=glob.glob(pre+'_*.json')
for f in files:
    try: d=json.load(open(f))
    except Exception as e: print('ilegible',f); continue
    for k,v in d['tipos'].items(): T[k]+=v
    for k,v in d.items():
        if k.startswith('n_'): N[k]+=v
    fall+=d['fallos']; errs|=set(d['err']); fin+= 1 if d.get('fin') else 0
print(len(files),'partidas | decisiones',sum(T.values()),dict(T)); print('fallos por clase',dict(N)); print('errores JS',sorted(errs)[:5]); print('muestras',sorted(set(fall))[:12])
