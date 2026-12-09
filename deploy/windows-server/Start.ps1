param([switch]$WithoutProxy)
. (Join-Path $PSScriptRoot 'Common.ps1')
. (Join-Path $PSScriptRoot 'Process.ps1')
if(-not (Test-Path -LiteralPath (Join-Path $pgData 'PG_VERSION'))) {
 New-Item -ItemType Directory -Force -Path $pgData | Out-Null
 & (Join-Path $pgBin 'initdb.exe') -D $pgData -U openpencil -E UTF8 --locale=C --auth=scram-sha-256 ('--pwfile='+(Join-Path $backendRoot 'secrets\postgres.password')) *> (Join-Path $backendRoot 'logs\initdb.log')
 if($LASTEXITCODE -ne 0){throw 'PostgreSQL initialization failed: logs/initdb.log'}
 @("listen_addresses = '127.0.0.1'",('port = '+$settings.postgresPort),"timezone = 'Asia/Shanghai'","shared_buffers = '128MB'",'max_connections = 100') | Set-Content -LiteralPath (Join-Path $pgData 'postgresql.auto.conf') -Encoding ASCII
}
& (Join-Path $pgBin 'pg_ctl.exe') -D $pgData status *> $null
if($LASTEXITCODE -ne 0) {
 Assert-FreeLocalPort $settings.postgresPort
 & (Join-Path $pgBin 'pg_ctl.exe') -D $pgData -l (Join-Path $backendRoot 'logs\postgres.log') -w -t 40 start
 if($LASTEXITCODE -ne 0){throw 'PostgreSQL did not start'}
}
$exists=& (Join-Path $pgBin 'psql.exe') -h 127.0.0.1 -p $settings.postgresPort -U openpencil -d postgres -Atqc "SELECT 1 FROM pg_database WHERE datname='openpencil'"
if($LASTEXITCODE -ne 0){throw 'Database authentication failed'}
if($exists -ne '1') {& (Join-Path $pgBin 'createdb.exe') -h 127.0.0.1 -p $settings.postgresPort -U openpencil openpencil;if($LASTEXITCODE -ne 0){throw 'Database creation failed'}}
Start-LocalComponent 'cloud' $nodeExecutable @((Join-Path $backendRoot 'serve.mjs')) $backendRoot @($settings.nodePort)
Wait-LocalHttp ('http://127.0.0.1:'+$settings.nodePort+'/ready') 60
if(-not $WithoutProxy) {
 $uri=[Uri]$settings.publicUrl
 $ports=if($uri.Scheme -eq 'https'){@(80,$uri.Port) | Select-Object -Unique}else{@($uri.Port)}
 Start-LocalComponent 'caddy' (Join-Path $backendRoot 'tools\caddy\caddy.exe') @('run','--config',(Join-Path $backendRoot 'config\Caddyfile'),'--adapter','caddyfile') $backendRoot $ports
}
Write-Output ('Backend ready. Website: '+$settings.publicUrl+'/files')
