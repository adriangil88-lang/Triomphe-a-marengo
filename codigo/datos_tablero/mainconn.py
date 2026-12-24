import cv2, numpy as np, json
from scipy import ndimage
d=json.load(open('/home/claude/tam/data.json')); mask=np.load('roadmask.npy')
H,W=mask.shape
m=cv2.morphologyEx(mask,cv2.MORPH_CLOSE,np.ones((7,7),np.uint8))
out=[]
by={}
for c in d['crossings']:
    for l in (c['a'],c['b']): by.setdefault(l,[]).append(c)
for l in d['locales']:
    pm=np.zeros((H,W),np.uint8); cv2.fillPoly(pm,[np.array(l['poly'],np.int32)],1)
    pm=cv2.dilate(pm,np.ones((25,25),np.uint8))  # include border zone where crossings sit
    mm=m&pm
    lab,n=ndimage.label(mm,structure=np.ones((3,3)))
    cs=[c for c in by.get(l['id'],[]) if c['main']]
    comp={}
    for c in cs:
        x,y=c['x'],c['y']; r=28
        sub=lab[max(0,y-r):y+r+1,max(0,x-r):x+r+1]
        ys,xs=np.nonzero(sub)
        if not len(ys): comp[c['id']]=None; continue
        dd=(ys+max(0,y-r)-y)**2+(xs+max(0,x-r)-x)**2
        comp[c['id']]=int(sub[ys[dd.argmin()],xs[dd.argmin()]])
    for i in range(len(cs)):
        for j in range(i+1,len(cs)):
            A,B=cs[i],cs[j]; ia,ib=comp[A['id']],comp[B['id']]
            img_conn=(ia is not None and ia==ib)
            cc_conn=(A['cc'][str(l['id'])]!=None and A['cc'][str(l['id'])]==B['cc'][str(l['id'])])
            mc_conn=(A['mc'][str(l['id'])]!=None and A['mc'][str(l['id'])]==B['mc'][str(l['id'])])
            if img_conn!=cc_conn or img_conn!=mc_conn:
                out.append((l['id'],A['id'],B['id'],'img',img_conn,'cc',cc_conn,'mc',mc_conn))
print(len(out))
for o in out: print(o)
