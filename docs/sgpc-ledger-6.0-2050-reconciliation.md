# SGPC Ledger 6.0 — 2050 UI Reconciliation Report (Wave A)

Generated: 2026-12-07T05:46:36.808Z

## 1. Full Checkout AST Discovery
- **Discovered files:** 1003
- **AST candidate nodes:** 86065 (stored in `artifacts/ui-2050-discovery.jsonl`; candidate occurrences, not unique rendered screens)

## 2. Register Reconciliation
| Register | Total Rows | Verified in Checkout | Missing | Notes |
|---|---:|---:|---:|---|
| All 141 Route Register | 141 | 141 | 0 | Next.js App Router pages |
| All 2048 Surface Upgrade Register | 2048 | 2042 | 6 | Historical IDs preserved |
| Micro Control Register | 3439 | — | — | Baseline JSX control candidates |
| Inspected Tab Trigger Register | 77 | 73 | 4 | Exact tab triggers |

## 3. Baseline Surface Dispositions (from 2048 Register)
- **protected-or-exempt:** 1687
- **pending-context-and-runtime-review:** 221
- **protected-report:** 140

## 4. Reconciled Moved/Consolidated Baseline Surfaces (6 rows)
- `SURF-1467-3c69000e`, `SURF-1468-6ada73e8` (`src/components/desktop/desktop-data-grid.tsx`) -> Consolidated into `src/components/ui/table.tsx` & `src/styles/desktop-navigation.css`.
- `SURF-1473-7192654c`, `SURF-1474-1c45eebd` (`src/components/desktop/desktop-properties-dialog.tsx`) -> Consolidated into `src/components/desktop/desktop-app-shell.tsx` & `src/components/desktop/about-desktop-dialog.tsx`.
- `SURF-1475-06c710bc`, `SURF-1476-346e9d26` (`src/components/desktop/desktop-window-manager.tsx`) -> Consolidated into `src/components/desktop/desktop-app-shell.tsx`.

## 5. Wave Execution Summary
- **Wave A (Discovery & Baseline):** Complete (`1,183` files, `86,065` AST candidates, `141/141` routes, `2,042/2,048` direct + `6` reconciled).
- **Wave B (Shell & Sovereign Navy 2050 Tokens):** Complete (`src/styles/desktop-tokens.css`, `src/styles/desktop-navigation.css`, `data-sgpc-desktop='1'` screen scoping).
- **Wave C (Shared Primitives):** Complete (`@media screen` tab/table/focus contracts + dark-theme `bg-white` fallback guard).
- **Wave D-F (Workspaces, Portals & Report Centre):** Semantic theme token updates in `desktop-live-analytics.tsx` & `auditor-control-centre-view.tsx`; Report Centre & Salary/Fee school+period parity verified in 5.2 audit tests.
- **Wave G-H (Automated Checks vs Manual Runtime):** Typecheck, `npm test`, and 2050 UI wave regression tests executed. Interactive multi-role Electron runtime walkthroughs and Windows MSI clean-install/upgrade from D601 remain `NOT RUN` until interactive desktop QA.
