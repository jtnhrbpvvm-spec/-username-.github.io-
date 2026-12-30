# Prepare actual replacement keyframes from the separately re-generated sprite sheets.
# The original atlases and passing keyframes are never modified.
param([string]$Root=(Join-Path $PSScriptRoot '../assets/sword-palace-compare/new-cast'))
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition @'
using System;using System.Drawing;using System.Drawing.Imaging;using System.Drawing.Drawing2D;using System.Runtime.InteropServices;
public static class PalaceRepair {
 public static int[] Measure(Bitmap b) {
  var d=b.LockBits(new Rectangle(0,0,b.Width,b.Height),ImageLockMode.ReadOnly,PixelFormat.Format32bppArgb);
  try {
   int clear=0,visible=0,edge=0,l=b.Width,t=b.Height,r=-1,bot=-1,solid=0;
   byte[] row=new byte[Math.Abs(d.Stride)];
   for(int y=0;y<b.Height;y++){Marshal.Copy(IntPtr.Add(d.Scan0,y*d.Stride),row,0,row.Length);for(int x=0;x<b.Width;x++){
    int a=row[x*4+3];if(a==0)clear++;if(a>=240)solid++;if(a<32)continue;
    visible++;l=Math.Min(x,l);r=Math.Max(x,r);t=Math.Min(y,t);bot=Math.Max(y,bot);
    if(x<2||y<2||x>=b.Width-2||y>=b.Height-2)edge++;
   }}
   return new int[]{clear,visible,solid,edge,l,t,r,bot};
  }finally{b.UnlockBits(d);}
 }
 // Same low-alpha residue policy as the previous texture importer. Never hide
 // strong visible pixels or delete material to manufacture a passing boundary.
 public static Bitmap Tile(Bitmap image,Rectangle rect) {
  var b=image.Clone(rect,PixelFormat.Format32bppArgb);
  var d=b.LockBits(new Rectangle(0,0,b.Width,b.Height),ImageLockMode.ReadWrite,PixelFormat.Format32bppArgb);
  try{
   int w=b.Width,h=b.Height;byte[] a=new byte[w*h],row=new byte[Math.Abs(d.Stride)];
   for(int y=0;y<h;y++){Marshal.Copy(IntPtr.Add(d.Scan0,y*d.Stride),row,0,row.Length);for(int x=0;x<w;x++)a[y*w+x]=row[x*4+3];}
   for(int y=0;y<h;y++){IntPtr p=IntPtr.Add(d.Scan0,y*d.Stride);Marshal.Copy(p,row,0,row.Length);
    for(int x=0;x<w;x++){int q=x*4+3;int v=a[y*w+x];if(v==0||v>=32)continue;if(v<=3){row[q]=0;continue;}
     bool close=false;for(int yy=Math.Max(0,y-2);yy<=Math.Min(h-1,y+2)&&!close;yy++)for(int xx=Math.Max(0,x-2);xx<=Math.Min(w-1,x+2);xx++)if(a[yy*w+xx]>=32){close=true;break;}
     if(!close)row[q]=0;
    }Marshal.Copy(row,0,p,row.Length);
   }
  }finally{b.UnlockBits(d);}return b;
 }
 public static Bitmap Fit(Bitmap tile,int[] m,int targetHeight,int baseline){
  // Fit only a source that already passes the native-size cell QA. Maintain
  // proportions, use the source-cell center for X, and the prior pose baseline for Y.
  int size=181,pad=4;double w=m[6]-m[4]+1,h=m[7]-m[5]+1;
  double scale=Math.Min(targetHeight/h,Math.Min((size-2*pad)/w,(size-2*pad)/h));
  if(!Double.IsFinite(scale)||scale<=0)throw new ArgumentException("empty source");
  int dw=(int)Math.Round(tile.Width*scale),dh=(int)Math.Round(tile.Height*scale);
  int x=(int)Math.Round((size-dw)/2.0),y=(int)Math.Round(baseline-(m[7]+1)*scale);
  x=Math.Max(x,(int)Math.Ceiling(pad-m[4]*scale));x=Math.Min(x,(int)Math.Floor(size-pad-(m[6]+1)*scale));
  y=Math.Max(y,(int)Math.Ceiling(pad-m[5]*scale));y=Math.Min(y,(int)Math.Floor(size-pad-(m[7]+1)*scale));
  var b=new Bitmap(size,size,PixelFormat.Format32bppArgb);
  using(var g=Graphics.FromImage(b)){g.Clear(Color.Transparent);g.CompositingMode=CompositingMode.SourceCopy;g.InterpolationMode=InterpolationMode.HighQualityBicubic;g.PixelOffsetMode=PixelOffsetMode.HighQuality;g.DrawImage(tile,new Rectangle(x,y,dw,dh));}
  return b;
 }
}
'@ -ReferencedAssemblies @('System.Drawing.Common','System.Drawing.Primitives','System.Private.Windows.GdiPlus','System.Private.Windows.Core','System.Runtime.InteropServices')
# Rows were visually checked against the requested direction/actions. null = not
# suitable (wrong facing or action); never use those candidates as replacements.
$plan=[ordered]@{
 yinfeng=@(
  @{sheet='idle-walk';rows=@('down-right/idle','down-right/walk','down/idle','down/walk')},
  @{sheet='attack-cast';rows=@('down-right/attack','down/attack','down-right/cast','right/attack','up-right/attack')}
 )
 huangfu=@(
  @{sheet='cardinal-attack';rows=@('down/attack','right/attack','up/attack','left/attack')},
  @{sheet='diagonal-attack';rows=@('down-right/attack','up-right/attack','up-left/attack','down-left/attack')},
  @{sheet='south-other';rows=@('down-right/idle','down-right/cast','down-right/hit','down/hit','down-right/death','down/death')},
  @{sheet='other';rows=@('up/cast',$null,$null)},
  @{sheet='west-other';rows=@('left/cast','down-left/death')},
  @{sheet='last-three';rows=@('left/attack','down-right/attack');cols=2;frames=@(@(2,3),@(4,4))}
 )
 situ=@(
  @{sheet='combat';rows=@('down-right/attack','down-right/cast','right/attack','up-right/attack','up-left/attack','left/attack')}
 )
}
function Median($list,$fallback){$a=@($list|Sort-Object);if(!$a.Count){return $fallback};return [int]$a[[math]::Floor($a.Count/2)]}
function Problems($m,$w,$h){
 $issues=@();if($m[0]/($w*$h) -lt .20){$issues+='too-little-transparent-area'};if($m[1]/($w*$h) -lt .018){$issues+='empty-or-too-small'};if($m[3] -gt 0){$issues+='content-near-grid-boundary'};return $issues
}
foreach($id in $plan.Keys){
 $dir=Join-Path $Root $id;$manifest=Get-Content -LiteralPath (Join-Path $dir 'manifest.json') -Raw|ConvertFrom-Json
 $failed=@($manifest.frames|Where-Object{!$_.pass -or $_.repair})
 $good=@($manifest.frames|Where-Object{$_.pass -and !$_.repair})
 $done=@{};$review=@()
 foreach($entry in $plan[$id]){
  $source=Join-Path $dir ('repair-sheets/'+$entry.sheet+'.png');if(!(Test-Path -LiteralPath $source)){continue}
  $sheet=[Drawing.Bitmap]::new($source)
  try{
   if(![Drawing.Image]::IsAlphaPixelFormat($sheet.PixelFormat)){throw "Source lacks alpha: $source"}
   $rows=$entry.rows.Count;$cols=4;if($entry.cols){$cols=$entry.cols}
   for($r=0;$r -lt $rows;$r++){
    if(!$entry.rows[$r]){continue}
    $direction,$action=$entry.rows[$r].Split('/')
    for($c=0;$c -lt $cols;$c++){
     $n=$c+1;if($entry.frames){$n=$entry.frames[$r][$c]};$target=$failed|Where-Object{$_.direction -eq $direction -and $_.action -eq $action -and $_.frame -eq $n}|Select-Object -First 1
     if(!$target){continue}
     $key="$direction/$action/$n";if($done.ContainsKey($key)){continue}
     $x=[int][math]::Floor($c*$sheet.Width/$cols);$y=[int][math]::Floor($r*$sheet.Height/$rows)
     $w=[int][math]::Floor(($c+1)*$sheet.Width/$cols)-$x;$h=[int][math]::Floor(($r+1)*$sheet.Height/$rows)-$y
     $rect=[Drawing.Rectangle]::new($x,$y,$w,$h);$tile=[PalaceRepair]::Tile($sheet,$rect)
     try{
      $m=[PalaceRepair]::Measure($tile);$problems=@(Problems $m $w $h)
      $record=[ordered]@{direction=$direction;action=$action;frame=$n;sheet=$entry.sheet;sourceRect=@($x,$y,$w,$h);sourceBounds=@($m[4],$m[5],$m[6],$m[7]);sourceClearRatio=[math]::Round($m[0]/($w*$h),4);sourceEdgePixels=$m[3];pass=$false;issues=$problems}
      if($problems.Count -eq 0){
       $comparables=@($good|Where-Object{$_.action -eq $action -and $_.frame -eq $n})
       $height=Median @($comparables|ForEach-Object{$_.bounds[3]-$_.bounds[1]+1}) 145
       $bottom=Median @($comparables|ForEach-Object{$_.bounds[3]+1}) 170
       $candidate=[PalaceRepair]::Fit($tile,$m,$height,$bottom)
       try{
        $cm=[PalaceRepair]::Measure($candidate);$record.issues=@(Problems $cm 181 181)
        if($record.issues.Count -eq 0){
         $rel="repair-frames/$direction/{0}_{1:D2}.png" -f $action,$n;$out=Join-Path $dir $rel
         New-Item -ItemType Directory -Force -Path (Split-Path $out)|Out-Null
         $candidate.Save($out,[Drawing.Imaging.ImageFormat]::Png)
         $record.pass=$true;$record.file=$rel;$record.sha256=(Get-FileHash -Algorithm SHA256 -LiteralPath $out).Hash.ToLowerInvariant()
         $record.bounds=@($cm[4],$cm[5],$cm[6],$cm[7]);$record.size=@(181,181);$done[$key]=$record
        }
       }finally{$candidate.Dispose()}
      };$review+=$record
     }finally{$tile.Dispose()}
    }
   }
  }finally{$sheet.Dispose()}
 }
 $report=[ordered]@{id=$id;status='local-repair-mechanical-qa-only';expectedRepairs=$failed.Count;passedRepairs=$done.Count;repairs=@($done.Values|Sort-Object direction,action,frame);review=$review}
 $report|ConvertTo-Json -Depth 12|Set-Content -LiteralPath (Join-Path $dir 'repair-index.json') -Encoding utf8
 Write-Output "$id : $($done.Count)/$($failed.Count) repair candidates passed"
}
