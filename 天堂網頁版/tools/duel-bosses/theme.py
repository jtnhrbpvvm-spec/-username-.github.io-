"""紫晶魔導士戰鬥音樂（使用者 2026-12-27 提供的影片）：取出聲音、去掉前後靜音，轉成可循環的 mp3。
用法：python tools/duel-bosses/theme.py <影片.mp4> → assets/music/music-mage.mp3（需要 av、numpy）"""
import sys,os,av,numpy as np
R=44100;OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../assets/music/music-mage.mp3')
def load(path):
    s=av.AudioResampler('fltp','stereo',R);return np.concatenate([g.to_ndarray() for f in av.open(path).decode(audio=0) for g in s.resample(f)],1)
if __name__=='__main__':
    a=load(sys.argv[1]);w=R//50;m=abs(a).max(0);loud=[i for i in range(0,len(m)-w,w) if m[i:i+w].max()>.02]
    a=a[:,max(0,loud[0]-w):loud[-1]+w].copy();n=R//100;a[:,:n]*=np.linspace(0,1,n);n=R//4;a[:,-n:]*=np.linspace(1,0,n);a*=.97/abs(a).max()
    with av.open(OUT,'w') as c:
        s=c.add_stream('libmp3lame',rate=R,layout='stereo');s.codec_context.bit_rate=128000
        f=av.AudioFrame.from_ndarray(a.astype(np.float32),'fltp','stereo');f.rate=R;fifo=av.AudioFifo();fifo.write(f)
        while (x:=fifo.read(1152,partial=True)):c.mux(s.encode(x))
        c.mux(s.encode())
    print(round(a.shape[1]/R,2),'秒')
