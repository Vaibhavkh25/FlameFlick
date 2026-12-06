# FlameFlick - connect the API to a hosted PostgreSQL database (for example Neon or Supabase).
#
# What it does (safe to run again):
#   1. Asks for the database connection string (hidden while you paste it).
#   2. Tidies it for Prisma: adds sslmode=require and a longer connect timeout, switches a Neon
#      "pooled" address to the direct one (needed for migrations), drops channel_binding.
#   3. Writes it to platform/backend/.env (with a random JWT_SECRET the first time) and creates
#      platform/frontend/.env.local if it is missing.
#   4. Checks that it can connect. If not, your previous .env is put back.
#   5. Creates the tables (prisma migrate deploy). If the database has no users yet, loads the
#      sample vendors, menu and demo accounts.
#
# Run from the FlameFlick folder:
#   powershell -ExecutionPolicy Bypass -File platform\scripts\setup_cloud_db.ps1
# Options:
#   -Reseed   reload the sample data even if the database already has data (WIPES ALL FlameFlick data,
#             for everyone who shares this database)

param(
    [switch]$Reseed
)

$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$backend = Join-Path $root 'platform\backend'
$frontend = Join-Path $root 'platform\frontend'

function Write-Step([string]$text) { Write-Host "`n==> $text" -ForegroundColor Cyan }
function New-Secret([int]$bytes) {
    $b = New-Object byte[] $bytes
    [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b)
    -join ($b | ForEach-Object { $_.ToString('x2') })
}
function Write-Utf8([string]$path, [string]$text) {
    [IO.File]::WriteAllText($path, $text, (New-Object Text.UTF8Encoding($false)))
}

. (Join-Path $PSScriptRoot 'lib\db-common.ps1')

# 1. Get the connection string without echoing it or putting it in the command history.
$raw = $env:FLAMEFLICK_DATABASE_URL
if (-not $raw) {
    Write-Host 'Paste the connection string from your database provider and press Enter.'
    Write-Host 'It starts with postgresql:// (it will not be shown while you paste).'
    $raw = Read-Secret 'Connection string'
}

Write-Step 'Checking the connection string'
$databaseUrl = ConvertTo-PrismaUrl $raw
if (-not $databaseUrl) {
    Write-Host 'That does not look like a PostgreSQL connection string (it should start with postgresql://). Nothing was changed.' -ForegroundColor Yellow
    exit 1
}
if ($databaseUrl -notmatch '^postgres(ql)?://[^:/@]+:[^@]+@') {
    Write-Host 'The connection string has no password in it. Copy it again with the password shown, then run the script again. Nothing was changed.' -ForegroundColor Yellow
    exit 1
}
$shownHost = Get-DbLabel $databaseUrl
Write-Host "Database: $shownHost"

# 2. Write the configuration files, keeping the old .env so it can be restored on failure.
Write-Step 'Writing configuration files'
$envFile = Join-Path $backend '.env'
$previousEnv = $null
if (Test-Path $envFile) {
    $previousEnv = [IO.File]::ReadAllText($envFile)
    $lines = $previousEnv -split "`r?`n" | Where-Object { $_ -notmatch '^DATABASE_URL=' }
    Write-Utf8 $envFile ((@("DATABASE_URL=`"$databaseUrl`"") + $lines) -join "`n")
    Write-Host 'Updated DATABASE_URL in platform/backend/.env.'
} else {
    $text = Get-Content (Join-Path $backend '.env.example') -Raw -Encoding UTF8
    $text = $text -replace '(?m)^DATABASE_URL=.*$', "DATABASE_URL=`"$databaseUrl`""
    $text = $text -replace '(?m)^JWT_SECRET=.*$', "JWT_SECRET=`"$(New-Secret 48)`""
    Write-Utf8 $envFile $text
    Write-Host 'Created platform/backend/.env with a random JWT_SECRET.'
}
$kioskEnv = Join-Path $frontend '.env.local'
if (-not (Test-Path $kioskEnv)) {
    Copy-Item (Join-Path $frontend '.env.example') $kioskEnv
    Write-Host 'Created platform/frontend/.env.local (kiosk talks to http://localhost:3001).'
}

function Restore-Env {
    if ($null -ne $previousEnv) { Write-Utf8 $envFile $previousEnv; Write-Host 'Your previous platform/backend/.env was put back.' }
    else { Remove-Item $envFile -ErrorAction SilentlyContinue }
}

Push-Location $backend
try {
    if (-not (Test-Path 'node_modules')) {
        Write-Step 'Installing API packages (npm install)'
        npm install --no-audit --no-fund
        if ($LASTEXITCODE -ne 0) { throw 'npm install failed.' }
    }
    npx prisma generate | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'prisma generate failed.' }

    # 3. Connection test.
    Write-Step 'Connecting (a sleeping free database can take up to 30 seconds to wake up)'
    'SELECT 1;' | npx prisma db execute --stdin --schema prisma/schema.prisma | Out-Null
    if ($LASTEXITCODE -ne 0) {
        Write-Host "`nCould not connect to the database." -ForegroundColor Yellow
        Show-ConnectHelp $shownHost
        Restore-Env
        exit 1
    }
    Write-Host 'Connected.'

    # 4. Tables.
    Write-Step 'Creating the tables (prisma migrate deploy)'
    npx prisma migrate deploy
    if ($LASTEXITCODE -ne 0) { throw 'prisma migrate deploy failed.' }

    # 5. Sample data only for an empty database, or when asked.
    $users = node -e "const{PrismaClient}=require('@prisma/client');const p=new PrismaClient();p.user.count().then(c=>{console.log(c);return p.`$disconnect()}).catch(e=>{console.error(e.message);process.exit(1)})"
    if ($LASTEXITCODE -ne 0) { throw 'Could not count the users in the database.' }
    $users = [int](($users | Out-String).Trim())
    if ($users -eq 0 -or $Reseed) {
        Write-Step 'Loading sample vendors, menu and demo accounts (prisma db seed)'
        npx prisma db seed
        if ($LASTEXITCODE -ne 0) { throw 'prisma db seed failed.' }
    } else {
        Write-Host "`nThe database already has $users account(s), so the sample data was not reloaded."
        Write-Host 'Use -Reseed to wipe and reload it (this affects everyone sharing the database).'
    }
}
finally { Pop-Location }

Write-Host "`nDone. FlameFlick now uses the hosted database." -ForegroundColor Green
Write-Host 'Start everything with:  powershell -ExecutionPolicy Bypass -File platform\scripts\start_local.ps1'
Write-Host 'Keep the connection string private: anyone who has it can read and change the data.'
