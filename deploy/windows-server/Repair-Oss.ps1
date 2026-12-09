$ErrorActionPreference='Stop'
$root=$PSScriptRoot
$config=Join-Path $root 'config\openpencil-cloud.toml'
if(-not (Test-Path -LiteralPath $config)){throw 'Extract this patch into C:\IkunD, next to Check-Storage.ps1, then run it there.'}
$statePath=Join-Path $root 'run\cloud.json'
if(Test-Path -LiteralPath $statePath){$state=Get-Content $statePath -Raw | ConvertFrom-Json;if(Get-Process -Id $state.pid -ErrorAction SilentlyContinue){throw 'Run Stop.ps1 before applying the configuration change.'}}
$text=[IO.File]::ReadAllText($config)
if($text -notmatch '(?m)^bucket = "ikund-data-prod"\r?$' -or $text -notmatch '(?m)^region = "cn-beijing"\r?$'){throw 'This repair is only for the confirmed Beijing ikund-data-prod deployment; no configuration was changed.'}
$old='endpoint = "https://oss-cn-beijing.aliyuncs.com"'
$new='endpoint = "https://s3.oss-cn-beijing.aliyuncs.com"'
if($text.Contains($old)){Copy-Item -LiteralPath $config -Destination ($config+'.before-s3-fix-'+(Get-Date -Format 'yyyyMMddHHmmss'));$text=$text.Replace($old,$new);[IO.File]::WriteAllText($config,$text,[Text.UTF8Encoding]::new($false))}elseif(-not $text.Contains($new)){throw 'Unexpected endpoint; nothing was changed.'}
Write-Output 'Endpoint configured: https://s3.oss-cn-beijing.aliyuncs.com'
Write-Output 'Credentials, SMTP settings, database and business objects were not modified.'
Write-Output 'Next: powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Check-Storage.ps1'
