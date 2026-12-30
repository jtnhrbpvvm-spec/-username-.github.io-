# 蔽日千光：把 6 張關鍵圖（黑底紅光）做成 30 格透明圖集。
# 用法：python tools/thousand-light/build.py <關鍵圖資料夾，內含 00.webp～05.webp> <輸出.webp>
import sys
from concurrent.futures import ProcessPoolExecutor
from PIL import Image,ImageChops,ImageDraw,ImageFilter
CELL,COLS,N=448,6,30
FOOT=(224,418) # 施法者腳下在格內的位置
# 每張關鍵圖：施法者腳下位置（比例）、縮放起訖、出現／最亮／開始淡出／消失（格）
KEYS=[((.482,.945),(1,1),(-2,1,4,7)),((.50,.92),(.94,1.04),(4,7,9,12)),((.50,.945),(.80,1.06),(9,12,14,17)),
 ((.50,.92),(.94,1.10),(14,16,20,23)),((.39,.92),(.72,.92),(20,22,25,27)),((.50,.90),(1.0,.96),(24,26,27,30))]
def edge():
    # 四邊柔化，放大後不會看到方框
    m=Image.new('L',(CELL,CELL),0);ImageDraw.Draw(m).rectangle((26,26,CELL-27,CELL-10),fill=255);return m.filter(ImageFilter.GaussianBlur(11))
def frame(job):
    i,src=job;out=Image.new('RGB',(CELL,CELL))
    for k,((fx,fy),(s0,s1),(a,b,c,d)) in enumerate(KEYS):
        if not a<i<d:continue
        p=min(1,(i-a)/(b-a),(d-i)/(d-c))**.55;t=(i-a)/(d-a);s=(s0+(s1-s0)*t)*CELL
        im=Image.open(f'{src}/{k:02}.webp').convert('RGB').resize((round(s),round(s)),Image.LANCZOS)
        if k==0: # 紅光由下往上升起
            h=im.height;m=Image.new('L',im.size,0);top=round(h*(1-min(1,(i+1.5)/5)));ImageDraw.Draw(m).rectangle((0,top,im.width,h),fill=255)
            im=ImageChops.multiply(im,Image.merge('RGB',[m.filter(ImageFilter.GaussianBlur(14))]*3))
        layer=Image.new('RGB',(CELL,CELL));layer.paste(im.point(lambda v:int(v*p)),(round(FOOT[0]-fx*s),round(FOOT[1]-fy*s)))
        out=ImageChops.lighter(out,layer) if k in(1,3) else ImageChops.screen(out,layer)
    out=ImageChops.multiply(out,Image.merge('RGB',[edge()]*3))
    # 黑底轉透明：最亮的色版當透明度，再還原顏色
    raw=out.tobytes();b=bytearray(CELL*CELL*4)
    for n in range(CELL*CELL):
        r,g,l=raw[n*3:n*3+3];a=max(r,g,l)
        if a>9:b[n*4:n*4+4]=bytes((r*255//a,g*255//a,l*255//a,a))
    return i,bytes(b)
if __name__=='__main__':
    sheet=Image.new('RGBA',(CELL*COLS,CELL*(N//COLS)))
    with ProcessPoolExecutor(4) as pool:
        for i,b in pool.map(frame,[(i,sys.argv[1]) for i in range(N)]):sheet.paste(Image.frombytes('RGBA',(CELL,CELL),b),(i%COLS*CELL,i//COLS*CELL))
    sheet.save(sys.argv[2],quality=86,method=4);print(sheet.size)
