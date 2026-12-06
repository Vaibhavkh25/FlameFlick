# FlameFlick - prepare the PRODUCTION database (for example a separate "live" branch in Neon).
#
# What it does:
#   1. Asks for the production connection string (hidden). It is not written to any file.
#   2. Refuses to continue if it points at the same database as your local platform/backend/.env,
#      so the live site never shares data with development.
#   3. Creates the tables (prisma migrate deploy).
#   4. For an empty database, loads the sample vendors and menu, with the three seeded accounts
#      (admin, vendor, customer) given ONE NEW RANDOM PASSWORD instead of the public demo password.
#      The password is shown once: save it in a password manager.
#   5. Copies the connection string, ready for the hosting provider, to the clipboard.
#
# Run from the FlameFlick folder:
#   powershell -ExecutionPolicy Bypass -File platform\scripts\setup_production_db.ps1
# Options:
#   -Reseed   wipe the production database and load the sample data again (DELETES ALL LIVE DATA)

param(
    [switch]$Reseed
)

$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$backend = Join-Path $root 'platform\backend'
. (Join-Path $PSScriptRoot 'lib\db-common.ps1')

function Write-Step([string]$text) { Write-Host "`n==> $text" -ForegroundColor Cyan }

# Readable random password: no look-alike characters, unbiased choice from the alphabet.
function New-Password([int]$length) {
    $alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    $buf = New-Object byte[] 1
    $chars = while ($length -gt 0) {
        $rng.GetBytes($buf)
        if ($buf[0] -lt 228) { $alphabet[$buf[0] % 57]; $length-- }   # 228 = 4 * 57
    }
    return -join $chars
}

$raw = $env:FLAMEFLICK_PRODUCTION_DATABASE_URL
if (-not $raw) {
    Write-Host 'Paste the connection string of the PRODUCTION database and press Enter.'
    Write-Host 'In Neon: open the "live" branch, click Connect, show the password, copy.'
    $raw = Read-Secret 'Production connection string'
}

Write-Step 'Checking the connection string'
$databaseUrl = ConvertTo-PrismaUrl $raw
if (-not $databaseUrl -or $databaseUrl -notmatch '^postgres(ql)?://[^:/@]+:[^@]+@') {
    Write-Host 'That is not a complete PostgreSQL connection string (postgresql://user:password@host/db). Nothing was changed.' -ForegroundColor Yellow
    exit 1
}
$label = Get-DbLabel $databaseUrl
Write-Host "Production database: $label"
if ($label -match '^(localhost|127\.0\.0\.1)') {
    Write-Host 'That is a database on this PC, not a hosted one. Nothing was changed.' -ForegroundColor Yellow
    exit 1
}

$envFile = Join-Path $backend '.env'
if (Test-Path $envFile) {
    $devLine = Get-Content $envFile | Where-Object { $_ -match '^DATABASE_URL=' } | Select-Object -First 1
    if ($devLine) {
        $devUrl = ConvertTo-PrismaUrl ($devLine -replace '^DATABASE_URL=', '')
        if ($devUrl -and (Get-DbLabel $devUrl) -eq $label) {
            Write-Host "`nThis is the same database your PC uses for development (platform/backend/.env)." -ForegroundColor Yellow
            Write-Host 'Create a separate production branch or database and use its connection string. Nothing was changed.'
            exit 1
        }
    }
}

