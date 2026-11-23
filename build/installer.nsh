!macro customInstall
  DetailPrint "Configuring Institutional Code Signing Certificate for Windows Smart App Control..."
  nsExec::Exec 'certutil -addstore -f "Root" "$INSTDIR\resources\app\build\SGPC_Ledger_Publisher.cer"'
  nsExec::Exec 'certutil -addstore -f "TrustedPublisher" "$INSTDIR\resources\app\build\SGPC_Ledger_Publisher.cer"'
  nsExec::Exec 'certutil -addstore -user -f "Root" "$INSTDIR\resources\app\build\SGPC_Ledger_Publisher.cer"'
  nsExec::Exec 'certutil -addstore -user -f "TrustedPublisher" "$INSTDIR\resources\app\build\SGPC_Ledger_Publisher.cer"'
  
  DetailPrint "Configuring Windows Defender Firewall rules for automatic networking..."
  nsExec::Exec 'netsh advfirewall firewall delete rule name="SGPC Ledger ERP"'
  nsExec::Exec 'netsh advfirewall firewall add rule name="SGPC Ledger ERP" dir=in action=allow program="$INSTDIR\SGPC Ledger.exe" enable=yes profile=any'
  nsExec::Exec 'netsh advfirewall firewall add rule name="SGPC Ledger ERP" dir=out action=allow program="$INSTDIR\SGPC Ledger.exe" enable=yes profile=any'
  nsExec::Exec 'netsh advfirewall firewall delete rule name="SGPC Ledger Local Port 34567"'
  nsExec::Exec 'netsh advfirewall firewall add rule name="SGPC Ledger Local Port 34567" dir=in action=allow protocol=TCP localport=34567 enable=yes profile=any'
  nsExec::Exec 'netsh advfirewall firewall add rule name="SGPC Ledger Local Port 34567" dir=out action=allow protocol=TCP localport=34567 enable=yes profile=any'

  DetailPrint "Unblocking application binaries to eliminate SmartScreen warnings..."
  nsExec::Exec 'powershell -NoProfile -Command "Get-ChildItem -Path ''$INSTDIR'' -Recurse -ErrorAction SilentlyContinue | Unblock-File -ErrorAction SilentlyContinue"'
!macroend

!macro customUnInstall
  nsExec::Exec 'netsh advfirewall firewall delete rule name="SGPC Ledger ERP"'
  nsExec::Exec 'netsh advfirewall firewall delete rule name="SGPC Ledger Local Port 34567"'
!macroend
