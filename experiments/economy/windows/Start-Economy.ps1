[CmdletBinding()]
param(
 [ValidateSet('avoid','dynamic','split','center','rush','open')][string]$Strategy='avoid',
 [ValidateRange(1,70000)][int]$Ticks=180,
 [ValidateRange(1,4)][int]$Workers=1,
 [ValidateSet('check','fast','baseline','tcp')][string]$Mode='fast',
 [string]$WorkRoot=(Join-Path $PSScriptRoot '..\..'),
 [string]$ResultRoot=(Join-Path $PSScriptRoot '..\runs')
)
$ErrorActionPreference='Stop'
$resourceRunner=Join-Path $env:LOCALAPPDATA 'CodexCompute\Run.ps1'

$WorkRoot=(Resolve-Path -LiteralPath $WorkRoot).Path
$executable=Join-Path $WorkRoot 'node\node.exe'
if (!(Test-Path -LiteralPath $executable)) { $executable=(Get-Command node.exe -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source }
$launcher=Join-Path $PSScriptRoot 'fast-economy.cjs'
foreach($f in @($executable,$resourceRunner,$launcher)){ if(!(Test-Path -LiteralPath $f -PathType Leaf)){ throw "Missing $f" } }
$null=[IO.Directory]::CreateDirectory($ResultRoot)
Push-Location -LiteralPath $ResultRoot
try {
  & $resourceRunner -Workers $Workers -WaitSeconds 90 -Task {
    $self=[Diagnostics.Process]::GetCurrentProcess()
    $previous=$self.PriorityClass
    try {
      $self.PriorityClass='BelowNormal'
      & $executable $launcher $WorkRoot $Mode "11989-$Strategy" $Ticks 39173
      if($LASTEXITCODE -ne 0){throw "Simulation failed ($LASTEXITCODE)"}
    } finally { $self.PriorityClass=$previous }
  }
} finally { Pop-Location }
