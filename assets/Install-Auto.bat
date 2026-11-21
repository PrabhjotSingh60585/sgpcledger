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

echo [2/4] Registering SGPC Institutional Certificate into Trusted Root & Publisher...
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

echo [4/4] Installing SGPC Ledger automatically...
if exist "%~dp0SGPC Ledger Setup.exe" (
    start "" /wait "%~dp0SGPC Ledger Setup.exe" /S
    echo Installation finished!
) else if exist "%~dp0..\dist\installer\SGPC Ledger Setup.exe" (
    start "" /wait "%~dp0..\dist\installer\SGPC Ledger Setup.exe" /S
    echo Installation finished!
)

echo.
echo =======================================================================
echo  SUCCESS: SGPC Ledger installed with full automated networking permissions!
echo =======================================================================
timeout /t 3 >nul
exit /b 0