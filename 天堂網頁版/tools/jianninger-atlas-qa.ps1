# Validate the new 劍寧兒 comparison atlas without modifying MUSE source images.
# Each direction: 4x6 grid, idle 6 + two empty cells, walk 8, attack 8.
param(
  [string]$AtlasDirectory = (Join-Path $PSScriptRoot '../assets/sword-palace-compare/jianninger/atlas'),
  [string]$OutputDirectory = (Join-Path $PSScriptRoot '../assets/sword-palace-compare/jianninger/frames')
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition @'
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;
public static class JNAtlasQA {
  public static int[] Count(Bitmap bmp, Rectangle rect) {
    using (Bitmap tile = bmp.Clone(rect, PixelFormat.Format32bppArgb)) {
      BitmapData data=tile.LockBits(new Rectangle(0,0,tile.Width,tile.Height),
        ImageLockMode.ReadOnly,PixelFormat.Format32bppArgb);
      try {
        int stride=Math.Abs(data.Stride);
        byte[] row=new byte[stride];
        int pixels=0, clear=0, left=tile.Width, top=tile.Height, right=-1, bottom=-1;
        for(int y=0;y<tile.Height;y++) {
          Marshal.Copy(IntPtr.Add(data.Scan0,y*data.Stride),row,0,stride);
          for(int x=0;x<tile.Width;x++) {
            byte a=row[x*4+3];
            if(a==0)clear++;
            if(a<64)continue;
            pixels++;
            if(x<left)left=x; if(x>right)right=x;
            if(y<top)top=y; if(y>bottom)bottom=y;
          }
        }
        return new int[]{pixels,clear,left,top,right,bottom};
      } finally {tile.UnlockBits(data);}
    }
  }
}
'@ -ReferencedAssemblies @('System.Drawing.Common','System.Drawing.Primitives','System.Private.Windows.GdiPlus','System.Private.Windows.Core','System.Runtime.InteropServices') -ErrorAction Stop

$directions=@('down','down-right','right','up-right','up','up-left','left','down-left')
$results=@()
foreach($dir in $directions){
  $source=Join-Path $AtlasDirectory ($dir+'.png')
  if(-not (Test-Path -LiteralPath $source)){
    $results+= [pscustomobject]@{direction=$dir;status='missing';acceptedFrames=0;issues=@('尚缺圖集')}
    continue
  }
  $bitmap=[Drawing.Bitmap]::new($source)
  $errors=@()
  $cells=@()
  try {
    $hasAlpha=[Drawing.Image]::IsAlphaPixelFormat($bitmap.PixelFormat)
    if(-not $hasAlpha){$errors+='圖集不是透明 Alpha PNG'}
    for($i=0;$i -lt 24;$i++){
      $row=[math]::Floor($i/4)
      $column=$i%4
      $x=[int][math]::Floor($column*$bitmap.Width/4)
      $y=[int][math]::Floor($row*$bitmap.Height/6)
      $w=[int][math]::Floor(($column+1)*$bitmap.Width/4)-$x
      $h=[int][math]::Floor(($row+1)*$bitmap.Height/6)-$y
      $bounds=[Drawing.Rectangle]::new($x,$y,$w,$h)
      $stats=[JNAtlasQA]::Count($bitmap,$bounds)
      $empty=($i -eq 6 -or $i -eq 7)
      $coverage=$stats[0]/($w*$h)
      $item=[pscustomobject]@{index=$i;row=$row;column=$column;bounds=$bounds;occupied=[math]::Round($coverage,4);alphaClear=$stats[1];contentBounds=@($stats[2],$stats[3],$stats[4],$stats[5]);empty=$empty}
      $cells+=$item
      if($empty){if($coverage -gt .005){$errors+="第 $($i+1) 格原應為空白，卻有內容"};continue}
      if($coverage -lt .03){$errors+="第 $($i+1) 格角色缺失或太小";continue}
      if($stats[1] -lt .08*$w*$h){$errors+="第 $($i+1) 格沒有足夠透明區域"}
      if($stats[2] -lt 2 -or $stats[3] -lt 2 -or $stats[4] -gt ($w-3) -or $stats[5] -gt ($h-3)){$errors+="第 $($i+1) 格內容碰格線，可能裁切或和相鄰幀重疊"}
    }
    $accepted=0
    # Only export mechanically valid whole-direction sheets; visual consistency still
    # requires playback review. Never pad, invent or silently replace missing poses.
    if($errors.Count -eq 0){
      $target=Join-Path $OutputDirectory $dir
      New-Item -ItemType Directory -Path $target -Force | Out-Null
      foreach($cell in $cells){
        if($cell.empty){continue}
        $i=$cell.index
        if($i -lt 6){$action='idle';$frame=$i+1}
        elseif($i -lt 16){$action='walk';$frame=$i-7}
        else{$action='attack';$frame=$i-15}
        $tile=$bitmap.Clone($cell.bounds,[Drawing.Imaging.PixelFormat]::Format32bppArgb)
        try{$tile.Save((Join-Path $target ("{0}_{1:D2}.png" -f $action,$frame)),[Drawing.Imaging.ImageFormat]::Png);$accepted++}
        finally{$tile.Dispose()}
      }
    }
    $results+=[pscustomobject]@{direction=$dir;status=$(if($errors.Count){'reject'}else{'geometry_pass_visual_review_required'});size="$($bitmap.Width)x$($bitmap.Height)";alpha=$hasAlpha;acceptedFrames=$accepted;issues=$errors;cells=$cells}
  } finally {$bitmap.Dispose()}
}
$report=[pscustomobject]@{directions=$results;totalGeometryPassedFrames=($results|Measure-Object acceptedFrames -Sum).Sum}
$report | ConvertTo-Json -Depth 8
