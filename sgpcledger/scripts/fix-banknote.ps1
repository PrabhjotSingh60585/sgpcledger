Get-ChildItem -Path "src" -Recurse -Include "*.tsx","*.ts" | ForEach-Object {
    $content = Get-Content $_.FullName -Raw
    if ($content -match "Banknote") {
        $newContent = $content -replace "Banknote", "Wallet"
        Set-Content $_.FullName $newContent -NoNewline
        Write-Host "Fixed: $($_.FullName)"
    }
}
Write-Host "Done."
