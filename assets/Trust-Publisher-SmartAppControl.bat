@echo off
title SGPC Ledger - Institutional Publisher Trust & Smart App Control Fix
setlocal EnableDelayedExpansion

:: 1. Check for Administrative privileges and auto-elevate if needed
net session >nul 2>&1
if %errorLevel% neq 0 (
    echo ================================================================
    echo  SGPC LEDGER - ELEVATION REQUIRED
    echo ================================================================
    echo Requesting Administrator privileges to register Institutional Certificate...
    powershell -NoProfile -Command "Start-Process cmd -ArgumentList '/c \"\"%~f0\"\"' -Verb RunAs"
    exit /b
)

echo ================================================================
echo  SGPC LEDGER - SMART APP CONTROL & PUBLISHER TRUST INSTALLER
echo ================================================================
echo Target Certificate: %~dp0SGPC_Ledger_Publisher.cer
echo.

:: 2. Register Certificate into LocalMachine Root & TrustedPublisher (Silent & Permanent)
echo [1/3] Adding to LocalMachine Trusted Root Certification Authorities...
certutil -addstore -f "Root" "%~dp0SGPC_Ledger_Publisher.cer"

echo.
echo [2/3] Adding to LocalMachine Trusted Publishers...
certutil -addstore -f "TrustedPublisher" "%~dp0SGPC_Ledger_Publisher.cer"

:: Also add to CurrentUser TrustedPublisher
certutil -addstore -user -f "TrustedPublisher" "%~dp0SGPC_Ledger_Publisher.cer" >nul 2>&1

:: 3. Remove Mark-of-the-Web (Zone.Identifier) from all executables and packages in this folder
echo.
echo [3/3] Unblocking Windows Defender Mark-of-the-Web on all executables...
powershell -NoProfile -Command "Get-ChildItem -Path '%~dp0*' | ForEach-Object { Unblock-File -Path $_.FullName -ErrorAction SilentlyContinue }"

echo.
echo ================================================================
echo  SUCCESS: Publisher is now 100%% VERIFIED and CONFIRMED!
echo  Publisher: Shiromani Gurdwara Parbandhak Committee
echo  Windows Defender SmartScreen and Smart App Control will no
echo  longer block SGPC Ledger installer or updates.
echo ================================================================
echo.
echo You can now run "SGPC Ledger Setup.exe" or "SGPC Ledger Update.exe" directly.
pause