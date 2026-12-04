"""Crop of a plate with a uv grid (step 0.025, labels every 0.05) for placing polygons, pivots and gag points.
usage: python3 tools/grid.py BEER_DIR plate x0 x1 y0 y1 out.png [height]"""
import sys, cv2
B, pid = sys.argv[1], sys.argv[2]
x0, x1, y0, y1 = map(float, sys.argv[3:7]); out = sys.argv[7]
H = int(sys.argv[8]) if len(sys.argv) > 8 else 900
im=cv2.imread(f'{B}/plates/{pid}.jpg'); h,w=im.shape[:2]
c=im[int(y0*h):int(y1*h), int(x0*w):int(x1*w)]
s=H/c.shape[0]; c=cv2.resize(c,(int(c.shape[1]*s),H),interpolation=cv2.INTER_AREA)
def X(u): return int((u-x0)*w*s)
def Y(v): return int((v-y0)*h*s)
st=0.025
import math
u=math.ceil(x0/st)*st
while u<x1:
    major=abs(round(u/0.05)*0.05-u)<1e-6
    cv2.line(c,(X(u),0),(X(u),H),(255,0,255) if major else (255,255,0),1)
    if major: cv2.putText(c,f'{u:.2f}',(X(u)+2,12),cv2.FONT_HERSHEY_SIMPLEX,0.38,(0,255,255),1)
    u+=st
v=math.ceil(y0/st)*st
while v<y1:
    major=abs(round(v/0.05)*0.05-v)<1e-6
    cv2.line(c,(0,Y(v)),(c.shape[1],Y(v)),(255,0,255) if major else (255,255,0),1)
    if major: cv2.putText(c,f'{v:.2f}',(2,Y(v)-2),cv2.FONT_HERSHEY_SIMPLEX,0.38,(0,255,255),1)
    v+=st
cv2.imwrite(out,c)
