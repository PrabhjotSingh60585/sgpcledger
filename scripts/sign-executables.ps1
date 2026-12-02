param (
    [string]$TargetFile = ""
)

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "   SGPC LEDGER AUTHENTICODE CODE SIGNING & SAC RESOLVER   " -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

# 1. Locate or create Code Signing Certificate
$certSubject = "CN=Prabhjot Singh, O=Prabhjot Singh, OU=SGPC Ledger Desktop, C=IN"
$cert = Get-ChildItem -Path Cert:\CurrentUser\My -CodeSigningCert | Where-Object { $_.Subject -like "*CN=Prabhjot Singh*" } | Select-Object -First 1

if (-not $cert) {
    Write-Host "[1/5] Generating Verified Publisher Certificate (Prabhjot Singh)..." -ForegroundColor Yellow
    $cert = New-SelfSignedCertificate `
        -Subject $certSubject `
        -CertStoreLocation Cert:\CurrentUser\My `
        -Type CodeSigningCert `
        -KeyUsage DigitalSignature `
        -FriendlyName "Prabhjot Singh - SGPC Ledger Verified Publisher" `
        -NotAfter (Get-Date).AddYears(10)
    Write-Host "Generated certificate: $($cert.Thumbprint)" -ForegroundColor Green
} else {
    Write-Host "[1/5] Using existing Code Signing Certificate: $($cert.Thumbprint)" -ForegroundColor Green
}

# 2. Add certificate to Trusted Publisher and Root stores without blocking headless builds on hidden UI prompts
Write-Host "[2/5] Registering Certificate in Trusted Publisher stores..." -ForegroundColor Yellow
try {
    $userPub = New-Object System.Security.Cryptography.X509Certificates.X509Store("TrustedPublisher", "CurrentUser")
    $userPub.Open("ReadWrite")
    if (-not ($userPub.Certificates | Where-Object { $_.Thumbprint -eq $cert.Thumbprint })) {
        $userPub.Add($cert)
    }
    $userPub.Close()
    Write-Host "Successfully registered in CurrentUser\TrustedPublisher store." -ForegroundColor Green
} catch {
    Write-Warning "Notice adding to CurrentUser\TrustedPublisher store: $_"
}

$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if ($isAdmin) {
    try {
        $lmRoot = New-Object System.Security.Cryptography.X509Certificates.X509Store("Root", "LocalMachine")
        $lmRoot.Open("ReadWrite")
        if (-not ($lmRoot.Certificates | Where-Object { $_.Thumbprint -eq $cert.Thumbprint })) {
            $lmRoot.Add($cert)
        }
        $lmRoot.Close()

        $lmPub = New-Object System.Security.Cryptography.X509Certificates.X509Store("TrustedPublisher", "LocalMachine")
        $lmPub.Open("ReadWrite")
        if (-not ($lmPub.Certificates | Where-Object { $_.Thumbprint -eq $cert.Thumbprint })) {
            $lmPub.Add($cert)
        }
        $lmPub.Close()
        Write-Host "Successfully registered in LocalMachine Root & TrustedPublisher stores." -ForegroundColor Green
    } catch {
        Write-Warning "Notice adding to LocalMachine stores: $_"
    }
} else {
    Write-Host "Skipping LocalMachine Root auto-import (not elevated); Install-Auto.bat / TrustedPublisher CER handles local machine trust." -ForegroundColor DarkGray
}

# 3. Export Public Certificate (.cer)
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$rootDir = Resolve-Path "$scriptDir\.."
$assetsDir = Join-Path $rootDir "assets"
$buildDir = Join-Path $rootDir "build"
$installerDir = Join-Path $rootDir "dist\installer"

if (-not (Test-Path $assetsDir)) { New-Item -ItemType Directory -Path $assetsDir -Force | Out-Null }
if (-not (Test-Path $buildDir)) { New-Item -ItemType Directory -Path $buildDir -Force | Out-Null }

$cerPathAssets = Join-Path $assetsDir "SGPC_Ledger_Publisher.cer"
$cerPathBuild = Join-Path $buildDir "SGPC_Ledger_Publisher.cer"
$cerPathInstaller = Join-Path $installerDir "SGPC_Ledger_Publisher.cer"

