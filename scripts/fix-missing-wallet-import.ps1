$files = Get-ChildItem -Path "src" -Recurse -Include "*.tsx","*.ts" -ErrorAction SilentlyContinue

foreach ($file in $files) {
    try {
        $bytes = [System.IO.File]::ReadAllBytes($file.FullName)
        $content = [System.Text.Encoding]::UTF8.GetString($bytes)

        $usesWallet = $content -match "<Wallet[\s/]" -or $content -match "[^a-zA-Z]Wallet[,\s\}]"
        $importsWallet = $content -match "import[^;]*\bWallet\b[^;]*from\s+'lucide-react'"

        if ($usesWallet -and -not $importsWallet) {
            Write-Host "MISSING IMPORT in: $($file.Name)"

            # Find the lucide-react import line and add Wallet to it
            if ($content -match "import\s*\{([^}]+)\}\s*from\s*'lucide-react'") {
                $oldImport = $matches[0]
                $importedNames = $matches[1]
                # Add Wallet to the list
                $newNames = $importedNames.TrimEnd() + ", Wallet"
                $newImport = $oldImport -replace [regex]::Escape($importedNames), $newNames
                $content = $content -replace [regex]::Escape($oldImport), $newImport
                [System.IO.File]::WriteAllBytes($file.FullName, [System.Text.Encoding]::UTF8.GetBytes($content))
                Write-Host "  Fixed: added Wallet to import"
            } else {
                Write-Host "  WARNING: No lucide-react import found to patch!"
            }
        }
    } catch {
        Write-Host "Error processing $($file.Name): $_"
    }
}
Write-Host "Done."
