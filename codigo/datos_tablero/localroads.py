import cv2,json,numpy as np,sys
from scipy import ndimage
im=cv2.imread('/tmp/vmod_x/images/Triomphe-a-Marengo.BOARD.BIG.jpg'); rgb=im[:,:,::-1].astype(int)
R,G,B=rgb[:,:,0],rgb[:,:,1],rgb[:,:,2]
brown=((R>110)&(R<200)&(R-B>45)&(G>85)&(G<160)&(R-G>12)&(B<125)).astype(np.uint8)
main=np.load('roadmask.npy').astype(np.uint8)
road=cv2.dilate(((brown>0)|(main>0)).astype(np.uint8),np.ones((3,3),np.uint8))
np.save('roadall.npy',road)
d=json.load(open('/home/claude/tam/data.json'))
miss=[]
for c in d['crossings']:
    x,y=int(c['x']),int(c['y']);w=road[max(0,y-9):y+10,max(0,x-9):x+10]
    n=int(w.sum()); 
    if n<25: miss.append((c['id'],c['a'],c['b'],c['main'],n))
print('crossings without road pixels near centre:',len(miss),miss)
