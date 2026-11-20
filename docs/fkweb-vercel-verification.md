# FKWeb direct-to-Vercel integration: deployment and verification

## Status

The existing RealTime API JSON adapter is at `/api/biometric/realtime-fkweb`.
This endpoint is **not a native FKWeb receiver**. The vendor FKWeb wire protocol
(request paths, handshake, authentication, body format, acknowledgements,
command polling) has not been verified. Do not point a production machine at
this route until verified.

The legacy ADMS `/iclock/*` endpoints intentionally return HTTP 410 and
must not be enabled merely because the machine UI says FKWeb.

## Existing pieces

- `Api_Realtime.com/FK_server/`: legacy ASP.NET FK server material.
- `src/app/api/biometric/sync/route.ts`: authenticated attendance ingestion.
- `src/app/api/biometric/realtime-fkweb/route.ts`: JSON adapter to that ingestion.
- `src/lib/biometric-auth.ts`: branch-bound API keys (use an active
  Firestore `api_keys` entry with a branchId; do not use a global key).
- `src/lib/attendance-auto-process.ts`: attendance recalculation.

## Safe test of the JSON adapter

1. Deploy main to Vercel and check GET
   `https://www.sgpcledger.org/api/biometric/realtime-fkweb`.
2. Create a dedicated active biometric API key bound to the test branch.
3. Send a synthetic test punch using a non-production employee ID:

```bash
curl -i -X POST 'https://www.sgpcledger.org/api/biometric/realtime-fkweb' \
  -H 'Content-Type: application/json' \
  -H 'X-API-Key: YOUR_BRANCH_KEY' \
  --data '{"punches":[{"EmployeeCode":"FKWEB_TEST_ONLY","LogDate":"2026-11-20","LogTime":"09:00:00","Direction":"In","DeviceId":"TEST_DEVICE"}]}'
```

4. Verify the response counts, the branch-scoped Firestore
   `attendance_logs` entry, the Live Log Feed, Attendance Matrix, and
   payroll workflow. Remove synthetic test records using an authorized
   audited maintenance workflow, not by deleting arbitrary production data.
5. Test unauthorized keys, wrong content type, duplicate punches, invalid
   dates, and Firestore failure. Do not accept a successful HTTP status alone
   as proof that a punch was stored.

## Native FKWeb completion gate

Capture the following from the existing **authorized** FKWeb server or its
vendor documentation (redact keys, personal data and biometric templates):

- Exact request URL path and HTTP method for boot/handshake, punch upload,
  polling and acknowledgement
- Headers, query parameters, content type, and a redacted example request body
- Expected response body and status code
- Device serial/cloud ID association and how authentication is performed
- Whether the device supports HTTPS on port 443 and custom URL paths

Then implement an explicit protocol adapter and integration tests. Unknown
device IDs must remain pending until assigned to a branch; untrusted payloads
must never write attendance records.

## Deployment constraints

Vercel accepts request/response HTTP(S) functions. It does not host the
existing ASP.NET WebForms FK server or a persistent TCP listener. If the device
requires those, use a separately hosted compatible receiver that forwards
authenticated batches to the existing SGPC Ledger sync API.

## Security blocker

Legacy FK server web.config files in the repository contain SQL credentials.
Rotate affected credentials, move secrets to secure configuration, and remove
secrets from Git history. Do not copy these credentials into Vercel.
