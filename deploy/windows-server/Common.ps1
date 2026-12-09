$ErrorActionPreference='Stop'
$backendRoot=$PSScriptRoot
$settings=Get-Content -LiteralPath (Join-Path $backendRoot 'config\runtime.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$backendSecrets=Get-Content -LiteralPath (Join-Path $backendRoot 'secrets\service-secrets.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$pgBin=Join-Path $backendRoot 'tools\postgres\pgsql\bin'
$pgData=Join-Path $backendRoot 'data\postgres'
$nodeExecutable=Join-Path $backendRoot 'tools\node\node.exe'
$env:PATH=(Split-Path -Parent $nodeExecutable)+';'+$pgBin+';'+$env:PATH
$env:DATABASE_URL='postgresql://openpencil:'+$backendSecrets.databasePassword+'@127.0.0.1:'+$settings.postgresPort+'/openpencil'
$env:PGPASSWORD=$backendSecrets.databasePassword
$env:BETTER_AUTH_SECRET=$backendSecrets.authSecret
$env:S3_ACCESS_KEY_ID=$backendSecrets.s3AccessKey
$env:S3_SECRET_ACCESS_KEY=$backendSecrets.s3Secret
if($backendSecrets.smtpUser){$env:OPENPENCIL_CLOUD_SMTP_USER=$backendSecrets.smtpUser}else{Remove-Item Env:\OPENPENCIL_CLOUD_SMTP_USER -ErrorAction SilentlyContinue}
if($backendSecrets.smtpPassword){$env:OPENPENCIL_CLOUD_SMTP_PASSWORD=$backendSecrets.smtpPassword}else{Remove-Item Env:\OPENPENCIL_CLOUD_SMTP_PASSWORD -ErrorAction SilentlyContinue}
# A parent session must not override this package's TOML storage settings.
foreach($name in @('S3_ENDPOINT','S3_REGION','S3_BUCKET','S3_SESSION_TOKEN')) {Remove-Item ('Env:\'+$name) -ErrorAction SilentlyContinue}
$env:OPENPENCIL_CLOUD_CONFIG=Join-Path $backendRoot 'config\openpencil-cloud.toml'
$env:OPENPENCIL_CLOUD_SITE_DIR=Join-Path $backendRoot 'app\site'
$env:HOST='127.0.0.1'
$env:PORT=[string]$settings.nodePort
$env:XDG_DATA_HOME=Join-Path $backendRoot 'data\caddy'
$env:XDG_CONFIG_HOME=Join-Path $backendRoot 'config\caddy'
