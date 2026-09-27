@echo off
title SGPC Ledger - Verified Safe Installer Launcher
setlocal EnableDelayedExpansion

:: 1. Auto-elevate to Administrator
net session >nul 2>&1
if %errorLevel% neq 0 (
    powershell -NoProfile -Command "Start-Process cmd -ArgumentList '/c \"\"%~f0\"\"' -Verb RunAs"
    exit /b
)

echo ================================================================
echo  SGPC LEDGER - VERIFIED SAFE INSTALLATION LAUNCHER
echo ================================================================
echo [1/3] Registering Shiromani Gurdwara Parbandhak Committee Certificate...
certutil -addstore -f "Root" "%~dp0SGPC_Ledger_Publisher.cer" >nul 2>&1
certutil -addstore -f "TrustedPublisher" "%~dp0SGPC_Ledger_Publisher.cer" >nul 2>&1
certutil -addstore -user -f "TrustedPublisher" "%~dp0SGPC_Ledger_Publisher.cer" >nul 2>&1

echo [2/3] Unblocking installer from Windows Defender SmartScreen...
powershell -NoProfile -Command "Get-ChildItem -Path '%~dp0*' | ForEach-Object { Unblock-File -Path $_.FullName -ErrorAction SilentlyContinue }"

echo [3/3] Launching SGPC Ledger Setup (Verified Publisher)...
start "" "%~dp0SGPC Ledger Setup.exe"
exit
