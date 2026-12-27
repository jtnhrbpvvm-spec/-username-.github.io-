"""千星魔陣、魔法封印、魔杖重擊、裂空龍爪、雷翼風暴的姿勢與特效（使用者 2026-12-27 提供的 11 張圖）。
用法：先跑 skills.py，再跑 python tools/duel-bosses/skills2.py [預覽.png]（會在 data/duel-skill-art.js 補上 more）"""
import sys,os,json,math
sys.dont_write_bytecode=True
import numpy as np,cv2
from PIL import Image
from concurrent.futures import ThreadPoolExecutor
import cutout
from wing import wing,straight,BONE
from skills import light,shade,resize,over,pack,save,sm,ROOT,HERE
PAD=360;PD=1.5;DD=1.3
K={'stars':.142,'seal':.146,'slam':.118,'claw':.25,'storm':.225}
G={'stars':(660,1700),'seal':(610,1440),'slam':(780,1375),'claw':(620,1338),'storm':(610,1385)}
f32=lambda a:a.astype(np.float32)
def warp(im,fn):
    """im：已加邊的直通透明圖；fn(x,y) 回傳來源座標"""
    y,x=f32(np.mgrid[0:im.shape[0],0:im.shape[1]]);X,Y=fn(x-PAD,y-PAD);p=im.copy();p[...,:3]*=p[...,3:];q=cv2.remap(p,f32(X+PAD),f32(Y+PAD),cv2.INTER_LINEAR);a=q[...,3:]
    return np.dstack([np.clip(q[...,:3]/np.maximum(a,1/255),0,1),a])
def turn(x,y,px,py,deg,w):
    t=np.radians(deg)*w;c,s=np.cos(t),np.sin(t);return px+(x-px)*c+(y-py)*s,py-(x-px)*s+(y-py)*c
def sway(gy,top,phase,amp,lean):
    """袍襬飄動（越靠下越明顯，腳附近不動）＋上半身前後傾"""
    def fn(x,y):
        v=np.clip((y-top)/(gy-top),0,1);w=np.maximum(np.sin(v*np.pi),0)**1.2*np.clip(np.abs(x-660)/260,0,1.2);h=np.clip((gy-y)/(gy-250),0,1.2)
        return x-amp*w*np.sin(phase+y/110)-lean*h**1.4,y-amp*.5*w*np.sin(phase*1.0+x/130)
    return fn
STORM=[(dict(wrist=(1170,375),elbow=(1070,665),finger=(1205,1052),shoulder=(905,705)),.95),(dict(wrist=(450,150),elbow=(398,505),finger=(57,878),shoulder=(545,645)),1)]
def edge(o,name):
    """翅膀在圖邊被切平：風暴在後面墊上完整翅膀、原圖靠邊漸淡接上；龍爪只缺翼尖，往翼尖等比縮小補完。傳回已加邊的圖"""
    y,x=f32(np.mgrid[0:o.shape[0],0:o.shape[1]])
    if name=='storm':o[...,3]*=np.where(y<900,sm(0,150,x)*sm(1407,1290,x),1)*np.where(x<520,sm(0,70,y),1)
    o=cv2.copyMakeBorder(o,PAD,PAD,PAD,PAD,cv2.BORDER_CONSTANT);size=(o.shape[1],o.shape[0]);tint=lambda g:np.array([.86,.95,1.1],np.float32)*g
    if name=='storm':
        a,b=[straight(wing(size,p,tint(g),(PAD,PAD))) for p,g in STORM]
        y,x=f32(np.mgrid[0:o.shape[0],0:o.shape[1]])-PAD;zone=np.maximum(sm(1150,1190,x)*(y<1130),sm(450,400,x)*sm(560,500,y));o[...,3]*=1-zone*(1-np.clip(cv2.dilate(np.maximum(a[...,3],b[...,3]),np.ones((5,5))),0,1)) # 原圖超出完整翅膀輪廓的殘邊
        o=over(over(a,b),o)
    if name=='claw':
        y,x=f32(np.mgrid[0:o.shape[0],0:o.shape[1]]);ex,tx,ty=PAD+1402,PAD+1500,PAD+362;k=np.where(x>ex,(tx-ex)/np.maximum(tx-x,.6),1)
        n=cv2.remap(o,f32(tx+(x-tx)*k),f32(ty+(y-ty)*k),cv2.INTER_LINEAR);o=np.where(((x>ex)&(x<tx)&(y<PAD+520))[...,None],n,o)
        o=over(straight(wing(size,{b:BONE[b] for b in('wrist','elbow','finger','shoulder')},np.array([.9,.91,.94],np.float32),(PAD,PAD))),o)
    return o
