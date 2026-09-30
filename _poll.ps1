$log = 'c:\sgpcledger-main\_build.log'
$out = 'c:\sgpcledger-main\_poll.txt'
Start-Sleep -Seconds 100
if (-not (Test-Path $log)) { Set-Content -Path $out -Value 'LOG_NOT_CREATED'; exit }
$tail = Get-Content -Path $log -Tail 40 -ErrorAction SilentlyContinue
$size = (Get-Item $log).Length
$stamp = Get-Date -Format 'HH:mm:ss'
$lines = @("=== POLL $stamp  logBytes=$size ===") + $tail
Set-Content -Path $out -Value ($lines -join "`n")
