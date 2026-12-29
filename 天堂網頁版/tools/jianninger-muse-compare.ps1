# Read-only inspection of the user-provided MUSE files; outputs local comparison data.
param(
  [string]$Root=(Join-Path $PSScriptRoot '../assets/sword-palace-compare/jianninger'),
  [string]$MuseParent='C:\Users\User\Desktop\新增資料夾'
)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
$dirs=@('down','down-right','right','up-right','up','up-left','left','down-left')
$lookup=[ordered]@{
  idle=@('待機',6);walk=@('行走',8);attack=@('普通攻擊',8)
  cast=@('技能施放',12);hit=@('受擊',4);death=@('死亡',8);effect=@('絕技特效',12)
}
$m1=Join-Path $MuseParent '劍神宮動作素材_第一批/jianshengong-batch1/劍寧兒'
$m2=Join-Path $MuseParent '劍神宮動作素材_第二批/劍寧兒'
$m3=Join-Path $MuseParent '劍神宮動作素材_第二批修復版/劍寧兒'
$out=Join-Path $Root 'compare-muse'
New-Item -ItemType Directory -Force $out | Out-Null
function Get-Frame($version,$action,$dir,$number){
  $title=$lookup[$action][0]
  $n='{0:D2}' -f $number
  if($version -eq 'gpt'){
    if($action -eq 'effect'){return Join-Path $Root "v3/normalized/effect/effect_$n.png"}
    $v=if($action -in @('idle','walk','attack')){'v2'}else{'v3'}
    return Join-Path $Root "$v/normalized/frames/$dir/${action}_$n.png"
  }
  $folder=if($action -in @('idle','walk','attack')){$m1}elseif($version -eq 'original'){$m2}else{$m3}
  $name=if($action -eq 'effect'){"劍寧兒_千里絕冰_$n.png"}else{"劍寧兒_${title}_${dir}_$n.png"}
  return Join-Path $folder "$title/$name"
}
$versions=@()
foreach($version in @('original','repaired','gpt')){
  $actions=@()
  foreach($action in $lookup.Keys){
    $files=@();$missing=@();$size=0L;$alphaCount=0;$rgbCount=0;$shapes=@{};$hashes=@()
    $group=if($action -eq 'effect'){@('none')}else{$dirs}
    foreach($dir in $group){
      for($i=1;$i -le $lookup[$action][1];$i++){
        $path=Get-Frame $version $action $dir $i
        if(-not(Test-Path -LiteralPath $path -PathType Leaf)){$missing+=@("$dir/$i");continue}
        $item=Get-Item -LiteralPath $path;$size+=$item.Length
        $bmp=[Drawing.Bitmap]::new($item.FullName)
        try{
          $shape="$($bmp.Width)x$($bmp.Height)";
          if(-not $shapes.ContainsKey($shape)){$shapes[$shape]=0};$shapes[$shape]++
          if([Drawing.Image]::IsAlphaPixelFormat($bmp.PixelFormat)){$alphaCount++}else{$rgbCount++}
        }finally{$bmp.Dispose()}
        $sha=(Get-FileHash -LiteralPath $item.FullName -Algorithm SHA256).Hash
        $hashes+=$sha
        $uri=if($version -eq 'gpt'){[IO.Path]::GetRelativePath($out,$item.FullName).Replace('\','/')}else{([Uri]::new($item.FullName)).AbsoluteUri}
        $files+=[pscustomobject]@{dir=$dir;number=$i;url=$uri;sha256=$sha}
      }
    }
    $actions+=[pscustomobject]@{id=$action;label=$lookup[$action][0];expected=($group.Count*$lookup[$action][1]);count=$files.Count;missing=$missing;bytes=$size;alphaCount=$alphaCount;nonAlphaCount=$rgbCount;dimensions=$shapes;distinctHashes=@($hashes|Sort-Object -Unique).Count;files=$files}
  }
  $versions+=[pscustomobject]@{id=$version;actions=$actions;count=($actions|Measure-Object count -Sum).Sum;bytes=($actions|Measure-Object bytes -Sum).Sum;alphaCount=($actions|Measure-Object alphaCount -Sum).Sum;nonAlphaCount=($actions|Measure-Object nonAlphaCount -Sum).Sum}
}
$repair=@()
foreach($act in $lookup.Keys){
  $a=$versions[0].actions|Where-Object id -eq $act
  $b=$versions[1].actions|Where-Object id -eq $act
  $pairs=@{};foreach($f in $a.files){$pairs["$($f.dir)/$($f.number)"]=$f.sha256}
  $changed=@($b.files|Where-Object {$pairs["$($_.dir)/$($_.number)"] -ne $_.sha256})
  $repair+=[pscustomobject]@{id=$act;compared=$b.count;changed=$changed.Count;changedKeys=@($changed|ForEach-Object {"$($_.dir)/$($_.number)"})}
}
$report=[pscustomobject]@{generatedAt=(Get-Date -Format o);directions=$dirs;versions=$versions;repair=$repair;note='MUSE sources are not modified. SHA-256 equality is byte equivalence, not visual equivalence. Alpha channel detection is not a visual pass.'}
$json=$report|ConvertTo-Json -Depth 10
$json|Set-Content -LiteralPath (Join-Path $out 'comparison.json') -Encoding utf8
('window.COMPARISON = '+$json+';')|Set-Content -LiteralPath (Join-Path $out 'comparison-data.js') -Encoding utf8
foreach($v in $versions){
  Write-Output $v.id
  $v.actions|Select-Object id,count,expected,alphaCount,nonAlphaCount,distinctHashes,@{N='MiB';E={[math]::Round($_.bytes/1MB,2)}}|Format-Table
}
$repair|Select-Object id,compared,changed|Format-Table
