param([Parameter(Mandatory=$true)][string]$Email)
. (Join-Path $PSScriptRoot 'Common.ps1')
& $nodeExecutable (Join-Path $backendRoot 'app\server\admin.mjs') grant $Email
if($LASTEXITCODE -ne 0){throw 'Register and verify this account before granting administrator access'}
