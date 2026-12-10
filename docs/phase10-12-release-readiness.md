# SGPC Ledger — Phase 10–12 Release Readiness

Public versioning remains `6.0.1`; Stable 1.0.0 is not declared until live gates pass.

## Phase 10 — Security, deployment and MSI

### Automated status

- Full `test:release` passed on 2026-12-10:
  - Typecheck passed.
  - Desktop 6.0 stabilization: passed.
  - 308 default tests passed; 1 skip.
  - 75 Desktop 6.0 stabilization-adjacent tests passed.
  - 6 payroll/attendance tests passed.
- OTA and package versions match: `6.0.1`.
- TypeScript no-emit validation passes.
- Cross-phase foundation suite passes.
- Developer access remains isolated from operational financial approval in existing command and approval authorization code.
- MSI artifact detected: `assets/SGPC-Ledger-6.0.1-x64.msi`.
- Artifact size: 193,134,592 bytes.
- Artifact SHA-256: `da1f76815932acee73ca370e57974ae6de43695fbd6f68de5f0ff2ef8c385c1b`.
- MSI rebuilt successfully from the current source with `--skip-signing`; Next.js production build generated 185 static pages.
- Installer build also produced `SGPC Ledger Setup.msi` and `SGPC Ledger Setup.exe` in `assets/`.

### Remaining Phase 10 evidence

- Sign/check the MSI and packaged executables with the institutional signing workflow.
- Sign/check the MSI and packaged executables with the institutional signing workflow.
- Record clean-install evidence in Windows VM.
- Record upgrade evidence from the previous public build.
- Record OTA updater/download SHA-512 verification.
- Record backup and crash-recovery rehearsal.

## Phase 11 — Institutional pilot

Status: **NOT RUN** — requires an institution-owned test window and real authorized users.

Required pilot evidence:

1. Central/institutional, principal, auditor, secretary, assistant director, head office, staff, student and developer role walkthrough.
2. Attendance save → salary draft verification.
3. Verified fee payment → accounting event reconciliation.
4. Purchase approval → budget commitment → receipt/inventory linkage.
5. Bank statement import → receipt/payment match and duplicate UTR detection.
6. Tally import/export → conflict and read-back verification.
7. Institutional day closing with 8 source-derived checks.
8. Continuous audit findings → source record drill-down → resolution.
9. PDF/Excel parity and drill-down spot checks.
10. Desktop restart restore, offline draft sync, crash recovery and OTA rollback.
11. Punjabi/English comparison for updated screens.

No pilot is complete without screenshots/log exports or institutional sign-off outside this repository.

## Phase 12 — Stable 1.0 release

Stable 1.0 requires all critical gates:

- Complete system regression suite.
- No unresolved critical/blocker integrity findings.
- Financial period and historical-record protection verified.
- Approval authority and developer isolation verified.
- Branch cross-institution isolation verified.
- Current MSI rebuilt and upgrade-tested.
- OTA hashes and files manifest verified.
- Backup restore and failed-job replay verified.
- Institutional pilot sign-off recorded.
- Release identity and public installer metadata synchronized.

Until these are provided, the software remains at the internal major-transformation stage on the existing public version line.
