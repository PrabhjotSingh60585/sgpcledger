@echo off
setlocal
title SGPC Ledger Desktop ERP Launcher
cd /d "%~dp0"

echo ===============================================================================
echo                SGPC INSTITUTIONAL LEDGER ERP DESKTOP
echo             Supreme Architect: Prabhjot Singh ^| SGPC IT
echo ===============================================================================
echo.
echo Launching Standalone Desktop Application in seconds...

start "" "dist\installer\win-unpacked\SGPC Ledger.exe"

exit /b 0
