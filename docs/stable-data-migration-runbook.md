# SGPC Ledger — Stable 1.0 Data Migration & Recovery Runbook

**Policy:** Never execute against live production Firestore without an approved backup manifest, dry-run reconciliation report, and separate operator authorization.

## 1. Pre-Migration Backup & Snapshot
1. Export `approval_requests`, `workflow_submissions`, and `workflow_audit_logs` to a timestamped backup bucket with SHA-256 checksums.
2. Record baseline counts by `branchId`, `module`, `status`, and exact sum of `amountPaise`.

## 2. Non-Destructive Dry Run
Run the deterministic classifier against an exported JSON snapshot (or staging dataset):
```bash
node scripts/stable-data-migration-dryrun.js
```
The dry-run script classifies every record into:
- `canonical_only` (already in `approval_requests`)
- `legacy_only` (eligible for idempotent promotion to `approval_requests`, preserving original `id`, `staffUid`, `branchId`, `amount`, `history`, `createdAt`)
- `exact_duplicate` (present in both with matching `payloadHash` -> no-op)
- `conflicting_duplicate` (present in both with differing `status` or `amountPaise` -> **quarantined for manual reconciliation**, never auto-merged)

## 3. Idempotent Re-Run & Rollback
- **Idempotency:** Running promotion twice produces zero changes on the second run (`legacy_only` -> `0`).
- **Rollback:** Legacy `workflow_submissions` documents are **never deleted** during migration; rollback restores `approval_requests` from the pre-migration backup manifest while preserving newly created post-cutover `approval_requests` with `canonicalWorkflow === true`.
