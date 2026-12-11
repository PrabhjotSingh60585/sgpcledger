# API and Database Audit

Source inventory identified 177 API route modules. Firestore and storage policies are present at `firestore.rules` and `storage.rules`.

## Mandatory validation

- Authentication and role checks must be verified at every mutating route.
- Branch isolation must be enforced server-side and in Firestore rules.
- Approved salary, voucher, and financial records must remain immutable without authorized correction paths.
- Financial writes require transaction or concurrency protection where simultaneous updates are possible.
- Read-only database audits must precede any cleanup or repair.

## Current evidence

- Baseline TypeScript compilation passed.
- Baseline release gate passed.
- Dedicated rules, payment, and storage suites now belong to the parent release gate and are awaiting full execution.
- No production database records were read or modified during the baseline.

## Stabilization revalidation

- Salary-structure writes now use a dedicated configuration permission in Firestore rules, preserve branch ownership, enforce monotonically increasing revisions, and prevent non-admin changes to lock state or deletion of locked structures.
- Editing uses Firestore transactions with an expected revision so a stale accountant edit is rejected instead of silently overwriting a newer one.
- Rules were checked by the repository's static rule validator; no Firebase Emulator or production database was available, so runtime authorization and race tests remain open.
