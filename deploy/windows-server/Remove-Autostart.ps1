param([string]$TaskName='IkunD-Server')
$ErrorActionPreference='Stop'
Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
Write-Output 'Removed startup task. Running services and data were not deleted.'
