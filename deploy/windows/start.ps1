. (Join-Path $PSScriptRoot 'common.ps1')
$postgresExecutable = Join-Path $pgBin 'postgres.exe'
if (-not (Test-Path -LiteralPath (Join-Path $pgData 'PG_VERSION'))) {
    New-Item -ItemType Directory -Path $pgData -Force | Out-Null
    & (Join-Path $pgBin 'initdb.exe') -D $pgData -U openpencil -E UTF8 --locale=C --auth=scram-sha-256 ('--pwfile=' + (Join-Path $backendRoot 'secrets\postgres.password')) 2>&1 | Out-File -LiteralPath (Join-Path $backendRoot 'logs\initdb.log') -Encoding UTF8
    if ($LASTEXITCODE -ne 0) { throw 'PostgreSQL initialization failed; inspect logs/initdb.log.' }
    $pgSettings = @("listen_addresses = '127.0.0.1'", 'port = 54329', "timezone = 'Asia/Shanghai'", "shared_buffers = '128MB'", 'max_connections = 100')
    $pgSettings | Set-Content -LiteralPath (Join-Path $pgData 'postgresql.auto.conf') -Encoding ASCII
}
& (Join-Path $pgBin 'pg_ctl.exe') -D $pgData status *> $null
if ($LASTEXITCODE -ne 0) {
    Assert-FreeLocalPort 54329
    & (Join-Path $pgBin 'pg_ctl.exe') -D $pgData -l (Join-Path $backendRoot 'logs\postgres.log') -w -t 40 start
    if ($LASTEXITCODE -ne 0) { throw 'PostgreSQL did not start.' }
} else { Write-Output 'Already running: postgres' }
$databaseExists = & (Join-Path $pgBin 'psql.exe') -h 127.0.0.1 -p 54329 -U openpencil -d postgres -Atqc "SELECT 1 FROM pg_database WHERE datname='openpencil'"
if ($LASTEXITCODE -ne 0) { throw 'PostgreSQL authentication check failed.' }
if ($databaseExists -ne '1') {
    & (Join-Path $pgBin 'createdb.exe') -h 127.0.0.1 -p 54329 -U openpencil openpencil
    if ($LASTEXITCODE -ne 0) { throw 'Database creation failed.' }
}
New-Item -ItemType Directory -Path (Join-Path $backendRoot 'data\seaweedfs'),(Join-Path $backendRoot 'data\mailpit') -Force | Out-Null
$storageArguments = @('server', '-dir=.', '-ip=127.0.0.1', '-ip.bind=127.0.0.1', '-master.port=9333', '-master.volumeSizeLimitMB=128', '-volume.port=8088', '-volume.max=128', '-filer.port=8888', '-s3', '-s3.port=8333', '-s3.port.iceberg=0', ('-s3.config=' + (Join-Path $backendRoot 'secrets\s3.json')))
Start-LocalComponent 'seaweedfs' (Join-Path $backendRoot 'tools\seaweedfs\weed.exe') $storageArguments (Join-Path $backendRoot 'data\seaweedfs') @(8333,9333,8888,8088,18333,19333,18888,18088)
Wait-LocalHttp 'http://127.0.0.1:9333/cluster/status'
$mailArguments = @('--listen','127.0.0.1:8025','--smtp','127.0.0.1:1025','--database',(Join-Path $backendRoot 'data\mailpit\mailpit.db'),'--disable-version-check','--smtp-disable-rdns')
Start-LocalComponent 'mailpit' (Join-Path $backendRoot 'tools\mailpit\mailpit.exe') $mailArguments $backendRoot @(8025,1025)
Wait-LocalHttp 'http://127.0.0.1:8025'
& $nodeExecutable (Join-Path $backendRoot 'init-storage.mjs')
if ($LASTEXITCODE -ne 0) { throw 'Object storage initialization failed.' }
Start-LocalComponent 'cloud' $nodeExecutable @((Join-Path $backendRoot 'serve.mjs')) $backendRoot @(18787)
Wait-LocalHttp 'http://127.0.0.1:18787/ready'
Write-Output 'IkunD ready: http://127.0.0.1:18787'
Write-Output 'Local verification mailbox: http://127.0.0.1:8025'
