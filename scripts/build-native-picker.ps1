$ErrorActionPreference = 'Stop'
$pickerRoot = Split-Path -Parent $PSScriptRoot
[System.IO.Directory]::CreateDirectory((Join-Path $pickerRoot '.local/stellarium')) | Out-Null
$pickerCompiler = Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
if (!(Test-Path -LiteralPath $pickerCompiler)) { throw 'Windows .NET Framework compiler is unavailable. Preserve the sources for desktop packaging.' }
$pickerSource = Join-Path $pickerRoot 'core/stellarium-agent/windows-pick.cs'
$pickerOutput = Join-Path $pickerRoot '.local/stellarium/picker.exe'
& $pickerCompiler /nologo /optimize+ /target:exe "/out:$pickerOutput" $pickerSource
if ($LASTEXITCODE -ne 0) { throw 'Native picker compilation failed.' }
Write-Output 'Built the local, window-specific Stellarium picker.'
