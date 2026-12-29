param([string]$Root=(Join-Path $PSScriptRoot '../assets/sword-palace-compare/jianninger'))
$ErrorActionPreference='Stop'
$out=Join-Path $Root 'compare-muse'
$report=Get-Content -LiteralPath (Join-Path $out 'comparison.json') -Raw|ConvertFrom-Json
$baseQA=Get-Content -LiteralPath (Join-Path $Root 'v2/normalized/qa.json') -Raw|ConvertFrom-Json
$extendedQA=Get-Content -LiteralPath (Join-Path $Root 'v3/normalized/qa.json') -Raw|ConvertFrom-Json
$effectQA=Get-Content -LiteralPath (Join-Path $Root 'v3/normalized/effect-effect-retry-qa.json') -Raw|ConvertFrom-Json
$orig=$report.versions[0];$fix=$report.versions[1];$gpt=$report.versions[2]
$baseComplete=$baseQA.totalExportedFrames
$extComplete=$extendedQA.totalExportedFrames
$effectComplete=$effectQA.exported
if($baseComplete+$extComplete+$effectComplete -ne $gpt.count){throw 'QA and file inventory disagree'}
$manifest=[ordered]@{
  name='劍寧兒';version='v3-comparison';directions=$report.directions
  actions=[ordered]@{idle=6;walk=8;attack=8;cast=12;hit=4;death=8;effect=12}
  characterResolution=@(256,256)
  effectResolution=@($effectQA.outputWidth,$effectQA.outputHeight)
  format='RGBA PNG'
  basePath='../v2/normalized/frames/{direction}/{action}_{frame:02}.png'
  extensionPath='normalized/frames/{direction}/{action}_{frame:02}.png'
  effectPath='normalized/effect/effect_{frame:02}.png'
  validatedFrames=$gpt.count;expectedFrames=380
  availableExtendedDirections=@($extendedQA.directions|Where-Object {$_.exportedFrames -eq 24}|ForEach-Object {$_.direction})
  status='local-comparison-mechanical-QA-only';published=$false
}
$manifest|ConvertTo-Json -Depth 5|Set-Content -LiteralPath (Join-Path $Root 'v3/manifest.json') -Encoding utf8
$lines=@(
  '# 劍寧兒｜MUSE 與 ChatGPT 實測'
  ''
  '直接用瀏覽器開啟本資料夾的 preview.html，即可切換動作、八方向、播放速度、背景及逐格查看。MUSE 使用原始桌面路徑，未進行任何編修。'
  ''
  '| 動作 | MUSE 原版 | MUSE 修復版 | ChatGPT 已驗收 | 修復版變更張數 |'
  '|---|---:|---:|---:|---:|'
)
for($i=0;$i -lt $orig.actions.Count;$i++){
  $a=$orig.actions[$i];$b=$fix.actions[$i];$c=$gpt.actions[$i];$r=$report.repair[$i]
  $lines+="| $($a.label) | $($a.count) | $($b.count) | $($c.count)/$($c.expected) | $($r.changed) |"
}
$lines+="| **合計** | $($orig.count) | $($fix.count) | $($gpt.count)/380 | $(($report.repair|Measure-Object changed -Sum).Sum) |"
$lines+=@(
  ''
  "檔案重量（僅可用逐幀素材）：MUSE 原版 $([math]::Round($orig.bytes/1MB,2)) MiB、MUSE 修復版 $([math]::Round($fix.bytes/1MB,2)) MiB、ChatGPT $([math]::Round($gpt.bytes/1MB,2)) MiB。"
  "Alpha 通道：MUSE 原版 $($orig.alphaCount)/$($orig.count)、MUSE 修復版 $($fix.alphaCount)/$($fix.count)、ChatGPT $($gpt.alphaCount)/$($gpt.count)。"
  "ChatGPT 裁切與透明度通過：基礎 $baseComplete/176、新增角色 $extComplete/192、特效 $effectComplete/12。原始生成圖保留於 v3/atlas，未改動 MUSE。"
  ''
  '## 目視抽查'
  ''
  '- MUSE 角色解析度 512×640，高於 ChatGPT 256×256；特效為 640×640。MUSE 髮絲、服飾細節、死後冰晶消散的演出更細緻。'
  '- MUSE 提供的 PNG 全為 RGB 無 Alpha；黑底需先處理才能以一般透明角色方式合成於地圖。若引擎另有黑色遮罩或加色混合，應以實機測試判定。'
  '- 以同名方向抽查，MUSE 的四個斜方向與 ChatGPT 的畫面方位慣例可能不一致，接入前須校對引擎方向映射。'
  '- ChatGPT 以透明角色與獨立絕技特效為優先，死亡最後保留倒地角色；這與 MUSE 的消散效果是不同美術設計。部分重繪方向有縮小角色畫面幅度的取捨，正式版須統一腳底錨點和跨動作縮放。'
  '- 透明與邊界檢查是機械驗收，不等同逐幀持劍手部、骨架、連續性或正式遊戲 FPS 驗證。'
  '- 本機檔案與程式碼測試通過不代表已發布；比較頁尚需使用者在本機瀏覽器實際播放確認。'
  ''
  '驗收資料：comparison.json、v2/normalized/qa.json、v3/normalized/qa.json、v3/normalized/effect-effect-retry-qa.json。'
)
$lines|Set-Content -LiteralPath (Join-Path $out '比較結果.md') -Encoding utf8
Write-Output "QA total: $($gpt.count) / 380; original bytes=$($orig.bytes); repaired bytes=$($fix.bytes); gpt bytes=$($gpt.bytes)"
