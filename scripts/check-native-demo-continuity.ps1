#requires -Version 5.1
[CmdletBinding()]
param(
  [ValidateRange(1024,65535)][int]$Port = 3217,
  [string]$Baseline
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$record = Get-Content -Raw -LiteralPath (Join-Path $root '.local/stellarium/process.json') | ConvertFrom-Json
$expected = Join-Path $root '.local\stellarium\win64\app\stellarium.exe'
$sky = Invoke-RestMethod "http://127.0.0.1:$Port/api/celestial/status" -TimeoutSec 5
if (!$sky.connected) { throw 'The ordinary native renderer is not connected.' }
$session = (Get-Process -Id $PID).SessionId
$windows = @(Get-Process -Name stellarium -ErrorAction SilentlyContinue | Where-Object { $_.SessionId -eq $session -and $_.MainWindowHandle -ne [IntPtr]::Zero })
if ($windows.Count -ne 1) { throw "Expected exactly one Stellarium window, found $($windows.Count)." }
$p = $windows[0]
if ($p.Id -ne $record.pid -or $p.Path -ne $expected -or !$p.Responding) { throw 'The visible window is not the responding launcher-owned renderer.' }
$startedMs = ([DateTimeOffset]($p.StartTime.ToUniversalTime())).ToUnixTimeMilliseconds()
if (!$record.startedAt -or [Math]::Abs($startedMs - [long]$record.startedAt) -gt 5000) { throw 'The launcher process record is stale.' }
$identity = [ordered]@{ pid=$p.Id; started=$p.StartTime.ToUniversalTime().ToString('o'); hwnd=$p.MainWindowHandle.ToInt64() }
if ($Baseline) {
  $prior = Get-Content -Raw -LiteralPath $Baseline | ConvertFrom-Json
  foreach ($key in $identity.Keys) {
    if ($identity[$key] -cne $prior.$key) { throw "The original Stellarium window did not survive: $key changed." }
  }
}
$identity['scenario'] = $sky.activeScenario
$identity | ConvertTo-Json -Compress
