# SGPC Ledger Desktop App - Instant Launcher Shortcut Creator
$WshShell = New-Object -ComObject WScript.Shell
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$TargetExe = Join-Path $ScriptDir "dist\installer\win-unpacked\SGPC Ledger.exe"
$IconPath = Join-Path $ScriptDir "build\sgpc-ledger.ico"
$RootLnk = Join-Path $ScriptDir "SGPC Ledger.lnk"

# 1. Create root shortcut
$Shortcut = $WshShell.CreateShortcut($RootLnk)
$Shortcut.TargetPath = $TargetExe
$Shortcut.WorkingDirectory = Join-Path $ScriptDir "dist\installer\win-unpacked"
$Shortcut.Description = "SGPC Institutional Ledger ERP Desktop Application"
if (Test-Path $IconPath) {
    $Shortcut.IconLocation = "$IconPath,0"
}
$Shortcut.Save()
Write-Host "Created shortcut: $RootLnk"

# 2. Attempt desktop shortcut creation
try {
    $DesktopPath = [System.Environment]::GetFolderPath([System.Environment+SpecialFolder]::Desktop)
    if ($DesktopPath -and (Test-Path $DesktopPath)) {
        $DesktopLnk = Join-Path $DesktopPath "SGPC Ledger.lnk"
        $DesktopShortcut = $WshShell.CreateShortcut($DesktopLnk)
        $DesktopShortcut.TargetPath = $TargetExe
        $DesktopShortcut.WorkingDirectory = Join-Path $ScriptDir "dist\installer\win-unpacked"
        $DesktopShortcut.Description = "SGPC Institutional Ledger ERP Desktop Application"
        if (Test-Path $IconPath) {
            $DesktopShortcut.IconLocation = "$IconPath,0"
        }
        $DesktopShortcut.Save()
        Write-Host "Created Desktop shortcut: $DesktopLnk"
    }
} catch {
    Write-Host "Desktop shortcut skipped (restricted permissions): $($_.Exception.Message)"
}
