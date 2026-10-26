# Auditor Control Centre — implementation notes

## Identity and role contract

- The portal is named **Auditor Portal** in the UI.
- Authentication remains the existing `admin` role. Do not rename user roles or silently rewrite existing assignments.
- `/dashboard/auditor` is a read-first landing workspace. The admin login routes to it after successful online or offline role verification.
- Existing approval and business modules remain the source for actions; this overview does not mutate payroll, bills, advances, or ledger records.

## Current increment

- Adds a dedicated Auditor Control Centre route.
- Shows counts for currently loaded approval requests, submitted/pending salary records, advances, and employee records.
- Provides links to existing approval, salary-audit, advance, and bill-approval screens.
- Shows a pending-approval summary and clearly labels counts as client-loaded data, not a verified consolidated server report.

## Important limitations (not yet production guarantees)

The dashboard's counts use the existing client data context. They must not be presented as institution-wide verified totals until backed by a server-authorized, branch-scoped aggregate API. UI role checks are navigation safeguards only, not a replacement for API/Firestore authorization.

## Next security-critical increments

1. Inventory every salary-structure write path and enforce revision/lock rules in trusted server-side code and Firestore rules. UI-only locks are insufficient.
2. Add an append-only audit query/evidence workflow: query raised, branch response with attachments, reviewer disposition, timestamps, actor and branch.
3. Verify every approval action against the authenticated server-side role, permitted branch, current workflow stage, amount thresholds, and separation-of-duties rules.
4. Audit overlapping Firestore matches and remove broad allow rules only after collection-specific flows and emulator tests are mapped.
5. Add tests for cross-branch reads/writes, self-approval, workflow skipping, salary lock bypass, audit trail preservation, and idempotent posting.

## Release gate

This increment is not a declaration that the whole Auditor control system is complete. Before production, run TypeScript/build checks, Firestore emulator/rules tests, and role-based end-to-end tests. Do not merge or deploy until those checks pass and the diff is reviewed.
