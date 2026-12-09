. (Join-Path $PSScriptRoot 'Common.ps1')
& $nodeExecutable (Join-Path $backendRoot 'storage-check.mjs')
if($LASTEXITCODE -ne 0){throw 'Object storage validation failed; do not publish the website until resolved'}
