# FlameFlick - helpers shared by setup_cloud_db.ps1 and setup_production_db.ps1 (dot-sourced).

# Turns whatever was pasted (a bare URL, a quoted URL, or a whole "psql '...'" command) into a
# connection string Prisma can use for migrations. Returns $null if no URL is found.
function ConvertTo-PrismaUrl([string]$raw) {
    $m = [regex]::Match($raw, 'postgres(ql)?://[^\s''"]+')
    if (-not $m.Success) { return $null }
    $url = $m.Value
    $parts = $url.Split('?', 2)
    $base = $parts[0]
    $query = [ordered]@{}
    if ($parts.Count -gt 1) {
        foreach ($pair in $parts[1].Split('&')) {
            if (-not $pair) { continue }
            $kv = $pair.Split('=', 2)
            $query[$kv[0]] = if ($kv.Count -gt 1) { $kv[1] } else { '' }
        }
    }
    $hostPart = ($base -replace '^postgres(ql)?://[^@]*@', '').Split('/')[0]
    $isLocal = $hostPart -match '^(localhost|127\.0\.0\.1|\[::1\])(:|$)'

    # Neon: the pooled address (...-pooler.region.aws.neon.tech) cannot run migrations; the same
    # address without "-pooler" is the direct connection to the same database.
    if ($hostPart -match '-pooler\.[^/]*neon\.tech') {
        $base = $base.Replace($hostPart, ($hostPart -replace '-pooler\.', '.'))
        Write-Host 'Using the direct Neon address instead of the pooled one (needed for migrations).'
    }
    # Supabase: port 6543 is the transaction pooler, which migrations do not support; 5432 on the
    # same pooler host is session mode, which does.
    if ($hostPart -match 'pooler\.supabase\.com:6543$') {
        $base = $base.Replace($hostPart, ($hostPart -replace ':6543$', ':5432'))
        $query.Remove('pgbouncer')
        Write-Host 'Using the Supabase session pooler (port 5432) instead of the transaction pooler (6543).'
    }
    # Prisma does not understand channel_binding (Neon adds it); TLS is still required below.
    $query.Remove('channel_binding')
    if (-not $isLocal -and -not $query.Contains('sslmode')) { $query['sslmode'] = 'require' }
    # Free hosted databases sleep when idle and take a few seconds to wake up.
    if (-not $query.Contains('connect_timeout')) { $query['connect_timeout'] = '30' }
    if (-not $query.Contains('schema')) { $query['schema'] = 'public' }

    $q = ($query.Keys | ForEach-Object { "$_=$($query[$_])" }) -join '&'
    return "$base`?$q"
}

# Reads a secret from the keyboard without showing it or saving it in the command history.
function Read-Secret([string]$prompt) {
    $secure = Read-Host $prompt -AsSecureString
    $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr) }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
}

# "host:port/database" part of a connection string, safe to print (no user name or password).
function Get-DbLabel([string]$url) {
    return (($url -replace '^postgres(ql)?://[^@]*@', '').Split('?')[0])
}

# Explains a failed connection, spotting the common case of a DNS server that refuses database hosts.
function Show-ConnectHelp([string]$shownHost) {
    $dbHost = $shownHost.Split('/')[0] -replace ':\d+$', ''
    $localDns = $true
    try { Resolve-DnsName $dbHost -Type A -DnsOnly -ErrorAction Stop | Out-Null } catch { $localDns = $false }
    $publicDns = $true
    try { Resolve-DnsName $dbHost -Type A -DnsOnly -Server 1.1.1.1 -ErrorAction Stop | Out-Null } catch { $publicDns = $false }
    if (-not $localDns -and $publicDns) {
        Write-Host "This PC's DNS server (usually your router, phone hotspot or internet provider) refuses to look up"
        Write-Host "'$dbHost', but public DNS finds it. Switch this PC to a public DNS"
        Write-Host '(1.1.1.1 / 8.8.8.8; see "Cannot reach the database" in docs/setup-guide.md) and run the script again.'
    } else {
        Write-Host 'Check that the connection string was copied completely (including the password) and that this PC is online.'
    }
}
