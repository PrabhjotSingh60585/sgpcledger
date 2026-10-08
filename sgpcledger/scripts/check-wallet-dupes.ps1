Get-ChildItem -Path "src" -Recurse -Include "*.tsx","*.ts" | ForEach-Object {
    $lines = Get-Content $_.FullName
    $importLines = $lines | Select-String "Wallet" | Select-Object -ExpandProperty Line
    $walletImportLines = $importLines | Where-Object { $_ -match "import" -and ($_ -split "Wallet").Count -gt 2 }
    if ($walletImportLines) {
        Write-Host "DUPLICATE in: $($_.FullName)"
        $walletImportLines | ForEach-Object { Write-Host "  $_" }
    }
}
Write-Host "Scan complete."
