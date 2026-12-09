param(
 [string]$OssRegion='cn-beijing',
 [string]$DataBucket='ikund-data-prod',
 [string]$StaticBucket='ikund-static-prod',
 [Parameter(Mandatory=$true)][string]$SmtpHost,
 [Parameter(Mandatory=$true)][string]$MailFrom,
 [int]$SmtpPort=465,
 [switch]$UseLocalAssets
)
$ErrorActionPreference='Stop'
$assetHost=if($UseLocalAssets){''}else{$StaticBucket+'.oss-'+$OssRegion+'.aliyuncs.com'}
& (Join-Path $PSScriptRoot 'Configure.ps1') -PublicUrl 'https://ikundata.top:4096' -OssEndpoint ('https://s3.oss-'+$OssRegion+'.aliyuncs.com') -OssRegion $OssRegion -OssBucket $DataBucket -PublicAssetsHost $assetHost -SmtpHost $SmtpHost -SmtpPort $SmtpPort -MailFrom $MailFrom
