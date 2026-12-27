"""蒼光吐息與暗晶魔爆的素材（使用者 2026-12-27 提供的四張技能圖）。
用法：python tools/duel-bosses/skills.py [預覽圖.png]（需要 pillow、numpy、opencv-python-headless）
輸出 assets/native-monsters/duel-dragon-breath-v2.webp（白龍吐息姿勢）、assets/skill-effects/duel-breath.webp、duel-burst.webp
與 data/duel-skill-art.js"""
import sys,os,json,math
import numpy as np,cv2
from PIL import Image
sys.dont_write_bytecode=True
from wing import wing,straight
HERE=os.path.dirname(os.path.abspath(__file__));ROOT=os.path.dirname(os.path.dirname(HERE))
load=lambda n:np.asarray(Image.open(f'{HERE}/{n}.webp').convert('RGB')).astype(np.float32)/255
KEY,STEPS=load('breath-key'),load('breath-steps');H,W=KEY.shape[:2];YY,XX=np.mgrid[0:H,0:W].astype(np.float32)
sm=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def light(c,floor=.03):
    """黑底發光圖 → 直通透明度（顏色還原成未乘透明度）"""
    m=c.max(2);a=np.clip((m-floor)/(1-floor),0,1);return np.dstack([np.clip(c/np.maximum(m,1/255)[...,None],0,1),a])
def poly(pts,blur=2.5):
    m=np.zeros((H,W),np.uint8);cv2.fillPoly(m,[np.array(pts,np.int32)],255);return cv2.GaussianBlur(m,(0,0),blur).astype(np.float32)/255
# ───── 白龍姿勢：六格圖對位到大圖，左邊被格線切掉的翅膀與尾巴用大圖補 ─────
AT={0:(0,0),1:(470,0),5:(939,882)}
FIT={0:[[2.176,-.008,112.745],[-.016,1.923,-60.756]],1:[[2.214,-.007,99.903],[-.018,1.912,-48.235]],5:[[2.453,.008,110.083],[-.004,2.121,-61.304]]}
def step(i):
    x,y=AT[i];p=STEPS[y+2:y+876,x+2:x+466];A=np.array(FIT[i]);big=cv2.warpAffine(p,A,(W,H),flags=cv2.INTER_CUBIC)
    inside=cv2.warpAffine(np.ones(p.shape[:2],np.float32),A,(W,H));left=A[0,2]
    if i==5:return np.clip(big,0,1)*(sm(left+4,left+110,XX)*inside)[...,None]
    k=(sm(left+14,left+60,XX)*(inside>.99))[...,None];base=KEY*(XX<left+90)[...,None];return np.clip(big*k+base*(1-k),0,1)
WING=[(-5,40),(140,62),(345,180),(332,105),(400,190),(480,262),(490,236),(552,352),(440,330),(385,520),(480,640),(480,720),(405,745),(310,690),(296,730),(280,670),(180,690),(92,815),(100,640),(84,520),(-5,520)]
FAR=[(880,470),(985,430),(1000,462),(1130,478),(1282,566),(1190,572),(1110,612),(1035,700),(960,730),(885,780),(820,905),(792,815),(720,842),(676,800),(690,730)]
BODY=[(556,645),(610,575),(735,560),(745,610),(695,680),(692,770),(718,820),(708,880),(760,935),(790,915),(832,905),(850,960),(822,1042),(760,1012),(690,962),(645,940),(630,980),(670,1060),(662,1125),(610,1152),(545,1125),(574,1190),(562,1268),(488,1252),(480,1080),(520,1065),(500,1052),(400,1088),(337,1092),(332,1160),(312,1237),(203,1207),(248,1090),(290,1050),(200,1062),(137,1150),(132,1230),(182,1310),(260,1342),(370,1318),(480,1298),(552,1338),(602,1478),(520,1402),(400,1372),(290,1402),(160,1372),(80,1292),(43,1200),(58,1100),(130,1000),(220,948),(330,898),(352,870),(380,828),(345,872),(270,862),(225,905),(213,840),(238,780),(300,733),(400,748),(440,690),(520,678)]
def cut(c,far):
    m=c.max(2);gray=((c[...,0]>c[...,2]*.5)&(m>.10)).astype(np.uint8)
    gray[:,900:]=0 if not far else gray[:,900:]
    if far:gray[(YY>640)&(XX>860)]=0
    gray=cv2.morphologyEx(cv2.medianBlur(gray,5),cv2.MORPH_CLOSE,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(13,13)))
    n,lab,st,_=cv2.connectedComponentsWithStats(gray);keep=np.isin(lab,[k for k in range(1,n) if st[k,4]>2500]).astype(np.uint8)
    cs,_=cv2.findContours(keep,cv2.RETR_CCOMP,cv2.CHAIN_APPROX_NONE);h=_[0]
    for q,(ct,i) in enumerate(zip(cs,h)):
        if i[3]>=0 and cv2.contourArea(ct)<1500:cv2.drawContours(keep,cs,q,1,-1)
    solid=cv2.GaussianBlur(keep.astype(np.float32),(0,0),1.2)
    zone=np.maximum.reduce([solid,poly(WING)*sm(.05,.16,m),poly(BODY)*sm(.04,.13,m)])
    if far:zone=np.maximum(zone,poly(FAR)*sm(.05,.16,m))
    o=light(c);a=np.maximum(o[...,3],zone);rgb=np.where(a[...,None]>0,c/np.maximum(a,1/255)[...,None],0);o=np.dstack([np.clip(rgb,0,1),a])
    # 被圖邊切斷的翅膀整片拿掉，flap() 會墊上完整的翅膀
    gone=poly(CUT_NEAR,1.2)
    if far:gone=np.maximum(gone,poly(CUT_FAR,1.2))
    if far:gone=np.maximum(gone,CONE)
    o[...,3]*=(1-gone)*np.where(YY<1000,sm(0,60,XX),1);return o
