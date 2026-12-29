"""魔導少女圖集：在「天堂網頁版」資料夾執行 python tools/dark-magician-girl/build.py [預覽輸出資料夾]"""
import json,math,os,sys
import numpy as np,cv2
from PIL import Image
from concurrent.futures import ThreadPoolExecutor
HERE=os.path.dirname(os.path.abspath(__file__));ROOT=os.path.join(HERE,'..','..')
FX=('dark-orb','broom-tornado','heart-burst','magic-circle','star-blast')
DENSITY=2;TALL=170            # 圖集倍率、遊戲內站立高度
UNIT=TALL/619                 # 走路原圖 1 像素＝幾遊戲像素（站立 619 像素高）
K=np.ones((3,3),np.uint8)
load=lambda n:np.asarray(Image.open(f'{HERE}/src/{n}.webp').convert('RGB')).astype(np.float32)/255
def cut(c,face=None,glow=None,drop=None,fade=9):
    """純黑底去背：只留人物（鄰格殘片丟掉）、挖空髮間黑底、裁切邊淡出。回傳 (預乘 RGBA, 左右裁切邊)"""
    m=c.max(2);H,W=m.shape;g=(m>.055).astype(np.uint8);Y,X=np.mgrid[:H,:W]
    if drop:g[drop(X,Y)]=0
    e=cv2.erode(g,K);n,lab,st,_=cv2.connectedComponentsWithStats(e);main=1+int(np.argmax(st[1:,4]))
    xs=np.flatnonzero(g.any(0));x0,x1=int(xs[0]),int(xs[-1])
    for j in range(1,n):
        x,y,w,h,a=st[j]
        if j!=main and a>25 and(x<=x0+2 or x+w>=x1-1):g[cv2.dilate((lab==j).astype(np.uint8),K,iterations=2)>0]=0
    n,lab,st,_=cv2.connectedComponentsWithStats(g);keep=(lab==1+int(np.argmax(st[1:,4]))).astype(np.uint8)
    n,lab,st,ce=cv2.connectedComponentsWithStats(1-keep,connectivity=4)
    for j in range(1,n):
        if st[j,4]>40000:continue
        inface=face and face[0]<ce[j][0]<face[2] and face[1]<ce[j][1]<face[3]
        if inface or st[j,4]<30 or np.median(m[lab==j])>.05:keep[lab==j]=1
    a=np.where(cv2.erode(keep,K)>0,1,np.where(keep>0,np.clip(m/.45,0,1),0)).astype(np.float32)
    if glow:  # 寶石的光暈：黑底混色改成透明度
        gx,gy,r0,r1=glow;d=np.hypot(X-gx,Y-gy);z=(d>r0)&(d<r1)&(c[...,1]<c[...,0]*.62)&(m<.8);a[z]=np.minimum(a,np.clip(m*1.1-.04,0,1))[z]
    out=np.dstack([np.minimum(c,a[...,None]),a])
    f=fade if isinstance(fade,tuple) else(fade,fade)
    if keep[:,x0:x0+3].sum()>30:out*=np.where(Y<430,np.clip((X-x0+1)/f[0],0,1),1)[...,None]
    if keep[:,x1-2:x1+1].sum()>30:out*=np.clip((x1+1-X)/f[1],0,1)[...,None]
    return out.astype(np.float32),(x0,x1)
