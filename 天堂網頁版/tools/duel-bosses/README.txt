蒼瞳白龍／紫晶魔導士 圖集產生器（2026-12-27）
來源：dragon-sheet.webp、mage-sheet.webp（使用者提供的八方向圖，每個方向只有一個站姿）。
需要 Python 與 pillow、numpy、scipy、opencv-python-headless。在「天堂網頁版」資料夾執行：
  python tools/duel-bosses/cut.py <暫存>/cut     切格、去黑底
  python tools/duel-bosses/build.py <暫存>       拆出翅膀／法杖，產生動作圖集與 data/duel-bosses-frames.js
  python tools/duel-bosses/skills.py             產生蒼光吐息、暗晶魔爆的姿勢與特效圖集，以及 data/duel-skill-art.js（來源 breath-*.webp、burst-*.webp 是使用者提供的技能圖）
  python tools/duel-bosses/skills2.py            其餘五招（雷翼風暴、裂空龍爪、千星魔陣、魔法封印、魔杖重擊）的姿勢與特效，約 40 秒；要在 skills.py 之後跑，會在 data/duel-skill-art.js 補上 more。去背在 cutout.py，來源 storm-*、claw-*、stars-*、seal-*、slam-*.webp
動作參考：白龍＝巨大飛龍（外觀 10573）；魔導士＝新版巫妖（外觀 16578）。
魔導士原圖的「右前」實際朝左、「左後」實際朝右，所以不用這兩格，改用「左前」「右後」鏡射。
白龍原圖的翅膀與尾巴被格線切掉：翅膀改成弧形翼膜邊，尾巴沿弧線補回。
