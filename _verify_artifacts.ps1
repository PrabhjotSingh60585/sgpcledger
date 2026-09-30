$out = 'c:\sgpcledger-main\_verify_artifacts.txt'
$root = 'c:\sgpcledger-main\sgpcledger'
$lines = @("=== ARTIFACT VERIFICATION $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') ===")

function Show-Sig($label, $p) {
    if (-not (Test-Path $p)) { $script:lines += "MISSING  $label -> $p"; return }
    $i = Get-Item -LiteralPath $p
    $sig = Get-AuthenticodeSignature -LiteralPath $p
    $mb = [math]::Round($i.Length / 1MB, 2)
    $script:lines += "{0,-10} {1}  {2,8} MB  lastWrite={3}  status={4}" -f $label, $i.Name, $mb, $i.LastWriteTime.ToString('yyyy-MM-dd HH:mm:ss'), $sig.Status
}

$lines += '--- Installers ---'
Show-Sig 'dist-inst' "$root\dist\installer\SGPC Ledger Setup.exe"
Show-Sig 'assets'    "$root\assets\SGPC Ledger Setup.exe"
$lines += '--- App / updater ---'
Show-Sig 'dist-app'  "$root\dist\installer\win-unpacked\SGPC Ledger.exe"
Show-Sig 'updater'   "$root\assets\SGPC Ledger Update.exe"
$lines += '--- OTA payload ---'
foreach ($f in @("$root\assets\sgpc-ledger-ota-update.zip", "$root\dist\ota-staging\version.json")) {
    if (Test-Path $f) {
        $i = Get-Item -LiteralPath $f
        $lines += "{0,-10} {1}  {2,8} MB  lastWrite={3}" -f 'ota', $i.Name, [math]::Round($i.Length/1MB,2), $i.LastWriteTime.ToString('yyyy-MM-dd HH:mm:ss')
    } else { $lines += "MISSING   $f" }
}
$lines += ''
$lines += '--- version.json (cloud OTA manifest) ---'
$lines += (Get-Content "$root\version.json" -Raw).Trim()
$lines += ''
$lines += '--- staged package.json version (embedded in installer) ---'
if (Test-Path "$root\dist\staging\package.json") {
    $sp = Get-Content "$root\dist\staging\package.json" -Raw | ConvertFrom-Json
    $lines += "staging=$($sp.version)  name=$($sp.name)"
}
$lines += '--- build log tail (final status) ---'
$lines += (Get-Content 'c:\sgpcledger-main\_build.log' -Tail 4)

Set-Content -Path $out -Value ($lines -join "`n")
