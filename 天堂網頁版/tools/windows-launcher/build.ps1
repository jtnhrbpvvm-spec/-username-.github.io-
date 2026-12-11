$ErrorActionPreference = 'Stop'

$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework\v4.0.30319\csc.exe'
if (-not (Test-Path -LiteralPath $compiler -PathType Leaf)) {
    throw 'The .NET Framework C# compiler is unavailable.'
}

$source = Join-Path $PSScriptRoot 'Launcher.cs'
$output = Join-Path $PSScriptRoot 'TianmoLauncher.exe'
& $compiler /nologo /target:winexe /platform:anycpu /codepage:65001 "/out:$output" /reference:System.Windows.Forms.dll $source
if ($LASTEXITCODE -ne 0) { throw 'Launcher build failed.' }
Get-Item -LiteralPath $output
