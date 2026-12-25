# Local drafts only. The development key has no rights on cubisshop.ro.
param([string]$LanIp, [string]$Php = 'C:\xampp\php\php.exe')
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$settings = Join-Path $root '.env.development.local'
$router = Join-Path $PSScriptRoot 'preview-catalog-filters.php'
$addresses = @('127.0.0.1')
if ($LanIp) {
    if ($LanIp -notmatch '^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)' -or
        !(Get-NetIPAddress -IPAddress $LanIp -AddressFamily IPv4 -ErrorAction SilentlyContinue)) {
        throw 'Use an assigned private IPv4 address.'
    }
    $addresses += $LanIp
}
$line = 'EXPO_PUBLIC_CUBIS_FILTER_PREVIEW_KEY'
$contents = if (Test-Path -LiteralPath $settings) { [IO.File]::ReadAllText($settings) } else { '' }
if ($contents -match "(?m)^$line=([a-f0-9]{32})\r?$") {
    $previewKey = $Matches[1]
} else {
    if ($contents -match $line) { throw 'Existing filter preview key has an unexpected format.' }
    $previewKey = [guid]::NewGuid().ToString('N')
    $newline = [Environment]::NewLine
    [IO.File]::AppendAllText($settings, "$newline$line=$previewKey$newline")
}
$oldKey = $env:CUBIS_FILTER_PREVIEW_KEY
try {
    $env:CUBIS_FILTER_PREVIEW_KEY = $previewKey
    foreach ($address in $addresses) {
        $endpoint = "http://${address}:4175/catalog-filters-api.php"
        if (!(Get-NetTCPConnection -LocalPort 4175 -LocalAddress $address -State Listen -ErrorAction SilentlyContinue)) {
            $server = Start-Process -FilePath $Php -WindowStyle Hidden -PassThru -WorkingDirectory $root -ArgumentList @('-S', "${address}:4175", ('"' + $router + '"'))
            Start-Sleep -Milliseconds 400
            if ($server.HasExited) { throw "Cannot start $endpoint" }
        }
        if (!(Invoke-RestMethod -Uri $endpoint -TimeoutSec 4).version) { throw "Cannot reach $endpoint" }
        Write-Output "Filter preview ready at $endpoint"
    }
} finally {
    $env:CUBIS_FILTER_PREVIEW_KEY = $oldKey
}
