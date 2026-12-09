. (Join-Path $PSScriptRoot 'Common.ps1')
$destination=Join-Path $backendRoot ('backups\database-'+(Get-Date -Format 'yyyyMMdd-HHmmss')+'.dump')
New-Item -ItemType Directory -Force -Path (Split-Path -Parent $destination) | Out-Null
& (Join-Path $pgBin 'pg_dump.exe') -h 127.0.0.1 -p $settings.postgresPort -U openpencil -d openpencil -Fc -f $destination
if($LASTEXITCODE -ne 0){throw 'Database backup failed; do not use the incomplete dump'}
& (Join-Path $pgBin 'pg_restore.exe') -l $destination *> $null
if($LASTEXITCODE -ne 0){throw 'Database dump verification failed'}
Write-Output ('Database dump created: '+$destination)
Write-Output 'This is ONLY the database. Also back up OSS objects, config and secrets at a matching recovery point. Copy backups off this server.'