$saved = @{ DATABASE_URL = $env:DATABASE_URL; SEED_DEMO_PASSWORD = $env:SEED_DEMO_PASSWORD; NODE_ENV = $env:NODE_ENV }
Push-Location $backend
try {
    # Values set here win over platform/backend/.env for these commands only.
    $env:DATABASE_URL = $databaseUrl
    $env:NODE_ENV = 'development'   # the seed script refuses to run with NODE_ENV=production

    if (-not (Test-Path 'node_modules')) {
        Write-Step 'Installing API packages (npm install)'
        npm install --no-audit --no-fund
        if ($LASTEXITCODE -ne 0) { throw 'npm install failed.' }
    }
    npx prisma generate | Out-Null

    Write-Step 'Connecting (a sleeping free database can take up to 30 seconds to wake up)'
    'SELECT 1;' | npx prisma db execute --stdin --schema prisma/schema.prisma | Out-Null
    if ($LASTEXITCODE -ne 0) {
        Write-Host "`nCould not connect to the production database. Nothing was changed." -ForegroundColor Yellow
        Show-ConnectHelp $label
        exit 1
    }
    Write-Host 'Connected.'

    Write-Step 'Creating the tables (prisma migrate deploy)'
    npx prisma migrate deploy
    if ($LASTEXITCODE -ne 0) { throw 'prisma migrate deploy failed.' }

    $users = node -e "const{PrismaClient}=require('@prisma/client');const p=new PrismaClient();p.user.count().then(c=>{console.log(c);return p.`$disconnect()}).catch(e=>{console.error(e.message);process.exit(1)})"
    if ($LASTEXITCODE -ne 0) { throw 'Could not count the users in the database.' }
    $users = [int](($users | Out-String).Trim())

    $password = $null
    if ($users -gt 0 -and $Reseed) {
        Write-Host "`nThe production database has $users account(s). -Reseed will DELETE all of them, with every order." -ForegroundColor Yellow
        if ((Read-Host "Type the word WIPE to continue") -cne 'WIPE') { Write-Host 'Stopped. Nothing was deleted.'; exit 1 }
    }
    if ($users -eq 0 -or $Reseed) {
        Write-Step 'Loading sample vendors and menu, with a new password for the seeded accounts'
        $password = New-Password 20
        $env:SEED_DEMO_PASSWORD = $password
        npx prisma db seed
        if ($LASTEXITCODE -ne 0) { throw 'prisma db seed failed.' }
    } else {
        Write-Host "`nThe production database already has $users account(s); its data was kept."
        # A branch copied from development still has accounts with the public demo password.
        $demo = node -e "const{PrismaClient}=require('@prisma/client');const b=require('bcryptjs');const p=new PrismaClient();p.user.findMany({select:{email:true,passwordHash:true}}).then(async us=>{for(const u of us){if(await b.compare('flameflick-demo',u.passwordHash))console.log(u.email)}return p.`$disconnect()}).catch(e=>{console.error(e.message);process.exit(1)})"
        if ($LASTEXITCODE -ne 0) { throw 'Could not check the accounts for the demo password.' }
        $demo = @($demo | Where-Object { $_ })
        if ($demo.Count -gt 0) {
            Write-Host "`nWARNING: these accounts still use the PUBLIC demo password 'flameflick-demo':" -ForegroundColor Red
            $demo | ForEach-Object { Write-Host "    $_" -ForegroundColor Red }
            Write-Host 'Anyone who reads the repository could sign in as them. Run this script again with -Reseed' -ForegroundColor Red
            Write-Host '(wipes this database and sets a new random password), or change each password before going live.' -ForegroundColor Red
        }
    }
}
finally {
    foreach ($k in $saved.Keys) { Set-Item "Env:$k" -Value $saved[$k] -ErrorAction SilentlyContinue; if (-not $saved[$k]) { Remove-Item "Env:$k" -ErrorAction SilentlyContinue } }
    Pop-Location
}

Set-Clipboard -Value $databaseUrl
Write-Host "`nDone. The production database is ready." -ForegroundColor Green
if ($password) {
    Write-Host ''
    Write-Host 'Password for admin@flameflick.test, vendor@flameflick.test and customer@flameflick.test on the LIVE site:' -ForegroundColor Yellow
    Write-Host "    $password" -ForegroundColor Yellow
    Write-Host 'It is shown only now and is not saved anywhere. Store it in a password manager.'
    Write-Host 'After the first sign-in you can change each one under Profile -> Change password.'
}
Write-Host ''
Write-Host 'The production connection string is now on your clipboard.'
Write-Host 'Paste it as DATABASE_URL on Render (see docs/deployment.md). Do not save it in the repository.'
