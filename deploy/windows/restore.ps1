param(
    [Parameter(Mandatory=$true)][string]$Backup,
    [Parameter(Mandatory=$true)][string]$Database,
    [Parameter(Mandatory=$true)][string]$Bucket,
    [string]$RuntimeRoot = $PSScriptRoot
)
$ErrorActionPreference = 'Stop'
$runtime = (Resolve-Path -LiteralPath $RuntimeRoot).Path
. (Join-Path $runtime 'common.ps1')
$env:IKUND_BACKEND_ROOT = $runtime
$tool = Join-Path $PSScriptRoot 'backup.mjs'
if (-not (Test-Path -LiteralPath $tool)) { throw 'Build the backup tool first.' }
# No live service is stopped or reconfigured. Existing databases and buckets are rejected.
& $nodeExecutable $tool restore (Resolve-Path -LiteralPath $Backup).Path $Database $Bucket
if ($LASTEXITCODE -ne 0) { throw 'Restore failed. The live targets were not overwritten; partial new targets may remain for inspection.' }
