$ErrorActionPreference = 'Stop'
$backendRoot = $PSScriptRoot
$projectRoot = (Resolve-Path (Join-Path $backendRoot '..\..')).Path
$sourceRoot = $projectRoot
$backendSecrets = Get-Content -LiteralPath (Join-Path $backendRoot 'secrets\service-secrets.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$pgBin = Join-Path $backendRoot 'tools\postgres\pgsql\bin'
$pgData = Join-Path $backendRoot 'data\postgres'
$nodeExecutable = (Get-Command node -ErrorAction Stop).Source
$env:PATH = (Split-Path -Parent $nodeExecutable) + ';' + $pgBin + ';' + $env:PATH
$env:PLAYWRIGHT_BROWSERS_PATH = Join-Path $projectRoot '.cache\open-pencil\playwright'
$env:DATABASE_URL = 'postgresql://openpencil:' + $backendSecrets.databasePassword + '@127.0.0.1:54329/openpencil'
$env:PGPASSWORD = $backendSecrets.databasePassword
$env:BETTER_AUTH_SECRET = $backendSecrets.authSecret
$env:S3_ACCESS_KEY_ID = $backendSecrets.s3AccessKey
$env:S3_SECRET_ACCESS_KEY = $backendSecrets.s3Secret
$env:S3_ENDPOINT = 'http://127.0.0.1:8333'
$env:S3_REGION = 'us-east-1'
$env:S3_BUCKET = 'openpencil'
$env:OPENPENCIL_CLOUD_CONFIG = Join-Path $backendRoot 'config\openpencil-cloud.toml'
$env:OPENPENCIL_CLOUD_SITE_DIR = Join-Path $backendRoot 'app\site'
$env:HOST = '127.0.0.1'
$env:PORT = '18787'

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
