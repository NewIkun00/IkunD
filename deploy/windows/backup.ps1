param(
    [string]$RuntimeRoot = $PSScriptRoot,
    [string]$Destination,
    [switch]$VerifyOnly
)
$ErrorActionPreference = 'Stop'
$runtime = (Resolve-Path -LiteralPath $RuntimeRoot).Path
. (Join-Path $runtime 'common.ps1')
$env:IKUND_BACKEND_ROOT = $runtime
$tool = Join-Path $PSScriptRoot 'backup.mjs'
if (-not (Test-Path -LiteralPath $tool)) { throw 'Build the backup tool first: bun build deploy/windows/backup.source.mjs --target=node --outfile=deploy/windows/backup.mjs' }
if ($VerifyOnly) {
    if (-not $Destination) { throw 'Specify -Destination for verification.' }
    & $nodeExecutable $tool verify $Destination
    if ($LASTEXITCODE -ne 0) { throw 'Backup verification failed.' }
    return
}
if (-not $Destination) { $Destination = Join-Path $runtime ('backups\complete-' + (Get-Date -Format 'yyyyMMdd-HHmmss')) }
$Destination = [IO.Path]::GetFullPath($Destination)
if (Test-Path -LiteralPath $Destination) { throw 'Backup destination must not exist.' }
$runtimeBoundary = $runtime.TrimEnd('\') + '\'
foreach ($protected in @('data','config','secrets','app','tools','run','logs')) {
    $boundary = [IO.Path]::GetFullPath((Join-Path $runtime $protected)).TrimEnd('\')
    if ($Destination -eq $boundary -or $Destination.StartsWith($boundary + '\', [StringComparison]::OrdinalIgnoreCase)) { throw 'Backup destination overlaps runtime data.' }
}
New-Item -ItemType Directory -Path (Split-Path -Parent $Destination) -Force | Out-Null
$statePath = Join-Path $runtime 'run\cloud.json'
$wasRunning = $false
try {
    if (Test-Path -LiteralPath $statePath) {
        $state = Get-Content -LiteralPath $statePath -Raw | ConvertFrom-Json
        $component = Get-Process -Id $state.pid -ErrorAction SilentlyContinue
        if ($component) {
            if ($component.Path -ne $state.executable -or $component.StartTime.ToUniversalTime().Ticks -ne ([DateTimeOffset]$state.startedAt).UtcDateTime.Ticks) { throw 'Cloud PID identity changed; nothing stopped.' }
            $wasRunning = $true
            [IO.File]::WriteAllText((Join-Path $runtime 'run\cloud.stop'), 'stop')
            if (-not $component.WaitForExit(15000)) { throw 'Cloud did not stop gracefully; no snapshot taken.' }
        }
    }
    # Refuse a second/untracked Cloud process on the application port.
    Assert-FreeLocalPort 18787
    $env:IKUND_WRITES_STOPPED = '1'
    & $nodeExecutable $tool backup $Destination
    if ($LASTEXITCODE -ne 0) { throw 'Backup incomplete; do not use it. Inspect or retry with a new destination.' }
} finally {
    Remove-Item Env:\IKUND_WRITES_STOPPED -ErrorAction SilentlyContinue
    if ($wasRunning) {
        Start-LocalComponent 'cloud' $nodeExecutable @((Join-Path $runtime 'serve.mjs')) $runtime @(18787)
        Wait-LocalHttp 'http://127.0.0.1:18787/ready'
    }
}
Write-Output ('Complete private backup: ' + $Destination)
