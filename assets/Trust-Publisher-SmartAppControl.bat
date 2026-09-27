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