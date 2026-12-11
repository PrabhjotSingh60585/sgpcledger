# Regression Test Results

## Baseline commands

| Command | Result |
|---|---|
| `npm run typecheck` | Passed |
| `npm run test:release` | Passed 308 tests, 1 skipped; payroll-attendance 6 tests passed |
| `npm run audit:gate` | Passed dependency gate |

## Expanded release gate

`npm run test:release` passed after adding the dedicated suite chain.

Observed suite summaries:

- Release validation: 33 tests passed
- Desktop 6.0 stabilization: 75 tests passed
- Main regression suite: 308 passed, 1 skipped
- Payroll attendance: 6 passed
- Firestore rules: syntax and security isolation checks passed
- Payment security: 21 passed
- Staff authentication: 14 passed
- Biometric: 22 passed
- Bridge kit: 6 passed
- Approval policy: 3 passed
- BRS: 5 passed
- Lifecycle: 6 passed
- Storage safety: 7 passed
- Dependency audit gate passed

The baseline release output also contained an expected offline-auth environment warning where `localStorage` is unavailable.

## Added release gate

`test:release` now executes release validation and a dedicated suite chain, including rules, payments, staff authentication, biometric, bridge-kit, approval policy, BRS, lifecycle, storage safety, and dependency audit.

## Stabilization revalidation

- `npm run typecheck`: passed after salary-structure hardening and compatible dependency updates.
- `npm run test:salary3`: 9 passed.
- `npm run test:rules`: passed.
- `node --test scripts/audit-gate.test.js`: 8 passed.
- Prior expanded release run: functional suites passed; the strict dependency gate then failed. The current release command additionally runs lint and will stop on the existing lint backlog.
- Current dependency gate result: 1 critical and 11 unapproved high findings remain. The primary unresolved critical finding is jsPDF; its npm fix requires a major-version upgrade and compatibility validation.
- `npm run lint`: the new noninteractive ESLint gate reports 6,020 existing errors and 12,858 warnings across the repository. The lint gate is now part of `test:release` and blocks qualification until the backlog is addressed.