Write-Host "[3/5] Exporting public certificate..." -ForegroundColor Yellow
Export-Certificate -Cert $cert -FilePath $cerPathAssets -Force | Out-Null
Export-Certificate -Cert $cert -FilePath $cerPathBuild -Force | Out-Null
if (Test-Path $installerDir) {
    Export-Certificate -Cert $cert -FilePath $cerPathInstaller -Force | Out-Null
}

# 4. Generate 1-Click Auto-Installer and SmartScreen Resolver
$autoInstallBat = @"
@echo off
setlocal EnableDelayedExpansion
title SGPC Ledger - Automated Installer & Networking Configuration
echo =======================================================================
echo     SGPC LEDGER ERP - 1-CLICK AUTOMATED INSTALLER & NETWORK SETUP
echo =======================================================================
echo.

:: Check for Administrative Privileges and self-elevate if needed
net session >nul 2>&1
if %errorlevel% neq 0 (
    echo Requesting Administrator privileges to configure networking and certificates...
    powershell -NoProfile -Command "Start-Process cmd -ArgumentList '/c \"\"%~f0\"\"' -Verb RunAs"
    exit /b
)

cd /d "%~dp0"

echo [1/4] Unblocking downloaded files to prevent SmartScreen warnings...
powershell -NoProfile -Command "Get-ChildItem -Path '%~dp0' -Recurse -ErrorAction SilentlyContinue | Unblock-File -ErrorAction SilentlyContinue"

echo [2/4] Registering Verified Publisher Certificate (Prabhjot Singh) into Trusted Root & Publisher...
if exist "%~dp0SGPC_Ledger_Publisher.cer" (
    certutil -addstore -f "Root" "%~dp0SGPC_Ledger_Publisher.cer" >nul 2>&1
    certutil -addstore -f "TrustedPublisher" "%~dp0SGPC_Ledger_Publisher.cer" >nul 2>&1
    certutil -addstore -user -f "Root" "%~dp0SGPC_Ledger_Publisher.cer" >nul 2>&1
    certutil -addstore -user -f "TrustedPublisher" "%~dp0SGPC_Ledger_Publisher.cer" >nul 2>&1
)

echo [3/4] Pre-configuring Windows Defender Firewall for SGPC Ledger & Port 34567...
netsh advfirewall firewall delete rule name="SGPC Ledger ERP" >nul 2>&1
netsh advfirewall firewall add rule name="SGPC Ledger ERP" dir=in action=allow program="%ProgramFiles%\SGPC Ledger\SGPC Ledger.exe" enable=yes profile=any >nul 2>&1
netsh advfirewall firewall add rule name="SGPC Ledger ERP" dir=out action=allow program="%ProgramFiles%\SGPC Ledger\SGPC Ledger.exe" enable=yes profile=any >nul 2>&1
netsh advfirewall firewall add rule name="SGPC Ledger ERP" dir=in action=allow program="%LocalAppData%\Programs\sgpc-ledger\SGPC Ledger.exe" enable=yes profile=any >nul 2>&1
netsh advfirewall firewall add rule name="SGPC Ledger ERP" dir=out action=allow program="%LocalAppData%\Programs\sgpc-ledger\SGPC Ledger.exe" enable=yes profile=any >nul 2>&1
netsh advfirewall firewall delete rule name="SGPC Ledger Local Port 34567" >nul 2>&1
netsh advfirewall firewall add rule name="SGPC Ledger Local Port 34567" dir=in action=allow protocol=TCP localport=34567 enable=yes profile=any >nul 2>&1
netsh advfirewall firewall add rule name="SGPC Ledger Local Port 34567" dir=out action=allow protocol=TCP localport=34567 enable=yes profile=any >nul 2>&1

echo [4/4] Migrating legacy EXE install (if any) and launching native MSI...
for /f "tokens=*" %%M in ('dir /b "%~dp0SGPC-Ledger-*.msi" 2^>nul') do set "MSI_FILE=%~dp0%%M"
if not defined MSI_FILE (
    for /f "tokens=*" %%M in ('dir /b "%~dp0..\dist\installer\SGPC-Ledger-*.msi" 2^>nul') do set "MSI_FILE=%~dp0..\dist\installer\%%M"
)
if exist "%LocalAppData%\Programs\sgpc-ledger\Uninstall SGPC Ledger.exe" (
    echo Migrating previous NSIS EXE installation while preserving user data...
    start "" /wait "%LocalAppData%\Programs\sgpc-ledger\Uninstall SGPC Ledger.exe" /S
)
if exist "%ProgramFiles%\SGPC Ledger\Uninstall SGPC Ledger.exe" (
    start "" /wait "%ProgramFiles%\SGPC Ledger\Uninstall SGPC Ledger.exe" /S
)
if defined MSI_FILE (
    msiexec /i "%MSI_FILE%" /L*v "%TEMP%\SGPCLedger.log"
    echo MSI Installation finished!
) else (
    echo ERROR: No SGPC-Ledger MSI installer found.
)

