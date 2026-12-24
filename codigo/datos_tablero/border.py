import cv2, numpy as np, json
from scipy import ndimage
d=json.load(open('/home/claude/tam/data.json'))
mask=np.load('roadmask.npy')
H,W=mask.shape
lab=np.zeros((H,W),np.int32)
for l in d['locales']:
    cv2.fillPoly(lab,[np.array(l['poly'],np.int32)],l['id'])
# border pixels between labels (4-neigh), thickness 1; collect by pair
dm=cv2.dilate(mask,np.ones((5,5),np.uint8))
pairs={}
for dy,dx in ((0,1),(1,0)):
    A=lab[:H-dy,:W-dx]; Bb=lab[dy:,dx:]
    sel=(A!=Bb)&(A>0)&(Bb>0)
    ys,xs=np.where(sel)
    for y,x in zip(ys,xs):
        a=int(A[y,x]); b=int(Bb[y,x]); k=(min(a,b),max(a,b))
        pairs.setdefault(k,[]).append((x,y))
cnt={}
for c in d['crossings']:
    if c['main']: cnt[(c['a'],c['b'])]=cnt.get((c['a'],c['b']),0)+1
rep=[]
for k,pts in pairs.items():
    hit=[(x,y) for x,y in pts if dm[min(max(y,0),H-1),min(max(x,0),W-1)]]
    if not hit: n=0
    else:
        m=np.zeros((H,W),np.uint8)
        for x,y in hit: m[y,x]=1
        # cluster within 14px
        m2=cv2.dilate(m,np.ones((15,15),np.uint8)); n,_=ndimage.label(m2)
        n=int(_) if isinstance(_,(int,np.integer)) else n
    # recompute properly
    if hit:
        m=np.zeros((H,W),np.uint8)
        for x,y in hit: m[y,x]=1
        m2=cv2.dilate(m,np.ones((15,15),np.uint8)); lbl,n=ndimage.label(m2)
    exp=cnt.get(k,0)
    if n!=exp: rep.append((k,exp,n,len(pts),len(hit)))
print('pairs with border',len(pairs)); print('mismatch main crossing count (data, image):')
for r in sorted(rep): print(r)
