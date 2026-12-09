. (Join-Path $PSScriptRoot 'Common.ps1')
Write-Output '=== SMTP connection / TLS / authentication (no message is sent) ==='
& $nodeExecutable (Join-Path $backendRoot 'mail-check.mjs')
Write-Output '=== Latest registration email delivery states (no password, token or message body) ==='
$query='SELECT kind, status, attempt_count, last_error_code, transport, created_at, accepted_at FROM transactional_email WHERE kind = ''email-verification'' ORDER BY created_at DESC LIMIT 5;'
& (Join-Path $pgBin 'psql.exe') -h 127.0.0.1 -p $settings.postgresPort -U openpencil -d openpencil -P pager=off -c $query
if($LASTEXITCODE -ne 0){throw 'Could not read email delivery status; confirm database is running.'}
Write-Output 'accepted = SMTP server accepted it, not proof of inbox delivery. pending/failed = server delivery is incomplete. Zero rows = no verification message was queued in this database.'
