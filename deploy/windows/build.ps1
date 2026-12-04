$ErrorActionPreference = 'Stop'
$repositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
Push-Location $repositoryRoot
try {
    & node (Join-Path $repositoryRoot 'deploy\build.mjs')
    if ($LASTEXITCODE -ne 0) { throw 'IkunD build failed.' }
    $serverTarget = Join-Path $PSScriptRoot 'app\server'
    $siteTarget = Join-Path $PSScriptRoot 'app\site'
    # Replace generated output only, after checking the exact paths.
    foreach ($target in @($serverTarget, $siteTarget)) {
        $absolute = [IO.Path]::GetFullPath($target)
        $allowed = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot 'app')) + [IO.Path]::DirectorySeparatorChar
        if (-not $absolute.StartsWith($allowed, [StringComparison]::OrdinalIgnoreCase)) { throw 'Build path escaped app/.' }
        if (Test-Path -LiteralPath $absolute) { Remove-Item -LiteralPath $absolute -Recurse -Force }
        New-Item -ItemType Directory -Path $absolute -Force | Out-Null
    }
    Copy-Item -Path (Join-Path $repositoryRoot 'packages\cloud\dist-standalone\*') -Destination $serverTarget -Recurse -Force
    Copy-Item -Path (Join-Path $repositoryRoot 'dist-cloud\*') -Destination $siteTarget -Recurse -Force
    Write-Output 'Windows app/server and app/site updated. Restart IkunD after a successful build.'
} finally { Pop-Location }
