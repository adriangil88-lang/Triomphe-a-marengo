import cv2,json,numpy as np
from scipy import ndimage
road=np.load('roadall.npy'); d=json.load(open('/home/claude/tam/data.json'))
H,W=road.shape
masks={}
for l in d['locales']:
    m=np.zeros((H,W),np.uint8); cv2.fillPoly(m,[np.array(l['poly'],np.int32)],1); masks[l['id']]=m
pairs=set()
for a in d['approaches']: pairs.add((min(a['a'],a['b']),max(a['a'],a['b'])))
cr={}
for c in d['crossings']: cr.setdefault((min(c['a'],c['b']),max(c['a'],c['b'])),[]).append(c)
k=np.ones((13,13),np.uint8)
extra=[];notfound=[]
allpairs=set(pairs)|set(cr)
print('pairs w/ crossings not adjacent by approach:',[p for p in cr if p not in pairs])
for (a,b) in sorted(allpairs):
    zone=cv2.dilate(masks[a],k)&cv2.dilate(masks[b],k)
    # also remove interior of both (keep only thin border band)
    rz=(road&zone)
    lab,n=ndimage.label(cv2.dilate(rz,np.ones((9,9),np.uint8)))
    comps=[]
    for i in range(1,n+1):
        ys,xs=np.nonzero((lab==i)&(rz>0))
        if len(xs)<12: continue
        comps.append((xs.mean(),ys.mean(),len(xs)))
    cs=cr.get((a,b),[])
    used=set()
    for c in cs:
        best=min(comps,key=lambda q:(q[0]-c['x'])**2+(q[1]-c['y'])**2,default=None)
        if best is None or ((best[0]-c['x'])**2+(best[1]-c['y'])**2)**.5>35: notfound.append((c['id'],a,b,c['main'],None if best is None else round(((best[0]-c['x'])**2+(best[1]-c['y'])**2)**.5)))
        else: used.add(comps.index(best))
    for i,q in enumerate(comps):
        if i not in used: extra.append((a,b,round(q[0]),round(q[1]),q[2]))
print('crossings with no road on border:',len(notfound),notfound)
print('road clusters on border without crossing:',len(extra))
for e in extra: print(e)
