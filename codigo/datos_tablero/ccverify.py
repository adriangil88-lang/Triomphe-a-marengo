import cv2,json,numpy as np
from scipy import ndimage
road=np.load('roadall.npy'); d=json.load(open('/home/claude/tam/data.json')); H,W=road.shape
byloc={}
for c in d['crossings']:
    for l in (c['a'],c['b']): byloc.setdefault(l,[]).append(c)
bad=[]; tot=0
for l in d['locales']:
    cs=byloc.get(l['id'],[])
    if len(cs)<2: continue
    m=np.zeros((H,W),np.uint8); cv2.fillPoly(m,[np.array(l['poly'],np.int32)],1); m=cv2.dilate(m,np.ones((9,9),np.uint8))
    r=cv2.dilate(cv2.erode(road&m,np.ones((2,2),np.uint8)),np.ones((4,4),np.uint8))
    lab,n=ndimage.label(r)
    comp={}
    for c in cs:
        x,y=int(c['x']),int(c['y']); win=lab[max(0,y-10):y+11,max(0,x-10):x+11]
        vals=win[win>0]; comp[c['id']]=int(np.bincount(vals).argmax()) if len(vals) else 0
    # compare partitions among crossings with cc not None
    ids=[c['id'] for c in cs]
    for i in range(len(cs)):
        for j in range(i+1,len(cs)):
            a,b=cs[i],cs[j]; ca,cb=a['cc'][str(l['id'])],b['cc'][str(l['id'])]
            if ca is None or cb is None: continue
            tot+=1
            data=(ca==cb); img=(comp[a['id']]==comp[b['id']] and comp[a['id']]!=0)
            if data!=img: bad.append((l['id'],a['id'],b['id'],'datos:'+('conectadas' if data else 'no'),'imagen:'+('conectadas' if img else 'no')))
print('pairs',tot,'mismatch',len(bad))
for b in bad: print(b)
json.dump(bad,open('ccbad.json','w'))
