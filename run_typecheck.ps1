$ErrorActionPreference = 'Continue'
Set-Location 'C:\sgpcledger-main\sgpcledger'
$out = & cmd /c "npm.cmd run typecheck 2>&1"
$code = $LASTEXITCODE
$out | Out-File -Encoding utf8 'C:\sgpcledger-main\tc_result.txt'
"TYPECHECK_EXIT=$code" | Out-File -Append -Encoding utf8 'C:\sgpcledger-main\tc_result.txt'
