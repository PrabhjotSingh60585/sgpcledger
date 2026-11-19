# RealTime API Server -> SGPC Ledger (pilot)

The primary online route uses the existing RealTime Attendance API Server on the attendance PC. SQL is optional. The cloud website cannot directly access localhost, so a local outbound bridge is required.

## Before setup
1. Open the actual RealTime Attendance API endpoint in a browser on the attendance computer. Confirm it returns attendance **JSON**, not just an API landing page.
2. Record its URL, authentication header name and a redacted sample JSON response. Never paste real API keys into tickets.
3. Generate an SGPC biometric branch key in the existing Biometric Setup screen.
4. Install Node.js 20+ on the attendance computer. The current PowerShell setup is a pilot, **not yet a bundled EXE installer**.
5. Put `scripts/realtime-api-local-bridge.cjs` and `scripts/setup-realtime-api-bridge.ps1` in the same folder and run the setup script under the Windows user that will run the bridge.
6. Test `start.ps1` and verify new records appear in SGPC Ledger. Configure Task Scheduler only after a successful test.

## Limitations
- Vendor API path, authentication and response schema are not verified for the user's specific RealTime software version. Set `REALTIME_RECORDS_PATH` if records are nested, and adjust the field adapter after obtaining a sample.
- This pilot polls GET JSON. It does not implement vendor-specific POST login, pagination, history backfill, or webhook callbacks.
- Do not claim a green integration until actual device punches are received, reconciled and confirmed.
- Keep the RealTime API bound to localhost; the bridge only makes outbound HTTPS requests to SGPC Ledger.
- Offline queue is persisted to disk. Do not delete its files during recovery.
- SQL, FK and offline file import remain independent alternatives.
- This is not an end-to-end test of Vercel deployment or the RealTime machine.
