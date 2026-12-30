#requires -Version 5.1
[CmdletBinding()]
param([Parameter(Mandatory=$true)][string]$HermesHome, [switch]$Replace)
$ErrorActionPreference='Stop'
$root = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path.Replace('\','/')
$homePath = (Resolve-Path -LiteralPath $HermesHome).Path
if(!(Test-Path -LiteralPath (Join-Path $homePath 'config.yaml') -PathType Leaf)) { throw 'Use the active Hermes profile directory containing config.yaml.' }
if($root -match "['\r\n]"){ throw 'The demo folder cannot contain an apostrophe or newline.' }
$bundled = "$root/.local/python-arm64/python.exe"
if(Test-Path -LiteralPath $bundled -PathType Leaf){$command="'$bundled' -u"}else{
  if(!(Get-Command python3 -ErrorAction SilentlyContinue)){throw 'Run offline Prepare first, or install the required native Python 3.10+ for an online source setup.'}
  $command='python3 -u'
}
$skills=Join-Path $homePath 'skills'
if(!(Test-Path -LiteralPath $skills)){New-Item -ItemType Directory -Path $skills | Out-Null}
$existing=@(Get-ChildItem -LiteralPath $skills -Directory -Recurse | Where-Object Name -ceq 'stellarium-student-demo')
if($existing.Count -gt 1){throw 'Resolve duplicate installed stellarium-student-demo skills first.'}
$dir=if($existing.Count){$existing[0].FullName}else{Join-Path $skills 'software-development/stellarium-student-demo'}
$file=Join-Path $dir 'SKILL.md'
$template=[IO.File]::ReadAllText((Join-Path $PSScriptRoot 'nemotron/student-demo-skill.md.in'))
$text=$template.Replace('__PYTHON__',$command).Replace('__SOURCE__',$root)
if(Test-Path -LiteralPath $file){
  if([IO.File]::ReadAllText($file) -ceq $text){'Demo skill already matches this checkout.';return}
  if(!$Replace){throw 'An installed demo skill differs. Use -Replace only after reviewing the destination profile.'}
}
New-Item -ItemType Directory -Force -Path $dir | Out-Null
[IO.File]::WriteAllText($file,$text,[Text.UTF8Encoding]::new($false))
if([IO.File]::ReadAllText($file) -cne $text){throw 'Skill readback failed.'}
'Installed and verified the local demo skill. No model training, account or provider changes.'