def warp(i,M,size,k=1):return cv2.warpAffine(i,np.float32(M),size,flags=cv2.INTER_AREA if k<1 else cv2.INTER_CUBIC)
def shift(i,dx,dy):return cv2.warpAffine(i,np.float32([[1,0,dx],[0,1,dy]]),(i.shape[1],i.shape[0]),flags=cv2.INTER_LINEAR)
def over(a,b):return a+b*(1-a[...,3:])   # a 疊在 b 上面（預乘）
def smooth(d,a,b):return np.clip((d-a)/(b-a),0,1)[...,None].astype(np.float32)
def walk(name,hem):
    """八格以軀幹對齊；頭髮、法杖被格線切到的地方，用同方向最完整的一格補上"""
    raw=[load(f'{name}_0{n}') for n in range(1,9)]
    for n,c in enumerate(raw):  # 有兩格人物畫得比較矮，拉回同高
        ys=np.flatnonzero((c.max(2)>.15).sum(1)>3);h=ys[-1]-ys[0]
        if h<612:k=619/h;raw[n]=np.clip(cv2.warpAffine(c,np.float32([[k,0,256*(1-k)],[0,k,629-ys[-1]*k]]),(512,640),flags=cv2.INTER_CUBIC),0,1)
    cuts=[cut(c) for c in raw];edge=[sum((q[0][:,x:x+3,3]>.05).sum() for x in(q[1][0]+3,q[1][1]-6)) for q in cuts];r=3 if name=='down' else int(np.argmin(edge));ref,(rx0,rx1)=cuts[r]
    gray=lambda i:cv2.cvtColor(i[...,:3],cv2.COLOR_RGB2GRAY);T=(slice(40,350),slice(175,330));out=[];Y,X=np.mgrid[:640,:512]
    for i,(x0,x1) in cuts:
        q=cv2.matchTemplate(gray(i)[20:370,125:380],gray(ref)[T],cv2.TM_CCOEFF_NORMED);_,_,_,(px,py)=cv2.minMaxLoc(q);dx,dy=175-(px+125),40-(py+20)
        i=shift(i,dx,0);up=1-smooth(Y,hem,hem+12)
        if name=='up-left':up=np.maximum(up,smooth(X,362,374)*(1-smooth(Y,495,505)))  # 法杖垂在腳邊
        near=cv2.dilate((ref[...,3]>.1).astype(np.uint8),K,iterations=6)[...,None].astype(np.float32);i=i*(1-up*(1-cv2.GaussianBlur(near,(5,5),0)[...,None]))
        side=np.maximum(1-smooth(X,x0+dx+14,x0+dx+34),smooth(X,x1+dx-34,x1+dx-14))*up  # 靠近裁切邊的部分換成完整那一格
        out.append(i*(1-side)+shift(ref,0,-dy)*side)
    print(name,'ref',r+1,edge);return out,r
def ring(src,dst,frm,to,rot,k,r=47):
    """把 cast_04 完整的杖頭轉好角度貼到被切掉的杖頭"""
    c,s=math.cos(rot)*k,math.sin(rot)*k;M=[[c,-s,to[0]-c*frm[0]+s*frm[1]],[s,c,to[1]-s*frm[0]-c*frm[1]]]
    Y,X=np.mgrid[:src.shape[0],:src.shape[1]];p=src*(1-smooth(np.hypot(X-frm[0],Y-frm[1]),r-4,r));return over(warp(p,M,(dst.shape[1],dst.shape[0])),dst)
def casts():
    raw={n:load(f'cast_0{n}') for n in range(1,9)}
    # 第 5 格的杖頭右半落在第 6 格左邊：接回來
    c=np.zeros((800,760,3),np.float32);c[:,:640]=raw[5];strip=raw[6][235:385,111:160];best=None
    for k in np.arange(1,1.3,.01):
        s=cv2.resize(strip,None,fx=k,fy=k,interpolation=cv2.INTER_CUBIC);col=s[:,:2].mean(1)
        for y in range(190,250):
            if y+len(col)<470:
                e=np.abs(raw[5][y:y+len(col),530:532].mean(1)-col).mean()
                if best is None or e<best[0]:best=(e,k,y,s)
    e,k,y,s=best;print('杖頭接合',round(float(e),4),round(k,2),y);c[:,533:]=0;c[y:y+s.shape[0],533:533+s.shape[1]]=np.clip(s,0,1);raw[5]=c
    o={}
    for n,c in raw.items():
        face={3:(250,250,335,320),5:(265,195,355,265)}.get(n,(0,0,0,0));glow={3:(400,92,34,75),5:(526,297,38,110)}.get(n)
        o[n]=cut(c,face,glow,(lambda X,Y:(X>456)&(Y>280)) if n==3 else (lambda X,Y:X<158) if n==6 else None,(45,9) if n==4 else 9)[0]
    o[6]=np.pad(o[6],((0,0),(0,120),(0,0)));o[6][:,520:]=0;o[6]=ring(o[4],o[6],(499,514),(533,511),math.radians(8),.87)
    return o
