# SGPC Ledger 2.0 — Phase 1 Storage & Synchronization Audit

## Executive Summary
This audit inspects the storage, Firestore communication, synchronization lifecycle, and security rules across all SGPC Ledger modules. Its goal is to transition the application to a local-first, offline-durable, and end-to-end encrypted architecture while maintaining strict financial integrity, branch isolation, and the canonical approval workflow.

---

## 1. Module-by-Module Capability Matrix

| Module | Current Storage Pattern | Firestore Operations | Offline Failure Mode | Risk Level | Target Strategy (SGPC 2.0) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Budget Builder & Allocation** | `localStorage` + direct `setDoc` | `budget_documents`, `budget_registries` | Silent overwrite on fetch; offline edits dropped when remote list arrives. | Medium | Local IndexedDB drafts, version vectors, durable outbox, conflict detection. |
| **Bills & Purchase Orders** | React state + direct Firestore writes | `bills`, `expenses`, `purchase_orders` | Data lost on network drop; unposted bills cannot be approved. | High | Offline draft creation, local receipt image staging, online authorization for approval transition. |
| **Fees & Student Receipts** | Form submission -> API route / Firestore | `fee_payments`, `fee_structures`, `accounting_entries` | Duplicate receipts if user retries on spotty connection. | Critical | Client-side UUIDv7 + deterministic `idempotencyKey` (`branchId + seq`); server idempotency store. |
| **Salary & Advances** | Google Sheets fetch + client calc + Firestore | `salaries`, `advances`, `advance_adjustments` | Unencrypted employee details in cache; loss of pending salary postings. | Critical | Platform-keyed AES-256-GCM local storage; E2EE payload separation for sensitive salary heads. |
| **Student Records & Attendance** | Direct Firestore writes + real-time listeners | `students`, `attendance_logs` | Missing attendance rows on connection drop; clock skew between devices. | Medium | Append-only local attendance log with hardware timestamp & device fingerprint; batch sync. |
| **In-App Multi-Sheet Excel Ledger** | In-memory sheet + JSON export / Firestore | `excel_ledgers`, `journal_vouchers` | Unsaved ledger changes lost on tab close/refresh. | High | Durable IndexedDB workbook persistence with snapshot diffing and atomic commit. |
| **BRS (Bank Reconciliation)** | Client-side file parse + Firestore batch | `brs_records`, `bank_statements` | Statement reconciliation desync if network interrupts batch. | Medium | Staged local reconciliation buffer; atomic server-side batch transaction. |
| **Biometric Integration** | Local ADMS LAN service + push to Firestore | `biometric_punches`, `attendance` | Network outage drops punch buffer if device storage fills. | Medium | Local SQLite / IndexedDB buffer preserving punch serials and device IDs; retry queue. |

---

## 2. Identified Vulnerabilities in Existing Storage

1. **Fragile `localStorage` Fallback**:
   - In `src/lib/budget-storage.ts`, `fetchAllBudgets()` loads from `localStorage`, queries Firestore, and merges via:
     `remoteList.forEach(b => map.set(b.id, b)); saveLocalBudgets(merged);`
   - **Vulnerability**: Remote data unconditionally overwrites any local edits made offline!
2. **Missing Outbox Queue**:
   - If an operation fails due to offline state (e.g. `setDoc` throws), the error is caught and logged, but no retry queue exists.
3. **No Duplicate Payment / Receipt Protection**:
   - Re-submitting a fee receipt during unstable connectivity risks duplicate accounting vouchers.
4. **Unencrypted Local Caches**:
   - Sensitive financial and employee data stored in `localStorage` is accessible to browser scripts and lack encryption at rest.

---

## 3. Security Rules & Branch Isolation Verification

- **Rule Analysis (`firestore.rules`)**:
  - `canAccessBranch(branchId)` correctly prevents cross-branch access for standard branch users.
  - Operational Admin (`isAdmin()`) has institutional review rights.
  - Super Admin is strictly governed (`Super Admin is governance-only with ZERO operational approval authority`).
  - Approval threshold: bills `> ₹5,000` enforce `Principal -> Admin -> Secretary Education`.
- **Offline Requirement**:
  - Offline mode must NEVER relax these rules. All local transactions queued offline are treated strictly as `pending` until verified and committed by server-side rules.

---

## 4. Implementation Action Plan

1. **Core Storage Engine (`src/lib/offline/storage/`)**:
   - Implement `IndexedDbAdapter` with typed stores (`records`, `outbox`, `metadata`, `keys`).
   - Implement `MemoryStorageAdapter` for seamless Node/test environments.
2. **Cryptographic Layer (`src/lib/offline/crypto/`)**:
   - Implement Web Crypto AES-GCM-256 for local at-rest encryption and payload E2EE envelopes.
3. **Durable Sync & Outbox (`src/lib/offline/sync/`)**:
   - Implement `SyncOutbox` with deterministic idempotency keys and exponential backoff retry.
   - Implement conflict detection comparing `clientRev` against server versions.
4. **Pilot Deployment**:
   - Upgrade Budget Builder to use the offline manager and demonstrate zero-data-loss offline drafts with conflict resolution.

