# Sirenless Guardian installer. Runs elevated (UAC), launched by the Sirenless app.
#  - copies guardian-svc.exe to Program Files
#  - writes C:\ProgramData\Sirenless\guardian.json (device id + secret), readable only by SYSTEM/Administrators
#  - registers an auto-start Windows service that restarts itself if killed
param(
  [Parameter(Mandatory = $true)][string]$ExePath,
  [Parameter(Mandatory = $true)][string]$ConfigPath
)
$ErrorActionPreference = 'Stop'
$svc     = 'SirenlessGuardian'
$binDir  = Join-Path $env:ProgramFiles 'Sirenless\Guardian'
$dataDir = Join-Path $env:ProgramData 'Sirenless'
$bin     = Join-Path $binDir 'guardian-svc.exe'
$logFile = Join-Path $env:TEMP 'sirenless-guardian-install.log'

Start-Transcript -Path $logFile -Force | Out-Null
try {
  if (Get-Service -Name $svc -ErrorAction SilentlyContinue) {
    sc.exe stop $svc | Out-Null
    Start-Sleep -Seconds 2
  }

  New-Item -ItemType Directory -Force -Path $binDir, $dataDir | Out-Null
  Copy-Item -Force $ExePath $bin
  Copy-Item -Force $ConfigPath (Join-Path $dataDir 'guardian.json')

  # Only SYSTEM and Administrators may read/modify the config (it holds the device secret).
  icacls $dataDir /inheritance:r /grant:r 'SYSTEM:(OI)(CI)F' 'Administrators:(OI)(CI)F' | Out-Null

  if (-not (Get-Service -Name $svc -ErrorAction SilentlyContinue)) {
    sc.exe create $svc binPath= "`"$bin`"" start= auto DisplayName= 'Sirenless Guardian' | Out-Null
  } else {
    sc.exe config $svc binPath= "`"$bin`"" start= auto | Out-Null
  }
  sc.exe description $svc 'Enforces Sirenless focus sessions: closes blocked apps and blocks distracting sites in Chrome/Edge.' | Out-Null
  # Restart automatically if the process is killed.
  sc.exe failure $svc reset= 0 actions= restart/2000/restart/2000/restart/5000 | Out-Null
  sc.exe failureflag $svc 1 | Out-Null
  sc.exe start $svc | Out-Null
  Write-Output 'OK'
} finally {
  Stop-Transcript | Out-Null
}