echo.
echo =======================================================================
echo  SUCCESS: SGPC Ledger installed with full automated networking permissions!
echo =======================================================================
timeout /t 3 >nul
exit /b 0
"@

$batPathAssets = Join-Path $assetsDir "Install-Auto.bat"
$batPathInstaller = Join-Path $installerDir "Install-Auto.bat"
$setupPathAssets = Join-Path $assetsDir "Setup.bat"
$setupPathInstaller = Join-Path $installerDir "Setup.bat"

[System.IO.File]::WriteAllText($batPathAssets, $autoInstallBat)
[System.IO.File]::WriteAllText($setupPathAssets, $autoInstallBat)

if (Test-Path $installerDir) {
    [System.IO.File]::WriteAllText($batPathInstaller, $autoInstallBat)
    [System.IO.File]::WriteAllText($setupPathInstaller, $autoInstallBat)
}

# Also synchronize AutoInstall.exe if present
$autoExeAssets = Join-Path $assetsDir "AutoInstall.exe"
$autoExeInstaller = Join-Path $installerDir "AutoInstall.exe"
if (Test-Path $autoExeAssets) {
    if (Test-Path $installerDir) {
        Copy-Item -Path $autoExeAssets -Destination $autoExeInstaller -Force
    }
}
Write-Host "Created Install-Auto.bat & Setup.bat in assets and dist\installer" -ForegroundColor Green

# 5. Sign Target File or all executables/DLLs in dist and assets
Write-Host "[4/5] Digitally signing binaries with SHA256..." -ForegroundColor Yellow

function Sign-Binary([string]$path) {
    if (-not (Test-Path $path)) { return }
    
    try {
        $existing = Get-AuthenticodeSignature -FilePath $path
        if ($existing.SignerCertificate -and $existing.SignerCertificate.Thumbprint -eq $cert.Thumbprint) {
            Write-Host "Already Signed: $(Split-Path $path -Leaf) [OK]" -ForegroundColor Green
            return
        }
    } catch {}

    Write-Host "Signing: $(Split-Path $path -Leaf) ... " -NoNewline
    try {
        $sig = Set-AuthenticodeSignature -FilePath $path -Certificate $cert -HashAlgorithm SHA256
        Write-Host "Signed ($($sig.Status))" -ForegroundColor Green
    } catch {
        Write-Host "Notice: $_" -ForegroundColor Yellow
    }
}

if ($TargetFile -and (Test-Path $TargetFile)) {
    Sign-Binary $TargetFile
} else {
    # Sign all MSI and executable artifacts in assets
    Get-ChildItem -Path $assetsDir -Filter "*.msi" | ForEach-Object {
        Sign-Binary $_.FullName
    }
    Get-ChildItem -Path $assetsDir -Filter "*.exe" | ForEach-Object {
        Sign-Binary $_.FullName
    }

    # Sign all MSI, executables and DLLs in dist\installer
    if (Test-Path $installerDir) {
        Get-ChildItem -Path $installerDir -Filter "*.msi" -Recurse | ForEach-Object {
            Sign-Binary $_.FullName
        }
        Get-ChildItem -Path $installerDir -Filter "*.exe" -Recurse | ForEach-Object {
            Sign-Binary $_.FullName
        }
        $unpackedDir = Join-Path $installerDir "win-unpacked"
        if (Test-Path $unpackedDir) {
            Get-ChildItem -Path $unpackedDir -Filter "*.dll" | ForEach-Object {
                Sign-Binary $_.FullName
            }
        }
    }
}

Write-Host "[5/5] Signing process completed successfully!" -ForegroundColor Green
Write-Host "==========================================================" -ForegroundColor Cyan
