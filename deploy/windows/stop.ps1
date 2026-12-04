. (Join-Path $PSScriptRoot 'common.ps1')
foreach ($name in @('cloud','mailpit','seaweedfs')) {
    $statePath = Join-Path $backendRoot ('run\' + $name + '.json')
    if (-not (Test-Path -LiteralPath $statePath)) { continue }
    $state = Get-Content -LiteralPath $statePath -Raw | ConvertFrom-Json
    $component = Get-Process -Id $state.pid -ErrorAction SilentlyContinue
    if ($component) {
        if ($component.Path -ne $state.executable -or $component.StartTime.ToUniversalTime().Ticks -ne ([DateTimeOffset]$state.startedAt).UtcDateTime.Ticks) {
            throw ('Recorded PID belongs to another process; did not stop ' + $name)
        }
        if ($name -eq 'cloud') {
            [System.IO.File]::WriteAllText((Join-Path $backendRoot 'run\cloud.stop'),'stop')
            if (-not $component.WaitForExit(15000)) { throw 'Cloud did not shut down gracefully; data services were left running.' }
        } else {
            Stop-Process -Id $component.Id -ErrorAction Stop
        }
        Write-Output ('Stopped ' + $name)
    }
    Remove-Item -LiteralPath $statePath -Force
}
if (Test-Path -LiteralPath (Join-Path $pgData 'postmaster.pid')) {
    & (Join-Path $pgBin 'pg_ctl.exe') -D $pgData -m fast -w -t 40 stop
    if ($LASTEXITCODE -ne 0) { throw 'PostgreSQL shutdown failed.' }
}
Write-Output 'Stopped local backend services. Stored data was preserved.'
