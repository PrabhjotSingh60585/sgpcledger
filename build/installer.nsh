!macro customInstall
  DetailPrint "Configuring Institutional Code Signing Certificate for Windows Smart App Control..."
  ExecWait 'certutil -addstore -f "Root" "$INSTDIR\resources\app\build\SGPC_Ledger_Publisher.cer"'
  ExecWait 'certutil -addstore -f "TrustedPublisher" "$INSTDIR\resources\app\build\SGPC_Ledger_Publisher.cer"'
  ExecWait 'certutil -addstore -user -f "Root" "$INSTDIR\resources\app\build\SGPC_Ledger_Publisher.cer"'
  ExecWait 'certutil -addstore -user -f "TrustedPublisher" "$INSTDIR\resources\app\build\SGPC_Ledger_Publisher.cer"'
  
  DetailPrint "Configuring Windows Defender Firewall rules for automatic networking..."
  ExecWait 'netsh advfirewall firewall delete rule name="SGPC Ledger ERP"'
  ExecWait 'netsh advfirewall firewall add rule name="SGPC Ledger ERP" dir=in action=allow program="$INSTDIR\SGPC Ledger.exe" enable=yes profile=any'
  ExecWait 'netsh advfirewall firewall add rule name="SGPC Ledger ERP" dir=out action=allow program="$INSTDIR\SGPC Ledger.exe" enable=yes profile=any'
  ExecWait 'netsh advfirewall firewall delete rule name="SGPC Ledger Local Port 34567"'
  ExecWait 'netsh advfirewall firewall add rule name="SGPC Ledger Local Port 34567" dir=in action=allow protocol=TCP localport=34567 enable=yes profile=any'
  ExecWait 'netsh advfirewall firewall add rule name="SGPC Ledger Local Port 34567" dir=out action=allow protocol=TCP localport=34567 enable=yes profile=any'
!macroend

!macro customUnInstall
  ExecWait 'netsh advfirewall firewall delete rule name="SGPC Ledger ERP"'
  ExecWait 'netsh advfirewall firewall delete rule name="SGPC Ledger Local Port 34567"'
!macroend
