$ErrorActionPreference='Stop'
$manifest=Get-Content -LiteralPath (Join-Path $PSScriptRoot 'manifest.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$allowed=[IO.Path]::GetFullPath($PSScriptRoot)+[IO.Path]::DirectorySeparatorChar
foreach($entry in $manifest.files) {
 $path=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot $entry.path))
 if(-not $path.StartsWith($allowed,[StringComparison]::OrdinalIgnoreCase)){throw 'Invalid manifest path'}
 if(-not (Test-Path -LiteralPath $path)){throw ('Missing release file: '+$entry.path)}
 if((Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash.ToLowerInvariant() -ne $entry.sha256){throw ('Release file mismatch: '+$entry.path)}
}
Write-Output ('PASS release SHA-256 verification: '+$manifest.files.Count+' files')