def breathe(i,cx,n,count=8):
    """待機：呼吸起伏、髮尾輕晃，腳不動"""
    H,W=i.shape[:2];Y,X=np.mgrid[:H,:W].astype(np.float32);t=2*math.pi*n/count;foot=H*.985;u=np.clip((foot-Y)/foot,0,1)
    far=np.clip((np.abs(X-cx)-45)/90,0,1)*np.clip((H*.72-Y)/(H*.2),0,1)
    return cv2.remap(i,(X+far*4.5*np.sin(t-(np.abs(X-cx)/70))).astype(np.float32),(Y+np.minimum(u*1.6,1)*2.6*(1-math.cos(t))+far*2*np.cos(t-1)).astype(np.float32),cv2.INTER_LINEAR)
def fall(i,n,count=8):
    """倒下：身體後仰下沉，化成粉紫光點消散"""
    t=n/(count-1);H,W=i.shape[:2];cx,foot=300,757;a=math.radians(-16*t);c,s=math.cos(a),math.sin(a);sq=1-.16*t
    M=[[c,-s*sq,cx-c*cx+s*sq*foot],[s,c*sq,foot-s*cx-c*sq*foot]];q=warp(i,M,(W,H));rng=np.random.default_rng(7);noise=cv2.GaussianBlur(rng.random((H,W)).astype(np.float32),(0,0),7);noise=(noise-noise.min())/(noise.max()-noise.min())
    keep=1-smooth(noise*.55+np.linspace(.45,0,H,dtype=np.float32)[:,None]*-1+.45,1.0-t*.95-.1,1.0-t*.95+.06) if t else np.ones((H,W,1),np.float32);q=q*keep
    spark=np.zeros((H,W),np.float32);rng=np.random.default_rng(3)
    for x,y,r,d in zip(rng.normal(cx,75,90),rng.uniform(150,745,90),rng.uniform(1.5,5,90),rng.random(90)):
        b=np.clip(1-abs(t-.35-.55*d)/.3,0,1);v=y-120*max(0,t-.2)*(.5+d)
        if b>0:cv2.circle(spark,(int(x),int(v)),max(1,int(r)),float(b),-1,cv2.LINE_AA)
    g=np.clip(spark+cv2.GaussianBlur(spark,(0,0),7)*1.6,0,1);return over(np.dstack([g,g*.62,g*.95,g]),q)
def frame(i,k,ax,ay):
    """裁到最小、縮到圖集大小。k＝原圖 1 像素對應的遊戲像素；(ax,ay)＝腳底中心"""
    ys=np.flatnonzero((i[...,3]>.02).any(1));xs=np.flatnonzero((i[...,3]>.02).any(0));x0,x1,y0,y1=max(0,xs[0]-2),xs[-1]+3,max(0,ys[0]-2),ys[-1]+3
    c=i[y0:y1,x0:x1];w,h=math.ceil(c.shape[1]*k*DENSITY),math.ceil(c.shape[0]*k*DENSITY);q=np.clip(cv2.resize(c,(w,h),interpolation=cv2.INTER_AREA),0,1);a=q[...,3:]
    rgb=np.where(a>0,q[...,:3]/np.maximum(a,1/255),0);im=Image.fromarray((np.dstack([np.clip(rgb,0,1),a])*255+.5).astype('uint8'),'RGBA');return im,(x0-ax)*k,(y0-ay)*k
