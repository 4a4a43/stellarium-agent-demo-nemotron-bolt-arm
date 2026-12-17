#requires -Version 5.1
[CmdletBinding(DefaultParameterSetName='Windows')]
param(
  [Parameter(Mandatory,ParameterSetName='Windows')][int]$RendererPid,
  [Parameter(Mandatory,ParameterSetName='Windows')][string]$RendererPath,
  [Parameter(Mandatory,ParameterSetName='Geometry')][string]$WorkArea
)
$ErrorActionPreference = 'Stop'
function Get-DemoBounds([int]$Left,[int]$Top,[int]$Right,[int]$Bottom) {
  if ($Right -le $Left -or $Bottom -le $Top) { throw 'Invalid monitor working area.' }
  [ordered]@{left=$Left;top=$Top;split=$Left+[int][Math]::Floor(($Right-$Left)*0.2);right=$Right;bottom=$Bottom}
}
if ($PSCmdlet.ParameterSetName -eq 'Geometry') {
  if ($WorkArea -notmatch '^-?\d+,-?\d+,-?\d+,-?\d+$') { throw 'Invalid monitor working area.' }
  $v=$WorkArea.Split(','); Get-DemoBounds $v[0] $v[1] $v[2] $v[3] | ConvertTo-Json -Compress
  return
}
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class SparkDemoWindows {
  [StructLayout(LayoutKind.Sequential)] public struct Rect { public int Left,Top,Right,Bottom; }
  [StructLayout(LayoutKind.Sequential)] public struct Point { public int X,Y; }
  [StructLayout(LayoutKind.Sequential)] public struct Monitor { public int Size; public Rect Screen,Work; public uint Flags; }
  [StructLayout(LayoutKind.Sequential)] public struct Placement { public uint Size,Flags,Show; public Point Min,Max; public Rect Normal; }
  [DllImport("user32.dll")] public static extern IntPtr SetThreadDpiAwarenessContext(IntPtr context);
  [DllImport("user32.dll")] public static extern IntPtr MonitorFromWindow(IntPtr hwnd,uint flags);
  [DllImport("user32.dll",EntryPoint="GetMonitorInfoW")] public static extern bool GetMonitorInfo(IntPtr monitor,ref Monitor info);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h,out uint pid);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsZoomed(IntPtr h);
  [DllImport("user32.dll")] public static extern bool ShowWindowAsync(IntPtr h,int cmd);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h,IntPtr after,int x,int y,int w,int height,uint flags);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h,out Rect rect);
  [DllImport("user32.dll")] public static extern bool GetWindowPlacement(IntPtr h,ref Placement placement);
  [DllImport("user32.dll")] public static extern bool SetWindowPlacement(IntPtr h,ref Placement placement);
  public static bool Owns(IntPtr h,int pid) { uint owner; return GetWindowThreadProcessId(h,out owner)!=0 && owner==pid && IsWindowVisible(h); }
}
'@
$session=(Get-Process -Id $PID).SessionId
$expected=[IO.Path]::GetFullPath($RendererPath)
$deadline=[Diagnostics.Stopwatch]::StartNew()
$settledHandle=[IntPtr]::Zero
$stableReads=0
do {
  $sky=Get-Process -Id $RendererPid -ErrorAction Stop
  if ($sky.SessionId -ne $session -or $sky.ProcessName -ne 'stellarium' -or $sky.Path -ne $expected) { throw 'Renderer is not the expected Stellarium process in this desktop session.' }
  $hermes=@(Get-Process -Name 'Hermes Agent' -ErrorAction SilentlyContinue | Where-Object { $_.SessionId -eq $session -and $_.MainWindowHandle -ne [IntPtr]::Zero -and $_.MainWindowTitle -like 'Hermes*' })
  if ($hermes.Count -gt 1) { throw 'Multiple Hermes windows found; arrange the demo manually.' }
  if ($hermes.Count -eq 1 -and $sky.MainWindowHandle -ne [IntPtr]::Zero -and $sky.MainWindowTitle -match '^Stellarium \d' -and $sky.Responding) {
    if ($sky.MainWindowHandle -ne $settledHandle) { $settledHandle=$sky.MainWindowHandle; $stableReads=0 }
    if (++$stableReads -ge 5) { break }
  } else { $stableReads=0 }
  Start-Sleep -Milliseconds 250
} while ($deadline.Elapsed.TotalSeconds -lt 30)
if ($stableReads -lt 5) { throw 'Open Hermes Desktop and wait for Stellarium before arranging the windows.' }
$left=$hermes[0].MainWindowHandle; $right=$sky.MainWindowHandle
$prev=[SparkDemoWindows]::SetThreadDpiAwarenessContext([IntPtr](-4))
if ($prev -eq [IntPtr]::Zero) { throw 'Unable to use per-monitor DPI coordinates.' }
try {
  $mon=New-Object 'SparkDemoWindows+Monitor'; $mon.Size=[Runtime.InteropServices.Marshal]::SizeOf($mon)
  if (![SparkDemoWindows]::GetMonitorInfo([SparkDemoWindows]::MonitorFromWindow($left,2),[ref]$mon)) { throw 'Unable to read the Hermes monitor working area.' }
  $work=$mon.Work; $b=Get-DemoBounds $work.Left $work.Top $work.Right $work.Bottom
  $targets=@(@{h=$left;pid=$hermes[0].Id;x=$b.left;r=$b.split},@{h=$right;pid=$sky.Id;x=$b.split;r=$b.right})
  foreach ($target in $targets) {
    $saved=New-Object 'SparkDemoWindows+Placement'; $saved.Size=[Runtime.InteropServices.Marshal]::SizeOf($saved)
    if (![SparkDemoWindows]::Owns($target.h,$target.pid) -or ![SparkDemoWindows]::GetWindowPlacement($target.h,[ref]$saved)) { throw 'Unable to save the demo window placement.' }
    $target.saved=$saved
  }
  try {
    foreach ($target in $targets) {
      if ([SparkDemoWindows]::IsIconic($target.h) -or [SparkDemoWindows]::IsZoomed($target.h)) { [void][SparkDemoWindows]::ShowWindowAsync($target.h,9) }
    }
    $split=$b.split
    for ($attempt=0;$attempt -lt 5;$attempt++) {
      foreach ($target in $targets) {
        if (![SparkDemoWindows]::Owns($target.h,$target.pid) -or ![SparkDemoWindows]::SetWindowPos($target.h,[IntPtr]::Zero,$target.x,$b.top,($target.r-$target.x),($b.bottom-$b.top),0x4014)) { throw 'Unable to arrange a demo window.' }
      }
      Start-Sleep -Milliseconds 450
      $matched=$true; $observed=@()
      foreach ($target in $targets) {
        $rect=New-Object 'SparkDemoWindows+Rect'
        if (![SparkDemoWindows]::Owns($target.h,$target.pid) -or [SparkDemoWindows]::IsIconic($target.h) -or ![SparkDemoWindows]::GetWindowRect($target.h,[ref]$rect) -or [Math]::Abs($rect.Left-$target.x) -gt 2 -or [Math]::Abs($rect.Right-$target.r) -gt 2 -or [Math]::Abs($rect.Top-$b.top) -gt 2 -or [Math]::Abs($rect.Bottom-$b.bottom) -gt 2) { $matched=$false }
        $observed+=('{0},{1},{2},{3}' -f $rect.Left,$rect.Top,$rect.Right,$rect.Bottom)
      }
      if ($matched) {
        $leftPercent=100.0*($split-$b.left)/($b.right-$b.left)
        Write-Output ('Demo layout verified: Hermes left ({0:0.0}%), native Stellarium right ({1:0.0}%).' -f $leftPercent,(100-$leftPercent))
        return
      }
      # If Hermes enforces a wider minimum, give Stellarium the rest without overlap.
      if ($split -eq $b.split) {
        $actual=New-Object 'SparkDemoWindows+Rect'
        if ([SparkDemoWindows]::GetWindowRect($left,[ref]$actual) -and
            [Math]::Abs($actual.Left-$b.left) -le 2 -and [Math]::Abs($actual.Top-$b.top) -le 2 -and
            [Math]::Abs($actual.Bottom-$b.bottom) -le 2 -and $actual.Right -gt ($b.split+2) -and $actual.Right -lt $b.right) {
          $split=$actual.Right
          $targets[0].r=$split; $targets[1].x=$split
          Write-Warning 'Hermes cannot shrink to 20% on this display. Using its minimum width and giving Stellarium the remaining space.'
        }
      }
    }
    throw "The windows did not settle in the requested layout. Expected split at $($b.split); observed Hermes and Stellarium bounds: $($observed -join '; ')."
  } catch {
    foreach ($target in $targets) {
      $saved=$target.saved
      if ([SparkDemoWindows]::Owns($target.h,$target.pid)) { [void][SparkDemoWindows]::SetWindowPlacement($target.h,[ref]$saved) }
    }
    throw
  }
} finally { [void][SparkDemoWindows]::SetThreadDpiAwarenessContext($prev) }
