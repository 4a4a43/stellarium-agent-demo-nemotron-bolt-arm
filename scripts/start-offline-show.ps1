#requires -Version 5.1
[CmdletBinding()]
param([ValidateSet('Verify','Prepare','Start','Worker')][string]$Mode='Start',[switch]$InstallDependencies)
$ErrorActionPreference='Stop'
$root=(Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$kit=Split-Path $root
$asset=Join-Path $kit 'assets'
$pythonZip=Join-Path $kit 'tools/python-3.12.10-embed-arm64.zip'
$local=Join-Path $root '.local'
$pyDir=Join-Path $local 'python-arm64'
$rt=Join-Path $local 'stellarium'
$node=Join-Path $local 'node-v26.13.1-win-arm64/node.exe'
$ollama=Join-Path $env:LOCALAPPDATA 'Programs/Ollama/ollama.exe'
$pins=Get-Content -Raw (Join-Path $PSScriptRoot 'spark-arm64-assets.json') | ConvertFrom-Json
$chat='nemotron-bolt-hermes-test:64k'
$chatDigest='d185ece1bd78afa075928904594cab43fa4665b542afc38773e6fdef5e80ef10'
$paramDigest='563fa3f21056f09be2ef2b2722375b346a3725e87a27e0a62f3784453301cfe8'
$chatManifest=Join-Path $kit 'tools/nemotron-chat-manifest.json'
$chatParams=Join-Path $kit 'tools/nemotron-chat-parameters.blob'
$release=Join-Path $PSScriptRoot 'start-spark-arm64.ps1'
$backend='http://127.0.0.1:3217/api/celestial'
function Listeners([int]$Port){ Get-NetTCPConnection -State Listen -ErrorAction Stop | Where-Object LocalPort -eq $Port }
function VerifyKit {
 & $release -AssetDirectory $asset -VerifyOnly
 if ((Get-FileHash -LiteralPath $pythonZip -Algorithm SHA256).Hash -ne '3065efc3d382d1cda66757ac71ade11904fa6e350f5a97eb74811acd71ba5532'){throw 'Python archive hash mismatch.'}
 foreach($pair in @(@{p=$chatManifest;h=$chatDigest},@{p=$chatParams;h=$paramDigest})){
  if((Get-FileHash -LiteralPath $pair.p -Algorithm SHA256).Hash -ne $pair.h){throw "64K chat asset hash mismatch: $($pair.p)"}
 }
 'Verified the portable Python archive and exact 64K chat assets.'
}
function RequireArm64([string]$exe){
 $br=[IO.BinaryReader]::new([IO.File]::OpenRead($exe));try {
 if($br.ReadUInt16() -ne 0x5A4D){throw "Invalid executable: $exe"};$br.BaseStream.Position=60;$br.BaseStream.Position=$br.ReadInt32();if($br.ReadUInt32() -ne 0x4550 -or $br.ReadUInt16() -ne 0xAA64){throw "Expected ARM64 executable: $exe"}
 } finally {$br.Dispose()}
}
function Tags {
 $ls=@(Listeners 11434); if($ls.Count -ne 1 -or $ls[0].LocalAddress -ne '127.0.0.1'){throw 'Expected exactly one loopback Ollama listener.'}
 $proc=Get-CimInstance Win32_Process -Filter "ProcessId=$($ls[0].OwningProcess)"
 if($proc.ExecutablePath -ne $ollama){throw 'Existing Ollama listener executable does not match the approved path.'}
 $x=Invoke-RestMethod http://127.0.0.1:11434/api/version -TimeoutSec 3
 if($x.version -ne $pins.ollama.version){throw "Expected Ollama $($pins.ollama.version); found $($x.version). No reinstall or downgrade performed."}
 $m=(Invoke-RestMethod http://127.0.0.1:11434/api/tags -TimeoutSec 5).models
 if(!($m|Where-Object {$_.name -ceq $pins.ollama.tag -and $_.digest -ceq $pins.ollama.digest})){throw 'Existing Ollama does not expose the exact offline planner. Exit it normally and rerun; no process was stopped.'}
 return $m
}
function RequireChat($m) {
 if(!($m|Where-Object {$_.name -ceq $chat -and $_.digest -ceq $chatDigest})){throw 'The exact 64K chat tag is missing or mismatched.'}
 'Verified pinned local planner and 64K chat tags.'
}
if($Mode -eq 'Verify'){VerifyKit;return}
if($Mode -eq 'Prepare'){
 VerifyKit
 & $release -AssetDirectory $asset -PrepareOnly -InstallDependencies:$InstallDependencies
 $store=Join-Path $local 'ollama-models'
 $cm=Join-Path $store 'manifests-v2/ollama.com/library/nemotron-bolt-hermes-test/64k'
 $cp=Join-Path $store ('blobs/sha256-'+$paramDigest)
 foreach($pair in @(@{src=$chatManifest;dst=$cm;h=$chatDigest},@{src=$chatParams;dst=$cp;h=$paramDigest})){
  if(!(Test-Path -LiteralPath $pair.dst)){New-Item -ItemType Directory -Force -Path (Split-Path $pair.dst)|Out-Null;Copy-Item -LiteralPath $pair.src -Destination $pair.dst}
  if((Get-FileHash -LiteralPath $pair.dst -Algorithm SHA256).Hash -ne $pair.h){throw "Existing chat model file differs: $($pair.dst)"}
 }
 if(!(Test-Path -LiteralPath "$pyDir/python.exe")){Expand-Archive -LiteralPath $pythonZip -DestinationPath $pyDir}
 $pth=Join-Path $pyDir 'python312._pth'
 $helpers='..\..\scripts\nemotron'
 if((Get-Content -LiteralPath $pth) -notcontains $helpers){Add-Content -LiteralPath $pth -Value $helpers -Encoding ASCII}
 RequireArm64 "$pyDir/python.exe"
 & "$pyDir/python.exe" -c 'import ssl,ctypes,urllib.request,runpy; print("Portable ARM64 Python ready")'
 if($LASTEXITCODE){throw 'Python smoke failed.'}
 if(!(Test-Path -LiteralPath $ollama)){
 if(!$InstallDependencies){throw 'Ollama missing. Rerun Prepare with -InstallDependencies only after operator approval.'}
 $installer=Join-Path $asset $pins.ollama.asset
 $sig=Get-AuthenticodeSignature -LiteralPath $installer
 if($sig.Status -ne 'Valid' -or $sig.SignerCertificate.GetNameInfo([Security.Cryptography.X509Certificates.X509NameType]::SimpleName,$false) -cne 'Ollama Inc.'){throw 'Pinned Ollama installer signature not verified.'}
 $p=Start-Process -FilePath $installer -Wait -PassThru
 if($p.ExitCode -ne 0){throw "Ollama installer exited $($p.ExitCode)."}
 }
 RequireArm64 $ollama
 'Prepared the offline demo. Verify with Start from an open Hermes Desktop.';return
}
if(!(Test-Path -LiteralPath $node) -or !(Test-Path -LiteralPath "$pyDir/python.exe") -or !(Test-Path -LiteralPath "$rt/session-picker.exe") -or !(Test-Path -LiteralPath "$rt/win64/app/stellarium.exe")){throw 'Run Prepare before starting.'}
RequireArm64 $ollama
foreach($marker in @("$rt/mars-in-place-recovery.ini","$PSScriptRoot/nemotron/mars-cinematic-recovery.ini")){if(Test-Path -LiteralPath $marker){throw "Resolve recovery marker before startup: $marker"}}
if($Mode -eq 'Worker'){
 foreach($prt in 3217,8295,8296){if(@(Listeners $prt).Count){throw "Port $prt occupied. No process was stopped."}}
 if(Get-Process stellarium -ErrorAction SilentlyContinue){throw 'Close the standalone Stellarium window normally first.'}
 $owned=$null
 try {
 $env:OLLAMA_HOST='127.0.0.1:11434'
 if(!@(Listeners 11434).Count){
  $env:OLLAMA_MODELS=Join-Path $local 'ollama-models'
  $owned=Start-Process -FilePath $ollama -ArgumentList 'serve' -PassThru -NoNewWindow
  $until=(Get-Date).AddSeconds(25)
  do {try{$null=Invoke-RestMethod http://127.0.0.1:11434/api/version -TimeoutSec 2;break}catch{Start-Sleep -Milliseconds 350}} while((Get-Date) -lt $until -and !$owned.HasExited)
 }
 RequireChat (Tags)
 $env:PORT='3217';$env:LOCAL_MODEL=$pins.ollama.tag;$env:CELESTIAL_REQUIRE_OWNED='1';$env:CELESTIAL_ISOLATED_PREVIEW='1';$env:CELESTIAL_NATIVE_GUI='1';$env:CELESTIAL_MARS_IN_PLACE='1';$env:CELESTIAL_LENS_NVIDIA_VARIANT='1'
 Set-Location $root
 & $node (Join-Path $root 'server.mjs')
 if($LASTEXITCODE){throw "Backend exited $LASTEXITCODE"}
 } finally {if($owned -and !$owned.HasExited){Stop-Process -InputObject $owned -ErrorAction SilentlyContinue}}
 return
}
$session=(Get-Process -Id $PID).SessionId
if(!(Get-Process 'Hermes Agent' -ErrorAction SilentlyContinue|Where-Object {$_.SessionId -eq $session -and $_.MainWindowHandle})){throw 'Open the installed native Hermes Desktop first.'}
if(!@(Listeners 3217).Count){
 foreach($prt in 8295,8296){if(@(Listeners $prt).Count){throw "Port $prt occupied. No process was stopped."}}
 if(Get-Process stellarium -ErrorAction SilentlyContinue){throw 'Close the standalone Stellarium window normally first.'}
 $work=Start-Process -FilePath (Join-Path $PSHOME 'powershell.exe') -ArgumentList ('-NoProfile -NoExit -File "'+$PSCommandPath+'" -Mode Worker') -WorkingDirectory $root -WindowStyle Minimized -PassThru
 $deadline=(Get-Date).AddSeconds(65)
 while(!@(Listeners 3217).Count -and (Get-Date) -lt $deadline -and !$work.HasExited){Start-Sleep -Milliseconds 500}
 if(!@(Listeners 3217).Count){throw "Offline worker did not listen. Read the exact error in its PowerShell console (PID $($work.Id)). Do not launch another copy."}
}
$ls=@(Listeners 3217)
if($ls.Count -ne 1 -or $ls[0].LocalAddress -ne '127.0.0.1'){throw 'Expected one verified loopback demo backend.'}
$owner=Get-CimInstance Win32_Process -Filter "ProcessId=$($ls[0].OwningProcess)"
$parent=Get-CimInstance Win32_Process -Filter "ProcessId=$($owner.ParentProcessId)"
if($owner.ExecutablePath -ne $node -or !$parent -or $parent.CreationDate -gt $owner.CreationDate -or $parent.CommandLine -notmatch ([regex]::Escape($PSCommandPath)+'"?\s+-Mode Worker\b')){throw 'Port 3217 is not owned by this offline launcher. No process was stopped.'}
RequireChat (Tags)
$s=Invoke-RestMethod "$backend/status" -TimeoutSec 5
if(!$s.connected){
 if(Get-Process stellarium -ErrorAction SilentlyContinue){throw 'A renderer already exists without a verified connection.'}
 Invoke-RestMethod "$backend/start" -Method Post -ContentType application/json -Body '{}' -TimeoutSec 40|Out-Null
 $until=(Get-Date).AddSeconds(18)
 do {$s=Invoke-RestMethod "$backend/status" -TimeoutSec 5;if($s.connected){break};Start-Sleep -Milliseconds 400}while((Get-Date) -lt $until)
}
if(!$s.connected){throw 'Native renderer connection did not verify.'}
$meta=Get-Content -Raw -LiteralPath "$rt/process.json" | ConvertFrom-Json
$p=Get-Process -Id $meta.pid
$c=Get-CimInstance Win32_Process -Filter "ProcessId=$($p.Id)"
if(@(Get-Process stellarium).Count -ne 1 -or $p.Path -ne (Join-Path $rt 'win64\app\stellarium.exe') -or $c.ParentProcessId -ne $owner.ProcessId -or !$p.MainWindowHandle){throw 'Renderer ownership failed.'}
$hwnd=$p.MainWindowHandle
& (Join-Path $PSScriptRoot 'position-spark-demo.ps1') -RendererPid $p.Id -RendererPath $p.Path
$p.Refresh();$s=Invoke-RestMethod "$backend/status" -TimeoutSec 5
if(!$s.connected -or $p.MainWindowHandle -ne $hwnd){throw 'Connection or window changed after placement.'}
if($s.activeScenario){"Existing scene preserved: $($s.activeScenario).";return}
if($s.clockMode -ne 'live' -or !$s.native.time.isTimeNow -or $s.native.location.planet -ne 'Earth' -or [Math]::Abs($s.native.fov-70) -gt 0.02){throw 'Connected and placed; current sky is not idle live Earth at 70 degrees. No reset performed.'}
'Ready for Experiment 1: connected native Earth at 70 degrees; Mars enabled. No experiment started.'
