"""白龍的完整翅膀：原圖每一格的翅膀外側都被格線（或圖邊）切掉，這裡用裂空龍爪大圖裡幾乎完整的左翅，
補上翼尖與被爪子擋住的內側翼膜，做成一片完整翅膀，再依各方向的骨架位置貼上。"""
import os
import numpy as np,cv2
from scipy import ndimage as nd
from PIL import Image
HERE=os.path.dirname(os.path.abspath(__file__))
sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
PX,PY=140,110;WW,WH=930,900      # 畫布左、上留白與大小（裂空龍爪大圖座標＋留白）
# 骨架點（大圖座標）：腕、肘、第三指尖、肩、翼尖
BONE={'wrist':(612,232),'elbow':(548,520),'finger':(322,642),'shoulder':(690,652),'tip':(-85,-60),'second':(158,456)}
def load(n):return np.asarray(Image.open(f'{HERE}/{n}.webp').convert('RGB')).astype(np.float32)/255
def mask(pts,shape,blur=1.0,off=(0,0)):
    m=np.zeros(shape,np.uint8);cv2.fillPoly(m,[np.round((np.array(pts,np.float64)+off)*16).astype(np.int32)],255,cv2.LINE_AA,4);return cv2.GaussianBlur(m,(0,0),blur).astype(np.float32)/255
def curve(*p,n=14):
    """三點弧線（二次貝茲，中間點在線上）"""
    a,m,b=[np.array(q,float) for q in p];c=2*m-(a+b)/2;t=np.linspace(0,1,n)[:,None];return [tuple(v) for v in (1-t)**2*a+2*t*(1-t)*c+t*t*b]
OUTER=[*curve((-85,-60),(60,-32),(200,0)),(300,29),(400,66),(490,105),(568,136),(552,96),(523,46),(572,84),(612,132),(655,186),(682,196),(676,174),(694,212),(722,248),(743,291),(706,266),(672,263),(640,270),
 (612,318),(596,380),(586,440),(584,490),(600,540),(640,596),(700,648),(694,684),(640,690),(560,640),(480,575),(400,570),(322,642),*curve((322,642),(270,480),(158,456)),*curve((158,456),(228,250),(140,92)),*curve((140,92),(60,20),(-85,-60))]
CLAW=[(330,700),(345,640),(372,612),(440,640),(485,640),(500,590),(540,555),(580,560),(612,600),(625,640),(720,660),(740,760),(330,760)]
def master():
    key=load('claw-key')[:WH-PY,:WW-PX];img=cv2.copyMakeBorder(key,PY,0,PX,0,cv2.BORDER_CONSTANT)
    # 爪風與雷光：從翼膜上拿掉
    r,g,b=img[...,0],img[...,1],img[...,2];y,x=np.mgrid[0:WH,0:WW].astype(np.float32)
    # 第二指尖被爪風蓋住：沿指骨方向拿旁邊的翼膜補
    X,Y=x-PX,y-PY;w=(sm(262,232,X)*sm(318,350,Y))[...,None];img=img*(1-w)+cv2.remap(img,x+112,y-62,cv2.INTER_LINEAR)*w
    dark=cv2.morphologyEx((img.max(2)>.17).astype(np.uint8),cv2.MORPH_CLOSE,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(13,13)));dark=cv2.morphologyEx(dark,cv2.MORPH_OPEN,np.ones((5,5),np.uint8));dark=nd.binary_fill_holes(dark).astype(np.uint8);dark[(Y>330)&(X<262)|(Y>520)&(X<520)]=1;solid=cv2.GaussianBlur(cv2.erode(dark,np.ones((5,5),np.uint8)).astype(np.float32),(0,0),1.2)
    # 翼尖：大圖上緣切掉的一小角，往翼尖等比縮小延伸
    tx,ty=BONE['tip'][0]+PX,BONE['tip'][1]+PY;k=np.where(y<PY+8,(PY+8-ty)/np.maximum(y-ty,1.5),1);mv=lambda q:cv2.remap(q,(tx+(x-tx)*k).astype(np.float32),(ty+(y-ty)*k).astype(np.float32),cv2.INTER_LINEAR);img=mv(img);solid=mv(solid)
    # 爪子與爪風擋住的下半部：用右側原圖同一塊補
    s=load('dragon-sheet')[150:800,711:1057];src=np.float32([(155,108),(114,262),(10,385),(176,326)]);dst=np.float32([BONE[k] for k in('wrist','elbow','finger','shoulder')])+(PX,PY)
    A=np.linalg.lstsq(np.c_[src,np.ones(4)],dst,rcond=None)[0].T;low=cv2.warpAffine(s,A,(WW,WH),flags=cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE)
    v2=[(0,262),*curve((0,262),(9,310),(10,385)),*curve((10,385),(60,313),(112,372)),(150,352),(182,338),(176,318),(114,262),(108,225),(0,225)]
    lit=cv2.GaussianBlur(cv2.erode(cv2.morphologyEx((s.max(2)>.2).astype(np.uint8),cv2.MORPH_CLOSE,np.ones((5,5),np.uint8)),np.ones((2,2),np.uint8)).astype(np.float32),(0,0),.7)
    lowa=cv2.warpAffine(mask(v2,s.shape[:2],.8)*lit,A,(WW,WH));top=mask(OUTER,(WH,WW),1.0,(PX,PY))*solid*sm(585,505,Y+np.clip(X-470,0,90)*-.6)*(1-mask(CLAW,(WH,WW),5,(PX,PY)))
    c=np.clip(img*np.array([1.12,1.10,1.06],np.float32),0,1);rest=lowa*(1-top);return np.dstack([c*top[...,None]+np.clip(low*.92,0,1)*rest[...,None],top+rest]).astype(np.float32)
_M=None
def wing(size,pts,gain=1.0,origin=(0,0)):
    """pts：{骨架名:(x,y)}，至少三點；回傳 size=(寬,高) 的預乘透明圖"""
    global _M
    if _M is None:_M=master()
    ks=list(pts);s=np.array([BONE[k] for k in ks],float)+(PX,PY);d=np.array([pts[k] for k in ks],float)+origin
    A=np.linalg.lstsq(np.c_[s,np.ones(len(ks))],d,rcond=None)[0].T;f=np.sqrt(abs(np.linalg.det(A[:,:2])));m=_M
    if f<.7:m=cv2.GaussianBlur(m,(0,0),.42/f)
    o=cv2.warpAffine(m,A,size,flags=cv2.INTER_LINEAR);o[...,:3]=np.minimum(o[...,:3]*gain,o[...,3:]);return o
def straight(p):
    a=p[...,3:];return np.dstack([np.clip(p[...,:3]/np.maximum(a,1/255),0,1),np.clip(a,0,1)])
if __name__=='__main__':
    import sys
    m=master();bg=np.array([.47,.41,.3]);Image.fromarray((np.clip(m[...,:3]+bg*(1-m[...,3:]),0,1)*255).astype('uint8')).save(sys.argv[1])
