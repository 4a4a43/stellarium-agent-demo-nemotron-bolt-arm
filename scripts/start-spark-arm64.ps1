#requires -Version 5.1
[CmdletBinding()]
param(
  [Parameter(Mandatory=$true)][string]$AssetDirectory,
  [string]$StellariumDirectory = (Join-Path $env:ProgramFiles 'Stellarium'),
  [string]$OllamaExe = (Join-Path $env:LOCALAPPDATA 'Programs/Ollama/ollama.exe'),
  [ValidateRange(1024,65535)][int]$Port = 3217,
  [switch]$InstallDependencies,
  [switch]$VerifyOnly,
  [switch]$PrepareOnly
)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
if ((Get-CimInstance Win32_OperatingSystem).Caption -notlike '*Windows 11*' -or
    @(Get-CimInstance Win32_Processor | Where-Object Architecture -ne 12).Count) {
  throw 'This package requires Windows 11 running natively on ARM64.'
}
$assets = (Resolve-Path -LiteralPath $AssetDirectory).Path
$pins = Get-Content -Raw -LiteralPath (Join-Path $PSScriptRoot 'spark-arm64-assets.json') | ConvertFrom-Json
if ($pins.schema -ne 1) { throw 'Unsupported Spark asset manifest.' }
function CheckFile([string]$Path, [string]$Hash, [long]$Size = -1) {
  if (!(Test-Path -LiteralPath $Path -PathType Leaf)) { throw "Missing: $Path" }
  if (($Size -ge 0 -and (Get-Item -LiteralPath $Path).Length -ne $Size) -or
      (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash -ne $Hash) { throw "Asset integrity check failed: $Path" }
}
function CheckArm64([string]$Path) {
  $read = [IO.BinaryReader]::new([IO.File]::OpenRead($Path))
  try {
    if ($read.ReadUInt16() -ne 0x5A4D) { throw "Invalid PE: $Path" }
    $read.BaseStream.Position=60; $read.BaseStream.Position=$read.ReadInt32()
    if ($read.ReadUInt32() -ne 0x4550 -or $read.ReadUInt16() -ne 0xAA64) { throw "Expected native ARM64: $Path" }
  } finally { $read.Dispose() }
}
foreach ($entry in $pins.files.PSObject.Properties) {
  CheckFile (Join-Path $assets $entry.Name) $entry.Value.sha256 $entry.Value.bytes
}
Write-Host 'All offline bundle assets passed SHA-256 and size checks.'
if ($VerifyOnly) { return }

function RunInstaller([string]$Path, [string]$Publisher) {
  $signature=Get-AuthenticodeSignature -LiteralPath $Path
  if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.GetNameInfo([Security.Cryptography.X509Certificates.X509NameType]::SimpleName,$false) -cne $Publisher) {
    throw "Installer signature verification failed: $Path"
  }
  $p=Start-Process -FilePath $Path -Wait -PassThru
  if ($p.ExitCode -ne 0) { throw "Installer failed with exit $($p.ExitCode): $Path" }
}
$local = Join-Path $root '.local'
$sky = Join-Path $local 'stellarium'
$stagedSky = Join-Path $sky 'win64/app'
$stagedSkyIni = Join-Path $sky 'default_cfg.ini'
$stagedNode = Join-Path $local ('node-v'+$pins.node.version+'-win-arm64/node.exe')
$nodeArchive = Join-Path $assets $pins.node.asset
$compiler = Join-Path $env:WINDIR 'Microsoft.NET/FrameworkArm64/v4.0.30319/csc.exe'
$picker = Join-Path $sky 'session-picker.exe'
$stellariumHash='de9559e48271abe3fce41edd23ba4036360e263bdde672e42a82e5bd8ddcd228'
$qtHash='4179dee57cad09753552f60e5e716da3bd1e531e9073554947dedcd19fa80abb'
$cfgHash='bd82ac2f81d6a94dacaffeda11dc4f1c6f1bf5caebb84067fa3e17d2643f3c4e'
if (!(Test-Path -LiteralPath (Join-Path $StellariumDirectory 'stellarium.exe'))) {
  if (!$InstallDependencies) { throw 'Run again with -InstallDependencies to install bundled Stellarium, or point -StellariumDirectory to the existing 26.3 ARM64 installation.' }
  RunInstaller (Join-Path $assets $pins.stellarium.asset) 'SignPath Foundation'
}
CheckFile (Join-Path $StellariumDirectory 'stellarium.exe') $stellariumHash
CheckFile (Join-Path $StellariumDirectory 'Qt6Core.dll') $qtHash
CheckFile (Join-Path $StellariumDirectory 'data/default_cfg.ini') $cfgHash
CheckArm64 (Join-Path $StellariumDirectory 'stellarium.exe')
CheckArm64 (Join-Path $StellariumDirectory 'Qt6Core.dll')
CheckArm64 $compiler
New-Item -ItemType Directory -Path $local,$sky -Force | Out-Null
if (!(Test-Path -LiteralPath $stagedNode)) { Expand-Archive -LiteralPath $nodeArchive -DestinationPath $local -Force }
CheckArm64 $stagedNode
if ((& $stagedNode -p 'process.version') -ne ('v'+$pins.node.version) -or $LASTEXITCODE) { throw 'Pinned Node version check failed.' }
if (!(Test-Path -LiteralPath $stagedSky)) {
  $stage = "$stagedSky.partial"
  if (Test-Path -LiteralPath $stage) { throw "Remove or inspect the incomplete staging directory before retrying: $stage" }
  & robocopy.exe $StellariumDirectory $stage /E /XJ /R:1 /W:1 /NFL /NDL /NJH /NJS /NP /XF 'unins*'
  if ($LASTEXITCODE -ge 8) { throw "Stellarium staging failed: robocopy $LASTEXITCODE" }
  Move-Item -LiteralPath $stage -Destination $stagedSky
}
CheckFile (Join-Path $stagedSky 'stellarium.exe') $stellariumHash
CheckFile (Join-Path $stagedSky 'Qt6Core.dll') $qtHash
if (!(Test-Path -LiteralPath $stagedSkyIni)) { Copy-Item -LiteralPath (Join-Path $StellariumDirectory 'data/default_cfg.ini') -Destination $stagedSkyIni }
CheckFile $stagedSkyIni $cfgHash
if (!(Test-Path -LiteralPath $picker)) {
  & $compiler /nologo /optimize+ /target:exe /platform:anycpu "/out:$picker" (Join-Path $root 'core/stellarium-agent/windows-pick.cs')
  if ($LASTEXITCODE) { throw 'ARM64 session picker build failed.' }
}
$store = Join-Path $local 'ollama-models'
New-Item -ItemType Directory -Path (Join-Path $store 'blobs') -Force | Out-Null
foreach ($blob in $pins.ollama.blobs) {
  $target = Join-Path $store ('blobs/sha256-'+$blob.sha256)
  if (!(Test-Path -LiteralPath $target)) {
    $partPath = "$target.partial"
    $dest = [IO.File]::Open($partPath,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write)
    try {
      foreach ($part in $blob.parts) {
        $inputFile=[IO.File]::OpenRead((Join-Path $assets $part))
        try { $inputFile.CopyTo($dest,1048576) } finally { $inputFile.Dispose() }
      }
    } finally { $dest.Dispose() }
    CheckFile $partPath $blob.sha256 $blob.bytes
    Move-Item -LiteralPath $partPath -Destination $target
  } else { CheckFile $target $blob.sha256 $blob.bytes }
}
$m = Join-Path $store $pins.ollama.manifestPath
New-Item -ItemType Directory -Path (Split-Path -Parent $m) -Force | Out-Null
if (!(Test-Path -LiteralPath $m)) { Copy-Item -LiteralPath (Join-Path $assets $pins.ollama.manifestAsset) -Destination $m }
CheckFile $m $pins.ollama.digest
Push-Location $root
$ownedOllama=$null
try {
  & $stagedNode scripts/verify-data.mjs
  if ($LASTEXITCODE) { throw 'Data verification failed.' }
  & $stagedNode scripts/smoke.mjs
  if ($LASTEXITCODE) { throw 'Browser shell smoke failed.' }
  if ($PrepareOnly) { Write-Host 'Native Node, Stellarium, picker, and the exact model are staged; no services were started.'; return }
  if ($Port -in @(8295,8296,11434)) { throw 'The web port conflicts with a reserved renderer or model port.' }
  $listeners=Get-NetTCPConnection -State Listen -ErrorAction Stop
  foreach ($reserved in @($Port,8295,8296)) {
    if ($listeners.LocalPort -contains $reserved) { throw "Required port $reserved is occupied. No listener was stopped." }
    & $stagedNode scripts/spark-port-probe.mjs $reserved
    if ($LASTEXITCODE) { throw "Cannot bind loopback port $reserved. No listener was stopped." }
  }
  if (!(Test-Path -LiteralPath $OllamaExe)) {
    if (!$InstallDependencies) { throw 'Run again with -InstallDependencies to install bundled Ollama, or set -OllamaExe.' }
    RunInstaller (Join-Path $assets $pins.ollama.asset) 'Ollama Inc.'
  }
  CheckArm64 $OllamaExe
  $ollamaListening=@(Get-NetTCPConnection -State Listen -ErrorAction Stop | Where-Object LocalPort -eq 11434)
  if ($ollamaListening.Count) {
    if (@($ollamaListening | Where-Object LocalAddress -ne '127.0.0.1').Count) { throw 'Existing Ollama must listen only on 127.0.0.1:11434.' }
  } else {
    & $stagedNode scripts/spark-port-probe.mjs 11434
    if ($LASTEXITCODE) { throw 'Ollama port is occupied and the listener scope could not be verified. No listener was stopped.' }
    $env:OLLAMA_HOST='127.0.0.1:11434'; $env:OLLAMA_MODELS=$store
    $ownedOllama=Start-Process -FilePath $OllamaExe -ArgumentList 'serve' -PassThru -NoNewWindow
  }
  $version=$null
  for($i=0; $i -lt 25; $i++) {
    try { $version=Invoke-RestMethod 'http://127.0.0.1:11434/api/version' -TimeoutSec 2; break } catch { Start-Sleep -Milliseconds 400 }
  }
  if ($version.version -ne $pins.ollama.version) { throw 'Local Ollama version does not match this build.' }
  $tags=(Invoke-RestMethod 'http://127.0.0.1:11434/api/tags' -TimeoutSec 5).models
  if (!($tags | Where-Object { $_.name -ceq $pins.ollama.tag -and $_.digest -ceq $pins.ollama.digest })) {
    throw 'The existing Ollama listener does not load the pinned checkpoint. Quit Ollama from its system tray and rerun this launcher; no existing process was stopped.'
  }
  $env:LOCAL_MODEL=$pins.ollama.tag; $env:CELESTIAL_REQUIRE_OWNED='1'; $env:CELESTIAL_ISOLATED_PREVIEW='1'
  $env:CELESTIAL_LENS_NVIDIA_VARIANT='1'; $env:CELESTIAL_NATIVE_GUI='1'; $env:PORT=[string]$Port
  Write-Host "Open http://127.0.0.1:$Port/stellarium-agent in the Hermes Desktop Preview pane. Ctrl+C stops this launcher."
  & $stagedNode server.mjs
  if ($LASTEXITCODE) { throw "Stellarium Agent server returned exit $LASTEXITCODE." }
} finally {
  if ($null -ne $ownedOllama -and !$ownedOllama.HasExited) { Stop-Process -InputObject $ownedOllama -ErrorAction SilentlyContinue }
  Pop-Location
}
