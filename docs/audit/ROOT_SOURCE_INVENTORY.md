# Root Source Inventory

Audit cycle: SGPC Ledger - Complete System Integrity & Stabilization Audit
Source commit: `0107e91f8acb10c7d79eba2aa8a55c20a0fe65c2`
Branch: `audit/complete-system-integrity-2026-12-11`

## Baseline inventory

| Area | Inventory |
|---|---|
| Dashboard pages | 118 route page modules |
| API routes | 177 route modules |
| Script test files | 153 test modules |
| Desktop entrypoints | `main.js`, `preload.js`, `desktop-spreadsheets.js`, `splash-preload.js` |
| Firestore policy | `firestore.rules`, `firestore.indexes.json` |
| Storage policy | `storage.rules` |
| Release identity | `package.json`, `version.json`, `config/release-identity.json` |

## Exclusion

Generated dependencies and build caches were excluded from manual source review. Existing uncommitted files were preserved and not reverted.

## Status

- Application routes inventoried from the current source tree.
- API routes inventoried from `src/app/api`.
- Desktop entrypoints identified.
- Per-file feature execution status remains pending.
