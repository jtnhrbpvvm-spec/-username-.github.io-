"""白龍三招的吼聲（使用者 2026-12-27 提供的吼叫影片，只有 18.7～28.4 秒是吼聲）。
用法：python tools/duel-bosses/roar.py <影片聲音.f32>（44100Hz、雙聲道交錯 float32）→ assets/combat-sound/duel-dragon-*.wav（22050Hz 單聲道）"""
import sys,os,wave
import numpy as np
from scipy.signal import resample_poly
R=44100;a=np.fromfile(sys.argv[1],np.float32).reshape(-1,2).mean(1);OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../assets/combat-sound/')
cut=lambda s,n:a[int(s*R):int((s+n)*R)].copy()
def fade(x,i,o):
    n=int(i*R);x[:n]*=np.linspace(0,1,n);n=int(o*R);x[-n:]*=np.linspace(1,0,n)**1.5;return x
def join(x,y,t=.25): # 等功率交叉淡接
    n=int(t*R);w=np.linspace(0,np.pi/2,n);return np.concatenate([x[:-n],x[-n:]*np.cos(w)+y[:n]*np.sin(w),y[n:]])
CLIPS={'storm':fade(join(cut(18.71,2.0),cut(26.0,2.1)),.005,.7),  # 起吼＋收尾
 'breath':fade(join(cut(22.9,1.5),cut(26.3,1.6)),.12,.6),        # 中段長吼＋收尾
 'claw':fade(cut(18.71,.95),.005,.5)}                             # 短吼
for n,x in CLIPS.items():
    x=resample_poly(x,1,2);x=x/abs(x).max()*.9
    with wave.open(f'{OUT}duel-dragon-{n}.wav','wb') as w:w.setnchannels(1);w.setsampwidth(2);w.setframerate(R//2);w.writeframes((x*32767).astype('<i2').tobytes())
    print(n,round(len(x)*2/R,2),'秒')
