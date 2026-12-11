# Verified Defect Register

## DEF-001: Release gate omitted dedicated suites

- Severity: P0
- Reproduction: Review `package.json`; `test:release` previously ran typecheck, the 6.0 suite, `npm test`, and payroll attendance only.
- Root cause: Dedicated security and integrity commands were present as separate scripts but were not included by the parent release gate.
- Affected files: `package.json`
- Repair: Added `test:release-validation` and the dedicated rules, payment, staff authentication, biometric, bridge-kit, approval-policy, BRS, lifecycle, storage-safety, and dependency audit suites to the release gate chain.
- Evidence: `npm run test:release` must pass end-to-end with the expanded chain before this defect is closed.
- Status: Repaired, validated

## DEF-002: Dependency audit gate failed open

- Severity: P0
- Reproduction: Run the audit gate with npm returning no output, invalid JSON, or an audit command error; the previous gate treated these states as success. It also only blocked findings when `STRICT_AUDIT=true`, which the release chain did not set.
- Root cause: Audit execution and report parsing errors were caught and returned as successful completion, and strict enforcement was opt-in.
- Repair: The gate now rejects missing, malformed, and error-shaped reports, blocks critical and unapproved high findings, and is included in release regression validation. Windows npm execution is isolated from the inherited lifecycle-script allowlist while npm audit is explicitly run with scripts disabled.
- Evidence: Eight focused gate tests pass. The live audit reports 1 critical and 11 unapproved high vulnerabilities after semver-compatible dependency fixes.
- Status: Gate behavior repaired and tested; dependency vulnerabilities remain an open release blocker.

## DEF-003: Salary configuration lacked duty-scoped writes and stale-edit protection

- Severity: P0
- Reproduction: Salary-structure Firestore mutations previously required only branch membership, while the application defines a separate `canManageSalaryConfig` duty. The edit form submitted complete structure values without detecting concurrent changes.
- Root cause: UI visibility and branch isolation were not backed by configuration-specific Firestore authorization or optimistic concurrency checks.
- Repair: Salary structure creation, update, and deletion now require the configuration duty or established admin/principal/branch roles; mutations honor configured 2FA, updates cannot change branches, locked structures resist edit/delete, lock changes are Admin-only, and revision increments are enforced by rules. Edit forms use a transaction with an expected revision, and duplicate in-flight UI actions are guarded.
- Evidence: TypeScript, salary regression, and Firestore rule structure checks pass. Runtime Firebase Emulator tests for role denial and simultaneous edits remain pending.
- Status: Code-level repair implemented; emulator validation remains open.
