$out = 'c:\sgpcledger-main\_status.txt'
$procs = Get-CimInstance Win32_Process -ErrorAction SilentlyContinue |
  Where-Object { ($_.Name -eq 'node.exe' -or $_.Name -eq 'makensis.exe' -or $_.Name -eq 'app-builder.exe' -or $_.Name -eq '7z.exe') } |
  ForEach-Object { $cl = $_.CommandLine; if ($cl -and $cl.Length -gt 140) { $cl = $cl.Substring(0,140) }; "$($_.ProcessId) $($_.Name): $cl" }
$lines = @("=== STATUS $(Get-Date -Format 'HH:mm:ss') ===")
if ($procs) { $lines += 'PROCS:'; $lines += $procs } else { $lines += 'NO_RELEVANT_PROCS' }
$log = 'c:\sgpcledger-main\_build.log'
if (Test-Path $log) { $lines += "logBytes=$((Get-Item $log).Length)"; $lines += '--- TAIL ---'; $lines += (Get-Content $log -Tail 15) }
Set-Content -Path $out -Value ($lines -join "`n")
