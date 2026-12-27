"""切割使用者提供的八方向圖並去背（黑底）。輸出 cut/<名稱>-<0..7>.png，順序同原圖：正面、右前、右側、右後、背面、左後、左側、左前。"""
import sys,os
import numpy as np
from PIL import Image
from scipy import ndimage as nd
LO,HI=[int(v) for v in (sys.argv[2:4] or (5,10))]
HERE=os.path.dirname(os.path.abspath(__file__));OUT=sys.argv[1];os.makedirs(OUT,exist_ok=True)
SRC={'dragon':([(3,346),(352,702),(711,1057),(1063,1405)],[(150,800),(1000,1682)]),
     'mage':([(2,362),(368,702),(708,1041),(1047,1405)],[(20,842),(902,1694)])}
def smooth(a,b,x):
    t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
for name,(cols,rows) in SRC.items():
    im=np.asarray(Image.open(f'{HERE}/{name}-sheet.webp').convert('RGB')).astype(float)
    for r,(y0,y1) in enumerate(rows):
        for c,(x0,x1) in enumerate(cols):
            p=im[y0:y1,x0:x1];lum=p.max(2);lo,hi=(16,46) if name=='dragon' else (LO,HI)
            solid=nd.binary_closing(np.pad(lum>hi,6),iterations=2)[6:-6,6:-6]
            lab,n=nd.label(solid)
            size=nd.sum(solid,lab,range(1,n+1));keep=np.isin(lab,1+np.flatnonzero(size>500))
            holes=nd.binary_fill_holes(keep)&~keep;hl,hn=nd.label(holes)
            if hn:
                hs=nd.sum(holes,hl,range(1,hn+1));keep|=np.isin(hl,1+np.flatnonzero(hs<(260 if name=='dragon' else 900)))
            near=nd.binary_dilation(keep,iterations=3)
            a=np.where(keep,1,np.where(near,smooth(lo,hi,lum),0));a=np.minimum(a,nd.gaussian_filter(a,.6)*1.25)
            rgb=np.clip(p/np.maximum(a,.35)[...,None],0,255)
            rgb=np.where(keep[...,None],p,rgb)
            Image.fromarray(np.dstack([rgb,a*255]).astype('uint8')).save(f'{OUT}/{name}-{r*4+c}.png')
