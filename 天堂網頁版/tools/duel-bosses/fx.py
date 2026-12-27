"""兩種招式特效圖集：duel-frost（蒼瞳白龍的藍白雷光爆裂）、duel-dark（紫晶魔導士的紫黑魔爆）。用法：python tools/duel-bosses/fx.py"""
import os,math
import numpy as np
from PIL import Image,ImageDraw,ImageFilter
ROOT=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
W,H,CX,CY,N=320,280,160,196,16   # 每格大小與落點（腳底）
YY,XX=np.mgrid[0:H,0:W].astype(np.float32);sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def draw(kind,n):
    rng=np.random.default_rng(7+n//2);t=n/(N-1);dark=kind=='dark';line=Image.new('L',(W*2,H*2));d=ImageDraw.Draw(line)
    grow=sm(0,.35,t);fade=1-sm(.62,1,t);v=np.zeros((H,W),np.float32)
    # 地面圓陣
    R=(60+78*grow);el=np.hypot(XX-CX,(YY-CY)*2.3)
    v+=(np.exp(-((el-R)/4)**2)*.9+np.exp(-((el-R*.72)/3)**2)*.5)*fade
    if dark:
        for k in range(2):
            p=[((CX+R*.98*math.cos(t*2+k*math.pi+i*2*math.pi/3))*2,(CY+R*.98/2.3*math.sin(t*2+k*math.pi+i*2*math.pi/3))*2) for i in range(3)];d.line(p+[p[0]],fill=int(190*fade),width=3)
    # 中央能量
    core=sm(.12,.4,t)*(1-sm(.5,.86,t));r=16+62*sm(.1,.55,t);cy=CY-46
    q=np.hypot(XX-CX,(YY-cy)*1.05);ball=np.exp(-(q/(r*.62))**2)*1.25*core;shell=np.exp(-((q-r*1.25)/7)**2)*.8*core
    v+=ball+shell
    # 放射碎晶或閃電
    for i in range(14 if dark else 9):
        a=i*2*math.pi/(14 if dark else 9)+rng.uniform(-.15,.15);r0=r*.55;r1=r0+(26+84*sm(.2,.7,t))*rng.uniform(.65,1.1);power=int(255*core)
        if dark:
            m=(r0+r1)/2+20*sm(.3,.8,t);s=5+5*rng.random();c,e=math.cos(a),math.sin(a);X,Y=CX+c*m,cy+e*m*.8
            d.polygon([((X+c*s*2.4)*2,(Y+e*s*2.4)*2),((X-e*s*.7)*2,(Y+c*s*.7)*2),((X-c*s*2.4)*2,(Y-e*s*2.4)*2),((X+e*s*.7)*2,(Y-c*s*.7)*2)],fill=power)
        else:
            pts=[];M=7
            for j in range(M):
                rr=r0+(r1-r0)*j/(M-1);aa=a+rng.uniform(-.17,.17)*(j>0);pts.append(((CX+math.cos(aa)*rr)*2,(cy+math.sin(aa)*rr*.8)*2))
            d.line(pts,fill=power,width=4)
    if not dark: # 從天而降的光柱
        beam=sm(0,.12,t)*(1-sm(.34,.6,t));w=10+10*sm(0,.3,t);v+=np.exp(-((XX-CX)/w)**2)*sm(CY+4,CY-20,YY)*beam*sm(0,60,YY)
    ln=np.asarray(line.filter(ImageFilter.GaussianBlur(.8)).resize((W,H),Image.LANCZOS)).astype(np.float32)/255;gl=np.asarray(line.filter(ImageFilter.GaussianBlur(9)).resize((W,H),Image.LANCZOS)).astype(np.float32)/255
    v=np.clip(v+ln+gl*1.2,0,1.4);edge=sm(0,14,XX)*sm(W,W-14,XX)*sm(0,14,YY)*sm(H,H-10,YY);v*=edge
    a=np.clip(v,0,1);hot=np.clip(v-.55,0,1)[...,None]/.6;lo=np.array((120,30,215) if dark else (40,135,255),np.float32);hi=np.array((248,225,255) if dark else (240,252,255),np.float32)
    rgb=lo+(hi-lo)*np.clip(hot,0,1)
    if dark:rgb*=(1-.55*np.clip(1-q/(r*.5),0,1)*sm(.3,.5,t)*core)[...,None]  # 黑色核心
    return Image.fromarray(np.dstack([rgb,a*255]).astype('uint8'),'RGBA')
for kind in('frost','dark'):
    sheet=Image.new('RGBA',(W*8,H*2))
    for n in range(N):sheet.paste(draw(kind,n),(n%8*W,n//8*H))
    p=f'{ROOT}/assets/skill-effects/duel-{kind}.webp';sheet.save(p,quality=88,method=5);print(p,sheet.size,os.path.getsize(p)//1024,'KB')