def main():
    names={'up':385,'up-left':385,'left':385,'down':385,'down-left':385,'down-right':400}
    with ThreadPoolExecutor(4) as ex:w=dict(zip(names,ex.map(lambda q:walk(*q),names.items())))
    c=casts();G=623;C=UNIT*619/719;clips={}
    hip={'up':245,'up-left':235,'left':225,'down':255,'down-left':232,'down-right':262}  # 骨盆中心，實際值由裙腰對齊後量
    for d,(l,r) in w.items():
        body=l[r][300:350,:,3]*1;x=np.arange(512);skin=l[r][385:420,:,3].sum(0);hip[d]=float((skin*x).sum()/skin.sum()) if d!='up-left' else float((skin[:350]*x[:350]).sum()/skin[:350].sum())
        clips['walk/'+d]=[frame(i,UNIT,hip[d],G) for i in l]
    print({k:round(v) for k,v in hip.items()})
    stand=c[1];SX=322  # cast_01 骨盆中心
    for n in(3,7):clips['walk/down-right'][n]=frame(stand,C,SX,751)  # 右前走路的原圖八格都是同一步，插入併腿那一格才有步伐
    clips['idle/front']=[frame(breathe(stand,SX,n),C,SX,751) for n in range(8)]
    for d,n in(('up',3),('left',7),('down-left',3)):clips['idle/'+d]=[frame(breathe(w[d][0][n],hip[d],m),UNIT,hip[d],G) for m in range(8)]
    size={2:1.0,3:1.16,5:.98};anchor={1:SX,2:290,3:285,4:265,5:305,6:308,7:SX,8:SX}
    clips['cast']=[frame(c[n],C*size.get(n,1),anchor[n],751) for n in range(1,9)]
    clips['death']=[frame(fall(np.pad(c[6],((0,0),(0,0),(0,0))),n),C,300,751) for n in range(8)]
    items=[(k,n,f) for k,l in clips.items() for n,f in enumerate(l)];order=sorted(range(len(items)),key=lambda n:-items[n][2][0].height);x=y=row=0;pos={}
    for n in order:
        im=items[n][2][0];W,H=im.width+3+(im.width+3)%2,im.height+3+(im.height+3)%2
        if x+W>4096:x=0;y+=row;row=0
        pos[n]=(x,y);x+=W;row=max(row,H)
    sheet=Image.new('RGBA',(4096,y+row));js={}
    for n,(k,_,(im,ox,oy)) in enumerate(items):
        sheet.paste(im,pos[n]);js.setdefault(k,[]).append([round(v,2) for v in(ox,oy,im.width/DENSITY,im.height/DENSITY,pos[n][0]/DENSITY,pos[n][1]/DENSITY)])
    p=f'{ROOT}/assets/native-monsters/magician-girl.webp';sheet.save(p,quality=88,method=5,alpha_quality=95);print(sheet.size,os.path.getsize(p)//1024,'KB')
    with open(f'{ROOT}/data/magician-girl-frames.js','w',encoding='utf8',newline='\n') as f:
        f.write('// 由 tools/dark-magician-girl/build.py 產生，不要手改。每格：[x偏移,y偏移,寬,高,圖集x,圖集y]（1 倍值）。\nwindow.MAGICIAN_GIRL_ART='+json.dumps({'density':DENSITY,'clips':js},separators=(',',':'))+';\n')
    # 特效：每招 8 格，黑底改透明，排成 4×2，每格 400
    for n in FX:
        s=np.zeros((800,1600,4),np.float32);Y,X=np.mgrid[:640,:640]
        for i in range(8):
            q=load(f'{n}_0{i+1}');m=q.max(2);a=np.clip((m-.035)/.93,0,1);xs=np.flatnonzero((m>.1).sum(0)>0);l,r=xs[0],xs[-1]
            a*=np.clip(np.minimum(X-l,r-X)/45,0,1)*np.clip(np.minimum(Y,639-Y)/30,0,1);k=np.dstack([np.minimum(q/np.maximum(m,.02)[...,None],1)*a[...,None],a]).astype(np.float32)
            s[i//4*400:i//4*400+400,i%4*400:i%4*400+400]=cv2.resize(k,(400,400),interpolation=cv2.INTER_AREA)
        a=s[...,3:];o=np.dstack([np.where(a>0,s[...,:3]/np.maximum(a,1/255),0),a]);p=f'{ROOT}/assets/skill-effects/duel-girl-{dict(zip(FX,('orb','tornado','heart','circle','blast')))[n]}.webp';Image.fromarray((np.clip(o,0,1)*255+.5).astype('uint8'),'RGBA').save(p,quality=84,method=5);print(n,os.path.getsize(p)//1024,'KB')
    if len(sys.argv)>1:
        keys=list(clips);S=Image.new('RGBA',(8*230,len(keys)*225),(95,150,85,255))
        for r,k in enumerate(keys):
            for n,(im,ox,oy) in enumerate(clips[k]):im=im.resize((im.width//DENSITY,im.height//DENSITY));S.alpha_composite(im,(max(0,int(n*230+110+ox)),max(0,int(r*225+205+oy))))
        S.convert('RGB').save(sys.argv[1]+'/build.png')
if __name__=='__main__':main()
