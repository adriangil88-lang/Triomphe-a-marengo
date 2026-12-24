import cv2, numpy as np, json
from scipy import ndimage
im=cv2.imread('/tmp/vmod_x/images/Triomphe-a-Marengo.BOARD.BIG.jpg'); rgb=im[:,:,::-1].astype(np.int32)
R,G,B=rgb[:,:,0],rgb[:,:,1],rgb[:,:,2]
mask=((R-G>55)&(R>105)&(R<230)&(B<130)&((R-B)>50)).astype(np.uint8)
d=json.load(open('/home/claude/tam/data.json'))
# classification
bad=[]
for c in d['crossings']:
    x,y=c['x'],c['y']; n=int(mask[y-12:y+13,x-12:x+13].sum())
    isMain=n>=20
    if isMain!=c['main']: bad.append((c['id'],c['a'],c['b'],c['main'],n))
print('main flag disagreements:',bad)
np.save('roadmask.npy',mask)