# 揮爪六格：預備、蓄力、揮出（原本的裂空龍爪大圖）、命中、收勢、回復。(檔名, 縮放, 腳底地面點)；縮放讓頭與身體和大圖一樣大
SWIPE=[('claw-step1',1.06,(715,1472)),('claw-step2',.95,(730,1555)),None,('claw-step3',.95,(670,1552)),('claw-step4',1,(705,1497)),('claw-step5',.93,(790,1578))]
def swipe(name):
    c,a=cutout.black(name);im=f32(np.dstack([c,a]))
    if name=='claw-step4':g=light(c,.10);g[...,3]*=c[...,2]>c[...,0]*1.25;im=over(g,im) # 電光保留成半透明
    im=cv2.copyMakeBorder(im,PAD,PAD,PAD,PAD,cv2.BORDER_CONSTANT)
    if name=='claw-step3': # 右翅外緣超出圖邊一點點：往外補成圓弧
        y,x=f32(np.mgrid[0:im.shape[0],0:im.shape[1]])-PAD;q=cv2.remap(im,f32(np.minimum(x,1404)+PAD),f32(y+PAD),cv2.INTER_LINEAR);r=1404+15*np.clip(1-((y-684)/98)**2,0,1);q[...,3]*=np.clip(r-x,0,1);im=np.where((x>1404)[...,None],q,im)
    return im
def frames(name):
    c,a=(cutout.dragon if name=='claw' else cutout.mage)(name+'-key');im=f32(np.dstack([c,a]))
    if name in('claw','storm'): # 身上的雷光與爪風保留成半透明
        g=light(im[...,:3],.10);g[...,3]*=(c[...,2]>c[...,0]*1.25);y,x=f32(np.mgrid[0:1760,0:1408]);g[...,3]*=sm(0,60,x)*sm(1407,1347,x)*sm(1759,1690,y)*sm(0,30,y);im=over(g,im)
    im=edge(im,name);gx,gy=G[name];d=DD if name in('claw','storm') else PD;k=K[name]
    if name=='claw':
        plan=[(3,34,1.03)];fn=[(lambda x,y,q=q:(lambda X,Y:(X-q[1]*np.clip((gy-y)/1300,0,1.1)**1.2,Y))(*turn(x,y,520,560,q[0],sm(30,-260,x-520)*sm(760,500,y)))) for q in plan]
    elif name=='storm':
        fn=[]
        for l in(9,2,-6,3,10,1):
            def f(x,y,l=l):
                X,Y=turn(x,y,440,560,l,sm(0,-280,x-440)*sm(880,700,y));X2,Y2=turn(X,Y,1000,690,-l,sm(0,260,x-1000)*sm(1090,900,y)*sm(230,340,y));return X2,Y2
            fn.append(f)
    else:
        n={'stars':6,'seal':4,'slam':4}[name];top={'stars':700,'seal':800,'slam':620}[name];lean={'stars':[-10,0,8,10,6,0],'seal':[-26,14,20,8],'slam':[-30,26,20,8]}[name]
        fn=[sway(gy,top,i*2*math.pi/n,26,lean[i]) for i in range(n)]
    jobs=[(im,f,gx,gy,k) for f in fn]
    if name=='claw':jobs=[jobs[0] if s is None else (swipe(s[0]),None,*s[2],k*s[1]) for s in SWIPE]
    out=[]
    for im,f,gx,gy,k in jobs:
        q=warp(im,f) if f else im;y,x=f32(np.mgrid[0:q.shape[0],0:q.shape[1]]);rx,ry=(440,110) if name in('claw','storm') else (420,95)
        s=np.zeros_like(q);s[...,3]=.5*(1-sm(.3,1,((x-gx-PAD)/rx)**2+((y-gy-PAD)/ry)**2));q=resize(over(s,q),k*d);v=q[...,3]>.02;ys,xs=np.flatnonzero(v.any(1)),np.flatnonzero(v.any(0));x0,x1,y0,y1=xs[0],xs[-1]+1,ys[0],ys[-1]+1
        out.append((q[y0:y1,x0:x1],x0/d-(gx+PAD)*k,y0/d-(gy+PAD)*k))
    return out
