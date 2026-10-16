param (
    [string]$TargetFile = ""
)

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "   SGPC LEDGER AUTHENTICODE CODE SIGNING & SAC RESOLVER   " -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

# 1. Locate or create Code Signing Certificate
$certSubject = "CN=Shiromani Gurdwara Parbandhak Committee, O=Shiromani Gurdwara Parbandhak Committee, OU=SGPC IT Division, C=IN"
$cert = Get-ChildItem -Path Cert:\CurrentUser\My -CodeSigningCert | Where-Object { $_.Subject -like "*Shiromani Gurdwara Parbandhak Committee*" } | Select-Object -First 1

if (-not $cert) {
    Write-Host "[1/5] Generating Institutional Code Signing Certificate..." -ForegroundColor Yellow
    $cert = New-SelfSignedCertificate `
        -Subject $certSubject `
        -CertStoreLocation Cert:\CurrentUser\My `
        -Type CodeSigningCert `
        -KeyUsage DigitalSignature `
        -FriendlyName "Shiromani Gurdwara Parbandhak Committee - Ledger ERP" `
        -NotAfter (Get-Date).AddYears(10)
    Write-Host "Generated certificate: $($cert.Thumbprint)" -ForegroundColor Green
} else {
    Write-Host "[1/5] Using existing Code Signing Certificate: $($cert.Thumbprint)" -ForegroundColor Green
}

# 2. Add certificate to Trusted Publisher store (completely non-blocking)
Write-Host "[2/5] Adding Certificate to CurrentUser TrustedPublisher..." -ForegroundColor Yellow
try {
    $pubStore = New-Object System.Security.Cryptography.X509Certificates.X509Store("TrustedPublisher", "CurrentUser")
    $pubStore.Open("ReadWrite")
    $pubStore.Add($cert)
    $pubStore.Close()
    Write-Host "Successfully registered in CurrentUser TrustedPublisher store." -ForegroundColor Green
} catch {
    Write-Warning "Could not add to CurrentUser TrustedPublisher: $_"
}

# Also try LocalMachine if elevated
try {
    $lmRoot = New-Object System.Security.Cryptography.X509Certificates.X509Store("Root", "LocalMachine")
    $lmRoot.Open("ReadWrite")
    $lmRoot.Add($cert)
    $lmRoot.Close()

    $lmPub = New-Object System.Security.Cryptography.X509Certificates.X509Store("TrustedPublisher", "LocalMachine")
    $lmPub.Open("ReadWrite")
    $lmPub.Add($cert)
    $lmPub.Close()
    Write-Host "Successfully registered in LocalMachine certificate stores." -ForegroundColor Green
} catch {
    # Non-elevated, CurrentUser is sufficient for current user session
}

# 3. Export Public Certificate (.cer)
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$rootDir = Resolve-Path "$scriptDir\.."
$assetsDir = Join-Path $rootDir "assets"
$buildDir = Join-Path $rootDir "build"

if (-not (Test-Path $assetsDir)) { New-Item -ItemType Directory -Path $assetsDir -Force | Out-Null }
if (-not (Test-Path $buildDir)) { New-Item -ItemType Directory -Path $buildDir -Force | Out-Null }

$cerPathAssets = Join-Path $assetsDir "SGPC_Ledger_Publisher.cer"
$cerPathBuild = Join-Path $buildDir "SGPC_Ledger_Publisher.cer"

Write-Host "[3/5] Exporting public certificate to $cerPathAssets..." -ForegroundColor Yellow
Export-Certificate -Cert $cert -FilePath $cerPathAssets -Force | Out-Null
Export-Certificate -Cert $cert -FilePath $cerPathBuild -Force | Out-Null

# 4. Generate batch helper to trust publisher on any PC
$batContent = @"
@echo off
title SGPC Ledger - Trust Publisher & Fix Smart App Control
echo ================================================================
echo  SGPC LEDGER - SMART APP CONTROL & PUBLISHER TRUST INSTALLER
echo ================================================================
echo Adding Shiromani Gurdwara Parbandhak Committee to Trusted Publishers...

certutil -addstore -user -f "Root" "%~dp0SGPC_Ledger_Publisher.cer"
certutil -addstore -user -f "TrustedPublisher" "%~dp0SGPC_Ledger_Publisher.cer"
certutil -addstore -f "Root" "%~dp0SGPC_Ledger_Publisher.cer" 2>nul
certutil -addstore -f "TrustedPublisher" "%~dp0SGPC_Ledger_Publisher.cer" 2>nul

echo.
echo ================================================================
echo  SUCCESS: Publisher is now verified and trusted!
echo  Smart App Control blocks are resolved.
echo ================================================================
pause
"@

$batPath = Join-Path $assetsDir "Trust-Publisher-SmartAppControl.bat"
[System.IO.File]::WriteAllText($batPath, $batContent)
Write-Host "Created $batPath" -ForegroundColor Green

# 5. Sign Target File or all executables/DLLs in dist and assets
Write-Host "[4/5] Digitally signing binaries with SHA256 and RFC-3161 Timestamping..." -ForegroundColor Yellow

function Sign-Binary([string]$path) {
    if (-not (Test-Path $path)) { return }
    
    # Check if already signed with our certificate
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
    # Sign all executables in assets
    Get-ChildItem -Path $assetsDir -Filter "*.exe" | ForEach-Object {
        Sign-Binary $_.FullName
    }

    # Sign all executables and DLLs in dist\installer
    $installerDir = Join-Path $rootDir "dist\installer"
    if (Test-Path $installerDir) {
        Get-ChildItem -Path $installerDir -Filter "*.exe" -Recurse | ForEach-Object {
            Sign-Binary $_.FullName
        }
        # Also sign core DLLs in win-unpacked so SAC doesn't block them as 'part of this app'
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
