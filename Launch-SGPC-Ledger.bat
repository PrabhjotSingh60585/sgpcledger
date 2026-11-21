@echo off
setlocal
title SGPC Institutional Ledger ERP - SGPC IT Division
cd /d "%~dp0"

echo ===============================================================================
echo             SHIROMANI GURDWARA PARBANDHAK COMMITTEE (SGPC)
echo               SGPC INSTITUTIONAL LEDGER ERP DESKTOP SUITE
echo             SGPC IT & Digital Systems Architecture - Prabhjot Singh
echo ===============================================================================
echo.
echo Launching 100%% Standalone Local Offline Engine...

if exist "dist\installer\win-unpacked\SGPC Ledger.exe" (
  start "" "dist\installer\win-unpacked\SGPC Ledger.exe"
) else if exist "dist\installer\win-unpacked\SGPC Institutional Ledger ERP.exe" (
  start "" "dist\installer\win-unpacked\SGPC Institutional Ledger ERP.exe"
) else if exist "assets\SGPC Ledger.exe" (
  start "" "assets\SGPC Ledger.exe"
) else (
  echo Error: Desktop executable not found. Please run npm run electron:build first.
  pause
)

exit /b 0
