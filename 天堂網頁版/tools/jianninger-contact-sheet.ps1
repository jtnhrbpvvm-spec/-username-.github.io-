# Composite generated frames onto contrasting QA backgrounds without editing source files.
param([string]$Root=(Join-Path $PSScriptRoot '../assets/sword-palace-compare/jianninger/v2/normalized'))
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
$dirs=@('down','down-right','right','up-right','up','up-left','left','down-left')
$cells=@(0,10,19,20)
$tile=184;$head=26;$board=[Drawing.Bitmap]::new($tile*$dirs.Count,($tile+$head)*$cells.Count)
$g=[Drawing.Graphics]::FromImage($board)
$font=[Drawing.Font]::new('Arial',11,[Drawing.FontStyle]::Bold)
try {
  $g.Clear([Drawing.Color]::FromArgb(20,32,42));$g.InterpolationMode=[Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  for($r=0;$r -lt $cells.Count;$r++){
    for($c=0;$c -lt $dirs.Count;$c++){
      $dir=$dirs[$c];$file=Join-Path $Root "atlas/$dir.png";$cell=$cells[$r];$x=$c*$tile;$y=$r*($tile+$head)
      $color=if($r%2 -eq 0){[Drawing.Color]::FromArgb(52,74,55)}else{[Drawing.Color]::FromArgb(223,216,208)}
      $brush=[Drawing.SolidBrush]::new($color);try{$g.FillRectangle($brush,$x,$y+$head,$tile,$tile)}finally{$brush.Dispose()}
      $g.DrawString("$dir / $cell",$font,[Drawing.Brushes]::White,$x+6,$y+3)
      if(-not(Test-Path -LiteralPath $file)){continue}
      $bmp=[Drawing.Bitmap]::new($file)
      try{$w=$bmp.Width/4;$h=$bmp.Height/6;$sx=($cell%4)*$w;$sy=[math]::Floor($cell/4)*$h;$src=[Drawing.Rectangle]::new($sx,$sy,$w,$h);$dst=[Drawing.Rectangle]::new($x,$y+$head,$tile,$tile);$g.DrawImage($bmp,$dst,$src,[Drawing.GraphicsUnit]::Pixel)}finally{$bmp.Dispose()}
    }
  }
  $board.Save((Join-Path $Root 'qa-contact-sheet.png'),[Drawing.Imaging.ImageFormat]::Png)
}finally{$font.Dispose();$g.Dispose();$board.Dispose()}
