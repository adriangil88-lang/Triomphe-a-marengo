import cv2, json, numpy as np, sys
from scipy import ndimage
ink=None; H=W=0
def set_ink(path):
    global ink,H,W
    im=cv2.imread(path)[:,:,::-1].astype(np.int16); R,G,B=im[:,:,0],im[:,:,1],im[:,:,2]
    ink=((R-G>5)&(R<200)&(B<130)&(R>60)).astype(np.uint8); H,W=ink.shape
def conn(d,K,PAD=6,R=14):
    byloc={}
    for c in d['crossings']:
        for l in (c['a'],c['b']): byloc.setdefault(l,[]).append(c)
    res={}
    for l in d['locales']:
        cs=[c for c in byloc.get(l['id'],[]) if c['cc'].get(str(l['id'])) is not None]
        if len(cs)<2: continue
        m=np.zeros((H,W),np.uint8); cv2.fillPoly(m,[np.array(l['poly'],np.int32)],1)
        ys,xs=np.nonzero(m); y0,y1,x0,x1=max(ys.min()-30,0),min(ys.max()+31,H),max(xs.min()-30,0),min(xs.max()+31,W)
        mm=cv2.dilate(m[y0:y1,x0:x1],cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(2*PAD+1,2*PAD+1)))
        r=cv2.morphologyEx(ink[y0:y1,x0:x1],cv2.MORPH_CLOSE,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(K,K)))&mm
        lab,n=ndimage.label(r,structure=np.ones((3,3)))
        dist,idx=ndimage.distance_transform_edt(lab==0,return_indices=True)
        comp=[]
        for k,c in enumerate(cs):
            x=min(max(int(c['x'])-x0,0),lab.shape[1]-1); y=min(max(int(c['y'])-y0,0),lab.shape[0]-1)
            comp.append(int(lab[idx[0][y,x],idx[1][y,x]]) if dist[y,x]<=R else -1-k)
        for i in range(len(cs)):
            for j in range(i+1,len(cs)):
                res[(l['id'],cs[i]['id'],cs[j]['id'])]=comp[i]==comp[j] and comp[i]>0
    return res
def datacon(d):
    cc={c['id']:c for c in d['crossings']}
    return lambda L,i,j: cc[i]['cc'][str(L)]==cc[j]['cc'][str(L)]
