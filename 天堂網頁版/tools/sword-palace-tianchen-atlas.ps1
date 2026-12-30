# Jian Tianchen's eight direction body sheets. Exact 4 x 6 cells, 4 real
# frames per action. Only technical alpha cleanup/cropping/scaling; no
# mirrored, interpolated or synthesized placeholder frames.
param([string]$Root=(Join-Path $PSScriptRoot '../assets/sword-palace-compare/new-cast/tianchen'),[string[]]$RejectSheets=@(),[string[]]$RetryDirections=@())
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition @'
using System;using System.Drawing;using System.Drawing.Imaging;using System.Drawing.Drawing2D;using System.Runtime.InteropServices;
public static class TianchenAtlas {
 public static Bitmap CleanCell(Bitmap source, Rectangle rect){
  var b=source.Clone(rect,PixelFormat.Format32bppArgb);var d=b.LockBits(new Rectangle(0,0,b.Width,b.Height),ImageLockMode.ReadWrite,PixelFormat.Format32bppArgb);
  try {int w=b.Width,h=b.Height;byte[] a=new byte[w*h],row=new byte[Math.Abs(d.Stride)];
   for(int y=0;y<h;y++){Marshal.Copy(IntPtr.Add(d.Scan0,y*d.Stride),row,0,row.Length);for(int x=0;x<w;x++)a[y*w+x]=row[x*4+3];}
   for(int y=0;y<h;y++){var p=IntPtr.Add(d.Scan0,y*d.Stride);Marshal.Copy(p,row,0,row.Length);for(int x=0;x<w;x++){int q=x*4+3,v=a[y*w+x];if(v==0||v>=32)continue;if(v<=3){row[q]=0;continue;}bool close=false;for(int yy=Math.Max(0,y-2);yy<=Math.Min(h-1,y+2)&&!close;yy++)for(int xx=Math.Max(0,x-2);xx<=Math.Min(w-1,x+2);xx++)if(a[yy*w+xx]>=32){close=true;break;}if(!close)row[q]=0;}Marshal.Copy(row,0,p,row.Length);}
  }finally{b.UnlockBits(d);}return b;
 }
 public static int[] Scan(Bitmap b) {
  var d=b.LockBits(new Rectangle(0,0,b.Width,b.Height),ImageLockMode.ReadOnly,PixelFormat.Format32bppArgb);
  try {int clear=0,vis=0,edge=0,l=b.Width,t=b.Height,r=-1,bot=-1;byte[] row=new byte[Math.Abs(d.Stride)];
   for(int y=0;y<b.Height;y++){Marshal.Copy(IntPtr.Add(d.Scan0,y*d.Stride),row,0,row.Length);for(int x=0;x<b.Width;x++){int a=row[x*4+3];if(a==0)clear++;if(a<32)continue;vis++;l=Math.Min(x,l);r=Math.Max(x,r);t=Math.Min(y,t);bot=Math.Max(y,bot);if(x<2||y<2||x>=b.Width-2||y>=b.Height-2)edge++;}}
   return new int[]{clear,vis,edge,l,t,r,bot};
  }finally{b.UnlockBits(d);}
 }
 // A tiny uniform padding prevents interpolation at the output boundary. The
 // independent native-cell check still rejects any actual source clipping.
 public static Bitmap Resize(Bitmap b){var o=new Bitmap(181,181,PixelFormat.Format32bppArgb);double scale=Math.Min(175.0/b.Width,175.0/b.Height);int w=(int)Math.Round(b.Width*scale),h=(int)Math.Round(b.Height*scale);using(var g=Graphics.FromImage(o)){g.Clear(Color.Transparent);g.CompositingMode=CompositingMode.SourceCopy;g.InterpolationMode=InterpolationMode.HighQualityBicubic;g.PixelOffsetMode=PixelOffsetMode.HighQuality;g.DrawImage(b,new Rectangle((181-w)/2,178-h,w,h));}return o;}
 public static Bitmap Fit(Bitmap b,int[] m,int height,int baseline){
  double bw=m[5]-m[3]+1,bh=m[6]-m[4]+1;double scale=Math.Min(height/bh,Math.Min(173.0/bw,173.0/bh));
  int w=(int)Math.Round(b.Width*scale),h=(int)Math.Round(b.Height*scale),x=(181-w)/2,y=(int)Math.Round(baseline-(m[6]+1)*scale);
  x=Math.Max(x,(int)Math.Ceiling(4-m[3]*scale));x=Math.Min(x,(int)Math.Floor(177-(m[5]+1)*scale));y=Math.Max(y,(int)Math.Ceiling(4-m[4]*scale));y=Math.Min(y,(int)Math.Floor(177-(m[6]+1)*scale));
  var o=new Bitmap(181,181,PixelFormat.Format32bppArgb);using(var g=Graphics.FromImage(o)){g.Clear(Color.Transparent);g.CompositingMode=CompositingMode.SourceCopy;g.InterpolationMode=InterpolationMode.HighQualityBicubic;g.PixelOffsetMode=PixelOffsetMode.HighQuality;g.DrawImage(b,new Rectangle(x,y,w,h));}return o;
 }
}
'@ -ReferencedAssemblies @('System.Drawing.Common','System.Drawing.Primitives','System.Private.Windows.GdiPlus','System.Private.Windows.Core','System.Runtime.InteropServices')
$directions=@('down','down-right','right','up-right','up','up-left','left','down-left')
$actions=@('idle','walk','attack','cast','hit','death')
$frames=@();$sheets=@()
function Problems($m,$w,$h){$issues=@();if($m[0]/($w*$h) -lt .20){$issues+='too-little-transparent-area'};if($m[1]/($w*$h) -lt .018){$issues+='empty-or-too-small'};if($m[2] -gt 0){$issues+='content-near-grid-boundary'};return $issues}
foreach($dir in $directions){
 $stem=$dir;if($RetryDirections -contains $dir){$stem="$dir-retry"}
 $src=Join-Path $Root "normalized/atlas/$stem.png";if(!(Test-Path -LiteralPath $src)){$src=Join-Path $Root "atlas/$stem.png"}
 if(!(Test-Path -LiteralPath $src)){$sheets+=@{direction=$dir;status='missing';frames=0;passed=0};continue}
 $sheet=[Drawing.Bitmap]::new($src);$count=0;$passed=0
 try{
  $alpha=[Drawing.Image]::IsAlphaPixelFormat($sheet.PixelFormat)
  for($r=0;$r -lt 6;$r++){for($c=0;$c -lt 4;$c++){
   $x=[int][math]::Floor($c*$sheet.Width/4);$y=[int][math]::Floor($r*$sheet.Height/6)
   $w=[int][math]::Floor(($c+1)*$sheet.Width/4)-$x;$h=[int][math]::Floor(($r+1)*$sheet.Height/6)-$y
   $rect=[Drawing.Rectangle]::new($x,$y,$w,$h);$action=$actions[$r];$n=$c+1;$tile=$sheet.Clone($rect,[Drawing.Imaging.PixelFormat]::Format32bppArgb)
   try{
    $m=[TianchenAtlas]::Scan($tile);$originalRect=@($x,$y,$w,$h)
    # A fully intact pose can lie one pixel from a nominal seam. Expand only
    # into verified empty atlas gutters, never remove an occupied pixel or
    # accept actual clipping. This avoids needless redraw of a complete blade.
    if($m[2] -gt 0 -and $m[3] -ge 1 -and $m[4] -ge 1 -and $m[5] -le $w-2 -and $m[6] -le $h-2){
     $exL=if($m[3] -lt 2){[math]::Min(3,$x)}else{0};$exT=if($m[4] -lt 2){[math]::Min(3,$y)}else{0};$exR=if($m[5] -ge $w-2){[math]::Min(3,$sheet.Width-$x-$w)}else{0};$exB=if($m[6] -ge $h-2){[math]::Min(3,$sheet.Height-$y-$h)}else{0}
     $expanded=[Drawing.Rectangle]::new($x-$exL,$y-$exT,$w+$exL+$exR,$h+$exT+$exB);$candidate=$sheet.Clone($expanded,[Drawing.Imaging.PixelFormat]::Format32bppArgb)
     try{$cm=[TianchenAtlas]::Scan($candidate);if($cm[1] -eq $m[1] -and $cm[2] -eq 0){$tile.Dispose();$tile=$candidate;$candidate=$null;$rect=$expanded;$x=$rect.X;$y=$rect.Y;$w=$rect.Width;$h=$rect.Height;$m=$cm}}finally{if($candidate){$candidate.Dispose()}}
    }
    $problems=@(Problems $m $w $h);if(!$alpha){$problems+='missing-alpha'};if($RejectSheets -contains $dir){$problems+='source-grid-or-direction-needs-redraw'}
    $rawRel="qa-raw/$dir/{0}_{1:D2}.png" -f $action,$n;$raw=Join-Path $Root $rawRel;New-Item -ItemType Directory -Force -Path (Split-Path $raw)|Out-Null;$tile.Save($raw,[Drawing.Imaging.ImageFormat]::Png)
    $outTile=[TianchenAtlas]::Resize($tile)
    try{
     $om=[TianchenAtlas]::Scan($outTile);$problems+=@(Problems $om 181 181);$problems=@($problems|Select-Object -Unique)
     $rel="qa-frames/$dir/{0}_{1:D2}.png" -f $action,$n;$out=Join-Path $Root $rel;New-Item -ItemType Directory -Force -Path (Split-Path $out)|Out-Null;$outTile.Save($out,[Drawing.Imaging.ImageFormat]::Png)
     $ok=$problems.Count -eq 0;if($ok){$passed++};$count++
     $frames+=@{direction=$dir;action=$action;frame=$n;file=$rel;rawFile=$rawRel;source=[IO.Path]::GetFileName($src);originalGridRect=$originalRect;sourceRect=@($x,$y,$w,$h);sourceBounds=@($m[3],$m[4],$m[5],$m[6]);sourceEdgePixels=$m[2];sourceClearRatio=[math]::Round($m[0]/($w*$h),4);pass=$ok;issues=$problems;bounds=@($om[3],$om[4],$om[5],$om[6]);size=@(181,181);sha256=(Get-FileHash -LiteralPath $out -Algorithm SHA256).Hash.ToLowerInvariant()}
    }finally{$outTile.Dispose()}
   }finally{$tile.Dispose()}
  }}
  $sheets+=@{direction=$dir;status='needs-visual-review';frames=$count;passed=$passed;alpha=$alpha;size=@($sheet.Width,$sheet.Height);source=[IO.Path]::GetFileName($src)}
 }finally{$sheet.Dispose()}
}
# Select independent re-drawn 2x2 action sheets only for originally failed
# cells; every replacement is independently checked at source and output size.
function Median($list,$fallback){$a=@($list|Sort-Object);if(!$a.Count){return $fallback};return [int]$a[[math]::Floor($a.Count/2)]}
$repairReview=@()
foreach($f in @($frames|Where-Object{!$_.pass})){
 $stem="$($f.direction)-$($f.action)";$src=Join-Path $Root "repair-sheets/$stem.png";if(!(Test-Path -LiteralPath $src)){continue}
 $b=[Drawing.Bitmap]::new($src)
 try{
  if(![Drawing.Image]::IsAlphaPixelFormat($b.PixelFormat)){continue}
  $i=$f.frame-1;$c=$i%2;$r=[math]::Floor($i/2);$x=[int][math]::Floor($c*$b.Width/2);$y=[int][math]::Floor($r*$b.Height/2);$w=[int][math]::Floor(($c+1)*$b.Width/2)-$x;$h=[int][math]::Floor(($r+1)*$b.Height/2)-$y
  $rect=[Drawing.Rectangle]::new($x,$y,$w,$h);$tile=[TianchenAtlas]::CleanCell($b,$rect)
  try{
   $m=[TianchenAtlas]::Scan($tile);$problems=@(Problems $m $w $h);$review=@{key="$($f.direction)/$($f.action)/$($f.frame)";source="$stem.png";sourceRect=@($x,$y,$w,$h);pass=$false;issues=$problems}
   if(!$problems.Count){
    $other=@($frames|Where-Object{$_.pass -and $_.action -eq $f.action -and $_.frame -eq $f.frame})
    $targetHeight=Median @($other|ForEach-Object{$_.bounds[3]-$_.bounds[1]+1}) 150;$baseline=Median @($other|ForEach-Object{$_.bounds[3]+1}) 170
    $fit=[TianchenAtlas]::Fit($tile,$m,$targetHeight,$baseline)
    try{
     $fm=[TianchenAtlas]::Scan($fit);$review.issues=@(Problems $fm 181 181)
     if(!$review.issues.Count){
      $rel="repair-frames/$($f.direction)/{0}_{1:D2}.png" -f $f.action,$f.frame;$out=Join-Path $Root $rel;New-Item -ItemType Directory -Force -Path (Split-Path $out)|Out-Null;$fit.Save($out,[Drawing.Imaging.ImageFormat]::Png);$hash=(Get-FileHash -LiteralPath $out -Algorithm SHA256).Hash.ToLowerInvariant()
      $f.repair=@{source="$stem.png";sourceRect=@($x,$y,$w,$h);sha256=$hash;originalFile=$f.file;originalIssues=$f.issues};$f.file=$rel;$f.sha256=$hash;$f.pass=$true;$f.issues=@();$f.bounds=@($fm[3],$fm[4],$fm[5],$fm[6]);$review.pass=$true
     }
    }finally{$fit.Dispose()}
   };$repairReview+=$review
  }finally{$tile.Dispose()}
 }finally{$b.Dispose()}
}
foreach($sheet in $sheets){$sheet.passed=@($frames|Where-Object{$_.direction -eq $sheet.direction -and $_.pass}).Count}
$repairReview|ConvertTo-Json -Depth 8|Set-Content -LiteralPath (Join-Path $Root 'repair-review.json') -Encoding utf8
$manifest=[ordered]@{id='tianchen';name=([string][char]0x528D+[char]0x5929+[char]0x8FB0);version='original-direction-keyframe-qa';published=$false;status='qa-preview-only';expectedBody=192;expectedFX=0;bodyFrames=$frames.Count;passedBody=@($frames|Where-Object pass).Count;fxFrames=0;passedFX=0;sheets=$sheets;frames=$frames;effects=@();ultimateEffects=@()}
$manifest|ConvertTo-Json -Depth 9|Set-Content -LiteralPath (Join-Path $Root 'manifest.json') -Encoding utf8
$sheets|ForEach-Object{[pscustomobject]$_}|Format-Table direction,frames,passed,status -AutoSize
Write-Output "Tianchen body: $($manifest.passedBody)/192 mechanical QA passed; $($manifest.bodyFrames) extracted."
