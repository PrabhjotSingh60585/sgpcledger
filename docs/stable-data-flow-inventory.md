# SGPC Ledger — Stable 1.0 Data-Flow Inventory

**Branch:** `fix/stable-1-data-integrity`  
**Date:** 17 December 2026

| Portal / Role | Module | Action | UI / Entry | API / Service | Canonical Collection | Entity & Scope Keys | Downstream Queue / Read Model | Test ID |
|---|---|---|---|---|---|---|---|---|
| Staff | Workflow Submissions | Submit / Resubmit | Portal forms | `POST /api/workflow-submissions` | `approval_requests` | `branchId`, `staffUid`, `submissionId`, `idempotencyKey`, `version` | Branch Review Queue (`pending_branch_review`) | UDI-01, UDI-05, UDI-09 |
| Branch / Principal | Approvals | Review / Approve / Return / Reject | Multi-Branch Approvals / Principal Desk | `PUT /api/workflow-submissions` | `approval_requests` + `workflow_audit_logs` | `submissionId`, `branchId`, `expectedVersion`, `amountPaise` | Next stage (`pending_principal` -> `pending_auditor` -> `pending_secretary` if `>= 500000` paise) | UDI-02, UDI-03, UDI-08 |
| Auditor / Admin | Approvals / Oversight | Central Audit & Stage Approval | `AdminMultiBranchApprovalsHub`, `AdminItgControlCentres` | `PUT /api/workflow-submissions`, `admin-itg-governance-engine.ts` | `approval_requests` | Cross-branch read, stage-gated write | Secretary (`>= ₹5,000`) or `approved` | UDI-02, UDI-41 |
| Secretary Education | Executive Sanction | Final Sanction (`>= ₹5,000`) & Read-Only Exposure | `ExecutiveDashboardClient`, `SecretaryItgExposurePanel` | `PUT /api/workflow-submissions` | `approval_requests` | `pending_secretary`, `amountPaise >= 500000` | `approved` + immutable `workflow_audit_logs` | UDI-02, UDI-03, UDI-12 |
| Offline Branch | Sync Outbox | Enqueue / Claim / Retry / Quarantine | `SyncOutbox` / `SyncEngine` | `src/lib/offline/sync/outbox.ts` | IndexedDB / StorageAdapter (`OUTBOX`) | `idempotencyKey` (`branchId:module:entityType:entityId:action:rev_N`), `payloadHash`, `workerId`, `leaseExpiresAt` | `pending` -> `in_flight` -> `synced` / `conflict` / `quarantined` | UDI-16..UDI-20 |
| All Portals | Real-Time Subscriptions | Collection Query & Cache | `useCollection` | `src/firebase/firestore/use-collection.tsx` | Scoped Firestore collections | `cacheKey` + `getCacheScopeToken()` | Bounded LRU cache (50 queries, 5m TTL); null + error on failure | UDI-14, UDI-24, UDI-42 |
| Central Inventory / Transport / Grant | Governance Matrix | Read-Only Cross-Branch Aggregation | `AdminItgControlCentres` | `src/lib/admin-itg-governance-engine.ts` | `storeItems`, `vehicles`, `parties` (Grant) | `branchId` via `resolveBranchKeys` + `matchesBranchKeys` | `Unknown/Incomplete` when missing; `ALL` mutations blocked | ITG01..ITG42, UDI-30 |
