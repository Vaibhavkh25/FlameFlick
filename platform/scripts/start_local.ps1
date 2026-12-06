# FlameFlick - start the API, the kiosk and the gesture server on this Windows PC, each in its own window.
# Run setup_local_db.ps1 once first.
#
#   powershell -ExecutionPolicy Bypass -File platform\scripts\start_local.ps1
#   powershell -ExecutionPolicy Bypass -File platform\scripts\start_local.ps1 -NoCamera   # skip the gesture server
#
# Close a window (or press Ctrl+C in it) to stop that part.

param([switch]$NoCamera)

$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$backend = Join-Path $root 'platform\backend'
$frontend = Join-Path $root 'platform\frontend'
$cv = Join-Path $root 'cv-backend'

if (-not (Test-Path (Join-Path $backend '.env'))) {
    throw 'platform/backend/.env is missing. Run platform\scripts\setup_local_db.ps1 first.'
}

$busy = @(3000, 3001, 8765, 8766) | Where-Object { Get-NetTCPConnection -State Listen -LocalPort $_ -ErrorAction SilentlyContinue }
if ($NoCamera) { $busy = $busy | Where-Object { $_ -lt 8765 } }
if ($busy) {
    throw "Port(s) $($busy -join ', ') already in use. Close the old FlameFlick windows (or whatever uses them) and try again."
}

function Start-Window([string]$title, [string]$folder, [string]$command) {
    $script = "`$Host.UI.RawUI.WindowTitle = 'FlameFlick - $title'; Set-Location -LiteralPath '$folder'; $command"
    Start-Process powershell -ArgumentList '-NoExit', '-ExecutionPolicy', 'Bypass', '-Command', $script | Out-Null
    Write-Host "Started: $title"
}

if (-not (Test-Path (Join-Path $frontend 'node_modules'))) {
    Write-Host 'Installing kiosk packages (npm install)...'
    Push-Location $frontend; npm install --no-audit --no-fund; Pop-Location
}

Start-Window 'API (port 3001)' $backend 'npm run start:dev'
Start-Window 'Kiosk (port 3000)' $frontend 'npm run dev'

if (-not $NoCamera) {
    $python = Join-Path $cv '.venv\Scripts\python.exe'
    if (Test-Path $python) {
        Start-Window 'Gesture server (camera)' $cv '.\.venv\Scripts\python.exe cv_server.py'
    } else {
        Write-Host 'Gesture server skipped: cv-backend\.venv not found (see docs/setup-guide.md, section B.4).' -ForegroundColor Yellow
    }
}

Write-Host "`nGive them about 20 seconds, then open http://localhost:3000" -ForegroundColor Green
Write-Host 'API health check: http://localhost:3001/api/health'
