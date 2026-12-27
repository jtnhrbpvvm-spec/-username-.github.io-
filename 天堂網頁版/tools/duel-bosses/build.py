"""紫晶魔導士（動作參考新版巫妖 16578）與蒼瞳白龍（動作參考巨大飛龍 10573）的動作圖集產生器。
用法：python tools/duel-bosses/build.py <暫存資料夾>（先跑 cut.py 到 <暫存資料夾>/cut；需要 pillow、numpy、scipy、opencv-python-headless）
輸出 assets/native-monsters/duel-dragon.webp、duel-mage.webp 與 data/duel-bosses-frames.js"""
import sys,os,json,math
import numpy as np
import cv2
cv2.setNumThreads(1)
from concurrent.futures import ProcessPoolExecutor
from PIL import Image,ImageDraw,ImageFilter
from scipy import ndimage as nd
HERE=os.path.dirname(os.path.abspath(__file__));ROOT=os.path.dirname(os.path.dirname(HERE))
TMP=sys.argv[1] if len(sys.argv)>1 else '.'
D={'duel-dragon':1.1,'duel-mage':1.25} # 圖集解析度倍率（遊戲以 1 倍顯示，要大於 1）；白龍較大，解析度低一點省記憶體
W,H=1400,1400;OX,OY=525,400 # 工作畫布；原圖左上角放在 (OX,OY)
smooth=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))

def load(name,i):
    a=np.asarray(Image.open(f'{TMP}/cut/{name}-{i}.png').convert('RGBA')).astype(np.float32)/255
    a=a.copy();a[...,:3]*=a[...,3:];out=np.zeros((H,W,4),np.float32);out[OY:OY+a.shape[0],OX:OX+a.shape[1]]=a;return out,a.shape[1]
STEP=1                     # 出影格時的取樣間距（座標一律用原圖單位）；魔導士最後會縮很小，用 2 就夠
def warp(img,m):
    """m：輸出→來源的 2x3 矩陣（x,y，原圖單位）"""
    m=np.asarray(m,np.float64).copy();m[:,2]/=STEP
    return cv2.warpAffine(img,m,(img.shape[1],img.shape[0]),flags=cv2.INTER_LINEAR|cv2.WARP_INVERSE_MAP)
def remap(img,y,x):return cv2.remap(img,(x/STEP).astype(np.float32),(y/STEP).astype(np.float32),cv2.INTER_LINEAR)
def coarse(n):
    global STEP,XX,YY
    STEP=n;YY,XX=np.mgrid[0:H:n,0:W:n].astype(np.float32)
