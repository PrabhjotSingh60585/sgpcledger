# SGPC Ledger Desktop 6.0 / Sovereign work packages — P13 readiness audit

**Audit date:** 2026-12-05  
**Audited source:** `a7dcc7872b1fd258825b3a0bf8bc57db74f8c25d`  
**Implementation branch:** `codex/desktop-6-0-ui`  
**Readiness:** **Not release-ready. P13 remains in progress.**

This is a status/evidence audit, not a release approval. The user-provided package describes 22 mandatory release gates in its contents summary, but the pasted implementation directive supplied here does not enumerate a separate, numbered list of 22 gates. It does give the 20-category pre-development audit checklist, 12 migration-matrix fields, quality thresholds, and the test categories in sections 24–29. The following ledger maps those explicit requirements into verifiable gate families; it does not claim to reproduce an unavailable 22-item gate file.

## Current evidence inventory

The expanded source register at [`sgpc-ledger-desktop-6.0-surface-register.csv`](./sgpc-ledger-desktop-6.0-surface-register.csv) contains 24,326 entries. Its source inventory is useful for traceability, but most entries have not received runtime acceptance:

| Register evidence field | Current state | Readiness meaning |
| --- | ---: | --- |
| Permission review | 24,326 `pending` | No surface is permission-certified by this register. |
| Runtime result | 24,322 `not run`; 4 partial notes | Partial notes describe rendering/opening only; protected data was unavailable. |
| Keyboard result | 24,322 `not run`; 4 partial notes | No complete keyboard-only acceptance is recorded. |
| Functional result | 24,322 `not run`; 4 partial notes | Existing workflows, mutations and calculations are not certified. |
| Visual result | 24,322 `not run`; 4 partial notes | Screenshot evidence exists for only a small subset of rows. |
| Before/after capture paths | 24,326 blank in the expanded register | A companion evidence index now maps six P08–P12 route rows to capture files and manifests; those links have not yet been merged into the expanded register itself. The P09 pair is a matched overview-route capture; its allocation matrix is below the captured view, so it does not visually verify the modified table. Other package captures also need row-level linkage. |
| Owner | 24,326 blank | No accountable surface owner is recorded. |
| Baseline disposition | 2,048 populated; 22,278 blank | Dispositions are retained for the original review set only. |

There are 24,326 source-level rows (2,048 retained baseline rows, 21,795 AST/source candidates, and 483 recovered source candidates). Source mapping does not establish that each candidate is a distinct visible surface, reachable route, or supported operation. The P00 report documents scanner scope and known blind spots.

## Release gate ledger

Statuses: **Partial** means there is limited source or presentation evidence, but the acceptance requirement is unmet. **Open** means required verification is absent. No gate below is marked passed.

