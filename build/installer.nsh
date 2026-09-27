!macro customInstall
  DetailPrint "Configuring Institutional Code Signing Certificate for Windows Smart App Control..."
  ExecWait 'certutil -addstore -f "Root" "$INSTDIR\resources\app\build\SGPC_Ledger_Publisher.cer"'
  ExecWait 'certutil -addstore -f "TrustedPublisher" "$INSTDIR\resources\app\build\SGPC_Ledger_Publisher.cer"'
!macroend
