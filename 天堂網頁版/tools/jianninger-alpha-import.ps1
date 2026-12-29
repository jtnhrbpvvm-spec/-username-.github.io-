# PNG texture import: discard nearly invisible alpha quantization residue.
# Original imagegen PNGs remain unchanged. No cropping, resizing, recoloring,
# reconstruction, mirroring, pose alteration or opaque background selection.
# Optional halo trim removes weak alpha (<32) only where no stronger alpha
# exists within 2 pixels. It does not alter any color or alpha >=32.
param([string]$Root=(Join-Path $PSScriptRoot '../assets/sword-palace-compare/jianninger/v2'),[ValidateRange(0,3)][int]$MaxResidualAlpha=3,[switch]$TrimHalo,[string[]]$Directions=@('down','down-right','right','up-right','up','up-left','left','down-left'))
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition @'
using System;using System.Drawing;using System.Drawing.Imaging;using System.Runtime.InteropServices;
public static class JNTextureImport {
  public static int[] Normalize(string source,string destination,int maxAlpha,bool trimHalo) {
    using(var b=new Bitmap(source)) {
      if(!Image.IsAlphaPixelFormat(b.PixelFormat))throw new InvalidOperationException("Source lacks alpha");
      using(var clone=b.Clone(new Rectangle(0,0,b.Width,b.Height),PixelFormat.Format32bppArgb)) {
        var d=clone.LockBits(new Rectangle(0,0,clone.Width,clone.Height),ImageLockMode.ReadWrite,PixelFormat.Format32bppArgb);
        int count=0,halo=0;
        try {var row=new byte[Math.Abs(d.Stride)];int w=clone.Width,h=clone.Height;byte[] alpha=new byte[w*h];
        for(int y=0;y<h;y++){Marshal.Copy(IntPtr.Add(d.Scan0,y*d.Stride),row,0,row.Length);for(int x=0;x<w;x++)alpha[y*w+x]=row[x*4+3];}
        for(int y=0;y<h;y++){
          IntPtr p=IntPtr.Add(d.Scan0,y*d.Stride);Marshal.Copy(p,row,0,row.Length);
          for(int x=0;x<w;x++){int q=x*4+3;byte a=row[q];
            if(a>0&&a<=maxAlpha){row[q]=0;count++;continue;}
            if(trimHalo&&a>maxAlpha&&a<32){bool close=false;
              for(int yy=Math.Max(0,y-2);yy<=Math.Min(h-1,y+2)&&!close;yy++)for(int xx=Math.Max(0,x-2);xx<=Math.Min(w-1,x+2);xx++){if(alpha[yy*w+xx]>=32){close=true;break;}}
              if(!close){row[q]=0;halo++;}
            }
          }
          Marshal.Copy(row,0,p,row.Length);
        }}finally{clone.UnlockBits(d);}
        clone.Save(destination,ImageFormat.Png);return new int[]{count,halo};
      }
    }
  }
}
'@ -ReferencedAssemblies @('System.Drawing.Common','System.Drawing.Primitives','System.Private.Windows.GdiPlus','System.Private.Windows.Core','System.Runtime.InteropServices')
$output=Join-Path $Root 'normalized/atlas';New-Item -ItemType Directory -Force -Path $output|Out-Null
$results=@()
foreach($dir in $Directions){
  $source=Join-Path $Root "atlas/$dir.png";if(-not(Test-Path -LiteralPath $source)){continue}
  $dest=Join-Path $output "$dir.png"; $temp=Join-Path $output "$dir.import.tmp.png"
  try{$count=[JNTextureImport]::Normalize($source,$temp,$MaxResidualAlpha,$TrimHalo.IsPresent);Move-Item -LiteralPath $temp -Destination $dest -Force;$results+=[pscustomobject]@{direction=$dir;removedResidualPixels=$count[0];removedHaloPixels=$count[1];maxResidualAlpha=$MaxResidualAlpha;haloTrim=$TrimHalo.IsPresent;haloThreshold=$(if($TrimHalo){31}else{0});retainedProximityPixels=2}}catch{Write-Warning "$dir import rejected: $_"}
}
$results|ConvertTo-Json -Depth 4|Set-Content -LiteralPath (Join-Path $Root 'normalized/import.json') -Encoding utf8
$results|Format-Table -AutoSize