| Gate family | Status | Evidence and remaining acceptance work |
| --- | --- | --- |
| Repository baseline and provenance | Partial | P00 pinned and inspected commit `a7dcc7872b1fd258825b3a0bf8bc57db74f8c25d`; the original user worktree was preserved and implementation is isolated. Re-run provenance/parity review before release. |
| Inventory: portals, routes, slides, menus, tabs | Partial | Source register covers nine canonical portals, routes and discovered source candidates. Runtime reachability and native Electron menus are not fully inventoried. |
| Inventory: forms, fields, registers and columns | Partial | JSX/source scanner candidates are present. Data-generated controls, dynamically mounted fields and complete per-column behavior need runtime enumeration. |
| Inventory: dialogs, buttons, controls and shortcuts | Partial | Source candidates and shortcut-shaped strings are recorded. No full runtime/component-state or shortcut execution sweep is recorded. |
| Inventory: reports, evidence, approvals and hardware interfaces | Open | Source candidates exist; report/export reconciliation, approval behavior, Tally and biometric operations require authorized fixtures and end-to-end review. |
| Inventory: auth, security, settings, loading/error/offline states | Open | Source review is not a complete runtime state or identity/2FA/role audit. |
| Inventory: desktop IPC, MSI and OTA surfaces | Open | No complete IPC interaction matrix, clean install, upgrade, rollback or recovery acceptance is recorded. |
| Inventory: English and Punjabi strings | Open | Bilingual layout, truncation, parity and interaction have not been comprehensively verified. |
| Migration matrix completeness | Open | CSV has 24,326 rows, but nearly all operational acceptance fields are pending/not run; four partial notes do not certify rows. Owners are blank. |
| Visual identity and responsive desktop states | Partial | Matched Electron captures exist for the base shell and selected P06–P12 routes. The remaining inventoried surfaces, states and supported resolutions need before/after evidence. |
| Route reachability and navigation | Partial | Electron shell route-switch smoke passed; all permitted portal/module actions and deep links have not been exercised. |
| Keyboard and accessibility | Partial | Focused source checks cover selected semantics, tab strips and report pagination. Complete keyboard-only interaction, assistive technology and all component states remain open. |
| Functional parity | Open | Focused tests cover selected behavior. 24 baseline test failures remain; the entire inventory’s operations have not been run with authorized data. |
| Permission preservation | Open | Every register row remains `pending`; synthetic session protected APIs returned 401/403. Real role-based allow/deny matrices remain unverified. |
| Financial calculations and data integrity | Open | No authoritative ledger, payroll, fee, budget or posting reconciliation is recorded for this upgrade. No calculation change is intended. |
| Report preview, PDF, Excel and print | Open | Pagination semantics have focused source checks; data parity, scope, export and print reconciliation are unverified. |
| Tally and biometric integration | Open | Synthetic Tally workspace rendered but protected data was unavailable; no integration import/rollback or biometric operation was exercised. |
| Reliability and unsaved-work recovery | Open | No crash, offline mutation, failed save/update or unsaved-work recovery acceptance is recorded. |
| Performance budgets | Open | No agreed/measured responsiveness budget or release performance report is recorded. |
| MSI clean installation and launch | Open | No clean install acceptance for this branch is recorded. |
| OTA upgrade and preference restoration | Open | No existing-version OTA upgrade or preference restoration acceptance is recorded. |
| Rollback and release readiness | Open | No rollback drill, signed release artifact, final defect triage or release authorization exists. |

## Test status and blockers

- `npm run typecheck`, capture script syntax check, `git diff --check`, selected focused tests, and the Electron route-switch/close/reopen/full-reload smoke passed in the review worktree.
- Latest full suite: **326 total, 302 passed, 24 failed**. The same 24 failure names were present in the P07 comparison run (309 total, 285 passed, 24 failed). No new full-suite failures are attributed to P08–P12, but the 24 existing failures remain unresolved blockers.
- The screenshot sessions use a synthetic offline identity. Protected APIs returned 401/403, which demonstrates absence of authorized test data, not correctness of the full permission system.
- P08–P12 screenshot evidence and focused source tests are summarized in [`sgpc-ledger-desktop-6.0-work-package-status.md`](./sgpc-ledger-desktop-6.0-work-package-status.md). Six exact route rows are cross-referenced to capture files and manifests in [`desktop-6.0-p08-p12-surface-evidence.csv`](./ui-evidence/desktop-6.0-p08-p12-surface-evidence.csv); register ID, route, and artifact-existence checks passed. The P09 matched overview captures do not show its matrix, and none of these images prove business or authorization parity.
- The original presentation audit reports protected release/version/provenance differences requiring review. No version, signed MSI, OTA, production data, or deployment changes are authorized or made here.

## P13 disposition

P13 has produced this readiness audit and reconciled the register’s evidence state. **P13 cannot close** until the operational acceptance fields are populated from reviewable evidence, the 24 failing baseline tests are resolved or explicitly dispositioned by the project owner, permission and financial/reporting checks run with authorized fixtures, and installation/update/recovery gates are executed. This worktree must not be called release-ready based on the current evidence.

No production or live institutional data was changed. No deployment or publication was performed.
