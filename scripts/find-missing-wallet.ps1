$files = Get-ChildItem -Path "src" -Recurse -Include "*.tsx","*.ts" -ErrorAction SilentlyContinue

foreach ($file in $files) {
    try {
        $bytes = [System.IO.File]::ReadAllBytes($file.FullName)
        $content = [System.Text.Encoding]::UTF8.GetString($bytes)

        $usesWallet = $content -match "<Wallet[\s/]" -or $content -match "[^a-zA-Z]Wallet[,\s\}]"
        $importsWallet = $content -match "import[^;]*\bWallet\b[^;]*from\s+'lucide-react'"

        if ($usesWallet -and -not $importsWallet) {
            Write-Host "MISSING IMPORT in: $($file.FullName)"
        }
    } catch {
        Write-Host "Error: $_"
    }
}
Write-Host "Done."
