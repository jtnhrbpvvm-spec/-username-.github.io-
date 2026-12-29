# Split a 4x4 VFX atlas (12 populated cells) without resampling;
# use equal-size transparent-padded output for an uneven one-pixel grid.
param([string]$Root=(Join-Path $PSScriptRoot '../assets/sword-palace-compare/jianninger/v3'),[string]$Source='effect')
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
$path=Join-Path $Root "normalized/atlas/$Source.png"
if(-not (Test-Path -LiteralPath $path)){throw "Missing normalized atlas: $path"}
$b=[Drawing.Bitmap]::new($path)
$out=Join-Path $Root 'normalized/effect'
$rows=@()
try{
  $w=[int][math]::Ceiling($b.Width/4);$h=[int][math]::Ceiling($b.Height/4)
  for($i=0;$i -lt 16;$i++){
    $c=$i%4;$r=[int][math]::Floor($i/4)
    $x=[int][math]::Floor($c*$b.Width/4);$y=[int][math]::Floor($r*$b.Height/4)
    $cw=[int][math]::Floor(($c+1)*$b.Width/4)-$x;$ch=[int][math]::Floor(($r+1)*$b.Height/4)-$y
    $tile=$b.Clone([Drawing.Rectangle]::new($x,$y,$cw,$ch),[Drawing.Imaging.PixelFormat]::Format32bppArgb)
    try{
      $clear=0;$vis=0;$edge=0;$near=0
      $d=$tile.LockBits([Drawing.Rectangle]::new(0,0,$cw,$ch),[Drawing.Imaging.ImageLockMode]::ReadOnly,[Drawing.Imaging.PixelFormat]::Format32bppArgb)
      try{
        $raw=[byte[]]::new([math]::Abs($d.Stride)*$ch);[Runtime.InteropServices.Marshal]::Copy($d.Scan0,$raw,0,$raw.Length)
        for($j=0;$j -lt $ch;$j++){for($k=0;$k -lt $cw;$k++){
          $a=$raw[$j*$d.Stride+$k*4+3];if($a -eq 0){$clear++}
          if($a -ge 4 -and ($j -lt 2 -or $k -lt 2 -or $j -ge $ch-2 -or $k -ge $cw-2)){$edge++}
          if($a -ge 32){$vis++;if($j -lt 5 -or $k -lt 5 -or $j -ge $ch-5 -or $k -ge $cw-5){$near++}}
        }}
      }finally{$tile.UnlockBits($d)}
      $area=$cw*$ch
      $pass=if($i -lt 12){$vis -gt 10 -and $clear/$area -ge .35 -and $edge -eq 0 -and $near -eq 0}else{$vis/$area -lt .001 -and $clear/$area -ge .995}
      $rows+=[pscustomobject]@{index=$i+1;expectedEmpty=($i -ge 12);pass=$pass;clearFraction=[math]::Round($clear/$area,4);visiblePixels=$vis;edgePixels=$edge;nearEdgePixels=$near}
    }finally{$tile.Dispose()}
  }
  $valid=@($rows|Where-Object {-not $_.pass}).Count -eq 0
  if($valid){
    New-Item -ItemType Directory -Force $out|Out-Null
    for($i=0;$i -lt 12;$i++){
      $c=$i%4;$r=[int][math]::Floor($i/4)
      $x=[int][math]::Floor($c*$b.Width/4);$y=[int][math]::Floor($r*$b.Height/4)
      $cw=[int][math]::Floor(($c+1)*$b.Width/4)-$x;$ch=[int][math]::Floor(($r+1)*$b.Height/4)-$y
      $tile=$b.Clone([Drawing.Rectangle]::new($x,$y,$cw,$ch),[Drawing.Imaging.PixelFormat]::Format32bppArgb)
      $dest=[Drawing.Bitmap]::new($w,$h,[Drawing.Imaging.PixelFormat]::Format32bppArgb)
      $g=[Drawing.Graphics]::FromImage($dest)
      try{$g.CompositingMode=[Drawing.Drawing2D.CompositingMode]::SourceCopy;$g.DrawImageUnscaled($tile,0,0);$dest.Save((Join-Path $out ('effect_{0:D2}.png' -f ($i+1))),[Drawing.Imaging.ImageFormat]::Png)}finally{$g.Dispose();$tile.Dispose();$dest.Dispose()}
    }
  }
  [pscustomobject]@{source=$Source;atlasWidth=$b.Width;atlasHeight=$b.Height;outputWidth=$w;outputHeight=$h;passed=$valid;exported=$(if($valid){12}else{0});cells=$rows}|ConvertTo-Json -Depth 5|Set-Content -LiteralPath (Join-Path $Root "normalized/effect-$Source-qa.json") -Encoding utf8
  $rows|Format-Table
  "Passed: $valid"
}finally{$b.Dispose()}
