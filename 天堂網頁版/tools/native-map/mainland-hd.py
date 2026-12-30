# 亞丁大陸高解析地圖圖塊：把 lite/4 的真實地形分頁縮成 1/8，調亮後每 2×2 頁合成一塊。
# 用法（在 天堂網頁版 資料夾）：python tools/native-map/mainland-hd.py
import os
from concurrent.futures import ThreadPoolExecutor
from PIL import Image,ImageEnhance
SRC='assets/native-world/lite/4/';OUT='assets/maps/mainland_hd/'
W,H=768,384 # 一塊＝原始 6144×3072 像素
os.makedirs(OUT,exist_ok=True)
def tile(rc):
    r,c=rc;im=Image.new('RGB',(W,H));found=0
    for y in (0,1):
        for x in (0,1):
            f=f'{SRC}page_{r*2+y:02}_{c*2+x:02}.webp'
            if os.path.exists(f):
                im.paste(Image.open(f).convert('RGB').resize((W//2,H//2),Image.LANCZOS),(x*W//2,y*H//2));found+=1
    # 對比用固定中間值，圖塊之間才不會有色差
    im=ImageEnhance.Color(ImageEnhance.Brightness(im).enhance(1.35)).enhance(1.45).point(lambda v:max(0,min(255,round((v-105)*1.12+105))))
    if not found:return 0
    p=f'{OUT}{r}_{c}.webp';im.save(p,quality=80,method=4);return os.path.getsize(p)
with ThreadPoolExecutor(4) as pool:s=list(pool.map(tile,[(r,c) for r in range(13) for c in range(13)]))
print(sum(v>0 for v in s),'files',round(sum(s)/1e6,1),'MB, smallest',min(s))
