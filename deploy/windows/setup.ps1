param([switch]$PrepareOnly, [switch]$SkipBuild)
$ErrorActionPreference = 'Stop'
$deploymentRoot = $PSScriptRoot
foreach ($name in @('secrets','data','logs','run','downloads','tools')) {
    New-Item -ItemType Directory -Path (Join-Path $deploymentRoot $name) -Force | Out-Null
}
function New-Secret([int]$Length = 32) {
    $bytes = New-Object byte[] $Length
    $generator = [Security.Cryptography.RandomNumberGenerator]::Create()
    try { $generator.GetBytes($bytes) } finally { $generator.Dispose() }
    return [BitConverter]::ToString($bytes).Replace('-','').ToLowerInvariant()
}
$secretsPath = Join-Path $deploymentRoot 'secrets\service-secrets.json'
if (-not (Test-Path -LiteralPath $secretsPath)) {
    $settings = @{
        databasePassword = New-Secret
        authSecret = New-Secret
        s3AccessKey = 'ikund-' + (New-Secret 8)
        s3Secret = New-Secret
    }
    $utf8 = New-Object Text.UTF8Encoding($false)
    [IO.File]::WriteAllText($secretsPath, ($settings | ConvertTo-Json), $utf8)
}
$settings = Get-Content -LiteralPath $secretsPath -Raw -Encoding UTF8 | ConvertFrom-Json
[IO.File]::WriteAllText((Join-Path $deploymentRoot 'secrets\postgres.password'), $settings.databasePassword + [Environment]::NewLine, (New-Object Text.UTF8Encoding($false)))
$s3 = @{ identities = @(@{ name='ikund'; credentials=@(@{ accessKey=$settings.s3AccessKey; secretKey=$settings.s3Secret }); actions=@('Admin','Read','Write','List','Tagging') }) }
[IO.File]::WriteAllText((Join-Path $deploymentRoot 'secrets\s3.json'), ($s3 | ConvertTo-Json -Depth 8), (New-Object Text.UTF8Encoding($false)))
if ($PrepareOnly) { Write-Output 'Local directories and fresh secrets prepared; services were not started.'; return }
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw 'Install Node.js 22+ (tested with 24.23.0) and add it to PATH.' }
if (-not (Get-Command bun -ErrorAction SilentlyContinue)) { throw 'Install Bun 1.4.4 and add it to PATH.' }
$components = Get-Content (Join-Path $deploymentRoot 'components.json') -Raw -Encoding UTF8 | ConvertFrom-Json
foreach ($component in $components) {
    $archive = Join-Path $deploymentRoot ('downloads\' + $component.archive)
    if (-not (Test-Path -LiteralPath $archive)) {
        Write-Output ('Downloading ' + $component.name)
        Invoke-WebRequest -Uri $component.url -OutFile $archive -UseBasicParsing
    }
    if ((Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash.ToLowerInvariant() -ne $component.hash) {
        throw ('Checksum mismatch: ' + $component.archive + '. Remove that archive and retry.')
    }
    $target = Join-Path $deploymentRoot ('tools\' + $component.name)
    New-Item -ItemType Directory -Path $target -Force | Out-Null
    Expand-Archive -LiteralPath $archive -DestinationPath $target -Force
}
if (-not $SkipBuild) { & (Join-Path $deploymentRoot 'build.ps1') }
Write-Output 'Setup complete. Run deploy/windows/start.ps1 to start IkunD.'
