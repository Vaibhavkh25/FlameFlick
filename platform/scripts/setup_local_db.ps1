# FlameFlick - set up the API's database on a PostgreSQL that is already installed on this Windows PC.
#
# What it does (safe to run again):
#   1. Asks for the password of your PostgreSQL superuser ("postgres") and uses it only for this run.
#   2. Creates a login role "flameflick" with a random password.
#   3. Creates a tablespace on another drive (default D:\FlameFlickData\postgres) so FlameFlick's data
#      does not use space on the drive where PostgreSQL itself is installed.
#   4. Creates the database "flameflick" there. Your other databases are not touched.
#   5. Writes platform/backend/.env (DATABASE_URL, random JWT_SECRET) and platform/frontend/.env.local.
#   6. Creates the tables (prisma migrate deploy) and, for a new database, loads the sample data.
#
# Run from the FlameFlick folder:
#   powershell -ExecutionPolicy Bypass -File platform\scripts\setup_local_db.ps1
# Options:
#   -PgBin "C:\Program Files\PostgreSQL\17\bin"   folder with psql.exe
#   -Port 5432                                     PostgreSQL port
#   -DataDir "D:\FlameFlickData\postgres"          where FlameFlick's tables are stored
#   -Reseed                                        reload the sample data (WIPES FlameFlick data)

param(
    [string]$PgBin = 'C:\Program Files\PostgreSQL\17\bin',
    [int]$Port = 5432,
    [string]$SuperUser = 'postgres',
    [string]$DataDir = 'D:\FlameFlickData\postgres',
    [string]$ServiceAccount = 'NT AUTHORITY\NetworkService',
    [switch]$Reseed
)

$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$backend = Join-Path $root 'platform\backend'
$frontend = Join-Path $root 'platform\frontend'
$psql = Join-Path $PgBin 'psql.exe'

function Write-Step([string]$text) { Write-Host "`n==> $text" -ForegroundColor Cyan }
function New-Secret([int]$bytes) {
    $b = New-Object byte[] $bytes
    [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b)
    -join ($b | ForEach-Object { $_.ToString('x2') })
}
function Write-Utf8([string]$path, [string]$text) {
    [IO.File]::WriteAllText($path, $text, (New-Object Text.UTF8Encoding($false)))
}
function Invoke-Sql([string]$sql) {
    $out = & $psql -h localhost -p $Port -U $SuperUser -d postgres -v ON_ERROR_STOP=1 -tA -c $sql
    if ($LASTEXITCODE -ne 0) { throw "PostgreSQL reported an error for: $sql" }
    return (($out | Out-String).Trim())
}

if (-not (Test-Path $psql)) { throw "psql.exe was not found in '$PgBin'. Run again with -PgBin pointing to your PostgreSQL 'bin' folder." }

$hadPassword = [bool]$env:PGPASSWORD
if (-not $hadPassword) {
    $secure = Read-Host "Password of the PostgreSQL '$SuperUser' user (the one you chose when installing PostgreSQL)" -AsSecureString
    $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    try { $env:PGPASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr) }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
}

try {
    Write-Step "Connecting to PostgreSQL on localhost:$Port as '$SuperUser'"
    $version = & $psql -h localhost -p $Port -U $SuperUser -d postgres -tA -c 'SHOW server_version'
    if ($LASTEXITCODE -ne 0) {
        Write-Host "`nCould not sign in to PostgreSQL as '$SuperUser'. Nothing was changed." -ForegroundColor Yellow
        Write-Host 'Check the password (it is the one used for pgAdmin, too) and run the script again.'
        Write-Host 'If it is forgotten, see "Forgotten postgres password" in docs/setup-guide.md.'
        exit 1
    }
    Write-Host "Connected (PostgreSQL $(($version | Out-String).Trim()))."

    Write-Step "Creating the 'flameflick' login role"
    $rolePassword = New-Secret 24
    if ((Invoke-Sql "SELECT 1 FROM pg_roles WHERE rolname = 'flameflick'") -eq '1') {
        Invoke-Sql "ALTER ROLE flameflick WITH LOGIN PASSWORD '$rolePassword'" | Out-Null
        Write-Host 'Role existed; its password was reset and saved to platform/backend/.env.'
    } else {
        Invoke-Sql "CREATE ROLE flameflick WITH LOGIN PASSWORD '$rolePassword'" | Out-Null
        Write-Host 'Role created.'
    }

    Write-Step "Preparing the tablespace folder $DataDir"
    $tsExists = (Invoke-Sql "SELECT 1 FROM pg_tablespace WHERE spcname = 'flameflick_ts'") -eq '1'
    if (-not $tsExists) {
        New-Item -ItemType Directory -Force -Path $DataDir | Out-Null
        if (Get-ChildItem -Force $DataDir) { throw "'$DataDir' is not empty. Choose an empty folder with -DataDir." }
        # The PostgreSQL service must be able to write here.
        & icacls $DataDir /grant "${ServiceAccount}:(OI)(CI)F" | Out-Null
        if ($LASTEXITCODE -ne 0) { throw "Could not give '$ServiceAccount' access to $DataDir." }
        $location = $DataDir -replace '\\', '/'
        Invoke-Sql "CREATE TABLESPACE flameflick_ts OWNER flameflick LOCATION '$location'" | Out-Null
        Write-Host 'Tablespace created.'
    } else {
        Write-Host 'Tablespace already exists.'
    }

    Write-Step "Creating the 'flameflick' database"
    $newDatabase = (Invoke-Sql "SELECT 1 FROM pg_database WHERE datname = 'flameflick'") -ne '1'
    if ($newDatabase) {
        Invoke-Sql "CREATE DATABASE flameflick OWNER flameflick TABLESPACE flameflick_ts ENCODING 'UTF8' TEMPLATE template0" | Out-Null
        Write-Host 'Database created.'
    } else {
        Write-Host 'Database already exists; keeping its data.'
    }
}
finally {
    if (-not $hadPassword) { Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue }
}

Write-Step 'Writing configuration files'
$databaseUrl = "postgresql://flameflick:$rolePassword@localhost:$Port/flameflick?schema=public"
$envFile = Join-Path $backend '.env'
if (Test-Path $envFile) {
    $lines = Get-Content $envFile -Encoding UTF8 | Where-Object { $_ -notmatch '^DATABASE_URL=' }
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
} else {
    Write-Host 'platform/frontend/.env.local already exists; left as it is.'
}

Push-Location $backend
try {
    if (-not (Test-Path 'node_modules')) {
        Write-Step 'Installing API packages (npm install)'
        npm install --no-audit --no-fund
        if ($LASTEXITCODE -ne 0) { throw 'npm install failed.' }
    }
    Write-Step 'Creating the tables (prisma migrate deploy)'
    npx prisma generate | Out-Null
    npx prisma migrate deploy
    if ($LASTEXITCODE -ne 0) { throw 'prisma migrate deploy failed.' }

    if ($newDatabase -or $Reseed) {
        Write-Step 'Loading sample vendors, menu and demo accounts (prisma db seed)'
        npx prisma db seed
        if ($LASTEXITCODE -ne 0) { throw 'prisma db seed failed.' }
    } else {
        Write-Host "`nSample data not reloaded (database already existed). Use -Reseed to wipe and reload it."
    }
}
finally { Pop-Location }

Write-Host "`nDone. FlameFlick's database is ready." -ForegroundColor Green
Write-Host 'Start everything with:  powershell -ExecutionPolicy Bypass -File platform\scripts\start_local.ps1'
