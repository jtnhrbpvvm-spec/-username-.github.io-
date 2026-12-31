# Pack existing QA-passing original character frames for local arena testing.
# No source edits, synthetic poses, or publishing to Storage.
param([string]$Root=(Join-Path $PSScriptRoot '..'))
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
$Root=(Resolve-Path -LiteralPath $Root).Path
$compare=Join-Path $Root 'assets/sword-palace-compare'
$native=Join-Path $Root 'assets/native-monsters'
$directions=@('up-left','up','up-right','right','down-right','down','down-left','left')
$actions=@('idle','walk','attack','cast','hit','death')
$durations=@{idle=240;walk=160;attack=160;cast=200;hit=100;death=240}
$characters=[ordered]@{'148338'='jianninger';'148339'='yinfeng';'148340'='huangfu';'148341'='situ';'148345'='tianchen'}
$all=[ordered]@{}
foreach($id in $characters.Keys){
  $name=$characters[$id];$clips=[ordered]@{};$all[$id]=$clips
  $isNing=$name -eq 'jianninger'
  if($isNing){
    $source=Join-Path $compare $name
    $a=Get-Content -LiteralPath (Join-Path $source 'v2/manifest.json') -Raw -Encoding UTF8|ConvertFrom-Json
    $b=Get-Content -LiteralPath (Join-Path $source 'v3/manifest.json') -Raw -Encoding UTF8|ConvertFrom-Json
    if($a.mechanicalFrames -ne 176 -or $b.validatedFrames -ne 380){throw 'Jian Ninger QA incomplete'}
    $cell=256;$count=@{idle=6;walk=8;attack=8;cast=12;hit=4;death=8}
  }else{
    $source=Join-Path $compare ('new-cast/'+$name)
    $m=Get-Content -LiteralPath (Join-Path $source 'manifest.json') -Raw -Encoding UTF8|ConvertFrom-Json
    if($m.passedBody -ne 192 -or @($m.frames|Where-Object {!$_.pass}).Count){throw "QA incomplete: $name"}
    $cell=181;$count=@{idle=4;walk=4;attack=4;cast=4;hit=4;death=4}
  }
  for($d=0;$d -lt 8;$d++){
    $dir=$directions[$d];$file="sword-palace-$name-v1-$dir.png"
    $cols=if($isNing){8}else{4};$total=($count.Values|Measure-Object -Sum).Sum
    $rows=[int][math]::Ceiling($total/$cols);$width=$cols*$cell
    $atlas=[Drawing.Bitmap]::new($width,$rows*$cell,[Drawing.Imaging.PixelFormat]::Format32bppArgb)
    try{
      $g=[Drawing.Graphics]::FromImage($atlas)
      try{
        $g.Clear([Drawing.Color]::Transparent);$g.CompositingMode=[Drawing.Drawing2D.CompositingMode]::SourceCopy;$i=0
        foreach($action in $actions){
          $list=[System.Collections.Generic.List[object]]::new()
          for($n=1;$n -le $count[$action];$n++){
            if($isNing){
              $version=if($action -in @('idle','walk','attack')){'v2'}else{'v3'}
              $tilePath=Join-Path $source ("$version/normalized/frames/$dir/{0}_{1:00}.png" -f $action,$n)
              $anchor=$cell-12
            }else{
              $f=@($m.frames|Where-Object {$_.direction -eq $dir -and $_.action -eq $action -and $_.frame -eq $n})
              if($f.Count -ne 1 -or !$f[0].pass){throw "Missing $name/$dir/$action/$n"}
              $tilePath=Join-Path $source $f[0].file;$anchor=$f[0].bounds[3]+1
            }
            $tile=[Drawing.Bitmap]::new($tilePath)
            try{
              if($tile.Width -ne $cell -or $tile.Height -ne $cell){throw "Invalid frame: $tilePath"}
              # Retain the source pose and align its visible foot/bottom to the ground.
              if($isNing){
                :scan for($y=$cell-1;$y -ge 0;$y--){for($x=0;$x -lt $cell;$x++){if($tile.GetPixel($x,$y).A -ge 32){$anchor=$y+1;break scan}}}
              }
              $sx=($i%$cols)*$cell;$sy=[int][math]::Floor($i/$cols)*$cell
              $g.DrawImageUnscaled($tile,$sx,$sy)
              $ms=[math]::Round(($durations[$action]*4)/$count[$action],1)
              $list.Add(@($file,-($cell/2),-$anchor,$cell,$cell,$ms,$sx,$sy,$width))
              $i++
            }finally{$tile.Dispose()}
          }
          $clips["d$d/$action"]=$list.ToArray()
        }
      }finally{$g.Dispose()}
      $atlas.Save((Join-Path $native $file),[Drawing.Imaging.ImageFormat]::Png)
    }finally{$atlas.Dispose()}
  }
  Write-Host "Packed $name ($id): $($clips.Count) actions"
}
$js='// Generated from local original QA frames; Storage verification is still pending.'+"`nwindow.SWORD_PALACE_ARENA_ART="+($all|ConvertTo-Json -Compress -Depth 10)+";`n"+'for(const [id,clips] of Object.entries(window.SWORD_PALACE_ARENA_ART)){islandMonsterFrames[id]=clips;for(const rows of Object.values(clips))for(const f of rows)nativeMonsterFiles.add(f[0]);}'+"`n"
[IO.File]::WriteAllText((Join-Path $Root 'data/sword-palace-arena-art.js'),$js,[Text.UTF8Encoding]::new($false))
