# SGPC Ledger 6.0 — 2031 Engineering Baseline

Baseline commit: `531a50f691222eb685771c7c8abcc422f2af40e6` (`fix(desktop): publish signed 6.0.0 D601 MSI update`).
Product version: `6.0.0`. This work is local engineering only; no production data, deployment, release publication, or push is authorized by the plan.

## Evidence recorded

- `package.json`: Node `24.x`, Next.js, React 19, Electron, Firebase and the declared spreadsheet/PDF dependencies. Declarations do not establish runtime behavior.
- `docs/desktop-6-0-surface-review.csv`: 2,048 existing inventory rows. The inventory contains blank capture/runtime evidence columns; those rows are not certified by this baseline.
- `public/version.json` and `public/update-manifest.json`: both identify build `2026.12.05-D601`, version `6.0.0`, Windows x64 MSI, size `192573440`, and SHA-256 `96a41d3a48ee34d223d39441a2536fb2b33416f3f01923f8c2de74e15e9295b6`.
- Local MSI at baseline was previously verified in the workspace as Authenticode-valid with the configured Prabhjot Singh signing certificate. This file is ignored by Git and is not part of the commit.
- Local release checks previously passed the MSI manifest test suite (14/14) and dependency audit gate (0 critical, 0 actionable high). The full regression suite and Electron smoke test were not clean; see the turn notes/worktree evidence before treating the baseline as release-ready.
- Current TypeScript check passed after the local Salary Calculator edits in `src/app/dashboard/salary/salary-tab.tsx` and `src/lib/types.ts`.

## Worktree handling

The worktree contains unrelated, uncommitted changes in desktop shell, login, infrastructure, and test files. They are intentionally preserved. Salary Calculator changes are also uncommitted and have not been released.

## Not certified

No runtime screenshots, representative synthetic payroll/finance fixtures, complete role/action matrix, cross-branch negative tests, historical calculation parity, performance baseline, pilot, install/upgrade/rollback, or all-surface dispositions were produced by this baseline. These items remain unverified and must not be reported as passing.

## Subsequent local engineering slices (not published)

- Salary Calculator: salary slips now export PDF; saved drafts restore arrears mode, rate, enabled flag, and remarks; save validates form values, attendance-day bounds, and finite totals. `npm run typecheck` passed after these changes. Salary Desk/PDF/split suites passed 16/16. No new statutory rates or approval behavior were introduced.
- Workspace context: canonical LRU updates now match by complete key rather than route alone, preserving separate records on the same route. Context revalidation removes stale financial-year tabs instead of rewriting them into the active year. Desktop 5.1 suite passed 7/7; TypeScript passed.
- These checks are code/regression evidence only. No end-to-end runtime screenshots or institution pilot evidence exists yet.

## Report Center audit (updated-plan addition)

- The regenerated static inventory is `docs/report-centre-6-inventory.json`: 78 catalog definitions, 60 active catalog reports, 127 additional definitions, 5 active universal providers, 23 dedicated routes, and 151 embedded export sites. These are discovery counts, not proof of direct report functionality or authorization coverage.
- Current Report Center standard Open still navigates `report.href` directly when present; the central viewer is wired only for entries without `href`. Deep links for href-backed reports currently filter the catalog instead of opening a report workspace. REP-20 is therefore not implemented.
- The report verification suites passed 34/34 after fixing the fee reconciliation test loader to resolve relative TypeScript imports introduced by the AutoTable compatibility layer.