def shrink(img):return cv2.resize(img,(W//STEP,H//STEP),interpolation=cv2.INTER_AREA)
def affine(pivot,ang=0,sx=1,sy=1,shear=0,move=(0,0)):
    """以 pivot 為中心縮放、傾斜、旋轉（度，順時針為正），再平移；回傳輸出→來源矩陣"""
    t=math.radians(ang);c,s=math.cos(t),math.sin(t)
    A=np.array([[c,-s],[s,c]])@np.array([[1,shear],[0,1]])@np.diag([sx,sy]);I=np.linalg.inv(A);p=np.array(pivot,float)
    return np.hstack([I,(p-I@(p+np.array(move,float)))[:,None]])
def over(a,b):return b+a*(1-b[...,3:])
def tidy(img,least=900):
    """拆層後留在外面的碎屑（沒有連在主體上的小塊）清掉"""
    n,lab,st,_=cv2.connectedComponentsWithStats((img[...,3]>.12).astype(np.uint8),connectivity=8)
    bad=[k for k in range(1,n) if st[k,4]<least];m=np.isin(lab,bad)
    return img*(1-cv2.dilate(m.astype(np.uint8),np.ones((3,3),np.uint8)).astype(np.float32)*((lab==0)|m))[...,None]
def polymask(pts,blur=1.2):
    m=Image.new('L',(W,H));ImageDraw.Draw(m).polygon([(x+OX,y+OY) for x,y in pts],fill=255)
    return np.asarray(m.filter(ImageFilter.GaussianBlur(blur))).astype(np.float32)/255
YY,XX=np.mgrid[0:H,0:W].astype(np.float32)
def glow(img,x,y,r,color,power=1.0):
    g=np.exp(-((XX-x)**2+(YY-y)**2)/(2*(r*.5)**2))*power;g=np.clip((g-.04)/.96,0,1)[...,None];c=np.array(color,np.float32)/255
    core=np.clip(g*1.7-.9,0,1);rgb=g*c*(1-core)+core
    out=img.copy();out[...,:3]=1-(1-np.clip(out[...,:3],0,1))*(1-np.minimum(rgb,g));out[...,3:]=1-(1-out[...,3:])*(1-g*.9);return out
def shadow(cx,cy,rx,ry,a):
    d=((XX-cx)/rx)**2+((YY-cy)/ry)**2;o=np.zeros(XX.shape+(4,),np.float32);o[...,3]=a*(1-smooth(.35,1.0,d));return o
def ring(cx,cy,r,a,spin):
    """腳下魔法陣（壓扁的圓環、六芒星與符文刻度）"""
    S=700;im=Image.new('L',(S,S));d=ImageDraw.Draw(im);c=S/2;R=S*.45
    for q,w in((1,9),(.84,5),(.5,5)):d.ellipse((c-R*q,c-R*q,c+R*q,c+R*q),outline=255,width=w)
    for k in range(2):
        p=[(c+R*.84*math.cos(spin+k*math.pi+i*2*math.pi/3),c+R*.84*math.sin(spin+k*math.pi+i*2*math.pi/3)) for i in range(3)];d.line(p+[p[0]],fill=235,width=6)
    for i in range(24):
        t=spin+i*math.pi/12;d.line((c+R*.88*math.cos(t),c+R*.88*math.sin(t),c+R*.96*math.cos(t),c+R*.96*math.sin(t)),fill=255,width=7)
    im=im.resize((int(r*2/.9),int(r*.9/.9)),Image.LANCZOS);g=Image.new('L',(W,H));g.paste(im,(int(cx-im.width/2),int(cy-im.height/2)))
    l=np.asarray(g).astype(np.float32)/255;b=np.asarray(g.filter(ImageFilter.GaussianBlur(9))).astype(np.float32)/255
    if STEP>1:l,b=shrink(l),shrink(b)
    v=np.clip(l+b*1.3,0,1)*a;o=np.zeros(XX.shape+(4,),np.float32);o[...,3]=v;o[...,0]=v*(.62+.38*l);o[...,1]=v*(.2+.6*l);o[...,2]=v;return o

# ───────── 白龍 ─────────
# 每個方向：翅膀[外框,肩膀支點,往下拍的旋轉方向(順時針為正),幅度,是否在身體前面]、腳底中心、嘴巴、頭朝向
DR={
0:dict(foot=(172,585),mouth=(180,292),face=0,wings=[([(-9,10),(128,10),(128,118),(92,135),(84,230),(112,270),(142,300),(138,322),(85,345),(60,330),(30,405),(-9,410)],(130,315),-1,1,0),([(354,10),(232,10),(232,118),(268,128),(276,200),(272,245),(232,285),(222,315),(250,345),(300,330),(322,410),(354,410)],(228,315),1,1,0)]),
1:dict(foot=(195,560),mouth=(280,262),face=1,wings=[([(-9,5),(172,5),(172,124),(120,130),(108,220),(118,262),(165,310),(150,345),(105,350),(60,335),(25,405),(-9,405)],(158,328),-1,1,0),([(358,30),(245,90),(245,135),(275,150),(300,180),(322,212),(327,262),(300,310),(310,395),(358,395)],(262,320),1,.3,0)]),
2:dict(foot=(190,540),mouth=(312,262),face=1,wings=[([(-9,5),(275,5),(275,150),(222,152),(212,172),(185,176),(181,212),(180,290),(200,330),(120,345),(60,330),(20,390),(-9,390)],(188,322),-1,.85,0)]),
3:dict(foot=(190,550),mouth=(318,262),face=1,wings=[([(-9,5),(195,95),(195,155),(150,160),(135,240),(165,300),(170,335),(120,345),(90,310),(25,405),(-9,405)],(168,330),-1,.9,0),([(354,10),(300,30),(225,105),(170,230),(145,400),(172,402),(200,350),(225,378),(248,330),(250,200),(300,125),(354,145)],(212,362),1,.45,1)]),
4:dict(foot=(170,560),mouth=None,face=0,wings=[([(-9,5),(135,55),(135,138),(105,140),(95,220),(112,258),(150,290),(150,325),(90,345),(60,325),(22,440),(-9,440)],(148,312),-1,1,0),([(354,5),(205,85),(205,135),(240,140),(250,220),(232,258),(195,290),(195,330),(255,345),(290,325),(318,445),(354,445)],(197,312),1,1,0)]),
5:dict(foot=(170,555),mouth=None,face=-1,wings=[([(-9,40),(80,105),(80,145),(60,150),(55,200),(72,262),(145,345),(130,375),(85,350),(50,335),(35,435),(-9,435)],(138,350),-1,.4,1),([(360,15),(140,90),(140,150),(185,150),(200,220),(190,260),(155,300),(160,328),(225,346),(270,325),(300,430),(360,430)],(165,318),1,.9,0)]),
6:dict(foot=(165,555),mouth=(38,265),face=-1,wings=[([(360,5),(95,85),(95,152),(125,150),(143,186),(152,230),(152,300),(155,330),(230,345),(275,325),(325,410),(360,410)],(165,322),1,.85,0)]),
7:dict(foot=(165,580),mouth=(62,285),face=-1,wings=[([(-9,40),(110,120),(130,165),(95,178),(60,215),(15,255),(-9,262)],(100,300),-1,.3,0),([(354,20),(165,95),(165,152),(205,150),(235,190),(232,265),(195,300),(185,340),(240,350),(270,335),(305,405),(354,405)],(195,332),1,1,0)])}
# 遊戲方向 0～7（左上起順時針）對應原圖
DRAGON_DIR=[5,4,3,2,1,0,7,6];MAGE_DIR=[(3,1),(4,0),(3,0),(2,0),(7,1),(0,0),(7,0),(6,0)]

def scallop(img,w):
    """原圖翅膀在格線被切平：改成有弧度的翼膜邊緣"""
    out=img.copy()
    for side in(0,1):
        x=(XX-OX) if side==0 else (OX+w-1-XX);y=YY-OY
        depth=np.zeros_like(y);edges=[25,120,215,320,420]
        for a,b in zip(edges,edges[1:]):depth+=np.where((y>=a)&(y<b),30*np.sin(np.pi*np.clip((y-a)/(b-a),0,1))**1.0+2,0)
        out*=np.where(y<420,smooth(0,2.5,x-depth),1)[...,None]
    return out
def tail(img,w):
    """尾巴在格線外的那段彎：用格線邊的鱗片沿弧線補回來"""
    out=img.copy()
    for side in(0,1):
        col=OX+3 if side==0 else OX+w-4;a=img[:,col,3]>.5;runs=[];y=OY+395
        while y<OY+640:
            if a[y]:
                s=y
                while y<H and a[y]:y+=1
                if y-s>10:runs.append((s,y))
            y+=1
        if not runs:continue
        if len(runs)==1:
            a0,a1=runs[0];c0,h0=(a0+a1)/2,(a1-a0)/2
            if h0<30:continue
            dx=(OX-XX) if side==0 else (XX-(OX+w-1));reach=26*np.sqrt(np.clip(1-((YY-c0)/h0)**2,0,1));sx=(OX+3+np.abs(dx)) if side==0 else (OX+w-4-np.abs(dx))
            out=over(remap(img,YY,sx)*(smooth(0,2,reach-dx)*(dx>-2))[...,None],out);continue
        (a0,a1),(b0,b1)=runs[0],runs[-1];y1,h1=(a0+a1)/2,(a1-a0)/2;y2,h2=(b0+b1)/2,(b1-b0)/2
        edge=OX if side==0 else OX+w-1;dx=(edge-XX) if side==0 else (XX-edge);cy=(y1+y2)/2;R=(y2-y1)/2
        th=np.arctan2(dx*1.25,-(YY-cy))/np.pi;rho=np.hypot(dx*1.25,YY-cy);h=h1+(h2-h1)*th;s=(rho-R)/np.maximum(h,1)
        arc=th*np.pi*R;ax=np.where(th<.5,arc,np.pi*R-arc);tri=np.abs((ax+9)%18-9)
        sx=(edge+4+tri) if side==0 else (edge-4-tri)
        up=(y1-s*h1*.96,sx);dn=(y2+s*h2*.96,sx);k=smooth(.35,.65,th)[...,None]
        g=lambda p:remap(img,p[0],p[1])
        new=(g(up)*(1-k)+g(dn)*k)*(smooth(1.0,.9,np.abs(s))*(dx>-2))[...,None]
        out=over(new,out);out[b1+4:,(OX-6 if side==0 else OX+w-9):(OX+9 if side==0 else OX+w+6)]=0 # 格線殘留
    return out
def dragon_frames(i):
    coarse(1)
    img,w=load('dragon',i);img=tail(scallop(img,w),w);spec=DR[i];P=lambda p:(p[0]+OX,p[1]+OY)
    body=img.copy();layers=[]
    for pts,pv,sign,amp,front in spec['wings']:
        m=polymask(pts);x,y=P(pv);keep=1-smooth(16,34,np.hypot(XX-x,YY-y))
        if front:keep=np.maximum(keep,smooth(322,334,YY-OY)) # 前翅底下的身體沒有畫，保留原圖避免破洞
        layers.append((img*m[...,None],(x,y),sign,amp,front));body*=(1-m*(1-keep))[...,None]
    body=tidy(body);layers=[(tidy(l),*q) for l,*q in layers]
    fx,fy=P(spec['foot']);face=spec['face']
    def pose(flap=0,lift=20,lean=0,sy=1,sx=1,charge=0,rot=0,dy=0,fade=1,squash=1,sh=.42):
        back=np.zeros((H,W,4),np.float32);fr=[]
        for l,p,sign,amp,front in layers:
            t=warp(l,affine(p,sign*amp*(flap*44-4),1-.16*max(flap,0)*amp,1-.10*max(flap,0)*amp))
            fr.append(t) if front else None
            if not front:back=over(back,t)
        c=over(back,body)
        for t in fr:c=over(c,t)
        if charge and spec['mouth']:
            x,y=P(spec['mouth']);c=glow(c,x+10*face,y,34+62*charge,(70,165,255),.4+.5*charge)
        elif charge: x,y=fx,fy-330;c=over(glow(np.zeros_like(c),x,y,90+80*charge,(70,165,255),.5*charge),c)
        c=warp(c,affine((fx,fy),rot,sx,sy*squash,-lean*face,(0,-lift+dy)))
        c=c*fade
        return over(shadow(fx,fy+6,150-lift*.5,34,sh),c)
    idle=[1,.92,.6,.22,0,.1,.42,.8];bob=[30,34,32,26,20,16,18,24]
    out={'idle':[pose(f,b) for f,b in zip(idle,bob)],
     'attack':[pose(.8,30,-.10,1.03),pose(.25,44,-.17,1.06),pose(-.1,52,-.20,1.08,1,.25),pose(.75,14,.27,.93,1.05,.45),pose(.95,10,.22,.94,1.04,.2),pose(.6,22,.08)],
     'special':[pose(.5,36,-.08,1.03,1,.15),pose(.1,48,-.16,1.06,1,.4),pose(-.1,56,-.20,1.08,1,.75),pose(0,58,-.18,1.08,1,1),pose(.7,26,.20,.95,1.04,1),pose(.95,20,.24,.94,1.05,.9),pose(.6,26,.18,.96,1.03,.55),pose(.25,28,.08)],
     'death':[pose(.3,24,-.14,1.02),pose(.7,12,.05,.97),pose(1.05,0,.12,1,1.03,squash=.86),pose(1.25,0,.16,1,1.07,squash=.68),pose(1.4,0,.18,1,1.12,squash=.52),pose(1.45,0,.18,1,1.14,squash=.46)]}
    for q,f in zip((.2,.4,.55),out['death'][3:]):
        g=f[...,:3].mean(2,keepdims=True);f[...,:3]=(f[...,:3]*(1-q)+g*q)*(1-.3*q)
    return pack_ready(out,(fx,fy),.58,'duel-dragon')

# ───────── 魔導士 ─────────
MG={0:dict(orb=(58,135),hand=(60,335),end=(72,765),foot=(185,800),face=-1),2:dict(orb=(95,140),hand=(132,340),end=(224,782),foot=(200,800),face=1),
 3:dict(orb=(305,140),hand=(302,335),end=(270,768),foot=(190,800),face=1),4:dict(orb=(88,128),hand=(76,335),end=(52,765),foot=(180,775),face=-1),
 6:dict(orb=(195,120),hand=(168,320),end=(93,742),foot=(150,780),face=-1),7:dict(orb=(52,130),hand=(65,315),end=(75,728),foot=(195,775),face=-1)}
def mage_frames(i):
    coarse(1)
    img,w=load('mage',i);s=MG[i];P=lambda p:(p[0]+OX,p[1]+OY);orb,hand,end,foot=P(s['orb']),P(s['hand']),P(s['end']),P(s['foot']);face=s['face']
    # 邊緣被格線切平的袍角：做成破布邊
    for side in(0,1):
        x=(XX-OX) if side==0 else (OX+w-1-XX);t=(YY-OY);jag=np.abs((t/23)%2-1)*13+np.abs((t/9.5)%2-1)*5
        img=img*np.where(t>330,smooth(0,2,x-jag),1)[...,None]
    def seg(a,b,r):
        vx,vy=b[0]-a[0],b[1]-a[1];t=np.clip(((XX-a[0])*vx+(YY-a[1])*vy)/(vx*vx+vy*vy),0,1);return smooth(r+1.2,r-1.2,np.hypot(XX-a[0]-t*vx,YY-a[1]-t*vy))
    ux,uy=hand[0]-orb[0],hand[1]-orb[1];L=math.hypot(ux,uy);at=lambda d:(orb[0]+ux*d/L,orb[1]+uy*d/L)
    behind=i==4
    head=np.maximum(smooth(57,54,np.hypot(XX-orb[0],YY-orb[1])),np.maximum(seg(at(40),at(72),30),seg(at(66),at(150),13)))
    if behind:head=head*(XX<OX+106)
    st=np.maximum(head,np.maximum(seg(at(140),hand,10),seg(hand,end,11 if i in(0,3,7) else 8)));
    if not behind:st=np.maximum(st,smooth(26,23,np.hypot(XX-hand[0],YY-hand[1])))
    if i==3:st=np.where(YY>OY+505,0,st)
    if behind:st=np.where(((YY>OY+175)&(YY<OY+470)),0,st)
    staff=img*st[...,None];rest=img*(1-st)[...,None]
    # 法杖後面的衣服：從左右鄰近像素補回
    solid=rest[...,3]>.9;hole=(st>.02)
    known=solid&~nd.binary_dilation(hole,iterations=2);lab=nd.distance_transform_edt(~known,return_distances=False,return_indices=True)
    fill=rest[lab[0],lab[1]]
    near=lambda sh:np.roll(known,sh,1);L_=np.zeros_like(known);R_=np.zeros_like(known)
    for k in range(3,30,2):L_|=near(k);R_|=near(-k)
    inside=nd.gaussian_filter((hole&L_&R_&(np.hypot(XX-orb[0],YY-orb[1])>62)).astype(np.float32),.8)
    body=over(fill*inside[...,None],rest) if not behind else rest
    # 看不到的杖身：用標準杖身補成一整支，旋轉時才不會斷掉
    if i in(3,4):
        rod=np.zeros((H,W,4),np.float32);a=(at(150) if i==4 else hand);m=seg(a,end,6);nx=(YY-a[1])*(end[0]-a[0])/(end[1]-a[1])+a[0];q=(XX-nx)/6
        sh_=np.clip(.55-.35*np.abs(q+.25),.1,1);col=np.dstack([sh_*.42,sh_*.36,sh_*.5]);rod[...,:3]=col*m[...,None];rod[...,3]=m;staff=over(rod,staff)
    body=tidy(body);staff=tidy(staff,250);coarse(2);staff,body=shrink(staff),shrink(body)
    def pose(ang=0,hx=0,hy=0,lift=26,lean=0,sy=1,sx=1,phase=0,sway=1,orbp=0,rot=0,circle=0,slash=0,spin=0,hem=0,drop=None,squash=1,sh=.42,grey=0,tip=0):
        # 身體：袍襬飄動、握杖的袖子跟著手走
        v=np.clip((YY-(hand[1]-20))/(foot[1]-hand[1]),0,1.1);out_=(XX-foot[0])/170
        dx=(10*sway*v**1.5*np.sin(phase+YY/75.)+hem*v**1.6*(-face)*46+out_*v**1.5*22*max(circle,0));dy_=6*sway*v**2*np.sin(phase*1+XX/50.+1)-abs(hem)*v*v*np.abs(out_)*26
        g=np.exp(-((XX-hand[0])**2+(YY-hand[1])**2)/(2*62.**2)) if not behind else 0
        c_=(YY-dy_-hy*g,XX-dx-hx*g);b=remap(body,c_[0].astype(np.float32),c_[1].astype(np.float32))
        a=staff
        if orbp:a=glow(a,orb[0],orb[1],75+75*orbp,(178,80,255),.45+.5*orbp)
        a=warp(a,affine(hand,ang*face,move=(hx,hy)))
        stay=None
        if drop is not None:
            q=drop;a=warp(staff,affine(hand,face*92*min(1,q*1.15),move=(face*60*q,(foot[1]-hand[1]-14)*q**1.6)));stay=a;c=b
        else:c=over(a,b) if behind or (i==3 and abs(ang)<20) else over(b,a)
        if slash:
            hx_,hy_=hand[0]+hx,hand[1]+hy;r=np.hypot(XX-hx_,(YY-hy_));th=np.degrees(np.arctan2((XX-hx_)*face,-(YY-hy_)))
            band=smooth(125,190,r)*smooth(252,225,r)*smooth(ang-115,ang-20,th)*smooth(ang+4,ang-6,th)*slash
            o=np.zeros(XX.shape+(4,),np.float32);hot=smooth(.5,1,band);o[...,3]=band;o[...,0]=band*(.66+.34*hot);o[...,1]=band*(.25+.7*hot);o[...,2]=band;c=over(c,o)
        c=warp(c,affine(foot,rot,sx,sy*squash,-lean*face,(0,-lift)))
        if stay is not None:c=over(warp(stay,affine(foot,0)),c)
        if grey:
            m=c[...,:3].mean(2,keepdims=True);c[...,:3]=(c[...,:3]*(1-grey)+m*grey)*(1-.2*grey)
        base=shadow(foot[0],foot[1]+4,185,44,sh)
        if circle:base=over(base,ring(foot[0],foot[1]+4,250,min(1,circle),spin))
        return over(base,c)
    T=2*math.pi
    out={'idle':[pose(1.5*math.sin(T*k/12),0,3*math.sin(T*k/12),26+6*math.sin(T*k/12+1),phase=T*k/12,orbp=.12+.1*math.sin(T*k/12)) for k in range(12)],
     'walk':[pose(5+2*math.sin(T*k/8),0,4*math.sin(T*k/8),30+6*math.sin(T*k/8),lean=.11,phase=T*k/8,sway=1.3,hem=.55+.12*math.sin(T*k/8),orbp=.12) for k in range(8)],
     # 照新版巫妖：橫杖、舉過頭、往後蓄力、劈下、收招
     'attack':[pose(0,phase=0),pose(-35,0,-40,34,-.05,phase=1,orbp=.2),pose(-14,8*face,-120,44,-.10,1.03,phase=2,orbp=.4),pose(-48,-6*face,-140,50,-.15,1.04,phase=3,orbp=.7,hem=-.2),pose(-30,0,-135,48,-.10,1.04,phase=3.6,orbp=.9),pose(106,36*face,-10,12,.27,.9,1.04,phase=4.4,orbp=.7,slash=1,hem=.6),pose(114,34*face,24,12,.24,.9,1.04,phase=5.2,orbp=.3,slash=.35,hem=.4)],
     # 照新版巫妖：前傾、舉起寶珠、長袍翻飛、張開雙臂持杖、收招
     'cast':[pose(0,phase=0),pose(16,6*face,18,18,.10,.96,phase=.6,orbp=.2),pose(-6,0,-60,34,-.03,phase=1.2,orbp=.4,circle=.25),pose(-10,0,-100,44,-.07,1.02,phase=1.9,orbp=.6,circle=.5,spin=.15,hem=.1),pose(-14,0,-125,54,-.10,1.03,phase=2.6,orbp=.85,circle=.75,spin=.3,hem=.25),pose(-16,0,-138,60,-.11,1.04,phase=3.3,orbp=1,circle=.95,spin=.45,hem=.35),pose(-12,0,-138,62,-.10,1.04,phase=4,orbp=1,circle=1,spin=.6,hem=.4),pose(50,22*face,-70,52,.04,1.02,phase=4.7,orbp=1,circle=1,spin=.75,hem=.2)]
       +[pose(74+2*math.sin(k),40*face,-52,48+3*math.sin(k*1.5),.09,1.01,phase=5.4+.7*k,sway=1.4,orbp=1-.12*k,circle=1-.2*k,spin=.9+.15*k,hem=.2) for k in range(4)]+[pose(26,10*face,-14,36,.03,phase=.2+T,orbp=.3,circle=.12,spin=1.5)],
     # 照新版巫妖：法杖脫手落地、長袍塌成一堆
     'death':[pose(0,0,0,20,-.08,phase=.5),pose(0,0,0,10,-.02,.98,phase=1,drop=.12)]+[pose(0,0,0,0,.03,sy=1,sx=1+.05*k,phase=1.4+.3*k,sway=1-.1*k,drop=min(1,.3+.2*k),squash=q,grey=min(.5,.08*k)) for k,q in enumerate([.92,.78,.63,.5,.4,.33,.29,.27,.26])]}
    return pack_ready(out,foot,.256,'duel-mage')

def pack_ready(out,origin,scale,name):
    k=scale*D[name];res={}
    for clip,list_ in out.items():
        res[clip]=[]
        for a in list_:
            mask=a[...,3]>.02;xs=np.flatnonzero(mask.any(0));ys=np.flatnonzero(mask.any(1));n=STEP
            x0,x1,y0,y1=xs[0]-2,xs[-1]+3,ys[0]-2,ys[-1]+3
            assert x0>0 and y0>0 and x1<a.shape[1] and y1<a.shape[0],(clip,x0,y0,x1,y1)
            c=a[y0:y1,x0:x1];w,h=math.ceil((x1-x0)*n*k),math.ceil((y1-y0)*n*k);x0,y0=x0*n,y0*n
            ch=[np.asarray(Image.fromarray(c[...,j]).resize((w,h),Image.LANCZOS)) for j in range(4)];al=np.clip(ch[3],0,1)
            rgb=[np.clip(ch[j]/np.maximum(al,1/255),0,1) for j in range(3)]
            im=Image.fromarray((np.dstack(rgb+[al])*255+.5).astype('uint8'),'RGBA')
            res[clip].append((im,(x0-origin[0])*k,(y0-origin[1])*k))
    return res
def pack(items,width=4096):
    order=sorted(range(len(items)),key=lambda n:-items[n].height);x=y=rowh=0;pos={}
    for n in order:
        w,h=items[n].width+3,items[n].height+3
        if x+w>width:x=0;y+=rowh;rowh=0
        pos[n]=(x,y);x+=w;rowh=max(rowh,h)
    H_=y+rowh;sheet=Image.new('RGBA',(width,H_))
    for n,(px,py) in pos.items():sheet.paste(items[n],(px,py))
    return sheet,pos
def r3(v):return round(v,3)
if __name__=='__main__':
    with ProcessPoolExecutor(min(6,os.cpu_count() or 2)) as ex:
        dr=dict(zip(range(8),ex.map(dragon_frames,range(8))));keys=sorted(MG);mg=dict(zip(keys,ex.map(mage_frames,keys)))
    js={}
    for name,src in(('duel-dragon',dr),('duel-mage',mg)):
        items=[];idx={};k=D[name]
        for s,clips in src.items():
            for clip,l in clips.items():
                for n,f in enumerate(l):idx[s,clip,n]=len(items);items.append(f[0])
        sheet,pos=pack(items);sheet.save(f'{ROOT}/assets/native-monsters/{name}.webp',quality=84,method=4,alpha_quality=92)
        print(name,sheet.size,len(items),os.path.getsize(f'{ROOT}/assets/native-monsters/{name}.webp')//1024,'KB')
        js[name]={}
        for s,clips in src.items():
            js[name][s]={clip:[[r3(ox/k),r3(oy/k),r3(im.width/k),r3(im.height/k),r3(pos[idx[s,clip,n]][0]/k),r3(pos[idx[s,clip,n]][1]/k)] for n,(im,ox,oy) in enumerate(l)] for clip,l in clips.items()}
    with open(f'{ROOT}/data/duel-bosses-frames.js','w',encoding='utf8',newline='\n') as f:
        f.write('// 由 tools/duel-bosses/build.py 產生，不要手改。每格：[x偏移,y偏移,寬,高,圖集x,圖集y]（1 倍值），外層是原圖編號（0 正面、1 右前、2 右側、3 右後、4 背面、5 左後、6 左側、7 左前）。\n')
        f.write('window.DUEL_BOSS_ART='+json.dumps({'dragonDensity':D['duel-dragon'],'mageDensity':D['duel-mage'],'dragonDirs':DRAGON_DIR,'mageDirs':MAGE_DIR,'dragon':js['duel-dragon'],'mage':js['duel-mage']},separators=(',',':'))+';\n')
