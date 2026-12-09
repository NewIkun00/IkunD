function Assert-FreeLocalPort([int]$Port) {
    $probe = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, $Port)
    try { $probe.Start() } catch { throw ('Port ' + $Port + ' is occupied by another process; nothing was stopped.') } finally { $probe.Stop() }
}
function Wait-LocalHttp([string]$Address, [int]$Seconds = 40) {
    $deadline = [DateTime]::UtcNow.AddSeconds($Seconds)
    do {
        try {
            $reply = Invoke-WebRequest -Uri $Address -UseBasicParsing -TimeoutSec 2
            if ($reply.StatusCode -eq 200) { return }
        } catch { }
        Start-Sleep -Milliseconds 500
    } while ([DateTime]::UtcNow -lt $deadline)
    throw ('Service did not become ready: ' + $Address)
}
function Start-LocalComponent([string]$Name, [string]$Executable, [string[]]$ComponentArguments, [string]$WorkingDirectory, [int[]]$Ports = @()) {
    $statePath = Join-Path $backendRoot ('run\' + $Name + '.json')
    if (Test-Path -LiteralPath $statePath) {
        $state = Get-Content -LiteralPath $statePath -Raw | ConvertFrom-Json
        $running = Get-Process -Id $state.pid -ErrorAction SilentlyContinue
        if ($running -and $running.Path -eq $Executable -and $running.StartTime.ToUniversalTime().Ticks -eq ([DateTimeOffset]$state.startedAt).UtcDateTime.Ticks) {
            Write-Output ('Already running: ' + $Name)
            return
        }
    }
    foreach ($port in $Ports) { Assert-FreeLocalPort $port }
    $component = Start-Process -FilePath $Executable -ArgumentList ($ComponentArguments | ForEach-Object { '"' + $_.Replace('"', '\"') + '"' }) -WorkingDirectory $WorkingDirectory -WindowStyle Hidden -RedirectStandardOutput (Join-Path $backendRoot ('logs\' + $Name + '.stdout.log')) -RedirectStandardError (Join-Path $backendRoot ('logs\' + $Name + '.stderr.log')) -PassThru
    @{ pid=$component.Id; startedAt=$component.StartTime.ToUniversalTime().ToString('o'); executable=$Executable } | ConvertTo-Json | Set-Content -LiteralPath $statePath -Encoding UTF8
    Start-Sleep -Milliseconds 500
    $component.Refresh()
    if ($component.HasExited) { throw ($Name + ' exited; inspect its log in logs/.') }
    Write-Output ('Started ' + $Name)
}
