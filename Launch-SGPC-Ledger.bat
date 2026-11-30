@echo off
setlocal
title SGPC Ledger Desktop ERP v3.2
cd /d "%~dp0"

echo ===============================================================================
echo             SHIROMANI GURDWARA PARBANDHAK COMMITTEE (SGPC)
echo                  SGPC LEDGER - PROFESSIONAL DESKTOP ERP
echo                        Developed by Prabhjot Singh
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
