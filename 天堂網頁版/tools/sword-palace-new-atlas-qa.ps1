param([string]$Root=(Join-Path $PSScriptRoot '../assets/sword-palace-compare/new-cast'))
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition @'
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;
public static class PalaceAtlasQA {
  public static int[] Scan(Bitmap b, Rectangle r) {
    using(var t=b.Clone(r,PixelFormat.Format32bppArgb)) {
      var d=t.LockBits(new Rectangle(0,0,t.Width,t.Height),ImageLockMode.ReadOnly,PixelFormat.Format32bppArgb);
      try {
        int clear=0, visible=0, solid=0, edge=0, l=t.Width,top=t.Height,rr=-1,bot=-1;
        byte[] row=new byte[Math.Abs(d.Stride)];
        for(int y=0;y<t.Height;y++) {
          Marshal.Copy(IntPtr.Add(d.Scan0,y*d.Stride),row,0,row.Length);
          for(int x=0;x<t.Width;x++) {int a=row[x*4+3];if(a==0)clear++;if(a>=240)solid++;if(a<32)continue;
            visible++;if(x<l)l=x;if(y<top)top=y;if(x>rr)rr=x;if(y>bot)bot=y;
            if(x<2||y<2||x>=t.Width-2||y>=t.Height-2)edge++;
          }
        } return new int[]{clear,visible,solid,edge,l,top,rr,bot};
      } finally {t.UnlockBits(d);}
    }
  }
}
'@ -ReferencedAssemblies @('System.Drawing.Common','System.Drawing.Primitives','System.Private.Windows.GdiPlus','System.Private.Windows.Core','System.Runtime.InteropServices')
$chars=[ordered]@{huangfu='皇甫破天';xuanyuan='軒轅無敵';yinfeng='隱風';situ='司徒薙'}
$pairs=[ordered]@{'se-s'=@('down-right','down');'e-ne'=@('right','up-right');'n-nw'=@('up','up-left');'w-sw'=@('left','down-left')}
$acts=@('idle','walk','attack','cast','hit','death')
function Select-Atlas([string]$Base,[string]$Retry,[int]$Cols,[int]$Rows,[bool]$IsFX){
  if(!(Test-Path -LiteralPath $Retry)){return $Base}
  if(!(Test-Path -LiteralPath $Base)){return $Retry}
  $scores=@()
  foreach($p in @($Base,$Retry)){
    $bm=[Drawing.Bitmap]::new($p);$total=0
    try{if([Drawing.Image]::IsAlphaPixelFormat($bm.PixelFormat)){
      for($r=0;$r -lt $Rows;$r++){for($c=0;$c -lt $Cols;$c++){
        $x=[int][math]::Floor($c*$bm.Width/$Cols);$y=[int][math]::Floor($r*$bm.Height/$Rows)
        $w=[int][math]::Floor(($c+1)*$bm.Width/$Cols)-$x;$h=[int][math]::Floor(($r+1)*$bm.Height/$Rows)-$y;$m=[PalaceAtlasQA]::Scan($bm,[Drawing.Rectangle]::new($x,$y,$w,$h))
        if($m[0]/($w*$h) -ge .20 -and $m[3] -eq 0 -and $(if($IsFX){$m[1] -gt 30}else{$m[1]/($w*$h) -ge .018})){$total++}
      }}
    }}finally{$bm.Dispose()};$scores+=$total
  }
  if($scores[1] -ge $scores[0]){return $Retry};return $Base
}
$all=@()
foreach($id in $chars.Keys) {
  $folder=Join-Path $Root $id; $sheets=@();$frames=@();$issues=@()
  # Only substitute original failures, with a verified full-size source repair.
  $repairMap=@{};$repairIndex=Join-Path $folder 'repair-index.json'
  if(Test-Path -LiteralPath $repairIndex){
    $index=Get-Content -LiteralPath $repairIndex -Raw -Encoding utf8|ConvertFrom-Json
    if($index.id -eq $id){foreach($item in $index.repairs){if($item.pass){$repairMap["$($item.direction)/$($item.action)/$($item.frame)"]=$item}}}
  }
  foreach($pair in $pairs.Keys) {
    $source=Join-Path $folder "normalized/atlas/$pair.png"
    if(!(Test-Path -LiteralPath $source)){$source=Join-Path $folder "atlas/$pair.png"}
    $source=Select-Atlas $source (Join-Path $folder "normalized/atlas/$pair-retry.png") 8 6 $false
    if(!(Test-Path -LiteralPath $source)){$sheets+=@{pair=$pair;status='missing';frames=0;passed=0};continue}
    $b=[Drawing.Bitmap]::new($source)
    try {
      $alpha=[Drawing.Image]::IsAlphaPixelFormat($b.PixelFormat);$pass=0
      for($r=0;$r -lt 6;$r++) {for($c=0;$c -lt 8;$c++) {
        $dir=$pairs[$pair][[int][math]::Floor($c/4)];$action=$acts[$r];$n=$c%4+1
        $x=[int][math]::Floor($c*$b.Width/8);$y=[int][math]::Floor($r*$b.Height/6)
        $w=[int][math]::Floor(($c+1)*$b.Width/8)-$x;$h=[int][math]::Floor(($r+1)*$b.Height/6)-$y
        $rect=[Drawing.Rectangle]::new($x,$y,$w,$h);$m=[PalaceAtlasQA]::Scan($b,$rect);$area=$w*$h
        $problems=@();if(!$alpha){$problems+='missing-alpha'};if($m[0]/$area -lt .20){$problems+='too-little-transparent-area'};if($m[1]/$area -lt .018){$problems+='empty-or-too-small'};if($m[3] -gt 0){$problems+='content-near-grid-boundary'}
        $ok=$problems.Count -eq 0
        # Retain original cut tiles, including failed ones, for before/after review.
        $rel="qa-frames/$dir/{0}_{1:D2}.png" -f $action,$n
        $out=Join-Path $folder $rel;New-Item -ItemType Directory -Force -Path (Split-Path $out)|Out-Null
        $tile=$b.Clone($rect,[Drawing.Imaging.PixelFormat]::Format32bppArgb)
        try {$tile.Save($out,[Drawing.Imaging.ImageFormat]::Png)}finally{$tile.Dispose()}
        $frame=@{direction=$dir;action=$action;frame=$n;file=$rel;pass=$ok;issues=$problems;bounds=@($m[4],$m[5],$m[6],$m[7]);size=@($w,$h)}
        $key="$dir/$action/$n"
        if(!$ok -and $repairMap.ContainsKey($key)){
          $repair=$repairMap[$key];$repairRel="repair-frames/$dir/{0}_{1:D2}.png" -f $action,$n
          $repairPath=Join-Path $folder $repairRel
          if($repair.file -eq $repairRel -and $repair.sourceEdgePixels -eq 0 -and $repair.sourceClearRatio -ge .20 -and (Test-Path -LiteralPath $repairPath) -and (Get-FileHash -LiteralPath $repairPath -Algorithm SHA256).Hash -eq $repair.sha256){
            $rb=[Drawing.Bitmap]::new($repairPath)
            try{
              $rm=[PalaceAtlasQA]::Scan($rb,[Drawing.Rectangle]::new(0,0,$rb.Width,$rb.Height));$ra=$rb.Width*$rb.Height
              if([Drawing.Image]::IsAlphaPixelFormat($rb.PixelFormat) -and $rb.Width -eq 181 -and $rb.Height -eq 181 -and $rm[0]/$ra -ge .20 -and $rm[1]/$ra -ge .018 -and $rm[3] -eq 0){
                $frame.repair=@{source=$repair.sheet;sourceRect=$repair.sourceRect;sha256=$repair.sha256;originalFile=$rel;originalIssues=$problems}
                $frame.file=$repairRel;$frame.pass=$true;$frame.issues=@();$frame.bounds=@($rm[4],$rm[5],$rm[6],$rm[7]);$frame.size=@($rb.Width,$rb.Height);$ok=$true
              }
            }finally{$rb.Dispose()}
          }
        }
        if($ok){$pass++};$frames+=$frame
      }}
      $sheets+=@{pair=$pair;status='needs-visual-review';frames=48;passed=$pass;size=@($b.Width,$b.Height);alpha=$alpha;source=[io.path]::GetFileName($source)}
    }finally{$b.Dispose()}
  }
  $effect=@();$ultimate=@();$effectNames=@('effect');if($id -eq 'xuanyuan'){$effectNames+='effect-ultimate'}
  foreach($effectName in $effectNames){
  $fx=Join-Path $folder "normalized/atlas/$effectName.png"
  if(!(Test-Path -LiteralPath $fx)){$fx=Join-Path $folder "atlas/$effectName.png"}
  $fx=Select-Atlas $fx (Join-Path $folder "normalized/atlas/$effectName-retry.png") 4 3 $true
  $fx=Select-Atlas $fx (Join-Path $folder "normalized/atlas/$effectName-final.png") 4 3 $true
  if(Test-Path -LiteralPath $fx){
    $b=[Drawing.Bitmap]::new($fx)
    try{for($i=0;$i -lt 12;$i++){
      $r=[math]::Floor($i/4);$c=$i%4;$x=[int][math]::Floor($c*$b.Width/4);$y=[int][math]::Floor($r*$b.Height/3)
      $w=[int][math]::Floor(($c+1)*$b.Width/4)-$x;$h=[int][math]::Floor(($r+1)*$b.Height/3)-$y;$rect=[Drawing.Rectangle]::new($x,$y,$w,$h);$m=[PalaceAtlasQA]::Scan($b,$rect)
      $rel="qa-frames/$effectName/effect_{0:D2}.png" -f ($i+1);$out=Join-Path $folder $rel;New-Item -ItemType Directory -Force -Path (Split-Path $out)|Out-Null
      $tile=$b.Clone($rect,[Drawing.Imaging.PixelFormat]::Format32bppArgb)
      $sourceName=[io.path]::GetFileName($fx)
      $ok=([Drawing.Image]::IsAlphaPixelFormat($b.PixelFormat) -and $m[1] -gt 30 -and $m[0]/($w*$h) -gt .20 -and $m[3] -eq 0)
      # Use the complete, separately generated fade-out sprite only for a failed last frame.
      $end=Join-Path $folder 'normalized/atlas/effect-end.png'
      if(!$ok -and $id -eq 'xuanyuan' -and $effectName -eq 'effect' -and $i -eq 11 -and (Test-Path -LiteralPath $end)){
        $eb=[Drawing.Bitmap]::new($end);$candidate=[Drawing.Bitmap]::new($w,$h,[Drawing.Imaging.PixelFormat]::Format32bppArgb)
        try{
          $g=[Drawing.Graphics]::FromImage($candidate)
          try{
            $g.Clear([Drawing.Color]::Transparent);$g.CompositingMode=[Drawing.Drawing2D.CompositingMode]::SourceCopy;$g.InterpolationMode=[Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
            # Smaller than the penultimate residual effect so the last frame reads as a fade, not a new burst.
            $scale=.60*[math]::Min($w/$eb.Width,$h/$eb.Height);$dw=[int][math]::Floor($scale*$eb.Width);$dh=[int][math]::Floor($scale*$eb.Height)
            $g.DrawImage($eb,[Drawing.Rectangle]::new([int][math]::Floor(($w-$dw)/2),[int][math]::Floor(($h-$dh)/2),$dw,$dh))
          }finally{$g.Dispose()}
          $cm=[PalaceAtlasQA]::Scan($candidate,[Drawing.Rectangle]::new(0,0,$w,$h));$em=[PalaceAtlasQA]::Scan($eb,[Drawing.Rectangle]::new(0,0,$eb.Width,$eb.Height))
          if([Drawing.Image]::IsAlphaPixelFormat($eb.PixelFormat) -and $em[3] -eq 0 -and $em[0]/($eb.Width*$eb.Height) -gt .20 -and $cm[1] -gt 30 -and $cm[0]/($w*$h) -gt .20 -and $cm[3] -eq 0){
            $tile.Dispose();$tile=$candidate;$candidate=$null;$m=$cm;$ok=$true;$sourceName='effect-end.png'
          }
        }finally{if($candidate){$candidate.Dispose()};$eb.Dispose()}
      }
      try{$tile.Save($out,[Drawing.Imaging.ImageFormat]::Png)}finally{$tile.Dispose()}
      $item=@{frame=$i+1;file=$rel;source=$sourceName;pass=$ok;visiblePixels=$m[1];edgePixels=$m[3];clearRatio=[math]::Round($m[0]/($w*$h),4)}
      if($effectName -eq 'effect'){$effect+=$item}else{$ultimate+=$item}
    }}finally{$b.Dispose()}
  }
  }
  $manifest=[ordered]@{id=$id;name=$chars[$id];version='new-original-keyframe-qa';published=$false;status='qa-preview-only';expectedBody=192;expectedFX=$(if($id -eq 'xuanyuan'){24}else{12});bodyFrames=$frames.Count;passedBody=@($frames|Where-Object pass).Count;fxFrames=$effect.Count+$ultimate.Count;passedFX=@($effect|Where-Object pass).Count+@($ultimate|Where-Object pass).Count;sheets=$sheets;frames=$frames;effects=$effect;ultimateEffects=$ultimate}
  New-Item -ItemType Directory -Force -Path $folder|Out-Null
  $manifest|ConvertTo-Json -Depth 8|Set-Content -LiteralPath (Join-Path $folder 'manifest.json') -Encoding utf8
  $all+=$manifest
}
$tianchenManifest=Join-Path $Root 'tianchen/manifest.json'
# Jian Tianchen is generated as single-direction 4x6 sheets by its own
# importer. Retain its independently QA-checked manifest when rebuilding.
if(Test-Path -LiteralPath $tianchenManifest){$all+=Get-Content -LiteralPath $tianchenManifest -Raw -Encoding utf8|ConvertFrom-Json}
$json=$all|ConvertTo-Json -Depth 9 -Compress
('window.PALACE_NEW_ATLAS = '+$json+';')|Set-Content -LiteralPath (Join-Path $Root 'manifest.js') -Encoding utf8
$all|ForEach-Object{[pscustomobject]@{name=$_.name;body=$_.bodyFrames;pass=$_.passedBody;effect=$_.fxFrames;effectPass=$_.passedFX}}|Format-Table -AutoSize