CUT_NEAR=[(-20,-20),(562,-20),(551,354),(500,346),(470,362),(440,420),(425,480),(402,530),(402,560),(430,600),(468,640),(468,662),(440,686),(420,720),(390,740),(330,742),(311,728),(290,742),(276,770),(240,782),(215,800),(110,832),(-20,832)]
CUT_FAR=[(892,562),(927,552),(928,470),(940,440),(985,420),(1420,420),(1420,900),(850,900),(800,880),(760,840),(722,770),(700,720),(700,660),(760,640),(800,672),(836,682),(862,620)]
NEAR=(dict(wrist=(428,283),elbow=(352,555),finger=(94,811),shoulder=(440,690)),np.array([.74,.79,1.02],np.float32))
FAR_W=(dict(wrist=(935,480),tip=(1300,560),finger=(830,905),shoulder=(690,745)),np.array([.52,.60,.95],np.float32))
MX,MY=800,570;AX=math.atan2(1080-MY,1290-MX)       # 嘴巴與光束方向
def beam_pose():
    """吐息姿勢：把光束與爆炸拿掉（光束由遊戲瞄準玩家另外畫）"""
    c=KEY.copy();dx,dy=XX-MX,YY-MY;u=dx*math.cos(AX)+dy*math.sin(AX);v=-dx*math.sin(AX)+dy*math.cos(AX)
    cone=((u>22)&(np.abs(v)<40+u*.17)).astype(np.uint8);small=cv2.resize((c*255).astype(np.uint8),(W//4,H//4),interpolation=cv2.INTER_AREA);ms=cv2.resize(cone,(W//4,H//4),interpolation=cv2.INTER_NEAREST)
    fill=cv2.resize(cv2.inpaint(small,ms,9,cv2.INPAINT_TELEA),(W,H),interpolation=cv2.INTER_CUBIC).astype(np.float32)/255
    k=cv2.GaussianBlur(cone.astype(np.float32),(0,0),4)[...,None]
    c=c*(1-k)+fill*.12*k;global CONE;CONE=k[...,0]*sm(10,45,u)
    # 右下的爆炸不屬於龍
    body=poly([(-10,-10),(1300,-10),(1300,560),(1190,585),(1110,625),(1040,705),(960,745),(900,800),(870,880),(870,1060),(720,1200),(640,1500),(-10,1500)],10);c*=body[...,None];return c
def poses():
    A,B,C=cut(step(0),False),cut(step(1),False),cut(beam_pose(),True);return A,B,C
# ───── 姿勢圖集：以腳下地面為原點 ─────
K,PD=.262,1.3;GX,GY=560,1268                       # 遊戲 1 倍大小、圖集解析度、地面位置（大圖座標）
def resize(im,k):
    p=im.copy();p[...,:3]*=p[...,3:];n=(round(im.shape[1]*k),round(im.shape[0]*k));q=cv2.resize(p,n,interpolation=cv2.INTER_AREA if k<1 else cv2.INTER_CUBIC);a=np.clip(q[...,3:],0,1)
    return np.dstack([np.clip(q[...,:3]/np.maximum(a,1/255),0,1),a])
def over(a,b):
    al=b[...,3:]+a[...,3:]*(1-b[...,3:]);return np.dstack([(b[...,:3]*b[...,3:]+a[...,:3]*a[...,3:]*(1-b[...,3:]))/np.maximum(al,1/255),al])
def flap(im,deg,lean,far):
    """左翅繞肩膀轉一點、上半身往前後傾，讓每格不完全一樣"""
    PADX,PADY=340,240;im=cv2.copyMakeBorder(im,PADY,PADY,PADX,PADX,cv2.BORDER_CONSTANT);size=(im.shape[1],im.shape[0])
    for pts,tone in ([FAR_W] if far else [])+[NEAR]:back=straight(wing(size,pts,tone,(PADX,PADY)));under=back if pts is (FAR_W if far else NEAR)[0] else over(under,back)
    im=over(under,im);yy,xx=np.mgrid[0:im.shape[0],0:im.shape[1]].astype(np.float32);px,py=400+PADX,600+PADY
    w=sm(20,-260,xx-px)*sm(260,40,yy-py);t=np.radians(deg)*w;c,s=np.cos(t),np.sin(t);X=px+(xx-px)*c+(yy-py)*s;Y=py-(xx-px)*s+(yy-py)*c
    X=X-lean*np.clip((1150+PADY-Y)/900,0,1.2)**1.3
    p=im.copy();p[...,:3]*=p[...,3:];q=cv2.remap(p,X.astype(np.float32),Y.astype(np.float32),cv2.INTER_LINEAR);a=q[...,3:];return np.dstack([np.clip(q[...,:3]/np.maximum(a,1/255),0,1),a]),(PADX,PADY)
def pose_frames():
    A,B,C=poses();plan=[(A,6,-24),(A,2,-34),(A,-3,-40),(B,-7,-30),(C,-2,16),(C,4,26),(C,1,20),(C,5,24),(B,3,0)];out=[]
    for im,deg,lean in plan:
        f,(px,py)=flap(im,deg,lean,im is C);yy,xx=np.mgrid[0:f.shape[0],0:f.shape[1]].astype(np.float32)
        sh=np.zeros_like(f);sh[...,3]=.5*(1-sm(.25,1,((xx-GX-px)/430)**2+((yy-GY-py+20)/105)**2));f=over(sh,f);f=resize(f,K*PD)
        a=f[...,3]>.02;ys,xs=np.flatnonzero(a.any(1)),np.flatnonzero(a.any(0));x0,x1,y0,y1=xs[0],xs[-1]+1,ys[0],ys[-1]+1
        out.append((f[y0:y1,x0:x1],x0/PD-(GX+px)*K,y0/PD-(GY+py)*K))
    return out
def pack(items,width):
    x=y=row=0;pos=[]
    for im in items:
        h,w=im.shape[:2]
        if x+w>width:x=0;y+=row+3;row=0
        pos.append((x,y));x+=w+3;row=max(row,h)
    sheet=np.zeros((y+row,width,4),np.float32)
    for im,(x,y) in zip(items,pos):sheet[y:y+im.shape[0],x:x+im.shape[1]]=im
    return sheet,pos
def save(im,path,q=86):
    Image.fromarray((np.clip(im,0,1)*255+.5).astype('uint8'),'RGBA').save(path,quality=q,method=5,alpha_quality=92);print(os.path.relpath(path,ROOT),im.shape[1],'x',im.shape[0],os.path.getsize(path)//1024,'KB')
# ───── 吐息：拉直的光束、放射爆炸、碎冰、消散的龍影 ─────
def breath_parts():
    n,h=600,300;u,v=np.meshgrid(np.arange(n,dtype=np.float32),np.arange(h,dtype=np.float32)-h/2)
    X=MX+20+u*math.cos(AX)-v*math.sin(AX);Y=MY+20+u*math.sin(AX)+v*math.cos(AX);b=light(cv2.remap(KEY,X,Y,cv2.INTER_LINEAR));t=u/n
    half=30+92*t;b[...,3]*=sm(half,half*.45,np.abs(v))*sm(0,.05,t)*sm(1,.86,t)
    beam=resize(b,.6)
    # 爆炸：大圖只有左下半邊完整，取乾淨的扇形轉四份接成一圈
    cx,cy,R=1290,1085,400;yy,xx=np.mgrid[-R:R,-R:R].astype(np.float32);ang=np.degrees(np.arctan2(yy,xx))%360;r=np.hypot(xx,yy);acc=np.zeros((2*R,2*R,3),np.float32);tot=np.zeros((2*R,2*R),np.float32)
    for q in range(4):
        d=(ang-90*q-15+180)%360-180;w=sm(62,38,np.abs(d));a=np.radians((d if q%2==0 else -d)+132);s=cv2.remap(KEY,(cx+r*np.cos(a)).astype(np.float32),(cy+r*np.sin(a)).astype(np.float32),cv2.INTER_LINEAR);acc+=s*w[...,None];tot+=w
    boom=light(acc/np.maximum(tot,1e-3)[...,None]);boom[...,3]*=sm(R-2,R*.62,r);boom=resize(boom,.5)
    # 碎冰：第五格右半邊，旋轉 180 度接成整圈
    p=STEPS[884:1756,770:936];right=p[:,::-1][::-1];sh=np.concatenate([p,right],1);yy,xx=np.mgrid[0:sh.shape[0],0:sh.shape[1]].astype(np.float32);k=np.clip((xx-166)/26+.5,0,1)[...,None]
    seam=np.concatenate([p,p[:,::-1]],1);m=sm(16,0,np.abs(xx-166))[...,None];sh=sh*(1-m)+np.maximum(seam,sh)*m;ice=light(sh);ice[...,3]*=sm(1.0,.66,np.hypot((xx-166)/166,(yy-436)/436));ice=resize(ice,.9)
    ghost=light(step(5),.02);ghost=resize(ghost,K);return beam,boom,ice,ghost
# ───── 魔爆：六格圖＋大圖，全部對齊法陣中心 ─────
BD=1.4;BK=.66                                      # 圖集解析度、六格圖→遊戲大小
def shade(o,gain=1,blur=14):
    """加深底色（暗影），在亮的地面上也看得清楚"""
    a=np.clip(o[...,3]*gain,0,1);d=np.clip(cv2.GaussianBlur(a,(0,0),blur)*.62,0,.6)*(1-a);al=a+d
    return np.dstack([(o[...,:3]*a[...,None]+np.array([.07,.0,.14],np.float32)*d[...,None])/np.maximum(al,1/255)[...,None],al]).astype(np.float32)
def burst_parts():
    S=load('burst-steps');out=[]
    for i in range(6):
        x0=[2,476,948][i%3];y0=0 if i<3 else 897;w=[458,457,458][i%3];h=872 if i<3 else 860;p=S[y0:y0+h,x0:x0+w];cx=[236,707,1180][i%3]-x0;cy=608 if i<3 else 1489-897
        yy,xx=np.mgrid[0:h,0:w].astype(np.float32);o=shade(light(p,.03),[2,1,1,1,1,1.7][i]);side=24+70*sm(95,190,np.abs(yy-cy));o[...,3]*=sm(0,side,xx)*sm(w-1,w-1-side,xx)*sm(0,90 if i in(2,3) else 24,yy)*sm(h-1,h-25,yy);out.append((resize(o,BK*BD),cx,cy,BK))
    k=load('burst-key');yy,xx=np.mgrid[0:k.shape[0],0:k.shape[1]].astype(np.float32);o=shade(light(k,.03),1,30);o[...,3]*=sm(0,40,xx)*sm(1407,1367,xx)*sm(0,150,yy);o=cv2.resize(o[:1690],(1408,1420),interpolation=cv2.INTER_AREA);z=BK*220/665
    out.insert(2,(resize(o,z*BD),710,912,z));return [(im,-cx*q,-cy*q) for im,cx,cy,q in out]
if __name__=='__main__':
    pf=pose_frames();sheet,pos=pack([p[0] for p in pf],2048);save(sheet,f'{ROOT}/assets/native-monsters/duel-dragon-breath-v2.webp')
    r=lambda v:round(float(v),2);js={'density':PD,'pose':[[r(ox),r(oy),r(im.shape[1]/PD),r(im.shape[0]/PD),r(x/PD),r(y/PD)] for (im,ox,oy),(x,y) in zip(pf,pos)]}
    names=['beam','boom','ice','ghost'];parts=breath_parts();s2,p2=pack(parts,1024);save(s2,f'{ROOT}/assets/skill-effects/duel-breath.webp');js['breath']={n:[x,y,im.shape[1],im.shape[0]] for n,im,(x,y) in zip(names,parts,p2)};js['ghostAt']=[r(-GX*K),r(-GY*K)]
    js['mouth']=[r((MX+30-GX)*K),r((MY+10-GY)*K)]
    bp=burst_parts();s3,p3=pack([b[0] for b in bp],2048);save(s3,f'{ROOT}/assets/skill-effects/duel-burst.webp');js['burst']=[[x,y,im.shape[1],im.shape[0],r(ox),r(oy)] for (im,ox,oy),(x,y) in zip(bp,p3)];js['burstDensity']=BD
    with open(f'{ROOT}/data/duel-skill-art.js','w',encoding='utf8',newline='\n') as f:f.write('// 由 tools/duel-bosses/skills.py 產生，不要手改。pose：[x偏移,y偏移,寬,高,圖集x,圖集y]（1 倍值）；breath／burst：圖集內的像素位置。\nwindow.DUEL_SKILL_ART='+json.dumps(js,separators=(',',':'))+';\n')
    if len(sys.argv)>1:
        bg=lambda s:s[...,:3]*s[...,3:]+np.array([.45,.38,.28])*(1-s[...,3:])
        for n,s in(('pose',sheet),('breath',s2),('burst',s3)):Image.fromarray((bg(s)*255).astype('uint8')).save(sys.argv[1].replace('.png',f'-{n}.png'))
