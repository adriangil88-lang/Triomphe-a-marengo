import cv2, numpy as np, json
im=cv2.imread('/tmp/vmod_x/images/Triomphe-a-Marengo.BOARD.BIG.jpg')
g=cv2.cvtColor(im,cv2.COLOR_BGR2GRAY)
# legend glyph boxes in full-res coords (crop origin 530,120; scale 5)
def L(x0,y0,x1,y1): return g[120+y0//5:120+y1//5, 530+x0//5:530+x1//5]
T={'I':L(85,135,175,185),'C':L(85,230,175,285),'A':L(85,330,175,385),'O':L(75,430,180,480),'X':L(75,525,185,580),'D':L(95,615,170,700)}
for k,v in T.items(): print(k,v.shape); cv2.imwrite(f'tm_{k}.png',cv2.resize(v,None,fx=6,fy=6,interpolation=cv2.INTER_CUBIC))
