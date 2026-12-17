$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$outDir = Join-Path $root '.local\stellarium'
[System.IO.Directory]::CreateDirectory($outDir) | Out-Null
$csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (!(Test-Path -LiteralPath $csc)) { throw 'Missing Windows x64 .NET Framework compiler.' }
foreach ($unit in @(@('windows-desktop-host','desktop-host'), @('windows-pick','session-picker'))) {
    $source = Join-Path $root ('core\stellarium-agent\' + $unit[0] + '.cs')
    $output = Join-Path $outDir ($unit[1] + '.exe')
    & $csc /nologo /target:exe /platform:x64 /optimize+ "/out:$output" $source
    if ($LASTEXITCODE -ne 0) { throw ('Build failed: ' + $unit[1]) }
}
