# SGPC Ledger native Android integration contract

## Deployed API foundation

`GET /api/mobile/v1/snapshot?audience=staff|student&module=<module-key>`

Requires a Firebase ID token in `Authorization: Bearer ...`. The endpoint verifies revocation, recent successful 2FA, active profile, and app role. It never accepts an arbitrary staff ID, student ID, branch ID or UID as a request parameter.

**IMPORTANT:** This endpoint does not migrate or expose existing ERP records automatically. A document is visible only when it contains `ownerUid` exactly equal to the authenticated Firebase UID. Existing legacy collections must be audited and mapped before the native apps can display them. Do not backfill `ownerUid` by branch alone or client input.

The response includes `{ success, uid, audience, module, records }`, with a maximum of 500 records and 1 MiB. Only these display fields are included: `id, title, name, summary, status, date, subject, description, remarks`. No raw salary, banking, family, student or medical details are serialized.

## Module collection contract (not verified against existing production schema)

Staff: `attendance`, `leaveRequests`, `salarySlips`, `staffWorkloads`, `staffTimetables`, `academicPlans`, `staffMessages`, `notices`.

Student: `studentTimetables`, `homework`, `learningResources`, `examinations`, `examResults`, `studentAttendance`, `studentFeeStatements`, `notices`.

These names are *integration targets*, not assertions that existing SGPC Ledger uses those exact collections. **A successful empty response is not evidence of successful ERP integration.**

## Required production work

1. Audit existing Firestore schemas and confirm employee/student-to-auth-UID ownership mapping.
2. Implement an explicit server-side publication process for authorized user-scoped display records. Ensure that parent accounts, shared notices, cross-branch transfers, and revoked access are handled.
3. Add pagination and incremental sync with stable cursors and deletion tombstones.
4. Add authenticated, server-validated mutation endpoints for leave requests and other workflows; never write financial or approval state from cached Android data.
5. Implement offline outbox with idempotency keys, retry, conflict resolution and visible pending/sent/rejected states.
6. Register Android Firebase apps for `org.sgpcledger.staff` and `org.sgpcledger.student`, provide matching `google-services.json`, compile both flavors, and test on devices.
7. Validate Firestore indexes, token expiry/revocation, account suspension, cross-user data isolation, and API rate limiting.

## Security regression checks

- Missing/expired/revoked token => denied.
- No current-session 2FA claim => denied.
- Suspended/inactive profile => denied.
- Student token requesting staff audience => denied.
- Client-provided UID/branch/student ID cannot expand the query scope.
- Records belonging to another UID are never returned, even in same branch.
- More than 500 records or over 1 MiB => error without partial data.
- Sensitive fields not on the allowlist are never returned.

Do not release the Android applications until these checks pass against the deployed ERP.
