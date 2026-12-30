# Fresh private database per run. Requires the PHP and MariaDB binaries bundled with XAMPP.
param([string]$Xampp = 'C:\xampp')
$ErrorActionPreference = 'Stop'
$bin = Join-Path $Xampp 'mysql\bin'
$php = Join-Path $Xampp 'php\php.exe'
$root = [IO.Path]::GetFullPath([IO.Path]::GetTempPath())
$leaf = 'cubis-flow-' + [guid]::NewGuid().ToString('N')
$dir = Join-Path $root $leaf
$test = Join-Path $PSScriptRoot 'smartbill_checkout_integration_test.php'
$server = $null
$original = @{}
foreach ($name in 'MYSQL_PWD','CUBIS_TEST_PASSWORD','CUBIS_TEST_PORT','CUBIS_TEST_DB_DIR') {
    $original[$name] = [Environment]::GetEnvironmentVariable($name, 'Process')
}
New-Item -ItemType Directory -Path $dir -ErrorAction Stop | Out-Null
try {
    $listener = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, 0)
    $listener.Start()
    $port = $listener.LocalEndpoint.Port
    $listener.Stop()
    $env:CUBIS_TEST_DB_DIR = Join-Path $dir 'db'
    $env:CUBIS_TEST_PORT = $port
    $env:CUBIS_TEST_PASSWORD = [guid]::NewGuid().ToString('N')
    & "$bin\mysql_install_db.exe" "--datadir=$env:CUBIS_TEST_DB_DIR" "--port=$port" "--password=$env:CUBIS_TEST_PASSWORD" --silent
    if ($LASTEXITCODE) { throw 'Cannot initialize disposable MariaDB.' }
    $arguments = @(
        '--no-defaults', ('--basedir="' + (Join-Path $Xampp 'mysql') + '"'),
        ('--datadir="' + $env:CUBIS_TEST_DB_DIR + '"'), "--port=$port", '--bind-address=127.0.0.1',
        '--max-connections=10', '--innodb-buffer-pool-size=32M', ('--secure-file-priv="' + $dir + '"'),
        '--skip-log-bin', '--console'
    )
    $server = Start-Process -FilePath "$bin\mysqld.exe" -ArgumentList $arguments -WindowStyle Hidden -PassThru -RedirectStandardError "$dir\server.log" -RedirectStandardOutput "$dir\out.log"
    $env:MYSQL_PWD = $env:CUBIS_TEST_PASSWORD
    $connection = @('--no-defaults', '--host=127.0.0.1', "--port=$port", '--user=root', '--connect-timeout=1')
    $ready = $false
    for ($i = 0; $i -lt 100 -and !$server.HasExited; $i++) {
        Start-Sleep -Milliseconds 150
        & "$bin\mysqladmin.exe" @connection ping --silent 2>$null | Out-Null
        if (!$LASTEXITCODE) { $ready = $true; break }
    }
    if (!$ready -or $server.HasExited) { throw 'Disposable MariaDB did not start.' }
    & $php -d extension=gd -d extension=zip -d 'disable_functions=stream_socket_client,fsockopen,curl_exec,mail' -d "error_log=$dir\php.log" -d display_errors=1 -d error_reporting=24575 $test
    if ($LASTEXITCODE) {
        if (Test-Path -LiteralPath "$dir\php.log") { Get-Content -LiteralPath "$dir\php.log" -Tail 8 }
        throw 'SmartBill checkout test failed.'
    }
    & node (Join-Path $PSScriptRoot 'automation_http_test.mjs') $php
    if ($LASTEXITCODE) { throw 'Automation HTTP test failed.' }
} finally {
    try {
        if ($server -and !$server.HasExited) {
            & "$bin\mysqladmin.exe" @connection shutdown | Out-Null
            if (!$server.WaitForExit(15000)) { throw "Cannot stop disposable MariaDB. Data retained in $dir" }
        }
        $actual = (Resolve-Path -LiteralPath $dir).ProviderPath
        if ($actual -ne [IO.Path]::GetFullPath((Join-Path $root $leaf)) -or (Get-Item -LiteralPath $actual).LinkType) {
            throw 'Unexpected temporary directory. Cleanup skipped.'
        }
        Remove-Item -LiteralPath $actual -Recurse -Force
    } finally {
        foreach ($name in $original.Keys) {
            [Environment]::SetEnvironmentVariable($name, $original[$name], 'Process')
        }
    }
}
