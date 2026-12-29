# Strict technical validation; no generated pixels are redrawn or invented.
param(
  [string]$Root = (Join-Path $PSScriptRoot '../assets/sword-palace-compare/jianninger/v2'),
  [ValidateSet('base','extended')][string]$Layout = 'base'
)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition @'
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;
public static class JNStrictQA {
  public static int[] Measure(Bitmap source, Rectangle rect) {
    using (Bitmap tile=source.Clone(rect,PixelFormat.Format32bppArgb)) {
      var data=tile.LockBits(new Rectangle(0,0,tile.Width,tile.Height),ImageLockMode.ReadOnly,PixelFormat.Format32bppArgb);
      try {
        int stride=Math.Abs(data.Stride),w=tile.Width,h=tile.Height;
        byte[] row=new byte[stride];
        int opaque=0,clear=0,visible=0,edge=0,left=w,top=h,right=-1,bottom=-1,nearEdge=0;
        for (int y=0;y<h;y++) {
          Marshal.Copy(IntPtr.Add(data.Scan0,y*data.Stride),row,0,stride);
          for (int x=0;x<w;x++) {
            int a=row[x*4+3];
            if (a==0)clear++;
            if (a>=240)opaque++;
            if (a>=4 && (x<2||y<2||x>=w-2||y>=h-2))edge++;
            if (a<32)continue;
            visible++;
            if(x<left)left=x; if(x>right)right=x; if(y<top)top=y; if(y>bottom)bottom=y;
            if (x<5||y<5||x>=w-5||y>=h-5)nearEdge++;
          }
        }
        return new int[]{opaque,clear,visible,edge,left,top,right,bottom,nearEdge};
      } finally {tile.UnlockBits(data);}
    }
  }
  public static double Difference(Bitmap source, Rectangle a, Rectangle b) {
    // Premultiplied-color difference ignores hidden RGB in transparent pixels.
    if(a.Width!=b.Width||a.Height!=b.Height)return -1;
    using(Bitmap x=source.Clone(a,PixelFormat.Format32bppArgb))
    using(Bitmap y=source.Clone(b,PixelFormat.Format32bppArgb)) {
      var xd=x.LockBits(new Rectangle(0,0,x.Width,x.Height),ImageLockMode.ReadOnly,PixelFormat.Format32bppArgb);
      var yd=y.LockBits(new Rectangle(0,0,y.Width,y.Height),ImageLockMode.ReadOnly,PixelFormat.Format32bppArgb);
      try {
        var p=new byte[Math.Abs(xd.Stride)];var q=new byte[Math.Abs(yd.Stride)];double sum=0;int n=0;
        for(int j=0;j<x.Height;j++) {
          Marshal.Copy(IntPtr.Add(xd.Scan0,j*xd.Stride),p,0,p.Length);
          Marshal.Copy(IntPtr.Add(yd.Scan0,j*yd.Stride),q,0,q.Length);
          for(int i=0;i<x.Width;i++) {int k=i*4,pa=p[k+3],qa=q[k+3];if(pa<4&&qa<4)continue;n++;
            sum+=Math.Abs(pa-qa)/255.0;
            for(int c=0;c<3;c++)sum+=Math.Abs(p[k+c]*pa-q[k+c]*qa)/65025.0;
          }
        }
        return n==0?0:sum/(n*4);
      } finally{x.UnlockBits(xd);y.UnlockBits(yd);}
    }
  }
}
'@ -ReferencedAssemblies @('System.Drawing.Common','System.Drawing.Primitives','System.Private.Windows.GdiPlus','System.Private.Windows.Core','System.Runtime.InteropServices')
$dirs=@('down','down-right','right','up-right','up','up-left','left','down-left')
$groups=if($Layout -eq 'extended'){[ordered]@{cast=@(0..11);hit=@(12..15);death=@(16..23)}}else{[ordered]@{idle=@(0,1,2,3,4,5);walk=@(8,9,10,11,12,13,14,15);attack=@(16,17,18,19,20,21,22,23)}}
$target=8*($groups.Values | ForEach-Object {$_.Count} | Measure-Object -Sum).Sum
$results=@()
foreach($dir in $dirs){
  $path=Join-Path $Root "atlas/$dir.png"
  if(-not(Test-Path -LiteralPath $path)){$results+=[pscustomobject]@{direction=$dir;status='missing';passedFrames=0;exportedFrames=0;issues=@('Missing atlas');motion=@();cells=@()};continue}
  $bmp=[Drawing.Bitmap]::new($path)
  try {
    $alpha=[Drawing.Image]::IsAlphaPixelFormat($bmp.PixelFormat)
    $issues=@();$cells=@();$motion=@();$passed=0;$exported=0
    if(-not $alpha){$issues+='No alpha channel'}
    if($bmp.Width%4 -ne 0 -or $bmp.Height%6 -ne 0){$issues+='Atlas dimensions are not exactly divisible into 4x6 cells'}
    for($i=0;$i -lt 24;$i++){
      $r=[math]::Floor($i/4);$c=$i%4
      $x=[int][math]::Floor($c*$bmp.Width/4);$y=[int][math]::Floor($r*$bmp.Height/6)
      $w=[int][math]::Floor(($c+1)*$bmp.Width/4)-$x;$h=[int][math]::Floor(($r+1)*$bmp.Height/6)-$y
      $rect=[Drawing.Rectangle]::new($x,$y,$w,$h);$m=[JNStrictQA]::Measure($bmp,$rect);$area=$w*$h
      $empty=$Layout -eq 'base' -and $i -in @(6,7);$errors=@()
      if($empty){if($m[2]/$area -gt .001 -or $m[1]/$area -lt .995){$errors+='Unexpected content in empty cell'}}
      else {
        if(-not $alpha){$errors+='No alpha channel'}
        if($m[0]/$area -lt .015){$errors+='Missing opaque character'}
        if($m[1]/$area -lt .35){$errors+='Insufficient fully transparent area'}
        if($m[3] -gt 0){$errors+='Nontransparent pixels on cell border'}
        if($m[8] -gt 0){$errors+='Visible content within 5 pixels of cell border'}
        if($errors.Count -eq 0){$passed++}
      }
      foreach($e in $errors){$issues+="Cell $($i+1): $e"}
      $cells+=[pscustomobject]@{index=$i;rect=$rect;empty=$empty;pass=($errors.Count -eq 0);clearFraction=[math]::Round($m[1]/$area,4);visibleFraction=[math]::Round($m[2]/$area,4);opaqueFraction=[math]::Round($m[0]/$area,4);edgePixels=$m[3];nearEdgePixels=$m[8];contentBounds=@($m[4],$m[5],$m[6],$m[7]);issues=$errors}
    }
    foreach($g in $groups.GetEnumerator()){
      $seq=$g.Value;$delta=@();
      $transitionCount=if($g.Key -in @('idle','walk')){$seq.Count}else{$seq.Count-1}
      for($j=0;$j -lt $transitionCount;$j++){$a=$cells[$seq[$j]].rect;$b=$cells[$seq[($j+1)%$seq.Count]].rect;$delta+=[math]::Round([JNStrictQA]::Difference($bmp,$a,$b),5)}
      $motion+=[pscustomobject]@{action=$g.Key;adjacentDifferences=$delta;nearDuplicateTransitions=@($delta|Where-Object {$_ -ge 0 -and $_ -lt .003}).Count;warning='Pixel differences do not validate anatomy, handedness, foot placement or direction.'}
    }
    # Whole-direction export only after all 24 cells pass strict alpha/geometry checks.
    # This is NOT a guarantee of visual or animation quality.
    if($issues.Count -eq 0){
      $folder=Join-Path $Root "frames/$dir";New-Item -ItemType Directory -Force -Path $folder|Out-Null
      foreach($g in $groups.GetEnumerator()){
        for($j=0;$j -lt $g.Value.Count;$j++){
          $tile=$bmp.Clone($cells[$g.Value[$j]].rect,[Drawing.Imaging.PixelFormat]::Format32bppArgb)
          try{$tile.Save((Join-Path $folder ('{0}_{1:D2}.png' -f $g.Key,($j+1))),[Drawing.Imaging.ImageFormat]::Png);$exported++}finally{$tile.Dispose()}
        }
      }
    }
    $results+=[pscustomobject]@{direction=$dir;status=$(if($issues.Count){'reject'}else{'geometry_pass_visual_review_required'});width=$bmp.Width;height=$bmp.Height;alpha=$alpha;passedFrames=$passed;exportedFrames=$exported;issues=$issues;motion=$motion;cells=$cells}
  }finally{$bmp.Dispose()}
}
$report=[pscustomobject]@{directions=$results;totalPassedIndividualFrames=($results|Measure-Object passedFrames -Sum).Sum;totalExportedFrames=($results|Measure-Object exportedFrames -Sum).Sum}
$json=$report|ConvertTo-Json -Depth 9
$json|Set-Content -LiteralPath (Join-Path $Root 'qa.json') -Encoding utf8
('window.JN_QA = '+$json+';')|Set-Content -LiteralPath (Join-Path $Root 'qa-data.js') -Encoding utf8
$report.directions | Select-Object direction,status,passedFrames,exportedFrames,@{N='issues';E={$_.issues.Count}} | Format-Table -AutoSize
Write-Output "Individual frames passed: $($report.totalPassedIndividualFrames) / $target; exported after complete-direction QA: $($report.totalExportedFrames) / $target"
