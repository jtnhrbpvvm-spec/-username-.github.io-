魔導少女 圖集產生器（2026-12-28）
來源 src/：使用者提供的 8 方向走路（各 8 格）、施法 8 格、五招特效各 8 格。右、右後兩個方向和左、左後完全鏡射，所以不另存。
需要 Python 與 pillow、numpy、opencv-python-headless。在「天堂網頁版」資料夾執行（約 15 秒）：
  python tools/dark-magician-girl/build.py [預覽輸出資料夾]
輸出：assets/native-monsters/magician-girl.webp、assets/skill-effects/duel-girl-orb／tornado／heart／circle／blast.webp、data/magician-girl-frames.js
處理：黑底轉透明、丟掉鄰格殘片；頭髮與法杖被格線切掉處用同方向最完整的一格補上；施法第 5 格杖頭由第 6 格左緣的殘片接回，第 6 格杖頭用第 4 格補。
自製：待機（站姿加呼吸與髮尾晃動）、倒下（化成光點）、右前走路第 4、8 格（併腿，原圖八格都是同一步）。
上線後若再改圖，要換新檔名，線上舊版才不會圖和座標對不上。
