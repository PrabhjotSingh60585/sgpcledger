# SGPC Ledger — Tenant Architecture ADR & Data Migration Runbook (`G03`, `G07`, `G27`)

## 1. Architecture Decision: Canonical Tenant Boundary
- **Decision:** Every institutional record carries an immutable `branchId` (and `institutionId` where applicable). Server handlers derive tenant scope exclusively from verified `getRequestPrincipal(req)` claims and Firestore user profiles — never from URL params, request bodies, or localStorage without server verification.
- **Canonical Workflow Collection:** `approval_requests` is the authoritative workflow store; `workflow_submissions` is retained strictly as a read-fallback for legacy records.

## 2. Migration Rehearsal & Rollback (`G07`)
1. **Dry-Run Script:** `node scripts/stable-data-migration-dryrun.js` reconciles canonical vs. legacy-only vs. duplicate records and paise totals before any write.
2. **Staging Backfill Rules:**
   - Snapshot target collections prior to migration.
   - Fail closed on unmapped or ambiguous `branchId` ownership (quarantine to review queue; never silently reassign tenants).
   - Verify row counts, paise sums, and checksums post-migration before requesting release-authority sign-off.

## 3. Institution Provisioning & Exit (`G27`)
- New institutions are onboarded via configuration fixtures (`branchId`, fee structures, concessions, payroll/leave policies, and approval thresholds) without per-institution source code forks (verified by `scripts/enterprise-provisioning-parity.test.js` across 3 synthetic institutions).
- Deactivation/offboarding preserves financial ledger immutability and exports authorized institutional data packages.
