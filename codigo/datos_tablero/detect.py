import cv2, numpy as np, json, sys
from collections import Counter
im=cv2.imread('/tmp/vmod_x/images/Triomphe-a-Marengo.BOARD.BIG.jpg'); g=cv2.cvtColor(im,cv2.COLOR_BGR2GRAY).astype(np.float32)
def L(x0,y0,x1,y1): return g[120+y0//5:120+y1//5, 530+x0//5:530+x1//5]
T={'I':L(85,135,175,185),'C':L(85,230,175,285),'A':L(85,330,175,385),'O':L(75,430,180,480),'X':L(75,525,185,580)}
def rot(t,ang):
    h,w=t.shape; S=int(np.ceil(np.hypot(h,w)))+4
    pad=np.full((S,S),float(np.median(t)),np.float32); y0=(S-h)//2; x0=(S-w)//2; pad[y0:y0+h,x0:x0+w]=t
    M=cv2.getRotationMatrix2D((S/2,S/2),-ang,1.0)  # image coords: positive angle = clockwise visually requires -ang
    r=cv2.warpAffine(pad,M,(S,S),flags=cv2.INTER_CUBIC,borderValue=float(np.median(t)))
    # crop to rotated bbox of box
    c=int(np.ceil(abs(w*np.cos(np.radians(ang)))+abs(h*np.sin(np.radians(ang)))))+2; d=int(np.ceil(abs(w*np.sin(np.radians(ang)))+abs(h*np.cos(np.radians(ang)))))+2
    cy,cx=S//2,S//2
    return r[max(0,cy-d//2):cy+d//2+1, max(0,cx-c//2):cx+c//2+1]
d=json.load(open('/home/claude/tam/data.json'))
THR=float(sys.argv[1]) if len(sys.argv)>1 else 0.62
out={}
for a in d['approaches']:
    r=38; x,y=a['x'],a['y']
    win=g[y-r:y+r, x-r:x+r]
    found=[]
    for k,t in T.items():
        best=[]
        for da in (-6,-3,0,3,6):
            ang=a['ang']+da
            tt=rot(t,ang%180)
            if tt.shape[0]>=win.shape[0] or tt.shape[1]>=win.shape[1]: continue
            res=cv2.matchTemplate(win,tt,cv2.TM_CCOEFF_NORMED)
            ys,xs=np.where(res>=THR)
            for yy,xx in zip(ys,xs): best.append((float(res[yy,xx]),xx+tt.shape[1]/2,yy+tt.shape[0]/2))
        best.sort(reverse=True); keep=[]
        for s,xx,yy in best:
            if all((xx-kx)**2+(yy-ky)**2>81 for _,kx,ky,_ in keep): keep.append((s,xx,yy,k))
        found+=keep
    # cross-type suppression: keep the best-scoring type per position
    found.sort(reverse=True); fin=[]
    for s,xx,yy,k in found:
        if all((xx-kx)**2+(yy-ky)**2>64 for _,kx,ky,_ in fin): fin.append((s,xx,yy,k))
    out[a['key']]=[(round(s,2),round(xx-r+x),round(yy-r+y),k) for s,xx,yy,k in fin]
json.dump(out,open('detect.json','w'))
bad=0; rows=[]
for a in d['approaches']:
    exp=Counter(s for l in a['sym'] for s in a['sym'][l])
    got=Counter(k for _,_,_,k in out[a['key']])
    if exp!=got: bad+=1; rows.append((a['key'],dict(exp),dict(got)))
print('approaches',len(d['approaches']),'mismatch',bad)
for r in rows[:60]: print(r)
