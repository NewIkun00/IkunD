param(
 [Parameter(Mandatory=$true)][string]$PublicUrl,
 [Parameter(Mandatory=$true)][string]$OssEndpoint,
 [Parameter(Mandatory=$true)][string]$OssRegion,
 [Parameter(Mandatory=$true)][string]$OssBucket,
 [string]$PublicAssetsHost='',
 [string]$SmtpHost='', [int]$SmtpPort=465, [string]$MailFrom='',
 [int]$PostgresPort=54329,[int]$NodePort=18787,
 [switch]$Preview,[switch]$PathStyle
)
$ErrorActionPreference='Stop'
foreach($name in @('config','secrets','run','data','logs')) {New-Item -ItemType Directory -Force -Path (Join-Path $PSScriptRoot $name) | Out-Null}
function Read-PrivateText([string]$Prompt) {
 $secure=Read-Host $Prompt -AsSecureString
 $pointer=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
 try {return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)} finally {[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)}
}
$credentialPath=Join-Path $PSScriptRoot 'secrets\credentials.json'
if(-not (Test-Path -LiteralPath $credentialPath)) {
 $credentials=@{accessKey=(Read-PrivateText 'OSS RAM AccessKey ID');secretKey=(Read-PrivateText 'OSS RAM AccessKey Secret');smtpUser='';smtpPassword=''}
 if($SmtpHost) {$credentials.smtpUser=Read-Host 'SMTP user';$credentials.smtpPassword=Read-PrivateText 'SMTP password / authorization code'}
 [IO.File]::WriteAllText($credentialPath,($credentials | ConvertTo-Json),(New-Object Text.UTF8Encoding($false)))
}
$input=@{publicUrl=$PublicUrl;endpoint=$OssEndpoint;region=$OssRegion;bucket=$OssBucket;assetsHost=$PublicAssetsHost;smtpHost=$SmtpHost;smtpPort=$SmtpPort;mailFrom=$MailFrom;postgresPort=$PostgresPort;nodePort=$NodePort;preview=$Preview.IsPresent;pathStyle=$PathStyle.IsPresent}
[IO.File]::WriteAllText((Join-Path $PSScriptRoot 'run\configure-input.json'),($input | ConvertTo-Json),(New-Object Text.UTF8Encoding($false)))
& (Join-Path $PSScriptRoot 'tools\node\node.exe') (Join-Path $PSScriptRoot 'configure.mjs')
if($LASTEXITCODE -ne 0){throw 'Configuration failed. Inspect input values; credentials were not printed.'}
& (Join-Path $PSScriptRoot 'tools\caddy\caddy.exe') validate --config (Join-Path $PSScriptRoot 'config\Caddyfile') --adapter caddyfile
if($LASTEXITCODE -ne 0){throw 'Caddy configuration is invalid'}
Write-Output 'Keep secrets/ private. Start.ps1 runs the database, backend and HTTPS entry.'
