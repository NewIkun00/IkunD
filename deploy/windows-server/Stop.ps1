. (Join-Path $PSScriptRoot 'Common.ps1')
foreach($name in @('caddy','cloud')) {
 $statePath=Join-Path $backendRoot ('run\'+$name+'.json')
 if(-not (Test-Path -LiteralPath $statePath)){continue}
 $state=Get-Content -LiteralPath $statePath -Raw | ConvertFrom-Json
 $p=Get-Process -Id $state.pid -ErrorAction SilentlyContinue
 if($p) {
  if($p.Path -ne $state.executable -or $p.StartTime.ToUniversalTime().Ticks -ne ([DateTimeOffset]$state.startedAt).UtcDateTime.Ticks){throw 'PID belongs to another process; nothing was stopped'}
  if($name -eq 'cloud') {[IO.File]::WriteAllText((Join-Path $backendRoot 'run\cloud.stop'),'stop');if(-not $p.WaitForExit(30000)){throw 'Backend did not stop gracefully; database left running'}} else {Stop-Process -Id $p.Id;if(-not $p.WaitForExit(5000)){throw 'Proxy did not stop'}}
 }
 Remove-Item -LiteralPath $statePath
}
if(Test-Path -LiteralPath (Join-Path $pgData 'postmaster.pid')) {& (Join-Path $pgBin 'pg_ctl.exe') -D $pgData -m fast -w -t 40 stop;if($LASTEXITCODE -ne 0){throw 'Database shutdown failed'}}
Write-Output 'Stopped. Database and OSS data were preserved.'