# ───── 特效 ─────
def star_steps():
    """六格圖對位到姿勢圖，把人物挖空（人物由動作影格畫），只留法陣、星雨、光柱、爆炸、水晶"""
    st=cutout.load('stars-steps');key=cutout.load('stars-key');al=cutout.mage('stars-key')[1];gray=lambda a:cv2.cvtColor(a,cv2.COLOR_RGB2GRAY);sf=cv2.SIFT_create(5000);kk,kd=sf.detectAndCompute(gray(key),None);d=1.5;k=K['stars'];gx,gy=G['stars'];out=[];A=None
    for i in range(6):
        x0,y0,w,h=[8,472,944][i%3],[9,924][i//3],454,[904,818][i//3];p=st[y0:y0+h,x0:x0+w]
        if i<5:
            q,e=sf.detectAndCompute(gray(p),None);m=[a for a,b in cv2.BFMatcher().knnMatch(e,kd,k=2) if a.distance<.75*b.distance]
            A,ok=cv2.estimateAffine2D(np.float32([q[a.queryIdx].pt for a in m]),np.float32([kk[a.trainIdx].pt for a in m]),ransacReprojThreshold=6);print('對位',i,int(ok.sum()),A.round(2).tolist())
        o=shade(light(f32(p)/255,.04),1.5 if i in(0,5) else 1,10)
        if i<5:
            hole=cv2.warpAffine(f32(al),A,(w,h),flags=cv2.INTER_LINEAR|cv2.WARP_INVERSE_MAP);hole=cv2.GaussianBlur(cv2.dilate(hole,np.ones((3,3))),(0,0),1.2);o[...,3]*=1-np.clip(hole*1.15,0,1)
        y,x=f32(np.mgrid[0:h,0:w]);o[...,3]*=sm(1,.5,np.abs(x-w/2)/(w/2))**.8*sm(0,230,y)*sm(h-1,h-50,y);sx,sy=A[0,0]*k*d,A[1,1]*k*d;p2=o.copy();p2[...,:3]*=p2[...,3:]
        q=cv2.resize(p2,(round(w*sx),round(h*sy)),interpolation=cv2.INTER_AREA);a=np.clip(q[...,3:],0,1);out.append((np.dstack([np.clip(q[...,:3]/np.maximum(a,1/255),0,1),a]),(A[0,2]-gx)*k,(A[1,2]-gy)*k,d))
    return out
def ground(name,cx,cy,k,d,squash=1,gain=1.0,blur=16,rock=False):
    c=f32(cutout.load(name))/255;h,w=c.shape[:2];o=light(c,.04)
    if rock:o[...,3]=np.clip(o[...,3]*1.0,0,1)**.62 # 岩塊與鎖鏈偏暗，提高不透明度才看得到
    o=shade(o,gain,blur);y,x=f32(np.mgrid[0:h,0:w]);o[...,3]*=sm(1,.86,np.hypot((x-w/2)/(w/2),np.maximum(0,(y-h*.55))/(h*.45)))*sm(0,h*.12,y)
    if name=='stars-ring': # 中央光柱會蓋掉站在陣心的魔導士，只留地面的星圖
        o[...,3]*=1-sm(330,200,np.abs(x-cx))*sm(cy-70,cy-190,y);o[...,3]*=1-.8*sm(1.3,.75,np.hypot((x-cx)/210,(y-cy+45)/170))
    o=cv2.resize(o,(w,round(h*squash)),interpolation=cv2.INTER_AREA) if squash!=1 else o;return resize(o,k*d),-cx*k,-cy*squash*k,d
if __name__=='__main__':
    names=['stars','seal','slam','claw','storm']
    with ThreadPoolExecutor(5) as ex:
        fr=dict(zip(names,ex.map(frames,names)));jobs=[ex.submit(star_steps),ex.submit(ground,'stars-ring',805,945,.36,1.1,.7),ex.submit(ground,'seal-ring',805,1035,.235,1.4,1,1.1,16,True),ex.submit(ground,'slam-ground',905,745,.27,1.2,.95,1,16,True),ex.submit(ground,'claw-marks',1010,560,.165,1.6),ex.submit(ground,'storm-tornado',720,1530,.185,1.3)];fx=[j.result() for j in jobs]
    r=lambda v:round(float(v),2);js={};prev=[]
    for sheet_name,use,d in(('duel-mage-skills-v2',names[:3],PD),('duel-dragon-skills-v3',names[3:],DD)):
        items=[(n,i,*f) for n in use for i,f in enumerate(fr[n])];s,pos=pack([q[2] for q in items],2048);save(s,f'{ROOT}/assets/native-monsters/{sheet_name}.webp');prev.append(s)
        for (n,i,im,ox,oy),(x,y) in zip(items,pos):js.setdefault('pose',{}).setdefault(n,[]).append([r(ox),r(oy),r(im.shape[1]/d),r(im.shape[0]/d),r(x/d),r(y/d)])
    js['poseDensity']={'mage':PD,'dragon':DD}
    for file,items in(('duel-stars',[*zip([f'step{i}' for i in range(6)],fx[0]),('ring',fx[1])]),('duel-seal',[('seal',fx[2])]),('duel-slam',[('slam',fx[3])]),('duel-claw',[('claw',fx[4])]),('duel-storm',[('storm',fx[5])])):
        s,pos=pack([q[1][0] for q in items],1200);s=s[:,:max(x+q[1][0].shape[1] for q,(x,y) in zip(items,pos))];save(s,f'{ROOT}/assets/skill-effects/{file}.webp');prev.append(s)
        for (n,(im,ox,oy,d)),(x,y) in zip(items,pos):js[n]=[x,y,im.shape[1],im.shape[0],r(ox),r(oy),r(im.shape[1]/d),r(im.shape[0]/d)] # 圖集位置與大小、偏移、遊戲大小
    p=f'{ROOT}/data/duel-skill-art.js';t=open(p,encoding='utf8').read();i=t.index('=')+1;base=json.loads(t[i:].strip().rstrip(';'));base['more']=js;open(p,'w',encoding='utf8',newline='\n').write(t[:i]+json.dumps(base,separators=(',',':'))+';\n')
    if len(sys.argv)>1:
        for n,s in enumerate(prev):Image.fromarray(((s[...,:3]*s[...,3:]+np.array([.5,.42,.31])*(1-s[...,3:]))*255).astype('uint8')).save(sys.argv[1].replace('.png',f'{n}.png'))
