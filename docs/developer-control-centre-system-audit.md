# SGPC Ledger — Developer Control Centre System Audit

## Purpose
Provide trustworthy system-wide visibility and controls without granting Developer operational approval powers or bypassing branch boundaries.

## Added on this feature branch
- Developer Security Command Centre slide in the existing Developer portal.
- Protected login-event read API: verifies Firebase ID token, checks active profile and restricts institution-wide history to Developer/Super Admin roles.
- Successful-login history table showing recorded events; missing IP/location is displayed as unavailable, never guessed.
- Links to existing account/permission, device registry, audit trail and database tools.
- Prioritized roadmap for security, financial integrity, system health, release quality, backup and privacy.
- GitHub Actions quality gate for Node 24, locked dependencies, TypeScript typecheck, RBAC regression tests and accounting regression tests.

## Critical findings from repository review
1. Firestore rules contain broad signed-in access patterns for sensitive collections including OTPs, API keys and biometric/attendance data. Firestore allow statements are ORed; a permissive overlapping rule defeats a restrictive rule.
2. src/lib/login-lockout.ts stores failed-login counts in browser localStorage. It is user-controlled and cannot be security enforcement.
3. The existing device/IP tracker appears to use client-side session records; do not treat its list or kill-session action as authoritative until server-issued sessions and revocation checks exist.
4. Login event collection records successful logins only and depends on a trusted deployment IP header. Failed attempts and accurate geolocation are not provided by this endpoint.
5. Login-event POST currently relies on an authenticated client to report a successful login after authentication. This is telemetry, not a complete server-side authentication audit.
6. Role allowlists and profile-based checks need review to ensure lower-privilege clients cannot change roles and Developer cannot inherit operational approval permissions.
7. Financial, attendance, student and staff data need branch-level authorization tests on server routes as well as Firestore rules. UI hiding is not access control.

## Implementation sequence
### P0 — Contain security risks
- Audit/test every Firestore rule, especially otps, api_keys, biometricData, attendance_logs, users, payment/receipt records and document verification.
- Move failed-login throttling to a server-controlled store with account and trusted-IP limits, generic responses and abuse monitoring.
- Create server-issued sessions with expiry, device metadata, revocation and authorization checks on sensitive API calls.
- Restrict login-event access; add rate limits, validation, retention and audit access.
- Add server-side role/branch authorization tests for salary, advances, bills, payments, student records, biometric data and approvals.

### P1 — Operational visibility
- Instrument API errors, route latency, payment callbacks, receipt generation, biometric sync and scheduled jobs with sanitized logs and correlation IDs.
- Alert on repeated failed logins, unusual IP/device, disabled users, privilege changes, payment mismatch, duplicate receipt, unusual refunds and approval bypass attempts.
- Add actual session inventory/revocation; do not rely on localStorage to represent live sessions.
- Track deployment status and quality-gate results, with rollback instructions.

### P2 — Financial integrity and recovery
- Add append-only audit events for financial changes with actor, branch, timestamp, record ID, before/after summary and approval reference.
- Add reconciliation exception queue for bank statement versus receipt/ledger mismatches and duplicate references.
- Add backup freshness and restore-test status; periodically prove backups can be restored.
- Add configuration change history and two-person approval for high-impact security/payment changes.

### P3 — Governance and privacy
- Set retention periods and restricted export for IP/user-agent/security logs.
- Never display secrets or raw tokens in Developer tools; show configured/missing/healthy status only.
- Use approximate IP geolocation only through an approved provider and disclose uncertainty; IP location is not proof of identity.
- Keep Developer system governance separate from Branch, Principal, Auditor/Admin, Secretary Education and Head Office operational roles.
- Require reviewed migrations and rollback plans for schema/rules changes.

## Release gates
The workflow added in this branch checks typecheck, RBAC tests and accounting tests. It does not yet prove a successful Next.js production build, Firebase Emulator security-rule suite, end-to-end browser tests, payment-provider integration tests or Vercel deployment. Add and observe those gates before production release.

## Data limitations
Historical login events do not exist retroactively. No events returned means only that no readable records were returned, not that no login occurred. IP data may be absent depending on deployment headers. Geolocation and live-session status are not implemented by the login history API.