# Stable 1.0 — All-Portal Source Scan and Safe Deduplication Pass

**Baseline:** eed77c0e8876133afbefe1778888494062c60d30 (merged prior deep-cleanup branch).  
**Date:** 17 December 2026

## Scope and methodology

Scanned every tracked JS/TS/CSS/config source line available below src (1,352 text source files; 550,992 lines), all eligible scripts (237 files; 42,381 lines), root code/config (26 files; 71,204 lines), and GitHub workflows (4 files; 295 lines). The scan counted 1,619 text/code/config files and 664,872 lines, including configuration/lockfile lines, not unique functional source lines. An AST pass using installed TypeScript parsed all 1,343 tracked JS/TS source files in src with zero syntax diagnostics. Exact content hashes, 12-substantive-line clone windows, adjacent-line matches, exact private top-level function bodies and Intl constructors were compared. The scan is automated plus candidate-specific manual review, not manual semantic inspection of every line. Independent embedded projects and compiled binaries are outside the Next/Electron portal-source scan.

The sole exact byte-duplicate source-file group was two legacy biometric route adapters (Default.aspx and FK_server/Default.aspx). Both are retained for distinct device endpoints and Next route manifests. Adjacent repeated table cells and test fixtures were intentional and retained. Large matching blocks in payment responsive layouts, separate stock/store, add/edit dialogs, portal login and accounting reports remain for separate semantic/role/UI parity review. Similar function names or duplicate strings are not deletion evidence. The AST found 20 exact private top-level function clone groups; selected two well-bounded groups for this pass.

## Implemented changes

| Audit ID | Category | Before | After | Safety evidence |
|---|---|---:|---:|---|
| PD-01…PD-08 | Fixed en-IN currency/decimal display formatters across portal UI | 96 constructors (94 TSX files) | 8 shared constructors | Matched exact literal option sets; only private top-level consts used directly through format/formatToParts/resolvedOptions were changed. Local aliases preserve call sites. Dynamic locale, exported, unsafe or unreferenced candidates excluded. |
| PD-09 | Identical strict UTC calendar validator in accounting and Gmail APIs | 9 functions | 1 shared function | Exact original body retained; amount, validation order, auth, response and workflow behavior unchanged. |
| PD-10 | Custom PDF/Excel zero-balance row predicate | 2 functions | 1 shared function | Original runtime algorithm retained, now common to both generators. |
| PD-11 | Unreferenced private currency constructor in report-formatters | 1 declaration | Removed | AST found only the declaration; no export; no formatter use removed. |

Net: 98 redundant constructor/function declarations eliminated. 106 existing application source files refactored and three small shared helper files added. No routes, reports, public assets, business functions, package dependencies or data collections removed. The package release test runner now includes the added regression test script. No financial rounding policy or computation is changed; central formatters are display-only. Performance benefit is reduced repeated formatter construction; no production timing or bundle-size delta was measured.

## Verification

- npm ci --ignore-scripts --no-audit --no-fund: passed in isolated checkout.
- npm run typecheck: passed both before and after the refactor.
- npm run test:portal-deduplication: 10 passed (all display variants plus date and report filtering).
- npm run test:portal-integrity: 8 passed.
- npm run test:workflow: 23 passed.
- npm run test:approval-policy: 3 passed.
- npm run test:brs: 6 passed.
- npm run test:6-0: passed desktop source checks and 223 test cases after materialising the already-tracked audio file into sparse checkout (first invocation failed due to missing local audio, not changed code).
- npm test: 311 passed, 1 skipped.
- node --test scripts/approval-workflow-5.test.js scripts/universal-data-integrity.test.js: 9 passed.
- Focused ESLint on all three new shared modules and new test script: passed.
- git diff --check: passed.

Counts are test executions across separate commands and may overlap. Live browser/production deployment, Firebase emulator, actual Windows MSI/upgrade, all remaining independent suites and full production performance profiling are not certified by this pass. The isolated branch is for review and further testing, not automatic production rollout.

## Rollback and remaining candidates

Revert the cleanup commit as one logical batch if an integration issue emerges. The change affects source only; no database migration or production data alteration. Retain the exact duplicate legacy endpoint files, security/approval/date variants with different semantics, exported or dynamic formatter objects, and remaining semantic clone clusters until all relevant runtime, role and visual parity contracts can be established. Do not remove a feature simply for similarity or zero static references.
