param(
  [Parameter(Mandatory=$true)]
  [string]$Path
)

$ErrorActionPreference = 'SilentlyContinue'
$pidFile = Join-Path (Split-Path -Parent $Path) 'player.pid'

if (Test-Path $pidFile) {
  $oldPid = Get-Content $pidFile -Raw
  if ($oldPid -and ($oldPid.Trim() -match '^\d+$')) {
    Stop-Process -Id ([int]$oldPid.Trim()) -Force -ErrorAction SilentlyContinue
  }
}

Set-Content -Path $pidFile -Value $PID -NoNewline

if (Test-Path $Path) {
  $player = New-Object System.Media.SoundPlayer $Path
  $player.Load()
  $player.PlaySync()
}
