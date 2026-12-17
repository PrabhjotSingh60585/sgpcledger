# SGPC Ledger — Operations, Disaster Recovery & Second-Developer Runbook (`G17`, `G26`, `G28`)

## 1. Second-Developer Build & Verification Procedure (`G28`)
1. Checkout `chore/enterprise-stable-1-baseline` with Node `24.x` (`v24.20.0`) and npm `11.x`.
2. Install dependencies: `npm ci --no-audit --no-fund` (requires lockfile sync for optional Windows Electron deps).
3. Run static & security gates:
   - `npm run typecheck`
   - `npm run audit:gate`
   - `npm run test:release-validation`
   - `npm run test:release-additional`
   - `node --test scripts/enterprise-*.test.js scripts/e03-secret-governance.test.js`
4. Build production web output: `npm run build` (generates `.next/` + standalone assets via `scripts/copy-assets.js`).

## 2. Disaster Recovery & Incident Response (`G17`, `G26`)
- **Pre-Deployment Backup:** Export Firestore collections and verify `docs/enterprise/sbom-inventory.json` and commit SHA before any production migration or release.
- **Recovery Targets (Pending Staging Timing Drill):** Proposed `RTO ≤ 30 min`, `RPO ≤ 5 min` — do not assert externally until timed restore and post-restore financial trial-balance reconciliation pass in staging.
- **Rollback:** Revert deployment to last verified immutable artifact SHA; never run destructive `DELETE` or silent ledger edits to recover from failed releases (use compensating reversal vouchers).
