# Desktop 6.0 P00 source audit

**Audited checkout:** `0e703016bc3402fc1f92ac624f3ae06da642c04b` (Fix invisible text in salary PDF header)  
**Branch:** `codex/sgpc-5-2-integration-stability`  
**Generated:** 2026-12-05T05:15:19.219Z  
**Register:** [sgpc-ledger-desktop-6.0-surface-register.csv](./sgpc-ledger-desktop-6.0-surface-register.csv)

## Source-derived counts

- App Router pages: 143
- API route handlers: 176
- Component source files: 381
- JSX controls captured: 21015
- Canonical portal IDs: 9
- Desktop categories: 15
- Literal core command destinations: 104
- Canonical slides: 15
- Slide feature sub-surfaces: 18
- Query-backed slide tabs: 51
- Shortcut-shaped source literals: 240
- Existing function-audit seed rows: 325 (source register has 325 rows)
- Total register rows: 22183

## Coverage limits

This is a static inventory generated from the current checkout. It records route files, literal desktop categories and core command entries, canonical slides and feature capabilities, portal IDs, and recognized JSX control nodes under `src`. It does not prove that a control is reachable, visible, enabled, authorized, correctly labeled at runtime, or functionally correct. JSX generated from data, custom controls whose names are not recognized, controls in public assets, and Electron-native menus/windows may require additional manual rows. Dynamic tabs and labels may not be recoverable from source syntax alone. Central slide default roles and desktop portal IDs are recorded separately because their equivalence is not assumed. The visual atlas, START_CODEX.txt, acceptance gates file and other package documents were not present in the supplied checkout or pasted package summary; their absence is not treated as evidence that requirements were met.

## Git and working-tree context

The audited HEAD is the local checkout's current commit. The worktree already had a user-visible change in `src/components/desktop/desktop-app-shell.tsx` before this P00 generator was added; it was preserved. No comparison to a remote Git host was performed.

## Review status

Generated surfaces begin pending permission, visual, keyboard and functional review. The register currently includes one synthetic offline Electron capture of `/dashboard`; this proves only that the shell layout rendered in that session. Route-level authorization, keyboard behavior, live data, business flows, report reconciliation, and remaining visual surfaces are still unverified. Manual evidence fields are preserved on subsequent generator runs when stable surface IDs match.
